import type { ReactElement } from "react";
import { Badge, Group, SimpleGrid, Stack, Text } from "@mantine/core";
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
  const spToggleChanged =
    summary !== null && summary.current.singlePlayerSettings !== summary.pending.singlePlayerSettings;

  return (
    <AppPanelModal opened={opened} onClose={onClose} title="Preview SP rates" size="md">
      {summary === null ? (
        <Text size="sm" c="dimmed">
          Open these INI files first to preview Single Player rates.
        </Text>
      ) : (
        <Stack gap="sm" data-preview-effects-modal>
          <AppAlert color="fossil" title="Single-player settings are on">
            ARK multiplies these rates again while SP settings are on.
          </AppAlert>
          <ComparisonBlock
            title="Difficulty"
            current={summary.current.difficultyLabel}
            pending={summary.pending.difficultyLabel}
            changed={summary.current.difficultyCompareKey !== summary.pending.difficultyCompareKey}
          />
          {spToggleChanged && (
            <ComparisonBlock
              title="Single-player settings"
              current={summary.current.singlePlayerSettings ? "On" : "Off"}
              pending={summary.pending.singlePlayerSettings ? "On" : "Off"}
              changed
            />
          )}
          <Stack gap={6}>
            <Text fw={600} size="sm">
              Taming and breeding
            </Text>
            <SimpleGrid cols={{ base: 1, xs: 2 }} spacing="xs">
              {summary.current.rates.map((currentRate, index) => {
                const pendingRate = summary.pending.rates[index];
                if (!pendingRate) return null;
                return <RateTile key={currentRate.settingId} current={currentRate} pending={pendingRate} />;
              })}
            </SimpleGrid>
          </Stack>
        </Stack>
      )}
    </AppPanelModal>
  );
}

function ComparisonBlock(props: { title: string; current: string; pending: string; changed: boolean }): ReactElement {
  return (
    <Group gap="xs" wrap="wrap" align="baseline">
      <Text fw={600} size="sm">
        {props.title}
      </Text>
      {props.changed ? (
        <>
          <Badge size="xs" color="attention" variant="light">
            Edited
          </Badge>
          <Text size="sm" c="dimmed">
            Saved {props.current}
          </Text>
          <Text size="sm" fw={700}>
            Draft {props.pending}
          </Text>
        </>
      ) : (
        <Text size="sm">{props.current}</Text>
      )}
    </Group>
  );
}

function RateTile(props: { current: PreviewEffectsRateRow; pending: PreviewEffectsRateRow }): ReactElement {
  const changed = previewEffectsRateChanged(props.current, props.pending);
  return (
    <Stack
      gap={2}
      px="xs"
      py={6}
      style={{
        border: "1px solid var(--app-color-border-subtle)",
        borderRadius: "var(--app-radius-sm)",
        background: changed
          ? "color-mix(in srgb, var(--app-color-attention) 8%, var(--app-color-surface-chrome))"
          : "var(--app-color-surface-chrome)",
        minWidth: 0,
      }}
      data-preview-effects-rate={props.current.settingId}
    >
      <Group gap={6} wrap="nowrap" justify="space-between">
        <Text fw={600} size="sm" truncate>
          {props.current.label}
        </Text>
        {changed && (
          <Badge size="xs" color="attention" variant="light">
            Edited
          </Badge>
        )}
      </Group>
      {changed ? (
        <Stack gap={2}>
          <RateLine prefix="Saved" row={props.current} />
          <RateLine prefix="Draft" row={props.pending} emphasize />
        </Stack>
      ) : (
        <RateLine row={props.current} />
      )}
    </Stack>
  );
}

function RateLine(props: { prefix?: string; row: PreviewEffectsRateRow; emphasize?: boolean }): ReactElement {
  const inGame = props.row.inGameLabel ? ` · ${props.row.inGameLabel} in game` : "";
  return (
    <Text size="sm" fw={props.emphasize ? 700 : 500}>
      {props.prefix ? `${props.prefix} ` : ""}
      {props.row.configuredLabel}
      {inGame ? (
        <Text component="span" size="sm" c="dimmed" fw={400}>
          {inGame}
        </Text>
      ) : null}
    </Text>
  );
}
