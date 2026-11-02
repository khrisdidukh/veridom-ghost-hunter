/**
 * Interface for SHA-256 hashing. Returns a hex digest string.
 *
 * The interface lets tests inject a synchronous fake hash (e.g. `djb2`)
 * so property tests run without async overhead.
 */
export interface Sha256 {
  hash(data: string): Promise<string>;
}

/**
 * Production SHA-256 implementation using the Web Crypto API (subtle.digest).
 */
export const webCryptoSha256: Sha256 = {
  async hash(data: string): Promise<string> {
    const buf = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(data),
    );
    return [...new Uint8Array(buf)]
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  },
};

/**
 * Synchronous fake hash for tests (djb2 string hash).
 *
 * NOT cryptographically secure — used only to make property-based tests
 * fast and deterministic without async overhead.
 */
export const fakeSha256: Sha256 = {
  hash(data: string): Promise<string> {
    let hash = 5381;
    for (let i = 0; i < data.length; i++) {
      hash = ((hash << 5) + hash) ^ data.charCodeAt(i);
      hash = hash & 0xffffffff; // keep as 32-bit
    }
    // pad to 64 hex chars so it looks like a SHA-256 hex digest
    const hex = (hash >>> 0).toString(16).padStart(8, "0");
    return Promise.resolve(hex.padStart(64, "0"));
  },
};
