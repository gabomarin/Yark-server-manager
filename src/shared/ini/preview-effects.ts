/**
 * Preview effects summary (PINI-008 / #728).
 *
 * Pure Current vs Pending consequences for difficulty and curated Single Player
 * rates. Creature-specific timings stay out of scope until PINI-007.
 */

import type { IniFileKey, ServerIniPayload } from "@shared/types";
import {
  type EffectiveRateSettingId,
  formatConfiguredRateLabel,
  formatInGameApproxRateLabel,
  resolveEffectiveRate,
} from "./effective-settings";
import { parseIniTextRows } from "./ini-text";

const GAME_MODE_SECTION = "/script/shootergame.shootergamemode";

type ConfiguredPresence = { readonly kind: "absent" } | { readonly kind: "present"; readonly value: number };

interface PreviewRateSource {
  readonly settingId: EffectiveRateSettingId;
  readonly label: string;
  readonly iniKey: string;
  readonly fileKey: IniFileKey;
  readonly section: string;
  readonly key: string;
}

const PREVIEW_RATE_SOURCES: readonly PreviewRateSource[] = [
  {
    settingId: "tamingRate",
    label: "Taming",
    iniKey: "TamingSpeedMultiplier",
    fileKey: "gameUserSettings",
    section: "ServerSettings",
    key: "TamingSpeedMultiplier",
  },
  {
    settingId: "eggHatchRate",
    label: "Hatching",
    iniKey: "EggHatchSpeedMultiplier",
    fileKey: "game",
    section: GAME_MODE_SECTION,
    key: "EggHatchSpeedMultiplier",
  },
  {
    settingId: "maturationRate",
    label: "Maturation",
    iniKey: "BabyMatureSpeedMultiplier",
    fileKey: "game",
    section: GAME_MODE_SECTION,
    key: "BabyMatureSpeedMultiplier",
  },
  {
    settingId: "matingIntervalMultiplier",
    label: "Mating interval",
    iniKey: "MatingIntervalMultiplier",
    fileKey: "game",
    section: GAME_MODE_SECTION,
    key: "MatingIntervalMultiplier",
  },
  {
    settingId: "cuddleIntervalMultiplier",
    label: "Cuddle interval",
    iniKey: "BabyCuddleIntervalMultiplier",
    fileKey: "game",
    section: GAME_MODE_SECTION,
    key: "BabyCuddleIntervalMultiplier",
  },
] as const;

interface DifficultySnapshot {
  readonly label: string;
  /** Canonical compare token (exact numbers), not the rounded display label. */
  readonly compareKey: string;
}

interface PreviewEffectsSide {
  readonly singlePlayerSettings: boolean;
  readonly difficultyLabel: string;
  readonly difficultyCompareKey: string;
  readonly rates: readonly PreviewEffectsRateRow[];
}

export interface PreviewEffectsRateRow {
  readonly settingId: EffectiveRateSettingId;
  readonly label: string;
  readonly iniKey: string;
  readonly configuredLabel: string;
  readonly inGameLabel: string | null;
  /** Exact configured presence for change detection (not the rounded label). */
  readonly configured: ConfiguredPresence;
}

export interface PreviewEffectsSummary {
  readonly current: PreviewEffectsSide;
  readonly pending: PreviewEffectsSide;
  /** True when any curated rate or difficulty / SP differs between sides. */
  readonly hasDifferences: boolean;
}

function textForFile(payload: ServerIniPayload, fileKey: IniFileKey): string {
  return fileKey === "game" ? payload.game : payload.gameUserSettings;
}

/** Last live assignment wins — same precedence as the wizard / visual editor. */
function readLastRaw(payload: ServerIniPayload, fileKey: IniFileKey, section: string, key: string): string | null {
  const sectionLower = section.toLowerCase();
  const keyLower = key.toLowerCase();
  let last: string | null = null;
  for (const row of parseIniTextRows(textForFile(payload, fileKey))) {
    if (row.section.toLowerCase() === sectionLower && row.key.toLowerCase() === keyLower) {
      last = row.value;
    }
  }
  return last;
}

function parsePresentNumber(raw: string | null): ConfiguredPresence {
  if (raw === null) return { kind: "absent" };
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? { kind: "present", value: parsed } : { kind: "absent" };
}

function readSinglePlayerSettings(payload: ServerIniPayload): boolean {
  const raw = readLastRaw(payload, "game", GAME_MODE_SECTION, "bUseSingleplayerSettings");
  if (raw === null) return false;
  return raw.toLowerCase() === "true";
}

function resolveDifficulty(payload: ServerIniPayload): DifficultySnapshot {
  const overrideRaw = readLastRaw(payload, "gameUserSettings", "ServerSettings", "OverrideOfficialDifficulty");
  const offsetRaw = readLastRaw(payload, "gameUserSettings", "ServerSettings", "DifficultyOffset");
  const override = overrideRaw === null ? Number.NaN : Number(overrideRaw);
  const offset = offsetRaw === null ? Number.NaN : Number(offsetRaw);

  if (Number.isFinite(override) && override > 0) {
    const maxWildLevel = Math.round(override * 30);
    return {
      label: `Level ${maxWildLevel} · difficulty ${formatLooseNumber(override)}`,
      compareKey: `override:${override}`,
    };
  }

  if (Number.isFinite(offset)) {
    return {
      label: `Offset ${formatLooseNumber(offset)} · map-dependent`,
      compareKey: `offset:${offset}`,
    };
  }

  return { label: "Unset · map-dependent", compareKey: "unset" };
}

function formatLooseNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(4).replace(/0+$/, "").replace(/\.$/, "");
}

function formatConfiguredDisplay(configured: ConfiguredPresence): string {
  if (configured.kind === "absent") return "Unset";
  if (Number.isFinite(configured.value) && configured.value > 0) {
    return formatConfiguredRateLabel(configured.value);
  }
  return `${formatLooseNumber(configured.value)}×`;
}

function configuredEqual(a: ConfiguredPresence, b: ConfiguredPresence): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === "absent" || b.kind === "absent") return true;
  return a.value === b.value;
}

function buildSide(payload: ServerIniPayload): PreviewEffectsSide {
  const singlePlayerSettings = readSinglePlayerSettings(payload);
  const difficulty = resolveDifficulty(payload);
  const rates = PREVIEW_RATE_SOURCES.map((source) => {
    const configured = parsePresentNumber(readLastRaw(payload, source.fileKey, source.section, source.key));
    const resolution = resolveEffectiveRate({
      settingId: source.settingId,
      configured,
      singlePlayerSettings,
    });
    return {
      settingId: source.settingId,
      label: source.label,
      iniKey: source.iniKey,
      configuredLabel: formatConfiguredDisplay(configured),
      inGameLabel: formatInGameApproxRateLabel(resolution),
      configured,
    } satisfies PreviewEffectsRateRow;
  });

  return {
    singlePlayerSettings,
    difficultyLabel: difficulty.label,
    difficultyCompareKey: difficulty.compareKey,
    rates,
  };
}

function sidesDiffer(current: PreviewEffectsSide, pending: PreviewEffectsSide): boolean {
  if (current.singlePlayerSettings !== pending.singlePlayerSettings) return true;
  if (current.difficultyCompareKey !== pending.difficultyCompareKey) return true;
  for (let i = 0; i < current.rates.length; i += 1) {
    const a = current.rates[i];
    const b = pending.rates[i];
    if (!a || !b) continue;
    if (!configuredEqual(a.configured, b.configured)) return true;
  }
  return false;
}

/** True when a rate row should show the Changed badge (configured and/or in-game feel). */
export function previewEffectsRateChanged(current: PreviewEffectsRateRow, pending: PreviewEffectsRateRow): boolean {
  if (!configuredEqual(current.configured, pending.configured)) return true;
  return current.inGameLabel !== pending.inGameLabel;
}

/** Build Current (saved) vs Pending (draft) preview rows from INI payloads. */
export function buildPreviewEffectsSummary(
  currentPayload: ServerIniPayload,
  pendingPayload: ServerIniPayload,
): PreviewEffectsSummary {
  const current = buildSide(currentPayload);
  const pending = buildSide(pendingPayload);
  return {
    current,
    pending,
    hasDifferences: sidesDiffer(current, pending),
  };
}
