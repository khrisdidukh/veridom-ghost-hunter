import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { StringDecoder } from "node:string_decoder";
import { LineSplitter } from "../../mcp/framing";

/**
 * Newline framing (REQ-P13.1, design §14.2, property P22).
 */

describe("LineSplitter", () => {
  it("splits complete lines", () => {
    const s = new LineSplitter();
    expect(s.push("a\nb\n")).toEqual(["a", "b"]);
  });

  it("keeps a partial tail until the newline arrives", () => {
    const s = new LineSplitter();
    expect(s.push('{"a"')).toEqual([]);
    expect(s.push(":1}\n")).toEqual(['{"a":1}']);
  });

  it("strips a carriage return before the newline", () => {
    const s = new LineSplitter();
    expect(s.push("a\r\nb\r\n")).toEqual(["a", "b"]);
  });

  it("ignores empty and whitespace-only lines", () => {
    const s = new LineSplitter();
    expect(s.push("\n\n  \na\n\n")).toEqual(["a"]);
  });

  it("flush returns an unterminated last line once", () => {
    const s = new LineSplitter();
    s.push("a\nlast");
    expect(s.flush()).toEqual(["last"]);
    expect(s.flush()).toEqual([]);
  });

  it("flush on an empty tail returns nothing", () => {
    expect(new LineSplitter().flush()).toEqual([]);
  });
});

/** Cut `buf` at the given (sorted, deduplicated) byte offsets. */
function cut(buf: Buffer, offsets: number[]): Buffer[] {
  const points = [...new Set(offsets.map((o) => o % (buf.length + 1)))].sort(
    (a, b) => a - b,
  );
  const chunks: Buffer[] = [];
  let prev = 0;
  for (const p of points) {
    chunks.push(buf.subarray(prev, p));
    prev = p;
  }
  chunks.push(buf.subarray(prev));
  return chunks;
}

describe("P22 — framing survives arbitrary chunking", () => {
  it("yields the N messages in order, even when cuts fall inside multibyte characters", () => {
    fc.assert(
      fc.property(
        fc.array(fc.fullUnicodeString({ maxLength: 40 }), {
          minLength: 1,
          maxLength: 12,
        }),
        fc.array(fc.nat(10_000), { maxLength: 30 }),
        (strings, offsets) => {
          // JSON.stringify never emits a raw newline, so each message is one line.
          const messages = strings.map((s) => JSON.stringify({ text: s }));
          const wire = Buffer.from(messages.map((m) => m + "\n").join(""), "utf8");

          const decoder = new StringDecoder("utf8");
          const splitter = new LineSplitter();
          const out: string[] = [];
          for (const chunk of cut(wire, offsets)) {
            out.push(...splitter.push(decoder.write(chunk)));
          }
          out.push(...splitter.push(decoder.end()));
          out.push(...splitter.flush());

          expect(out).toEqual(messages);
        },
      ),
      { numRuns: 1000 },
    );
  });

  it("also yields the last message when the final newline is missing", () => {
    fc.assert(
      fc.property(
        fc.array(fc.fullUnicodeString({ maxLength: 20 }), {
          minLength: 1,
          maxLength: 6,
        }),
        fc.array(fc.nat(10_000), { maxLength: 10 }),
        (strings, offsets) => {
          const messages = strings.map((s) => JSON.stringify(s));
          const wire = Buffer.from(messages.join("\n"), "utf8");

          const decoder = new StringDecoder("utf8");
          const splitter = new LineSplitter();
          const out: string[] = [];
          for (const chunk of cut(wire, offsets)) {
            out.push(...splitter.push(decoder.write(chunk)));
          }
          out.push(...splitter.push(decoder.end()));
          out.push(...splitter.flush());

          expect(out).toEqual(messages);
        },
      ),
      { numRuns: 300 },
    );
  });
});
