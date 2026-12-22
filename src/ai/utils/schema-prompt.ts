import type { ZodTypeAny } from 'zod';

type JsonSchema = Record<string, unknown>;

/** The parts of a zod schema a model needs in order to answer in the right shape. */
export function describeSchema(schema: ZodTypeAny): JsonSchema {
  // zod keeps its structure in `_def`, whose type differs for every kind.
  const def = schema._def as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const out: JsonSchema = schema.description ? { description: schema.description } : {};

  switch (def.typeName) {
    case 'ZodOptional':
    case 'ZodDefault':
      return { ...describeSchema(def.innerType), ...out };
    case 'ZodNullable':
      return { ...describeSchema(def.innerType), ...out, nullable: true };
    case 'ZodEffects':
      return { ...describeSchema(def.schema), ...out };
    case 'ZodString':
    case 'ZodNumber': {
      out.type = def.typeName === 'ZodString' ? 'string' : 'number';
      for (const check of def.checks as Array<{ kind: string; value?: number }>) {
        if (check.kind === 'int') out.type = 'integer';
        if (check.kind === 'min') out[out.type === 'string' ? 'minLength' : 'minimum'] = check.value;
        if (check.kind === 'max') out[out.type === 'string' ? 'maxLength' : 'maximum'] = check.value;
      }
      return out;
    }
    case 'ZodBoolean':
      return { ...out, type: 'boolean' };
    case 'ZodEnum':
      return { ...out, type: 'string', enum: def.values };
    case 'ZodLiteral':
      return { ...out, const: def.value };
    case 'ZodArray':
      if (def.minLength) out.minItems = def.minLength.value;
      if (def.maxLength) out.maxItems = def.maxLength.value;
      return { ...out, type: 'array', items: describeSchema(def.type) };
    case 'ZodObject': {
      const shape = def.shape() as Record<string, ZodTypeAny>;
      const properties: JsonSchema = {};
      for (const [key, value] of Object.entries(shape)) properties[key] = describeSchema(value);
      const required = Object.keys(shape).filter((key) => !shape[key].isOptional());
      return { ...out, type: 'object', properties, required };
    }
    case 'ZodUnion':
      return { ...out, anyOf: (def.options as ZodTypeAny[]).map(describeSchema) };
    default:
      return out;
  }
}

/**
 * Naming a schema in the prompt tells the model nothing. This spells it out, so
 * the reply uses the field names the app reads.
 */
export function schemaInstruction(schema: ZodTypeAny): string {
  return `\n\nReply with one JSON value and nothing else. It must match this JSON Schema, using exactly these property names:\n${JSON.stringify(describeSchema(schema))}`;
}
