import { useMemo, useState, useSyncExternalStore } from "react";
import type { ServerIniPayload } from "@shared/types";
import { showOperatorToast } from "@ui/operatorToast";
import type { IniSettingReference } from "../../iniModel";
import {
  applyIniPinnedOccurrenceDraft,
  EMPTY_INI_PINNED_SETTINGS,
  getIniPinnedSettingsSnapshot,
  iniPinnedIdentity,
  isIniSettingPinned,
  subscribeIniPinnedSettings,
  toggleIniPinnedSetting,
  writeIniPinnedSettings,
  type IniPinnedSetting,
} from "../../model/iniPinnedSettings";
import { reconcileIniPinnedSettings } from "../../model/iniPinnedRows";
import type { IniPinRemap } from "../../model/iniPinnedWrite";

export function useIniPinnedEditorState(): {
  pinnedSettings: readonly IniPinnedSetting[];
  clearPinRemapDraft: () => void;
  applyPinRemap: (remap: IniPinRemap) => void;
  isSettingPinned: (row: IniSettingReference) => boolean;
  toggleSettingPinned: (row: IniSettingReference) => void;
  pinsForSave: (payload: ServerIniPayload) => IniPinnedSetting[];
  commitPinRemapsOnSave: (pins: readonly IniPinnedSetting[]) => void;
} {
  const storedPinnedSettings = useSyncExternalStore(
    subscribeIniPinnedSettings,
    getIniPinnedSettingsSnapshot,
    () => EMPTY_INI_PINNED_SETTINGS,
  );
  const [pinRemapDraft, setPinRemapDraft] = useState<Record<string, { occurrence: number; valueHint: string }>>({});
  const pinnedSettings = useMemo(
    () => applyIniPinnedOccurrenceDraft(storedPinnedSettings, pinRemapDraft),
    [storedPinnedSettings, pinRemapDraft],
  );

  const clearPinRemapDraft = (): void => {
    setPinRemapDraft({});
  };

  const applyPinRemap = (remap: IniPinRemap): void => {
    setPinRemapDraft((prev) => ({
      ...prev,
      [remap.originalIdentity]: { occurrence: remap.occurrence, valueHint: remap.valueHint },
    }));
  };

  const isSettingPinned = (row: IniSettingReference): boolean => isIniSettingPinned(pinnedSettings, row);

  const toggleSettingPinned = (row: IniSettingReference): void => {
    const effectiveId = iniPinnedIdentity(row);
    const effectiveIndex = pinnedSettings.findIndex((pin) => iniPinnedIdentity(pin) === effectiveId);
    const storedTarget =
      effectiveIndex >= 0
        ? (storedPinnedSettings[effectiveIndex] ?? { ...row, value: row.value })
        : { ...row, value: row.value };
    const next = toggleIniPinnedSetting(storedPinnedSettings, storedTarget);
    if (!writeIniPinnedSettings(next)) {
      showOperatorToast({ title: "INI editor", message: "Could not save pins on this PC." });
      return;
    }
    if (effectiveIndex >= 0) {
      const storedId = iniPinnedIdentity(storedPinnedSettings[effectiveIndex] ?? row);
      setPinRemapDraft((prev) => {
        if (prev[storedId] === undefined) return prev;
        const { [storedId]: _removed, ...rest } = prev;
        return rest;
      });
    }
  };

  const pinsForSave = (payload: ServerIniPayload): IniPinnedSetting[] =>
    reconcileIniPinnedSettings(pinnedSettings, payload);

  const commitPinRemapsOnSave = (pins: readonly IniPinnedSetting[]): void => {
    if (Object.keys(pinRemapDraft).length === 0) return;
    writeIniPinnedSettings(pins);
    setPinRemapDraft({});
  };

  return {
    pinnedSettings,
    clearPinRemapDraft,
    applyPinRemap,
    isSettingPinned,
    toggleSettingPinned,
    pinsForSave,
    commitPinRemapsOnSave,
  };
}
