import { describe, expect, it } from "vitest";
import { isNetworkMatch, normalizeNetwork } from "./networkGuard";

describe("normalizeNetwork", () => {
  it.each(["PUBLIC", "TESTNET", "FUTURENET", "STANDALONE"] as const)(
    "accepts the canonical enum value %s",
    (value) => {
      expect(normalizeNetwork(value)).toBe(value);
    },
  );

  it("is case- and whitespace-insensitive for names", () => {
    expect(normalizeNetwork("  testnet ")).toBe("TESTNET");
    expect(normalizeNetwork("Public")).toBe("PUBLIC");
    expect(normalizeNetwork("futurenet")).toBe("FUTURENET");
  });

  it.each([
    ["Public Global Stellar Network ; September 2015", "PUBLIC"],
    ["Test SDF Network ; September 2015", "TESTNET"],
    ["Test SDF Future Network ; October 2022", "FUTURENET"],
    ["Standalone Network ; February 2017", "STANDALONE"],
  ])("maps the passphrase %j to %s", (passphrase, expected) => {
    expect(normalizeNetwork(passphrase)).toBe(expected);
  });

  it("does not let a stray PUBLIC substring shadow another network", () => {
    expect(normalizeNetwork("Standalone Network ; PUBLIC")).toBe("STANDALONE");
    expect(normalizeNetwork("my public sandbox")).toBeNull();
  });

  it.each([null, undefined, "", "   ", "mainnet-ish", "Pi Network"])(
    "returns null for unrecognized input %j",
    (raw) => {
      expect(normalizeNetwork(raw)).toBeNull();
    },
  );
});

describe("isNetworkMatch", () => {
  it("is true when both sides normalize to the same network", () => {
    expect(isNetworkMatch("TESTNET", "Test SDF Network ; September 2015")).toBe(true);
    expect(isNetworkMatch("public", "PUBLIC")).toBe(true);
  });

  it("is false on a network mismatch", () => {
    expect(isNetworkMatch("PUBLIC", "TESTNET")).toBe(false);
  });

  it("is false when either side is unknown or missing", () => {
    expect(isNetworkMatch(null, "TESTNET")).toBe(false);
    expect(isNetworkMatch("TESTNET", undefined)).toBe(false);
    expect(isNetworkMatch("bogus", "bogus")).toBe(false);
  });

  it("always returns a strict boolean", () => {
    expect(typeof isNetworkMatch("TESTNET", "TESTNET")).toBe("boolean");
    expect(typeof isNetworkMatch(null, null)).toBe("boolean");
  });
});
