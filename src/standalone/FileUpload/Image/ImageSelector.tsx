import React, { useCallback, useLayoutEffect, useRef, useState } from "react";
import {
	alpha,
	Box,
	Button,
	ButtonBase,
	Grid,
	IconButton,
	styled,
	Theme,
	Tooltip,
	Typography,
} from "@mui/material";
import useCCThemeProps from "../../../utils/internal/useCCThemeProps";
import {
	AttachFile,
	FileUpload as UploadIcon,
	Person,
	CameraAlt as CameraIcon,
} from "@mui/icons-material";
import ImagePreviewDialog from "./ImagePreviewDialog";
import combineClassNames from "../../../utils/combineClassNames";
import focusRing from "../../../utils/internal/focusRing";
import processImage, { IDownscaleProps } from "../../../utils/processImage";
import { assertImageDecodes } from "../../../utils/imageCanvas";
import GroupBox from "../../GroupBox";
import useGroupBoxClassName from "../../GroupBox/useGroupBoxClassName";
import useCCTranslations from "../../../utils/useCCTranslations";
import { ImageFileIcon } from "../FileIcons";
import replaceFileExt from "../../../utils/replaceFileExt";
import useObjectUrl from "../../../utils/useObjectUrl";
import getCanImageCapture from "../../../utils/getCanImageCapture";
import useImageError, { ImageErrorHandler } from "../useImageError";
import { DirtyMarker } from "../../UIKit/MuiFieldState";

/**
 * Edits an image the user picked, before it is processed
 * @param image The file as it was picked or dropped: full size, not yet converted or
 *              down-scaled. The browser has loaded it once, so it is an image the browser
 *              can decode; a file it cannot decode (HEIC outside Safari, a dropped PDF, a
 *              corrupt file) goes to onError, or the error dialog, and the callback is not
 *              called.
 * @returns The edited image (resolve to continue the change, reject to cancel it). A Blob
 *          that is not a File gets the picked file's name. convertImagesTo and downscale
 *          are applied to the result.
 */
export type PostImageEditCallback = (image: File) => Promise<Blob>;

export interface ImageSelectorProps {
	/**
	 * The name of the input
	 * @remarks Set as `name` on the normal variant's buttons, on the button of the empty
	 *          modern field and on profile_picture's button, and as `data-name` on the
	 *          modern variant's image area
	 */
	name: string;
	/**
	 * The current value of the input: the image's URL, or the image the user picked
	 */
	value: string | Blob;
	/**
	 * An image that stands in for the missing one while `value` is empty: its URL or data URI.
	 * It is drawn where the picture would be (modern: framed, with the upload and camera
	 * buttons in its corner, none in read-only; normal: below the buttons; profile_picture: in
	 * place of the person icon), but it is not the field's image: its alt is empty, so
	 * assistive technology skips it, and in modern a click on it opens the file dialog
	 * (read-only: nothing), never the preview.
	 * @remarks modern: its `previewModern` element has the class `CcImageSelector-placeholder`.
	 * @default none: modern shows its call to action (read-only: "No image present"), normal
	 *          an empty image area and profile_picture a person icon
	 */
	placeholder?: string;
	/**
	 * Allow capture?
	 * @see https://developer.mozilla.org/en-US/docs/Web/HTML/Attributes/capture
	 */
	capture: false | "false" | "user" | "environment";
	/**
	 * The label of the input
	 */
	label?: string;
	/**
	 * Does the value differ from the server-side value?
	 * @remarks normal and modern: marks the frame with GroupBox's `dirty`, a dot after the
	 *          label (after the asterisk of a required field) and "(modified)" in the
	 *          frame's name. Set by the form engine from `RenderParams.dirty`.
	 *          profile_picture: the same dot on the picture's rim at its top right (the
	 *          `pfpDirtyMarker` slot), where MUI's Badge puts a dot on a round Avatar, and
	 *          "(modified)" after the button's name ("Upload (modified)").
	 */
	dirty?: boolean;
	/**
	 * Is an image required?
	 * @remarks normal and modern: marks the frame with GroupBox's `required`, an asterisk
	 *          after the label and "Required" as the frame's description. Display only: it
	 *          neither validates nor stops a change. Set by the form engine from
	 *          `RenderParams.visibility.required`. profile_picture shows no label and
	 *          ignores it.
	 * @default false
	 */
	required?: boolean;
	/**
	 * Is the field in error?
	 * @remarks normal and modern: draws the frame and its label in the error colour, with
	 *          GroupBox's `error`, as an outlined MUI field in error. A colour only: show
	 *          the message as text too, below the frame. Set by the form engine while the
	 *          field has an error message. profile_picture shows no frame and ignores it.
	 * @default false
	 */
	error?: boolean;
	/**
	 * Is there a warning on the field?
	 * @remarks normal and modern: draws the frame and its label in the warning colour,
	 *          with GroupBox's `warning`, and yields to `error` where both are set. Like
	 *          `error`, a colour only: show the warning as text too, below the frame. Set
	 *          by the form engine while the field has a warning message.
	 *          profile_picture shows no frame and ignores it.
	 * @default false
	 */
	warning?: boolean;
	/**
	 * The alt text of the image
	 * @remarks modern: also names the button around the picture that opens the preview,
	 *          "Open {alt} in full screen" (`standalone.file-upload.multi-image.open-full-screen`),
	 *          or "Open image in full screen" for an empty alt
	 */
	alt: string;
	/**
	 * The label type of the box
	 */
	smallLabel?: boolean;
	/**
	 * The change handler of the input
	 * @param name The field name
	 * @param value The selected image, processed (converted and down-scaled)
	 */
	onChange?: (name: string, value: File) => void;
	/**
	 * The blur event handler of the input
	 * @remarks normal: blur of the Upload and Take photo buttons. modern: blur of any element
	 *          in the image area (the empty field's button, the button around the picture,
	 *          also when the preview opens from it, or the upload and camera buttons shown
	 *          with an image or a placeholder). profile_picture: blur of its button.
	 */
	onBlur?: React.FocusEventHandler<HTMLElement>;
	/**
	 * Label overwrite for Upload label
	 * @remarks normal: the Upload button's text. modern: the empty field's call to action,
	 *          which is the text and accessible name of its button, and the tooltip of the
	 *          shown image or placeholder. Not shown in read-only.
	 */
	uploadLabel?: string;
	/**
	 * Label overwrite for Upload label (capture button)
	 */
	uploadLabelCapture?: string;
	/**
	 * Label overwrite for Allowed file formats label
	 * Modern variant only, not shown in read-only
	 */
	formatsLabel?: string;
	/**
	 * Is the control read-only?
	 * @remarks Drops are ignored, and nothing offers an upload. normal: no Upload and Take
	 *          photo buttons. modern: no call to action, no upload and camera buttons, no drag
	 *          and drop hint and no pointer, but a click on the picture still opens the
	 *          preview; an empty field without a placeholder says "No image present"
	 *          (`standalone.file-upload.no-image`, the `modernNoImageLabel` slot), and the
	 *          root (`rootModern`) has the class `CcImageSelector-readOnly`. profile_picture:
	 *          the button is disabled.
	 */
	readOnly: boolean;
	/**
	 * MimeType to convert the image to (e.g. image/png or image/jpg)
	 */
	convertImagesTo?: string;
	/**
	 * Settings to downscale an image
	 */
	downscale?: IDownscaleProps;
	/**
	 * CSS class to apply to root
	 * @remarks normal and modern: the frame's `<fieldset>`. Without one (also none from
	 *          the theme's `CcImageSelector` `defaultProps`), the frame gets the
	 *          `className` of the theme's `CcGroupBox` `defaultProps`, as a GroupBox
	 *          without a `className` does; a class here replaces it.
	 */
	className?: string;
	/**
	 * Custom styles
	 */
	classes?: Partial<Record<ImageSelectorClassKey, string>>;
	/**
	 * The display variant
	 * @default normal (overridable by theme)
	 */
	variant?: "normal" | "modern" | "profile_picture";
	/**
	 * Hide the rotate buttons of the preview dialog
	 * Modern variant only
	 */
	disableRotation?: boolean;
	/**
	 * Edits each picked or dropped image before it is processed, e.g. in a crop dialog.
	 * Called only with an image the browser can decode; see PostImageEditCallback.
	 * @default none: the picked image is processed as it is
	 */
	postEditCallback?: PostImageEditCallback;
	/**
	 * Called if the selected image couldn't be processed (e.g. an image format the browser can't
	 * decode, like HEIC). If unset an error dialog is shown instead.
	 * @remarks With a postEditCallback, an image the browser can't decode is reported before
	 *          the callback would get it, and the callback is not called.
	 */
	onError?: ImageErrorHandler;
}

/**
 * The frame of the normal and modern variants. As its parent's only element child it fills
 * the parent wherever the parent's height is definite (a sized box, a Grid item stretched to
 * its row), and the picture is shrunk to the space in it. It takes over its parent's
 * `max-height`, so that in a parent with a max-height the frame stops there and the picture
 * shrinks to fit it.
 */
const Frame = styled(GroupBox)({
	maxHeight: "inherit",
	// Only as the only child: a full-height frame would push helper text next
	// to it out of the parent. :where() keeps the rule at zero specificity, so
	// a height from the theme or a styled() wrapper wins. The leading * stops
	// emotion from reading the selector as a pseudo-class of the frame (which
	// would add the frame's class again).
	"*:where(&:only-child)": {
		height: "100%",
	},
});

const RootClassic = styled(Grid, {
	name: "CcImageSelector",
	slot: "rootClassic",
})(({ theme }) => ({
	width: `calc(100% - ${theme.spacing(2)})`,
	height: `calc(100% - ${theme.spacing(2)})`,
	marginTop: theme.spacing(2),
}));

/**
 * The modern variant's root. `CcImageSelector-readOnly` while it is read-only: nothing in it
 * uploads, so it shows no pointer.
 */
const RootModern = styled(Grid, {
	name: "CcImageSelector",
	slot: "rootModern",
})({
	cursor: "pointer",
	height: "100%",
	"&.CcImageSelector-readOnly": {
		cursor: "auto",
	},
});

const ImageWrapper = styled(Grid, {
	name: "CcImageSelector",
	slot: "imgWrapper",
})({
	maxHeight: "100%",
});

const PreviewClassic = styled("img", {
	name: "CcImageSelector",
	slot: "previewClassic",
})(({ theme }) => ({
	objectFit: "contain",
	display: "block",
	width: `calc(100% - ${theme.spacing(2)})`,
	height: `calc(100% - ${theme.spacing(2)})`,
}));

/**
 * The modern variant's picture, whose click opens the preview, or its placeholder
 * (`CcImageSelector-placeholder`), whose click is the field's: it opens the file dialog, and
 * in read-only does nothing, so it takes the field's cursor.
 */
const PreviewModern = styled("img", {
	name: "CcImageSelector",
	slot: "previewModern",
})({
	objectFit: "contain",
	display: "block",
	width: "100%",
	height: "100%",
	cursor: "pointer",
	"&.CcImageSelector-placeholder": {
		cursor: "inherit",
	},
});

/**
 * The button around the modern variant's picture (not around its placeholder): a click, Enter
 * or Space opens the preview, and focus returns to it when the preview closes. It fills the
 * image area as the picture did, with MUI's ripple on click and a focus ring on keyboard focus.
 */
const PreviewModernButton = styled(ButtonBase, {
	name: "CcImageSelector",
	slot: "previewModernButton",
})(({ theme }) => ({
	display: "block",
	width: "100%",
	height: "100%",
	borderRadius: theme.shape.borderRadius,
	"&.Mui-focusVisible": focusRing(theme, 2),
}));

const ChangeEventHelper = styled("input", {
	name: "CcImageSelector",
	slot: "changeEventHelper",
})({
	display: "none",
});

const ModernUploadLabel = styled(Typography, {
	name: "CcImageSelector",
	slot: "modernUploadLabel",
})(({ theme }) => ({
	display: "block",
	color: theme.palette.action.disabled,
})) as typeof Typography;

/**
 * The empty modern field's upload control: a button around its call to action that looks
 * like the text, with an outline on keyboard focus
 */
const ModernUploadButton = styled("button", {
	name: "CcImageSelector",
	slot: "modernUploadButton",
})(({ theme }) => ({
	display: "block",
	width: "100%",
	margin: 0,
	padding: 0,
	border: 0,
	borderRadius: theme.shape.borderRadius,
	background: "none",
	color: "inherit",
	font: "inherit",
	letterSpacing: "inherit",
	textAlign: "inherit",
	cursor: "pointer",
	"&:focus-visible": {
		outline: `2px solid ${theme.palette.primary.main}`,
		outlineOffset: 2,
	},
}));

/**
 * What the empty read-only modern field says instead of its call to action
 */
const ModernNoImageLabel = styled(Typography, {
	name: "CcImageSelector",
	slot: "modernNoImageLabel",
})({});

const ModernFullHeightBox = styled(Box, {
	name: "CcImageSelector",
	slot: "modernFullHeightBox",
})({
	height: "100%",
});

const ModernFullHeightGrid = styled(Grid, {
	name: "CcImageSelector",
	slot: "modernFullHeightGrid",
})({
	height: "100%",
});

const ModernFormatsLabel = styled(Typography, {
	name: "CcImageSelector",
	slot: "modernFormatsLabel",
})(({ theme }) => ({
	color: theme.palette.action.disabled,
}));

const ModernFormatIcon = styled(ImageFileIcon, {
	name: "CcImageSelector",
	slot: "modernFormatIcon",
})(({ theme }) => ({
	color: theme.palette.action.disabled,
}));

const PfpRoot = styled("div", {
	name: "CcImageSelector",
	slot: "pfpRoot",
})({
	height: "100%",
});

const PfpIconButton = styled(IconButton, {
	name: "CcImageSelector",
	slot: "pfpIconBtn",
})({
	width: "100%",
	height: "100%",
	margin: 2, // borderSize in pfpImg * 2
	padding: 0,
});

const pfpImageStyles = ({ theme }: { theme: Theme }) => ({
	width: "100%",
	height: "100%",
	border: `1px lightgray solid`,
	borderRadius: "50%",
	boxShadow: theme.shadows[4],
	textOverflow: "ellipsis",
	overflow: "hidden",
	display: "flex",
	alignItems: "center",
	aspectRatio: "1/1",
});

const PfpImage = styled("img", { name: "CcImageSelector", slot: "pfpImg" })(
	pfpImageStyles,
);

const PfpImagePlaceholder = styled(Person, {
	name: "CcImageSelector",
	slot: "pfpImgPlaceholder",
})(pfpImageStyles);

/**
 * profile_picture's dirty marker: the library's dot (`CcDirtyMarker`) where MUI's Badge puts a
 * dot on a round Avatar (`overlap="circular"`), on the picture's rim at its top right. A ring in
 * the paper colour keeps it apart from the picture behind it.
 */
const PfpDirtyMarker = styled(DirtyMarker, {
	name: "CcImageSelector",
	slot: "pfpDirtyMarker",
})(({ theme }) => ({
	position: "absolute",
	// the point of the circle (or of the ellipse a non-square box makes) at 45 degrees
	top: "14.6%",
	right: "14.6%",
	margin: 0,
	transform: "translate(50%, -50%)",
	boxShadow: `0 0 0 2px ${theme.palette.background.paper}`,
	"@media (forced-colors: active)": {
		boxShadow: "0 0 0 2px Canvas",
	},
}));

const ModernUploadControlsWrapper = styled(Grid, {
	name: "CcImageSelector",
	slot: "modernUploadControlsWrapper",
})(({ theme }) => ({
	position: "absolute",
	bottom: theme.spacing(2),
	right: theme.spacing(2),
	backgroundColor: alpha(theme.palette.background.paper, 0.7),
}));

const ModernUploadControlUpload = styled(IconButton, {
	name: "CcImageSelector",
	slot: "modernUploadControlUpload",
})(({ theme }) => ({
	borderRadius: theme.shape.borderRadius,
	border: `1px solid ${theme.palette.divider}`,
}));

export type ImageSelectorClassKey =
	| "rootClassic"
	| "rootModern"
	| "imgWrapper"
	| "previewClassic"
	| "previewModern"
	| "previewModernButton"
	| "changeEventHelper"
	| "modernUploadLabel"
	| "modernUploadButton"
	| "modernNoImageLabel"
	| "modernFullHeightBox"
	| "modernFullHeightGrid"
	| "modernFormatsLabel"
	| "modernFormatIcon"
	| "modernUploadControlsWrapper"
	| "modernUploadControlUpload"
	| "pfpRoot"
	| "pfpIconBtn"
	| "pfpImg"
	| "pfpImgPlaceholder"
	| "pfpDirtyMarker";

const ImageSelector = (inProps: ImageSelectorProps) => {
	const props = useCCThemeProps({ props: inProps, name: "CcImageSelector" });
	const {
		convertImagesTo,
		downscale,
		name,
		value,
		readOnly,
		capture,
		onChange,
		postEditCallback,
		onError,
		disableRotation,
		placeholder,
		classes,
		className,
	} = props;
	const variant = props.variant ?? "normal";
	const fileRef = useRef<HTMLInputElement>(null);
	const src = useObjectUrl(value);
	const { t } = useCCTranslations();
	const frameClassName = useGroupBoxClassName(className);
	const handleImageError = useImageError("ImageSelector.processFile", onError);

	const processFile = useCallback(
		async (file: File) => {
			if (!onChange) return;

			let processedImage: File;
			try {
				let image = file;
				if (postEditCallback) {
					// the callback (often a dialog that shows the image) gets only an image the
					// browser can decode: anything else is reported below, as a failed processing
					await assertImageDecodes(file);
					let edited: Blob;
					try {
						edited = await postEditCallback(file);
					} catch (e) {
						// probably user cancel
						// eslint-disable-next-line no-console
						console.error(
							"[Components-Care] [ImageSelector] Post edit callback with error (or cancellation)",
							e,
						);
						return;
					}
					image =
						edited instanceof File
							? edited
							: new File(
									[edited],
									edited.type === file.type
										? file.name
										: replaceFileExt(file.name, edited.type),
									{ type: edited.type },
								);
				}
				processedImage = await processImage(image, convertImagesTo, downscale);
			} catch (e) {
				// the image couldn't be read or the browser couldn't decode it
				handleImageError(e);
				return;
			}
			onChange(name, processedImage);
		},
		[
			onChange,
			name,
			postEditCallback,
			convertImagesTo,
			downscale,
			handleImageError,
		],
	);

	const handleFileChange = useCallback(
		async (evt: React.ChangeEvent<HTMLInputElement>) => {
			const elem = evt.currentTarget;
			const file = elem.files?.[0];
			// cleared on every pick, before anything is awaited: browsers fire no change event
			// for a selection equal to the input's current one, so picking the same image again
			// (after a cancelled edit, an error or a change the owner did not apply) would do
			// nothing
			elem.value = "";
			if (!file) return;
			await processFile(file);
		},
		[processFile],
	);

	// upload click handler
	const handleUpload = useCallback(() => {
		const elem = fileRef.current;
		if (!elem) return;
		elem.removeAttribute("capture");
		elem.click();
	}, []);

	const captureEnabled = capture && capture !== "false" && getCanImageCapture();
	const handleUploadCapture = useCallback(() => {
		const elem = fileRef.current;
		if (!elem) return;
		if (capture && capture !== "false") {
			elem.setAttribute("capture", capture);
		}
		elem.click();
	}, [capture]);

	const handleDrop = useCallback(
		async (evt: React.DragEvent<HTMLDivElement>) => {
			if (readOnly) return;

			evt.preventDefault();

			const file = evt.dataTransfer?.files[0];
			if (!file) return;
			await processFile(file);
		},
		[readOnly, processFile],
	);

	const handleDragOver = useCallback(
		(evt: React.DragEvent<HTMLDivElement>) => {
			if (readOnly) return;

			evt.preventDefault();
		},
		[readOnly],
	);

	// The empty modern field's button is replaced by the image once a pick is applied (or by
	// the placeholder once one is set). If it had focus then, focus moves on to the image's
	// upload button instead of to the page.
	const modernUploadButtonRef = useRef<HTMLButtonElement | null>(null);
	const modernImageUploadRef = useRef<HTMLButtonElement>(null);
	const refocusUploadRef = useRef(false);
	const setModernUploadButton = useCallback(
		(elem: HTMLButtonElement | null) => {
			const prev = modernUploadButtonRef.current;
			modernUploadButtonRef.current = elem;
			// React detaches a ref before it removes the element, so the focus is still on it here
			if (!elem && prev && prev.ownerDocument.activeElement === prev) {
				refocusUploadRef.current = true;
			}
		},
		[],
	);
	const showsModernUploadButton =
		variant === "modern" && !value && !placeholder && !readOnly;
	useLayoutEffect(() => {
		if (showsModernUploadButton || !refocusUploadRef.current) return;
		refocusUploadRef.current = false;
		const target = modernImageUploadRef.current;
		if (!target) return;
		// only take over focus that was lost with the button, never move it away from elsewhere
		const active = target.ownerDocument.activeElement;
		if (active && active !== target.ownerDocument.body && active.isConnected)
			return;
		target.focus();
	}, [showsModernUploadButton]);

	const [showPreviewDialog, setShowPreviewDialog] = useState(false);
	const handlePreviewDialog = useCallback(
		(evt: React.MouseEvent<HTMLButtonElement>) => {
			// the preview returns focus to the element that had it when it opened: a click
			// does not focus a button in every browser (Safari), and focus would then fall to
			// the page when the preview closes
			evt.currentTarget.focus({ preventScroll: true });
			setShowPreviewDialog(true);
		},
		[],
	);
	const handlePreviewDialogClose = useCallback(() => {
		setShowPreviewDialog(false);
	}, []);

	const previewDialog = variant === "modern" && (
		<ImagePreviewDialog
			src={src ?? ""}
			alt={props.alt}
			open={showPreviewDialog}
			onClose={handlePreviewDialogClose}
			disableRotation={disableRotation}
		/>
	);

	// render component
	if (variant === "normal") {
		return (
			<Frame
				label={props.label}
				smallLabel={props.smallLabel}
				required={props.required}
				dirty={props.dirty}
				error={props.error}
				warning={props.warning}
				className={frameClassName}
			>
				<RootClassic
					container
					spacing={2}
					sx={{
						flexDirection: "column",
						alignContent: "flex-start",
						alignItems: "stretch",
						justifyContent: "center",
					}}
					wrap={"nowrap"}
					className={classes?.rootClassic}
					onDrop={handleDrop}
					onDragOver={handleDragOver}
				>
					{!props.readOnly && (
						<Grid key={"upload"} container spacing={1}>
							<Grid>
								<Button
									startIcon={<AttachFile />}
									variant={"contained"}
									color={"primary"}
									name={props.name}
									onClick={handleUpload}
									onBlur={props.onBlur}
								>
									{props.uploadLabel || t("standalone.file-upload.upload")}
								</Button>
							</Grid>
							{captureEnabled && (
								<Grid>
									<Button
										startIcon={<AttachFile />}
										variant={"contained"}
										color={"primary"}
										name={props.name}
										onClick={handleUploadCapture}
										onBlur={props.onBlur}
									>
										{props.uploadLabelCapture ||
											t("standalone.file-upload.upload-capture.image")}
									</Button>
								</Grid>
							)}
							<ChangeEventHelper
								type={"file"}
								accept={"image/*"}
								ref={fileRef}
								onChange={handleFileChange}
								className={classes?.changeEventHelper}
							/>
						</Grid>
					)}
					<ImageWrapper
						size={"grow"}
						key={"image"}
						className={classes?.imgWrapper}
					>
						{value ? (
							<PreviewClassic
								src={src}
								alt={props.alt}
								className={classes?.previewClassic}
							/>
						) : (
							placeholder && (
								// stands in for the missing picture: assistive technology skips it
								<PreviewClassic
									src={placeholder}
									alt={""}
									className={classes?.previewClassic}
								/>
							)
						)}
					</ImageWrapper>
				</RootClassic>
			</Frame>
		);
	} else if (variant === "modern") {
		const modernUploadLabel = (
			<ModernUploadLabel
				component={"span"}
				variant={"h5"}
				className={classes?.modernUploadLabel}
				align={"center"}
			>
				{props.uploadLabel ?? t("standalone.file-upload.upload-modern") ?? ""}
			</ModernUploadLabel>
		);
		const modernPicture = value ? (
			// its own name wins over the tooltip's, which MUI's Tooltip would set as aria-label
			<PreviewModernButton
				aria-label={
					props.alt.trim()
						? t("standalone.file-upload.multi-image.open-full-screen", {
								NAME: props.alt,
							})
						: t("standalone.file-upload.multi-image.open-full-screen-unnamed")
				}
				onClick={handlePreviewDialog}
				className={classes?.previewModernButton}
			>
				<PreviewModern
					src={src}
					alt={props.alt}
					className={classes?.previewModern}
				/>
			</PreviewModernButton>
		) : (
			// stands in for the missing picture: assistive technology skips it (the tooltip
			// shows its hint but must not name it, so its aria-label is unset), and a click
			// opens the file dialog (read-only: nothing), not the preview
			<PreviewModern
				src={placeholder}
				alt={""}
				aria-label={undefined}
				onClick={readOnly ? undefined : handleUpload}
				className={combineClassNames([
					classes?.previewModern,
					"CcImageSelector-placeholder",
				])}
			/>
		);
		return (
			<>
				{previewDialog}
				<Frame
					label={props.label}
					smallLabel={props.smallLabel}
					required={props.required}
					dirty={props.dirty}
					error={props.error}
					warning={props.warning}
					className={frameClassName}
				>
					<RootModern
						container
						spacing={0}
						sx={{
							flexDirection: "column",
							alignContent: "flex-start",
							alignItems: "stretch",
							justifyContent: "center",
						}}
						wrap={"nowrap"}
						className={combineClassNames([
							classes?.rootModern,
							readOnly && "CcImageSelector-readOnly",
						])}
						onDrop={handleDrop}
						onDragOver={handleDragOver}
					>
						{!props.readOnly && (
							<ChangeEventHelper
								type={"file"}
								accept={"image/*"}
								ref={fileRef}
								onChange={handleFileChange}
								className={classes?.changeEventHelper}
							/>
						)}
						<ImageWrapper
							size={"grow"}
							key={"image"}
							className={classes?.imgWrapper}
							onBlur={props.onBlur}
							data-name={props.name}
						>
							{value || placeholder ? (
								readOnly ? (
									// nothing uploads: no drag and drop hint and no upload buttons
									modernPicture
								) : (
									<>
										<Tooltip
											title={
												props.uploadLabel ??
												t("standalone.file-upload.upload-modern-dnd") ??
												""
											}
										>
											{modernPicture}
										</Tooltip>
										<ModernUploadControlsWrapper container spacing={1}>
											<Grid>
												<Tooltip
													title={t("standalone.file-upload.upload-modern-btn")}
												>
													<ModernUploadControlUpload
														ref={modernImageUploadRef}
														onClick={handleUpload}
													>
														<UploadIcon />
													</ModernUploadControlUpload>
												</Tooltip>
											</Grid>
											{captureEnabled && (
												<Grid>
													<Tooltip
														title={t(
															"standalone.file-upload.upload-modern-btn-capture.image",
														)}
													>
														<ModernUploadControlUpload
															onClick={handleUploadCapture}
														>
															<CameraIcon />
														</ModernUploadControlUpload>
													</Tooltip>
												</Grid>
											)}
										</ModernUploadControlsWrapper>
									</>
								)
							) : readOnly ? (
								<ModernNoImageLabel className={classes?.modernNoImageLabel}>
									{t("standalone.file-upload.no-image")}
								</ModernNoImageLabel>
							) : (
								<ModernFullHeightBox
									sx={{ px: 2 }}
									className={classes?.modernFullHeightBox}
								>
									<ModernFullHeightGrid
										container
										onClick={handleUpload}
										sx={{ flexDirection: "column" }}
										spacing={0}
										className={classes?.modernFullHeightGrid}
									>
										<Grid
											container
											sx={{
												flexDirection: "column",
												justifyContent: "space-around",
											}}
											wrap={"nowrap"}
											size="grow"
										>
											<Grid>
												{/* no click handler of its own: its click, by mouse or by
												Enter and Space, reaches the field's, which opens the picker */}
												<ModernUploadButton
													ref={setModernUploadButton}
													type={"button"}
													name={props.name}
													className={classes?.modernUploadButton}
												>
													{modernUploadLabel}
												</ModernUploadButton>
											</Grid>
										</Grid>
										<Grid>
											<Grid
												container
												wrap={"nowrap"}
												spacing={0}
												sx={{ justifyContent: "space-between" }}
											>
												<Grid>
													<ModernFormatsLabel
														className={classes?.modernFormatsLabel}
													>
														{props.formatsLabel ??
															t("standalone.file-upload.formats-modern") ??
															""}
													</ModernFormatsLabel>
												</Grid>
												<Grid>
													<ModernFormatIcon
														className={classes?.modernFormatIcon}
													/>
												</Grid>
											</Grid>
										</Grid>
									</ModernFullHeightGrid>
								</ModernFullHeightBox>
							)}
						</ImageWrapper>
					</RootModern>
				</Frame>
			</>
		);
	} else if (variant === "profile_picture") {
		const image = value ? (
			<PfpImage src={src} className={classes?.pfpImg} alt={props.label} />
		) : placeholder ? (
			// stands in for the missing picture: assistive technology skips it
			<PfpImage src={placeholder} className={classes?.pfpImg} alt={""} />
		) : (
			<PfpImagePlaceholder className={classes?.pfpImgPlaceholder} />
		);

		const pfpButtonLabel = captureEnabled
			? t("standalone.file-upload.upload-capture.image")
			: t("standalone.file-upload.upload");

		return (
			<PfpRoot
				onDrop={handleDrop}
				onDragOver={handleDragOver}
				className={combineClassNames([className, classes?.pfpRoot])}
			>
				<ChangeEventHelper
					type={"file"}
					accept={"image/*"}
					ref={fileRef}
					onChange={handleFileChange}
					className={classes?.changeEventHelper}
				/>
				<PfpIconButton
					disabled={props.readOnly}
					name={props.name}
					onClick={captureEnabled ? handleUploadCapture : handleUpload}
					onBlur={props.onBlur}
					className={classes?.pfpIconBtn}
					size="large"
					aria-label={
						props.dirty
							? `${pfpButtonLabel} ${t("standalone.uikit.field-state.dirty")}`
							: pfpButtonLabel
					}
				>
					{image}
					{props.dirty && (
						// the button's name says it, so the dot comes without its own text
						<PfpDirtyMarker text={false} className={classes?.pfpDirtyMarker} />
					)}
				</PfpIconButton>
			</PfpRoot>
		);
	} else {
		throw new Error("Unknown variant");
	}
};

export default React.memo(ImageSelector);
