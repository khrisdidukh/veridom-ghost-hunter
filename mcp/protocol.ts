import { TOOLS, callTool, getTool, type ToolDeps } from "./tools";
import { SERVER_NAME, SERVER_VERSION, negotiateProtocolVersion } from "./version";

/**
 * JSON-RPC 2.0 / MCP message handling (design §14.3).
 *
 * Pure over its input: a line (or parsed message) goes in, a response comes
 * out, and all side effects are behind the injected `ToolDeps`. No stdio here.
 * Read-only server: no method changes the project.
 */

export type RpcId = string | number | null;

export interface RpcResponse {
  jsonrpc: "2.0";
  id: RpcId;
  result?: unknown;
  error?: { code: number; message: string };
}

const PARSE_ERROR = -32700;
const INVALID_REQUEST = -32600;
const METHOD_NOT_FOUND = -32601;
const INVALID_PARAMS = -32602;
const INTERNAL_ERROR = -32603;

const INSTRUCTIONS =
  "Read-only access to the evidence of one building project: diary, plan, photos, checklist and the deterministic ghost hunt. " +
  "Call verify_chain first and report a failing chain before anything else. " +
  "Cite the ids the tools return (findingId, entryId, photoId, checkId, areaId, sheetId). " +
  "When a tool finds nothing, say there is no evidence; do not guess. " +
  "The server never states a norm value, a price or a cost estimate, and it cannot change anything.";

function fail(id: RpcId, code: number, message: string): RpcResponse {
  return { jsonrpc: "2.0", id, error: { code, message } };
}

function ok(id: RpcId, result: unknown): RpcResponse {
  return { jsonrpc: "2.0", id, result };
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function hasOwn(obj: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

/**
 * Handle one parsed message. Returns `null` for notifications (a valid message
 * without `id`). Never throws for a well-formed message; unexpected failures
 * become `-32603`.
 */
export async function handleMessage(deps: ToolDeps, message: unknown): Promise<RpcResponse | null> {
  if (
    !isRecord(message) ||
    message.jsonrpc !== "2.0" ||
    typeof message.method !== "string" ||
    (hasOwn(message, "id") && typeof message.id !== "string" && !(typeof message.id === "number" && Number.isFinite(message.id)))
  ) {
    return fail(null, INVALID_REQUEST, "Invalid request: expected a single JSON-RPC 2.0 request object.");
  }

  if (!hasOwn(message, "id")) return null; // notification

  const id = message.id as string | number;
  const method = message.method;
  const params = message.params;

  try {
    switch (method) {
      case "initialize": {
        if (!isRecord(params) || typeof params.protocolVersion !== "string") {
          return fail(id, INVALID_PARAMS, 'initialize needs params.protocolVersion (a string).');
        }
        return ok(id, {
          protocolVersion: negotiateProtocolVersion(params.protocolVersion),
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: SERVER_NAME, version: SERVER_VERSION },
          instructions: INSTRUCTIONS,
        });
      }
      case "ping":
        return ok(id, {});
      case "tools/list":
        return ok(id, {
          tools: TOOLS.map((t) => ({
            name: t.name,
            description: t.description,
            inputSchema: t.inputSchema,
            annotations: t.annotations,
          })),
        });
      case "tools/call": {
        if (!isRecord(params) || typeof params.name !== "string") {
          return fail(id, INVALID_PARAMS, "tools/call needs params.name (a string).");
        }
        const tool = getTool(params.name);
        if (!tool) return fail(id, INVALID_PARAMS, `Unknown tool "${params.name}".`);
        return ok(id, await callTool(tool, params.arguments, deps));
      }
      default:
        return fail(id, METHOD_NOT_FOUND, `Method not found: ${method}`);
    }
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    deps.log(`internal error handling ${method}: ${reason}`);
    return fail(id, INTERNAL_ERROR, "Internal error.");
  }
}

/**
 * Create the line handler: one input line in, one output line (without the
 * trailing newline) or `null` out. Never throws.
 */
export function createHandler(deps: ToolDeps): (line: string) => Promise<string | null> {
  return async (line) => {
    let message: unknown;
    try {
      message = JSON.parse(line);
    } catch {
      return JSON.stringify(fail(null, PARSE_ERROR, "Parse error: the line is not valid JSON."));
    }
    try {
      const response = await handleMessage(deps, message);
      // JSON.stringify never emits a raw newline, so one line is one message.
      return response === null ? null : JSON.stringify(response);
    } catch (err) {
      deps.log(`handler failed: ${err instanceof Error ? err.message : String(err)}`);
      return JSON.stringify(fail(null, INTERNAL_ERROR, "Internal error."));
    }
  };
}
