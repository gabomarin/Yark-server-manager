/**
 * Shared effective-settings engine (PINI-006 / #726).
 *
 * Pure domain used by the Configuration assistant (and later INI Files /
 * preview modal) so Single Player factors and preview fallbacks live in one
 * place. An absent INI key stays absent: preview may use a labeled ASA
 * fallback, but that never becomes a pending write.
 *
 * Verified Single Player multiply factors:
 * https://ark.wiki.gg/wiki/Single_Player
 */

/** Curated rate keys this foundation slice understands. */
export type EffectiveRateSettingId =
  "tamingRate" | "eggHatchRate" | "maturationRate" | "matingIntervalMultiplier" | "cuddleIntervalMultiplier";

/** How the configured value appears in the INI / draft. */
type EffectiveConfiguredPresence = { readonly kind: "absent" } | { readonly kind: "present"; readonly value: number };

type EffectiveBaseSource = "configured" | "previewFallback";

type EffectiveTransformId = "singlePlayerMultiply";

interface EffectiveTransform {
  readonly id: EffectiveTransformId;
  readonly label: string;
  readonly factor: number;
}

type EffectiveConfidence = "verified" | "partial" | "unavailable";

interface EffectiveDiagnostic {
  readonly code: string;
  readonly message: string;
}

export interface ResolveEffectiveRateInput {
  readonly settingId: EffectiveRateSettingId;
  readonly configured: EffectiveConfiguredPresence;
  readonly singlePlayerSettings: boolean;
}

export interface EffectiveRateResolution {
  readonly settingId: EffectiveRateSettingId;
  /** Explicit value vs absence — never invents a write from a preview fallback. */
  readonly configured: EffectiveConfiguredPresence;
  /** Numeric base used for preview math (configured value or labeled fallback). */
  readonly baseValue: number;
  readonly baseSource: EffectiveBaseSource;
  readonly transforms: readonly EffectiveTransform[];
  readonly effectiveValue: number;
  readonly confidence: EffectiveConfidence;
  readonly diagnostics: readonly EffectiveDiagnostic[];
  /**
   * Value the editor may write if the operator commits this setting.
   * Always `null` when configured was absent or not a positive finite
   * multiplier — preview fallbacks do not write.
   */
  readonly pendingWriteValue: number | null;
}

/**
 * Additional factors ASA applies when `bUseSingleplayerSettings` is true.
 * Source: https://ark.wiki.gg/wiki/Single_Player
 */
export const SINGLE_PLAYER_RATE_FACTORS = {
  tamingRate: 2.5,
  eggHatchRate: 9,
  maturationRate: 35,
  matingIntervalMultiplier: 0.15,
  cuddleIntervalMultiplier: 0.17,
} as const satisfies Record<EffectiveRateSettingId, number>;

/** Verified ASA preview fallback when the key is absent (does not invent a write). */
export const EFFECTIVE_RATE_PREVIEW_FALLBACK = 1;

const SP_TRANSFORM_LABEL = "Single Player settings multiply";

function isValidConfiguredMultiplier(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

export function isEffectiveRateSettingId(value: string): value is EffectiveRateSettingId {
  return Object.prototype.hasOwnProperty.call(SINGLE_PLAYER_RATE_FACTORS, value);
}

/**
 * Resolve configured → effective for a curated rate setting.
 * No UI may maintain its own copy of these factors or fallback rules.
 */
export function resolveEffectiveRate(input: ResolveEffectiveRateInput): EffectiveRateResolution {
  const { settingId, configured, singlePlayerSettings } = input;
  const factor = SINGLE_PLAYER_RATE_FACTORS[settingId];

  const configuredValue = configured.kind === "present" ? configured.value : null;
  const validConfigured = configuredValue !== null && isValidConfiguredMultiplier(configuredValue);
  const baseValue = validConfigured ? configuredValue : EFFECTIVE_RATE_PREVIEW_FALLBACK;
  const baseSource: EffectiveBaseSource = validConfigured ? "configured" : "previewFallback";

  const transforms: EffectiveTransform[] = [];
  if (singlePlayerSettings) {
    transforms.push({
      id: "singlePlayerMultiply",
      label: SP_TRANSFORM_LABEL,
      factor,
    });
  }

  const effectiveValue = transforms.reduce((value, transform) => value * transform.factor, baseValue);

  const diagnostics: EffectiveDiagnostic[] = [];
  if (configured.kind === "absent") {
    diagnostics.push({
      code: "preview_fallback",
      message: `Key is absent; preview uses ASA fallback ${EFFECTIVE_RATE_PREVIEW_FALLBACK}× and does not invent a pending write.`,
    });
  } else if (!validConfigured) {
    diagnostics.push({
      code: "invalid_configured",
      message: `Configured value is not a positive finite multiplier; preview uses ASA fallback ${EFFECTIVE_RATE_PREVIEW_FALLBACK}× and does not invent a pending write.`,
    });
  }
  if (!Number.isFinite(effectiveValue)) {
    diagnostics.push({
      code: "effective_overflow",
      message: "Effective rate overflowed to a non-finite value; in-game preview is unavailable.",
    });
  }

  return {
    settingId,
    configured,
    baseValue,
    baseSource,
    transforms,
    effectiveValue,
    confidence: Number.isFinite(effectiveValue) ? "verified" : "unavailable",
    diagnostics,
    pendingWriteValue: validConfigured ? configuredValue : null,
  };
}

/** Format a number the same way the Configuration assistant historically did. */
export function formatEffectiveRateNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(4).replace(/0+$/, "").replace(/\.$/, "");
}

/** Configured multiplier as written to the INI (e.g. `10×`). */
export function formatConfiguredRateLabel(value: number): string {
  return `${formatEffectiveRateNumber(value)}×`;
}

/** Tooltip copy for SP-on badges: the extra factor ARK applies for this rate. */
export function formatSinglePlayerMultiplyTooltip(factor: number): string {
  return `With single-player on, the game multiplies this by ${formatEffectiveRateNumber(factor)}×.`;
}

/**
 * Second-line Review copy for SP-affected rates.
 * Avoids a bare dash when only one side had single-player on.
 */
export function formatInGameChangeLine(beforeInGame?: string, afterInGame?: string): string | null {
  if (beforeInGame && afterInGame) return `About ${beforeInGame} → ${afterInGame} in game`;
  if (afterInGame) return `About ${afterInGame} in game`;
  if (beforeInGame) return `Was about ${beforeInGame} in game`;
  return null;
}

export function singlePlayerFactorForSetting(settingId: EffectiveRateSettingId): number {
  return SINGLE_PLAYER_RATE_FACTORS[settingId];
}

/**
 * Approx in-game rate after Single Player transforms, or `null` when SP is off.
 * Example: `≈350×`.
 */
export function formatInGameApproxRateLabel(resolution: EffectiveRateResolution): string | null {
  if (resolution.transforms.length === 0) return null;
  if (!Number.isFinite(resolution.effectiveValue)) return null;
  return `≈${formatEffectiveRateNumber(resolution.effectiveValue)}×`;
}

/**
 * Compact configured → effective string (tests / single-line contexts).
 * Prefer split configured + in-game labels in Review so change rows do not chain arrows.
 * Uses `baseValue` so invalid/absent configured values show the ASA preview fallback.
 */
export function formatEffectiveRateLabel(resolution: EffectiveRateResolution): string {
  const configuredText = formatConfiguredRateLabel(resolution.baseValue);
  const inGame = formatInGameApproxRateLabel(resolution);
  if (!inGame) return configuredText;
  return `${configuredText} → ${inGame}`;
}

/** Convenience for present draft numbers (wizard always holds a number in memory). */
export function resolvePresentEffectiveRate(
  settingId: EffectiveRateSettingId,
  configuredValue: number,
  singlePlayerSettings: boolean,
): EffectiveRateResolution {
  return resolveEffectiveRate({
    settingId,
    configured: { kind: "present", value: configuredValue },
    singlePlayerSettings,
  });
}
