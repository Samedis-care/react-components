import React, { useId } from "react";
import { Grid, styled } from "@mui/material";
import useCCThemeProps from "../../../utils/internal/useCCThemeProps";
import DayContents, { IDayData } from "../Common/DayContents";
import { Moment } from "moment";
import visuallyHidden from "../../../utils/internal/visuallyHidden";
import focusRing from "../../../utils/internal/focusRing";
import { useScrollableScheduleDateFormats } from "./ScrollableScheduleDateFormats";

export interface ScrollableScheduleDayProps {
	/**
	 * The day of the row. The label shows the day of the month in two digits
	 * ("07") over the short weekday ("Wed" in en, "Mi" in de), in
	 * components-care's locale as the ScrollableSchedule around writes its
	 * dates; the row is a group named by the full date in the moment's own
	 * locale, "dddd, LL" ("Wednesday, October 14, 2026" in en)
	 */
	moment: Moment;
	/**
	 * Marks the row as today's: the root gets the class
	 * `CcScrollableScheduleDay-today` and `aria-current="date"`, and it can
	 * take the focus (`tabIndex` -1), which ScrollableSchedule's date button
	 * moves to it. By default the row then has a bar in the primary color on
	 * its left edge and its date label is bold. Default false
	 */
	today?: boolean;
	/**
	 * The day's entries, in display order
	 */
	data: IDayData[];
}

/** width of the bar that marks today's row, in px */
const TODAY_BAR_WIDTH = 4;

/**
 * The least width of a day row's date label column: the day of the month and
 * the short weekday fit in it in each of the library's locales in Roboto,
 * MUI's default font, also in bold (today's row), so the entries of all rows
 * start at the same place. A wider label widens its own row's column.
 */
export const DAY_LABEL_MIN_WIDTH = "2.75em";

const Root = styled("div", {
	name: "CcScrollableScheduleDay",
	slot: "root",
})(({ theme }) => ({
	margin: theme.spacing(0, -2),
	padding: theme.spacing(0, 1),
	// today's row takes the focus; its ring is drawn inside the row, since the
	// scroll container clips a ring outside it at its sides, and at its top
	// once the date button has scrolled the row there
	"&:focus-visible": focusRing(theme, -2) ?? theme.focusVisible,
	"&.CcScrollableScheduleDay-today": {
		// a border, not only a color, so the mark stays in forced-colors mode;
		// the padding shrinks by its width, so the label stays in line
		borderLeft: `${TODAY_BAR_WIDTH}px solid ${theme.palette.primary.main}`,
		paddingLeft: `calc(${theme.spacing(1)} - ${TODAY_BAR_WIDTH}px)`,
		fontWeight: theme.typography.fontWeightBold,
	},
}));

// the day of the month stands on the baseline of the first entry's title
const Row = styled(Grid)({
	alignItems: "baseline",
});

const Label = styled(Grid, {
	name: "CcScrollableScheduleDay",
	slot: "label",
})({
	// keeps the visually hidden full date in the label's own box, not at the
	// top of the scroll container: a screen reader that brings the date into
	// view then does not scroll the list away from the day
	position: "relative",
	// as wide as its wider line (size "auto"), at least as wide as any day's,
	// so the label never runs into the entries, on a phone or with larger text
	minWidth: DAY_LABEL_MIN_WIDTH,
	textAlign: "center",
});

const DayNumber = styled("span", {
	name: "CcScrollableScheduleDay",
	slot: "dayNumber",
})({
	display: "block",
});

const Weekday = styled("span", {
	name: "CcScrollableScheduleDay",
	slot: "weekday",
})({
	display: "block",
});

const FullDate = styled("span", {
	name: "CcScrollableScheduleDay",
	slot: "fullDate",
})(visuallyHidden);

/**
 * Slots of CcScrollableScheduleDay: `root` is the day row, `label` the cell
 * with its date label, `dayNumber` the label's first line (the day of the
 * month) and `weekday` its second line (the short weekday), and `fullDate` the
 * full date inside the label, which is visually hidden and names the row for
 * assistive technology. Today's row also has the class
 * `CcScrollableScheduleDay-today`, for a theme to style it with
 * `root: { "&.CcScrollableScheduleDay-today": { … } }`.
 */
export type ScrollableScheduleDayClassKey =
	"root" | "label" | "dayNumber" | "weekday" | "fullDate";

/**
 * One day row of ScrollableSchedule: the date label and the day's entries.
 * The label is two lines in a column at least DAY_LABEL_MIN_WIDTH wide, the
 * day of the month ("07") over the short weekday ("Wed"), both centered, at
 * every width, in the locale's own forms (see ScrollableScheduleDateFormats);
 * the day of the month stands on the baseline of the first entry's
 * title. The entries of all rows start at the same place and take the rest of
 * the row. The row is a group named by the full date, so a screen reader names
 * the day and its date when focus moves into it. The short label is hidden
 * from assistive technology, which reads the visually hidden full date in its
 * place. The forwarded ref is the row (the group).
 */
const ScrollableScheduleDay = React.forwardRef(function ScrollableScheduleDay(
	inProps: ScrollableScheduleDayProps,
	ref: React.ForwardedRef<HTMLDivElement>,
) {
	const props = useCCThemeProps({
		props: inProps,
		name: "CcScrollableScheduleDay",
	});
	const labelId = useId();
	const dateFormats = useScrollableScheduleDateFormats();
	return (
		<Grid size={12}>
			<Root
				ref={ref}
				role="group"
				aria-labelledby={labelId}
				className={props.today ? "CcScrollableScheduleDay-today" : undefined}
				aria-current={props.today ? "date" : undefined}
				tabIndex={props.today ? -1 : undefined}
			>
				<Row container spacing={2}>
					<Label size="auto" id={labelId}>
						<span aria-hidden>
							<DayNumber>{dateFormats.dayNumber(props.moment)}</DayNumber>
							<Weekday>{dateFormats.weekday(props.moment)}</Weekday>
						</span>
						<FullDate>{props.moment.format("dddd, LL")}</FullDate>
					</Label>
					<Grid size="grow">
						<DayContents data={props.data} />
					</Grid>
				</Row>
			</Root>
		</Grid>
	);
});

export default React.memo(ScrollableScheduleDay);
