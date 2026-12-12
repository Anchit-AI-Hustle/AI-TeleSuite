<<<<<<< Updated upstream
import { GoogleGenerativeAI, type GenerativeModel, type Part, type ResponseSchema } from '@google/generative-ai';
import type { ZodType } from 'zod';
=======
import { GoogleGenerativeAI, type GenerativeModel, type Part } from '@google/generative-ai';
import type { ZodType, ZodTypeDef } from 'zod';
>>>>>>> Stashed changes

type PromptPart = { text: string } | { media: { url: string; contentType?: string } };

type GenerateOptions<TOutput = unknown> = {
  model: string;
  prompt: string | PromptPart[];
  output?: {
    format?: 'json' | 'text';
<<<<<<< Updated upstream
    schema?: ZodType<TOutput, any, any>;
    responseSchema?: ResponseSchema;
=======
    schema?: ZodType<TOutput, ZodTypeDef, unknown>;
>>>>>>> Stashed changes
  };
  config?: {
    temperature?: number;
    timeoutMs?: number;
  };
};

type FlowConfig<I = unknown, O = unknown> = {
  name: string;
  inputSchema?: ZodType<I, ZodTypeDef, unknown>;
  outputSchema?: ZodType<O, ZodTypeDef, unknown>;
};

type PromptConfig<I extends TemplateContext, O = unknown> = {
  name: string;
  input?: { schema?: ZodType<I, ZodTypeDef, unknown> };
  output?: { schema?: ZodType<O, ZodTypeDef, unknown> };
  prompt: string | PromptPart[] | (( _input: I) => string | PromptPart[]);
  model: string;
  config?: { temperature?: number };
};

const GOOGLE_API_VERSION = process.env.GOOGLE_AI_API_VERSION || 'v1beta';

type TemplateContext = Record<string, unknown>;

const isObject = (value: unknown): value is TemplateContext =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const cloneForTemplate = (value: unknown): Record<string, unknown> => {
  if (!isObject(value)) {
    return {};
  }
  return JSON.parse(JSON.stringify(value)) as TemplateContext;
};

const resolvePath = (path: string, context: TemplateContext): unknown => {
  if (!path) return '';
  const segments = path.split('.').map((segment) => segment.trim()).filter(Boolean);
  if (segments.length === 0) return '';
  let current: unknown = context;
  for (const segment of segments) {
    if (segment === 'this') continue;
    if (segment === '@index' && isObject(current) && typeof current['@index'] === 'number') {
      current = current['@index'];
      continue;
    }
    if (Array.isArray(current)) {
      const numericIndex = Number(segment);
      current = Number.isNaN(numericIndex) ? undefined : current[numericIndex];
      continue;
    }
    if (isObject(current)) {
      current = current[segment];
      continue;
    }
    return undefined;
  }
  return current;
};

const formatValue = (value: unknown): string => {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.join(', ');
  if (isObject(value)) return JSON.stringify(value);
  return '';
};

const renderTemplate = (template: string, context: TemplateContext): string => {
  if (!template) return '';

  const render = (input: string, ctx: TemplateContext): string => {
    let output = input;

    // Handle {{#each ...}} sections
    output = output.replace(/{{#each\s+([^}]+)}}([\s\S]*?){{\/each}}/g, (_match: string, sectionPath: string, block: string) => {
      const iterable = resolvePath(sectionPath.trim(), ctx);
      if (!Array.isArray(iterable) || iterable.length === 0) {
        return '';
      }
      return iterable
        .map((item, index) => {
          const childContext: TemplateContext = { ...ctx, this: item, '@index': index };
          if (isObject(item)) {
            Object.assign(childContext, item);
          } else {
            childContext.value = item;
          }
          return render(block, childContext);
        })
        .join('');
    });

    // Handle {{#if ...}} sections (with optional else)
    output = output.replace(/{{#if\s+([^}]+)}}([\s\S]*?)(?:{{else}}([\s\S]*?))?{{\/if}}/g, (_match: string, conditionPath: string, truthy: string, falsy?: string) => {
      const value = resolvePath(conditionPath.trim(), ctx);
      const isTruthy = Array.isArray(value) ? value.length > 0 : Boolean(value);
      return render(isTruthy ? truthy : falsy || '', ctx);
    });

    // Handle triple-stache
    output = output.replace(/{{{\s*([^}]+)\s*}}}/g, (_match: string, triplePath: string) => {
      const value = resolvePath(triplePath.trim(), ctx);
      return formatValue(value);
    });

    // Handle double-stache
    output = output.replace(/{{\s*([^#/][^}]*)}}/g, (_match: string, simplePath: string) => {
      const value = resolvePath(simplePath.trim(), ctx);
      return formatValue(value);
    });

    return output;
  };

  return render(template, context);
};

export const extractJson = (text: string): unknown => {
  const trimmed = text.trim();
  if (!trimmed) {
    throw new Error('Model returned an empty response while JSON was expected.');
  }
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(unfenced);
  } catch {
    const firstObj = unfenced.indexOf('{');
    const lastObj = unfenced.lastIndexOf('}');
    if (firstObj !== -1 && lastObj > firstObj) {
      try {
        return JSON.parse(unfenced.slice(firstObj, lastObj + 1));
      } catch {
        // Fall through to array extraction
      }
    }
    const firstArr = unfenced.indexOf('[');
    const lastArr = unfenced.lastIndexOf(']');
    if (firstArr !== -1 && lastArr > firstArr) {
      return JSON.parse(unfenced.slice(firstArr, lastArr + 1));
    }
    throw new Error('Unable to parse JSON from model output.');
  }
};

export const coerceJsonForSchema = <TOutput>(parsed: unknown, schema: ZodType<TOutput, ZodTypeDef, unknown>): TOutput => {
  const direct = schema.safeParse(parsed);
  if (direct.success) {
    return direct.data;
  }

  // Unwrap single-element array if model wrapped the object in [...]
  if (Array.isArray(parsed) && parsed.length > 0 && isObject(parsed[0])) {
    const unwrappedArr = schema.safeParse(parsed[0]);
    if (unwrappedArr.success) {
      return unwrappedArr.data;
    }
  }

  // Unwrap single-key wrapper object (e.g. { "result": { ... } } or { "pitch": { ... } })
  if (isObject(parsed)) {
    const keys = Object.keys(parsed);
    if (keys.length === 1 && isObject(parsed[keys[0]])) {
      const unwrappedObj = schema.safeParse(parsed[keys[0]]);
      if (unwrappedObj.success) {
        return unwrappedObj.data;
      }
    }
  }

  throw new Error(`Model output did not match expected schema: ${direct.error.message}`);
};

const partFromPrompt = (part: PromptPart): Part => {
  if ('text' in part) {
    return { text: part.text };
  }
  const media = part.media;
  if (!media?.url) {
    return { text: '' };
  }
  if (media.url.startsWith('data:')) {
    const match = media.url.match(/^data:(.+?);base64,(.+)$/);
    if (!match) {
      throw new Error('Invalid data URI media source.');
    }
    return {
      inlineData: {
        mimeType: media.contentType || match[1],
        data: match[2],
      },
    };
  }
  return {
    fileData: {
      fileUri: media.url,
      mimeType: media.contentType || 'application/octet-stream',
    },
  };
};

class GoogleAIClient {
  private client: GoogleGenerativeAI | null = null;
  private cachedApiKey: string | undefined;
  private modelCache = new Map<string, GenerativeModel>();

  constructor(apiKey?: string) {
    if (apiKey) {
      this.cachedApiKey = apiKey;
      this.client = new GoogleGenerativeAI(apiKey);
    }
  }

  private ensureModel(modelName: string): GenerativeModel {
    const runtimeKey = process.env.GOOGLE_API_KEY?.trim() || this.cachedApiKey;
    if (!runtimeKey) {
      throw new Error('GOOGLE_API_KEY is not configured. AI features cannot run until it is set.');
    }
    if (!this.client || this.cachedApiKey !== runtimeKey) {
      this.cachedApiKey = runtimeKey;
      this.client = new GoogleGenerativeAI(runtimeKey);
      this.modelCache.clear();
    }
    if (!this.modelCache.has(modelName)) {
      this.modelCache.set(
        modelName,
        this.client.getGenerativeModel(
          { model: modelName },
          { apiVersion: GOOGLE_API_VERSION }
        )
      );
    }
    return this.modelCache.get(modelName)!;
  }

  private normalizePrompt(prompt: string | PromptPart[]): Part[] {
    if (typeof prompt === 'string') {
      return [{ text: prompt }];
    }
    return prompt.map(partFromPrompt);
  }

  async generate<TOutput = unknown>(options: GenerateOptions<TOutput>): Promise<{ output: TOutput; usage?: unknown }> {
    const model = this.ensureModel(options.model);
    const wantsJson = options.output?.format === 'json' || Boolean(options.output?.schema);
    const contents = [
      {
        role: 'user',
        parts: this.normalizePrompt(options.prompt),
      },
    ];

    const response = await model.generateContent({
      contents,
      generationConfig: {
        temperature: options.config?.temperature ?? 0.4,
        responseMimeType: wantsJson ? 'application/json' : undefined,
        responseSchema: options.output?.responseSchema,
      },
    }, options.config?.timeoutMs ? { timeout: options.config.timeoutMs } : undefined);

    const text = response.response.text() ?? '';
    let parsed: unknown = text;

    if (wantsJson) {
      parsed = extractJson(text);
      if (options.output?.schema) {
        parsed = coerceJsonForSchema(parsed, options.output.schema);
      }
    }

    return {
      output: parsed as TOutput,
      usage: response.response.usageMetadata,
    };
  }

  defineFlow<I = unknown, O = unknown>(config: FlowConfig<I, O>, handler: (_input: I) => Promise<O>) {
    return async (input: I): Promise<O> => {
      const validatedInput: I = config.inputSchema ? (config.inputSchema.parse(input)) : input;
      const result = await handler(validatedInput);
      if (config.outputSchema) {
        return config.outputSchema.parse(result);
      }
      return result;
    };
  }

  definePrompt<I extends TemplateContext = TemplateContext, O = unknown>(config: PromptConfig<I, O>) {
    return async (input: I): Promise<{ output: O }> => {
      const validatedInput: I = config.input?.schema ? (config.input.schema.parse(input)) : input;
      const serializableInput = cloneForTemplate(validatedInput);
      const promptPayload =
        typeof config.prompt === 'function'
          ? config.prompt(validatedInput)
          : Array.isArray(config.prompt)
            ? config.prompt
            : renderTemplate(config.prompt, serializableInput);

      const result = await this.generate<O>({
        model: config.model,
        prompt: promptPayload,
        output: config.output,
        config: config.config,
      });

      return { output: result.output };
    };
  }
}

export const ai = new GoogleAIClient();
export type { PromptPart };
