import type { IniFileKey, ServerIniPayload } from "@shared/types";
import { getIniTextValueAt } from "@shared/ini/ini-semantic-ops";
import { appendIniTextValue } from "@shared/ini/ini-text";
import { setIniValue, textForFile, withFileText } from "../iniModel";
import { iniPinnedIdentity, type IniPinnedSetting } from "./iniPinnedSettings";

export type IniPinnedWriteResult = {
  nextText: string;
  /** Occurrence actually written when a missing pin had to insert/append. */
  writtenOccurrence: number;
};

/**
 * Write a value for a possibly-missing pin occurrence.
 * `setIniValue` only inserts at occurrence 0; higher missing occurrences append
 * (and the caller should remap the pin draft to `writtenOccurrence` until Save).
 */
export function writeIniPinnedValue(
  text: string,
  section: string,
  key: string,
  value: string,
  occurrence: number,
): IniPinnedWriteResult {
  const target = Math.max(0, Math.floor(occurrence));
  const existing = getIniTextValueAt(text, section, key, target);
  if (existing !== null) {
    return { nextText: setIniValue(text, section, key, value, target), writtenOccurrence: target };
  }

  const first = getIniTextValueAt(text, section, key, 0);
  if (first === null) {
    return { nextText: setIniValue(text, section, key, value, 0), writtenOccurrence: 0 };
  }

  const nextText = appendIniTextValue(text, section, key, value);
  let writtenOccurrence = 0;
  while (getIniTextValueAt(nextText, section, key, writtenOccurrence) !== null) {
    writtenOccurrence += 1;
  }
  return { nextText, writtenOccurrence: Math.max(0, writtenOccurrence - 1) };
}

export type IniPinRemap = {
  originalIdentity: string;
  occurrence: number;
  valueHint: string;
};

export type IniEditorValueWriteResult = {
  payload: ServerIniPayload;
  /** Present when a pinned stub wrote at a different occurrence than the pin identity. */
  pinRemap?: IniPinRemap;
};

/** Apply a visual-row edit. Pin remaps stay draft-local (caller merges until Save/Discard). */
export function applyIniEditorValueWrite(input: {
  payload: ServerIniPayload;
  fileKey: IniFileKey;
  section: string;
  key: string;
  value: string;
  occurrence: number;
  pinnedView: boolean;
  pinnedSettings: readonly IniPinnedSetting[];
}): IniEditorValueWriteResult {
  const currentText = textForFile(input.payload, input.fileKey);
  const written = input.pinnedView
    ? writeIniPinnedValue(currentText, input.section, input.key, input.value, input.occurrence)
    : {
        nextText: setIniValue(currentText, input.section, input.key, input.value, input.occurrence),
        writtenOccurrence: input.occurrence,
      };
  const payload = withFileText(input.payload, input.fileKey, written.nextText);
  if (!input.pinnedView || written.writtenOccurrence === input.occurrence) {
    return { payload };
  }
  const original = input.pinnedSettings.find(
    (pin) =>
      iniPinnedIdentity(pin) ===
      iniPinnedIdentity({
        fileKey: input.fileKey,
        section: input.section,
        key: input.key,
        occurrence: input.occurrence,
      }),
  );
  const originalIdentity = original !== undefined ? iniPinnedIdentity(original) : null;
  if (originalIdentity === null) return { payload };
  return {
    payload,
    pinRemap: {
      originalIdentity,
      occurrence: written.writtenOccurrence,
      valueHint: input.value,
    },
  };
}
