import { describe, expect, it } from "vitest";
import { buildPreviewEffectsSummary, previewEffectsRateChanged } from "@shared/ini/preview-effects";
import type { ServerIniPayload } from "@shared/types";

function payload(partial: Partial<ServerIniPayload>): ServerIniPayload {
  return {
    gameUserSettings: partial.gameUserSettings ?? "",
    game: partial.game ?? "",
  };
}

describe("preview-effects summary (PINI-008 / #728)", () => {
  it("reports matching Current and Pending when payloads are identical", () => {
    const same = payload({
      gameUserSettings: "[ServerSettings]\nTamingSpeedMultiplier=2\nOverrideOfficialDifficulty=5\n",
      game: "[/script/shootergame.shootergamemode]\nbUseSingleplayerSettings=True\nEggHatchSpeedMultiplier=1\n",
    });
    const summary = buildPreviewEffectsSummary(same, same);

    expect(summary.hasDifferences).toBe(false);
    expect(summary.current.singlePlayerSettings).toBe(true);
    expect(summary.pending.difficultyLabel).toContain("Level 150");
    expect(summary.current.rates.find((row) => row.settingId === "tamingRate")?.inGameLabel).toBe("≈5×");
  });

  it("flags differences when Single Player or rates change in the draft", () => {
    const current = payload({
      gameUserSettings: "[ServerSettings]\nTamingSpeedMultiplier=1\nOverrideOfficialDifficulty=5\n",
      game: "[/script/shootergame.shootergamemode]\nbUseSingleplayerSettings=False\n",
    });
    const pending = payload({
      gameUserSettings: "[ServerSettings]\nTamingSpeedMultiplier=2\nOverrideOfficialDifficulty=5\n",
      game: "[/script/shootergame.shootergamemode]\nbUseSingleplayerSettings=True\n",
    });
    const summary = buildPreviewEffectsSummary(current, pending);

    expect(summary.hasDifferences).toBe(true);
    expect(summary.current.singlePlayerSettings).toBe(false);
    expect(summary.pending.singlePlayerSettings).toBe(true);
    const currentTaming = summary.current.rates.find((row) => row.settingId === "tamingRate");
    const pendingTaming = summary.pending.rates.find((row) => row.settingId === "tamingRate");
    expect(currentTaming?.configuredLabel).toBe("1×");
    expect(currentTaming?.inGameLabel).toBeNull();
    expect(pendingTaming?.configuredLabel).toBe("2×");
    expect(pendingTaming?.inGameLabel).toBe("≈5×");
    expect(currentTaming && pendingTaming && previewEffectsRateChanged(currentTaming, pendingTaming)).toBe(true);
  });

  it("keeps absent rates labeled Unset and uses preview fallback for in-game math only", () => {
    const current = payload({
      game: "[/script/shootergame.shootergamemode]\nbUseSingleplayerSettings=True\n",
    });
    const summary = buildPreviewEffectsSummary(current, current);
    const hatch = summary.current.rates.find((row) => row.settingId === "eggHatchRate");

    expect(hatch?.configuredLabel).toBe("Unset");
    expect(hatch?.configured).toEqual({ kind: "absent" });
    expect(hatch?.inGameLabel).toBe("≈9×");
  });

  it("describes map-dependent difficulty when OverrideOfficialDifficulty is absent", () => {
    const current = payload({
      gameUserSettings: "[ServerSettings]\nDifficultyOffset=1\n",
    });
    const summary = buildPreviewEffectsSummary(current, current);

    expect(summary.current.difficultyLabel).toContain("map-dependent");
    expect(summary.current.difficultyCompareKey).toBe("offset:1");
  });

  it("uses the last duplicate assignment, matching editor precedence", () => {
    const current = payload({
      gameUserSettings: "[ServerSettings]\nTamingSpeedMultiplier=1\nTamingSpeedMultiplier=4\n",
    });
    const summary = buildPreviewEffectsSummary(current, current);
    const taming = summary.current.rates.find((row) => row.settingId === "tamingRate");

    expect(taming?.configured).toEqual({ kind: "present", value: 4 });
    expect(taming?.configuredLabel).toBe("4×");
  });

  it("detects tiny numeric rate and difficulty changes that round to the same label", () => {
    const current = payload({
      gameUserSettings: "[ServerSettings]\nTamingSpeedMultiplier=1.00001\nOverrideOfficialDifficulty=5.00001\n",
    });
    const pending = payload({
      gameUserSettings: "[ServerSettings]\nTamingSpeedMultiplier=1.00002\nOverrideOfficialDifficulty=5.00002\n",
    });
    const summary = buildPreviewEffectsSummary(current, pending);

    expect(summary.hasDifferences).toBe(true);
    const currentTaming = summary.current.rates.find((row) => row.settingId === "tamingRate");
    const pendingTaming = summary.pending.rates.find((row) => row.settingId === "tamingRate");
    expect(currentTaming?.configuredLabel).toBe(pendingTaming?.configuredLabel);
    expect(currentTaming && pendingTaming && previewEffectsRateChanged(currentTaming, pendingTaming)).toBe(true);
  });
});
