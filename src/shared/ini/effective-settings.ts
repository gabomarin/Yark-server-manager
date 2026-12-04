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
  | "tamingRate"
  | "eggHatchRate"
  | "maturationRate"
  | "matingIntervalMultiplier"
  | "cuddleIntervalMultiplier";

/** How the configured value appears in the INI / draft. */
export type EffectiveConfiguredPresence =
  | { readonly kind: "absent" }
  | { readonly kind: "present"; readonly value: number };

export type EffectiveBaseSource = "configured" | "previewFallback";

export type EffectiveTransformId = "singlePlayerMultiply";

export interface EffectiveTransform {
  readonly id: EffectiveTransformId;
  readonly label: string;
  readonly factor: number;
}

export type EffectiveConfidence = "verified" | "partial" | "unavailable";

export interface EffectiveDiagnostic {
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
   * Always `null` when configured was absent — preview fallbacks do not write.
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

  const baseValue = configured.kind === "present" ? configured.value : EFFECTIVE_RATE_PREVIEW_FALLBACK;
  const baseSource: EffectiveBaseSource = configured.kind === "present" ? "configured" : "previewFallback";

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
  if (baseSource === "previewFallback") {
    diagnostics.push({
      code: "preview_fallback",
      message: `Key is absent; preview uses ASA fallback ${EFFECTIVE_RATE_PREVIEW_FALLBACK}× and does not invent a pending write.`,
    });
  }

  return {
    settingId,
    configured,
    baseValue,
    baseSource,
    transforms,
    effectiveValue,
    confidence: "verified",
    diagnostics,
    pendingWriteValue: configured.kind === "present" ? configured.value : null,
  };
}

/** Format a number the same way the Configuration assistant historically did. */
export function formatEffectiveRateNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(4).replace(/0+$/, "").replace(/\.$/, "");
}

/**
 * Operator-facing configured → effective label for Pace / Breeding rows.
 * When Single Player is off, shows only the configured multiplier.
 */
export function formatEffectiveRateLabel(resolution: EffectiveRateResolution): string {
  const configuredDisplay =
    resolution.configured.kind === "present"
      ? resolution.configured.value
      : resolution.baseValue;
  const configuredText = `${formatEffectiveRateNumber(configuredDisplay)}×`;
  if (resolution.transforms.length === 0) return configuredText;
  return `${configuredText} → ${formatEffectiveRateNumber(resolution.effectiveValue)}×`;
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
