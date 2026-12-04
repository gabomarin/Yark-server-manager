import type { ReactElement } from "react";
import { SimpleGrid, Text } from "@mantine/core";
import {
  formatConfiguredRateLabel,
  formatInGameApproxRateLabel,
  resolvePresentEffectiveRate,
  singlePlayerFactorForSetting,
} from "@shared/ini/effective-settings";
import {
  PROGRESSION_PRESETS,
  type ConfigurationWizardDraft,
  type ProgressionPresetId,
} from "../../configuration-wizard/configurationWizardModel";
import { AppAlert } from "@ui/AppAlert/AppAlert";
import { PresetSelector, PresetValue, WizardStep } from "./ConfigurationWizardParts";
import { WizardDifficultyControl, type DifficultyChoice } from "./WizardDifficultyControl";

interface Props {
  draft: ConfigurationWizardDraft;
  progressionPreset: ProgressionPresetId | "current";
  difficultyChoice: DifficultyChoice;
  onProgressionPresetChange: (preset: string) => void;
  onDifficultyChoiceChange: (choice: string) => void;
  onCustomLevelChange: (level: number) => void;
}

export function WizardPaceStep(props: Props): ReactElement {
  const {
    draft,
    progressionPreset,
    difficultyChoice,
    onProgressionPresetChange,
    onDifficultyChoiceChange,
    onCustomLevelChange,
  } = props;
  const spOn = draft.singlePlayerSettings;
  const taming = resolvePresentEffectiveRate("tamingRate", draft.tamingRate, spOn);

  return (
    <WizardStep
      title="Set the progression pace"
      description="Choose how progression should feel. Exact rates stay visible before you apply."
    >
      {spOn && (
        <AppAlert color="attention" title="Single-player settings are on" mb="md">
          Highlighted rates show the value written to the INI and the approx in-game rate after ARK multiplies again.
          Experience cannot be shown as a single multiplier while Single Player is on.
        </AppAlert>
      )}
      <PresetSelector
        value={progressionPreset}
        onChange={onProgressionPresetChange}
        presets={PROGRESSION_PRESETS}
        currentDescription="Keep the values this server already uses."
        paced
        ariaLabel="Progression pace"
      >
        <SimpleGrid cols={{ base: 1, xs: 2, sm: 4 }} spacing="xs">
          <PresetValue label="Experience" value={`${draft.xpRate}×`} />
          <PresetValue label="Harvesting" value={`${draft.harvestRate}×`} />
          <PresetValue
            label="Taming"
            value={formatConfiguredRateLabel(draft.tamingRate)}
            hint={formatInGameApproxRateLabel(taming)}
            emphasize={spOn}
            singlePlayerFactor={singlePlayerFactorForSetting("tamingRate")}
          />
          <PresetValue label="Resource respawn" value={`${draft.resourcesRespawnPeriodMultiplier}×`} />
        </SimpleGrid>
      </PresetSelector>
      <Text c="dimmed" size="xs">
        For resource respawn, a lower value means nodes come back sooner.
      </Text>
      <WizardDifficultyControl
        choice={difficultyChoice}
        draft={draft}
        onChoiceChange={onDifficultyChoiceChange}
        onCustomLevelChange={onCustomLevelChange}
      />
    </WizardStep>
  );
}
