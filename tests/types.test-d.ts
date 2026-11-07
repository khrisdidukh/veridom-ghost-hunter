import { describe, it, expectTypeOf } from "vitest";
import type {
  Correction,
  DiaryEntry,
  Finding,
  SourceRef,
  Severity,
} from "@/domain/types";

describe("type-level assertions", () => {
  it("Correction is assignable to DiaryEntry", () => {
    const c: Correction = {} as Correction;
    const d: DiaryEntry = c;
    expectTypeOf(d).toEqualTypeOf<DiaryEntry>();
  });

  it("DiaryEntry with correctionOf is assignable to Correction", () => {
    const entry: DiaryEntry = {} as DiaryEntry;
    entry.correctionOf = "abc";
    const c: Correction = entry as Correction;
    expectTypeOf(c).toMatchTypeOf<Correction>();
  });

  it("Finding.sources is an array of SourceRef", () => {
    expectTypeOf<Finding["sources"]>().toEqualTypeOf<SourceRef[]>();
  });

  it("Severity is one of the three allowed values", () => {
    expectTypeOf<Severity>().toEqualTypeOf<"cover-up-soon" | "covered" | "info">();
    const s: Severity = "cover-up-soon";
    expectTypeOf(s).toMatchTypeOf<Severity>();
  });

  it("SourceRef is a discriminated union", () => {
    const planRef: SourceRef = { kind: "plan", sheetId: "s1", areaId: "a1" };
    const diaryRef: SourceRef = { kind: "diary", entryId: "e1" };
    const photoRef: SourceRef = { kind: "photo", photoId: "p1" };
    const checkRef: SourceRef = { kind: "check", checkId: "c1" };
    expectTypeOf(planRef).toMatchTypeOf<SourceRef>();
    expectTypeOf(diaryRef).toMatchTypeOf<SourceRef>();
    expectTypeOf(photoRef).toMatchTypeOf<SourceRef>();
    expectTypeOf(checkRef).toMatchTypeOf<SourceRef>();
  });
});
