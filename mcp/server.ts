/** `veridom-evidence`: read-only MCP server over stdio. Usage: npx vite-node mcp/server.ts <project.json> */
import { StringDecoder } from "node:string_decoder";
import { webCryptoSha256 } from "@/diary/hash";
import { weatherAdapter } from "@/adapters/weather";
import { LineSplitter } from "./framing";
import { createProjectProvider } from "./projectProvider";
import { createHandler } from "./protocol";

// stdout carries protocol messages only; diagnostics go to stderr.
const log = (message: string): void => {
  process.stderr.write(`[veridom-evidence] ${message}\n`);
};

async function main(): Promise<void> {
  const path = process.argv[2];
  if (!path) {
    log("usage: vite-node mcp/server.ts <project.json>");
    process.exitCode = 1;
    return;
  }
  const provider = createProjectProvider(path);
  try {
    await provider.getProject(); // fail early, before reading stdin
  } catch (err) {
    log(err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
    return;
  }

  const handle = createHandler({
    getProject: () => provider.getProject(),
    hash: webCryptoSha256,
    fetchWeather: (date, lat, lng) => weatherAdapter.fetch(date, lat, lng),
    log,
  });
  const decoder = new StringDecoder("utf8");
  const splitter = new LineSplitter();
  let queue: Promise<void> = Promise.resolve(); // answers go out in arrival order
  const enqueue = (lines: string[]): void => {
    for (const line of lines) {
      queue = queue.then(async () => {
        const out = await handle(line);
        if (out !== null) process.stdout.write(`${out}\n`);
      });
    }
  };

  process.stdin.on("data", (chunk: Buffer) => enqueue(splitter.push(decoder.write(chunk))));
  process.stdin.on("end", () => {
    enqueue(splitter.push(decoder.end()));
    enqueue(splitter.flush());
  });
}

main().catch((err: unknown) => {
  log(err instanceof Error ? (err.stack ?? err.message) : String(err));
  process.exitCode = 1;
});
