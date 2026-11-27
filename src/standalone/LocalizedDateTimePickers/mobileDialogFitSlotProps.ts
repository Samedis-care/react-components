import type { PaperProps, SxProps, Theme } from "@mui/material";
import type { SystemStyleObject } from "@mui/system";
import {
	dateCalendarClasses,
	dateTimePickerToolbarClasses,
	digitalClockClasses,
	monthCalendarClasses,
	multiSectionDigitalClockClasses,
	pickersLayoutClasses,
	timeClockClasses,
	yearCalendarClasses,
} from "@mui/x-date-pickers";
import prependSx from "../../utils/internal/prependSx";

/** The views MUI makes 320px wide in the mobile dialog */
const VIEW_CLASSES = [
	dateCalendarClasses.root,
	timeClockClasses.root,
	yearCalendarClasses.root,
	monthCalendarClasses.root,
	digitalClockClasses.root,
	multiSectionDigitalClockClasses.root,
];

/**
 * Lets the content of a picker's mobile dialog take the width the dialog has.
 *
 * MUI makes the dialog at least 320px wide and lays its content out for that:
 * the calendar, the clock and the year and month lists are 320px wide, and
 * the columns of the layout's grid grow to the widest content, also the
 * toolbar's date and time on one line. A dialog that scrolls up and down shows
 * a scrollbar, which takes 15 to 17px where scrollbars take room (on Windows,
 * for one). On a 320px screen, or at 400% zoom of a 1280px window, the
 * content then has about 305px, so it scrolls sideways: the right of the
 * calendar, the time tab, the next month arrow and the action bar's last
 * button lie under the scrollbar.
 *
 * Here the views take the width there is, up to MUI's 320px, and the grid's
 * columns shrink to the dialog. The date and time picker's toolbar keeps at
 * least 8px between its date and its time and puts the time below the date
 * where the two no longer fit side by side, where MUI's would close the room
 * between them until "Aug 12" runs into "10:30". Where the dialog has 320px,
 * nothing changes: MUI leaves about 16px between them there.
 */
const mobileDialogFit: SystemStyleObject<Theme> = {
	[`& .${pickersLayoutClasses.root}`]: {
		// MUI's columns are "max-content auto max-content"; the last of them
		// grows to the widest content, past the dialog's width
		gridAutoColumns: "max-content minmax(0, auto) minmax(0, max-content)",
	},
	[VIEW_CLASSES.map((name) => `& .${name}`).join(", ")]: {
		maxWidth: "100%",
	},
	// the toolbar's content wraps, so the time goes below the date where the
	// two do not fit with this room between them
	[`& .${dateTimePickerToolbarClasses.dateContainer}`]: {
		marginInlineEnd: "8px",
	},
};

/** The part of a picker's slot props this helper reads and extends */
interface MobilePaperSlotProps {
	mobilePaper?: Partial<PaperProps>;
}

/**
 * Fits the content of a picker's mobile dialog to the dialog's width, also
 * where its scrollbar takes room (see {@link mobileDialogFit}).
 *
 * The styles go into the `sx` of the dialog's paper (`slotProps.mobilePaper`),
 * which only the mobile dialog renders, so the desktop popup keeps MUI's
 * layout. The caller's mobile paper slot props are kept, and so is its `sx`,
 * which comes after these styles and wins over them. As in MUI, a caller's
 * `slotProps.dialog.slotProps.paper` takes the place of
 * `slotProps.mobilePaper`, and with it of these styles.
 * @param slotProps The picker's slot props: the caller's, with the name of
 * the calendar (see `calendarNameSlotProps`), which also goes on the paper
 * @returns The `mobilePaper` slot props with the styles, to spread into the
 * picker's slot props
 */
const mobileDialogFitSlotProps = (
	slotProps: MobilePaperSlotProps | undefined,
): MobilePaperSlotProps => {
	const callerSx: SxProps<Theme> | undefined = slotProps?.mobilePaper?.sx;
	return {
		mobilePaper: {
			...slotProps?.mobilePaper,
			sx: prependSx(mobileDialogFit, callerSx),
		},
	};
};

export default mobileDialogFitSlotProps;
