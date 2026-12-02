import { useMemo } from "react";
import type { DialogSlotProps } from "./Types";
import addSlotAttributes from "../../utils/internal/addSlotAttributes";

/**
 * The props of a dialog's MUI Dialog from the caller's `slotProps.dialog`: the dialog is
 * described by its message and then by the elements the caller's `aria-describedby` names,
 * and its paper is `aria-busy` while a button's handler runs, next to the caller's
 * `slotProps.paper`
 * @param dialog The caller's `slotProps.dialog`
 * @param messageId The id of the dialog's message
 * @param busy Whether a button's handler runs
 * @returns The props to spread on the Dialog, before `open`, `onClose` and `aria-labelledby`
 */
const useDialogSlotProps = (
	dialog: DialogSlotProps | undefined,
	messageId: string,
	busy: boolean,
): DialogSlotProps => {
	const {
		"aria-describedby": describedBy,
		slotProps,
		...dialogProps
	} = dialog ?? {};
	const busySlotProps = useMemo(
		() =>
			addSlotAttributes(slotProps, "paper", {
				"aria-busy": busy || undefined,
			}),
		[slotProps, busy],
	);
	return {
		...dialogProps,
		"aria-describedby": describedBy ? `${messageId} ${describedBy}` : messageId,
		slotProps: busySlotProps,
	};
};

export default useDialogSlotProps;
