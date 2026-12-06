import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import SignalPortletItem, { SignalPortletItemProps } from "./SignalPortletItem";
import {
	buttonBaseClasses,
	CircularProgress,
	Divider,
	Grid,
	IconButton,
	List,
	Paper,
	styled,
	svgIconClasses,
	Tooltip,
	Typography,
} from "@mui/material";
import useCCThemeProps from "../../utils/internal/useCCThemeProps";
import { Sync as RefreshIcon } from "@mui/icons-material";
import timestampToAge from "../../utils/timestampToAge";
import useCCTranslations from "../../utils/useCCTranslations";
import useCurrentLocale from "../../utils/useCurrentLocale";
import useAgeTick from "../../utils/useAgeTick";
import combineClassNames from "../../utils/combineClassNames";
import focusRing from "../../utils/internal/focusRing";
import visuallyHidden from "../../utils/internal/visuallyHidden";
import { captureError } from "../../framework/ErrorReporting";

/**
 * Props of {@link SignalPortlet}. Theme defaults go in
 * `theme.components.CcSignalPortlet.defaultProps`.
 */
export interface SignalPortletProps {
	/**
	 * The title of the portlet. Its text also names the Refresh button (see
	 * `onRefresh`), so that the cards' buttons can be told apart.
	 */
	title: React.ReactNode;
	/**
	 * The portlet items, one row each, in order. An item's `className` is
	 * added to `classes.item`, which every row gets.
	 */
	items: SignalPortletItemProps[];
	/**
	 * When the shown data was produced, as a Date or in milliseconds since the
	 * epoch (e.g. `Date.now()`). Shows "Last refresh: <age>" in the footer, with
	 * the date and time in a tooltip. The age advances while the card stays
	 * mounted.
	 *
	 * `null`, `undefined`, an invalid time (`NaN`, `new Date("garbage")`) and 0
	 * (the epoch, also as `new Date(0)`, which is what `new Date(null)` gives)
	 * hide the label. So react-query's `dataUpdatedAt`, 0 until the first
	 * successful fetch, can be passed as it is.
	 */
	updatedAt?: number | Date | null | undefined;
	/**
	 * Shows a refresh icon button at the end of the footer, and is called
	 * without arguments on every click or keyboard activation of it. So a
	 * function whose parameters are optional, such as react-query's `refetch`,
	 * can be passed as it is. Omit it to hide the button. The button is named
	 * "Refresh" followed by the text of `title` ("Refresh Incidents"), or
	 * "Refresh" alone when the title is empty.
	 *
	 * Return the promise of the refresh to show its progress. Until that
	 * promise settles, the button shows a progress circle in place of its
	 * icon, is `aria-busy` and `aria-disabled`, keeps keyboard focus and
	 * ignores clicks, so `onRefresh` is not called again meanwhile. Once it
	 * settles, a polite status region next to the button tells screen readers
	 * "Refreshed", or "Could not refresh" when the promise rejected or resolved
	 * with an object whose `isError` is true (react-query's `refetch` resolves
	 * with such a result when the fetch failed). A rejection is reported
	 * (captureError, source `"SignalPortlet.onRefresh"`). A handler that
	 * returns no promise gets neither the progress nor the message.
	 */
	onRefresh?: () => void | Promise<unknown>;
	/**
	 * Class names per slot, see {@link SignalPortletClassKey}. Each one is
	 * added to its slot's element, next to the slot's theme `styleOverrides`.
	 */
	classes?: Partial<Record<SignalPortletClassKey, string>>;
	/**
	 * Class name to apply to root
	 */
	className?: string;
}

const SignalPortletRoot = styled("div", {
	name: "CcSignalPortlet",
	slot: "root",
})({
	display: "flex",
	flexDirection: "column",
	flexGrow: 1,
	height: "100%",
});
const SignalPortletPaper = styled(Paper, {
	name: "CcSignalPortlet",
	slot: "paper",
})({
	display: "flex",
	flexDirection: "column",
	flexGrow: 1,
});
const SignalPortletInnerContainer = styled(Grid, {
	name: "CcSignalPortlet",
	slot: "innerContainer",
})({ flexGrow: 1 });
const SignalPortletDivider = styled(Grid, {
	name: "CcSignalPortlet",
	slot: "divider",
})({});
const SignalPortletTitleWrapper = styled(Grid, {
	name: "CcSignalPortlet",
	slot: "titleWrapper",
})({});
const SignalPortletTitle = styled(Typography, {
	name: "CcSignalPortlet",
	slot: "title",
})({});
const SignalPortletList = styled(List, {
	name: "CcSignalPortlet",
	slot: "list",
})({});
const SignalPortletItemStyled = styled(SignalPortletItem, {
	name: "CcSignalPortlet",
	slot: "item",
})({});
/**
 * State class of the Refresh button while the promise its `onRefresh`
 * returned is pending
 */
const REFRESHING_CLASS = "CcSignalPortlet-refreshing";

const SignalPortletRefreshIconButton = styled(IconButton, {
	name: "CcSignalPortlet",
	slot: "refreshIconButton",
})(({ theme }) => ({
	// MUI shows keyboard focus on an IconButton only as a faint pulsating ripple
	// (unless the theme sets its focusVisible ring), which forced colors drop.
	// The ring is inside the button, which sits flush in the card's bottom right
	// corner; the button has no focus ripple, which would cover the ring
	[`&.${buttonBaseClasses.focusVisible}`]: focusRing(theme, -2),
	// while refreshing, the progress circle takes the icon's place; the icon
	// keeps its room, so the button keeps its size
	[`&.${REFRESHING_CLASS} > .${svgIconClasses.root}`]: {
		visibility: "hidden",
	},
}));
// the progress circle over the hidden icon, in the middle of the button (as
// MUI's loading IconButton places it)
const SignalPortletRefreshProgress = styled("span")({
	position: "absolute",
	inset: 0,
	display: "flex",
	alignItems: "center",
	justifyContent: "center",
});
// tells how the last refresh ended; a live region has to exist before its
// text changes, so it is rendered with the button
const SignalPortletRefreshStatus = styled("span")(visuallyHidden);
const SignalPortletRefreshIcon = styled(RefreshIcon, {
	name: "CcSignalPortlet",
	slot: "refreshIcon",
})({});
const SignalPortletLastUpdatedAt = styled("span", {
	name: "CcSignalPortlet",
	slot: "lastUpdatedAt",
})({});

/**
 * Slots of SignalPortlet, for its `classes` and for the theme's
 * `components.CcSignalPortlet.styleOverrides`:
 * - `root`: the outer `div`, which also gets `className`. It takes the
 *   parent's height (`height: 100%`), grows into the free space of a flex
 *   parent (`flex-grow: 1`) and lays out the Paper as a flex column
 * - `paper`: the MUI Paper in it, which grows to the root's height
 *   (`flex-grow: 1`) and lays out the inner container as a flex column
 * - `innerContainer`: the column Grid container in the Paper, which grows to
 *   the Paper's height (`flex-grow: 1`), with the title, divider and list at
 *   the top and the footer at the bottom
 * - `titleWrapper`: the Grid item around the title
 * - `title`: the title Typography (`<h5>`)
 * - `divider`: the Grid item around the MUI Divider
 * - `list`: the MUI List (`<ul>`)
 * - `item`: the `<li>` of every row, the element of CcSignalPortletItem's
 *   `root` slot
 * - `lastUpdatedAt`: the `span` with the "Last refresh" text, shown while
 *   `updatedAt` holds a time
 * - `refreshIconButton`: the Refresh IconButton, shown with `onRefresh`. It
 *   has the class `CcSignalPortlet-refreshing` while the promise that
 *   `onRefresh` returned is pending
 * - `refreshIcon`: the refresh icon (`svg`) in that button
 */
export type SignalPortletClassKey =
	| "root"
	| "paper"
	| "divider"
	| "titleWrapper"
	| "title"
	| "list"
	| "item"
	| "refreshIconButton"
	| "refreshIcon"
	| "lastUpdatedAt"
	| "innerContainer";

/** How the last refresh ended */
type RefreshOutcome = "refreshed" | "failed";

const isPromiseLike = (value: unknown): value is PromiseLike<unknown> =>
	typeof value === "object" &&
	value !== null &&
	typeof (value as { then?: unknown }).then === "function";

/**
 * Whether a refresh resolved with the result of a failed fetch: react-query's
 * `refetch` resolves, rather than rejects, with a result whose `isError` is
 * true
 */
const isFailedResult = (value: unknown): boolean =>
	typeof value === "object" &&
	value !== null &&
	(value as { isError?: unknown }).isError === true;

/**
 * Calls `onRefresh` and follows the promise it returns
 * @param onRefresh The card's `onRefresh`
 * @returns `refreshing`: whether the promise is pending; `outcome`: how the
 * last refresh ended, null before the first one settled and while one runs;
 * `refresh`: the click handler of the Refresh button
 */
const useRefresh = (onRefresh: SignalPortletProps["onRefresh"]) => {
	const [refreshing, setRefreshing] = useState(false);
	const [outcome, setOutcome] = useState<RefreshOutcome | null>(null);
	// set by the click that starts a refresh, so a second click that lands
	// before the render that marks the button busy is ignored too
	const refreshingRef = useRef(false);
	// a refresh that settles after the card has unmounted sets no state
	const mountedRef = useRef(false);
	useEffect(() => {
		mountedRef.current = true;
		return () => {
			mountedRef.current = false;
		};
	}, []);
	const refresh = useCallback(() => {
		if (!onRefresh || refreshingRef.current) return;
		// onRefresh takes no arguments: it doesn't get the click event
		const result = onRefresh();
		if (!isPromiseLike(result)) return;
		refreshingRef.current = true;
		setRefreshing(true);
		// emptied while the refresh runs, so that the next outcome is told
		// again, also when it is the same one
		setOutcome(null);
		const settle = (next: RefreshOutcome) => {
			refreshingRef.current = false;
			if (!mountedRef.current) return;
			setRefreshing(false);
			setOutcome(next);
		};
		Promise.resolve(result).then(
			(value) => settle(isFailedResult(value) ? "failed" : "refreshed"),
			(error: unknown) => {
				captureError(error, { source: "SignalPortlet.onRefresh" });
				settle("failed");
			},
		);
	}, [onRefresh]);
	return { refreshing, outcome, refresh };
};

/**
 * Dashboard card: a title, a list of counters and an optional footer with the
 * age of the shown data and a refresh button.
 *
 * The card fills its parent: it takes the parent's height and, in a flex
 * parent, grows into its free space. So in a row of Grid cells, MUI's default
 * cells or `display: flex` ones, every card is as tall and as wide as its
 * cell, with the footer at the bottom. In a parent of auto height the card is
 * as tall as its content. In a flex row whose height is not set, such as a
 * `Stack direction="row"`, the cards fill the row's width but keep their own
 * height: put them into Grid cells to make them equally tall.
 */
const SignalPortlet = (inProps: SignalPortletProps) => {
	const props = useCCThemeProps({ props: inProps, name: "CcSignalPortlet" });
	const { t } = useCCTranslations();
	const locale = useCurrentLocale();
	const updatedTime =
		props.updatedAt == null ? NaN : new Date(props.updatedAt).getTime();
	// 0, the epoch, is no refresh time: it stands for "not yet" (react-query's
	// dataUpdatedAt) or for a missing value (new Date(null))
	const hasUpdatedAt = Number.isFinite(updatedTime) && updatedTime !== 0;
	// re-renders the card while the "Last refresh" age below can change
	useAgeTick(hasUpdatedAt ? updatedTime : null);
	const { refreshing, outcome, refresh } = useRefresh(props.onRefresh);
	// the Refresh button is named after the card: its own label, then the
	// title, so the buttons of several cards can be told apart
	const id = useId();
	const titleId = `${id}-title`;
	const refreshId = `${id}-refresh`;

	return (
		<SignalPortletRoot
			className={combineClassNames([props.className, props.classes?.root])}
		>
			<SignalPortletPaper className={props.classes?.paper}>
				<SignalPortletInnerContainer
					container
					spacing={1}
					sx={{ flexDirection: "column", justifyContent: "space-between" }}
					wrap={"nowrap"}
					className={props.classes?.innerContainer}
				>
					<Grid
						container
						spacing={1}
						sx={{ flexDirection: "column", justifyContent: "flex-start" }}
						wrap={"nowrap"}
						size="grow"
					>
						<SignalPortletTitleWrapper className={props.classes?.titleWrapper}>
							<SignalPortletTitle
								id={titleId}
								variant={"h5"}
								align={"center"}
								className={props.classes?.title}
							>
								{props.title}
							</SignalPortletTitle>
						</SignalPortletTitleWrapper>
						<SignalPortletDivider className={props.classes?.divider}>
							<Divider />
						</SignalPortletDivider>
						<Grid>
							<SignalPortletList className={props.classes?.list}>
								{props.items.map((item, index) => (
									<SignalPortletItemStyled
										key={index.toString()}
										{...item}
										className={combineClassNames([
											props.classes?.item,
											item.className,
										])}
									/>
								))}
							</SignalPortletList>
						</Grid>
					</Grid>
					{(hasUpdatedAt || props.onRefresh) && (
						<Grid
							container
							spacing={1}
							sx={{
								justifyContent: "flex-end",
								alignItems: "center",
								alignContent: "center",
							}}
						>
							{hasUpdatedAt && (
								<Grid>
									<Tooltip title={new Date(updatedTime).toLocaleString(locale)}>
										<SignalPortletLastUpdatedAt
											className={props.classes?.lastUpdatedAt}
										>
											{t("standalone.signal-portlet.last-updated", {
												AGE: timestampToAge(new Date(updatedTime)),
											})}
										</SignalPortletLastUpdatedAt>
									</Tooltip>
								</Grid>
							)}
							{props.onRefresh && (
								<Grid>
									<SignalPortletRefreshIconButton
										onClick={refresh}
										className={combineClassNames([
											props.classes?.refreshIconButton,
											refreshing && REFRESHING_CLASS,
										])}
										disableFocusRipple
										size={"small"}
										color={"primary"}
										id={refreshId}
										aria-label={t("standalone.signal-portlet.refresh")}
										aria-labelledby={`${refreshId} ${titleId}`}
										// not disabled: a disabled button would drop keyboard
										// focus to the page; clicks are ignored in refresh
										aria-busy={refreshing || undefined}
										aria-disabled={refreshing || undefined}
									>
										<SignalPortletRefreshIcon
											className={props.classes?.refreshIcon}
										/>
										{refreshing && (
											<SignalPortletRefreshProgress>
												<CircularProgress
													size={16}
													color={"inherit"}
													aria-hidden
												/>
											</SignalPortletRefreshProgress>
										)}
									</SignalPortletRefreshIconButton>
									<SignalPortletRefreshStatus role={"status"}>
										{outcome === "refreshed" &&
											t("standalone.signal-portlet.refreshed")}
										{outcome === "failed" &&
											t("standalone.signal-portlet.refresh-failed")}
									</SignalPortletRefreshStatus>
								</Grid>
							)}
						</Grid>
					)}
				</SignalPortletInnerContainer>
			</SignalPortletPaper>
		</SignalPortletRoot>
	);
};

export default React.memo(SignalPortlet);
