import type { IniFileKey } from "@shared/types";

/** Global operator pin list for Configuration → INI Files visual editor (#511). */
export const INI_PINNED_STORAGE_KEY = "yark.iniPinned.v1";

/** Soft cap so the Pinned view stays scannable. */
export const INI_PINNED_MAX = 40;

/** Stable empty list for `useSyncExternalStore` getServerSnapshot. */
export const EMPTY_INI_PINNED_SETTINGS: readonly IniPinnedSetting[] = [];

export type IniPinnedSetting = {
  fileKey: IniFileKey;
  section: string;
  key: string;
  /** 0-based duplicate index within the same section+key (matches iniModel). */
  occurrence: number;
  /**
   * Value when the operator pinned the row. Used to re-find the duplicate after
   * inserts/removes shift occurrence indexes.
   */
  valueHint?: string;
};

function isIniFileKey(value: string): value is IniFileKey {
  return value === "gameUserSettings" || value === "game";
}

export function iniPinnedIdentity(pin: Pick<IniPinnedSetting, "fileKey" | "section" | "key" | "occurrence">): string {
  return `${pin.fileKey}\u001f${pin.section}\u001f${pin.key}\u001f${pin.occurrence}`.toLowerCase();
}

function isPinnedSetting(value: unknown): value is IniPinnedSetting {
  if (value === null || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  if (
    !isIniFileKey(String(row.fileKey ?? "")) ||
    typeof row.section !== "string" ||
    row.section.trim().length === 0 ||
    typeof row.key !== "string" ||
    row.key.trim().length === 0 ||
    typeof row.occurrence !== "number" ||
    !Number.isInteger(row.occurrence) ||
    row.occurrence < 0
  ) {
    return false;
  }
  if (row.valueHint !== undefined && typeof row.valueHint !== "string") return false;
  return true;
}

/** Parse and normalize a stored pin list (newest first, deduped, capped). */
export function normalizeIniPinnedSettings(raw: unknown, max = INI_PINNED_MAX): IniPinnedSetting[] {
  if (!Array.isArray(raw) || max <= 0) return [];
  const seen = new Set<string>();
  const out: IniPinnedSetting[] = [];
  for (const item of raw) {
    if (!isPinnedSetting(item)) continue;
    if (out.length >= max) break;
    const next: IniPinnedSetting = {
      fileKey: item.fileKey,
      section: item.section.trim(),
      key: item.key.trim(),
      occurrence: item.occurrence,
      ...(item.valueHint !== undefined ? { valueHint: item.valueHint } : {}),
    };
    const id = iniPinnedIdentity(next);
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(next);
  }
  return out;
}

export function readIniPinnedSettings(): IniPinnedSetting[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(INI_PINNED_STORAGE_KEY);
    if (raw === null || raw.trim().length === 0) return [];
    return normalizeIniPinnedSettings(JSON.parse(raw) as unknown);
  } catch {
    return [];
  }
}

/** Persist pins. Returns false when storage is unavailable (quota / SecurityError). */
export function writeIniPinnedSettings(pins: readonly IniPinnedSetting[]): boolean {
  if (typeof window === "undefined") return false;
  const next = normalizeIniPinnedSettings(pins);
  try {
    window.localStorage.setItem(INI_PINNED_STORAGE_KEY, JSON.stringify(next));
    emitIniPinnedChange();
    return true;
  } catch {
    emitIniPinnedChange();
    return false;
  }
}

export function isIniSettingPinned(
  pins: readonly IniPinnedSetting[],
  target: Pick<IniPinnedSetting, "fileKey" | "section" | "key" | "occurrence">,
): boolean {
  const id = iniPinnedIdentity(target);
  return pins.some((pin) => iniPinnedIdentity(pin) === id);
}

export type IniPinToggleTarget = Pick<IniPinnedSetting, "fileKey" | "section" | "key" | "occurrence"> & {
  value?: string;
};

/**
 * Toggle a pin. New pins move to the front; unpin removes. Cap drops the oldest.
 * Returns the next list.
 */
export function toggleIniPinnedSetting(
  pins: readonly IniPinnedSetting[],
  target: IniPinToggleTarget,
): IniPinnedSetting[] {
  const id = iniPinnedIdentity(target);
  if (pins.some((pin) => iniPinnedIdentity(pin) === id)) {
    return normalizeIniPinnedSettings(pins.filter((pin) => iniPinnedIdentity(pin) !== id));
  }
  const next: IniPinnedSetting = {
    fileKey: target.fileKey,
    section: target.section.trim(),
    key: target.key.trim(),
    occurrence: target.occurrence,
    ...(target.value !== undefined ? { valueHint: target.value } : {}),
  };
  return normalizeIniPinnedSettings([next, ...pins]);
}

/**
 * After a missing duplicate pin is written at a different occurrence (insert/append),
 * retarget the pin so Unpin / Save scope stay aligned. Prefer applying this to a
 * draft override list until Save — do not persist until the draft is kept.
 */
export function remapIniPinnedOccurrence(
  pins: readonly IniPinnedSetting[],
  target: Pick<IniPinnedSetting, "fileKey" | "section" | "key" | "occurrence">,
  nextOccurrence: number,
  nextValueHint?: string,
): IniPinnedSetting[] {
  if (!Number.isInteger(nextOccurrence) || nextOccurrence < 0 || target.occurrence === nextOccurrence) {
    return normalizeIniPinnedSettings(pins);
  }
  const id = iniPinnedIdentity(target);
  return normalizeIniPinnedSettings(
    pins.map((pin) => {
      if (iniPinnedIdentity(pin) !== id) return pin;
      const valueHint = nextValueHint ?? pin.valueHint;
      const next: IniPinnedSetting = {
        fileKey: pin.fileKey,
        section: pin.section,
        key: pin.key,
        occurrence: nextOccurrence,
      };
      if (valueHint !== undefined) next.valueHint = valueHint;
      return next;
    }),
  );
}

/** Apply session occurrence overrides (draft remaps) onto the persisted pin list. */
export function applyIniPinnedOccurrenceDraft(
  pins: readonly IniPinnedSetting[],
  draft: Readonly<Record<string, { occurrence: number; valueHint?: string }>>,
): IniPinnedSetting[] {
  const entries = Object.entries(draft);
  if (entries.length === 0) return [...pins];
  let next = [...pins];
  for (const [id, remap] of entries) {
    const current = next.find((pin) => iniPinnedIdentity(pin) === id);
    if (current === undefined) continue;
    next = remapIniPinnedOccurrence(next, current, remap.occurrence, remap.valueHint);
  }
  return next;
}

/** True when a semantic op targets a pinned identity (Pinned Save scope). */
export function iniSemanticOpMatchesPin(
  op: Pick<IniPinnedSetting, "fileKey" | "section" | "key" | "occurrence">,
  pins: readonly IniPinnedSetting[],
): boolean {
  const id = iniPinnedIdentity(op);
  return pins.some((pin) => iniPinnedIdentity(pin) === id);
}

type Listener = () => void;
const listeners = new Set<Listener>();
let snapshot: IniPinnedSetting[] | null = null;
let storageListening = false;

function emitIniPinnedChange(): void {
  snapshot = null;
  for (const listener of listeners) {
    listener();
  }
}

function onWindowStorage(event: StorageEvent): void {
  if (event.storageArea !== window.localStorage) return;
  if (event.key !== null && event.key !== INI_PINNED_STORAGE_KEY) return;
  emitIniPinnedChange();
}

function ensureStorageListener(): void {
  if (storageListening || typeof window === "undefined") return;
  window.addEventListener("storage", onWindowStorage);
  storageListening = true;
}

export function subscribeIniPinnedSettings(listener: Listener): () => void {
  ensureStorageListener();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getIniPinnedSettingsSnapshot(): IniPinnedSetting[] {
  if (snapshot === null) {
    snapshot = readIniPinnedSettings();
  }
  return snapshot;
}

/** Test helper — clear in-memory cache after mutating localStorage directly. */
export function resetIniPinnedSettingsCacheForTests(): void {
  snapshot = null;
  emitIniPinnedChange();
}
