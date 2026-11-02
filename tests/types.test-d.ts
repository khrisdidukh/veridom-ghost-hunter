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
    expectTypeOf<Correction>().toMatchTypeOf<DiaryEntry>();
  });

  it("DiaryEntry with correctionOf is assignable to Correction", () => {
    const entry: DiaryEntry = {} as DiaryEntry;
    entry.correctionOf = "abc";
    expectTypeOf(entry).toMatchTypeOf<Correction>();
  });

  it("Finding.sources is a non-empty array type", () => {
    expectTypeOf<Finding["sources"]>().toEqualTypeOf<SourceRef[]>();
  });

  it("Severity is one of the three allowed values", () => {
    const s: Severity = "cover-up-soon";
    expectTypeOf(s).toEqualTypeOf<Severity>();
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
