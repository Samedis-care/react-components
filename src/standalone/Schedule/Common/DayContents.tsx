import React, { useMemo } from "react";
import { Button, Grid, styled } from "@mui/material";
import type { Theme } from "@mui/material";
import useCCThemeProps from "../../../utils/internal/useCCThemeProps";
import combineColors from "../../../utils/combineColors";

/**
 * One entry of a schedule day. An entry with `onClick` or `onAuxClick` is a
 * button. An entry with neither is plain content in the same box: it has no
 * button role, is no tab stop and has no hover effect.
 */
export interface IDayData {
	/**
	 * Unique identifier
	 */
	id: string;
	/**
	 * The content of the entry. In an entry with `onClick` or `onAuxClick` it
	 * is the content of a `<button>`, so use phrasing content only there: text
	 * and inline elements such as `<span>`, `<strong>` or `<br>`; no
	 * paragraphs, dividers, links or buttons.
	 */
	title: React.ReactNode;
	/**
	 * Optional left click handler: called on a primary click, and on Enter or
	 * Space while the entry has the focus
	 */
	onClick?: React.MouseEventHandler;
	/**
	 * Optional middle click handler: called with the `auxclick` event when the
	 * entry is clicked with the middle button (`event.button === 1`), not for
	 * the right, back or forward button, for which browsers fire `auxclick`
	 * too. There is no keyboard equivalent.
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
	 * The entry has neither onClick nor onAuxClick: it is plain content in a
	 * `<div>`, not a button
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

/** an entry with a handler: MUI's small outlined Button */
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
 * Slots of CcDayContents: `button` is every entry, a `<button>` for an entry
 * with `onClick` or `onAuxClick` and a `<div>` for one without (its
 * ownerState has `unClickable: true`)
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
					{entry.onClick || entry.onAuxClick ? (
						<StyledButton
							variant={"outlined"}
							size={"small"}
							fullWidth
							ownerState={buttonOwnerState}
							className={classes?.button}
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
