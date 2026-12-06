import React, {
	useCallback,
	useContext,
	useEffect,
	useId,
	useMemo,
	useRef,
	useState,
} from "react";
import {
	buttonBaseClasses,
	DialogActions,
	IconButton,
	styled,
} from "@mui/material";
import useCCThemeProps from "../../utils/internal/useCCThemeProps";
import MuiDialogTitle from "@mui/material/DialogTitle";
import { Close } from "@mui/icons-material";
import SignaturePad from "react-signature-pad-wrapper";
import { useDialogContext } from "../../framework";
import { PushedDialogCloseContext } from "../../framework/PushedDialogCloseContext";
import { IDialogConfigSign } from "./Types";
import useCCTranslations from "../../utils/useCCTranslations";
import { showConfirmDialogBool } from "./Utils";
import combineClassNames from "../../utils/combineClassNames";
import trimCanvas from "trim-canvas";
import { isTouchDevice } from "../../utils";
import visuallyHidden from "../../utils/internal/visuallyHidden";
import FocusRingButton from "../../utils/internal/FocusRingButton";
import ForcedColorsEdgeDialog from "../../utils/internal/ForcedColorsEdgeDialog";
import focusRing from "../../utils/internal/focusRing";

export interface SignPadDialogProps extends IDialogConfigSign {
	/**
	 * custom class name to apply to root
	 */
	className?: string;
	/**
	 * Custom styles
	 */
	classes?: Partial<Record<SignPadDialogClassKey, string>>;
	/**
	 * Props for the `<canvas>` the signature is drawn on, e.g. an `aria-label`
	 * of your own or a `className`. They are spread over the canvas's own,
	 * `role="img"` and the name "Signature area"
	 * (`standalone.signature-pad.dialog.sign-area`), so an `aria-label` here
	 * replaces that name. No `width` and `height`: the canvas fills the sign
	 * area. The canvas exists only while the dialog shows no stored signature
	 * (an unsigned field, or after Clear). Default: none.
	 */
	canvasProps?: Omit<
		React.CanvasHTMLAttributes<HTMLCanvasElement>,
		"width" | "height"
	>;
}

// react-signature-pad-wrapper spreads its canvasProps onto the <canvas> as
// React props, but types them as strings only
type WrapperCanvasProps = React.ComponentProps<
	typeof SignaturePad
>["canvasProps"];

// keeps its edge in forced colors, as the library's other dialogs do
const RootDialog = styled(ForcedColorsEdgeDialog, {
	name: "CcSignPadDialog",
	slot: "root",
})({});

/**
 * Width of the close button in px: MUI's large IconButton, a 24px icon with
 * 12px of padding on each side
 */
const CLOSE_BUTTON_SIZE = 48;

const StyledDialogTitle = styled(MuiDialogTitle, {
	name: "CcSignPadDialog",
	slot: "dialogTitle",
})(({ theme }) => ({
	margin: 0,
	padding: theme.spacing(2),
	// the close button lies over the end of the title row (CLOSE_BUTTON_SIZE
	// wide, spacing(1) from the edge): a long title wraps before it, keeping
	// spacing(1) to it
	paddingRight: `calc(${theme.spacing(2)} + ${CLOSE_BUTTON_SIZE}px)`,
	// a word longer than the line (a long name on a phone) breaks too
	overflowWrap: "anywhere",
}));

const StyledCloseButton = styled(IconButton, {
	name: "CcSignPadDialog",
	slot: "closeButton",
})(({ theme }) => ({
	position: "absolute",
	right: theme.spacing(1),
	top: theme.spacing(1),
	// the color of MUI's default IconButton and of DialogTitle's close button,
	// 3:1 and more on the dialog's paper in MUI's light and dark palettes
	color: (theme.vars || theme).palette.action.active,
	// a focus ring around the circle, as on DialogTitle's close button: the
	// focus ripple alone is too faint, and forced colors drop it
	[`&.${buttonBaseClasses.focusVisible}`]: focusRing(theme, 0),
}));

// how to sign, the dialog's description: read by screen readers when the dialog
// opens. Sighted users have the title and the dotted sign area
const Instructions = styled("div", {
	name: "CcSignPadDialog",
	slot: "instructions",
})(visuallyHidden);

/**
 * The least height of the sign area in px, the least height of the SignPad
 * tile: on a screen too short for it beside the title and the buttons, the
 * dialog scrolls
 */
const SIGN_AREA_MIN_HEIGHT = 100;

const SignDiv = styled("div", {
	name: "CcSignPadDialog",
	slot: "signDiv",
})({
	border: "1px dotted",
	marginLeft: 10,
	marginRight: 10,
	// 300px, or the height the title and the buttons leave in the dialog on a
	// short screen or beside a title of several lines: the dialog's paper is a
	// column flexbox with a max-height, where the sign area is the part that
	// shrinks, as the content of a dialog that scrolls its paper does. The
	// dialog scrolls only below the least height, since touch moves on the
	// canvas draw instead of scrolling
	height: 300,
	flexShrink: 1,
	minHeight: SIGN_AREA_MIN_HEIGHT,
	width: "min(calc(100vw - 64px - 20px), 580px)",
	"& > canvas": {
		width: "100%",
		height: "100%",
		objectFit: "contain",
	},
});

// fills the sign area, as the canvas does; the padding keeps the scaled ink off
// the dotted border
const ImageDiv = styled("div", {
	name: "CcSignPadDialog",
	slot: "imageDiv",
})(({ theme }) => ({
	boxSizing: "border-box",
	width: "100%",
	height: "100%",
	padding: theme.spacing(1),
}));

// the stored PNG's pixel size depends on the signing device (CSS size times
// devicePixelRatio, cropped to the ink): scale it to fit and center it, as the
// tile does
const SignatureImage = styled("img", {
	name: "CcSignPadDialog",
	slot: "signatureImage",
})({
	display: "block",
	width: "100%",
	height: "100%",
	objectFit: "contain",
});

const HiddenDiv = styled("div", {
	name: "CcSignPadDialog",
	slot: "hiddenDiv",
})({
	left: -500,
	position: "absolute",
});

/**
 * Whether a canvas cropped by trim-canvas holds no ink. trim-canvas crops to
 * the non-transparent pixels and leaves a single transparent pixel when there
 * are none.
 * @param trimmed The canvas trim-canvas returned
 * @returns true when the canvas holds no ink
 */
const isBlankTrim = (trimmed: HTMLCanvasElement): boolean =>
	trimmed.width === 1 &&
	trimmed.height === 1 &&
	trimmed.getContext("2d")?.getImageData(0, 0, 1, 1).data[3] === 0;

/**
 * How long after opening (ms) a backdrop click is taken for the second click
 * of the double-click that opened the dialog: Windows' default double-click
 * time
 */
const DOUBLE_CLICK_TIME = 500;

/**
 * Whether a click continues a double- or triple-click, as the browser counts
 * them (the event's `detail`): by position and the system's double-click time,
 * whatever element the first click hit
 * @param event The click event MUI's Dialog passes to onClose
 * @returns true for the second and every later click of a multi-click
 */
const isRepeatedClick = (event: object): boolean =>
	"detail" in event && typeof event.detail === "number" && event.detail > 1;

export type SignPadDialogClassKey =
	| "root"
	| "dialogTitle"
	| "closeButton"
	| "instructions"
	| "signDiv"
	| "imageDiv"
	| "signatureImage"
	| "hiddenDiv";

const SignPadDialog = (inProps: SignPadDialogProps) => {
	const props = useCCThemeProps({ props: inProps, name: "CcSignPadDialog" });
	const { t } = useCCTranslations();
	const {
		penColor,
		setSignature,
		signature,
		signerName: signerNameUntrim,
		classes,
		className,
		name,
		onBlur,
		canvasProps: canvasPropsProp,
	} = props;
	const signerName = signerNameUntrim?.trim();
	const [resetCanvas, setResetCanvas] = useState(!!signature);
	const [pushDialog] = useDialogContext();
	// not useCloseThisDialog, which throws: rendered without pushDialog, there is no dialog
	// to close (SignDialog has no onClose)
	const pushedClose = useContext(PushedDialogCloseContext);
	const closeThisDialog = pushedClose?.pushed ? pushedClose.close : null;
	const signCanvas = useRef<SignaturePad>(null);
	const canvasObserver = useRef<ResizeObserver | null>(null);
	// the sign area's height follows the title's, which can change while the
	// dialog is open (a signer name that arrives later, a font that loads).
	// The wrapper sizes the canvas bitmap on mount and on window resize only:
	// have it follow every resize of the canvas, so the ink lands under the
	// pen. A ref callback, since the canvas mounts after this component's
	// effects have run (MUI's Dialog portals its content a render later)
	const signPadRef = useCallback((pad: SignaturePad | null) => {
		signCanvas.current = pad;
		canvasObserver.current?.disconnect();
		canvasObserver.current = null;
		const canvas = pad?.canvas.current;
		// no ResizeObserver (jsdom): the window resize listener only
		if (!pad || !canvas || typeof ResizeObserver === "undefined") return;
		canvasObserver.current = new ResizeObserver(() => pad.handleResize());
		canvasObserver.current.observe(canvas);
	}, []);
	const instructionsId = useId();
	// the canvas is drawn on with a pointer only, not operated by keyboard: an image
	// with a name, so screen readers find it, also when exploring by touch. The
	// caller's canvasProps go over these
	const canvasProps = useMemo(() => {
		const merged: React.CanvasHTMLAttributes<HTMLCanvasElement> = {
			role: "img",
			"aria-label": t("standalone.signature-pad.dialog.sign-area"),
			...canvasPropsProp,
		};
		return merged as unknown as WrapperCanvasProps;
	}, [t, canvasPropsProp]);
	const hiddenRef = useRef<HTMLInputElement>(null);
	/**
	 * Reports a close to onBlur: as the blur of the off-screen input, which
	 * carries the field's name and, set here, the field's value after the close
	 * (the dialog's props may still hold the value it opened with)
	 * @param value The value Save passed to setSignature, else the unchanged
	 * signature
	 */
	const reportClose = useCallback((value: string) => {
		const input = hiddenRef.current;
		if (!input) return;
		input.value = value;
		input.focus();
		input.blur();
	}, []);
	const clearCanvas = useCallback(async () => {
		if (
			!(await showConfirmDialogBool(pushDialog, {
				title: t("standalone.signature-pad.dialog.reset-confirm.title"),
				message: signerName
					? t("standalone.signature-pad.dialog.reset-confirm.message-name", {
							NAME: signerName,
						})
					: t("standalone.signature-pad.dialog.reset-confirm.message"),
				textButtonYes: t("standalone.signature-pad.dialog.reset-confirm.yes"),
				textButtonNo: t("standalone.signature-pad.dialog.reset-confirm.no"),
			}))
		) {
			return;
		}
		if (signCanvas.current) {
			signCanvas.current.clear();
		}
		setResetCanvas(false);
	}, [pushDialog, signerName, t]);

	const saveCanvas = useCallback(() => {
		let newSignature: string;
		if (
			signCanvas.current &&
			!signCanvas.current.isEmpty() &&
			signCanvas.current.canvas.current
		) {
			const canvas = signCanvas.current.canvas.current;
			const copy = document.createElement("canvas");
			copy.width = canvas.width;
			copy.height = canvas.height;
			copy.getContext("2d")!.drawImage(canvas, 0, 0);
			const trimmed = trimCanvas(copy);
			// isEmpty() counts strokes, not pixels: a canvas whose bitmap was
			// lost still has its strokes, and must not save a blank image
			newSignature = isBlankTrim(trimmed) ? "" : trimmed.toDataURL("image/png");
		} else {
			newSignature = resetCanvas ? (signature ?? "") : "";
		}
		if (setSignature) setSignature(newSignature);
		reportClose(newSignature);
		closeThisDialog?.();
	}, [setSignature, reportClose, closeThisDialog, signature, resetCanvas]);

	// when the dialog opened (performance.now()). A double-click on the tile
	// opens it with the first click; when the tile lies outside the centered
	// dialog box, the second click lands on the backdrop
	const openedAt = useRef(0);
	useEffect(() => {
		openedAt.current = performance.now();
	}, []);

	const closeCanvas = useCallback(
		(event: object, reason: "escapeKeyDown" | "backdropClick" | "closeBtn") => {
			if (reason === "backdropClick" && isTouchDevice()) return; // prevent accidential close by hand palm when signing with pen
			// the second click of the double-click that opened the dialog: one the
			// browser counts as such (also a slow one, on a long system
			// double-click time), or one right after opening, which the browser
			// counts as a new click when the hand moved a few pixels or the
			// system's double-click time is shorter
			if (
				reason === "backdropClick" &&
				(isRepeatedClick(event) ||
					performance.now() - openedAt.current < DOUBLE_CLICK_TIME)
			)
				return;
			reportClose(signature ?? "");
			closeThisDialog?.();
		},
		[reportClose, closeThisDialog, signature],
	);
	const closeCanvasBtn = useCallback(
		() => closeCanvas({}, "closeBtn"),
		[closeCanvas],
	);

	return (
		<RootDialog
			open={true}
			maxWidth="sm"
			onClose={closeCanvas}
			className={combineClassNames([className, classes?.root])}
			aria-describedby={instructionsId}
		>
			<StyledDialogTitle className={classes?.dialogTitle}>
				{signerName
					? t("standalone.signature-pad.dialog.title-name", {
							NAME: signerName,
						})
					: t("standalone.signature-pad.dialog.title")}
			</StyledDialogTitle>
			{/* beside the heading, not in it: the Dialog is named by the heading's
			    content, which would include the button's name. Positioned on the
			    dialog's paper, it still shows in the title row */}
			<StyledCloseButton
				aria-label={t("standalone.signature-pad.dialog.close")}
				className={classes?.closeButton}
				onClick={closeCanvasBtn}
				size="large"
			>
				<Close />
			</StyledCloseButton>
			<Instructions id={instructionsId} className={classes?.instructions}>
				{resetCanvas
					? t("standalone.signature-pad.dialog.instructions-signed")
					: t("standalone.signature-pad.dialog.instructions")}
			</Instructions>
			<SignDiv className={classes?.signDiv}>
				{!resetCanvas ? (
					<SignaturePad
						ref={signPadRef}
						canvasProps={canvasProps}
						options={{
							penColor: penColor || "blue",
						}}
						// no width or height: the wrapper reads them only on mount.
						// Without them it sizes the bitmap to the canvas's box (the
						// sign area) times devicePixelRatio, on mount and on every
						// window resize, so the ink lands under the pen.
						// Re-dimensioning the canvas clears its bitmap: draw the
						// strokes again, so the ink survives a resize
						redrawOnResize
					/>
				) : (
					<ImageDiv className={classes?.imageDiv}>
						<SignatureImage
							src={signature ?? undefined}
							alt={t("standalone.signature-pad.dialog.signature")}
						/>
					</ImageDiv>
				)}
				<HiddenDiv className={classes?.hiddenDiv}>
					{/* only the target of the blur the dialog reports when it closes
					    (reportClose), carrying the field's name and value: not a
					    control, so it is out of the tab order and hidden from
					    assistive technology, as MUI Select's native input is */}
					<input
						type="text"
						readOnly
						ref={hiddenRef}
						name={name}
						onBlur={onBlur}
						tabIndex={-1}
						aria-hidden
					/>
				</HiddenDiv>
			</SignDiv>
			<DialogActions>
				<FocusRingButton onClick={saveCanvas} color="primary">
					{t("standalone.signature-pad.dialog.save-changes")}
				</FocusRingButton>
				<FocusRingButton onClick={clearCanvas} color="error">
					{t("standalone.signature-pad.dialog.reset")}
				</FocusRingButton>
			</DialogActions>
		</RootDialog>
	);
};

export const SignDialog = React.memo(SignPadDialog);
