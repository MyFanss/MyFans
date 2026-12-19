/**
 * Parse the CORS origin allowlist from the environment.
 *
 * `CORS_ORIGINS` is a comma-separated list of exact origins (scheme + host +
 * optional port), e.g. `https://app.example.com,https://staging.example.com`.
 * Preview deploys can append their own origin without code changes. A single
 * `*` entry is preserved so the boot guard in app.module.ts can reject the unsafe
 * wildcard-with-credentials combination in production.
 */
export function parseCorsOrigins(): string[] {
  return (process.env.CORS_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
}
