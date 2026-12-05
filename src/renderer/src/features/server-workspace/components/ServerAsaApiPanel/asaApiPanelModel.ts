import type { AsaApiPluginInfo } from "@shared/types";
import type { AsaApiPluginLiveAction } from "@shared/asa-api/asa-api-plugin-rcon";

/** localStorage: operator dismissed the ASA API experimental hint (#456). */
export const ASA_API_EXPERIMENTAL_HINT_STORAGE_KEY = "yark.asaApi.experimentalHint.dismissed.v1";

export type AsaApiBusyKind =
  "install" | "uninstall" | "addPlugin" | "deletePlugin" | "pluginToggle" | "pluginLive" | "flags" | "clearCache";

export type AsaApiConfirm =
  { kind: "uninstall" } | { kind: "clearCache" } | { kind: "deletePlugin"; plugin: AsaApiPluginInfo };

/** Operator-facing reason Live Load/Unload is unavailable (null = ready). */
export function asaApiPluginLiveBlockedReason(input: {
  serverRunning: boolean;
  rconConnected: boolean;
  plugin: Pick<AsaApiPluginInfo, "enabled" | "dllPresent">;
}): string | null {
  if (!input.plugin.enabled) {
    return "Turn the plugin On for next Start first (folder must be under Plugins).";
  }
  if (!input.plugin.dllPresent) {
    return "DLL missing — fix the plugin folder before live Load/Unload.";
  }
  if (!input.serverRunning) {
    return "Start the server and wait for RCON to use live Load/Unload.";
  }
  if (!input.rconConnected) {
    return "Waiting for RCON…";
  }
  return null;
}

export function asaApiPluginLiveActionLabel(action: AsaApiPluginLiveAction): string {
  return action === "load" ? "Load" : "Unload";
}

export function pluginCountLabel(plugins: AsaApiPluginInfo[]): string {
  const enabled = plugins.filter((p) => p.enabled).length;
  if (plugins.length === 0) return "None yet";
  return `${plugins.length} total · ${enabled} on`;
}

export function asaApiInjectLabel(asaOn: boolean, loaderOn: boolean): string {
  if (!asaOn) return "Off";
  return loaderOn ? "Loader" : "Version.dll";
}

export function asaApiConfirmCopy(confirm: AsaApiConfirm | null): {
  title: string;
  meta: string | undefined;
  confirmLabel: string;
  busyKind: AsaApiBusyKind | null;
} {
  if (confirm === null) {
    return {
      title: "",
      meta: undefined,
      confirmLabel: "Confirm",
      busyKind: null,
    };
  }
  if (confirm.kind === "uninstall") {
    return {
      title: "Remove Ark Server API?",
      meta: "Removes API files from this server folder",
      confirmLabel: "Remove",
      busyKind: "uninstall",
    };
  }
  if (confirm.kind === "clearCache") {
    return {
      title: "Clear download cache?",
      meta: "YARK app data only – not this server’s files",
      confirmLabel: "Clear cache",
      busyKind: "clearCache",
    };
  }
  return {
    title: `Delete ${confirm.plugin.name}?`,
    meta: "Deletes the plugin folder from this install",
    confirmLabel: "Delete plugin",
    busyKind: "deletePlugin",
  };
}
