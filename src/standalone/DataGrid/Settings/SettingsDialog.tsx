import React, { ChangeEvent, useId, useMemo } from "react";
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

	const columns = useMemo(
		() =>
			[...props.columns].sort((a, b) =>
				a.headerName.localeCompare(b.headerName),
			),
		[props.columns],
	);
	// the column search matches no column
	const noMatch = columns.length === 0;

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
						const hidden = !!props.columnHidden[column.field];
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
