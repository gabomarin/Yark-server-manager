import type { ReactElement } from "react";
import { Badge, Group, Stack, Text } from "@mantine/core";
import type { PreviewEffectsRateRow, PreviewEffectsSummary } from "@shared/ini/preview-effects";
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
    <AppPanelModal opened={opened} onClose={onClose} title="Preview effects" size="lg">
      {summary === null ? (
        <Text size="sm" c="dimmed">
          Load the INI files to preview difficulty and Single Player rates.
        </Text>
      ) : (
        <Stack gap="md" data-preview-effects-modal>
          <AppAlert color="fossil" title="Current versus pending">
            Saved values on the left, your unsaved draft on the right. Approx in-game rates use the shared Single Player
            engine. Creature-specific hatch and mature times are not included yet.
          </AppAlert>
          {!summary.hasDifferences && (
            <Text size="sm" c="dimmed">
              Pending matches Current for difficulty and these rates.
            </Text>
          )}
          <ComparisonBlock
            title="Difficulty"
            current={summary.current.difficultyLabel}
            pending={summary.pending.difficultyLabel}
          />
          <ComparisonBlock
            title="Single-player settings"
            current={summary.current.singlePlayerSettings ? "On" : "Off"}
            pending={summary.pending.singlePlayerSettings ? "On" : "Off"}
          />
          <Stack gap="xs">
            <Text fw={600} size="sm">
              Rates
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

function ComparisonBlock(props: { title: string; current: string; pending: string }): ReactElement {
  const changed = props.current !== props.pending;
  return (
    <Stack gap={4}>
      <Group gap="xs">
        <Text fw={600} size="sm">
          {props.title}
        </Text>
        {changed && (
          <Badge size="xs" color="attention" variant="light">
            Changed
          </Badge>
        )}
      </Group>
      <Group justify="space-between" gap="md" wrap="wrap">
        <SideValue label="Current" value={props.current} />
        <SideValue label="Pending" value={props.pending} emphasize={changed} />
      </Group>
    </Stack>
  );
}

function RateComparisonRow(props: { current: PreviewEffectsRateRow; pending: PreviewEffectsRateRow }): ReactElement {
  const changed =
    props.current.configuredLabel !== props.pending.configuredLabel ||
    props.current.inGameLabel !== props.pending.inGameLabel;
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
            Changed
          </Badge>
        )}
      </Group>
      <Group justify="space-between" gap="md" wrap="wrap" align="flex-start">
        <RateSide label="Current" row={props.current} />
        <RateSide label="Pending" row={props.pending} emphasize={changed} />
      </Group>
    </Stack>
  );
}

function RateSide(props: { label: string; row: PreviewEffectsRateRow; emphasize?: boolean }): ReactElement {
  return (
    <Stack gap={2} style={{ minWidth: "10rem", flex: "1 1 10rem" }}>
      <Text size="xs" c="dimmed">
        {props.label}
      </Text>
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
