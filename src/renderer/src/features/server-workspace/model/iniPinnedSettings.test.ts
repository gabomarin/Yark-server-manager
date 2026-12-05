import { afterEach, describe, expect, it } from "vitest";
import {
  INI_PINNED_MAX,
  INI_PINNED_STORAGE_KEY,
  iniSemanticOpMatchesPin,
  isIniSettingPinned,
  normalizeIniPinnedSettings,
  readIniPinnedSettings,
  remapIniPinnedOccurrence,
  resetIniPinnedSettingsCacheForTests,
  toggleIniPinnedSetting,
  writeIniPinnedSettings,
} from "./iniPinnedSettings";

afterEach(() => {
  window.localStorage.removeItem(INI_PINNED_STORAGE_KEY);
  resetIniPinnedSettingsCacheForTests();
});

describe("normalizeIniPinnedSettings", () => {
  it("keeps newest-first order, dedupes, and drops junk", () => {
    expect(
      normalizeIniPinnedSettings([
        { fileKey: "gameUserSettings", section: "ServerSettings", key: "XPMultiplier", occurrence: 0 },
        {
          fileKey: "game",
          section: "/script/shootergame.shootergamemode",
          key: "BabyMatureSpeedMultiplier",
          occurrence: 0,
        },
        { fileKey: "gameUserSettings", section: "ServerSettings", key: "XPMultiplier", occurrence: 0 },
        { fileKey: "nope", section: "x", key: "y", occurrence: 0 },
        { fileKey: "game", section: "ServerSettings", key: "Foo", occurrence: -1 },
        null,
        {
          fileKey: "gameUserSettings",
          section: "  ServerSettings  ",
          key: "  TamingSpeedMultiplier  ",
          occurrence: 1,
        },
      ]),
    ).toEqual([
      { fileKey: "gameUserSettings", section: "ServerSettings", key: "XPMultiplier", occurrence: 0 },
      {
        fileKey: "game",
        section: "/script/shootergame.shootergamemode",
        key: "BabyMatureSpeedMultiplier",
        occurrence: 0,
      },
      { fileKey: "gameUserSettings", section: "ServerSettings", key: "TamingSpeedMultiplier", occurrence: 1 },
    ]);
  });

  it("caps at the configured maximum", () => {
    const raw = Array.from({ length: INI_PINNED_MAX + 5 }, (_, index) => ({
      fileKey: "gameUserSettings" as const,
      section: "ServerSettings",
      key: `Key${index}`,
      occurrence: 0,
    }));
    const next = normalizeIniPinnedSettings(raw);
    expect(next).toHaveLength(INI_PINNED_MAX);
    expect(next[0]?.key).toBe("Key0");
    expect(next[INI_PINNED_MAX - 1]?.key).toBe(`Key${INI_PINNED_MAX - 1}`);
  });

  it("returns an empty list for a non-positive cap", () => {
    expect(
      normalizeIniPinnedSettings(
        [{ fileKey: "gameUserSettings", section: "ServerSettings", key: "XPMultiplier", occurrence: 0 }],
        0,
      ),
    ).toEqual([]);
  });

  it("keeps valueHint when present", () => {
    expect(
      normalizeIniPinnedSettings([
        {
          fileKey: "gameUserSettings",
          section: "ServerSettings",
          key: "XPMultiplier",
          occurrence: 0,
          valueHint: "2.0",
        },
      ]),
    ).toEqual([
      {
        fileKey: "gameUserSettings",
        section: "ServerSettings",
        key: "XPMultiplier",
        occurrence: 0,
        valueHint: "2.0",
      },
    ]);
  });
});

describe("toggleIniPinnedSetting", () => {
  it("pins to the front and unpins an existing entry", () => {
    const first = toggleIniPinnedSetting([], {
      fileKey: "gameUserSettings",
      section: "ServerSettings",
      key: "XPMultiplier",
      occurrence: 0,
      value: "2.0",
    });
    expect(first).toEqual([
      {
        fileKey: "gameUserSettings",
        section: "ServerSettings",
        key: "XPMultiplier",
        occurrence: 0,
        valueHint: "2.0",
      },
    ]);

    const second = toggleIniPinnedSetting(first, {
      fileKey: "game",
      section: "ServerSettings",
      key: "HarvestAmountMultiplier",
      occurrence: 0,
    });
    expect(second).toEqual([
      { fileKey: "game", section: "ServerSettings", key: "HarvestAmountMultiplier", occurrence: 0 },
      {
        fileKey: "gameUserSettings",
        section: "ServerSettings",
        key: "XPMultiplier",
        occurrence: 0,
        valueHint: "2.0",
      },
    ]);

    const unpinned = toggleIniPinnedSetting(second, {
      fileKey: "game",
      section: "ServerSettings",
      key: "HarvestAmountMultiplier",
      occurrence: 0,
    });
    expect(unpinned).toEqual([
      {
        fileKey: "gameUserSettings",
        section: "ServerSettings",
        key: "XPMultiplier",
        occurrence: 0,
        valueHint: "2.0",
      },
    ]);
  });

  it("drops the oldest pin when the cap is reached", () => {
    const filled = Array.from({ length: INI_PINNED_MAX }, (_, index) => ({
      fileKey: "gameUserSettings" as const,
      section: "ServerSettings",
      key: `Key${index}`,
      occurrence: 0,
    }));
    const next = toggleIniPinnedSetting(filled, {
      fileKey: "game",
      section: "ServerSettings",
      key: "NewPin",
      occurrence: 0,
    });
    expect(next).toHaveLength(INI_PINNED_MAX);
    expect(next[0]).toEqual({ fileKey: "game", section: "ServerSettings", key: "NewPin", occurrence: 0 });
    expect(next.some((pin) => pin.key === `Key${INI_PINNED_MAX - 1}`)).toBe(false);
  });
});

describe("read/write IniPinnedSettings", () => {
  it("persists pins and reports membership", () => {
    writeIniPinnedSettings([
      { fileKey: "gameUserSettings", section: "ServerSettings", key: "XPMultiplier", occurrence: 0 },
    ]);
    const pins = readIniPinnedSettings();
    expect(pins).toHaveLength(1);
    expect(
      isIniSettingPinned(pins, {
        fileKey: "gameUserSettings",
        section: "ServerSettings",
        key: "XPMultiplier",
        occurrence: 0,
      }),
    ).toBe(true);
    expect(
      isIniSettingPinned(pins, {
        fileKey: "game",
        section: "ServerSettings",
        key: "XPMultiplier",
        occurrence: 0,
      }),
    ).toBe(false);
  });
});

describe("remapIniPinnedOccurrence", () => {
  it("retargets a missing duplicate pin to the written occurrence", () => {
    const pins = [
      { fileKey: "gameUserSettings" as const, section: "ServerSettings", key: "XPMultiplier", occurrence: 3 },
    ];
    expect(remapIniPinnedOccurrence(pins, pins[0]!, 1)).toEqual([
      { fileKey: "gameUserSettings", section: "ServerSettings", key: "XPMultiplier", occurrence: 1 },
    ]);
  });
});

describe("iniSemanticOpMatchesPin", () => {
  it("matches file/section/key/occurrence case-insensitively for names", () => {
    const pins = [
      { fileKey: "gameUserSettings" as const, section: "ServerSettings", key: "XPMultiplier", occurrence: 0 },
    ];
    expect(
      iniSemanticOpMatchesPin(
        { fileKey: "gameUserSettings", section: "serversettings", key: "xpmultiplier", occurrence: 0 },
        pins,
      ),
    ).toBe(true);
    expect(
      iniSemanticOpMatchesPin(
        { fileKey: "gameUserSettings", section: "ServerSettings", key: "XPMultiplier", occurrence: 1 },
        pins,
      ),
    ).toBe(false);
  });
});
