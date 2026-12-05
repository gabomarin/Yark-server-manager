/** Live AsaApi plugin management via RCON (`plugins.load` / `plugins.unload`). */

export type AsaApiPluginLiveAction = "load" | "unload" | "reload";

/**
 * Build AsaApi RCON command(s) for a plugin folder / DLL basename.
 * Reload is unload then load (AsaApi has no `plugins.reload`).
 * Returns null when the name is empty or unsafe (path separators / `..`).
 */
export function asaApiPluginLiveRconCommands(
  action: AsaApiPluginLiveAction,
  pluginName: string,
): readonly string[] | null {
  const name = pluginName.trim();
  if (name.length === 0) return null;
  if (/[\\/]/.test(name) || name.includes("..") || name === ".") return null;
  if (action === "reload") {
    return [`plugins.unload ${name}`, `plugins.load ${name}`];
  }
  return [`plugins.${action} ${name}`];
}

/** Single-command helper for load/unload (not reload). */
export function asaApiPluginLiveRconCommand(
  action: Exclude<AsaApiPluginLiveAction, "reload">,
  pluginName: string,
): string | null {
  const commands = asaApiPluginLiveRconCommands(action, pluginName);
  return commands?.[0] ?? null;
}
