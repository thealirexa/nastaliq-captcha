/**
 * Server-side challenge record. The numeric answer is never stored in plaintext.
 */
export interface StoredChallenge {
  /** HMAC-SHA256 digest of `token:answer`. */
  answerHash: Buffer;
  /** Persian text rendered into the CAPTCHA image. */
  persianText: string;
  /** Unix timestamp (ms) after which the challenge is invalid. */
  expiresAt: number;
  /** Whether this challenge has already been verified (one-time use). */
  used: boolean;
}

export interface ChallengeStore {
  set(token: string, challenge: StoredChallenge): void;
  get(token: string): StoredChallenge | undefined;
  delete(token: string): void;
}

/**
 * Default in-memory store suitable for single-process deployments.
 * For multi-instance production setups, provide a Redis-backed `ChallengeStore`.
 */
export class InMemoryChallengeStore implements ChallengeStore {
  private challenges = new Map<string, StoredChallenge>();

  set(token: string, challenge: StoredChallenge): void {
    this.challenges.set(token, challenge);
  }

  get(token: string): StoredChallenge | undefined {
    const challenge = this.challenges.get(token);
    if (!challenge) {
      return undefined;
    }

    if (Date.now() > challenge.expiresAt) {
      this.challenges.delete(token);
      return undefined;
    }

    return challenge;
  }

  delete(token: string): void {
    this.challenges.delete(token);
  }
}
