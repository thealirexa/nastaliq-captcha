import { createHmac, timingSafeEqual } from "crypto";

/**
 * Derives an HMAC-SHA256 digest of the CAPTCHA answer for a given token.
 * The raw answer is never stored — only this hash is persisted.
 */
export function hashAnswer(secret: string, token: string, answer: number): Buffer {
  return createHmac("sha256", secret).update(`${token}:${answer}`).digest();
}

/**
 * Compares a candidate answer hash against the stored hash in constant time.
 */
export function verifyAnswerHash(secret: string, token: string, userAnswer: number, storedHash: Buffer): boolean {
  const candidate = hashAnswer(secret, token, userAnswer);

  if (candidate.length !== storedHash.length) {
    return false;
  }

  return timingSafeEqual(candidate, storedHash);
}
