import React, {
	Suspense,
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import SignPad, { SignPadProps } from "../../standalone/SignPad/index";
import DialogContextProvider from "../../framework/DialogContextProvider";
import {
	PushedDialogClose,
	PushedDialogCloseContext,
} from "../../framework/PushedDialogCloseContext";
import { SignDialog, SignPadDialogProps } from "../Dialog/SignPadDialog";

/**
 * Props of SignaturePad. The tile (SignPad) gets `signature`, `signerName`,
 * `disabled`, `openInfo`, `className`, `classes`, `id`, the ARIA props and
 * `required`; the dialog (SignDialog) gets `signature`, `signerName`, `name`,
 * `penColor`, `setSignature`, `onBlur` and `canvasProps`. SignPad's
 * `openSignPad` is not one of them: the field opens its own dialog, and
 * `open`, `onOpen` and `onClose` control it.
 */
export interface SignaturePadProps extends Omit<SignPadProps, "openSignPad"> {
	/**
	 * The name of the input
	 */
	name?: string;
	/**
	 * Props for the dialog's drawing canvas, as SignDialog's `canvasProps`:
	 * e.g. an `aria-label` of your own, which replaces the canvas's name
	 * "Signature area". Default: none.
	 */
	canvasProps?: SignPadDialogProps["canvasProps"];
	/**
	 * Use to change signature pen color
	 */
	penColor?: string;
	/**
	 * Callback method which returns signature base64 string. Save in the open
	 * dialog calls the function of the current render, not the one of the
	 * click that opened it.
	 */
	setSignature?: (imageURL: string) => void;
	/**
	 * A CSS class for the tile's root, as SignPad's `className`. It does not
	 * reach the dialog: style that with `components.CcSignPadDialog` of a theme
	 * around the field.
	 */
	className?: string;
	/**
	 * CSS classes for the tile's slots, as SignPad's `classes`. They do not
	 * reach the dialog, whose slots have their own names (CcSignPadDialog):
	 * style them with `components.CcSignPadDialog` of a theme around the field.
	 */
	classes?: SignPadProps["classes"];
	/**
	 * Whether the field's dialog is open, to open it from code (e.g. as soon as
	 * a participant is added) as MUI Select's `open` does. The dialog shows
	 * only while the field is not `disabled`. Use it with `onClose`, which
	 * tells when to set it back to false, and `onOpen`, which tells when the
	 * user asks to open it. Default: undefined, the field keeps the open state
	 * itself: opened by the tile, closed by the dialog. A form's signature
	 * field (FormField) takes `open`, `onOpen` and `onClose` from a
	 * SignatureOpenContext provider around it.
	 */
	open?: boolean;
	/**
	 * Called, without arguments, when the user asks to open the dialog: a
	 * click on the tile, or Enter or Space on it, while the field is enabled.
	 * With `open` set, the dialog opens only once `open` turns true. Default:
	 * none.
	 */
	onOpen?: () => void;
	/**
	 * Called, without arguments, when the dialog closes while the field stays:
	 * when the user closes it (Save, after `setSignature` and `onBlur`; the
	 * close button, Escape, a backdrop click that closes it), and when the
	 * field getting `disabled` closes it (nothing is saved then). With `open`
	 * set, set it to false here, or the dialog stays open (or opens again when
	 * the field is enabled again). Not called when the field unmounts.
	 * Default: none.
	 */
	onClose?: () => void;
}

/**
 * A signature field: a SignPad tile that opens the drawing dialog
 * (SignDialog) on click, Enter or Space; code opens it with `open`, as MUI's
 * Select opens its menu. The dialog is part of the field: it shows the
 * field's current props while open (a signer name or a value that arrives
 * later, the current `setSignature`), it gets the contexts around the field
 * (e.g. a ThemeProvider with `CcSignPadDialog` defaults), and it closes,
 * unsaved, when the field unmounts or becomes `disabled`. Escape, the close
 * button and Save close it too, and focus returns to where it was when the
 * dialog opened: the tile, when the tile opened it. The dialog and its Clear
 * confirmation render from the field itself, so no DialogContextProvider is
 * needed above it. `className` and `classes` style the tile; a theme's
 * `components.CcSignPadDialog` styles the dialog.
 */
const SignaturePad = (props: SignaturePadProps) => {
	const {
		signature,
		signerName,
		disabled,
		openInfo,
		className,
		classes,
		// the field's id, label, description and states go to the tile's button
		id,
		"aria-labelledby": ariaLabelledBy,
		"aria-describedby": ariaDescribedBy,
		"aria-invalid": ariaInvalid,
		required,
		// the dialog's
		name,
		penColor,
		setSignature,
		onBlur,
		canvasProps,
		open: openProp,
		onOpen,
		onClose,
	} = props;
	// the open state the field keeps itself, while `open` is undefined
	const [ownOpen, setOwnOpen] = useState(false);
	// a field disabled while its dialog is open (the form turned read-only)
	// closes the dialog, as MUI's Autocomplete closes its popup while
	// read-only: nothing drawn there may be saved any more
	const open = (openProp ?? ownOpen) && !disabled;
	const onOpenRef = useRef(onOpen);
	onOpenRef.current = onOpen;
	const onCloseRef = useRef(onClose);
	onCloseRef.current = onClose;
	// the tile calls it only while enabled, so a disabled default in the theme's
	// CcSignPad props keeps the dialog closed too
	const showSignDialog = useCallback(() => {
		setOwnOpen(true);
		onOpenRef.current?.();
	}, []);
	// what SignDialog closes itself with (Save, Escape, the close button)
	const dialogClose = useMemo<PushedDialogClose>(
		() => ({
			close: () => {
				setOwnOpen(false);
				onCloseRef.current?.();
			},
			pushed: true,
		}),
		[],
	);
	// whether the dialog showed as of the last commit, to tell a dialog that
	// getting disabled closed from one that was closed already. It stays
	// closed when the field is enabled again, unless `open` says otherwise
	const shownRef = useRef(open);
	useEffect(() => {
		const wasShown = shownRef.current;
		shownRef.current = open;
		if (!disabled || !wasShown) return;
		setOwnOpen(false);
		onCloseRef.current?.();
	}, [open, disabled]);
	return (
		<>
			<SignPad
				openSignPad={showSignDialog}
				signature={signature}
				signerName={signerName}
				disabled={disabled}
				openInfo={openInfo}
				className={className}
				classes={classes}
				id={id}
				aria-labelledby={ariaLabelledBy}
				aria-describedby={ariaDescribedBy}
				aria-invalid={ariaInvalid}
				required={required}
			/>
			{open && (
				// rendered here rather than pushed, so it follows the props and the
				// contexts of the field and unmounts with it. Its own provider holds
				// the Clear confirmation, which then closes with it too; Suspense, as
				// around a pushed dialog, keeps a suspending dialog from replacing
				// the page around the field
				<DialogContextProvider>
					<PushedDialogCloseContext.Provider value={dialogClose}>
						<Suspense>
							<SignDialog
								signature={signature}
								signerName={signerName}
								name={name}
								penColor={penColor}
								setSignature={setSignature}
								onBlur={onBlur}
								canvasProps={canvasProps}
							/>
						</Suspense>
					</PushedDialogCloseContext.Provider>
				</DialogContextProvider>
			)}
		</>
	);
};

export default React.memo(SignaturePad);
