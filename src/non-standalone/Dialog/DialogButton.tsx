import React, { useCallback } from "react";
import { buttonClasses, CircularProgress } from "@mui/material";
import FocusRingButton from "../../utils/internal/FocusRingButton";
import combineClassNames from "../../utils/combineClassNames";
import { IDialogButtonConfig } from "./Types";

// shown before the label of the button whose handler runs; the button's aria-disabled and
// the dialog's aria-busy tell assistive technology
const busyIndicator = (
	<CircularProgress color="inherit" size={16} aria-hidden />
);

/**
 * Props of DialogButton
 */
export interface DialogButtonProps {
	/**
	 * The button's config, from the dialog's `buttons`
	 */
	config: IDialogButtonConfig;
	/**
	 * The button's index in the dialog's `buttons`
	 */
	index: number;
	/**
	 * Whether a button's handler runs: the button looks and acts disabled
	 */
	busy: boolean;
	/**
	 * Whether this button's handler runs: it shows a progress spinner before its label
	 */
	pressed: boolean;
	/**
	 * Called with `config` and `index` when the button is clicked, also while `busy`: the
	 * dialog runs the button's handler, and reports what the handler throws itself
	 */
	onRun: (config: IDialogButtonConfig, index: number) => Promise<void>;
	/**
	 * CSS class of the button, e.g. the dialog's `button` slot, added before the class of
	 * `config.slotProps.button`
	 */
	className?: string;
}

/**
 * A button of ErrorDialog and FormDialog (internal): MUI's Button with CC's focus ring,
 * labelled `config.text`, in `config.color`, that calls `onRun` when it is clicked. It takes
 * the props of `config.slotProps.button`.
 *
 * While `busy` it looks and acts disabled (`aria-disabled`, MUI's disabled class) but stays
 * focusable, unlike `disabled`, so the focused button keeps the focus; the dialog ignores
 * its clicks meanwhile.
 */
const DialogButton = (props: DialogButtonProps) => {
	const { config, index, busy, pressed, onRun, className } = props;

	const handleClick = useCallback(() => {
		void onRun(config, index);
	}, [onRun, config, index]);

	// the caller's props, with the busy state over them
	const button = config.slotProps?.button;

	return (
		<FocusRingButton
			{...button}
			onClick={handleClick}
			color={config.color || "primary"}
			autoFocus={config.autoFocus}
			aria-disabled={busy || button?.["aria-disabled"]}
			className={
				combineClassNames([
					className,
					button?.className,
					busy && buttonClasses.disabled,
				]) || undefined
			}
			startIcon={pressed ? busyIndicator : button?.startIcon}
		>
			{config.text}
		</FocusRingButton>
	);
};

export default React.memo(DialogButton);
