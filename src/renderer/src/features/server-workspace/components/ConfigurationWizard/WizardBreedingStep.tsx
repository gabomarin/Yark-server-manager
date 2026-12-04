import type { ReactElement } from "react";
import { SimpleGrid, Text } from "@mantine/core";
import {
  formatConfiguredRateLabel,
  formatInGameApproxRateLabel,
  resolvePresentEffectiveRate,
  singlePlayerFactorForSetting,
} from "@shared/ini/effective-settings";
import {
  BREEDING_PRESETS,
  type BreedingPresetId,
  type ConfigurationWizardDraft,
} from "../../configuration-wizard/configurationWizardModel";
import { AppAlert } from "@ui/AppAlert/AppAlert";
import { PresetSelector, PresetValue, WizardStep } from "./ConfigurationWizardParts";

interface Props {
  draft: ConfigurationWizardDraft;
  breedingPreset: BreedingPresetId | "current";
  onBreedingPresetChange: (preset: string) => void;
}

export function WizardBreedingStep(props: Props): ReactElement {
  const { draft, breedingPreset, onBreedingPresetChange } = props;
  const spOn = draft.singlePlayerSettings;
  const hatch = resolvePresentEffectiveRate("eggHatchRate", draft.eggHatchRate, spOn);
  const mature = resolvePresentEffectiveRate("maturationRate", draft.maturationRate, spOn);
  const matingWait = resolvePresentEffectiveRate("matingIntervalMultiplier", draft.matingIntervalMultiplier, spOn);
  const cuddle = resolvePresentEffectiveRate("cuddleIntervalMultiplier", draft.cuddleIntervalMultiplier, spOn);

  return (
    <WizardStep
      title="Tune breeding"
      description="Pick an intensity; the wizard coordinates hatching, growth, mating, and care."
    >
      {spOn && (
        <AppAlert color="attention" title="Single-player settings are on" mb="md">
          Highlighted rates show the INI value and the approx in-game rate after ARK multiplies again. Mating speed,
          imprint amount, and cuddle grace are not part of that Single Player multiply set.
        </AppAlert>
      )}
      <PresetSelector
        value={breedingPreset}
        onChange={onBreedingPresetChange}
        presets={BREEDING_PRESETS}
        currentDescription="Keep the combination this server already uses."
        paced
        ariaLabel="Breeding pace"
      >
        <SimpleGrid cols={{ base: 1, xs: 2, sm: 4 }} spacing="xs">
          <PresetValue
            label="Hatching"
            value={formatConfiguredRateLabel(draft.eggHatchRate)}
            hint={formatInGameApproxRateLabel(hatch)}
            emphasize={spOn}
            singlePlayerFactor={singlePlayerFactorForSetting("eggHatchRate")}
          />
          <PresetValue
            label="Maturation"
            value={formatConfiguredRateLabel(draft.maturationRate)}
            hint={formatInGameApproxRateLabel(mature)}
            emphasize={spOn}
            singlePlayerFactor={singlePlayerFactorForSetting("maturationRate")}
          />
          <PresetValue
            label="Mating wait"
            value={
              spOn
                ? formatConfiguredRateLabel(draft.matingIntervalMultiplier)
                : `${draft.matingIntervalMultiplier}× of base interval`
            }
            hint={formatInGameApproxRateLabel(matingWait)}
            emphasize={spOn}
            singlePlayerFactor={singlePlayerFactorForSetting("matingIntervalMultiplier")}
          />
          <PresetValue label="Mating speed" value={`${draft.matingSpeedMultiplier}×`} />
          <PresetValue
            label="Cuddle interval"
            value={
              spOn
                ? formatConfiguredRateLabel(draft.cuddleIntervalMultiplier)
                : `${draft.cuddleIntervalMultiplier}× of base interval`
            }
            hint={formatInGameApproxRateLabel(cuddle)}
            emphasize={spOn}
            singlePlayerFactor={singlePlayerFactorForSetting("cuddleIntervalMultiplier")}
          />
          <PresetValue label="Imprint amount" value={`${draft.babyImprintAmountMultiplier}×`} />
          <PresetValue label="Cuddle grace" value={`${draft.babyCuddleGracePeriodMultiplier}×`} />
        </SimpleGrid>
      </PresetSelector>
      <Text c="dimmed" size="xs">
        Cuddle interval scales with maturation so imprint can still reach 100%. Faster presets give more % per cuddle so
        you can miss a few care windows; no preset is meant for a single one-shot cuddle on long raises.
      </Text>
    </WizardStep>
  );
}
