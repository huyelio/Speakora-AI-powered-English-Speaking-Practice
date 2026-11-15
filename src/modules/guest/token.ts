import { createHash, randomBytes } from "node:crypto";

/** A random guest token for the cookie, and the SHA-256 that is the only form stored in the database. */
export function createGuestCredentials() {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashToken(token) };
}

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}
