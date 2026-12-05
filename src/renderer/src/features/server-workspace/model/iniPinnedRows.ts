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

/**
 * Resolve global pins against the current server draft.
 * Missing keys still appear with an empty value ("Not set" in the row UI).
 */
export function resolvePinnedIniRows(
  pins: readonly IniPinnedSetting[],
  payload: ServerIniPayload | null,
): IniSettingReference[] {
  const byIdentity = new Map<string, IniSettingReference>();
  if (payload !== null) {
    for (const fileKey of ["gameUserSettings", "game"] as const) {
      const text = fileKey === "gameUserSettings" ? payload.gameUserSettings : payload.game;
      for (const row of parseIniRows(text)) {
        if (skipEngramEditorKey(fileKey, row.key)) continue;
        const ref: IniSettingReference = { ...row, fileKey };
        byIdentity.set(iniPinnedIdentity(ref), ref);
      }
    }
  }

  const out: IniSettingReference[] = [];
  for (const pin of pins) {
    if (skipEngramEditorKey(pin.fileKey, pin.key)) continue;
    const found = byIdentity.get(iniPinnedIdentity(pin));
    if (found !== undefined) {
      out.push(found);
      continue;
    }
    out.push({
      fileKey: pin.fileKey,
      section: pin.section,
      key: pin.key,
      value: "",
      occurrence: pin.occurrence,
      duplicateCount: 1,
    });
  }
  return out;
}

/** Stub pin rows (absent from the draft) are unsaved only after the operator sets a value. */
export function isPinnedStubUnsaved(row: Pick<IniSettingReference, "value">, presentInDraft: boolean): boolean {
  if (presentInDraft) return false;
  return row.value.trim().length > 0;
}
