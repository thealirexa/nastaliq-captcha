# nastaliq-captcha

Generate CAPTCHA images using random numbers spelled out in **Persian (Farsi) words**, rendered in the Nastaliq script with randomized colors, noise, and rotation to resist OCR.

> **Note:** This README assumes the package is published as `nastaliq-captcha`. Adjust the install command below if your `package.json` uses a different name.

---

## Features

- 🔢 Random number generated with `crypto.randomInt` (cryptographically secure, not predictable)
- 🔐 **Split create / render / verify API** — the answer is never returned alongside the image
- 🧂 Answers stored as **HMAC-SHA256 hashes** (raw number never persisted in plaintext)
- ⏱ Built-in **TTL** and **one-time** challenge tokens
- 📏 **Configurable number range** (default 1,000–99,999 — ~98k possibilities)
- 🖋 Rendered as Persian words in the Nastaliq font, not digits — harder for digit-based OCR to crack
- 🎨 Randomized background/foreground colors with a built-in contrast check, so the text never becomes unreadable
- 🌪 Visual noise: scattered dots + interference lines to defeat naive image-based bots
- 📐 Auto-fitting font size and slight random rotation for additional distortion
- 🖼 Outputs a plain PNG `Buffer` — works with any web framework

---

## Installation

```bash
npm install nastaliq-captcha
```

This package depends on [`canvas`](https://www.npmjs.com/package/canvas) for image rendering, which uses native bindings. On most systems this installs automatically via `npm install`, but if you hit build errors, see node-canvas's [platform-specific setup guide](https://github.com/Automattic/node-canvas#compiling) (Cairo/Pango system libraries are required on Linux/macOS).

---

## Quick start

```typescript
import { NastaliqCaptcha } from "nastaliq-captcha";

const captcha = new NastaliqCaptcha({
  secret: process.env.CAPTCHA_SECRET!, // at least 16 characters
});

// 1. Create a challenge (server-side only)
const challenge = captcha.create({
  min: 1000,
  max: 50_000,
  ttlSeconds: 120,
});

// 2. Render the image (answer is NOT in the return value)
const image = captcha.render(challenge, { width: 240, height: 80, difficulty: 5 });

// 3. Send only the token + image to the client
//    { challengeId: challenge.token, image: image.toString("base64") }

// 4. Verify the user's numeric answer (one-time use)
const result = captcha.verify(challenge, userAnswer);
// { valid: true } or { valid: false, reason: "invalid_answer" | "expired" | ... }
```

---

## Recommended usage in a web app

```typescript
import { NastaliqCaptcha } from "nastaliq-captcha";

const captcha = new NastaliqCaptcha({ secret: process.env.CAPTCHA_SECRET! });

// --- On challenge creation (e.g. GET /captcha) ---
app.get("/captcha", (req, res) => {
  const challenge = captcha.create({ ttlSeconds: 120 });
  const image = captcha.render(challenge);

  res.json({
    challengeId: challenge.token, // safe for the client
    image: image.toString("base64"),
  });
});

// --- On verification (e.g. POST /captcha/verify) ---
app.post("/captcha/verify", (req, res) => {
  const { challengeId, userAnswer } = req.body;
  const result = captcha.verify(challengeId, Number(userAnswer));

  res.json(result);
});
```

The library handles hashing, expiry, and one-time consumption internally. You still should add **rate limiting** at the HTTP layer to prevent brute-force attacks.

---

## API

### `new NastaliqCaptcha(options)`

| Option            | Type              | Required | Description                                                                 |
| ----------------- | ----------------- | -------- | --------------------------------------------------------------------------- |
| `options.secret`  | `string`          | Yes      | HMAC secret (≥ 16 chars). Keep out of source control.                       |
| `options.store`   | `ChallengeStore`  | No       | Custom store (default: in-memory). Use Redis for multi-instance deployments. |

### `.create(config?)`

Creates a challenge and stores a hashed answer server-side.

| Param               | Type     | Default   | Description                                                          |
| ------------------- | -------- | --------- | -------------------------------------------------------------------- |
| `config.min`        | `number` | `1000`    | Inclusive lower bound for the random number                          |
| `config.max`        | `number` | `99999`   | Inclusive upper bound for the random number                          |
| `config.ttlSeconds` | `number` | `120`     | Challenge lifetime in seconds                                        |
| `config.width`      | `number` | —         | Ignored at create time; pass to `.render()` instead                  |
| `config.height`     | `number` | —         | Ignored at create time; pass to `.render()` instead                  |
| `config.difficulty` | `number` | —       | Ignored at create time; pass to `.render()` instead                  |

**Returns** `ServerCaptchaChallenge` — a server-only handle with a `token` field. Never send this object wholesale to the client; expose only `challenge.token` if needed.

### `.render(challenge, config?)`

Renders the CAPTCHA image for a previously created challenge.

| Param               | Type     | Default | Description                                                                                     |
| ------------------- | -------- | ------- | ----------------------------------------------------------------------------------------------- |
| `config.width`      | `number` | `200`   | Output image width in pixels                                                                    |
| `config.height`     | `number` | `60`    | Output image height in pixels                                                                   |
| `config.difficulty` | `number` | `5`     | Visual distortion level from `0` (minimal) to `10` (maximum)                                    |

**Returns** `Buffer` — PNG image buffer. Contains **no answer**.

### `.verify(challengeOrToken, userAnswer)`

Verifies a user-submitted numeric answer. Each challenge is **single-use** and expires after `ttlSeconds`.

**Returns** `{ valid: boolean; reason?: string }`

| `reason`          | Meaning                                      |
| ----------------- | -------------------------------------------- |
| `not_found`       | Token unknown or already consumed / expired  |
| `expired`         | Challenge TTL elapsed                        |
| `already_used`    | Challenge was already verified successfully  |
| `invalid_answer`  | Wrong number submitted                       |

---

## How it works

1. **`CaptchaCore`** picks a random number in the configured range and converts it to Persian words via `numberToPersian()`.
2. **`NastaliqCaptcha.create()`** stores an HMAC hash of the answer (never the raw number) with a UUID token and expiry.
3. **`CanvasRenderer`** draws the Persian text onto a canvas with noise, distortion, and contrast-checked colors.
4. **`NastaliqCaptcha.verify()`** checks the user's answer against the hash in constant time, then deletes the challenge.

```
NastaliqCaptcha.create()   → ServerCaptchaChallenge (token only)
NastaliqCaptcha.render()   → PNG Buffer (no answer)
NastaliqCaptcha.verify()   → { valid } (one-time, TTL-enforced)
```

---

## Testing

```bash
npm install -D jest ts-jest @types/jest typescript @types/node
npx jest
```

Tests mock the native `canvas` dependency, so the suite runs without needing Cairo/Pango or the Nastaliq font file installed.

---

## Requirements

- Node.js (with `crypto.randomInt` support — Node 14.10+)
- A Nastaliq-compatible `.ttf` font file at `src/assets/fonts/nastaliq.ttf` (bundled with the package)

---

## License

Nastaliq CAPTCHA is source-available package. The source code is publicly visible for transparency and contribution purposes, but redistribution, derivative works, and competing products are prohibited without permission.
