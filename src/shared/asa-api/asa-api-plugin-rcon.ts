/** Live AsaApi plugin management via RCON (`plugins.load` / `plugins.unload`). */

export type AsaApiPluginLiveAction = "load" | "unload";

/**
 * Build the AsaApi RCON command for a plugin folder / DLL basename.
 * Returns null when the name is empty or unsafe (path separators / `..`).
 */
export function asaApiPluginLiveRconCommand(action: AsaApiPluginLiveAction, pluginName: string): string | null {
  const name = pluginName.trim();
  if (name.length === 0) return null;
  if (/[\\/]/.test(name) || name.includes("..") || name === ".") return null;
  return `plugins.${action} ${name}`;
}
