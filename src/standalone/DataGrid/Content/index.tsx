import React, {
	CSSProperties,
	useCallback,
	useEffect,
	useMemo,
	useState,
} from "react";
import { flushSync } from "react-dom";
import {
	DataGridProps,
	IDataGridColumnDef,
	IDataGridColumnProps,
	useDataGridColumnsWidthState,
	useDataGridProps,
	useDataGridRootRef,
	useDataGridState,
} from "../DataGrid";
import { AutoSizer, Size } from "react-virtualized-auto-sizer";
import Cell, { CellContext, CellContextType } from "./Cell";
import { RowHoverStore } from "./RowHover";
import { applyColumnWidthLimits } from "./ColumnHeader";
import Loader from "../../Loader";
import useCCTranslations from "../../../utils/useCCTranslations";
import CenteredTypography from "../../UIKit/CenteredTypography";
import MultiGrid from "../../Virtualized/MultiGrid";
import { Grid, styled } from "@mui/material";
import {
	useDataGridFiltersActive,
	useDataGridResetFilters,
} from "../DataGridUtils";
import ActionButton from "../../UIKit/ActionButton";
import {
	Clear as ResetFilterIcon,
	Tune as ManageColumnsIcon,
} from "@mui/icons-material";
import useDocumentBody from "../../../utils/useDocumentBody";
import { focusDataGridSearch } from "../Header/SearchView";

export interface IDataGridContentProps
	extends IDataGridColumnProps, Pick<DataGridProps, "globalScrollListener"> {
	rowsPerPage: number;
}

const CenteredStickyTypography = styled(CenteredTypography, {
	name: "CcDataGrid",
	slot: "centeredStickyTypography",
})({
	position: "sticky",
	top: 0,
	left: 0,
	right: 0,
	bottom: 0,
});

const SELECT_ROW_WIDTH = 57;
const DEFAULT_COLUMN_WIDTH = 200;
const STYLE_TOP_LEFT = { overflow: "hidden" };
// the scrolling pane is a tab stop and MultiGrid draws its focus ring; the object
// stays because MultiGrid also spreads it over the no-content placeholder
const STYLE_BOTTOM_RIGHT = {};

const Content = (props: IDataGridContentProps) => {
	const {
		rowsPerPage,
		columns,
		disableSelection,
		headerHeight: headerHeightOverride,
		globalScrollListener,
	} = props;
	const headerHeight = headerHeightOverride ?? 32;
	const { classes, columns: allColumns, hideSettings } = useDataGridProps();
	const { t } = useCCTranslations();
	const [state, setState] = useDataGridState();
	const [columnWidth, setColumnWidth] = useDataGridColumnsWidthState();
	const [width, setWidth] = useState(0);
	// the hovered row is not Content's state: a hover change re-renders only the
	// cells of the rows it changes (see RowHoverStore), not Content
	const [hoverStore] = useState(() => new RowHoverStore());
	const { pages } = state;

	const onSectionRendered = useCallback(
		(visibleCells: {
			columnStartIndex: number;
			columnStopIndex: number;
			rowStartIndex: number;
			rowStopIndex: number;
		}) => {
			// MultiGrid reports grid rows, whose row 0 is the header; the pages
			// hold data rows, and grid row n shows data row n - 1 (see Cell)
			const pageStart = ((visibleCells.rowStartIndex - 1) / rowsPerPage) | 0;
			const pageEnd = ((visibleCells.rowStopIndex - 1) / rowsPerPage) | 0;
			if (pageStart !== pages[0] || pageEnd !== pages[1]) {
				setState((prevState) => ({
					...prevState,
					pages: [pageStart, pageEnd],
				}));
			}
		},
		[rowsPerPage, setState, pages],
	);

	const onResize = useCallback((size: Size) => {
		setWidth(size.width);
	}, []);

	const documentBody = useDocumentBody();
	const scrollbarWidth = useMemo(() => {
		const scrollDiv = document.createElement("div");
		scrollDiv.style.width = "100px";
		scrollDiv.style.height = "100px";
		scrollDiv.style.overflow = "scroll";
		scrollDiv.style.position = "absolute";
		scrollDiv.style.top = "-101px";
		documentBody.appendChild(scrollDiv);
		const scrollbarWidth = scrollDiv.offsetWidth - scrollDiv.clientWidth;
		documentBody.removeChild(scrollDiv);
		return scrollbarWidth;
	}, [documentBody]);

	const remainingWidth = useMemo(() => {
		const shownColumns: IDataGridColumnDef[] = (
			Object.keys(columnWidth)
				.map((field) => columns.find((col) => col.field === field))
				.filter((entry) => entry) as IDataGridColumnDef[]
		).filter((entry) => !state.columnHidden[entry.field]);
		const usedWidth =
			Object.entries(columnWidth)
				.filter(([field]) =>
					shownColumns.find((col: IDataGridColumnDef) => col.field === field),
				)
				.reduce((a, b) => a + b[1], 0) +
			(disableSelection ? 0 : SELECT_ROW_WIDTH);

		return Math.max(width - usedWidth - scrollbarWidth, 0);
	}, [
		columnWidth,
		columns,
		disableSelection,
		state.columnHidden,
		width,
		scrollbarWidth,
	]);

	useEffect(() => {
		if (width <= 0) return;
		if (state.initialResize) return;
		// only run on initial resize
		setColumnWidth((prevState) => {
			// resolve all visible columns which don't have an fixed initial width
			const shownColumns: IDataGridColumnDef[] = (
				Object.keys(prevState)
					.map((field) => columns.find((col) => col.field === field))
					.filter((entry) => entry) as IDataGridColumnDef[]
			).filter((entry) => !state.columnHidden[entry.field]);
			let columnsToResize = shownColumns.filter(
				(entry) => !entry.width || !entry.width[2],
			);
			// determine width used by visible columns
			const usedWidth =
				Object.entries(prevState)
					.filter(([field]) =>
						shownColumns.find((col: IDataGridColumnDef) => col.field === field),
					)
					.reduce((a, b) => a + b[1], 0) +
				(disableSelection ? 0 : SELECT_ROW_WIDTH);
			let remainingWidth = width - usedWidth - scrollbarWidth;
			if (remainingWidth <= 0) return prevState;

			// divide width over the visible columns while honoring limits
			const newState = { ...prevState };
			while (remainingWidth > 0) {
				const resizePerColumn = remainingWidth / columnsToResize.length;
				let newRemainingWidth = 0;
				columnsToResize.forEach((col) => {
					if (!(col.field in newState)) return;
					const newSize = applyColumnWidthLimits(
						col,
						newState[col.field] + resizePerColumn,
					);
					const widthDiff = newState[col.field] + resizePerColumn - newSize;
					if (widthDiff !== 0) {
						// remove the current column from the resizable list if we hit max-width
						columnsToResize = columnsToResize.filter(
							(altcol) => altcol.field !== col.field,
						);
					}
					newRemainingWidth += widthDiff;
					newState[col.field] = newSize;
				});
				remainingWidth = newRemainingWidth;
			}
			return newState;
		});
		setState((prev) => ({ ...prev, initialResize: true }));
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [state.initialResize, width]);

	const filtersActive = useDataGridFiltersActive();
	const resetFilters = useDataGridResetFilters();
	const gridRoot = useDataGridRootRef();
	// "Clear filters" goes with the filters it clears. Focus moves to the (now
	// empty) search field first, which stays while the grid reloads, so it
	// doesn't fall to the page
	const handleResetFilters = useCallback(() => {
		focusDataGridSearch(gridRoot.current);
		resetFilters();
	}, [gridRoot, resetFilters]);
	// no column is visible: in place of the rows, "No columns" and, unless the
	// grid has no column settings, "Manage columns", as in MUI X's data grid
	const noColumns = columns.length === 0;
	const canManageColumns = !hideSettings && allColumns.length > 0;
	// "Manage columns" opens the column settings as "Columns" does, then moves
	// focus to their search, which the settings leave in the header: the
	// button itself ends up under the settings
	const handleManageColumns = useCallback(() => {
		flushSync(() =>
			setState((prevState) => ({
				...prevState,
				showSettings: true,
				settingsSearch: "",
				showFilterDialog: false,
			})),
		);
		focusDataGridSearch(gridRoot.current);
	}, [gridRoot, setState]);

	const noContentRenderer = useCallback(
		() => (
			<>
				{state.refreshData ? (
					<Loader />
				) : state.dataLoadError ? (
					<CenteredStickyTypography
						className={classes?.centeredStickyTypography}
						variant={"h5"}
						component={"div"}
						role={"alert"}
					>
						{state.dataLoadError.message}
					</CenteredStickyTypography>
				) : noColumns ? (
					<CenteredStickyTypography
						className={classes?.centeredStickyTypography}
						variant={"h4"}
						component={"div"}
					>
						<Grid container spacing={2} sx={{ flexDirection: "column" }}>
							{/* the status holds only the text, the button stays outside it */}
							<Grid role={"status"}>
								{t("standalone.data-grid.content.no-columns")}
							</Grid>
							{canManageColumns && (
								<Grid>
									<ActionButton
										onClick={handleManageColumns}
										fullWidth={false}
										icon={<ManageColumnsIcon />}
									>
										{t("standalone.data-grid.content.no-columns-manage")}
									</ActionButton>
								</Grid>
							)}
						</Grid>
					</CenteredStickyTypography>
				) : (
					<CenteredStickyTypography
						className={classes?.centeredStickyTypography}
						variant={"h4"}
						component={"div"}
					>
						<Grid container spacing={2} sx={{ flexDirection: "column" }}>
							{/* the status holds only the text, the button stays outside it */}
							<Grid role={"status"}>
								{filtersActive
									? t("standalone.data-grid.content.no-data-filters")
									: t("standalone.data-grid.content.no-data")}
							</Grid>
							{filtersActive && (
								<Grid>
									<ActionButton
										onClick={handleResetFilters}
										fullWidth={false}
										icon={<ResetFilterIcon />}
									>
										{t("standalone.data-grid.content.no-data-reset-filters")}
									</ActionButton>
								</Grid>
							)}
						</Grid>
					</CenteredStickyTypography>
				)}
			</>
		),
		[
			canManageColumns,
			classes?.centeredStickyTypography,
			filtersActive,
			handleManageColumns,
			handleResetFilters,
			noColumns,
			state.dataLoadError,
			state.refreshData,
			t,
		],
	);

	const styleTopRightGrid = useMemo(
		(): CSSProperties => ({
			overscrollBehavior: "contain",
			display: columns.length === 0 ? "none" : undefined,
		}),
		[columns.length],
	);

	const styleBottomLeftGrid = useMemo(
		(): CSSProperties => ({
			display:
				(state.rowsFiltered ?? state.rowsTotal) === 0 ? "none" : undefined,
		}),
		[state.rowsFiltered, state.rowsTotal],
	);

	const getRowHeight = useCallback(
		(index: number) => (index === 0 ? headerHeight : 57),
		[headerHeight],
	);
	const getColumnWidth = useCallback(
		(index: number) =>
			!disableSelection && index === 0
				? SELECT_ROW_WIDTH
				: index !== columns.length + (disableSelection ? 0 : 1)
					? (columnWidth[columns[index - (disableSelection ? 0 : 1)].field] ??
						DEFAULT_COLUMN_WIDTH)
					: remainingWidth,
		[columnWidth, columns, disableSelection, remainingWidth],
	);

	// only what the cells show: other changes of the grid state re-render no cell
	const cellContextValue = useMemo(
		(): CellContextType => ({
			columns,
			rows: state.rows,
			selectAll: state.selectAll,
			selectedRows: state.selectedRows,
			setState,
			hoverStore,
		}),
		[
			columns,
			state.rows,
			state.selectAll,
			state.selectedRows,
			setState,
			hoverStore,
		],
	);

	return (
		<AutoSizer
			onResize={onResize}
			renderProp={({ width = 0, height = 0 }) => (
				<CellContext.Provider value={cellContextValue}>
					<MultiGrid
						columnCount={
							columns.length +
							(disableSelection ? 0 : 1) +
							(columns.length > 0 ? 1 : 0)
						}
						columnWidth={getColumnWidth}
						// no column: no row either, the placeholder says why
						rowCount={
							noColumns ? 1 : (state.rowsFiltered ?? state.rowsTotal) + 1
						}
						rowHeight={getRowHeight}
						width={width}
						height={height}
						onCellsRendered={onSectionRendered}
						fixedColumnCount={
							columns.filter((col) => col.isLocked).length +
							(disableSelection ? 0 : 1)
						}
						fixedRowCount={1}
						styleTopLeftGrid={STYLE_TOP_LEFT}
						styleTopRightGrid={styleTopRightGrid}
						styleBottomLeftGrid={styleBottomLeftGrid}
						styleBottomRightGrid={STYLE_BOTTOM_RIGHT}
						noContentRenderer={noContentRenderer}
						// the placeholder has its own status (the Loader's, the empty
						// message's, No columns') and alert, and the Clear filters and
						// Manage columns buttons outside them
						disableNoContentStatus
						label={t("standalone.data-grid.content.grid-label")}
						globalScrollListener={globalScrollListener}
					>
						{Cell}
					</MultiGrid>
				</CellContext.Provider>
			)}
		/>
	);
};

export default React.memo(Content);
