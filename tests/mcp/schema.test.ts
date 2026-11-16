import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { validateArgs, type JsonSchema } from "../../mcp/schema";

/**
 * Tool argument validation (REQ-P13.5 AC5, design §14.5, property P24).
 */

const DATE = "^\\d{4}-\\d{2}-\\d{2}$";

const schema: JsonSchema = {
  type: "object",
  properties: {
    date: { type: "string", pattern: DATE },
    severity: { type: "string", enum: ["cover-up-soon", "covered", "info"] },
    latitude: { type: "number", minimum: -90, maximum: 90 },
    count: { type: "integer", minimum: 0 },
    flag: { type: "boolean" },
  },
  additionalProperties: false,
};

const oneOfSchema: JsonSchema = {
  type: "object",
  properties: {
    entryId: { type: "string" },
    date: { type: "string", pattern: DATE },
  },
  additionalProperties: false,
  oneOf: [{ required: ["entryId"] }, { required: ["date"] }],
};

const requiredSchema: JsonSchema = {
  type: "object",
  properties: { date: { type: "string", pattern: DATE } },
  required: ["date"],
  additionalProperties: false,
};

describe("validateArgs examples", () => {
  it("accepts an empty object and undefined arguments when nothing is required", () => {
    expect(validateArgs(schema, {}).ok).toBe(true);
    expect(validateArgs(schema, undefined).ok).toBe(true);
  });

  it("accepts valid values", () => {
    const r = validateArgs(schema, {
      date: "2025-09-24",
      severity: "info",
      latitude: 48.3,
      count: 2,
      flag: true,
    });
    expect(r).toEqual({ ok: true, errors: [] });
  });

  it("names an unknown property", () => {
    const r = validateArgs(schema, { colour: "red" });
    expect(r.ok).toBe(false);
    expect(r.errors.join(" ")).toContain("colour");
  });

  it("names a wrong type", () => {
    const r = validateArgs(schema, { latitude: "48" });
    expect(r.ok).toBe(false);
    expect(r.errors.join(" ")).toContain("latitude");
  });

  it("rejects a malformed date, an out-of-range number and a non-member of an enum", () => {
    expect(validateArgs(schema, { date: "24.09.2025" }).ok).toBe(false);
    expect(validateArgs(schema, { date: "2025-09-24\n" }).ok).toBe(false);
    expect(validateArgs(schema, { latitude: 91 }).ok).toBe(false);
    expect(validateArgs(schema, { latitude: -90.5 }).ok).toBe(false);
    expect(validateArgs(schema, { severity: "urgent" }).ok).toBe(false);
  });

  it("rejects NaN, Infinity and a non-integer for an integer", () => {
    expect(validateArgs(schema, { latitude: Number.NaN }).ok).toBe(false);
    expect(validateArgs(schema, { latitude: Number.POSITIVE_INFINITY }).ok).toBe(false);
    expect(validateArgs(schema, { count: 1.5 }).ok).toBe(false);
  });

  it("rejects arguments that are not an object", () => {
    for (const bad of [null, [], "x", 3, true]) {
      expect(validateArgs(schema, bad).ok, JSON.stringify(bad)).toBe(false);
    }
  });

  it("enforces required", () => {
    const r = validateArgs(requiredSchema, {});
    expect(r.ok).toBe(false);
    expect(r.errors.join(" ")).toContain("date");
    expect(validateArgs(requiredSchema, undefined).ok).toBe(false);
  });

  it("oneOf of required lists accepts exactly one, rejects none or both", () => {
    expect(validateArgs(oneOfSchema, { entryId: "e1" }).ok).toBe(true);
    expect(validateArgs(oneOfSchema, { date: "2025-09-24" }).ok).toBe(true);
    expect(validateArgs(oneOfSchema, {}).ok).toBe(false);
    const both = validateArgs(oneOfSchema, { entryId: "e1", date: "2025-09-24" });
    expect(both.ok).toBe(false);
    expect(both.errors.join(" ")).toMatch(/entryId/);
    expect(both.errors.join(" ")).toMatch(/date/);
  });
});

describe("P24 — argument validation", () => {
  const validDate = fc
    .tuple(fc.integer({ min: 0, max: 9999 }), fc.integer({ min: 1, max: 12 }), fc.integer({ min: 1, max: 28 }))
    .map(([y, m, d]) => `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`);

  const validArgs = fc.record(
    {
      date: validDate,
      severity: fc.constantFrom("cover-up-soon", "covered", "info"),
      latitude: fc.double({ min: -90, max: 90, noNaN: true }),
      count: fc.nat(1000),
      flag: fc.boolean(),
    },
    { requiredKeys: [] },
  );

  it("valid arguments pass", () => {
    fc.assert(
      fc.property(validArgs, (args) => {
        expect(validateArgs(schema, args).ok).toBe(true);
      }),
      { numRuns: 1000 },
    );
  });

  it("an added unknown property fails", () => {
    fc.assert(
      fc.property(
        validArgs,
        fc.string({ minLength: 1, maxLength: 10 }).filter((k) => !(k in schema.properties!)),
        fc.jsonValue(),
        (args, key, value) => {
          fc.pre(key !== "__proto__");
          const withExtra = { ...args, [key]: value };
          expect(validateArgs(schema, withExtra).ok).toBe(false);
        },
      ),
      { numRuns: 1000 },
    );
  });

  it("a wrong type fails", () => {
    const wrongPair: fc.Arbitrary<[string, unknown]> = fc.oneof(
      fc.tuple(fc.constant("date"), fc.oneof(fc.integer(), fc.boolean(), fc.constant(null))),
      fc.tuple(fc.constant("severity"), fc.oneof(fc.integer(), fc.boolean(), fc.constant(null))),
      fc.tuple(fc.constant("latitude"), fc.oneof(fc.string(), fc.boolean(), fc.constant(null))),
      fc.tuple(fc.constant("count"), fc.oneof(fc.string(), fc.boolean(), fc.constant(null))),
      fc.tuple(fc.constant("flag"), fc.oneof(fc.string(), fc.integer(), fc.constant(null))),
    );
    fc.assert(
      fc.property(validArgs, wrongPair, (args, [key, bad]) => {
        expect(validateArgs(schema, { ...args, [key]: bad }).ok).toBe(false);
      }),
      { numRuns: 500 },
    );
  });

  it("a malformed date fails", () => {
    const badDate = fc
      .string({ maxLength: 12 })
      .filter((s) => !new RegExp(DATE).test(s));
    fc.assert(
      fc.property(badDate, (d) => {
        expect(validateArgs(schema, { date: d }).ok).toBe(false);
        expect(validateArgs(requiredSchema, { date: d }).ok).toBe(false);
      }),
      { numRuns: 1000 },
    );
  });

  it("an out-of-range latitude fails", () => {
    const out = fc.oneof(
      fc.double({ min: 90.0001, max: 1e6, noNaN: true }),
      fc.double({ min: -1e6, max: -90.0001, noNaN: true }),
    );
    fc.assert(
      fc.property(out, (lat) => {
        expect(validateArgs(schema, { latitude: lat }).ok).toBe(false);
      }),
      { numRuns: 500 },
    );
  });
});
