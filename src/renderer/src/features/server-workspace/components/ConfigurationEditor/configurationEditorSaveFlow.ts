import type { IniConflictOccurrence } from "@shared/ini/ini-conflict";
import { EMPTY_LINE_EDITS, type VisualLineEdits } from "@shared/ini/visual-line-edits";
import type { IniPreview, ServerIniPayload, ServerIniSnapshot } from "@shared/types";
import { showOperatorToast } from "@ui/operatorToast";
import { runWithFinally } from "@renderer/shared/async/runWithFinally";
import { sanitizeServerIniPayload } from "../../iniModel";
import type { IniPinnedSetting } from "../../model/iniPinnedSettings";
import {
  adoptIniSaveSnapshot,
  configurationEditorSaveToastMessage,
  performConfigurationEditorSave,
  type IniSaveScope,
} from "./configurationEditorSave";

export async function runConfigurationEditorSaveFlow(input: {
  serverId: string;
  mode: "visual" | "text";
  payload: ServerIniPayload;
  baseline: ServerIniPayload;
  snapshot: ServerIniSnapshot;
  scope?: IniSaveScope;
  pinnedSettings?: readonly IniPinnedSetting[];
  lineEdits?: VisualLineEdits;
  engramBlocked?: boolean;
  setBusy: (busy: boolean) => void;
  setError: (error: string | null) => void;
  setStaleDocument: (value: boolean) => void;
  setConflicts: (conflicts: IniConflictOccurrence[]) => void;
  setPayload: (payload: ServerIniPayload) => void;
  setBaseline: (payload: ServerIniPayload) => void;
  setPreview: (preview: IniPreview | null) => void;
  setSnapshot: (updater: (prev: ServerIniSnapshot | null) => ServerIniSnapshot | null) => void;
  setExternalDiskPayload: (payload: ServerIniPayload | null) => void;
  setExternalChangeDetected: (value: boolean) => void;
  publishDirty: (payload: ServerIniPayload, baseline: ServerIniPayload) => void;
  onEngramDraftsReset?: (which?: "engrams" | "loot") => void;
}): Promise<boolean> {
  input.setBusy(true);
  input.setError(null);
  input.setStaleDocument(false);
  input.setExternalChangeDetected(false);
  return runWithFinally(
    async () => {
      const outcome = await performConfigurationEditorSave({
        serverId: input.serverId,
        mode: input.mode,
        draft: input.payload,
        baseline: input.baseline,
        expectedFingerprints: input.snapshot.fingerprints,
        scope: input.scope,
        pinnedSettings: input.pinnedSettings,
        lineEdits: input.lineEdits ?? EMPTY_LINE_EDITS,
        engramBlocked: input.engramBlocked === true,
      });
      if (!outcome.ok) {
        input.setError(outcome.error);
        input.setConflicts(outcome.conflicts ?? []);
        input.setStaleDocument(outcome.conflict);
        if (outcome.conflict && input.mode === "visual") {
          const latest = await window.api.readServerIni(input.serverId);
          if (latest.ok) {
            input.setExternalDiskPayload(sanitizeServerIniPayload(latest.data.payload));
          }
          input.setExternalChangeDetected(true);
        }
        return false;
      }

      const { savedPayload, draftPayload, resetEngrams, resetLoot, preview, fingerprints, pending, changedCount } =
        outcome;
      input.setPayload(draftPayload);
      input.setPreview(preview);
      input.setBaseline(savedPayload);
      if (resetEngrams || resetLoot) input.onEngramDraftsReset?.(resetLoot ? "loot" : "engrams");
      input.setExternalChangeDetected(false);
      input.setConflicts([]);
      input.setSnapshot((prev) => adoptIniSaveSnapshot(prev, { payload: savedPayload, fingerprints, pending }));
      input.publishDirty(draftPayload, savedPayload);
      showOperatorToast(configurationEditorSaveToastMessage(pending, changedCount));
      return true;
    },
    () => {
      input.setBusy(false);
    },
  );
}
