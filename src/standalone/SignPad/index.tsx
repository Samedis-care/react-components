import React, { useCallback, useId } from "react";
import {
	buttonBaseClasses,
	IconButton,
	InputAdornment,
	styled,
} from "@mui/material";
import useCCThemeProps from "../../utils/internal/useCCThemeProps";
import { SignIcon } from "../Icons";
import { Info as InfoIcon } from "@mui/icons-material";
import useCCTranslations from "../../utils/useCCTranslations";
import combineClassNames from "../../utils/combineClassNames";
import focusRing from "../../utils/internal/focusRing";

/**
 * Props of {@link SignPad}. Theme defaults go in
 * `theme.components.CcSignPad.defaultProps`.
 */
export interface SignPadProps {
	/**
	 * Disables the tile: neither a click nor Enter or Space calls
	 * `openSignPad`, the cursor is the default one instead of a pointer, the
	 * pen icon is greyed and the button is marked `aria-disabled`, so
	 * assistive technology announces it as unavailable. An unsigned tile says
	 * "Not signed" (`standalone.signature-pad.not-signed`) instead of asking
	 * to sign, in its text and in its button's name. The button stays
	 * focusable, so a focused tile that gets disabled keeps the focus, and the
	 * info button keeps working. While disabled, the root has the class
	 * `CcSignPad-disabled`, through which a theme styles the disabled tile:
	 * `root: { "&.CcSignPad-disabled": { … } }` in
	 * `components.CcSignPad.styleOverrides` (SignPad has no theme `variants`).
	 * Set in the theme's `components.CcSignPad.defaultProps`, it disables
	 * every tile, SignaturePad's included. Default `false`.
	 */
	disabled?: boolean;
	/**
	 * The stored signature as an image URL, normally the
	 * `data:image/png;base64,...` URL that SignaturePad saves. The tile shows
	 * it centered beside the pen icon, scaled down to fit when it is larger,
	 * and never enlarged: an image smaller than the tile shows at its own
	 * pixel size. It never changes the tile's size. `null` or `""` while
	 * unsigned.
	 */
	signature: string | null;
	/**
	 * Name of the signer, trimmed; blank means unknown. The tile does not show
	 * it, but adds it to the name its button has for assistive technology,
	 * e.g. "Signature (Alice Müller)". SignaturePad also shows it in the
	 * dialog title. To show it on the page, put it in the field's label.
	 */
	signerName?: string | null;
	/**
	 * A CSS class for the tile's root, next to `classes.root`. Default: none.
	 */
	className?: string;
	/**
	 * CSS classes for the tile's slots: `root`, `button` (the tile's
	 * button, which fills it beside the info button), `signTextDiv` (the pen
	 * icon and the text of an unsigned tile), `imageDiv` (the box of the
	 * preview, beside the pen icon), `signPreview` (the preview `<img>`) and
	 * `infoDiv` (the box of the info button, rendered with `openInfo` only).
	 * Default: none.
	 */
	classes?: Partial<Record<SignPadClassKey, string>>;
	/**
	 * Shows an info button ("More information") at the right of the tile,
	 * vertically centered, beside the preview (which is scaled into the space
	 * left of it), and is called, without arguments, when it is clicked or
	 * activated by keyboard; `openSignPad` is not called then. It works while
	 * `disabled` too, so its icon keeps the color of a working IconButton
	 * then: the palette's `action.active`, as MUI's default IconButton, or the
	 * default color a theme gives IconButtons. Default: none, no info button.
	 */
	openInfo?: () => void;
	/**
	 * Called with the click event when the tile is clicked anywhere except on
	 * the info button, and when its button is activated by keyboard (Enter or
	 * Space). Not called while `disabled`. The button keeps the focus, so a
	 * dialog opened from here returns focus to the tile when it closes.
	 */
	openSignPad?: () => void;
	/**
	 * For SignaturePad, which passes it to its dialog: called once each time
	 * the user closes the dialog (Save, the close button, Escape or a backdrop
	 * click), with the blur of an off-screen input that carries SignaturePad's
	 * `name` and the field's value after the close (see SignDialog's `onBlur`).
	 * The tile itself never calls it.
	 */
	onBlur?: React.FocusEventHandler<HTMLInputElement>;
	/**
	 * The id of the tile's button, for a label or link of your own that points
	 * to it. Default: an id generated per tile. The info button gets the id
	 * `<id>-info`, and the hidden "Required" text of `required` `<id>-required`.
	 */
	id?: string;
	/**
	 * Ids of the elements that label the field (space separated), such as its
	 * visible label. The tile's button is named by them, followed by its own
	 * name, so it still tells whether the field is signed: e.g.
	 * "Trainer signature Signature (Alice Müller)". The info button is named
	 * "More information" followed by them. Default: none, the button's name
	 * is its own (the prompt, "Not signed" while `disabled`, or "Signature",
	 * with the signer).
	 */
	"aria-labelledby"?: string;
	/**
	 * Ids of the elements that describe the field (space separated), such as
	 * its help text or error message; they become the description of the
	 * tile's button. Default: none.
	 */
	"aria-describedby"?: string;
	/**
	 * Marks the tile's button invalid, e.g. while the field shows an error.
	 * Default: not set.
	 */
	"aria-invalid"?: React.AriaAttributes["aria-invalid"];
	/**
	 * The field must be signed. The tile does not show it (put an asterisk on
	 * your label, as a MUI FormLabel in a required FormControl does); its
	 * button is described as "Required" (`standalone.signature-pad.required`),
	 * before the `aria-describedby` text. A button cannot carry
	 * `aria-required`, which is why this is a prop of its own. Default `false`.
	 */
	required?: boolean;
}

// state class of the root, see SignPadProps.disabled
const DISABLED_CLASS = "CcSignPad-disabled";

const SignPadDiv = styled("div", { name: "CcSignPad", slot: "root" })(
	({ theme }) => ({
		cursor: "pointer",
		borderBottom: "1px dotted",
		height: "100%",
		width: "100%",
		minHeight: "100px",
		color: theme.palette.grey[700],
		// block-level, so the tile does not sit on a line of text whose strut
		// adds space next to it in a block parent; a row of the button and the
		// info button beside it, both stretched to the tile's height, its
		// min-height included
		display: "flex",
		backgroundColor: theme.palette.action.hover,
		// the button inherits it; the info button keeps its pointer
		[`&.${DISABLED_CLASS}`]: {
			cursor: "default",
		},
	}),
);

// the tile's activator: fills the tile beside the info button and resets the
// native button look, the tile itself draws the field
const SignPadButton = styled("button", { name: "CcSignPad", slot: "button" })(
	({ theme }) => ({
		// a row of the pen icon, at the bottom, and the preview beside it
		display: "flex",
		alignItems: "flex-end",
		flex: "1 1 0%",
		minWidth: 0,
		margin: 0,
		padding: 0,
		border: 0,
		appearance: "none",
		background: "none",
		color: "inherit",
		// a button does not inherit text styles by default
		font: "inherit",
		letterSpacing: "inherit",
		wordSpacing: "inherit",
		textTransform: "inherit",
		textAlign: "inherit",
		cursor: "inherit",
		"&:focus-visible": {
			outline: `2px solid ${theme.palette.primary.main}`,
			outlineOffset: -2,
		},
	}),
);

// the pen icon in the bottom left corner, followed by the text of an unsigned
// tile, which wraps in a narrow tile
const SignTextDiv = styled("div", { name: "CcSignPad", slot: "signTextDiv" })(
	({ theme }) => ({
		display: "flex",
		alignItems: "center",
		flex: "0 1 auto",
		minWidth: 0,
		margin: "0 0 5px 5px",
		color: theme.palette.text.secondary,
	}),
);

// the rest of the button beside the pen icon, over its whole height. The
// preview inside is positioned, so it never makes the tile taller
const ImageDiv = styled("div", { name: "CcSignPad", slot: "imageDiv" })({
	position: "relative",
	flex: "1 1 0%",
	minWidth: 0,
	alignSelf: "stretch",
});

// the stored PNG's pixel size depends on the signing device (CSS size times
// devicePixelRatio, cropped to the ink): scaled down to fit and centered, but
// never enlarged, so a stray tap saved as a few pixels stays a dot
const SignPreview = styled("img", { name: "CcSignPad", slot: "signPreview" })(
	({ theme }) => ({
		position: "absolute",
		top: 0,
		left: 0,
		boxSizing: "border-box",
		width: "100%",
		height: "100%",
		padding: theme.spacing(1),
		objectFit: "scale-down",
	}),
);

// beside the button, vertically centered, as an end adornment beside the text
// of a MUI input
const InfoDiv = styled("div", { name: "CcSignPad", slot: "infoDiv" })(
	({ theme }) => ({
		flex: "none",
		alignSelf: "center",
		marginRight: 5,
		// a focus ring around the info button's circle, as on the tile's own
		// button: the focus ripple alone is too faint on the tile, and forced
		// colors drop it
		[`& .${buttonBaseClasses.focusVisible}`]: focusRing(theme, 0),
	}),
);

/**
 * Slot names of {@link SignPad} (theme name `CcSignPad`), see
 * {@link SignPadProps.classes}
 */
export type SignPadClassKey =
	"root" | "button" | "signTextDiv" | "imageDiv" | "signPreview" | "infoDiv";

const SignPad = (inProps: SignPadProps) => {
	const props = useCCThemeProps({ props: inProps, name: "CcSignPad" });
	const {
		signature,
		signerName: signerNameUntrim,
		disabled,
		openInfo,
		openSignPad,
		className,
		classes,
		id,
		"aria-labelledby": labelledByProp,
		"aria-describedby": describedByProp,
		"aria-invalid": invalid,
		required,
	} = props;
	const { t } = useCCTranslations();
	const generatedId = useId();
	const buttonId = id || generatedId;
	const infoId = `${buttonId}-info`;
	const requiredId = `${buttonId}-required`;
	const labelledBy = labelledByProp?.trim();
	// the field's label first, then the button's own name, which tells whether
	// it is signed (a self reference reads the button's aria-label)
	const buttonLabelledBy = labelledBy ? `${labelledBy} ${buttonId}` : undefined;
	const infoLabelledBy = labelledBy ? `${infoId} ${labelledBy}` : undefined;
	const describedBy =
		[required ? requiredId : "", describedByProp?.trim()]
			.filter(Boolean)
			.join(" ") || undefined;
	const signerName = signerNameUntrim?.trim();
	// the visible text of an unsigned tile: the prompt, or, as nothing can be
	// signed while disabled, that it is not signed
	const unsigned = disabled
		? t("standalone.signature-pad.not-signed")
		: t("standalone.signature-pad.sign-here");
	// what the tile holds (it starts with the visible text while unsigned),
	// then whose signature it is
	const state = signature
		? t("standalone.signature-pad.dialog.signature")
		: unsigned;
	const label = signerName
		? t("standalone.signature-pad.with-signer", {
				LABEL: state,
				NAME: signerName,
			})
		: state;
	const handelOpenInfo = useCallback(
		(event: React.MouseEvent<HTMLButtonElement>) => {
			event.stopPropagation();
			if (openInfo) openInfo();
		},
		[openInfo],
	);
	return (
		<SignPadDiv
			className={combineClassNames([
				className,
				classes?.root,
				disabled && DISABLED_CLASS,
			])}
			// also gets the button's clicks, Enter and Space included
			onClick={disabled ? undefined : openSignPad}
		>
			<SignPadButton
				type="button"
				id={buttonId}
				aria-label={label}
				aria-labelledby={buttonLabelledBy}
				aria-describedby={describedBy}
				aria-invalid={invalid}
				// not the native disabled: that drops the focus of a focused tile
				// to the page, and takes read-only signatures out of the Tab order
				aria-disabled={disabled || undefined}
				className={classes?.button}
			>
				<SignTextDiv className={classes?.signTextDiv}>
					<SignIcon color={disabled ? "disabled" : "primary"} />
					{!signature && <span>{unsigned}</span>}
				</SignTextDiv>
				<ImageDiv className={classes?.imageDiv}>
					{signature && (
						<SignPreview
							className={classes?.signPreview}
							src={signature}
							alt={""}
						/>
					)}
				</ImageDiv>
			</SignPadButton>
			{openInfo && (
				<InfoDiv className={classes?.infoDiv}>
					<InputAdornment position={"end"}>
						<IconButton
							id={infoId}
							onClick={handelOpenInfo}
							size="large"
							aria-label={t("standalone.uikit.info")}
							aria-labelledby={infoLabelledBy}
						>
							{/* the IconButton's color, as a working control: also on a
							    disabled tile, whose info button keeps working */}
							<InfoIcon />
						</IconButton>
					</InputAdornment>
				</InfoDiv>
			)}
			{required && (
				<span id={requiredId} hidden>
					{t("standalone.signature-pad.required")}
				</span>
			)}
		</SignPadDiv>
	);
};

/**
 * The display tile of a signature field: the stored signature scaled to
 * fit, or, while unsigned, a pen icon and a prompt to sign. It does not
 * draw: a click on the tile, or Enter or Space on its button, calls
 * `openSignPad`, unless `disabled`. For a complete field with the drawing
 * dialog use SignaturePad.
 *
 * The tile fills its parent: as wide as it, and as tall as it when the
 * parent has a definite height, at least 100px; in a parent without a height
 * it is 100px tall. What it shows never changes its size. The pen icon sits
 * in the bottom left corner and the info button (`openInfo`) at the right,
 * both beside the preview, never on it. Theme name `CcSignPad`.
 */
export default React.memo(SignPad);
