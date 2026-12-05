import { describe, expect, it } from "vitest";
import { writeIniPinnedValue } from "./iniPinnedWrite";

describe("writeIniPinnedValue", () => {
  it("updates an existing occurrence in place", () => {
    const text = "[ServerSettings]\nXPMultiplier=1\nXPMultiplier=2\n";
    const result = writeIniPinnedValue(text, "ServerSettings", "XPMultiplier", "9", 1);
    expect(result.writtenOccurrence).toBe(1);
    expect(result.nextText).toContain("XPMultiplier=9");
    expect(result.nextText).toContain("XPMultiplier=1");
  });

  it("inserts at occurrence 0 when the key is absent", () => {
    const text = "[ServerSettings]\nTamingSpeedMultiplier=1\n";
    const result = writeIniPinnedValue(text, "ServerSettings", "XPMultiplier", "True", 2);
    expect(result.writtenOccurrence).toBe(0);
    expect(result.nextText).toContain("XPMultiplier=True");
  });

  it("appends when a higher occurrence is missing but the first exists", () => {
    const text = "[ServerSettings]\nXPMultiplier=1\n";
    const result = writeIniPinnedValue(text, "ServerSettings", "XPMultiplier", "2", 3);
    expect(result.writtenOccurrence).toBe(1);
    expect(result.nextText).toMatch(/XPMultiplier=1[\s\S]*XPMultiplier=2/);
  });
});
