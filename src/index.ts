import { randomUUID } from "crypto";
import { CaptchaCore } from "./core/captcha";
import { ChallengeStore, InMemoryChallengeStore } from "./core/challenge-store";
import { CanvasRenderer } from "./renderers/canvas.renderer";
import { hashAnswer, verifyAnswerHash } from "./utils/challenge-crypto";

/** Runtime brand marker — keeps server handles distinct from client payloads. */
const SERVER_ONLY_BRAND = Symbol("nastaliq-captcha.serverOnly");

/**
 * Opaque server-side challenge handle. Safe to keep in server memory/session,
 * but must never be serialized to the client alongside the rendered image.
 *
 * Use `challenge.token` when the client needs an identifier for verification.
 */
export interface ServerCaptchaChallenge {
  readonly [SERVER_ONLY_BRAND]: true;
  /** Public challenge identifier — safe to send to the client. */
  readonly token: string;
}

/**
 * Optional sizing configuration for a rendered CAPTCHA image.
 */
export interface CaptchaConfig {
  /** Image width in pixels. Defaults to 200. */
  width?: number;
  /** Image height in pixels. Defaults to 60. */
  height?: number;
  /** Optional difficulty level (0–10) controlling visual distortion. */
  difficulty?: number;
}

/**
 * Configuration for creating a new CAPTCHA challenge.
 */
export interface CaptchaCreateConfig extends CaptchaConfig {
  /** Inclusive lower bound for the random number. Defaults to 1000. */
  min?: number;
  /** Inclusive upper bound for the random number. Defaults to 99_999. */
  max?: number;
  /** Challenge lifetime in seconds. Defaults to 120. */
  ttlSeconds?: number;
}

export type CaptchaVerifyReason = "not_found" | "expired" | "already_used" | "invalid_answer";

export interface CaptchaVerifyResult {
  valid: boolean;
  reason?: CaptchaVerifyReason;
}

export interface NastaliqCaptchaOptions {
  /**
   * Secret key used to HMAC-hash answers. Use a long random string and keep
   * it out of source control (e.g. `process.env.CAPTCHA_SECRET`).
   */
  secret: string;
  /**
   * Optional challenge store. Defaults to an in-memory store suitable for
   * single-process deployments. Use Redis or similar for multi-instance apps.
   */
  store?: ChallengeStore;
}

const DEFAULT_TTL_SECONDS = 120;

function asServerChallenge(token: string): ServerCaptchaChallenge {
  return { token, [SERVER_ONLY_BRAND]: true } as ServerCaptchaChallenge;
}

function resolveDimensions(config?: CaptchaConfig) {
  return {
    width: config?.width ?? 200,
    height: config?.height ?? 60,
    difficulty: config?.difficulty ?? 5,
  };
}

/**
 * Generates Nastaliq-script CAPTCHAs with a split create / render / verify flow
 * so the answer is never returned alongside the image.
 *
 * Usage:
 *   const captcha = new NastaliqCaptcha({ secret: process.env.CAPTCHA_SECRET! });
 *
 *   const challenge = captcha.create({ min: 1000, max: 50_000, ttlSeconds: 120 });
 *   const image = captcha.render(challenge, { width: 240, height: 80 });
 *   // send challenge.token + image to the client (never the raw answer)
 *
 *   const result = captcha.verify(challenge, userAnswer);
 */
export class NastaliqCaptcha {
  private core: CaptchaCore;
  private renderer: CanvasRenderer;
  private store: ChallengeStore;
  private secret: string;

  constructor(options: NastaliqCaptchaOptions) {
    if (!options.secret || options.secret.length < 16) {
      throw new Error("NastaliqCaptcha requires a secret of at least 16 characters");
    }

    this.secret = options.secret;
    this.store = options.store ?? new InMemoryChallengeStore();
    this.core = new CaptchaCore();
    this.renderer = new CanvasRenderer();
  }

  /**
   * Creates a new challenge and stores a hashed answer server-side.
   * Returns a server-only handle — use `.render()` to produce the image.
   */
  create(config?: CaptchaCreateConfig): ServerCaptchaChallenge {
    const token = randomUUID();
    const ttlSeconds = config?.ttlSeconds ?? DEFAULT_TTL_SECONDS;
    const challenge = this.core.create({ min: config?.min, max: config?.max });

    this.store.set(token, {
      answerHash: hashAnswer(this.secret, token, challenge.raw),
      persianText: challenge.answer,
      expiresAt: Date.now() + ttlSeconds * 1000,
      used: false,
    });

    return asServerChallenge(token);
  }

  /**
   * Renders the CAPTCHA image for a previously created challenge.
   * The numeric answer is never included in the return value.
   */
  render(challenge: ServerCaptchaChallenge, config?: CaptchaConfig): Buffer {
    const stored = this.store.get(challenge.token);

    if (!stored) {
      throw new Error("Challenge not found or expired");
    }

    const { width, height, difficulty } = resolveDimensions(config);
    return this.renderer.render(stored.persianText, width, height, difficulty);
  }

  /**
   * Verifies a user-submitted answer against a challenge.
   * Each challenge is single-use and expires after `ttlSeconds`.
   */
  verify(challengeOrToken: ServerCaptchaChallenge | string, userAnswer: number): CaptchaVerifyResult {
    const token = typeof challengeOrToken === "string" ? challengeOrToken : challengeOrToken.token;
    const stored = this.store.get(token);

    if (!stored) {
      return { valid: false, reason: "not_found" };
    }

    if (stored.used) {
      return { valid: false, reason: "already_used" };
    }

    if (Date.now() > stored.expiresAt) {
      this.store.delete(token);
      return { valid: false, reason: "expired" };
    }

    if (!Number.isInteger(userAnswer)) {
      return { valid: false, reason: "invalid_answer" };
    }

    const valid = verifyAnswerHash(this.secret, token, userAnswer, stored.answerHash);

    if (!valid) {
      return { valid: false, reason: "invalid_answer" };
    }

    stored.used = true;

    return { valid: true };
  }
}

export { ChallengeStore, InMemoryChallengeStore } from "./core/challenge-store";
