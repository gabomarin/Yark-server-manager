import { describe, expect, it } from "vitest";
import { asaApiPluginLiveRconCommand } from "../../src/shared/asa-api/asa-api-plugin-rcon";

describe("asaApiPluginLiveRconCommand", () => {
  it("builds load and unload commands for a safe plugin folder name", () => {
    expect(asaApiPluginLiveRconCommand("load", "Permissions")).toBe("plugins.load Permissions");
    expect(asaApiPluginLiveRconCommand("unload", "ArkShop")).toBe("plugins.unload ArkShop");
  });

  it("trims whitespace around the plugin name", () => {
    expect(asaApiPluginLiveRconCommand("load", "  AdvancedMessages  ")).toBe("plugins.load AdvancedMessages");
  });

  it("rejects empty or path-like names", () => {
    expect(asaApiPluginLiveRconCommand("load", "")).toBeNull();
    expect(asaApiPluginLiveRconCommand("load", "   ")).toBeNull();
    expect(asaApiPluginLiveRconCommand("unload", "Plugins\\Evil")).toBeNull();
    expect(asaApiPluginLiveRconCommand("unload", "../Evil")).toBeNull();
    expect(asaApiPluginLiveRconCommand("load", ".")).toBeNull();
  });
});
