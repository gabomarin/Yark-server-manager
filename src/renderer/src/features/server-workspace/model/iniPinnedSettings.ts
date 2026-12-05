import type { IniEditorView, IniFileKey } from "@shared/types";

export type { IniEditorView };

/** Global operator pin list for Configuration → INI Files visual editor (#511). */
export const INI_PINNED_STORAGE_KEY = "yark.iniPinned.v1";

/** Soft cap so the Pinned view stays scannable. */
export const INI_PINNED_MAX = 40;

export type IniPinnedSetting = {
  fileKey: IniFileKey;
  section: string;
  key: string;
  /** 0-based duplicate index within the same section+key (matches iniModel). */
  occurrence: number;
};

export function isIniEditorView(value: string): value is IniEditorView {
  return value === "gameUserSettings" || value === "game" || value === "pinned";
}

export function isIniFileKey(value: string): value is IniFileKey {
  return value === "gameUserSettings" || value === "game";
}

export function iniPinnedIdentity(pin: Pick<IniPinnedSetting, "fileKey" | "section" | "key" | "occurrence">): string {
  return `${pin.fileKey}\u001f${pin.section}\u001f${pin.key}\u001f${pin.occurrence}`.toLowerCase();
}

function isPinnedSetting(value: unknown): value is IniPinnedSetting {
  if (value === null || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return (
    isIniFileKey(String(row.fileKey ?? "")) &&
    typeof row.section === "string" &&
    row.section.trim().length > 0 &&
    typeof row.key === "string" &&
    row.key.trim().length > 0 &&
    typeof row.occurrence === "number" &&
    Number.isInteger(row.occurrence) &&
    row.occurrence >= 0
  );
}

/** Parse and normalize a stored pin list (newest first, deduped, capped). */
export function normalizeIniPinnedSettings(raw: unknown, max = INI_PINNED_MAX): IniPinnedSetting[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: IniPinnedSetting[] = [];
  for (const item of raw) {
    if (!isPinnedSetting(item)) continue;
    const next: IniPinnedSetting = {
      fileKey: item.fileKey,
      section: item.section.trim(),
      key: item.key.trim(),
      occurrence: item.occurrence,
    };
    const id = iniPinnedIdentity(next);
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(next);
    if (out.length >= max) break;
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

export function writeIniPinnedSettings(pins: IniPinnedSetting[]): void {
  if (typeof window === "undefined") return;
  const next = normalizeIniPinnedSettings(pins);
  window.localStorage.setItem(INI_PINNED_STORAGE_KEY, JSON.stringify(next));
  emitIniPinnedChange();
}

export function isIniSettingPinned(
  pins: readonly IniPinnedSetting[],
  target: Pick<IniPinnedSetting, "fileKey" | "section" | "key" | "occurrence">,
): boolean {
  const id = iniPinnedIdentity(target);
  return pins.some((pin) => iniPinnedIdentity(pin) === id);
}

/**
 * Toggle a pin. New pins move to the front; unpin removes. Cap drops the oldest.
 * Returns the next list.
 */
export function toggleIniPinnedSetting(
  pins: readonly IniPinnedSetting[],
  target: Pick<IniPinnedSetting, "fileKey" | "section" | "key" | "occurrence">,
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
  };
  return normalizeIniPinnedSettings([next, ...pins]);
}

/**
 * After a missing duplicate pin is written at a different occurrence (insert/append),
 * retarget the stored pin so Unpin / Save scope stay aligned.
 */
export function remapIniPinnedOccurrence(
  pins: readonly IniPinnedSetting[],
  target: Pick<IniPinnedSetting, "fileKey" | "section" | "key" | "occurrence">,
  nextOccurrence: number,
): IniPinnedSetting[] {
  if (!Number.isInteger(nextOccurrence) || nextOccurrence < 0 || target.occurrence === nextOccurrence) {
    return normalizeIniPinnedSettings(pins);
  }
  const id = iniPinnedIdentity(target);
  return normalizeIniPinnedSettings(
    pins.map((pin) =>
      iniPinnedIdentity(pin) === id
        ? { fileKey: pin.fileKey, section: pin.section, key: pin.key, occurrence: nextOccurrence }
        : pin,
    ),
  );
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

function emitIniPinnedChange(): void {
  snapshot = null;
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeIniPinnedSettings(listener: Listener): () => void {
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
