import { randomInt } from "crypto";
import { numberToPersian } from "../utils/number-to-persian";

/**
 * The result of generating a CAPTCHA challenge.
 */
export interface CaptchaChallenge {
  /** The Persian word form of the number — what gets rendered as the image text. */
  answer: string;
  /** The raw numeric value the answer was derived from. */
  raw: number;
}

export interface CaptchaRange {
  /** Inclusive lower bound. Defaults to 1000. */
  min?: number;
  /** Inclusive upper bound. Defaults to 99_999. */
  max?: number;
}

const DEFAULT_MIN = 1000;
const DEFAULT_MAX = 99_999;
const MAX_SUPPORTED_VALUE = 999_999;

/**
 * Generates the underlying "challenge" for a CAPTCHA: a random number and
 * its Persian word spelling. This class is purely concerned with producing
 * the answer — rendering it into an image is handled separately by a renderer
 * (see CanvasRenderer).
 */
export class CaptchaCore {
  /**
   * Creates a new challenge by picking a random number and converting it to
   * its Persian word form.
   *
   * Uses `crypto.randomInt` (cryptographically secure) rather than `Math.random`,
   * which matters here since this value is the actual CAPTCHA secret — it
   * should not be predictable.
   *
   * @returns An object containing the Persian text to render (`answer`) and
   *          the original number it came from (`raw`).
   */
  create(range?: CaptchaRange): CaptchaChallenge {
    const min = range?.min ?? DEFAULT_MIN;
    const max = range?.max ?? DEFAULT_MAX;

    if (!Number.isInteger(min) || !Number.isInteger(max)) {
      throw new Error("min and max must be integers");
    }

    if (min < 0 || max > MAX_SUPPORTED_VALUE) {
      throw new Error(`range must be between 0 and ${MAX_SUPPORTED_VALUE}`);
    }

    if (min >= max) {
      throw new Error("min must be less than max");
    }

    const number = randomInt(min, max + 1);
    const text = numberToPersian(number);

    return {
      answer: text,
      raw: number,
    };
  }
}
