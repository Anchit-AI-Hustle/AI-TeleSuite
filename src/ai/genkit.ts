import { GoogleGenerativeAI, type GenerationConfig, type GenerativeModel, type Part, type ResponseSchema } from '@google/generative-ai';
import type { ZodType, ZodTypeDef } from 'zod';
import { schemaInstruction } from './utils/schema-prompt.ts';
import { renderTemplate, type TemplateContext } from './utils/template.ts';

type PromptPart = { text: string } | { media: { url: string; contentType?: string } };

/**
 * How much the model reasons before it answers. Left out, Gemini 3.6 Flash uses
 * "medium", which adds many seconds to work that does not need it.
 */
type ThinkingLevel = 'minimal' | 'low' | 'medium' | 'high';

type GenerateOptions<TOutput = unknown> = {
  model: string;
  /** Tried once when `model` fails or its answer cannot be used. */
  fallbackModel?: string;
  prompt: string | PromptPart[];
  output?: {
    format?: 'json' | 'text';
    schema?: ZodType<TOutput, ZodTypeDef, unknown>;
    responseSchema?: ResponseSchema;
  };
  config?: {
    temperature?: number;
    timeoutMs?: number;
    thinking?: ThinkingLevel;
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
  fallbackModel?: string;
  config?: { temperature?: number; thinking?: ThinkingLevel };
};

const GOOGLE_API_VERSION = process.env.GOOGLE_AI_API_VERSION || 'v1beta';


const isObject = (value: unknown): value is TemplateContext =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const cloneForTemplate = (value: unknown): Record<string, unknown> => {
  if (!isObject(value)) {
    return {};
  }
  return JSON.parse(JSON.stringify(value)) as TemplateContext;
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
    const { fallbackModel, ...request } = options;
    if (!fallbackModel || fallbackModel === options.model) return this.generateOnce(request);
    try {
      return await this.generateOnce(request);
    } catch (error) {
      console.warn(`${options.model} failed, trying ${fallbackModel}:`, error instanceof Error ? error.message.slice(0, 300) : error);
      return this.generateOnce({ ...request, model: fallbackModel });
    }
  }

  private async generateOnce<TOutput>(options: GenerateOptions<TOutput>): Promise<{ output: TOutput; usage?: unknown }> {
    const model = this.ensureModel(options.model);
    const wantsJson = options.output?.format === 'json' || Boolean(options.output?.schema);
    const contents = [
      {
        role: 'user',
        parts: [
          ...this.normalizePrompt(options.prompt),
          ...(options.output?.schema && !options.output.responseSchema
            ? [{ text: schemaInstruction(options.output.schema) }]
            : []),
        ],
      },
    ];

    const thinking = options.config?.thinking;
    const ask = (withThinking: boolean) => {
      const generationConfig: GenerationConfig & { thinkingConfig?: { thinkingLevel: ThinkingLevel } } = {
        temperature: options.config?.temperature ?? 0.4,
        responseMimeType: wantsJson ? 'application/json' : undefined,
        responseSchema: options.output?.responseSchema,
        ...(thinking && withThinking ? { thinkingConfig: { thinkingLevel: thinking } } : {}),
      };
      return model.generateContent(
        { contents, generationConfig },
        options.config?.timeoutMs ? { timeout: options.config.timeoutMs } : undefined
      );
    };
    // Not every model accepts every level, and the models can be changed by
    // environment variable. One that refuses the level is asked without it.
    const response = await ask(true).catch((error: unknown) => {
      if (thinking && /thinking/i.test(error instanceof Error ? error.message : '')) return ask(false);
      throw error;
    });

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
        fallbackModel: config.fallbackModel,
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
