import React, {
	Dispatch,
	SetStateAction,
	useCallback,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import { Grid } from "@mui/material";
import {
	DataGridCustomDataType,
	DataGridFilterBarBox,
	DataGridFilterBarGrid,
	useDataGridProps,
	useDataGridState,
} from "../DataGrid";
import CustomFiltersButton from "./CustomFiltersButton";
import combineClassNames from "../../../utils/combineClassNames";
import useKeepFocusInside from "../../../utils/internal/useKeepFocusInside";

export interface IDataGridFilterBarProps {
	/**
	 * The user-defined custom data. Restored from storage, it holds JSON
	 * values only: see DataGridCustomDataType
	 */
	customData: DataGridCustomDataType;
	/**
	 * A setState like interface for setting customData. The grid persists it
	 * as JSON, so set JSON values only: see DataGridCustomDataType
	 */
	setCustomData: Dispatch<SetStateAction<DataGridCustomDataType>>;
	/**
	 * Is rendered in Dialog?
	 */
	inDialog: boolean;
}

/**
 * The default of DataGridProps.enableFilterDialogWidth (in px), used while the
 * grid has a filterBar and sets no enableFilterDialogWidth. The helpers
 * (GridSingleSelectFilter and the like) take a third of the bar each by
 * default, so each of them is about 190px wide at this width.
 */
const DEFAULT_FILTER_DIALOG_WIDTH = 600;

/**
 * Has the bar's container no layout box, because it or an ancestor is
 * `display: none` (the header while the column settings or the filter panel
 * are open, a grid in an inactive tab that stays mounted)? It measures 0px
 * then, which says nothing about the room the header has for the bar. A
 * container that has a box but is 0px wide, because the header leaves the
 * bar no room, is measured as usual.
 */
const hasNoLayoutBox = (container: HTMLElement): boolean =>
	container.clientWidth === 0 && container.getClientRects().length === 0;

/**
 * The elements Tab stops at: focusable ones, except the disabled ones, an
 * `input` of type `hidden` and those with a negative `tabindex`
 */
const TAB_STOPS = [
	"a[href]",
	"button:not([disabled])",
	"input:not([disabled]):not([type='hidden'])",
	"select:not([disabled])",
	"textarea:not([disabled])",
	"[tabindex]",
]
	.map((selector) => `${selector}:not([tabindex^='-'])`)
	.join(", ");

/**
 * The first tab stop in the bar's container: the "Filter" button in dialog
 * mode, else the bar's first filter
 * @param container The bar's container
 * @returns The element, or null if there is none
 */
const firstTabStop = (container: HTMLElement): HTMLElement | null =>
	container.querySelector<HTMLElement>(TAB_STOPS);

/**
 * The middle of the grid header: the app's filter bar (DataGridProps.filterBar)
 * with inDialog false or, while the bar's container is narrower than
 * enableFilterDialogWidth, the "Filter" button that toggles the filter panel
 * (CustomFilterDialog). The width is measured before the browser paints, so
 * the header shows one of the two from its first paint on, and it mounts the
 * bar only to show it. Without filterBar it renders an empty container and
 * measures nothing.
 * @internal
 */
const FilterBar = () => {
	const props = useDataGridProps();
	const { filterBar } = props;
	const enableFilterDialogWidth = filterBar
		? (props.enableFilterDialogWidth ?? DEFAULT_FILTER_DIALOG_WIDTH)
		: undefined;
	const { classes } = props;
	const [state, setState] = useDataGridState();
	const filterBarContainer = useRef<HTMLDivElement>(null);
	// The bar and the "Filter" button replace each other when the width
	// crosses enableFilterDialogWidth (a zoom, a smaller window): focus on the
	// one that is removed moves to the one that comes, instead of falling to
	// the page. So does focus on a control the app's bar removes itself.
	useKeepFocusInside(filterBarContainer, firstTabStop);
	// The mode the bar's container was measured in: true while it is narrower
	// than enableFilterDialogWidth (the "Filter" button), false for the bar,
	// null until it is measured (the header shows neither before)
	const [enableDialogWidth, setEnableDialogWidth] = useState<boolean | null>(
		() => (enableFilterDialogWidth ? null : false),
	);
	const enableDialogWidthRef = useRef(enableDialogWidth);
	// a layout effect: the mode is known before the browser paints, so a narrow
	// grid never mounts the bar's filters, which would start loading options
	useLayoutEffect(() => {
		if (!enableFilterDialogWidth) return;
		const resizeHandler = () => {
			const container = filterBarContainer.current;
			if (!container) return;
			// a hidden bar keeps its mode: switching would remount the app's
			// filters, and it measures again once it is shown. One hidden from
			// the start (a grid in a hidden tab) shows the bar until then.
			const showDialog = hasNoLayoutBox(container)
				? (enableDialogWidthRef.current ?? false)
				: container.clientWidth < enableFilterDialogWidth;
			if (showDialog !== enableDialogWidthRef.current) {
				enableDialogWidthRef.current = showDialog;
				setEnableDialogWidth(showDialog);
			}
		};
		const resizeWatcher = new ResizeObserver(resizeHandler);
		if (filterBarContainer.current)
			resizeWatcher.observe(filterBarContainer.current);
		resizeHandler();
		return () => {
			resizeWatcher.disconnect();
		};
	}, [enableFilterDialogWidth]);

	const enableDialog =
		enableFilterDialogWidth != null && enableDialogWidth === true;

	const setCustomData = useCallback(
		(
			newState:
				| DataGridCustomDataType
				| ((prevState: DataGridCustomDataType) => DataGridCustomDataType),
		) => {
			if (typeof newState === "function") {
				setState((prevState) => ({
					...prevState,
					customData: newState(prevState.customData),
				}));
			} else {
				setState((prevState) => ({
					...prevState,
					customData: newState,
				}));
			}
		},
		[setState],
	);

	const openDialog = useCallback(() => {
		setState((prevState) => ({
			...prevState,
			showFilterDialog: !prevState.showFilterDialog,
			showSettings: prevState.showFilterDialog ? prevState.showSettings : false,
		}));
	}, [setState]);

	// close the panel when the bar replaces the "Filter" button; a closed
	// panel leaves the grid state as it is, so the grid does not render again
	useEffect(() => {
		if (enableDialog) return;
		setState((prevState) =>
			prevState.showFilterDialog
				? { ...prevState, showFilterDialog: false }
				: prevState,
		);
	}, [enableDialog, setState]);

	const FilterBarView = filterBar;

	return (
		<DataGridFilterBarBox
			sx={{ ml: 4 }}
			className={classes?.filterBarBox}
			ref={filterBarContainer}
		>
			<DataGridFilterBarGrid
				container
				sx={{ alignItems: "center", justifyContent: "flex-end" }}
				spacing={2}
				className={combineClassNames([
					classes?.filterBarGrid,
					"components-care-data-grid-filter-bar",
				])}
			>
				{FilterBarView &&
					enableDialogWidth !== null &&
					(enableDialog ? (
						<Grid>
							<CustomFiltersButton onClick={openDialog} />
						</Grid>
					) : (
						<FilterBarView
							customData={state.customData}
							setCustomData={setCustomData}
							inDialog={false}
						/>
					))}
			</DataGridFilterBarGrid>
		</DataGridFilterBarBox>
	);
};

export default React.memo(FilterBar);
