import type { ReactElement } from "react";
import { Badge, Group, Stack, Text } from "@mantine/core";
import {
  previewEffectsRateChanged,
  type PreviewEffectsRateRow,
  type PreviewEffectsSummary,
} from "@shared/ini/preview-effects";
import { AppAlert } from "@ui/AppAlert/AppAlert";
import { AppPanelModal } from "@ui/AppPanelModal/AppPanelModal";

interface Props {
  opened: boolean;
  onClose: () => void;
  summary: PreviewEffectsSummary | null;
}

export function PreviewEffectsModal(props: Props): ReactElement {
  const { opened, onClose, summary } = props;

  return (
    <AppPanelModal opened={opened} onClose={onClose} title="How rates feel in game" size="lg">
      {summary === null ? (
        <Text size="sm" c="dimmed">
          Open these INI files first to see how single-player rates play.
        </Text>
      ) : (
        <Stack gap="md" data-preview-effects-modal>
          <AppAlert color="fossil" title="Single-player boosts are on">
            ARK multiplies these rates again while you play. When a value differs from what is saved, you see both the
            saved rate and your draft. Hatch and grow times for a specific dino are not listed here yet.
          </AppAlert>
          <ComparisonBlock
            title="Difficulty"
            current={summary.current.difficultyLabel}
            pending={summary.pending.difficultyLabel}
            changed={summary.current.difficultyCompareKey !== summary.pending.difficultyCompareKey}
          />
          <ComparisonBlock
            title="Single-player settings"
            current={summary.current.singlePlayerSettings ? "On" : "Off"}
            pending={summary.pending.singlePlayerSettings ? "On" : "Off"}
            changed={summary.current.singlePlayerSettings !== summary.pending.singlePlayerSettings}
          />
          <Stack gap="xs">
            <Text fw={600} size="sm">
              Taming and breeding
            </Text>
            {summary.current.rates.map((currentRate, index) => {
              const pendingRate = summary.pending.rates[index];
              if (!pendingRate) return null;
              return <RateComparisonRow key={currentRate.settingId} current={currentRate} pending={pendingRate} />;
            })}
          </Stack>
        </Stack>
      )}
    </AppPanelModal>
  );
}

function ComparisonBlock(props: { title: string; current: string; pending: string; changed: boolean }): ReactElement {
  return (
    <Stack gap={4}>
      <Group gap="xs">
        <Text fw={600} size="sm">
          {props.title}
        </Text>
        {props.changed && (
          <Badge size="xs" color="attention" variant="light">
            Edited
          </Badge>
        )}
      </Group>
      {props.changed ? (
        <Group justify="space-between" gap="md" wrap="wrap">
          <SideValue label="Saved" value={props.current} />
          <SideValue label="Your draft" value={props.pending} emphasize />
        </Group>
      ) : (
        <Text size="sm">{props.current}</Text>
      )}
    </Stack>
  );
}

function RateComparisonRow(props: { current: PreviewEffectsRateRow; pending: PreviewEffectsRateRow }): ReactElement {
  const changed = previewEffectsRateChanged(props.current, props.pending);
  return (
    <Stack
      gap={4}
      p="xs"
      style={{
        border: "1px solid var(--app-color-border-subtle)",
        borderRadius: "var(--app-radius-sm)",
        background: changed
          ? "color-mix(in srgb, var(--app-color-attention) 8%, var(--app-color-surface-chrome))"
          : "var(--app-color-surface-chrome)",
      }}
      data-preview-effects-rate={props.current.settingId}
    >
      <Group gap="xs" justify="space-between" wrap="wrap">
        <Group gap="xs">
          <Text fw={600} size="sm">
            {props.current.label}
          </Text>
          <Text c="dimmed" size="xs">
            {props.current.iniKey}
          </Text>
        </Group>
        {changed && (
          <Badge size="xs" color="attention" variant="light">
            Edited
          </Badge>
        )}
      </Group>
      {changed ? (
        <Group justify="space-between" gap="md" wrap="wrap" align="flex-start">
          <RateSide label="Saved" row={props.current} />
          <RateSide label="Your draft" row={props.pending} emphasize />
        </Group>
      ) : (
        <RateSide row={props.current} />
      )}
    </Stack>
  );
}

function RateSide(props: { label?: string; row: PreviewEffectsRateRow; emphasize?: boolean }): ReactElement {
  return (
    <Stack gap={2} style={{ minWidth: "10rem", flex: "1 1 10rem" }}>
      {props.label ? (
        <Text size="xs" c="dimmed">
          {props.label}
        </Text>
      ) : null}
      <Text size="sm" fw={props.emphasize ? 700 : 500}>
        {props.row.configuredLabel}
      </Text>
      {props.row.inGameLabel ? (
        <Text size="xs" c="dimmed">
          About {props.row.inGameLabel} in game
        </Text>
      ) : null}
    </Stack>
  );
}

function SideValue(props: { label: string; value: string; emphasize?: boolean }): ReactElement {
  return (
    <Stack gap={2} style={{ minWidth: "10rem", flex: "1 1 10rem" }}>
      <Text size="xs" c="dimmed">
        {props.label}
      </Text>
      <Text size="sm" fw={props.emphasize ? 700 : 500}>
        {props.value}
      </Text>
    </Stack>
  );
}
