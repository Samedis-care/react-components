import React, { ChangeEvent, useCallback, useId, useMemo } from "react";
import {
	Box,
	Button,
	Divider,
	Grid,
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableRow,
	styled,
	SxProps,
	Theme,
} from "@mui/material";
import {
	DataGridContentOverlayClosed,
	DataGridContentOverlayPaper,
	IDataGridColumnDef,
	IDataGridColumnProps,
	isDataGridColumnPinned,
	useDataGridProps,
} from "../DataGrid";
import useCCTranslations from "../../../utils/useCCTranslations";
import focusRing from "../../../utils/internal/focusRing";
import SettingsCheckbox from "./SettingsCheckbox";
import SettingsColumnQuery, {
	DataGridSettingsColumnQuery,
} from "./SettingsColumnQuery";
import visuallyHidden from "../../../utils/internal/visuallyHidden";
import SettingsShowHideAll from "./SettingsShowHideAll";

export interface IDataGridSettingsDialogProps extends IDataGridColumnProps {
	/**
	 * Callback to close settings pop-over
	 */
	closeGridSettings: () => void;
	/**
	 * Event to toggle column locked state
	 * @param evt The change event
	 */
	toggleColumnLock: (evt: ChangeEvent<HTMLInputElement>) => void;
	/**
	 * Event to toggle column hidden state
	 * @param evt The change event
	 */
	toggleColumnVisibility: (evt: ChangeEvent<HTMLInputElement>) => void;
	/**
	 * Shows or hides the given columns ("Show/Hide all")
	 * @param fields The fields of the columns
	 * @param visible true shows them, false hides them
	 */
	setColumnsVisible: (fields: string[], visible: boolean) => void;
	/**
	 * Is the column pinned? (field -> pinned)
	 */
	columnPinned: Record<string, boolean>;
	/**
	 * Is the column hidden? (field -> hidden)
	 */
	columnHidden: Record<string, boolean>;
	/**
	 * What each column that sorts or filters the list puts on the query,
	 * hidden or not (field -> query). A column missing here neither sorts nor
	 * filters.
	 */
	columnQuery: Record<string, DataGridSettingsColumnQuery>;
}

const StyledTable = styled(Table, {
	name: "CcDataGrid",
	slot: "settingsTable",
})({});

const StyledTableRow = styled(TableRow, {
	name: "CcDataGrid",
	slot: "settingsTableRow",
})({});

const StyledTableHead = styled(TableHead, {
	name: "CcDataGrid",
	slot: "settingsTableHead",
})({});

const StyledTableBody = styled(TableBody, {
	name: "CcDataGrid",
	slot: "settingsTableBody",
})({});

const StyledTableCell = styled(TableCell, {
	name: "CcDataGrid",
	slot: "settingsTableCell",
})({
	padding: 4,
});

// announces that no column matches the column search (a live region must
// exist before its text changes, so it is always rendered)
const StyledStatus = styled("span", {
	name: "CcDataGrid",
	slot: "settingsStatus",
})(visuallyHidden);

// "Close": MUI shows keyboard focus on a contained button only as a ripple and
// a deeper shadow (unless the theme sets its focusVisible ring), which forced
// colors drop; the ring keeps 2px clear of the filled background, so it stands
// out against the panel
const CloseButton = styled(Button)(({ theme }) => ({
	"&.Mui-focusVisible": focusRing(theme, 2),
}));

// "Show/Hide all", at the start of the row of "Close": its box lines up
// with the column names above it
const SHOW_HIDE_ALL_SX: SxProps<Theme> = {
	display: "flex",
	alignItems: "center",
	pl: 0.5,
};
// the row of "Close", at the panel's end
const CLOSE_ROW_SX: SxProps<Theme> = { justifyContent: "flex-end" };
// the space around "Close"
const CLOSE_BOX_SX: SxProps<Theme> = { m: 2 };

const SettingsDialog = (props: IDataGridSettingsDialogProps) => {
	const { classes } = useDataGridProps();
	const { t } = useCCTranslations();
	const id = useId();
	const visibleHeaderId = `${id}-visible`;
	const pinHeaderId = `${id}-pin`;
	const pinHiddenReasonId = `${id}-pin-hidden`;
	const pinForcedReasonId = `${id}-pin-forced`;

	// in the columns' order, as in MUI X's columns panel: pinning a column
	// leaves it in its place
	const { columns, columnHidden, setColumnsVisible } = props;
	// the column search matches no column
	const noMatch = columns.length === 0;
	// how many of the listed columns are shown
	const shownCount = useMemo(
		() => columns.filter((column) => !columnHidden[column.field]).length,
		[columns, columnHidden],
	);
	const allShown = !noMatch && shownCount === columns.length;
	// "Show/Hide all" acts on the listed columns: those the column search
	// matches, every column without a search
	const toggleAll = useCallback(
		() =>
			setColumnsVisible(
				columns.map((column) => column.field),
				!allShown,
			),
		[columns, allShown, setColumnsVisible],
	);

	return (
		<DataGridContentOverlayPaper
			elevation={0}
			className={classes?.contentOverlayPaper}
		>
			<StyledTable
				stickyHeader
				aria-label={t("standalone.data-grid.header.settings")}
				className={classes?.settingsTable}
			>
				<StyledTableHead className={classes?.settingsTableHead}>
					<StyledTableRow className={classes?.settingsTableRow}>
						<StyledTableCell className={classes?.settingsTableCell}>
							{t("standalone.data-grid.settings.column")}
						</StyledTableCell>
						<StyledTableCell
							id={visibleHeaderId}
							className={classes?.settingsTableCell}
						>
							{t("standalone.data-grid.settings.show")}
						</StyledTableCell>
						<StyledTableCell
							id={pinHeaderId}
							className={classes?.settingsTableCell}
						>
							{t("standalone.data-grid.settings.pin")}
						</StyledTableCell>
					</StyledTableRow>
				</StyledTableHead>
				<StyledTableBody className={classes?.settingsTableBody}>
					{columns.map((column: IDataGridColumnDef, index) => {
						const rowHeaderId = `${id}-row-${index}`;
						const query = props.columnQuery[column.field];
						const queryId = `${id}-query-${index}`;
						const hidden = !!columnHidden[column.field];
						// why the column's pin cannot be changed
						const pinReasonId = column.forcePin
							? pinForcedReasonId
							: hidden
								? pinHiddenReasonId
								: undefined;
						return (
							<StyledTableRow
								key={column.field}
								className={classes?.settingsTableRow}
							>
								<StyledTableCell
									component={"th"}
									scope={"row"}
									className={classes?.settingsTableCell}
								>
									{/* the checkboxes are named by the column's name alone */}
									<span id={rowHeaderId}>{column.headerName}</span>
									{query && (
										<>
											{" "}
											<SettingsColumnQuery
												id={queryId}
												sort={query.sort}
												sortRank={query.sortRank}
												filtered={query.filtered}
											/>
										</>
									)}
								</StyledTableCell>
								<StyledTableCell className={classes?.settingsTableCell}>
									<SettingsCheckbox
										field={column.field}
										checked={!hidden}
										onChange={props.toggleColumnVisibility}
										labelledBy={`${visibleHeaderId} ${rowHeaderId}`}
										// what the column does to the list, which hiding it keeps
										describedBy={query ? queryId : undefined}
									/>
								</StyledTableCell>
								<StyledTableCell className={classes?.settingsTableCell}>
									<SettingsCheckbox
										field={column.field}
										checked={isDataGridColumnPinned(column, props.columnPinned)}
										disabled={!!pinReasonId}
										onChange={props.toggleColumnLock}
										labelledBy={`${pinHeaderId} ${rowHeaderId}`}
										describedBy={pinReasonId}
									/>
								</StyledTableCell>
							</StyledTableRow>
						);
					})}
					{noMatch && (
						<StyledTableRow className={classes?.settingsTableRow}>
							<StyledTableCell
								colSpan={3}
								className={classes?.settingsTableCell}
							>
								{t("standalone.data-grid.settings.no-match")}
							</StyledTableCell>
						</StyledTableRow>
					)}
				</StyledTableBody>
			</StyledTable>
			<StyledStatus role={"status"} className={classes?.settingsStatus}>
				{noMatch && t("standalone.data-grid.settings.no-match")}
			</StyledStatus>
			<span hidden id={pinHiddenReasonId}>
				{t("standalone.data-grid.settings.pin-hidden")}
			</span>
			<span hidden id={pinForcedReasonId}>
				{t("standalone.data-grid.settings.pin-forced")}
			</span>
			<DataGridContentOverlayClosed className={classes?.contentOverlayClosed}>
				<Divider />
				<Grid container sx={CLOSE_ROW_SX}>
					<Grid size={"grow"} sx={SHOW_HIDE_ALL_SX}>
						<SettingsShowHideAll
							checked={allShown}
							indeterminate={shownCount > 0 && !allShown}
							disabled={noMatch}
							onToggle={toggleAll}
						/>
					</Grid>
					<Grid>
						<Box sx={CLOSE_BOX_SX}>
							<CloseButton
								onClick={props.closeGridSettings}
								variant={"contained"}
							>
								{t("standalone.data-grid.settings.close") || ""}
							</CloseButton>
						</Box>
					</Grid>
				</Grid>
			</DataGridContentOverlayClosed>
		</DataGridContentOverlayPaper>
	);
};

export default React.memo(SettingsDialog);
