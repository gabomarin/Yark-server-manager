import { useEffect, useMemo, useRef, useState } from "react";
import { modals } from "@mantine/modals";
import type { ConflictKeepSide, IniConflictOccurrence } from "@shared/ini/ini-conflict";
import { visualLineEditsPending } from "@shared/ini/visual-line-edits";
import { iniFingerprintsMatch } from "@shared/ini/ini-fingerprints";
import type { IniEditorView, IniFileKey, IniPreview, ServerIniPayload, ServerIniSnapshot } from "@shared/types";
import { showOperatorToast } from "@ui/operatorToast";
import { runWithFinally } from "@renderer/shared/async/runWithFinally";
import {
  defaultTextForFile,
  groupSettingReferencesByUiCategory,
  lookupDefaultValue,
  sanitizeServerIniPayload,
  withFileText,
  type IniFilterId,
  type IniSettingReference,
} from "../../iniModel";
import { applyIniEditorValueWrite } from "../../model/iniPinnedWrite";
import { applyIniRowRevertToPayload, iniPayloadsDirty, lookupMatchedBaselineValue } from "./configurationEditorModel";
import { configurationEditorFileLabel } from "./configurationEditorChrome";
import { applyEditorConflictChoices } from "./configurationEditorConflict";
import { runConfigurationEditorSaveFlow } from "./configurationEditorSaveFlow";
import { toggleCollapsedSection } from "./configurationEditorSections";
import type { ConfigurationEditorApi, UseConfigurationEditorOptions } from "./configurationEditorTypes";
import { useConfigurationEditorDiskSync } from "./useConfigurationEditorDiskSync";
import { useIniPinnedEditorState } from "./useIniPinnedEditorState";
import {
  buildIniCategoryOptions,
  buildIniDraftRowIds,
  buildIniEditorMatchIndex,
  buildIniEditorRows,
  countIniEditorUnsavedRows,
  filterIniEditorVisibleRows,
  isIniEditorRowUnsaved,
} from "./configurationEditorVisibleRows";

export function useConfigurationEditor(options: UseConfigurationEditorOptions): ConfigurationEditorApi {
  const { serverId, onRegisterSave } = options;
  const [snapshot, setSnapshot] = useState<ServerIniSnapshot | null>(null);
  const [payload, setPayload] = useState<ServerIniPayload | null>(null);
  const [baseline, setBaseline] = useState<ServerIniPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [staleDocument, setStaleDocument] = useState(false);
  const [conflicts, setConflicts] = useState<IniConflictOccurrence[]>([]);
  const conflictsRef = useRef(conflicts);
  const [preview, setPreview] = useState<IniPreview | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<IniFilterId>("all");
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});
  const [iniView, setIniViewState] = useState<IniEditorView>("gameUserSettings");
  const [lastIniFile, setLastIniFile] = useState<IniFileKey>("gameUserSettings");
  const [iniMode, setIniModeState] = useState<"visual" | "text">("visual");
  const {
    pinnedSettings,
    clearPinRemapDraft,
    applyPinRemap,
    isSettingPinned,
    toggleSettingPinned,
    pinsForSave,
    commitPinRemapsOnSave,
  } = useIniPinnedEditorState();
  const onDirtyChangeRef = useRef(options.onDirtyChange);
  const iniFile: IniFileKey = iniView === "pinned" ? lastIniFile : iniView;
  const setIniView = (view: IniEditorView): void => {
    if (view === "pinned") {
      setIniModeState("visual");
    } else {
      setLastIniFile(view);
    }
    setIniViewState(view);
  };
  const setIniFile = (file: IniFileKey): void => {
    setIniView(file);
  };
  const setIniMode = (mode: "visual" | "text"): void => {
    if (iniView === "pinned" && mode === "text") return;
    setIniModeState(mode);
  };
  useEffect(() => {
    onDirtyChangeRef.current = options.onDirtyChange;
  });

  const dirty = iniPayloadsDirty(payload, baseline);
  const pendingQueued = snapshot?.pending === true;
  const dirtyRef = useRef(dirty);
  useEffect(() => {
    dirtyRef.current =
      dirty || visualLineEditsPending(options.engramEditsRef?.current, options.engramBlockedRef?.current === true);
  });
  const payloadRef = useRef(payload);
  const baselineRef = useRef(baseline);
  useEffect(() => {
    payloadRef.current = payload;
    baselineRef.current = baseline;
    conflictsRef.current = conflicts;
  });
  const snapshotRef = useRef(snapshot);
  useEffect(() => {
    snapshotRef.current = snapshot;
  });
  const busyRef = useRef(busy);
  useEffect(() => {
    busyRef.current = busy;
  });
  const loadingRef = useRef(loading);
  useEffect(() => {
    loadingRef.current = loading;
  });

  const publishDirty = (nextPayload: ServerIniPayload | null, nextBaseline: ServerIniPayload | null): void => {
    onDirtyChangeRef.current?.(iniPayloadsDirty(nextPayload, nextBaseline));
  };

  const applyLoadedSnapshotRef = useRef<(data: ServerIniSnapshot, options?: { preserveDirty?: boolean }) => void>(
    () => undefined,
  );

  const diskSync = useConfigurationEditorDiskSync({
    serverId,
    dirtyRef,
    busyRef,
    loadingRef,
    snapshotRef,
    applyLoadedSnapshotRef,
    setBusy,
    setLoading,
    setError,
    setStaleDocument,
    setSnapshot,
    setPayload,
    setBaseline,
    setPreview,
    publishDirty,
  });

  const applyLoadedSnapshot = (data: ServerIniSnapshot, loadOptions?: { preserveDirty?: boolean }): void => {
    const sanitized = sanitizeServerIniPayload(data.payload);
    const keepDirty = loadOptions?.preserveDirty === true && dirtyRef.current && payloadRef.current !== null;
    if (keepDirty && payloadRef.current !== null) {
      // Keep in-editor edits and the Save baseline fingerprints. Advancing
      // fingerprints here would let Save overwrite the external change (#665).
      const previous = snapshotRef.current;
      const baselineFingerprints = previous?.fingerprints ?? data.fingerprints;
      setSnapshot({
        ...data,
        payload: payloadRef.current,
        fingerprints: baselineFingerprints,
      });
      if (!iniFingerprintsMatch(baselineFingerprints, data.fingerprints)) {
        diskSync.setExternalDiskPayload(sanitized);
        diskSync.setExternalChangeDetected(true);
      } else {
        // Disk restored to the Save baseline — clear a stale outside-change banner (#667).
        diskSync.clearExternalChangeFlags();
      }
      return;
    }
    setSnapshot({ ...data, payload: sanitized });
    setPayload(sanitized);
    setBaseline(sanitized);
    setPreview(null);
    clearPinRemapDraft();
    diskSync.clearExternalChangeFlags();
    options.onEngramDraftsReset?.();
    publishDirty(sanitized, sanitized);
  };
  useEffect(() => {
    applyLoadedSnapshotRef.current = applyLoadedSnapshot;
  });

  const activeFileKey = iniFile;
  const pinnedView = iniView === "pinned";
  const rows = useMemo(
    () => buildIniEditorRows(iniView, payload, iniFile, pinnedSettings),
    [iniView, payload, iniFile, pinnedSettings],
  );
  const availableRows = useMemo(
    () => (pinnedView ? rows : filterIniEditorVisibleRows(rows, "", "all", iniView)),
    [pinnedView, rows, iniView],
  );
  const matchIndex = useMemo(
    () => buildIniEditorMatchIndex(iniView, payload, baseline, activeFileKey),
    [iniView, payload, baseline, activeFileKey],
  );
  const draftRowIds = useMemo(() => (pinnedView ? buildIniDraftRowIds(payload) : null), [pinnedView, payload]);
  const unsavedCounts = useMemo(
    () => countIniEditorUnsavedRows(iniView, rows, payload, matchIndex, activeFileKey, draftRowIds),
    [iniView, rows, payload, matchIndex, activeFileKey, draftRowIds],
  );
  const categoryOptions = useMemo(
    () => buildIniCategoryOptions(iniView, availableRows, unsavedCounts),
    [iniView, availableRows, unsavedCounts],
  );
  const visibleRows = useMemo(
    () => filterIniEditorVisibleRows(rows, search, filter, iniView),
    [rows, search, filter, iniView],
  );
  const groupedRows = useMemo(() => groupSettingReferencesByUiCategory(visibleRows), [visibleRows]);

  useEffect(() => {
    if (!categoryOptions.some((option) => option.value === filter)) {
      setFilter("all");
    }
  }, [categoryOptions, filter]);

  const updateValue = (fileKey: IniFileKey, rowSection: string, key: string, value: string, occurrence = 0) => {
    if (payload === null) return;
    const written = applyIniEditorValueWrite({
      payload,
      fileKey,
      section: rowSection,
      key,
      value,
      occurrence,
      pinnedView,
      pinnedSettings,
    });
    if (written.pinRemap !== undefined) {
      applyPinRemap(written.pinRemap);
    }
    setPayload(written.payload);
    publishDirty(written.payload, baseline);
    setPreview(null);
  };

  const resetChanges = () => {
    if (baseline === null) return;
    const nextPayload = sanitizeServerIniPayload(baseline);
    setPayload(nextPayload);
    clearPinRemapDraft();
    options.onEngramDraftsReset?.();
    publishDirty(nextPayload, baseline);
    setPreview(null);
    showOperatorToast({
      title: "INI editor",
      message: "Changes discarded.",
    });
  };

  const resetActiveFileToDefaults = () => {
    if (payload === null || pinnedView) return;
    const label = activeFileKey === "game" ? "Game.ini" : "GameUserSettings.ini";
    modals.openConfirmModal({
      title: `Reset ${label}`,
      children:
        "Project defaults for this file will be restored. Changes are not written to disk until you click Save.",
      labels: { confirm: "Reset", cancel: "Cancel" },
      confirmProps: { color: "attention" },
      onConfirm: () => {
        const nextPayload = withFileText(payload, activeFileKey, defaultTextForFile(activeFileKey));
        setPayload(nextPayload);
        publishDirty(nextPayload, baseline);
        setPreview(null);
        showOperatorToast({
          title: "INI editor",
          message: `${label} restored to default (pending save).`,
        });
      },
    });
  };

  const resetRowToDefault = (row: IniSettingReference) => {
    const defaultValue = lookupDefaultValue(row.fileKey, row.section, row.key);
    if (defaultValue === null) return;
    updateValue(row.fileKey, row.section, row.key, defaultValue, row.occurrence);
    showOperatorToast({
      title: "INI editor",
      message: `${row.key} restored to default (pending save).`,
    });
  };

  const revertRowToSaved = (row: IniSettingReference) => {
    if (payload === null || matchIndex === null) return;
    const { nextPayload, outcome } = applyIniRowRevertToPayload(payload, matchIndex, row);
    setPayload(nextPayload);
    publishDirty(nextPayload, baseline);
    setPreview(null);
    showOperatorToast({
      title: "INI editor",
      message:
        outcome === "discarded" ? `${row.key} discarded (not in saved file).` : `${row.key} reverted to saved value.`,
    });
  };

  const isRowUnsaved = (row: IniSettingReference): boolean =>
    isIniEditorRowUnsaved(row, iniView, matchIndex, draftRowIds);
  const savedValueForRow = (row: IniSettingReference): string | null =>
    matchIndex === null
      ? null
      : lookupMatchedBaselineValue(matchIndex, row.fileKey, row.section, row.key, row.occurrence);

  const toggleSection = (sectionName: string) => {
    setCollapsedSections((prev) => toggleCollapsedSection(prev, sectionName));
  };

  const saveIni = async (): Promise<boolean> => {
    if (payload === null || snapshot === null || baseline === null) return false;
    const reconciledPins = pinsForSave(payload);
    const saved = await runConfigurationEditorSaveFlow({
      serverId,
      mode: iniMode,
      payload,
      baseline,
      snapshot,
      scope: options.saveScopeRef?.current,
      pinnedSettings: reconciledPins,
      lineEdits: options.engramEditsRef?.current,
      engramBlocked: options.engramBlockedRef?.current === true,
      setBusy,
      setError,
      setStaleDocument,
      setConflicts,
      setPayload,
      setBaseline,
      setPreview,
      setSnapshot,
      setExternalDiskPayload: diskSync.setExternalDiskPayload,
      setExternalChangeDetected: diskSync.setExternalChangeDetected,
      publishDirty,
      onEngramDraftsReset: options.onEngramDraftsReset,
    });
    if (saved) {
      commitPinRemapsOnSave(reconciledPins);
    }
    return saved;
  };

  const saveIniRef = useRef(saveIni);
  useEffect(() => {
    saveIniRef.current = saveIni;
  });

  useEffect(() => {
    onRegisterSave?.(async () => saveIniRef.current());
    return () => onRegisterSave?.(null);
  }, [onRegisterSave]);

  const openExternal = async () => {
    if (pinnedView) return;
    setBusy(true);
    await runWithFinally(
      async () => {
        const result = await window.api.openServerIniInEditor(serverId, activeFileKey);
        if (!result.ok) {
          setError(result.error ?? "Could not open the file");
        }
      },
      () => {
        setBusy(false);
      },
    );
  };

  const filePath =
    pinnedView || snapshot === null
      ? null
      : activeFileKey === "game"
        ? snapshot.gameIniPath
        : snapshot.gameUserSettingsPath;
  const fileLabel = configurationEditorFileLabel(pinnedView, activeFileKey);

  const publishPayloadChange = (nextPayload: ServerIniPayload) => {
    setPayload(nextPayload);
    publishDirty(nextPayload, baseline);
    setPreview(null);
  };

  return {
    snapshot,
    payload,
    baseline,
    loading,
    busy,
    error,
    setError: (next: string | null) => {
      setError(next);
      if (next === null) {
        setStaleDocument(false);
        setConflicts([]);
      }
    },
    staleDocument,
    conflicts,
    applyConflictChoices: (choices: readonly { conflict: IniConflictOccurrence; side: ConflictKeepSide }[]) =>
      applyEditorConflictChoices({
        serverId,
        choices,
        setBusy,
        setError,
        setStaleDocument,
        setConflicts,
        setPayload,
        setBaseline,
        setSnapshot,
        payloadRef,
        baselineRef,
        conflictsRef,
        publishDirty,
        clearExternalChange: () => diskSync.setExternalChangeDetected(false),
        onBeforeConflictBaseline: options.onBeforeConflictBaseline,
      }),
    externalChangeDetected: diskSync.externalChangeDetected,
    setExternalChangeDetected: diskSync.setExternalChangeDetected,
    externalDiskPayload: diskSync.externalDiskPayload,
    reloadFromDisk: diskSync.reloadFromDisk,
    requestReloadFromDisk: diskSync.requestReloadFromDisk,
    preview,
    search,
    setSearch,
    filter,
    setFilter,
    collapsedSections,
    iniView,
    setIniView,
    iniFile,
    setIniFile,
    iniMode,
    setIniMode,
    dirty,
    unsavedRowCount: unsavedCounts.file,
    pendingQueued,
    groupedRows,
    visibleRows,
    categoryOptions,
    fileLabel,
    filePath,
    pinnedSettings,
    isSettingPinned,
    toggleSettingPinned,
    isRowUnsaved,
    savedValueForRow,
    updateValue,
    resetChanges,
    resetActiveFileToDefaults,
    resetRowToDefault,
    revertRowToSaved,
    toggleSection,
    setCollapsedSections,
    saveIni,
    openExternal,
    publishPayloadChange,
  };
}
