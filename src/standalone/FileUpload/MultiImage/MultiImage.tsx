import React, {
	useCallback,
	useContext,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import ImageBox, { ImageBoxProps } from "./ImageBox";
import GroupBox, { GroupBoxHTMLProps } from "../../GroupBox";
import useGroupBoxClassName from "../../GroupBox/useGroupBoxClassName";
import {
	ButtonBase,
	Dialog,
	DialogContent,
	dialogContentClasses,
	DialogTitle,
	Grid,
	IconButton,
	Link,
	styled,
	Typography,
} from "@mui/material";
import useCCThemeProps from "../../../utils/internal/useCCThemeProps";
import { Close as CloseIcon } from "@mui/icons-material";
import processImage, { IDownscaleProps } from "../../../utils/processImage";
import ImageDialogEntry, { ImageDialogEntryProps } from "./ImageDialogEntry";
import useCCTranslations from "../../../utils/useCCTranslations";
import ImageDots from "./ImageDots";
import combineClassNames from "../../../utils/combineClassNames";
import getCanImageCapture from "../../../utils/getCanImageCapture";
import useImageError, { ImageErrorHandler } from "../useImageError";
import useFileActionButtonFocus from "../Generic/useFileActionButtonFocus";
import { DialogContext } from "../../../framework/DialogContextProvider";
import { showErrorDialog } from "../../../non-standalone/Dialog/Utils";

export interface MultiImageImage {
	/**
	 * A unique identifier for the image: a removal or replacement finds its image by it
	 */
	id: string;
	/**
	 * The image: its URL (or data URI), or the image the user picked
	 */
	image: string | Blob;
	/**
	 * The file name of the image
	 */
	name: string;
	/**
	 * Is the image readonly? Disables delete and replace functionality
	 */
	readOnly?: boolean;
	/**
	 * Leave the image out of `maxImages`
	 * @remarks For an image that is listed but not part of what the limit is about, like
	 *          CrudMultiImage's `additionalImages`.
	 */
	excludeFromLimits?: boolean;
}

/**
 * Derives the new images from the current ones. Used between MultiImage and its edit dialog
 * entries.
 * @param images The images as they are when the change is applied
 * @returns The new images, or `images` itself when nothing changes (nothing is reported then)
 */
export type MultiImageManipulationCallback = (
	images: MultiImageImage[],
) => MultiImageImage[];
export type MultiImageProcessFile = (file: File) => Promise<File>;

export interface MultiImageProps {
	/**
	 * The label of the control: the title of the frame around it, and part of the edit
	 * dialog's title, which reads "<label>: edit images" (only "Edit images" for an empty
	 * label: null, undefined, a boolean or "")
	 */
	label: React.ReactNode;
	/**
	 * The name of this field
	 */
	name?: string;
	/**
	 * Fixed preview size
	 * @default 256
	 */
	previewSize?: number;
	/**
	 * URL of the graphic on the edit dialog's add tile: a button named "Add image" that opens
	 * the file picker, and adds the files dropped on it. Also shown on the page while there is
	 * no image and no placeholderImage.
	 */
	uploadImage: string;
	/**
	 * URL of the graphic on the edit dialog's camera tile: a button named "Take photo" that
	 * opens the camera, shown only when capture is set and the browser supports it
	 */
	captureImage: string;
	/**
	 * Placeholder image
	 * Shown in normal on page control if no image present.
	 * Defaults to uploadImage if not set
	 */
	placeholderImage?: string;
	/**
	 * The current images
	 * @remarks The first of them is the primary image while primary names none of them.
	 */
	images: MultiImageImage[];
	/**
	 * The ID of the primary image, or null for none
	 * @remarks While it is null or names no image in images, the first image is primary (none
	 *          without images), and is reported as the primary through onPrimaryChange, on
	 *          mount too. That repairs a stored reference whose image is gone, e.g. deleted
	 *          elsewhere: a backend that deletes an image may leave the reference empty or
	 *          pointing at it, and the owner stores the repaired one.
	 *
	 *          Except for the image the user just dropped on the page preview: it is primary
	 *          under its temporary ID (see MultiImageNewIdPrefix) while images do not list it
	 *          yet. An owner that lists an added image under another ID (e.g. the one it was
	 *          created with) passes the primary under that ID too, or null when it refused the
	 *          image; until then the first image is shown as primary.
	 */
	primary: string | null;
	/**
	 * Called with the whole new list after the user added, removed or replaced images
	 * @param name The name of this field
	 * @param newImages The images of the latest render with the change applied. A change
	 *                  that finishes later (a pick being processed, a removal waiting for
	 *                  onDelete) is applied to the images passed in by then, so changes that
	 *                  overlap keep each other.
	 */
	onChange?: (name: string | undefined, newImages: MultiImageImage[]) => void;
	/**
	 * Called with the new primary image's ID
	 * @param name The name of this field
	 * @param primary The new primary image ID, or null when there is no image
	 * @remarks Called when the user makes an image primary in the edit dialog, right after
	 *          onChange when the user drops files on the page preview (with the first of them,
	 *          under its temporary ID), and while primary is null or names no image in images
	 *          (see primary), with the first image's ID, or null when there is none. The
	 *          last is reported once for each primary and first image: not again on a render
	 *          that only passes a new handler, and not when primary already is that ID (an
	 *          empty field with primary null reports nothing).
	 */
	onPrimaryChange?: (name: string | undefined, primary: string | null) => void;
	/**
	 * Callback for delete confirmation
	 * @param image The image that the user wants to delete
	 * @returns Should the delete commence?
	 */
	onDelete?: (image: MultiImageImage) => Promise<boolean> | boolean;
	/**
	 * Called if one of the selected images couldn't be processed (e.g. an image format the browser
	 * can't decode, like HEIC), and when a selection is refused because the field would hold more
	 * than `maxImages` images (an Error named "CcMultiImageLimitError"). If unset an error dialog
	 * is shown instead.
	 * @remarks A refused selection is not reported to the error reporter.
	 */
	onError?: ImageErrorHandler;
	/**
	 * Custom edit label
	 */
	editLabel?: React.ReactNode;
	/**
	 * The maximum number of images. Unset or 0: no limit.
	 * @remarks Counts every image in `images` except one with `excludeFromLimits`. Below the
	 *          limit, the edit dialog shows its add and camera tiles, and the file picker
	 *          takes several files while more than one image may still be added. At the limit
	 *          the tiles are hidden. A pick or drop with more images than may still be added
	 *          is refused as a whole, through `onError` or an error dialog: "Too many files
	 *          selected", or "Maximum amount of allowed files reached" when none may be added.
	 *          The images are counted when the selection arrives and again once it is
	 *          processed, so selections that overlap cannot take the same place. An added
	 *          image counts from the moment it is reported through `onChange`, also while
	 *          the owner does not list it yet: until the next render with `busy` false (see
	 *          `busy`). More images passed in than the limit stay listed.
	 */
	maxImages?: number;
	/**
	 * Allow capture?
	 * @see https://developer.mozilla.org/en-US/docs/Web/HTML/Attributes/capture
	 */
	capture?: false | "user" | "environment";
	/**
	 * Is the control read-only?
	 */
	readOnly?: boolean;
	/**
	 * Is the field busy, e.g. writing its changes?
	 * @remarks Sets `aria-busy` on the field. While it is false, the `aria-busy` of
	 *          `slotProps.groupBox` applies.
	 *
	 *          While it is true, the images the user added since it was last false count
	 *          towards `maxImages`, whether `images` lists them yet or not. An owner that
	 *          lists an added image only once it has written it (as CrudMultiImage does
	 *          after its upload) sets `busy` from its `onChange` until then, so the field
	 *          cannot take more images than `maxImages` meanwhile.
	 * @default false
	 */
	busy?: boolean;
	/**
	 * Props for the parts of the control
	 */
	slotProps?: {
		/**
		 * HTML attributes for the field's frame (`GroupBox`), e.g. `aria-describedby` for an
		 * error shown next to it
		 * @remarks Without a `className` here, the frame gets the `className` of the theme's
		 *          `CcGroupBox` `defaultProps`, as a GroupBox without a `className` does; a
		 *          `className` here replaces it. MultiImage's own `className` goes to the
		 *          root around the frame and does not replace it.
		 */
		groupBox?: GroupBoxHTMLProps;
	};
	/**
	 * MimeType to convert the image to (e.g. image/png or image/jpg)
	 */
	convertImagesTo?: string;
	/**
	 * Settings to downscale an image
	 */
	downscale?: IDownscaleProps;
	/**
	 * Hide the rotate buttons of the full-screen previews
	 */
	disableRotation?: boolean;
	/**
	 * Additional dialog content (e.g. how-to-box), each element a tile after the images and
	 * the add tile, not an item of the images' list
	 */
	additionalDialogContent?: React.ReactNode[];
	/**
	 * Shown at the top of the edit dialog while that is open, e.g. the outcome of a change
	 * made in it: the modal dialog hides the rest of the page from assistive technology
	 * @remarks Memoize it, or every render of the owner renders MultiImage again.
	 */
	dialogMessage?: React.ReactNode;
	/**
	 * Called when the edit dialog opens, and when it closes: by the user, because the
	 * control became read-only, or because the control unmounts
	 * @param open Whether the dialog is open now
	 */
	onDialogOpenChange?: (open: boolean) => void;
	/**
	 * custom CSS class to apply to root
	 */
	className?: string;
	/**
	 * Custom CSS styles
	 */
	classes?: Partial<Record<MultiImageClassKey, string>>;
	/**
	 * Custom CSS styles (sub-components)
	 */
	subClasses?: {
		imageBox?: ImageBoxProps["classes"];
		imageDialogEntry?: ImageDialogEntryProps["classes"];
		imageDialogEntrySubClasses?: ImageDialogEntryProps["subClasses"];
	};
}

const Root = styled("div", {
	name: "CcMultiImage",
	slot: "root",
})({});

/**
 * The frame. It takes over the root's `max-height`, so that with a max-height on the root
 * the frame stops there and the picture shrinks to fit it.
 */
const Frame = styled(GroupBox)({
	maxHeight: "inherit",
});

const UploadInput = styled("input", {
	name: "CcMultiImage",
	slot: "uploadInput",
})({
	display: "none",
});

const RootContainer = styled(Grid, {
	name: "CcMultiImage",
	slot: "rootContainer",
})({
	height: "100%",
});

const ImageItem = styled(Grid, { name: "CcMultiImage", slot: "imageItem" })({
	height: "calc(100% - 1rem)",
});

/**
 * The edit dialog's title row: the title, then Close. The title is a heading of its own,
 * without Close in it, so the dialog is named by the title alone.
 */
const DialogTitleRow = styled("div", {
	name: "CcMultiImage",
	slot: "dialogTitleRow",
})(({ theme }) => ({
	display: "flex",
	// Close at the top beside a title of several lines
	alignItems: "flex-start",
	gap: theme.spacing(1),
	// the box of MUI's DialogTitle
	padding: "16px 24px",
	// MUI's DialogContent drops its top padding right after a DialogTitle; the title sits
	// inside this row, so the row carries that rule
	[`& + .${dialogContentClasses.root}:not(.${dialogContentClasses.dividers})`]:
		{
			paddingTop: 0,
		},
}));

/**
 * The edit dialog's title: MUI's DialogTitle, the h2 the dialog's aria-labelledby points
 * at. A long title wraps, and a word wider than the dialog breaks.
 */
const EditDialogTitle = styled(DialogTitle, {
	name: "CcMultiImage",
	slot: "dialogTitle",
})({
	flex: "1 1 auto",
	// a title of one line is centred beside Close
	alignSelf: "center",
	padding: 0,
	overflowWrap: "anywhere",
});

const EditLabel = styled(Typography, {
	name: "CcMultiImage",
	slot: "editLabel",
})({}) as typeof Typography;

const TileButton = styled(ButtonBase, {
	name: "CcMultiImage",
	slot: "tileButton",
})(({ theme }) => ({
	borderRadius: theme.shape.borderRadius,
	// a ring over the ImageBox inside: an outline of the button is painted under the ImageBox,
	// and one outside the button is cut off in the first row by the scrolling dialog content
	"&.Mui-focusVisible::after": {
		content: '""',
		position: "absolute",
		inset: 0,
		border: `2px solid ${theme.palette.primary.main}`,
		borderRadius: "inherit",
		pointerEvents: "none",
	},
})) as typeof ButtonBase;

/**
 * The edit dialog's images as a list (role list, the entries are its items), so a screen
 * reader says how many there are. It draws no box: the entries stay items of the dialog's
 * Grid container, and the add and camera tiles, which are not in the list, still follow the
 * last image in the same row.
 */
const DialogImageList = styled("div")({
	display: "contents",
});

/**
 * Slots of MultiImage (theme CcMultiImage): root (outer div), uploadInput (the hidden file
 * input), rootContainer (Grid container inside the frame), imageItem (Grid item of the page
 * preview), editLabel (the edit control), dialogTitleRow (the edit dialog's row of title and
 * Close), dialogTitle (the edit dialog's title, an h2), tileButton (the edit dialog's add and
 * camera tiles)
 */
export type MultiImageClassKey =
	| "root"
	| "uploadInput"
	| "rootContainer"
	| "imageItem"
	| "editLabel"
	| "dialogTitleRow"
	| "dialogTitle"
	| "tileButton";

/**
 * Stands for the label in the edit dialog's translated title, which is split at it: the
 * label is a ReactNode, and a translation interpolates text only
 */
const TITLE_LABEL_SLOT = "\u0000";

/**
 * Prefix of the id of an image the user added. The rest of the id is the time it was added
 * and a number, which keep it unique on the page.
 */
export const MultiImageNewIdPrefix = "MultiImage-New-";
// numbers the added images, so that two added in the same millisecond get different ids
let addedImageCount = 0;

/**
 * The name of the Error that onError gets for a selection refused because of maxImages
 */
const LIMIT_ERROR_NAME = "CcMultiImageLimitError";

/**
 * How many more images a field with these images may take: maxImages less the images that
 * count towards it (not excludeFromLimits) and the added images the owner does not list
 * yet, at least 0, or Infinity without a limit (maxImages unset or 0)
 */
const getFreeSlots = (
	images: MultiImageImage[],
	maxImages: number | undefined,
	unlisted: number,
): number =>
	maxImages
		? Math.max(
				maxImages -
					images.filter((img) => !img.excludeFromLimits).length -
					unlisted,
				0,
			)
		: Number.POSITIVE_INFINITY;

/**
 * A field of several images: the page shows one at a time (the primary one first) with
 * Previous and Next, and Edit opens a dialog to add, remove and replace images and to choose
 * the primary one. The dialog is titled and named after the field ("<label>: edit images"),
 * with Close beside the title. When a removal in that dialog takes the focused Remove button
 * away, the focus moves to the next image's Remove button, after the last image to the
 * previous one's, and once no Remove button is left to the add tile, else to Close. When an
 * added image fills the field (see maxImages) and the add or camera tile goes away with the
 * focus on it, the focus moves to Close.
 */
const MultiImage = (inProps: MultiImageProps) => {
	const props = useCCThemeProps({ props: inProps, name: "CcMultiImage" });
	const {
		label,
		name,
		editLabel,
		additionalDialogContent,
		dialogMessage,
		onDialogOpenChange,
		images,
		primary,
		placeholderImage,
		uploadImage,
		captureImage,
		readOnly,
		busy,
		slotProps,
		maxImages,
		capture,
		convertImagesTo,
		downscale,
		onChange,
		onPrimaryChange,
		subClasses,
		onDelete,
		onError,
		disableRotation,
		className,
		classes,
	} = props;
	const previewSize = props.previewSize ?? 256;
	const { t } = useCCTranslations();
	// "<label>: edit images", with the label as it is passed in; an empty label, which
	// renders nothing (as GroupBox draws no legend for it), leaves "Edit images"
	const editDialogTitle = useMemo((): React.ReactNode => {
		if (label == null || typeof label === "boolean" || label === "")
			return t("standalone.file-upload.multi-image.edit-dialog-title-unnamed");
		const [before, ...after] = t(
			"standalone.file-upload.multi-image.edit-dialog-title",
			{ LABEL: TITLE_LABEL_SLOT },
		).split(TITLE_LABEL_SLOT);
		// a translation without the placeholder is shown as it is
		if (after.length === 0) return before;
		return (
			<>
				{before}
				{label}
				{after.join("")}
			</>
		);
	}, [label, t]);
	const handleImageError = useImageError("MultiImage.processFiles", onError);
	// this is standalone, so the framework (and with it the error dialog) may be missing
	const dialogContext = useContext(DialogContext);
	const frameClassName = useGroupBoxClassName(slotProps?.groupBox?.className);

	const primaryImg = useMemo(
		(): MultiImageImage | undefined =>
			images.find((img) => img.id === primary) ?? images[0],
		[images, primary],
	);

	// images.indexOf(undefined) works and returns -1

	const getPrimaryImageIndex = () => images.indexOf(primaryImg!);

	// The temporary ID of the image last dropped on the page preview, which was reported as
	// the primary, until the owner lists it. An owner that writes a change before it passes
	// the images back holds that primary while it does not list the image yet.
	const [droppedPrimary, setDroppedPrimary] = useState<string | null>(null);
	if (
		droppedPrimary !== null &&
		images.some((img) => img.id === droppedPrimary)
	)
		setDroppedPrimary(null);

	const [dialogOpen, setDialogOpen] = useState(false);
	const [currentImage, setCurrentImage] = useState(getPrimaryImageIndex);
	const fileUpload = useRef<HTMLInputElement | null>(null);
	const closeButtonRef = useRef<HTMLButtonElement | null>(null);
	const addTileRef = useRef<HTMLDivElement | null>(null);

	const openDialog = useCallback((evt: React.MouseEvent) => {
		// the edit label is an anchor for looks and keyboard focus only. Letting
		// its href through navigates to "#", which pushes a history entry with a
		// null state and breaks every FrameworkHistory.block guard on the page.
		evt.preventDefault();
		setDialogOpen(true);
	}, []);
	const closeDialog = useCallback(() => {
		setDialogOpen(false);
	}, []);
	// read-only, the dialog is not rendered
	const dialogShown = dialogOpen && !readOnly;
	const onDialogOpenChangeRef = useRef(onDialogOpenChange);
	onDialogOpenChangeRef.current = onDialogOpenChange;
	useEffect(() => {
		if (!dialogShown) return;
		onDialogOpenChangeRef.current?.(true);
		return () => onDialogOpenChangeRef.current?.(false);
	}, [dialogShown]);

	// The number of images added that the owner may not list yet. An owner that lists an
	// added image only once it has written it (CrudMultiImage uploads it first) is busy until
	// then, and the images it passes lack it meanwhile, so it takes its place of maxImages
	// from the moment it is reported until a render in which the owner is not busy: by then
	// the owner lists it, or refused it.
	const [unlisted, setUnlisted] = useState(0);
	if (!busy && unlisted !== 0) setUnlisted(0);

	// how many more images may be added
	const freeSlots = useMemo(
		() => getFreeSlots(images, maxImages, unlisted),
		[maxImages, images, unlisted],
	);

	// the edit dialog's add and camera tiles are shown
	const showAddTiles = !readOnly && freeSlots > 0;
	// Set when the add or camera tile went away with the focus on it, as an added image
	// filled the field: the focus then moves to Close instead of falling to the page. React
	// detaches a ref before it removes the element, so the focus is still on it there.
	const tileLostFocus = useRef(false);
	const cameraTileRef = useRef<HTMLDivElement | null>(null);
	const [addTileRefCallback, cameraTileRefCallback] = useMemo(() => {
		const watchTile =
			(tileRef: React.RefObject<HTMLDivElement | null>) =>
			(elem: HTMLDivElement | null) => {
				const prev = tileRef.current;
				if (!elem && prev?.contains(prev.ownerDocument.activeElement))
					tileLostFocus.current = true;
				tileRef.current = elem;
			};
		return [watchTile(addTileRef), watchTile(cameraTileRef)];
	}, []);
	useLayoutEffect(() => {
		if (!tileLostFocus.current) return;
		tileLostFocus.current = false;
		const close = closeButtonRef.current;
		if (!close) return;
		// only take over focus that was lost with the tile, never move it away from elsewhere
		const active = close.ownerDocument.activeElement;
		if (active && active !== close.ownerDocument.body && active.isConnected)
			return;
		close.focus();
	});
	// The Remove button that goes away with its image while it has the focus hands it to the
	// next image's Remove button, after the last image to the previous one's, and once none
	// is left to the add tile, else Close: the rule of FileUpload's list of files
	const getRemoveButtonRef = useFileActionButtonFocus(
		showAddTiles ? addTileRef : closeButtonRef,
	);

	const startUpload = useCallback(() => {
		if (readOnly) return;
		if (!fileUpload.current) return;

		fileUpload.current.removeAttribute("capture");
		fileUpload.current.click();
	}, [readOnly]);

	const enableCapture = !!capture && getCanImageCapture();
	const startUploadCapture = useCallback(() => {
		if (readOnly) return;
		if (!fileUpload.current) return;

		if (capture) fileUpload.current.setAttribute("capture", capture);
		fileUpload.current.click();
	}, [readOnly, capture]);

	const processFile = useCallback(
		(file: File): Promise<File> =>
			processImage(file, convertImagesTo, downscale),
		[convertImagesTo, downscale],
	);

	const processFiles = useCallback(
		async (files: ArrayLike<File>): Promise<MultiImageImage[]> => {
			const fileArr = Array.from(files);
			return (await Promise.all(fileArr.map(processFile))).map(
				(img, index) => ({
					id: `${MultiImageNewIdPrefix}${new Date().getTime()}-${addedImageCount++}`,
					image: img,
					name: fileArr[index].name,
				}),
			);
		},
		[processFile],
	);

	// The props of the latest render. A change that finishes after an await (a pick being
	// processed, a delete confirmation) is applied to the images as they are by then and
	// reported to the handlers passed last, so changes that overlap keep each other.
	// unlisted also counts the images added since that render, for a selection that is
	// counted before the next one.
	const latest = useRef({
		name,
		images,
		maxImages,
		unlisted,
		onChange,
		onPrimaryChange,
		onError,
	});
	latest.current = {
		name,
		images,
		maxImages,
		unlisted,
		onChange,
		onPrimaryChange,
		onError,
	};

	// A primary that is null or names no listed image is repaired: the first image (null
	// without images) is reported in its place, for the owner to store. Not the image just
	// dropped on the page preview, which the owner has not listed yet. Reported when the
	// primary or the first image changes, to the handler passed last, so a new handler
	// alone reports nothing again.
	const repairedPrimary =
		primary !== null && primary === droppedPrimary
			? primary
			: (primaryImg?.id ?? null);
	const reportsPrimary = !!onPrimaryChange;
	useEffect(() => {
		if (repairedPrimary === primary) return;
		const current = latest.current;
		current.onPrimaryChange?.(current.name, repairedPrimary);
	}, [primary, repairedPrimary, reportsPrimary]);

	const manipulateImages = useCallback(
		(process: MultiImageManipulationCallback) => {
			const current = latest.current;
			if (!current.onChange) return;
			const newImages = process(current.images);
			// e.g. a replacement that finished after its image was removed
			if (newImages === current.images) return;
			current.onChange(current.name, newImages);
		},
		[],
	);

	// Refuses a selection of this many images when the field cannot take all of them (see
	// maxImages), counted on the images of the latest render and the added images the owner
	// does not list yet, and says so through onError or an error dialog. A refusal is the
	// user's input, not a fault, so it is not reported to the error reporter.
	const refuseIfTooMany = useCallback(
		(count: number): boolean => {
			const current = latest.current;
			const free = getFreeSlots(
				current.images,
				current.maxImages,
				current.unlisted,
			);
			if (count <= free) return false;
			const message = t(
				free === 0
					? "standalone.file-upload.error.limit-reached"
					: "standalone.file-upload.error.too-many",
			);
			const error = new Error(message);
			error.name = LIMIT_ERROR_NAME;
			if (current.onError) current.onError(error, message);
			else if (dialogContext) void showErrorDialog(dialogContext[0], message);
			// no way to reach the user, at least don't fail silently
			// eslint-disable-next-line no-console
			else console.warn(`[Components-Care] [MultiImage] ${message}`);
			return true;
		},
		[t, dialogContext],
	);

	// Processes a selection to add, or refuses it as a whole when it holds more images than
	// may still be added. Resolves to the processed images, or null when the selection was
	// refused or could not be processed.
	const processSelection = useCallback(
		async (files: ArrayLike<File>): Promise<MultiImageImage[] | null> => {
			if (refuseIfTooMany(files.length)) return null;
			try {
				return await processFiles(files);
			} catch (e) {
				// one of the images couldn't be read or the browser couldn't decode it
				handleImageError(e);
				return null;
			}
		},
		[processFiles, handleImageError, refuseIfTooMany],
	);

	// Adds processed images after the images, unless they no longer fit: images added while
	// they were processed took places too. Counted and added in one go, so selections
	// processed at the same time cannot take the same place. Returns whether they were
	// added (and reported through onChange).
	const addImages = useCallback(
		(newImages: MultiImageImage[]): boolean => {
			const current = latest.current;
			if (!current.onChange) return false;
			if (refuseIfTooMany(newImages.length)) return false;
			manipulateImages((images) => images.concat(newImages));
			// latest.current, not current: an owner that renders at once from onChange has
			// replaced it
			latest.current.unlisted += newImages.length;
			setUnlisted((prev) => prev + newImages.length);
			return true;
		},
		[manipulateImages, refuseIfTooMany],
	);

	const handleUploadViaDrop = useCallback(
		async (files: ArrayLike<File>) => {
			if (!latest.current.onChange) return;
			const newImages = await processSelection(files);
			if (newImages) addImages(newImages);
		},
		[processSelection, addImages],
	);

	const handlePreviewDrop = useCallback(
		async (files: FileList) => {
			if (!latest.current.onChange) return;
			if (files.length === 0) return;

			const newImages = await processSelection(files);
			if (!newImages || !addImages(newImages)) return;
			// reported right after onChange, before anything is awaited: an owner that
			// writes the change (CrudMultiImage) writes the image as the primary one
			const current = latest.current;
			if (!current.onPrimaryChange) return;
			setDroppedPrimary(newImages[0].id);
			current.onPrimaryChange(current.name, newImages[0].id);
		},
		[processSelection, addImages],
	);

	const handleUpload = useCallback(
		(evt: React.ChangeEvent<HTMLInputElement>) => {
			const input = evt.currentTarget;
			if (!input.files) return;
			// a copy, because clearing the input can empty its FileList
			const files = Array.from(input.files);
			// cleared on every pick, before anything is awaited: browsers fire no change event
			// for a selection equal to the input's current one, so picking the same photo again
			// (after removing it, after an error or a change the owner did not apply) would do
			// nothing
			input.value = "";
			void handleUploadViaDrop(files);
		},
		[handleUploadViaDrop],
	);

	useEffect(() => {
		if (currentImage >= images.length) {
			setCurrentImage(images.length - 1);
		}
	}, [currentImage, images]);
	useEffect(() => {
		setCurrentImage(getPrimaryImageIndex);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [getPrimaryImageIndex()]);

	const showPrevImage = useCallback(() => {
		setCurrentImage((prev) => (prev === 0 ? prev : prev - 1));
	}, []);
	const showNextImage = useCallback(() => {
		setCurrentImage((prev) => prev + 1);
	}, []);

	const changePrimary = useCallback(
		(id: string) => {
			if (!onPrimaryChange) return;
			onPrimaryChange(name, id);
		},
		[onPrimaryChange, name],
	);

	return (
		<Root className={combineClassNames([className, classes?.root])}>
			<Frame
				{...slotProps?.groupBox}
				aria-busy={busy || slotProps?.groupBox?.["aria-busy"]}
				label={label}
				className={frameClassName}
			>
				<RootContainer container spacing={1} className={classes?.rootContainer}>
					<ImageItem size={12} className={classes?.imageItem}>
						<ImageBox
							image={
								images[currentImage]?.image ?? placeholderImage ?? uploadImage
							}
							fileName={images[currentImage]?.name}
							onPrevImage={currentImage <= 0 ? undefined : showPrevImage}
							onNextImage={
								currentImage < images.length - 1 ? showNextImage : undefined
							}
							onFilesDropped={readOnly ? undefined : handlePreviewDrop}
							onClick={
								images[currentImage] ? undefined : readOnly ? null : startUpload
							}
							classes={subClasses?.imageBox}
							disableRotation={disableRotation}
							imageDots={{
								total: images.length,
								active: currentImage,
								setActive: setCurrentImage,
							}}
							disableBackground
						/>
					</ImageItem>
					<Grid
						container
						sx={{ alignContent: "space-between" }}
						wrap={"nowrap"}
						spacing={1}
						size={12}
					>
						<Grid size="grow">
							<ImageDots
								total={images.length}
								active={currentImage}
								setActive={setCurrentImage}
							/>
						</Grid>
						{!readOnly && (
							<Grid>
								<EditLabel
									component={Link}
									variant={"body2"}
									onClick={openDialog}
									href={"#"}
								>
									{editLabel ?? t("standalone.file-upload.multi-image.edit")}
								</EditLabel>
							</Grid>
						)}
					</Grid>
				</RootContainer>
			</Frame>
			<UploadInput
				type={"file"}
				multiple={freeSlots > 1}
				accept={"image/*"}
				capture={capture}
				ref={fileUpload}
				onChange={handleUpload}
				className={classes?.uploadInput}
			/>
			{!readOnly && (
				<>
					<Dialog
						open={dialogOpen}
						onClose={closeDialog}
						maxWidth={"lg"}
						fullWidth={!previewSize}
					>
						<DialogTitleRow className={classes?.dialogTitleRow}>
							<EditDialogTitle className={classes?.dialogTitle}>
								{editDialogTitle}
							</EditDialogTitle>
							<IconButton
								ref={closeButtonRef}
								onClick={closeDialog}
								size="large"
								aria-label={t("standalone.file-upload.close")}
							>
								<CloseIcon />
							</IconButton>
						</DialogTitleRow>
						<DialogContent>
							{dialogMessage}
							<Grid container spacing={2}>
								{images.length > 0 && (
									<DialogImageList role={"list"}>
										{images.map((img, i) => (
											<ImageDialogEntry
												img={img}
												previewSize={previewSize}
												isPrimary={img === primaryImg}
												processFile={processFile}
												onImageError={handleImageError}
												changeImages={manipulateImages}
												changePrimary={changePrimary}
												onDelete={onDelete}
												removeButtonRef={getRemoveButtonRef(i)}
												disableRotation={disableRotation}
												key={`img-${i}`}
												classes={subClasses?.imageDialogEntry}
												subClasses={subClasses?.imageDialogEntrySubClasses}
											/>
										))}
									</DialogImageList>
								)}
								{showAddTiles && (
									<>
										<Grid
											size={{
												xs: previewSize ? undefined : 12,
												md: previewSize ? undefined : 6,
												lg: previewSize ? undefined : 3,
											}}
										>
											<TileButton
												ref={addTileRefCallback}
												// it holds the ImageBox's divs
												component={"div"}
												onClick={startUpload}
												aria-label={t("standalone.file-upload.multi-image.add")}
												className={classes?.tileButton}
											>
												<ImageBox
													width={previewSize}
													height={previewSize}
													image={uploadImage}
													onClick={null}
													onFilesDropped={handleUploadViaDrop}
													classes={subClasses?.imageBox}
												/>
											</TileButton>
										</Grid>
										{enableCapture && (
											<Grid
												size={{
													xs: previewSize ? undefined : 12,
													md: previewSize ? undefined : 6,
													lg: previewSize ? undefined : 3,
												}}
											>
												<TileButton
													ref={cameraTileRefCallback}
													component={"div"}
													onClick={startUploadCapture}
													aria-label={t(
														"standalone.file-upload.upload-capture.image",
													)}
													className={classes?.tileButton}
												>
													<ImageBox
														width={previewSize}
														height={previewSize}
														image={captureImage}
														onClick={null}
														onFilesDropped={handleUploadViaDrop}
														classes={subClasses?.imageBox}
													/>
												</TileButton>
											</Grid>
										)}
									</>
								)}
								{additionalDialogContent?.map((elem, i) => (
									<Grid
										key={`add-${i}`}
										style={previewSize ? { width: previewSize } : undefined}
										size={{
											xs: previewSize ? undefined : 12,
											md: previewSize ? undefined : 6,
											lg: previewSize ? undefined : 3,
										}}
									>
										{elem}
									</Grid>
								))}
							</Grid>
						</DialogContent>
					</Dialog>
				</>
			)}
		</Root>
	);
};

export default React.memo(MultiImage);
