import type { ReactElement } from "react";
import { GearSix, PushPin, SlidersHorizontal } from "@phosphor-icons/react";
import { SegmentedControl, type SegmentedControlProps } from "@mantine/core";
import type { IniEditorView, IniFileKey } from "@shared/types";
import { compactLabeledSegmentLabel, compactLabeledSegmentedRootClass } from "@ui/CompactSegmented/CompactSegmented";

interface Props {
  value: IniEditorView;
  onChange: (value: IniEditorView) => void;
  size?: SegmentedControlProps["size"];
  disabled?: boolean;
  /** Workspace INI editor only — cluster template modal stays GUS/Game. */
  includePinned?: boolean;
  /** Files that still have unsaved lines. The open file does not show the dot. */
  pending?: Partial<Record<IniFileKey, boolean>>;
}

function acceptView(value: string, includePinned: boolean): value is IniEditorView {
  if (value === "gameUserSettings" || value === "game") return true;
  return includePinned && value === "pinned";
}

/** Shared GameUserSettings.ini / Game.ini (/ optional Pinned) switch for INI editors. */
export function IniFileSegmented(props: Props): ReactElement {
  const pending = props.pending;
  const includePinned = props.includePinned === true;
  const data: Array<{ label: ReactElement; value: IniEditorView }> = [
    {
      value: "gameUserSettings",
      label: compactLabeledSegmentLabel(
        "GameUserSettings.ini",
        <SlidersHorizontal size={14} aria-hidden="true" />,
        pending?.gameUserSettings === true && props.value !== "gameUserSettings",
      ),
    },
    {
      value: "game",
      label: compactLabeledSegmentLabel(
        "Game.ini",
        <GearSix size={14} aria-hidden="true" />,
        pending?.game === true && props.value !== "game",
      ),
    },
  ];
  if (includePinned) {
    data.push({
      value: "pinned",
      label: compactLabeledSegmentLabel("Pinned", <PushPin size={14} aria-hidden="true" />),
    });
  }
  return (
    <SegmentedControl
      size={props.size ?? "xs"}
      aria-label="INI file"
      value={props.value}
      disabled={props.disabled}
      data={data}
      className={compactLabeledSegmentedRootClass}
      onChange={(value) => {
        if (acceptView(value, includePinned)) {
          props.onChange(value);
        }
      }}
    />
  );
}
