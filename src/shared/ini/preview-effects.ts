/**
 * Preview effects summary (PINI-008 / #728).
 *
 * Pure Current vs Pending consequences for difficulty and curated Single Player
 * rates. Creature-specific timings stay out of scope until PINI-007.
 */

import type { IniFileKey, ServerIniPayload } from "@shared/types";
import {
  type EffectiveRateResolution,
  type EffectiveRateSettingId,
  SINGLE_PLAYER_RATE_FACTORS,
  formatConfiguredRateLabel,
  formatInGameApproxRateLabel,
  resolveEffectiveRate,
} from "./effective-settings";
import { getIniTextValueAt } from "./ini-semantic-ops";

const GAME_MODE_SECTION = "/script/shootergame.shootergamemode";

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

export interface PreviewEffectsSide {
  readonly singlePlayerSettings: boolean;
  readonly difficultyLabel: string;
  readonly maxWildLevel: number | null;
  readonly rates: readonly PreviewEffectsRateRow[];
}

export interface PreviewEffectsRateRow {
  readonly settingId: EffectiveRateSettingId;
  readonly label: string;
  readonly iniKey: string;
  readonly configuredLabel: string;
  readonly inGameLabel: string | null;
  readonly singlePlayerFactor: number;
  readonly resolution: EffectiveRateResolution;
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

function readRaw(payload: ServerIniPayload, fileKey: IniFileKey, section: string, key: string): string | null {
  return getIniTextValueAt(textForFile(payload, fileKey), section, key, 0);
}

function parsePresentNumber(raw: string | null): { kind: "absent" } | { kind: "present"; value: number } {
  if (raw === null) return { kind: "absent" };
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? { kind: "present", value: parsed } : { kind: "absent" };
}

function readSinglePlayerSettings(payload: ServerIniPayload): boolean {
  const raw = readRaw(payload, "game", GAME_MODE_SECTION, "bUseSingleplayerSettings");
  if (raw === null) return false;
  return raw.toLowerCase() === "true";
}

function resolveDifficulty(payload: ServerIniPayload): { label: string; maxWildLevel: number | null } {
  const overrideRaw = readRaw(payload, "gameUserSettings", "ServerSettings", "OverrideOfficialDifficulty");
  const offsetRaw = readRaw(payload, "gameUserSettings", "ServerSettings", "DifficultyOffset");
  const override = overrideRaw === null ? Number.NaN : Number(overrideRaw);
  const offset = offsetRaw === null ? Number.NaN : Number(offsetRaw);

  if (Number.isFinite(override) && override > 0) {
    const maxWildLevel = Math.round(override * 30);
    return {
      label: `Level ${maxWildLevel} · difficulty ${formatLooseNumber(override)}`,
      maxWildLevel,
    };
  }

  if (Number.isFinite(offset)) {
    return {
      label: `Offset ${formatLooseNumber(offset)} · map-dependent`,
      maxWildLevel: null,
    };
  }

  return { label: "Unset · map-dependent", maxWildLevel: null };
}

function formatLooseNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(4).replace(/0+$/, "").replace(/\.$/, "");
}

function buildSide(payload: ServerIniPayload): PreviewEffectsSide {
  const singlePlayerSettings = readSinglePlayerSettings(payload);
  const difficulty = resolveDifficulty(payload);
  const rates = PREVIEW_RATE_SOURCES.map((source) => {
    const configured = parsePresentNumber(readRaw(payload, source.fileKey, source.section, source.key));
    const resolution = resolveEffectiveRate({
      settingId: source.settingId,
      configured,
      singlePlayerSettings,
    });
    const configuredLabel =
      configured.kind === "present" && Number.isFinite(configured.value) && configured.value > 0
        ? formatConfiguredRateLabel(configured.value)
        : configured.kind === "present"
          ? `${formatLooseNumber(configured.value)}×`
          : "Unset";
    return {
      settingId: source.settingId,
      label: source.label,
      iniKey: source.iniKey,
      configuredLabel,
      inGameLabel: formatInGameApproxRateLabel(resolution),
      singlePlayerFactor: SINGLE_PLAYER_RATE_FACTORS[source.settingId],
      resolution,
    } satisfies PreviewEffectsRateRow;
  });

  return {
    singlePlayerSettings,
    difficultyLabel: difficulty.label,
    maxWildLevel: difficulty.maxWildLevel,
    rates,
  };
}

function sidesDiffer(current: PreviewEffectsSide, pending: PreviewEffectsSide): boolean {
  if (current.singlePlayerSettings !== pending.singlePlayerSettings) return true;
  if (current.difficultyLabel !== pending.difficultyLabel) return true;
  for (let i = 0; i < current.rates.length; i += 1) {
    const a = current.rates[i];
    const b = pending.rates[i];
    if (!a || !b) continue;
    if (a.configuredLabel !== b.configuredLabel) return true;
    if (a.inGameLabel !== b.inGameLabel) return true;
  }
  return false;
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
