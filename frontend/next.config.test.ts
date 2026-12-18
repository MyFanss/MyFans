import { describe, expect, it, afterEach } from "vitest";
import { getExtraConnectSrc } from "./next.config";

const ENV_KEYS = [
  "NODE_ENV",
  "NEXT_PUBLIC_EXTRA_CONNECT_SRC",
  "NEXT_PUBLIC_WALLETCONNECT_ENABLED",
  "NEXT_PUBLIC_WALLETCONNECT_RELAY_URL",
] as const;

const originalEnv: Record<string, string | undefined> = {};
for (const key of ENV_KEYS) {
  originalEnv[key] = process.env[key];
}

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (originalEnv[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = originalEnv[key];
    }
  }
});

describe("getExtraConnectSrc", () => {
  it("parses comma-separated env origins in non-production", () => {
    process.env.NODE_ENV = "development";
    process.env.NEXT_PUBLIC_EXTRA_CONNECT_SRC =
      "https://staging-api.example.com, https://relay.example.com";
    delete process.env.NEXT_PUBLIC_WALLETCONNECT_ENABLED;

    const result = getExtraConnectSrc();

    expect(result).toContain("https://staging-api.example.com");
    expect(result).toContain("https://relay.example.com");
  });

  it("ignores extra connect-src origins in production", () => {
    process.env.NODE_ENV = "production";
    process.env.NEXT_PUBLIC_EXTRA_CONNECT_SRC =
      "https://staging-api.example.com,https://unvetted.example.com";
    delete process.env.NEXT_PUBLIC_WALLETCONNECT_ENABLED;

    const result = getExtraConnectSrc();

    expect(result).not.toContain("https://staging-api.example.com");
    expect(result).not.toContain("https://unvetted.example.com");
    expect(result).not.toContain("*");
  });

  it("includes the WalletConnect relay only when the flag is enabled", () => {
    process.env.NODE_ENV = "development";
    delete process.env.NEXT_PUBLIC_EXTRA_CONNECT_SRC;
    process.env.NEXT_PUBLIC_WALLETCONNECT_RELAY_URL =
      "https://relay.walletconnect.com";

    process.env.NEXT_PUBLIC_WALLETCONNECT_ENABLED = "false";
    expect(getExtraConnectSrc()).not.toContain(
      "https://relay.walletconnect.com"
    );

    process.env.NEXT_PUBLIC_WALLETCONNECT_ENABLED = "true";
    expect(getExtraConnectSrc()).toContain("https://relay.walletconnect.com");
  });
});
