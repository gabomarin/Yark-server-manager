/**
 * AsaApi plugin folder / DLL basename.
 * Strict allowlist so names are safe in RCON (`plugins.load <Name>`) and on disk.
 */
export const ASA_API_PLUGIN_NAME_PATTERN = /^[A-Za-z0-9_-]+$/;

export function isAsaApiPluginName(name: string): boolean {
  const trimmed = name.trim();
  return trimmed.length > 0 && ASA_API_PLUGIN_NAME_PATTERN.test(trimmed);
}
