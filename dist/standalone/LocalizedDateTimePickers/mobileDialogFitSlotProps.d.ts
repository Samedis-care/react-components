import type { PaperProps } from "@mui/material";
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
declare const mobileDialogFitSlotProps: (slotProps: MobilePaperSlotProps | undefined) => MobilePaperSlotProps;
export default mobileDialogFitSlotProps;
