import React, { useCallback, useMemo, useRef, useState } from "react";
import {
	Grid,
	MenuProps,
	SxProps,
	Theme,
	Tooltip,
	useMediaQuery,
	useTheme,
} from "@mui/material";
import {
	Add as AddIcon,
	Menu as MenuIcon,
	Publish as ImportIcon,
	Refresh as RefreshIcon,
	Tune as TuneIcon,
} from "@mui/icons-material";
import { ExportIcon } from "../../Icons";
import ActionButton from "../../UIKit/ActionButton";
import { SmallestIconButton } from "../../Small";
import VerticalDivider from "../../VerticalDivider";
import type { IDataGridExporter } from "./index";
import ExportMenu from "./ExportMenu";
import ComponentWithLabel from "../../UIKit/ComponentWithLabel";
import { IDataGridAddButton } from "../DataGrid";
import ResetMenu, { ResetCallbacks } from "./ResetMenu";
import useCCTranslations from "../../../utils/useCCTranslations";
import ActionBarMenu, { type ActionBarMenuSlotProps } from "./ActionBarMenu";
import useMenuButton from "../../../utils/internal/useMenuButton";
import HeaderIconButton from "./HeaderIconButton";

/** No add buttons in More options (wider screens) */
const NO_ADD_BUTTONS: IDataGridAddButton[] = [];

// the bar: its buttons and dividers side by side, as tall as the tallest
const ACTION_BAR_SX: SxProps<Theme> = { alignItems: "stretch" };
// the add buttons, at the bar's end, centred in its height
const ADD_BUTTONS_SX: SxProps<Theme> = {
	justifyContent: "flex-end",
	alignItems: "center",
};
// the icon of an add button that sets none
const DEFAULT_ADD_ICON = <AddIcon />;

export interface IDataGridActionBarViewProps extends ResetCallbacks {
	/**
	 * Callback to toggle the settings popover
	 */
	toggleSettings?: () => void;
	/**
	 * Callback for add new button.
	 * If set to string: disabled add new button reason
	 * If not defined: Disables add new button
	 */
	handleAddNew?: (() => void) | string | IDataGridAddButton[];
	/**
	 * Callback for import button click
	 * If not defined: Disables import button
	 */
	handleImport?: () => void;
	/**
	 * Does this grid have an custom filter bar?
	 */
	hasCustomFilterBar: boolean;
	/**
	 * List of available export providers
	 */
	exporters?: IDataGridExporter<unknown>[];
	/**
	 * Hide reset menu
	 */
	hideReset: boolean;
}

const ActionBarView = (props: IDataGridActionBarViewProps) => {
	const {
		toggleSettings,
		handleAddNew,
		handleImport,
		hasCustomFilterBar,
		exporters,
		hideReset,
		// reset callbacks
		refresh,
		resetFilter,
		resetSort,
		resetColumn,
		resetWidth,
		resetAll,
	} = props;
	const theme = useTheme();
	const bpMdUp = useMediaQuery(theme.breakpoints.up("md"), { noSsr: true });
	const bpSmUp = useMediaQuery(theme.breakpoints.up("sm"), { noSsr: true });

	const { t } = useCCTranslations();

	const handleToggleSettings = useCallback(
		(evt: React.MouseEvent) => {
			evt.stopPropagation();
			evt.preventDefault();
			if (toggleSettings) toggleSettings();
		},
		[toggleSettings],
	);

	const [exportAnchorEl, setExportAnchorEl] =
		useState<MenuProps["anchorEl"]>(undefined);
	const openExportMenu = useCallback(
		(evt: React.MouseEvent) => {
			setExportAnchorEl(evt.currentTarget);
		},
		[setExportAnchorEl],
	);

	const closeExportMenu = useCallback(() => {
		setExportAnchorEl(null);
	}, [setExportAnchorEl]);
	const moreOptionsRef = useRef<HTMLButtonElement>(null);
	// from the phone's "More options" menu: anchored to its button, as the
	// menu's entry closes with that menu
	const openExportMenuFromMoreOptions = useCallback(() => {
		setExportAnchorEl(moreOptionsRef.current);
	}, []);

	const [resetAnchorEl, setResetAnchorEl] =
		useState<MenuProps["anchorEl"]>(undefined);
	const openResetDialog = useCallback((evt: React.MouseEvent) => {
		setResetAnchorEl(evt.currentTarget);
	}, []);
	const closeResetMenu = useCallback(() => {
		setResetAnchorEl(null);
	}, []);
	// from the phone's "More options" menu: anchored to its button, as the
	// menu's entry closes with that menu
	const openResetDialogFromMoreOptions = useCallback(() => {
		setResetAnchorEl(moreOptionsRef.current);
	}, []);

	const [settingsAnchorEl, setSettingsAnchorEl] =
		useState<MenuProps["anchorEl"]>(undefined);
	const openSettingsMenu = useCallback((evt: React.MouseEvent) => {
		setSettingsAnchorEl(evt.currentTarget);
	}, []);
	const closeSettingsMenu = useCallback(() => {
		setSettingsAnchorEl(undefined);
	}, []);

	// on phones with "More options" (see showMoreOptions), its "Reset" and
	// "Export" entries open the reset and export menus instead of the buttons
	const moreOptionsMenu = useMenuButton(!!settingsAnchorEl);
	const resetMenu = useMenuButton(!!resetAnchorEl);
	const exportMenu = useMenuButton(!!exportAnchorEl);
	const moreOptionsSlotProps = useMemo(
		(): ActionBarMenuSlotProps => ({
			...moreOptionsMenu.slotProps,
			resetItem: resetMenu.buttonProps,
			exportItem: exportMenu.buttonProps,
		}),
		[moreOptionsMenu.slotProps, resetMenu.buttonProps, exportMenu.buttonProps],
	);

	const addButtons = useMemo(
		(): IDataGridAddButton[] =>
			Array.isArray(handleAddNew)
				? handleAddNew
				: handleAddNew == null
					? []
					: [
							{
								icon: undefined,
								label: t("standalone.data-grid.header.new") ?? "",
								onClick:
									typeof handleAddNew === "function" ? handleAddNew : undefined,
								disableHint:
									typeof handleAddNew === "string" ? handleAddNew : undefined,
							},
						],
		[handleAddNew, t],
	);
	// on phones the header holds only the first add button, the others are
	// entries of "More options"
	const headerAddButtons = bpSmUp ? addButtons : addButtons.slice(0, 1);
	const menuAddButtons = useMemo(
		() => (bpSmUp ? NO_ADD_BUTTONS : addButtons.slice(1)),
		[bpSmUp, addButtons],
	);
	// "Columns", "Reset", "Export" and "Import"
	const numButtons = [
		toggleSettings,
		!hideReset,
		exporters,
		handleImport,
	].filter(Boolean).length;
	// On phones "More options" holds "Columns", "Reset", "Export" and "Import"
	// where they don't fit: beside a filter bar, beside a second add button
	// (in the menu too), or more than two of them beside an add button. A
	// 320px phone fits Search, two of them and an add button, or all four.
	const showMoreOptions =
		!bpSmUp &&
		(numButtons > 0 || menuAddButtons.length > 0) &&
		(hasCustomFilterBar ||
			menuAddButtons.length > 0 ||
			(addButtons.length > 0 && numButtons > 2));

	return (
		<Grid container sx={ACTION_BAR_SX} wrap={"nowrap"}>
			{showMoreOptions ? (
				<>
					{hasCustomFilterBar && (
						<Grid key={"divider-1"}>
							<VerticalDivider />
						</Grid>
					)}
					<Grid key={"more-options"}>
						<HeaderIconButton
							ref={moreOptionsRef}
							{...moreOptionsMenu.buttonProps}
							color={"primary"}
							onClick={openSettingsMenu}
							size="large"
							aria-label={t("standalone.data-grid.header.more-options")}
						>
							<MenuIcon />
						</HeaderIconButton>
					</Grid>
					<ActionBarMenu
						anchorEl={settingsAnchorEl}
						toggleSettings={toggleSettings}
						openResetDialog={
							hideReset ? undefined : openResetDialogFromMoreOptions
						}
						openExportMenu={
							exporters ? openExportMenuFromMoreOptions : undefined
						}
						handleImport={handleImport}
						addButtons={menuAddButtons}
						onClose={closeSettingsMenu}
						slotProps={moreOptionsSlotProps}
					/>
				</>
			) : (
				<>
					{toggleSettings && (
						<>
							{hasCustomFilterBar && (
								<Grid key={"divider-1"}>
									<VerticalDivider />
								</Grid>
							)}
							<Grid key={"settings"}>
								{bpMdUp ? (
									<ComponentWithLabel
										control={
											<SmallestIconButton
												color={"primary"}
												aria-label={t("standalone.data-grid.header.settings")}
											>
												<TuneIcon />
											</SmallestIconButton>
										}
										labelText={t("standalone.data-grid.header.settings")}
										onClick={handleToggleSettings}
										labelPlacement={"bottom"}
									/>
								) : (
									<Tooltip title={t("standalone.data-grid.header.settings")}>
										<HeaderIconButton
											color={"primary"}
											onClick={handleToggleSettings}
											size="large"
											aria-label={t("standalone.data-grid.header.settings")}
										>
											<TuneIcon />
										</HeaderIconButton>
									</Tooltip>
								)}
							</Grid>
						</>
					)}
					{!hideReset && (
						<>
							<Grid key={"divider-4"}>
								<VerticalDivider />
							</Grid>
							<Grid key={"reset"}>
								{bpMdUp ? (
									<ComponentWithLabel
										control={
											<SmallestIconButton
												{...resetMenu.buttonProps}
												color={"primary"}
												aria-label={t("standalone.data-grid.header.reset")}
											>
												<RefreshIcon />
											</SmallestIconButton>
										}
										labelText={t("standalone.data-grid.header.reset")}
										onClick={openResetDialog}
										labelPlacement={"bottom"}
									/>
								) : (
									<Tooltip title={t("standalone.data-grid.header.reset")}>
										<HeaderIconButton
											{...resetMenu.buttonProps}
											color={"primary"}
											onClick={openResetDialog}
											size="large"
											aria-label={t("standalone.data-grid.header.reset")}
										>
											<RefreshIcon />
										</HeaderIconButton>
									</Tooltip>
								)}
							</Grid>
						</>
					)}
					{exporters && (
						<>
							<Grid key={"divider-3"}>
								<VerticalDivider />
							</Grid>
							<Grid key={"export"}>
								{bpMdUp ? (
									<ComponentWithLabel
										control={
											<SmallestIconButton
												{...exportMenu.buttonProps}
												color={"primary"}
												aria-label={t("standalone.data-grid.header.export")}
											>
												<ExportIcon />
											</SmallestIconButton>
										}
										labelText={t("standalone.data-grid.header.export")}
										onClick={openExportMenu}
										labelPlacement={"bottom"}
									/>
								) : (
									<Tooltip title={t("standalone.data-grid.header.export")}>
										<HeaderIconButton
											{...exportMenu.buttonProps}
											color={"primary"}
											onClick={openExportMenu}
											size="large"
											aria-label={t("standalone.data-grid.header.export")}
										>
											<ExportIcon />
										</HeaderIconButton>
									</Tooltip>
								)}
							</Grid>
						</>
					)}
					{handleImport && (
						<>
							<Grid>
								<VerticalDivider />
							</Grid>
							<Grid key={"import"}>
								{bpMdUp ? (
									<ComponentWithLabel
										control={
											<SmallestIconButton
												color={"primary"}
												aria-label={t("standalone.data-grid.header.import")}
											>
												<ImportIcon />
											</SmallestIconButton>
										}
										labelText={t("standalone.data-grid.header.import")}
										onClick={handleImport}
										labelPlacement={"bottom"}
									/>
								) : (
									<Tooltip title={t("standalone.data-grid.header.import")}>
										<HeaderIconButton
											color={"primary"}
											onClick={handleImport}
											size="large"
											aria-label={t("standalone.data-grid.header.import")}
										>
											<ImportIcon />
										</HeaderIconButton>
									</Tooltip>
								)}
							</Grid>
						</>
					)}
				</>
			)}
			{headerAddButtons.length > 0 && (
				<>
					<Grid key={"divider-2"} size="grow" />
					<Grid
						container
						key={"new"}
						sx={ADD_BUTTONS_SX}
						spacing={2}
						wrap={"nowrap"}
					>
						{headerAddButtons.map((entry, index) => {
							const btn = (
								<ActionButton
									small={!bpSmUp}
									icon={entry.icon ?? DEFAULT_ADD_ICON}
									onClick={entry.onClick}
									disabled={!entry.onClick}
								>
									{entry.label}
								</ActionButton>
							);
							return (
								<Grid key={index.toString()}>
									{!entry.onClick && entry.disableHint ? (
										<Tooltip title={entry.disableHint}>
											<span>{btn}</span>
										</Tooltip>
									) : (
										btn
									)}
								</Grid>
							);
						})}
					</Grid>
				</>
			)}
			{exporters && (
				<ExportMenu
					exporters={exporters}
					anchorEl={exportAnchorEl}
					onClose={closeExportMenu}
					slotProps={exportMenu.slotProps}
				/>
			)}
			<ResetMenu
				anchorEl={resetAnchorEl}
				onClose={closeResetMenu}
				slotProps={resetMenu.slotProps}
				refresh={refresh}
				resetFilter={resetFilter}
				resetSort={resetSort}
				resetColumn={resetColumn}
				resetWidth={resetWidth}
				resetAll={resetAll}
			/>
		</Grid>
	);
};

export default React.memo(ActionBarView);
