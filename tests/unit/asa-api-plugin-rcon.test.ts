import { describe, expect, it } from "vitest";
import {
  asaApiPluginLiveRconCommand,
  asaApiPluginLiveRconCommands,
} from "../../src/shared/asa-api/asa-api-plugin-rcon";

describe("asaApiPluginLiveRconCommands", () => {
  it("builds load and unload commands for a safe plugin folder name", () => {
    expect(asaApiPluginLiveRconCommands("load", "Permissions")).toEqual(["plugins.load Permissions"]);
    expect(asaApiPluginLiveRconCommands("unload", "ArkShop")).toEqual(["plugins.unload ArkShop"]);
    expect(asaApiPluginLiveRconCommand("load", "Permissions")).toBe("plugins.load Permissions");
  });

  it("builds reload as unload then load", () => {
    expect(asaApiPluginLiveRconCommands("reload", "AdvancedMessages")).toEqual([
      "plugins.unload AdvancedMessages",
      "plugins.load AdvancedMessages",
    ]);
  });

  it("trims whitespace around the plugin name", () => {
    expect(asaApiPluginLiveRconCommands("load", "  AdvancedMessages  ")).toEqual(["plugins.load AdvancedMessages"]);
  });

  it("rejects empty or path-like names", () => {
    expect(asaApiPluginLiveRconCommands("load", "")).toBeNull();
    expect(asaApiPluginLiveRconCommands("load", "   ")).toBeNull();
    expect(asaApiPluginLiveRconCommands("unload", "Plugins\\Evil")).toBeNull();
    expect(asaApiPluginLiveRconCommands("unload", "../Evil")).toBeNull();
    expect(asaApiPluginLiveRconCommands("load", ".")).toBeNull();
  });
});
