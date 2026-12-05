import type { IniFileKey, ServerIniPayload } from "@shared/types";
import { getIniTextValueAt } from "@shared/ini/ini-semantic-ops";
import { appendIniTextValue } from "@shared/ini/ini-text";
import { setIniValue, textForFile, withFileText } from "../iniModel";
import {
  remapIniPinnedOccurrence,
  writeIniPinnedSettings,
  type IniPinnedSetting,
} from "./iniPinnedSettings";

export type IniPinnedWriteResult = {
  nextText: string;
  /** Occurrence actually written when a missing pin had to insert/append. */
  writtenOccurrence: number;
};

/**
 * Write a value for a possibly-missing pin occurrence.
 * `setIniValue` only inserts at occurrence 0; higher missing occurrences append
 * (and the caller should remap the stored pin to `writtenOccurrence`).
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

/** Apply a visual-row edit; remap pins when a missing duplicate had to insert/append. */
export function applyIniEditorValueWrite(input: {
  payload: ServerIniPayload;
  fileKey: IniFileKey;
  section: string;
  key: string;
  value: string;
  occurrence: number;
  pinnedView: boolean;
  pinnedSettings: readonly IniPinnedSetting[];
}): ServerIniPayload {
  const currentText = textForFile(input.payload, input.fileKey);
  const written = input.pinnedView
    ? writeIniPinnedValue(currentText, input.section, input.key, input.value, input.occurrence)
    : {
        nextText: setIniValue(currentText, input.section, input.key, input.value, input.occurrence),
        writtenOccurrence: input.occurrence,
      };
  if (input.pinnedView && written.writtenOccurrence !== input.occurrence) {
    writeIniPinnedSettings(
      remapIniPinnedOccurrence(
        input.pinnedSettings,
        {
          fileKey: input.fileKey,
          section: input.section,
          key: input.key,
          occurrence: input.occurrence,
        },
        written.writtenOccurrence,
      ),
    );
  }
  return withFileText(input.payload, input.fileKey, written.nextText);
}
