import { describe, expect, it } from "vitest";
import { checkNetworkGuard } from "./networkGuard";

describe("checkNetworkGuard", () => {
  it("passes when the wallet network matches the plan network", () => {
    const result = checkNetworkGuard("TESTNET", "TESTNET");

    expect(result).toEqual({
      ok: true,
      expected: "TESTNET",
      actual: "TESTNET",
    });
  });

  it("normalizes raw network identifiers before comparing", () => {
    const result = checkNetworkGuard(
      "Test SDF Network ; September 2015",
      "testnet",
    );

    expect(result.ok).toBe(true);
    expect(result.expected).toBe("TESTNET");
    expect(result.actual).toBe("TESTNET");
  });

  it("fails when the wallet is connected to a different network", () => {
    const result = checkNetworkGuard("PUBLIC", "TESTNET");

    expect(result.ok).toBe(false);
    expect(result.expected).toBe("PUBLIC");
    expect(result.actual).toBe("TESTNET");
    expect(result.reason).toBe(
      "Wallet is on TESTNET but this plan settles on PUBLIC.",
    );
  });

  it("fails when the plan network is unknown", () => {
    const result = checkNetworkGuard("UNKNOWN", "TESTNET");

    expect(result.ok).toBe(false);
    expect(result.actual).toBe("TESTNET");
    expect(result.reason).toBe("Plan network is unknown or unsupported.");
  });

  it("fails when the wallet network cannot be determined", () => {
    const result = checkNetworkGuard("TESTNET", null);

    expect(result.ok).toBe(false);
    expect(result.expected).toBe("TESTNET");
    expect(result.actual).toBeNull();
    expect(result.reason).toBe("Wallet network could not be determined.");
  });
});
