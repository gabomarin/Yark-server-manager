import { describe, expect, it } from "vitest";
import { buildPreviewEffectsSummary } from "@shared/ini/preview-effects";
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
    expect(summary.pending.maxWildLevel).toBe(150);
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
  });

  it("keeps absent rates labeled Unset and uses preview fallback for in-game math only", () => {
    const current = payload({
      game: "[/script/shootergame.shootergamemode]\nbUseSingleplayerSettings=True\n",
    });
    const summary = buildPreviewEffectsSummary(current, current);
    const hatch = summary.current.rates.find((row) => row.settingId === "eggHatchRate");

    expect(hatch?.configuredLabel).toBe("Unset");
    expect(hatch?.inGameLabel).toBe("≈9×");
    expect(hatch?.resolution.pendingWriteValue).toBeNull();
    expect(hatch?.resolution.baseSource).toBe("previewFallback");
  });

  it("describes map-dependent difficulty when OverrideOfficialDifficulty is absent", () => {
    const current = payload({
      gameUserSettings: "[ServerSettings]\nDifficultyOffset=1\n",
    });
    const summary = buildPreviewEffectsSummary(current, current);

    expect(summary.current.maxWildLevel).toBeNull();
    expect(summary.current.difficultyLabel).toContain("map-dependent");
  });
});
