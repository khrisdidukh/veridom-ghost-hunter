/**
 * Minimal JSON Schema validator for MCP tool arguments (design §14.5).
 *
 * Supports exactly what the six tool schemas use: `type` (string, number,
 * integer, boolean, object), `enum`, `pattern`, `minimum`, `maximum`,
 * `required`, `additionalProperties: false`, and `oneOf` whose members are
 * `{ required: [...] }` lists only. Anything else in a schema is ignored.
 */

export interface JsonSchema {
  type?: "string" | "number" | "integer" | "boolean" | "object";
  properties?: Record<string, JsonSchema>;
  required?: string[];
  additionalProperties?: boolean;
  enum?: readonly (string | number)[];
  pattern?: string;
  minimum?: number;
  maximum?: number;
  oneOf?: { required: string[] }[];
  description?: string;
}

export interface ValidationResult {
  ok: boolean;
  /** One readable sentence per problem; empty when ok. */
  errors: string[];
}

/** Validate tool arguments. `undefined` counts as an empty object. */
export function validateArgs(schema: JsonSchema, args: unknown): ValidationResult {
  const value = args === undefined ? {} : args;
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { ok: false, errors: ["arguments must be an object"] };
  }
  const obj = value as Record<string, unknown>;
  const errors: string[] = [];
  const props = schema.properties ?? {};

  for (const key of schema.required ?? []) {
    if (!has(obj, key)) errors.push(`missing required argument "${key}"`);
  }

  for (const key of Object.keys(obj)) {
    const propSchema = has(props, key) ? props[key] : undefined;
    if (!propSchema) {
      if (schema.additionalProperties === false) {
        errors.push(`unknown argument "${key}"`);
      }
      continue;
    }
    errors.push(...checkValue(key, propSchema, obj[key]));
  }

  if (schema.oneOf && schema.oneOf.length > 0) {
    const matching = schema.oneOf.filter((alt) =>
      alt.required.every((k) => has(obj, k)),
    );
    if (matching.length !== 1) {
      const names = schema.oneOf.map((alt) => alt.required.join(" + ")).join(" or ");
      errors.push(`provide exactly one of: ${names}`);
    }
  }

  return { ok: errors.length === 0, errors };
}

function has(obj: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

function checkValue(name: string, schema: JsonSchema, value: unknown): string[] {
  switch (schema.type) {
    case "string": {
      if (typeof value !== "string") return [`"${name}" must be a string`];
      const errs: string[] = [];
      if (schema.pattern !== undefined && !new RegExp(schema.pattern).test(value)) {
        errs.push(`"${name}" has the wrong format (expected pattern ${schema.pattern})`);
      }
      if (schema.enum && !schema.enum.includes(value)) {
        errs.push(`"${name}" must be one of: ${schema.enum.join(", ")}`);
      }
      return errs;
    }
    case "number":
    case "integer": {
      if (typeof value !== "number" || !Number.isFinite(value)) {
        return [`"${name}" must be a number`];
      }
      const errs: string[] = [];
      if (schema.type === "integer" && !Number.isInteger(value)) {
        errs.push(`"${name}" must be an integer`);
      }
      if (schema.minimum !== undefined && value < schema.minimum) {
        errs.push(`"${name}" must be at least ${schema.minimum}`);
      }
      if (schema.maximum !== undefined && value > schema.maximum) {
        errs.push(`"${name}" must be at most ${schema.maximum}`);
      }
      return errs;
    }
    case "boolean":
      return typeof value === "boolean" ? [] : [`"${name}" must be true or false`];
    case "object":
      return typeof value === "object" && value !== null && !Array.isArray(value)
        ? []
        : [`"${name}" must be an object`];
    default:
      return [];
  }
}
