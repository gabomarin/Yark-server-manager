import { Plus } from "@phosphor-icons/react";
import { Button, Text } from "@mantine/core";
import type { IniFileKey } from "@shared/types";
import { appRaisedSurfaceClass, withAppSurface } from "@ui/AppSurface/appSurfaceClassName";
import { useMemo, useState, type ReactElement } from "react";
import type { IniSettingReference, IniSettingsSort, IniUiCategoryGroup, IniUiSectionGroup } from "../../iniModel";
import classes from "./ConfigurationEditor.module.css";
import { isIniSettingsTableEmpty } from "./configurationEditorChrome";
import {
  renderCategoryGroups,
  renderFileOrderSections,
  renderSettingRows,
  type SettingsGroupActions,
} from "./ConfigurationEditorSettingsGroups";
import { IniAddSettingForm } from "./IniAddSettingForm";
import { defaultIniSection, iniSectionsForNewSetting } from "./iniAddSettingModel";

interface Props {
  loading: boolean;
  iniFile: IniFileKey;
  fileSections: readonly string[];
  sort: IniSettingsSort;
  groupedRows: IniUiCategoryGroup<IniSettingReference>[];
  fileOrderSections: IniUiSectionGroup<IniSettingReference>[];
  highlightRowId: string | null;
  keysInSection: ReadonlyMap<string, ReadonlySet<string>>;
  onAddSetting?: (section: string, key: string, value: string) => void;
  collapsedSections: Record<string, boolean>;
  busy: boolean;
  isRowUnsaved: (row: IniSettingReference) => boolean;
  savedValueForRow: (row: IniSettingReference) => string | null;
  onToggleSection: (sectionName: string) => void;
  onSetSectionGroupsCollapsed: (category: string, collapsed: boolean) => void;
  onUpdateValue: (fileKey: IniFileKey, rowSection: string, key: string, value: string, occurrence?: number) => void;
  onResetRowToDefault: (row: IniSettingReference) => void;
  onRevertRowToSaved: (row: IniSettingReference) => void;
  onOpenAdminList?: () => void;
  showFileBadge?: boolean;
  isSettingPinned?: (row: IniSettingReference) => boolean;
  onTogglePinned?: (row: IniSettingReference) => void;
  /** Cross-file Pinned empty state (no pins yet). */
  emptyContent?: ReactElement | null;
  /** Skip section chrome and list rows in order (Pinned view). */
  flatList?: boolean;
}

function SettingsTableBody(props: {
  loading: boolean;
  emptyTable: boolean;
  emptyContent?: ReactElement | null;
  flatRows: IniSettingReference[] | null;
  sort: IniSettingsSort;
  fileOrderSections: IniUiSectionGroup<IniSettingReference>[];
  groupedRows: IniUiCategoryGroup<IniSettingReference>[];
  collapsedSections: Record<string, boolean>;
  actions: SettingsGroupActions;
}): ReactElement {
  if (props.loading) {
    return (
      <Text c="dimmed" p="md">
        Loading INI…
      </Text>
    );
  }
  if (props.emptyTable) {
    return (
      props.emptyContent ?? (
        <Text c="dimmed" p="md">
          No settings match this filter.
        </Text>
      )
    );
  }
  if (props.flatRows !== null) {
    return <>{renderSettingRows(props.flatRows, props.actions)}</>;
  }
  if (props.sort === "unsorted") {
    return <>{renderFileOrderSections(props.fileOrderSections, props.collapsedSections, props.actions)}</>;
  }
  return <>{renderCategoryGroups(props.groupedRows, props.collapsedSections, props.actions)}</>;
}

export function ConfigurationEditorSettingsTable(props: Props): ReactElement {
  const [formOpen, setFormOpen] = useState(false);
  const [draftSection, setDraftSection] = useState<string | null>(null);
  const canAdd = props.onAddSetting !== undefined;
  const sections = useMemo(
    () => iniSectionsForNewSetting(props.iniFile, props.fileSections),
    [props.iniFile, props.fileSections],
  );

  const onStartDraft = () => {
    setDraftSection((current) => current ?? defaultIniSection(props.iniFile, sections));
    setFormOpen(true);
  };

  const onCommitDraft = (section: string, key: string, value: string) => {
    setFormOpen(false);
    props.onAddSetting?.(section, key, value);
  };

  const actions: SettingsGroupActions = {
    busy: props.busy,
    highlightRowId: props.highlightRowId,
    isRowUnsaved: props.isRowUnsaved,
    savedValueForRow: props.savedValueForRow,
    onToggleSection: props.onToggleSection,
    onSetSectionGroupsCollapsed: props.onSetSectionGroupsCollapsed,
    onUpdateValue: props.onUpdateValue,
    onResetRowToDefault: props.onResetRowToDefault,
    onRevertRowToSaved: props.onRevertRowToSaved,
    onOpenAdminList: props.onOpenAdminList,
    showFileBadge: props.showFileBadge,
    isSettingPinned: props.isSettingPinned,
    onTogglePinned: props.onTogglePinned,
  };
  const flatRows = props.flatList === true ? props.fileOrderSections.flatMap((section) => section.rows) : null;
  const emptyTable = isIniSettingsTableEmpty({
    flatRows,
    sort: props.sort,
    fileOrderSections: props.fileOrderSections,
    groupedRows: props.groupedRows,
  });

  return (
    <>
      {canAdd && !formOpen ? (
        <div className={classes.addSettingBar}>
          <Button size="xs" variant="default" leftSection={<Plus size={14} />} onClick={onStartDraft}>
            Add setting
          </Button>
        </div>
      ) : null}
      {canAdd && formOpen && draftSection !== null ? (
        <IniAddSettingForm
          key={draftSection}
          fileKey={props.iniFile}
          section={draftSection}
          sections={sections}
          keysInSection={props.keysInSection}
          busy={props.busy}
          onSectionChange={setDraftSection}
          onCommit={onCommitDraft}
          onCancel={() => setFormOpen(false)}
        />
      ) : null}
      <div className={withAppSurface(appRaisedSurfaceClass, classes.tableWrap)}>
        <div className={classes.tableHead}>
          <span>Setting</span>
          <span>Value</span>
          <span>Description</span>
          <span />
        </div>
        <div className={classes.tableBody} data-ini-settings-scroll>
          <SettingsTableBody
            loading={props.loading}
            emptyTable={emptyTable}
            emptyContent={props.emptyContent}
            flatRows={flatRows}
            sort={props.sort}
            fileOrderSections={props.fileOrderSections}
            groupedRows={props.groupedRows}
            collapsedSections={props.collapsedSections}
            actions={actions}
          />
        </div>
      </div>
    </>
  );
}
