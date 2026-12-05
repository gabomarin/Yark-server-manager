import { describe, expect, it } from "vitest";
import { isPinnedStubUnsaved, resolvePinnedIniRows } from "./iniPinnedRows";

describe("resolvePinnedIniRows", () => {
  it("resolves cross-file pins and keeps missing keys as empty stubs", () => {
    const rows = resolvePinnedIniRows(
      [
        { fileKey: "gameUserSettings", section: "ServerSettings", key: "XPMultiplier", occurrence: 0 },
        {
          fileKey: "game",
          section: "/script/shootergame.shootergamemode",
          key: "BabyMatureSpeedMultiplier",
          occurrence: 0,
        },
        { fileKey: "gameUserSettings", section: "ServerSettings", key: "MissingOnDisk", occurrence: 0 },
      ],
      {
        gameUserSettings: "[ServerSettings]\nXPMultiplier=2.0\n",
        game: "[/script/shootergame.shootergamemode]\nBabyMatureSpeedMultiplier=1.5\n",
      },
    );

    expect(rows).toEqual([
      {
        fileKey: "gameUserSettings",
        section: "ServerSettings",
        key: "XPMultiplier",
        value: "2.0",
        occurrence: 0,
        duplicateCount: 1,
      },
      {
        fileKey: "game",
        section: "/script/shootergame.shootergamemode",
        key: "BabyMatureSpeedMultiplier",
        value: "1.5",
        occurrence: 0,
        duplicateCount: 1,
      },
      {
        fileKey: "gameUserSettings",
        section: "ServerSettings",
        key: "MissingOnDisk",
        value: "",
        occurrence: 0,
        duplicateCount: 1,
      },
    ]);
  });
});

describe("isPinnedStubUnsaved", () => {
  it("treats empty stubs as clean and filled stubs as dirty", () => {
    expect(isPinnedStubUnsaved({ value: "" }, false)).toBe(false);
    expect(isPinnedStubUnsaved({ value: "1" }, false)).toBe(true);
    expect(isPinnedStubUnsaved({ value: "1" }, true)).toBe(false);
  });
});

describe("valueHint reconciliation", () => {
  it("re-finds a duplicate after occurrence shift using valueHint", () => {
    const rows = resolvePinnedIniRows(
      [
        {
          fileKey: "gameUserSettings",
          section: "ServerSettings",
          key: "XPMultiplier",
          occurrence: 0,
          valueHint: "keep-me",
        },
      ],
      {
        gameUserSettings: "[ServerSettings]\nXPMultiplier=new-first\nXPMultiplier=keep-me\n",
        game: "",
      },
    );
    expect(rows[0]).toMatchObject({
      key: "XPMultiplier",
      value: "keep-me",
      occurrence: 1,
    });
  });
});
