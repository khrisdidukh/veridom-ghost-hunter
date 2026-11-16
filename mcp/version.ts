/** Identity and protocol versions of the `veridom-evidence` MCP server (design §14.3). */

export const SERVER_NAME = "veridom-evidence";
export const SERVER_VERSION = "1.0.0";

/** Newest first. A client that asks for anything else gets the first entry. */
export const SUPPORTED_PROTOCOL_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"] as const;
export const LATEST_PROTOCOL_VERSION = SUPPORTED_PROTOCOL_VERSIONS[0];

export function negotiateProtocolVersion(requested: string): string {
  return (SUPPORTED_PROTOCOL_VERSIONS as readonly string[]).includes(requested)
    ? requested
    : LATEST_PROTOCOL_VERSION;
}
