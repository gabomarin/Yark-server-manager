import { describe, expect, it } from "vitest";
import {
  EFFECTIVE_RATE_PREVIEW_FALLBACK,
  SINGLE_PLAYER_RATE_FACTORS,
  formatConfiguredRateLabel,
  formatEffectiveRateLabel,
  formatInGameApproxRateLabel,
  formatInGameChangeLine,
  formatSinglePlayerMultiplyTooltip,
  isEffectiveRateSettingId,
  resolveEffectiveRate,
  resolvePresentEffectiveRate,
} from "@shared/ini/effective-settings";

describe("effective-settings engine (PINI-006 / #726)", () => {
  it("recognizes curated rate setting ids", () => {
    expect(isEffectiveRateSettingId("tamingRate")).toBe(true);
    expect(isEffectiveRateSettingId("xpRate")).toBe(false);
  });

  it("returns configured value unchanged when Single Player is off", () => {
    const result = resolvePresentEffectiveRate("tamingRate", 2, false);

    expect(result.baseSource).toBe("configured");
    expect(result.baseValue).toBe(2);
    expect(result.transforms).toEqual([]);
    expect(result.effectiveValue).toBe(2);
    expect(result.pendingWriteValue).toBe(2);
    expect(result.confidence).toBe("verified");
    expect(formatEffectiveRateLabel(result)).toBe("2×");
  });

  it("applies verified Single Player multiply factors for present values", () => {
    const cases = [
      ["tamingRate", 2, 5] as const,
      ["eggHatchRate", 1, 9] as const,
      ["maturationRate", 1, 35] as const,
      ["matingIntervalMultiplier", 1, 0.15] as const,
      ["cuddleIntervalMultiplier", 1, 0.17] as const,
    ];

    for (const [settingId, configured, expected] of cases) {
      const result = resolvePresentEffectiveRate(settingId, configured, true);
      expect(result.transforms).toEqual([
        {
          id: "singlePlayerMultiply",
          label: "Single Player settings multiply",
          factor: SINGLE_PLAYER_RATE_FACTORS[settingId],
        },
      ]);
      expect(result.effectiveValue).toBeCloseTo(expected, 10);
      expect(result.pendingWriteValue).toBe(configured);
      expect(formatEffectiveRateLabel(result)).toContain("→");
    }
  });

  it("formats configured and in-game labels without chaining for Review", () => {
    const result = resolvePresentEffectiveRate("tamingRate", 1, true);
    expect(formatConfiguredRateLabel(1)).toBe("1×");
    expect(formatInGameApproxRateLabel(result)).toBe("≈2.5×");
    expect(formatEffectiveRateLabel(result)).toBe("1× → ≈2.5×");
    expect(formatSinglePlayerMultiplyTooltip(2.5)).toBe("With single-player on, the game multiplies this by 2.5×.");
    expect(formatInGameChangeLine(undefined, "≈0.015×")).toBe("About ≈0.015× in game");
    expect(formatInGameChangeLine("≈2.5×", "≈5×")).toBe("About ≈2.5× → ≈5× in game");
    expect(formatInGameChangeLine("≈2.5×", undefined)).toBe("Was about ≈2.5× in game");
  });

  it("keeps absence distinct and never invents a pending write from preview fallback", () => {
    const result = resolveEffectiveRate({
      settingId: "eggHatchRate",
      configured: { kind: "absent" },
      singlePlayerSettings: true,
    });

    expect(result.configured).toEqual({ kind: "absent" });
    expect(result.baseSource).toBe("previewFallback");
    expect(result.baseValue).toBe(EFFECTIVE_RATE_PREVIEW_FALLBACK);
    expect(result.effectiveValue).toBe(SINGLE_PLAYER_RATE_FACTORS.eggHatchRate);
    expect(result.pendingWriteValue).toBeNull();
    expect(result.diagnostics.some((d) => d.code === "preview_fallback")).toBe(true);
  });

  it("uses preview fallback without Single Player transforms when SP is off and key is absent", () => {
    const result = resolveEffectiveRate({
      settingId: "maturationRate",
      configured: { kind: "absent" },
      singlePlayerSettings: false,
    });

    expect(result.effectiveValue).toBe(EFFECTIVE_RATE_PREVIEW_FALLBACK);
    expect(result.transforms).toEqual([]);
    expect(result.pendingWriteValue).toBeNull();
  });

  it("rejects non-positive or non-finite configured values for preview math and pending writes", () => {
    for (const bad of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      const result = resolveEffectiveRate({
        settingId: "tamingRate",
        configured: { kind: "present", value: bad },
        singlePlayerSettings: true,
      });

      expect(result.configured).toEqual({ kind: "present", value: bad });
      expect(result.baseSource).toBe("previewFallback");
      expect(result.baseValue).toBe(EFFECTIVE_RATE_PREVIEW_FALLBACK);
      expect(result.effectiveValue).toBe(SINGLE_PLAYER_RATE_FACTORS.tamingRate);
      expect(result.pendingWriteValue).toBeNull();
      expect(result.diagnostics.some((d) => d.code === "invalid_configured")).toBe(true);
      expect(formatEffectiveRateLabel(result)).toBe("1× → ≈2.5×");
    }
  });

  it("omits in-game approx when the effective product overflows", () => {
    const result = resolvePresentEffectiveRate("maturationRate", Number.MAX_VALUE, true);

    expect(Number.isFinite(result.effectiveValue)).toBe(false);
    expect(result.confidence).toBe("unavailable");
    expect(result.diagnostics.some((d) => d.code === "effective_overflow")).toBe(true);
    expect(formatInGameApproxRateLabel(result)).toBeNull();
    expect(formatEffectiveRateLabel(result)).toBe(formatConfiguredRateLabel(Number.MAX_VALUE));
  });
});
