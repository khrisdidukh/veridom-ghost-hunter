/**
 * Newline-delimited framing for the MCP stdio transport (design §14.2).
 *
 * The caller decodes stdin bytes with a `StringDecoder("utf8")` (so a
 * multibyte character cut between two chunks is reassembled) and feeds the
 * resulting strings here. The splitter returns complete lines, strips a
 * trailing `\r`, ignores empty lines and keeps a partial tail for the next call.
 */
export class LineSplitter {
  private tail = "";

  /** Add decoded text; return the complete, non-empty lines it finished. */
  push(chunk: string): string[] {
    const text = this.tail + chunk;
    const parts = text.split("\n");
    this.tail = parts.pop() ?? "";
    return parts.map(clean).filter(isNonEmpty);
  }

  /** At end of input: return the unterminated last line, if any. */
  flush(): string[] {
    const last = clean(this.tail);
    this.tail = "";
    return isNonEmpty(last) ? [last] : [];
  }
}

function clean(line: string): string {
  return line.endsWith("\r") ? line.slice(0, -1) : line;
}

function isNonEmpty(line: string): boolean {
  return line.trim() !== "";
}
