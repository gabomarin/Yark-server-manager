import {
  draftFromRow,
  namedEngramRowKey,
  type NamedEngramDraft,
  type NamedEngramRow,
} from "@shared/ini/engram-named-entries";

export const INI_EDITOR_MODE_OPTIONS = [
  { value: "visual", label: "Visual" },
  { value: "text", label: "Text" },
];

export function draftsFrom(rows: readonly NamedEngramRow[]): Record<string, NamedEngramDraft> {
  const drafts: Record<string, NamedEngramDraft> = {};
  for (const row of rows) drafts[namedEngramRowKey(row)] = draftFromRow(row);
  return drafts;
}

export function configurationEditorSubtitle(pinnedView: boolean, visualMode: boolean): string {
  if (pinnedView) return "Pinned settings from both INI files on this PC — same list for every server.";
  if (visualMode) return "Edit {fileLabel} with visual controls and direct file access.";
  return "Direct editing of {fileLabel}. Useful for comparing or pasting blocks between servers.";
}

export function configurationEditorFileLabel(pinnedView: boolean, iniFile: "gameUserSettings" | "game"): string {
  if (pinnedView) return "Pinned settings";
  if (iniFile === "game") return "Game.ini";
  return "GameUserSettings.ini";
}

export function isIniSettingsTableEmpty(input: {
  flatRows: readonly unknown[] | null;
  sort: "unsorted" | "asInFile" | "alphabetical";
  fileOrderSections: readonly unknown[];
  groupedRows: readonly unknown[];
}): boolean {
  if (input.flatRows !== null) return input.flatRows.length === 0;
  if (input.sort === "unsorted") return input.fileOrderSections.length === 0;
  return input.groupedRows.length === 0;
}
