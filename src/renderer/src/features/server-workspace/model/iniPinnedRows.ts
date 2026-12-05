import type { IniFileKey, ServerIniPayload } from "@shared/types";
import { isNamedEngramEntriesKey } from "@shared/ini/engram-named-entries";
import { isPlayerLevelEngramPointsKey } from "@shared/ini/player-level-engram-points";
import { isSupplyCrateEntriesKey } from "@shared/ini/supply-crate-entries";
import { parseIniRows, type IniSettingReference } from "../iniModel";
import { iniPinnedIdentity, type IniPinnedSetting } from "./iniPinnedSettings";

function skipEngramEditorKey(fileKey: IniFileKey, key: string): boolean {
  return (
    fileKey === "game" &&
    (isPlayerLevelEngramPointsKey(key) || isNamedEngramEntriesKey(key) || isSupplyCrateEntriesKey(key))
  );
}

function groupKey(fileKey: IniFileKey, section: string, key: string): string {
  return `${fileKey}\u001f${section}\u001f${key}`.toLowerCase();
}

/**
 * Pick the live row for a pin. Prefer exact occurrence; if that slot moved or the
 * value no longer matches `valueHint`, re-find by value among the same section+key.
 */
function reconcilePinnedIniRow(
  pin: IniPinnedSetting,
  byIdentity: ReadonlyMap<string, IniSettingReference>,
  byGroup: ReadonlyMap<string, IniSettingReference[]>,
): IniSettingReference {
  const exact = byIdentity.get(iniPinnedIdentity(pin));
  const hint = pin.valueHint;
  if (exact !== undefined && (hint === undefined || exact.value === hint)) {
    return exact;
  }

  const group = byGroup.get(groupKey(pin.fileKey, pin.section, pin.key)) ?? [];
  if (hint !== undefined) {
    const byValue = group.find((row) => row.value === hint);
    if (byValue !== undefined) return byValue;
  }
  if (exact !== undefined) return exact;

  return {
    fileKey: pin.fileKey,
    section: pin.section,
    key: pin.key,
    value: "",
    occurrence: pin.occurrence,
    duplicateCount: 1,
  };
}

/**
 * Resolve global pins against the current server draft.
 * Missing keys still appear with an empty value ("Not set" in the row UI).
 */
export function resolvePinnedIniRows(
  pins: readonly IniPinnedSetting[],
  payload: ServerIniPayload | null,
): IniSettingReference[] {
  const byIdentity = new Map<string, IniSettingReference>();
  const byGroup = new Map<string, IniSettingReference[]>();
  if (payload !== null) {
    for (const fileKey of ["gameUserSettings", "game"] as const) {
      const text = fileKey === "gameUserSettings" ? payload.gameUserSettings : payload.game;
      for (const row of parseIniRows(text)) {
        if (skipEngramEditorKey(fileKey, row.key)) continue;
        const ref: IniSettingReference = { ...row, fileKey };
        byIdentity.set(iniPinnedIdentity(ref), ref);
        const gk = groupKey(fileKey, row.section, row.key);
        const list = byGroup.get(gk) ?? [];
        list.push(ref);
        byGroup.set(gk, list);
      }
    }
  }

  const out: IniSettingReference[] = [];
  for (const pin of pins) {
    if (skipEngramEditorKey(pin.fileKey, pin.key)) continue;
    out.push(reconcilePinnedIniRow(pin, byIdentity, byGroup));
  }
  return out;
}

/** Pins with occurrences reconciled to the live draft (for Save scope matching). */
export function reconcileIniPinnedSettings(
  pins: readonly IniPinnedSetting[],
  payload: ServerIniPayload | null,
): IniPinnedSetting[] {
  const rows = resolvePinnedIniRows(pins, payload);
  return pins.map((pin, index) => {
    const row = rows[index];
    if (row === undefined || skipEngramEditorKey(pin.fileKey, pin.key)) return pin;
    if (row.value.trim().length === 0 && row.occurrence === pin.occurrence) return pin;
    const valueHint = pin.valueHint ?? (row.value.trim().length > 0 ? row.value : undefined);
    const next: IniPinnedSetting = {
      fileKey: pin.fileKey,
      section: pin.section,
      key: pin.key,
      occurrence: row.occurrence,
    };
    if (valueHint !== undefined) next.valueHint = valueHint;
    return next;
  });
}

/** Stub pin rows (absent from the draft) are unsaved only after the operator sets a value. */
export function isPinnedStubUnsaved(row: Pick<IniSettingReference, "value">, presentInDraft: boolean): boolean {
  if (presentInDraft) return false;
  return row.value.trim().length > 0;
}
