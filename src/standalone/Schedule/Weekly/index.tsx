import React, {
	useCallback,
	useEffect,
	useId,
	useMemo,
	useRef,
	useState,
} from "react";
import WeekViewDay from "./WeekViewDay";
import moment, { Moment } from "moment";
import {
	Box,
	Button,
	buttonBaseClasses,
	CircularProgress,
	Divider,
	Grid,
	IconButton,
	Popover,
	PopoverOrigin,
	PopoverProps,
	styled,
	Typography,
} from "@mui/material";
import useCCThemeProps from "../../../utils/internal/useCCThemeProps";
import {
	IDayData,
	ScheduleAction,
	ScheduleFilterDefinition,
} from "../Common/DayContents";
import {
	ArrowBackIos,
	ArrowForwardIos,
	Settings as SettingsIcon,
} from "@mui/icons-material";
import {
	DatePicker,
	DatePickerSlotProps,
	DatePickerSlots,
	LocalizationProvider,
} from "@mui/x-date-pickers";
import { ToDateLocaleStringOptions } from "../../../constants";
import useCCTranslations from "../../../utils/useCCTranslations";
import useCurrentLocale from "../../../utils/useCurrentLocale";
import { AdapterMoment } from "@mui/x-date-pickers/AdapterMoment";
import ScheduleFilterRenderer from "../Common/ScheduleFilterRenderers";
import focusRing from "../../../utils/internal/focusRing";
import NoPickerField from "./NoPickerField";

export interface WeekViewProps {
	/**
	 * Callback to load data of this week. Called on mount and again when the
	 * week, the filter values, this function or the language of
	 * `ComponentsCareI18n` change, so entries in the app's or the backend's
	 * words follow the language. A spinner replaces the week until the result
	 * or error arrives; only the one of the latest call is shown, one of an
	 * earlier call that arrives later is ignored. The spinner is a progressbar
	 * named "Loading…" in the library's language, and meanwhile the area below
	 * the header, which holds the spinner and then the week or the error, is
	 * `aria-busy`; the header is not.
	 * A rejection shows the error's `message` in place of the week, in an
	 * alert (`role="alert"`) that screen readers announce at once, also while
	 * the focus stays on a header control such as "Next week". Each failed
	 * call shows a new alert, so it is announced again also when its message
	 * is the same as the one before.
	 * @param weekOffset The offset to the current week
	 * @param filter The selected filter(s)
	 * @returns The week's entries, directly or as a promise: 7 arrays indexed
	 * by JS weekday (`Date.getDay()`, moment's `day()`), [0] = Sunday … [6] =
	 * Saturday, whatever the first day of the locale's week is (the order
	 * ScrollableSchedule's `loadWeekCallback` returns); each array holds that
	 * day's entries. The columns show the locale's week, so in a locale whose
	 * week starts on Monday [1] is the first column and [0] the last.
	 */
	loadData: (
		weekOffset: number,
		filter: Record<string, string | boolean>,
	) => IDayData[][] | Promise<IDayData[][]>;

	/**
	 * Optional filters by name. The first renders left of the week navigation,
	 * the second on the right, after the inline action. With more than two
	 * filters or more than one action, all filters but the first are in the
	 * settings popup behind the gear button ("Filter settings"): a dialog that
	 * takes the focus on its first control, keeps Tab and Shift+Tab inside,
	 * and closes on Escape or a click outside, which puts the focus back on
	 * the gear.
	 */
	filters?: Record<string, ScheduleFilterDefinition>;
	/**
	 * Buttons in the header. With at most one action and at most two filters,
	 * the action renders inline on the right; otherwise all actions are listed,
	 * in order, in the settings popup (see `filters`), after the filters it
	 * holds. Default: no actions.
	 */
	actions?: ScheduleAction[];
	/**
	 * Hides the labels of the select filters in the header from sight, for a
	 * compact header: each label takes no room and stays its select's
	 * accessible name, read by screen readers. Use it where the options tell
	 * what a select filters by. Select filters in the settings popup keep
	 * their labels, and checkbox filters keep theirs everywhere. Default:
	 * false (the labels are shown above the selects).
	 */
	hideSelectLabelsInHeader?: boolean;
	/**
	 * CSS class to apply to root
	 */
	className?: string;
	/**
	 * Custom CSS classes
	 */
	classes?: Partial<Record<WeekViewClassKey, string>>;
}

const normalizeMoment = (instance: Moment) =>
	instance.weekday(0).hour(0).minute(0).second(0).millisecond(0);
const nowNormalized = () => normalizeMoment(moment());

const Root = styled(Grid, { name: "CcWeekView", slot: "root" })({});

const TodayBtn = styled(Button, { name: "CcWeekView", slot: "todayBtn" })({
	height: "100%",
});

const FilterWrapper = styled(Box, {
	name: "CcWeekView",
	slot: "filterWrapper",
})({
	top: "50%",
	position: "relative",
	transform: "translateY(-50%)",
});

const LoadWrapper = styled(Grid, { name: "CcWeekView", slot: "loadWrapper" })({
	minHeight: 204,
});

/**
 * The week label between the arrows: a button that opens the week picker. It
 * keeps the font of the header around it (no capitals) and draws a focus ring
 * for the keyboard.
 */
const Week = styled(Button, { name: "CcWeekView", slot: "week" })(
	({ theme }) => ({
		font: "inherit",
		letterSpacing: "inherit",
		textTransform: "none",
		[`&.${buttonBaseClasses.focusVisible}`]: focusRing(theme, 2),
	}),
);

export type WeekViewClassKey =
	"root" | "todayBtn" | "loadWrapper" | "filterWrapper" | "week";

// the week button opens the week picker: the picker has no field of its own
const weekPickerSlots: DatePickerSlots = { field: NoPickerField };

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
const WeekView = (inProps: WeekViewProps) => {
	const props = useCCThemeProps({ props: inProps, name: "CcWeekView" });
	const { loadData, hideSelectLabelsInHeader, className, classes } = props;
	const filters = props.filters ?? EMPTY_FILTERS;
	const actions = props.actions ?? NO_ACTIONS;
	const filterCount = Object.keys(filters).length;
	const { t, i18n } = useCCTranslations();
	const language = i18n.language;
	const locale = useCurrentLocale();
	/**
	 * The offset to the current week
	 * Example: -1 for last week, 0 for this week, 1 for next week
	 */
	const [weekOffset, setWeekOffset] = useState<number>(0);
	/**
	 * The day contents data for this week
	 * Format: IDayData[JS weekday, 0 = Sunday][n], whatever the first day of
	 * the locale's week is
	 */
	const [data, setData] = useState<IDayData[][] | null>(null);
	/**
	 * The data load error that occurred (if any)
	 */
	const [loadError, setLoadError] = useState<Error | null>(null);
	/**
	 * Counts the loads, so each load has a number
	 */
	const loadCount = useRef(0);
	/**
	 * The number of the load that failed with `loadError`. The error's alert
	 * is keyed by it, so each failed load inserts a new alert, which screen
	 * readers announce: React may render the reset of a new load together
	 * with its error when the load rejects at once, and an alert that stays
	 * with the same text is not announced again.
	 */
	const [failedLoad, setFailedLoad] = useState(0);
	/**
	 * The week button while the week picker is open (the anchor of its
	 * popup), else null
	 */
	const [datePickerAnchorEl, setDatePickerAnchorEl] =
		useState<HTMLElement | null>(null);
	/**
	 * The current filter value
	 */
	const [filterValues, setFilterValues] = useState<
		Record<string, string | boolean>
	>(() =>
		Object.fromEntries(
			Object.entries(filters).map(([name, filter]) => [
				name,
				filter.defaultValue,
			]),
		),
	);

	const prevWeek = useCallback(() => {
		setWeekOffset((prev) => prev - 1);
	}, []);

	const nextWeek = useCallback(() => {
		setWeekOffset((prev) => prev + 1);
	}, []);

	const handleFilterChange = useCallback(
		(evt: React.ChangeEvent<HTMLSelectElement | HTMLInputElement>) => {
			const value =
				evt.target.type === "checkbox" ? evt.target.checked : evt.target.value;
			setFilterValues((prev) => ({
				...prev,
				[evt.target.name]: value,
			}));
			if (!props.filters) return;
			const changeHandler = props.filters[evt.target.name].onChange as (
				newFilter: string | boolean,
			) => void;
			if (changeHandler) changeHandler(value);
		},
		[props.filters],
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

	const today = useCallback(() => {
		setWeekOffset(0);
	}, []);

	const setWeek = useCallback((date: Moment | null) => {
		if (!date) return;

		const start = nowNormalized();
		const end = normalizeMoment(date);
		const week = end.diff(start, "week");

		setWeekOffset(week);
		setDatePickerAnchorEl(null);
	}, []);

	const openDatePicker = useCallback((evt: React.MouseEvent<HTMLElement>) => {
		// the picker gives the focus back to the element that had it when it
		// opened, so that is the week button, also in browsers whose click
		// doesn't focus a button (Safari, Firefox on macOS, touch)
		evt.currentTarget.focus();
		setDatePickerAnchorEl(evt.currentTarget);
	}, []);

	const closeDatePicker = useCallback(() => {
		setDatePickerAnchorEl(null);
	}, []);

	const weekBtnId = useId();
	const weekPickerId = useId();
	// the week picker's popup (a popper; on touch devices MUI's modal dialog)
	// is anchored to the week button, named by it, and has the id that the
	// button's aria-controls points to
	const weekPickerSlotProps = useMemo(
		(): DatePickerSlotProps => ({
			popper: {
				id: weekPickerId,
				anchorEl: datePickerAnchorEl,
				"aria-labelledby": weekBtnId,
			},
			mobilePaper: { id: weekPickerId, "aria-labelledby": weekBtnId },
		}),
		[datePickerAnchorEl, weekBtnId, weekPickerId],
	);

	// `language` is not read here: it is listed so that a language change
	// loads the shown week again
	useEffect(() => {
		/**
		 * Set by the cleanup when a newer load starts or the view unmounts, so
		 * a result or error of this load that arrives later is dropped
		 */
		let stale = false;
		const load = ++loadCount.current;
		setData(null);
		setLoadError(null);

		// fetch data
		void (async () => {
			try {
				const data = await loadData(weekOffset, filterValues);
				if (stale) return;
				setData(data);
			} catch (loadError) {
				if (stale) return;
				setLoadError(loadError as Error);
				setFailedLoad(load);
			}
		})();

		return () => {
			stale = true;
		};
	}, [filterValues, language, loadData, weekOffset]);

	const loading = !data && !loadError;
	const datePickerOpen = datePickerAnchorEl != null;
	const shownWeek = nowNormalized().add(weekOffset, "week");
	const weekLabel = `${t("standalone.schedule.week")} ${shownWeek.week()} ${shownWeek.weekYear()}`;

	const now = moment();
	const weekday = now.weekday();
	const weekdays = [0, 1, 2, 3, 4, 5, 6].map((day) => day - weekday);

	let prevDate: Moment | null = null;

	return (
		<Root
			container
			sx={{ alignItems: "stretch", alignContent: "space-between" }}
			className={className}
		>
			<Grid container wrap={"nowrap"} size={12}>
				<Grid size="grow">
					<Grid container>
						<Grid>
							<TodayBtn onClick={today} className={classes?.todayBtn}>
								{t("standalone.schedule.today")} (
								{now
									.toDate()
									.toLocaleDateString(locale, ToDateLocaleStringOptions)}
								)
							</TodayBtn>
						</Grid>
						<Grid>
							{filterCount > 0 && (
								<FilterWrapper
									sx={{ px: 2 }}
									className={classes?.filterWrapper}
								>
									{(() => {
										const [name, filter] = Object.entries(filters)[0];
										return (
											<ScheduleFilterRenderer
												{...filter}
												name={name}
												value={filterValues[name]}
												onChange={handleFilterChange}
												inline={"weekly"}
												hideLabel={hideSelectLabelsInHeader}
											/>
										);
									})()}
								</FilterWrapper>
							)}
						</Grid>
					</Grid>
				</Grid>
				<Grid>
					<Grid container sx={{ justifyContent: "center" }}>
						<Grid>
							<IconButton
								onClick={prevWeek}
								size="large"
								aria-label={t("standalone.schedule.prev-week")}
							>
								<ArrowBackIos />
							</IconButton>
							<Week
								id={weekBtnId}
								color="inherit"
								onClick={openDatePicker}
								className={classes?.week}
								aria-label={t("standalone.schedule.choose-week", {
									WEEK: weekLabel,
								})}
								aria-haspopup="dialog"
								aria-expanded={datePickerOpen}
								aria-controls={datePickerOpen ? weekPickerId : undefined}
							>
								{weekLabel}
							</Week>
							<LocalizationProvider
								dateAdapter={AdapterMoment}
								adapterLocale={locale}
							>
								<DatePicker
									open={datePickerOpen}
									value={shownWeek}
									onChange={setWeek}
									onClose={closeDatePicker}
									slots={weekPickerSlots}
									slotProps={weekPickerSlotProps}
								/>
							</LocalizationProvider>
							<IconButton
								onClick={nextWeek}
								size="large"
								aria-label={t("standalone.schedule.next-week")}
							>
								<ArrowForwardIos />
							</IconButton>
						</Grid>
					</Grid>
				</Grid>
				<Grid container sx={{ justifyContent: "flex-end" }} size="grow">
					{(filterCount > 1 || actions.length > 0) && (
						<Grid>
							<FilterWrapper sx={{ px: 2 }} className={classes?.filterWrapper}>
								{filterCount > 2 || actions.length > 1 ? (
									<>
										<IconButton
											id={filterSettingsBtnId}
											onClick={openFilterSettings}
											aria-label={t("standalone.schedule.filter-settings")}
											aria-haspopup="dialog"
											aria-expanded={filterSettingsOpen}
											aria-controls={
												filterSettingsOpen ? filterSettingsPopupId : undefined
											}
										>
											<SettingsIcon />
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
													{Object.entries(filters).map(
														([name, filter], idx) =>
															idx !== 0 && (
																<Grid key={"filter-" + name} size={12}>
																	<ScheduleFilterRenderer
																		{...filter}
																		name={name}
																		value={
																			filter.type === "select"
																				? (filterValues[name] as string)
																				: (filterValues[name] as boolean)
																		}
																		onChange={handleFilterChange}
																	/>
																</Grid>
															),
													)}
													{filterCount > 1 && actions.length > 0 && (
														<Grid key={"divider"} size={12}>
															<Divider />
														</Grid>
													)}
													{actions.map((action) => (
														<Grid key={"action-" + action.id} size={12}>
															<Button
																onClick={action.onClick}
																disabled={action.disabled}
																fullWidth
															>
																{action.label}
															</Button>
														</Grid>
													))}
												</Grid>
											</Box>
										</Popover>
									</>
								) : (
									<Grid
										container
										spacing={2}
										wrap={"nowrap"}
										sx={{ alignItems: "center" }}
									>
										{(() => {
											const ret: React.ReactNode[] = [];
											if (actions.length > 0) {
												const action = actions[0];
												ret.push(
													<Grid key={"action-" + action.id}>
														<Button
															onClick={action.onClick}
															disabled={action.disabled}
														>
															{action.label}
														</Button>
													</Grid>,
												);
											}
											if (filterCount > 1) {
												const [name, filter] = Object.entries(filters)[1];
												ret.push(
													<Grid key={"filter-" + name}>
														<ScheduleFilterRenderer
															{...filter}
															name={name}
															value={filterValues[name]}
															onChange={handleFilterChange}
															inline={"weekly"}
															hideLabel={hideSelectLabelsInHeader}
														/>
													</Grid>,
												);
											}
											return ret;
										})()}
									</Grid>
								)}
							</FilterWrapper>
						</Grid>
					)}
				</Grid>
			</Grid>
			{/* the week's area, aria-busy while the week loads; the header with
			    its controls, which may have the focus, stays outside of it */}
			<Grid container size={12} aria-busy={loading || undefined}>
				{loadError && (
					<Grid key={failedLoad} size={12}>
						<Typography align={"center"} role={"alert"}>
							{loadError.message}
						</Typography>
					</Grid>
				)}
				{loading && (
					<LoadWrapper size={12}>
						<Grid container sx={{ justifyContent: "space-around" }}>
							<CircularProgress aria-label={t("standalone.loader.label")} />
						</Grid>
					</LoadWrapper>
				)}
				{data && (
					<Grid
						container
						sx={{ alignItems: "stretch", alignContent: "space-between" }}
						wrap={"nowrap"}
						size={12}
					>
						{weekdays.map((day, dayIdx) => {
							const date = now
								.clone()
								.add(weekOffset, "weeks")
								.add(day, "days");
							const diffDay = !prevDate || prevDate.day() !== date.day();
							const diffMonth = !prevDate || prevDate.month() !== date.month();
							const diffYear = prevDate && prevDate.year() !== date.year();
							prevDate = date;

							let formattedDate = "";
							if (diffYear) formattedDate += `${date.year()} `;
							if (diffMonth) formattedDate += `${date.format("MMMM")} `;
							if (diffDay) formattedDate += date.format("DD");

							const dayData =
								data[(date.weekday() + date.localeData().firstDayOfWeek()) % 7];

							return (
								<WeekViewDay
									key={day}
									dayIdx={dayIdx}
									day={date}
									date={formattedDate}
									data={dayData}
								/>
							);
						})}
					</Grid>
				)}
			</Grid>
		</Root>
	);
};

export default React.memo(WeekView);
