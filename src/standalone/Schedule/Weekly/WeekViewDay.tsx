import React, { useId } from "react";
import Grid from "@mui/material/Grid";
import Typography from "@mui/material/Typography";
import Divider from "@mui/material/Divider";
import DayContents, { IDayData } from "../Common/DayContents";
import { styled } from "@mui/material";
import useCCThemeProps from "../../../utils/internal/useCCThemeProps";
import Paper from "@mui/material/Paper";
import Box from "@mui/material/Box";
import moment, { Moment } from "moment";
import combineClassNames from "../../../utils/combineClassNames";
import visuallyHidden from "../../../utils/internal/visuallyHidden";

export interface WeekViewDayProps {
	/**
	 * The day offset
	 */
	dayIdx: number; // 0 - 6
	/**
	 * The day of the column, formatted in its own moment locale: the column
	 * shows its weekday ("dddd") as a heading, and the heading and the column,
	 * a group, are named by the full date, "dddd, LL" ("Wednesday, October 14,
	 * 2026" in en)
	 */
	day: Moment;
	/**
	 * The date line shown under the weekday, as text ("October 14" or "14").
	 * It is hidden from assistive technology, which reads the full date of the
	 * heading in its place
	 */
	date: string;
	/**
	 * The contents of the day
	 */
	data: IDayData[];
	/**
	 * class name to apply to root
	 */
	className?: string;
	/**
	 * custom CSS classes
	 */
	classes?: Partial<Record<WeekViewDayClassKey, string>>;
}

/** thickness of the bar on the top edge of today's column, in px */
const TODAY_BAR_THICKNESS = 4;

const StyledPaper = styled(Paper, { name: "CcWeekViewDay", slot: "paper" })(
	({ theme }) => ({
		height: "100%",
		"&.CcWeekViewDay-today": {
			backgroundColor: theme.palette.primary.main,
			color: theme.palette.primary.contrastText,
			// not a color only, so the mark stays in forced-colors mode, which
			// replaces the background: bold labels and a bar on the top edge.
			// The bar is a border (forced colors keep borders) on an overlay, so
			// the column's labels stay in line with the other columns' labels.
			position: "relative",
			fontWeight: theme.typography.fontWeightBold,
			"& .CcWeekViewDay-weekday": {
				fontWeight: "inherit",
			},
			"&::before": {
				content: '""',
				position: "absolute",
				top: 0,
				left: 0,
				right: 0,
				borderTop: `${TODAY_BAR_THICKNESS}px solid ${theme.palette.primary.main}`,
				pointerEvents: "none",
			},
		},
		"&.CcWeekViewDay-first": {
			borderRadius: `0 0 0 ${theme.shape.borderRadius}px`,
		},
		"&.CcWeekViewDay-last": {
			borderRadius: `0 0 ${theme.shape.borderRadius}px 0`,
		},
	}),
);

const Weekday = styled(Typography, { name: "CcWeekViewDay", slot: "weekday" })({
	// keeps the visually hidden full date inside the heading's own box
	position: "relative",
}) as typeof Typography;

const FullDate = styled("span", { name: "CcWeekViewDay", slot: "fullDate" })(
	visuallyHidden,
);

const DayContentsWrapper = styled(Grid, {
	name: "CcWeekViewDay",
	slot: "dayContents",
})({
	minHeight: 150,
});

/**
 * Slots of CcWeekViewDay: `paper` is the column's Paper, a group named by its
 * day's full date, and carries the state classes `CcWeekViewDay-today`,
 * `CcWeekViewDay-first` and `CcWeekViewDay-last`; `weekday` is the column's
 * heading (an `h3` with the class `CcWeekViewDay-weekday`, positioned, so the
 * hidden full date lies inside it); `fullDate` is the full date inside the
 * heading, visually hidden, which assistive technology reads in place of the
 * shown weekday and date line; `dayContents` is the entry area (min-height
 * 150px).
 *
 * Today's column (`CcWeekViewDay-today`, also `aria-current="date"`) has by
 * default a primary background, a bar in the primary color on its top edge
 * (its `::before`) and a bold weekday (`.CcWeekViewDay-weekday`, which
 * inherits the column's weight) and date. A theme restyles it under
 * `paper: { "&.CcWeekViewDay-today": { … } }`; keep a mark that is not a
 * color only, as forced-colors mode replaces the background.
 */
export type WeekViewDayClassKey =
	"paper" | "weekday" | "fullDate" | "dayContents";

/**
 * One day column of WeeklySchedule: the weekday, the date line and the day's
 * entries. The column is a group named by its heading, which shows the weekday
 * and holds the full date for assistive technology, so a screen reader names
 * the day and its date when focus moves into the column, and heading
 * navigation goes from day to day. The shown weekday and date line are hidden
 * from assistive technology, which reads the full date in their place.
 */
const WeekViewDay = (inProps: WeekViewDayProps) => {
	const props = useCCThemeProps({ props: inProps, name: "CcWeekViewDay" });
	const { dayIdx, day, date, data, className, classes } = props;
	const isFirst = dayIdx === 0;
	const isLast = dayIdx === 6;
	const isToday =
		day.dayOfYear() === moment().dayOfYear() && day.year() === moment().year();
	const headingId = useId();

	return (
		<Grid className={className} size="grow">
			<StyledPaper
				square
				elevation={0}
				className={combineClassNames([
					classes?.paper,
					isToday && "CcWeekViewDay-today",
					isFirst && "CcWeekViewDay-first",
					isLast && "CcWeekViewDay-last",
				])}
				role="group"
				aria-labelledby={headingId}
				aria-current={isToday ? "date" : undefined}
			>
				<Grid container>
					<Grid size={12}>
						<Weekday
							component="h3"
							id={headingId}
							align={"center"}
							className={combineClassNames([
								"CcWeekViewDay-weekday",
								classes?.weekday,
							])}
						>
							<span aria-hidden>{day.format("dddd")}</span>
							<FullDate className={classes?.fullDate}>
								{day.format("dddd, LL")}
							</FullDate>
						</Weekday>
					</Grid>
					<Grid size={12}>
						<Divider />
					</Grid>
					<Grid size={12}>
						<Box sx={{ m: 1 }} aria-hidden>
							{date}
						</Box>
					</Grid>
					<DayContentsWrapper size={12} className={classes?.dayContents}>
						<Box sx={{ m: 1 }}>
							<DayContents data={data} altBorder={isToday} />
						</Box>
					</DayContentsWrapper>
				</Grid>
			</StyledPaper>
		</Grid>
	);
};

export default React.memo(WeekViewDay);
