import React, { useMemo } from "react";
import { Button, Grid, styled } from "@mui/material";
import type { Theme } from "@mui/material";
import useCCThemeProps from "../../../utils/internal/useCCThemeProps";
import combineColors from "../../../utils/combineColors";

/**
 * One entry of a schedule day. An entry with `href` is a link; one with
 * `onClick` or `onAuxClick` and no `href` is a button; both look the same. An
 * entry with none of them is plain content in the same box: it has no button
 * role, is no tab stop and has no hover effect.
 */
export interface IDayData {
	/**
	 * Unique identifier
	 */
	id: string;
	/**
	 * The content of the entry. In an entry with `onClick` or `onAuxClick` and
	 * no `href` it is the content of a `<button>`, so use phrasing content
	 * only there: text and inline elements such as `<span>`, `<strong>` or
	 * `<br>`; no paragraphs, dividers, links or buttons.
	 * In an entry with `href` it is the content of an `<a>`, which may hold
	 * paragraphs and dividers too, but no links, buttons or other controls.
	 */
	title: React.ReactNode;
	/**
	 * Makes the entry a link to this URL, e.g. the page of the entry's record:
	 * an `<a href>` that looks like the entry buttons. Screen readers announce
	 * a link, and the browser shows its URL and its link context menu. The
	 * browser opens the URL on a click and on Enter, and in a new tab or window
	 * on a middle click, a click or Enter with Ctrl, Meta or Shift, and from
	 * the context menu. To route within the app instead of loading the page,
	 * call `evt.preventDefault()` in `onClick` for a click without a modifier
	 * key (Ctrl, Meta, Shift, Alt), as with MUI's `Button` and `href`.
	 * It renders as the `LinkComponent` of the theme's `MuiButtonBase` default
	 * props, a plain `<a>` unless the theme sets one.
	 * Format: a URL as in an `<a href>`, absolute or relative to the page; an
	 * empty string is none, as for MUI's `Button`.
	 * Default: none (a button with `onClick` or `onAuxClick`, else plain
	 * content)
	 */
	href?: string;
	/**
	 * Optional left click handler: called on a primary click, and on Enter or
	 * Space while the entry has the focus.
	 * With `href`, called on a primary click and on Enter (a link does not
	 * react to Space), also with Ctrl, Meta, Shift or Alt, before the browser
	 * opens the link; see `href` for routing within the app.
	 */
	onClick?: React.MouseEventHandler;
	/**
	 * Optional middle click handler: called with the `auxclick` event when the
	 * entry is clicked with the middle button (`event.button === 1`), not for
	 * the right, back or forward button, for which browsers fire `auxclick`
	 * too. There is no keyboard equivalent.
	 * With `href`, the browser opens the link in a new tab on a middle click
	 * by itself, so an `onAuxClick` that opens the entry's URL would open it
	 * twice.
	 */
	onAuxClick?: React.MouseEventHandler;
}

/**
 * A filter shown as a native `<select>` under its label.
 */
export interface ScheduleFilterDefinitionSelect {
	type: "select";
	/**
	 * Label of the filter, e.g. "Status": a `<label>` shown above the select,
	 * so it is also the select's accessible name. Required, like the checkbox
	 * filter's label. WeeklySchedule's `hideSelectLabelsInHeader` hides it
	 * from sight in its header, where it stays the select's name.
	 */
	label: string;
	/**
	 * Filter options (value -> label)
	 */
	options: Record<string, string>;
	/**
	 * Default filter value
	 */
	defaultValue: string;
	/**
	 * Change handler
	 * @param newFilter the new selected filter
	 * @remarks Use to persist filter value
	 */
	onChange?: (newFilter: string) => void;
}

export interface ScheduleFilterDefinitionSwitch {
	type: "checkbox";
	/**
	 * Default filter value
	 */
	defaultValue: boolean;
	/**
	 * Change handler
	 * @param newFilter the new filter value
	 * @remarks Use to persist filter value
	 */
	onChange?: (newFilter: boolean) => void;
	/**
	 * Label of the filter
	 */
	label: string;
}

export type ScheduleFilterDefinition =
	ScheduleFilterDefinitionSelect | ScheduleFilterDefinitionSwitch;

export interface ScheduleAction {
	/**
	 * unique identifier for action
	 */
	id: string;
	/**
	 * The button label
	 */
	label: string;
	/**
	 * The click handler
	 */
	onClick: () => void;
	/**
	 * Is the button disabled?
	 */
	disabled?: boolean;
}

export interface DayContentsProps {
	/**
	 * the data to display
	 */
	data: IDayData[];
	/**
	 * alternative border color, to maintain contrast to background
	 */
	altBorder?: boolean;
	/**
	 * css class to apply to root
	 */
	className?: string;
	/**
	 * custom CSS classes: `button` applies to every entry, also to one without
	 * a handler, which is a `<div>`
	 */
	classes?: Partial<Record<DayContentsClassKey, string>>;
}

// @deprecated use DayContentsProps
export type IProps = DayContentsProps;

/**
 * Style state of an entry (slot `button` of CcDayContents)
 */
export interface DayContentsButtonOwnerState {
	/**
	 * Light border color, for contrast on a colored background
	 * (DayContentsProps.altBorder)
	 */
	altBorder: boolean;
	/**
	 * The entry has neither href, onClick nor onAuxClick: it is plain content
	 * in a `<div>`, not a link or button
	 */
	unClickable: boolean;
}

/** the light border color of an entry on a colored background (altBorder) */
const altBorderColor = (theme: Theme) =>
	`rgba(${combineColors(
		theme.palette.background.paper,
		theme.palette.action.hover,
	).join()})`;

/** the text layout of every entry */
const ENTRY_TEXT = {
	textTransform: "none",
	textAlign: "left",
	color: "inherit",
	display: "block",
	overflowWrap: "anywhere",
} as const;

/** an entry with href or a handler: MUI's small outlined Button (an `<a>` with href) */
const StyledButton = styled(Button, { name: "CcDayContents", slot: "button" })<{
	ownerState: DayContentsButtonOwnerState;
}>(({ theme, ownerState: { altBorder } }) => ({
	...ENTRY_TEXT,
	...(altBorder && {
		borderColor: altBorderColor(theme),
		"&:hover": {
			borderColor: theme.palette.background.paper,
		},
	}),
}));

/**
 * An entry without a handler: plain content in the box of the entry buttons
 * (MUI's small outlined Button), without their hover effect
 */
const StyledPlainEntry = styled("div", {
	name: "CcDayContents",
	slot: "button",
})<{
	ownerState: DayContentsButtonOwnerState;
}>(({ theme, ownerState: { altBorder } }) => ({
	...theme.typography.button,
	...ENTRY_TEXT,
	fontSize: theme.typography.pxToRem(13),
	boxSizing: "border-box",
	minWidth: 64,
	width: "100%",
	padding: "3px 9px",
	border: "1px solid",
	borderColor: altBorder
		? altBorderColor(theme)
		: theme.alpha((theme.vars || theme).palette.primary.main, 0.5),
	borderRadius: (theme.vars || theme).shape.borderRadius,
}));

/**
 * Slots of CcDayContents: `button` is every entry, an `<a>` for an entry with
 * `href`, a `<button>` for one with `onClick` or `onAuxClick` and a `<div>`
 * for one without (its ownerState has `unClickable: true`)
 */
export type DayContentsClassKey = "button";

/**
 * Wraps an entry's `onAuxClick` so it runs for the middle button only:
 * browsers fire `auxclick` for every non-primary button, the right one (which
 * opens the context menu), back and forward included.
 * @param handler the entry's `onAuxClick`
 * @returns the handler for the entry's `auxclick` event
 */
const middleButtonOnly =
	(handler: React.MouseEventHandler): React.MouseEventHandler =>
	(evt) => {
		if (evt.button !== 1) return;
		handler(evt);
	};

const DayContents = (inProps: DayContentsProps) => {
	const props = useCCThemeProps({ props: inProps, name: "CcDayContents" });
	const { data, altBorder, className, classes } = props;
	// the entries' auxclick handlers, by index in data
	const auxClickHandlers = useMemo(
		() =>
			data.map(
				(entry) => entry.onAuxClick && middleButtonOnly(entry.onAuxClick),
			),
		[data],
	);
	const buttonOwnerState = useMemo(
		() => ({ altBorder: !!altBorder, unClickable: false }),
		[altBorder],
	);
	const plainOwnerState = useMemo(
		() => ({ altBorder: !!altBorder, unClickable: true }),
		[altBorder],
	);
	return (
		<Grid container spacing={2} className={className}>
			{data.map((entry, idx) => (
				<Grid key={entry.id} size={12}>
					{entry.href || entry.onClick || entry.onAuxClick ? (
						<StyledButton
							variant={"outlined"}
							size={"small"}
							fullWidth
							ownerState={buttonOwnerState}
							className={classes?.button}
							href={entry.href}
							onClick={entry.onClick}
							onAuxClick={auxClickHandlers[idx]}
						>
							{entry.title}
						</StyledButton>
					) : (
						<StyledPlainEntry
							ownerState={plainOwnerState}
							className={classes?.button}
						>
							{entry.title}
						</StyledPlainEntry>
					)}
				</Grid>
			))}
		</Grid>
	);
};

export default React.memo(DayContents);
