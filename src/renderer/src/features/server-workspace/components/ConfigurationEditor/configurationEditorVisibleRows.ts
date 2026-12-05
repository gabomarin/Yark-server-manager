import type { IniEditorView, IniFileKey, ServerIniPayload } from "@shared/types";
import {
  filterIniSettingReferences,
  groupSettingReferencesByUiCategory,
  parseIniRows,
  textForFile,
  type IniFilterId,
  type IniSettingReference,
} from "../../iniModel";
import { isPinnedStubUnsaved, resolvePinnedIniRows } from "../../model/iniPinnedRows";
import type { IniPinnedSetting } from "../../model/iniPinnedSettings";
import {
  buildIniRowMatchIndex,
  countUnsavedIniRowsForFile,
  iniRowIdentity,
  isGameIniEngramEditorKey,
  isIniRowUnsaved,
  type IniRowMatchIndex,
  type IniUnsavedCounts,
} from "./configurationEditorModel";

export function buildIniFileRows(payload: ServerIniPayload | null, fileKey: IniFileKey): IniSettingReference[] {
  if (payload === null) return [];
  return parseIniRows(textForFile(payload, fileKey))
    .filter((row) => !isGameIniEngramEditorKey(fileKey, row.key))
    .map((row) => ({
      ...row,
      fileKey,
    }));
}

export function buildIniEditorRows(
  iniView: IniEditorView,
  payload: ServerIniPayload | null,
  iniFile: IniFileKey,
  pinnedSettings: readonly IniPinnedSetting[],
): IniSettingReference[] {
  if (iniView === "pinned") {
    return resolvePinnedIniRows(pinnedSettings, payload);
  }
  return buildIniFileRows(payload, iniFile);
}

export function buildIniEditorMatchIndex(
  iniView: IniEditorView,
  payload: ServerIniPayload | null,
  baseline: ServerIniPayload | null,
  iniFile: IniFileKey,
): IniRowMatchIndex | null {
  if (iniView === "pinned") {
    const gus = buildIniRowMatchIndex(payload, baseline, "gameUserSettings");
    const game = buildIniRowMatchIndex(payload, baseline, "game");
    if (gus === null || game === null) return null;
    return new Map([...gus, ...game]);
  }
  return buildIniRowMatchIndex(payload, baseline, iniFile);
}

export function buildIniDraftRowIds(payload: ServerIniPayload | null): ReadonlySet<string> | null {
  if (payload === null) return null;
  const ids = new Set<string>();
  for (const fileKey of ["gameUserSettings", "game"] as const) {
    for (const row of parseIniRows(textForFile(payload, fileKey))) {
      ids.add(iniRowIdentity(fileKey, row.section, row.key, row.occurrence));
    }
  }
  return ids;
}

export function countIniEditorUnsavedRows(
  iniView: IniEditorView,
  rows: readonly IniSettingReference[],
  payload: ServerIniPayload | null,
  matchIndex: IniRowMatchIndex | null,
  iniFile: IniFileKey,
  draftRowIds: ReadonlySet<string> | null,
): IniUnsavedCounts {
  if (iniView === "pinned") {
    let file = 0;
    for (const row of rows) {
      const id = iniRowIdentity(row.fileKey, row.section, row.key, row.occurrence);
      const inDraft = draftRowIds?.has(id) === true;
      if (!inDraft) {
        if (isPinnedStubUnsaved(row, false)) file += 1;
        continue;
      }
      if (isIniRowUnsaved(row, matchIndex)) file += 1;
    }
    return { file, byCategory: new Map() };
  }
  return countUnsavedIniRowsForFile(payload, matchIndex, iniFile);
}

export function buildIniCategoryOptions(
  iniView: IniEditorView,
  availableRows: readonly IniSettingReference[],
  unsavedCounts: IniUnsavedCounts,
): { value: string; label: string }[] {
  if (iniView === "pinned") {
    return [{ value: "all", label: `Pinned (${availableRows.length})` }];
  }
  const formatCount = (rowCount: number, unsavedInScope: number): string => {
    if (unsavedInScope <= 0) return String(rowCount);
    return `${rowCount} · ${unsavedInScope} unsaved`;
  };
  return [
    {
      value: "all",
      label: `All settings (${formatCount(availableRows.length, unsavedCounts.file)})`,
    },
    ...groupSettingReferencesByUiCategory([...availableRows]).map((group) => ({
      value: group.category,
      label: `${group.label} (${formatCount(group.rows.length, unsavedCounts.byCategory.get(group.category) ?? 0)})`,
    })),
  ];
}

export function filterIniEditorVisibleRows(
  rows: IniSettingReference[],
  search: string,
  filter: IniFilterId,
  iniView: IniEditorView,
): IniSettingReference[] {
  return filterIniSettingReferences(rows, search, iniView === "pinned" ? "all" : filter);
}

export function isIniEditorRowUnsaved(
  row: IniSettingReference,
  iniView: IniEditorView,
  matchIndex: IniRowMatchIndex | null,
  draftRowIds: ReadonlySet<string> | null,
): boolean {
  if (iniView === "pinned" && draftRowIds !== null) {
    const id = iniRowIdentity(row.fileKey, row.section, row.key, row.occurrence);
    if (!draftRowIds.has(id)) {
      return isPinnedStubUnsaved(row, false);
    }
  }
  return isIniRowUnsaved(row, matchIndex);
}
