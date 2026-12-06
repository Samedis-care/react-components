import React, {
	useCallback,
	useEffect,
	useId,
	useMemo,
	useRef,
	useState,
} from "react";
import {
	Box,
	Button,
	buttonBaseClasses,
	Divider,
	Grid,
	IconButton,
	Popover,
	PopoverOrigin,
	PopoverProps,
	styled,
} from "@mui/material";
import useCCThemeProps from "../../../utils/internal/useCCThemeProps";
import { Settings as SettingsIcon } from "@mui/icons-material";
import moment, { Moment } from "moment";
import ScrollableScheduleWeek from "./ScrollableScheduleWeek";
import InfiniteScroll from "../../InfiniteScroll";
import {
	IDayData,
	ScheduleAction,
	ScheduleFilterDefinition,
} from "../Common/DayContents";
import combineClassNames from "../../../utils/combineClassNames";
import useCCTranslations from "../../../utils/useCCTranslations";
import ScrollableFilterRenderer from "../Common/ScheduleFilterRenderers";
import throwError from "../../../utils/throwError";
import FocusRingButton from "../../../utils/internal/FocusRingButton";
import getCurrentLocale from "../../../utils/getCurrentLocale";
import {
	getScrollableScheduleDateFormats,
	ScrollableScheduleDateFormatsContext,
} from "./ScrollableScheduleDateFormats";

/**
 * Callback to load week data from a data source
 *
 * ScrollableSchedule calls it for each week it adds to the list. A filter
 * change and a components-care language change start the list over as on
 * mount: it is emptied and filled again from the current week (offset 0) on.
 * When it is passed a new function, it calls the new one for every week in
 * the list; each week keeps its rows until the new result arrives, and a
 * result or error of an earlier call that arrives later is ignored. Pass a
 * function that changes only when the data source does (`useCallback`): a new
 * function on every render reloads the list on every render.
 * @param weekOffset The week relative to the current week of year
 * 					 Example: -1 for last week, 0 for this week, 1 for next week
 * @param filter The filter selected by the user
 * @returns A promise containing the data for the days of the week, may reject
 * 			or throw. Format: IDayData[JS weekday][n]: an array of exactly 7
 * 			days indexed by JS weekday (`Date.getDay()`, moment's `day()`),
 * 			[0] = Sunday … [6] = Saturday, whatever the first day of the
 * 			locale's week is (the order WeeklySchedule's `loadData` returns);
 * 			each day an array of entries (empty for a day without entries).
 * 			The rows show the locale's week, so in a locale whose week starts
 * 			on Monday [1] is the first row and [0] the last. A failed week
 * 			shows an alert "Week N could not be loaded" with a Retry button,
 * 			and below its title the `message` of the Error
 * 			(or of any other object with a string `message`) or the string it
 * 			rejected with; any other value (`undefined`, a fetch Response, …)
 * 			shows the title only. A result in any other format (fewer or more
 * 			than 7 days, `null`, `undefined`, an object keyed by day, a day that
 * 			is not an array) fails the week the same way, with the Error
 * 			"ScrollableSchedule: loadWeekCallback must return 7 days, got …",
 * 			which says what the result was instead.
 */
export type LoadWeekCallback = (
	weekOffset: number,
	filters: Record<string, string | boolean>,
) => IDayData[][] | Promise<IDayData[][]>;

export interface ScrollableScheduleProps {
	/**
	 * CSS class of the scroll container, the list below the header bar; the
	 * same element as `classes.scroller`, both are applied. Optional: by
	 * default the list takes the height the view has left below the header
	 * bar (see `className`). Give the list a height here (e.g. `height: 50vh`)
	 * where the view's parent has none: without a height from either, the
	 * list grows with its weeks instead of scrolling, and `loadWeekCallback` is
	 * called again and again. In a parent with a height, the list grows or
	 * shrinks to end at the parent's bottom edge; add `flex: none` to keep the
	 * list at its own height there. Default: no class.
	 */
	wrapperClass?: string;
	/**
	 * The callback to load data for a week. A new function reloads the weeks in
	 * the list (see LoadWeekCallback).
	 */
	loadWeekCallback: LoadWeekCallback;

	/**
	 * Optional filter. A change calls the filter's `onChange` and starts the
	 * list over at the current week, as on mount (see LoadWeekCallback).
	 * A single filter (and no action) renders in the header bar. With two or
	 * more filters and actions in total, all of them are in the settings popup
	 * behind the gear button ("Filter settings"): a dialog that takes the focus
	 * on its first control, keeps Tab and Shift+Tab inside, and closes on
	 * Escape or a click outside, which puts the focus back on the gear.
	 */
	filters?: Record<string, ScheduleFilterDefinition>;
	/**
	 * Optional actions: header buttons. A single action (and no filter)
	 * renders in the header bar, otherwise all of them are in the settings
	 * popup, after the filters (see `filters`).
	 */
	actions?: ScheduleAction[];

	/**
	 * CSS class of the root, which holds the header bar and the list below
	 * it. The root takes its parent's height (`height: 100%`), and the list
	 * the height left below the header bar, so a parent with a height (px,
	 * vh, or a percentage of a parent with a height) bounds the view, and the
	 * list scrolls. In a flex column (e.g. a card below its title) the root
	 * shrinks to the space left (`min-height: 0`). A parent without a height
	 * of its own gives the root none either: then the list needs a height of
	 * its own (see `wrapperClass`).
	 */
	className?: string;
	/**
	 * Classes for the slots, by the names of `CcScrollableSchedule`'s
	 * `styleOverrides`: `root` (also `className`), `today` (the header bar),
	 * `todayBtn` (the date button), `scroller` (the list, also
	 * `wrapperClass`), `filterWrapper` (the box around the header's filter,
	 * action or gear button) and `filterSettingsBtn` (the gear icon).
	 */
	classes?: Partial<Record<ScrollableScheduleClassKey, string>>;
}

/**
 * Outdated alias
 * @deprecated use ScrollableScheduleProps
 */
export type IProps = ScrollableScheduleProps;

interface ScrollableScheduleState<
	Filters extends Record<string, ScheduleFilterDefinition>,
> {
	/**
	 * Week offset of the next week to add at the top. The list shows the weeks
	 * between dataOffsetTop and dataOffsetBottom, both exclusive.
	 */
	dataOffsetTop: number;
	/**
	 * Week offset of the next week to add at the bottom
	 */
	dataOffsetBottom: number;
	/**
	 * Today as moment.js object
	 */
	today: Moment;
	/**
	 * The selected filter value
	 */
	filterValues: {
		[FilterName in keyof Filters]: Filters[FilterName]["defaultValue"];
	};
	/**
	 * Key of the scroll container. Starting the list over gives it a new key,
	 * so the new container is filled as on mount, at its top. Emptying the old
	 * one instead would make the browser clamp its scroll position to 0 and
	 * fire a scroll event, which counts as reaching the top and loads last week
	 * first.
	 */
	listKey: number;
}

/**
 * The header bar. Its buttons (the date, the gear, a single inline action)
 * take its text color. While one has keyboard focus, it draws a 2px ring in
 * that color, where MUI shows only its focus ripple, faint on the bar and not
 * drawn in forced colors. The text color contrasts with the bar also when a
 * theme restyles it, while the primary color of CC's other rings and of the
 * ring of MUI's `focusVisible` theme option is the default bar's own color:
 * the bar draws this ring also when the theme sets `focusVisible`. The ring
 * is inside the button, as the date button is flush with the bar's edges: a
 * ring outside it would be drawn on the page and covered by the list below.
 */
const TodayButtonWrapper = styled(Grid, {
	name: "CcScrollableSchedule",
	slot: "today",
})(({ theme }) => ({
	backgroundColor: theme.palette.primary.main,
	color: theme.palette.primary.contrastText,
	borderRadius: `${theme.shape.borderRadius}px ${theme.shape.borderRadius}px 0 0`,
	[`& .${buttonBaseClasses.focusVisible}`]: {
		outline: "2px solid currentColor",
		outlineOffset: -2,
	},
}));

const TodayButton = styled(Button, {
	name: "CcScrollableSchedule",
	slot: "todayBtn",
})({
	textTransform: "none",
	textAlign: "left",
	display: "block",
});

/**
 * The list: it takes the height the root has left below the header bar, and
 * can shrink below its content (and below a height from `wrapperClass`) to
 * fit there, so it scrolls
 */
const StyledInfiniteScroll = styled(InfiniteScroll, {
	name: "CcScrollableSchedule",
	slot: "scroller",
})(({ theme }) => ({
	flex: "1 1 auto",
	minHeight: 0,
	overflow: "auto",
	borderRadius: `0 0 ${theme.shape.borderRadius}px ${theme.shape.borderRadius}px`,
	position: "relative",
}));

const FilterSettingsIcon = styled(SettingsIcon, {
	name: "CcScrollableSchedule",
	slot: "filterSettingsBtn",
})(({ theme }) => ({
	color: theme.palette.primary.contrastText,
}));

const FilterWrapper = styled(Box, {
	name: "CcScrollableSchedule",
	slot: "filterWrapper",
})({
	top: "50%",
	position: "relative",
	transform: "translateY(-50%)",
});

/**
 * The root: a column of the header bar and the list. It is a Grid container,
 * so that the header bar (a Grid item) spans its width; Grid's `direction`
 * offers no column, so the styles set it. It takes its parent's height and
 * can shrink below it in a flex column.
 */
const ScrollableScheduleRoot = styled(Grid, {
	name: "CcScrollableSchedule",
	slot: "root",
})({
	flexDirection: "column",
	flexWrap: "nowrap",
	height: "100%",
	minHeight: 0,
});

export type ScrollableScheduleClassKey =
	| "root"
	| "today"
	| "todayBtn"
	| "scroller"
	| "filterSettingsBtn"
	| "filterWrapper";

const preventAction = (evt: React.MouseEvent) => {
	evt.stopPropagation();
};

// the settings popup opens below the gear, where MUI's Menu opened it
const settingsAnchorOrigin: PopoverOrigin = {
	vertical: "bottom",
	horizontal: "left",
};
const settingsTransformOrigin: PopoverOrigin = {
	vertical: "top",
	horizontal: "left",
};

/**
 * Moves the focus to the first control of the settings popup as it opens:
 * MUI's focus trap would focus the popup itself, which shows no focus.
 * @param popup The popup's paper
 */
const focusFirstSettingsControl = (popup: HTMLElement) => {
	popup
		.querySelector<HTMLElement>(
			"select:not(:disabled), input:not(:disabled), button:not(:disabled)",
		)
		?.focus();
};

const EMPTY_FILTERS: Record<string, ScheduleFilterDefinition> = {};
const NO_ACTIONS: ScheduleAction[] = [];
const ScrollableSchedule = (inProps: ScrollableScheduleProps) => {
	const props = useCCThemeProps({
		props: inProps,
		name: "CcScrollableSchedule",
	});
	const { loadWeekCallback, wrapperClass, className, classes } = props;
	const filters = props.filters ?? EMPTY_FILTERS;
	const actions = props.actions ?? NO_ACTIONS;
	const { t, i18n } = useCCTranslations();
	// the dates are written in components-care's locale (see
	// getScrollableScheduleDateFormats), the header's here, the weeks' and day
	// rows' through the context
	const locale = getCurrentLocale(i18n);
	const dateFormats = useMemo(
		() => getScrollableScheduleDateFormats(locale),
		[locale],
	);
	const todayElem = useRef<HTMLElement | null>(null);
	/**
	 * A jump to today that waits for today's row while its week loads:
	 * `focused` is the element that had the focus when it was asked for (the
	 * date button, or the page after a click on the header bar). null while
	 * no jump waits.
	 */
	const pendingJump = useRef<{ focused: Element | null } | null>(null);
	const scrollElem = useRef<HTMLDivElement | null>(null);
	/**
	 * Set when the list is started over while focus is inside it, so that the
	 * new scroll container takes the focus instead of the page
	 */
	const refocusList = useRef(false);

	const getDefaultState = useCallback(
		(): ScrollableScheduleState<typeof filters> => ({
			dataOffsetTop: -1,
			dataOffsetBottom: 0,
			today: moment(),
			filterValues: filters
				? Object.fromEntries(
						Object.entries(filters).map(([key, filter]) => [
							key,
							filter.defaultValue,
						]),
					)
				: {},
			listKey: 0,
		}),
		[filters],
	);

	const [state, setState] =
		useState<ScrollableScheduleState<typeof filters>>(getDefaultState);

	/**
	 * Starts the list over as on mount: from the current week, in a new scroll
	 * container (see `listKey`)
	 * @param changedFilters The filter values to change; the others are kept
	 */
	const startOver = useCallback(
		(changedFilters?: Record<string, string | boolean>) => {
			const list = scrollElem.current;
			refocusList.current =
				!!list && list.contains(list.ownerDocument.activeElement);
			setState((prev) => ({
				...getDefaultState(),
				filterValues: { ...prev.filterValues, ...changedFilters },
				listKey: prev.listKey + 1,
			}));
		},
		[getDefaultState],
	);

	useEffect(() => {
		if (!refocusList.current) return;
		refocusList.current = false;
		scrollElem.current?.focus();
	}, [state.listKey]);

	useEffect(() => {
		// not startOver itself: i18next passes the language, not filter values
		const onLanguageChanged = () => {
			startOver();
		};
		i18n.on("languageChanged", onLanguageChanged);
		return () => {
			i18n.off("languageChanged", onLanguageChanged);
		};
	}, [startOver, i18n]);

	/**
	 * Loads more data in the infinite scroll
	 * @param top load more data on top? (if false loads more data at bottom)
	 */
	const loadMore = useCallback((top: boolean) => {
		if (top) {
			setState((prevState) => ({
				...prevState,
				dataOffsetTop: prevState.dataOffsetTop - 1,
			}));
		} else {
			setState((prevState) => ({
				...prevState,
				dataOffsetBottom: prevState.dataOffsetBottom + 1,
			}));
		}
	}, []);

	/**
	 * Loads more data on top of the scroller
	 */
	const loadMoreTop = useCallback(() => loadMore(true), [loadMore]);
	/**
	 * Loads more data at the bottom of the scroller
	 */
	const loadMoreBottom = useCallback(() => loadMore(false), [loadMore]);

	/**
	 * Scrolls today's row to the top of the list (as far as the weeks below it
	 * allow) and moves the focus to it, so the next Tab goes on to today's
	 * entries instead of the first entry of the week at the top of the list.
	 * Focusing it does not scroll the list again, so a row taller than the
	 * list stays at its top.
	 * @param row Today's row
	 */
	const showToday = useCallback((row: HTMLElement) => {
		if (scrollElem.current) scrollElem.current.scrollTop = row.offsetTop;
		row.focus({ preventScroll: true });
	}, []);

	const setTodayElement = useCallback(
		(elem: HTMLElement | null) => {
			todayElem.current = elem;
			const jump = pendingJump.current;
			if (!elem || !jump) return;
			pendingJump.current = null;
			// the user has moved on meanwhile
			if (elem.ownerDocument.activeElement !== jump.focused) return;
			showToday(elem);
		},
		[showToday],
	);

	/**
	 * The date button and the header bar show today's row (see showToday).
	 * While today's week loads, the jump waits for the row and is made when it
	 * appears, unless the focus has moved meanwhile.
	 */
	const jumpToToday = useCallback(
		(evt: React.MouseEvent<HTMLElement>) => {
			const row = todayElem.current;
			if (row) {
				pendingJump.current = null;
				showToday(row);
			} else {
				pendingJump.current = {
					focused: evt.currentTarget.ownerDocument.activeElement,
				};
			}
		},
		[showToday],
	);

	const handleFilterChange = useCallback(
		(evt: React.ChangeEvent<HTMLSelectElement | HTMLInputElement>) => {
			const value =
				evt.target.type === "checkbox" ? evt.target.checked : evt.target.value;
			startOver({ [evt.target.name]: value });
			if (!props.filters) return;
			const changeHandler = props.filters[evt.target.name].onChange as (
				newFilter: string | boolean,
			) => void;
			if (changeHandler) changeHandler(value);
		},
		[startOver, props.filters],
	);

	const [filterSettingsAnchorEl, setFilterSettingsAnchorEl] =
		useState<HTMLElement | null>(null);
	const openFilterSettings = useCallback(
		(evt: React.MouseEvent<HTMLElement>) => {
			setFilterSettingsAnchorEl(evt.currentTarget);
		},
		[],
	);
	const closeFiltersMenu = useCallback(() => {
		setFilterSettingsAnchorEl(null);
	}, []);
	const filterSettingsOpen = filterSettingsAnchorEl != null;
	const filterSettingsBtnId = useId();
	const filterSettingsPopupId = useId();
	// the settings popup is a modal dialog (focus trap, the page behind is
	// hidden from assistive technology) named by the gear that opens it, and
	// not a menu: it holds form controls and buttons, no menu items
	const filterSettingsSlotProps = useMemo(
		(): PopoverProps["slotProps"] => ({
			paper: {
				id: filterSettingsPopupId,
				role: "dialog",
				"aria-modal": true,
				"aria-labelledby": filterSettingsBtnId,
			},
			transition: { onEntering: focusFirstSettingsControl },
		}),
		[filterSettingsBtnId, filterSettingsPopupId],
	);

	const filterCount = filters ? Object.keys(filters).length : 0;

	// the weeks are rendered from their offsets, so they always get the current
	// loadWeekCallback and reload when it changes
	const weeks: React.ReactElement[] = [];
	for (
		let page = state.dataOffsetTop + 1;
		page < state.dataOffsetBottom;
		++page
	) {
		weeks.push(
			<ScrollableScheduleWeek
				key={page}
				weekOffset={page}
				today={state.today}
				loadWeekCallback={loadWeekCallback}
				filterValues={state.filterValues}
				setTodayElement={setTodayElement}
			/>,
		);
	}

	return (
		<ScrollableScheduleRoot
			container
			className={combineClassNames([className, classes?.root])}
		>
			<TodayButtonWrapper
				size={12}
				className={classes?.today}
				onClick={jumpToToday}
			>
				<Grid container sx={{ justifyContent: "space-between" }}>
					<Grid>
						<TodayButton
							className={classes?.todayBtn}
							onClick={jumpToToday}
							// the header bar's text color, as MUI's buttons on an AppBar
							// take it, with MUI's hover tint for such a button (a primary
							// tint would not show on the bar)
							color="inherit"
							fullWidth
						>
							<Box sx={{ m: 2 }}>{dateFormats.today(state.today)}</Box>
						</TodayButton>
					</Grid>
					<Grid>
						{filterCount + actions.length > 0 && (
							<FilterWrapper
								sx={{ px: 2 }}
								className={classes?.filterWrapper}
								onClick={preventAction}
							>
								{filterCount + actions.length > 1 ? (
									<>
										<IconButton
											id={filterSettingsBtnId}
											// the header bar's text color, for the focus ring and the
											// ripple; the icon has its own (filterSettingsBtn slot)
											color="inherit"
											onClick={openFilterSettings}
											aria-label={t("standalone.schedule.filter-settings")}
											aria-haspopup="dialog"
											aria-expanded={filterSettingsOpen}
											aria-controls={
												filterSettingsOpen ? filterSettingsPopupId : undefined
											}
										>
											<FilterSettingsIcon
												className={classes?.filterSettingsBtn}
											/>
										</IconButton>
										<Popover
											open={filterSettingsOpen}
											anchorEl={filterSettingsAnchorEl}
											onClose={closeFiltersMenu}
											anchorOrigin={settingsAnchorOrigin}
											transformOrigin={settingsTransformOrigin}
											slotProps={filterSettingsSlotProps}
										>
											{/* the padding of MUI's Menu list and of the box in it */}
											<Box sx={{ px: 1, py: 2 }}>
												<Grid container spacing={1}>
													{Object.entries(filters).map(([name, filter]) => (
														<Grid key={"filter-" + name} size={12}>
															<ScrollableFilterRenderer
																{...filter}
																name={name}
																value={
																	filter.type === "select"
																		? (state.filterValues[name] as string)
																		: (state.filterValues[name] as boolean)
																}
																onChange={handleFilterChange}
															/>
														</Grid>
													))}
													{filterCount > 0 && (
														<Grid key={"divider"} size={12}>
															<Divider />
														</Grid>
													)}
													{actions.map((action) => (
														<Grid key={"action-" + action.id} size={12}>
															<FocusRingButton
																onClick={action.onClick}
																disabled={action.disabled}
																fullWidth
															>
																{action.label}
															</FocusRingButton>
														</Grid>
													))}
												</Grid>
											</Box>
										</Popover>
									</>
								) : filterCount > 0 ? (
									(() => {
										const [name, filter] = Object.entries(filters)[0];
										return (
											<ScrollableFilterRenderer
												key={"filter-" + name}
												{...filter}
												name={name}
												value={state.filterValues[name]}
												onChange={handleFilterChange}
												inline={"scrollable"}
											/>
										);
									})()
								) : actions.length > 0 ? (
									(() => {
										const action = actions[0];
										// the header bar's text color, as the date has it and as
										// MUI's buttons on an AppBar take it: in primary, the
										// button's text would be the bar's own background color
										return (
											<Button
												key={"action-" + action.id}
												onClick={action.onClick}
												disabled={action.disabled}
												color="inherit"
											>
												{action.label}
											</Button>
										);
									})()
								) : (
									throwError("code should be unreachable")
								)}
							</FilterWrapper>
						)}
					</Grid>
				</Grid>
			</TodayButtonWrapper>
			<ScrollableScheduleDateFormatsContext.Provider value={dateFormats}>
				<StyledInfiniteScroll
					key={state.listKey}
					className={combineClassNames([wrapperClass, classes?.scroller])}
					loadMoreTop={loadMoreTop}
					loadMoreBottom={loadMoreBottom}
					ref={scrollElem}
				>
					<Box sx={{ m: 2 }}>
						<Grid container spacing={2}>
							{weeks}
						</Grid>
					</Box>
				</StyledInfiniteScroll>
			</ScrollableScheduleDateFormatsContext.Provider>
		</ScrollableScheduleRoot>
	);
};

export default React.memo(ScrollableSchedule);
