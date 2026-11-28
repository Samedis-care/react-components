import React, {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import ImageBox, { ImageBoxProps } from "./ImageBox";
import GroupBox, { GroupBoxHTMLProps } from "../../GroupBox";
import {
	ButtonBase,
	Dialog,
	DialogContent,
	DialogTitle,
	Grid,
	IconButton,
	Link,
	styled,
	Typography,
	useThemeProps,
} from "@mui/material";
import { Close as CloseIcon } from "@mui/icons-material";
import processImage, { IDownscaleProps } from "../../../utils/processImage";
import ImageDialogEntry, { ImageDialogEntryProps } from "./ImageDialogEntry";
import useCCTranslations from "../../../utils/useCCTranslations";
import ImageDots from "./ImageDots";
import combineClassNames from "../../../utils/combineClassNames";
import getCanImageCapture from "../../../utils/getCanImageCapture";
import useImageError, { ImageErrorHandler } from "../useImageError";
import useFileActionButtonFocus from "../Generic/useFileActionButtonFocus";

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
	 * The label of the control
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
	 * The first image is considered "primary" unless primary is set
	 */
	images: MultiImageImage[];
	/**
	 * The primary image ID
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
	 * Change event for primary image id
	 * @param name The name of this field
	 * @param primary The new primary image ID or null if no image is present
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
	 * can't decode, like HEIC). If unset an error dialog is shown instead.
	 */
	onError?: ImageErrorHandler;
	/**
	 * Custom edit label
	 */
	editLabel?: React.ReactNode;
	/**
	 * The max amount of images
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
 * preview), editLabel (the edit control), tileButton (the edit dialog's add and camera tiles)
 */
export type MultiImageClassKey =
	| "root"
	| "uploadInput"
	| "rootContainer"
	| "imageItem"
	| "editLabel"
	| "tileButton";

/**
 * Prefix of the id of an image the user added. The rest of the id is the time it was added
 * and a number, which keep it unique on the page.
 */
export const MultiImageNewIdPrefix = "MultiImage-New-";
// numbers the added images, so that two added in the same millisecond get different ids
let addedImageCount = 0;

/**
 * A field of several images: the page shows one at a time (the primary one first) with
 * Previous and Next, and Edit opens a dialog to add, remove and replace images and to choose
 * the primary one. When a removal in that dialog takes the focused Remove button away, the
 * focus moves to the next image's Remove button, after the last image to the previous one's,
 * and once no Remove button is left to the add tile, else to Close.
 */
const MultiImage = (inProps: MultiImageProps) => {
	const props = useThemeProps({ props: inProps, name: "CcMultiImage" });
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
	const handleImageError = useImageError("MultiImage.processFiles", onError);

	const primaryImg = useMemo(
		(): MultiImageImage | undefined =>
			images.find((img) => img.id === primary) ?? images[0],
		[images, primary],
	);

	// images.indexOf(undefined) works and returns -1

	const getPrimaryImageIndex = () => images.indexOf(primaryImg!);

	// update primary image ID if it becomes invalid
	useEffect(() => {
		if (!onPrimaryChange) return;
		if (!primaryImg) {
			onPrimaryChange(name, null);
			return;
		}
		if (primaryImg.id === primary) return;
		onPrimaryChange(name, primaryImg.id);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [onPrimaryChange, primary, primaryImg]);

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

	const remainingFiles = useMemo(
		() =>
			maxImages
				? Math.max(images.length - maxImages, 0)
				: Number.MAX_SAFE_INTEGER,
		[maxImages, images],
	);

	// the edit dialog's add and camera tiles are shown
	const showAddTiles = !readOnly && remainingFiles > 0;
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
	const latest = useRef({ name, images, onChange, onPrimaryChange });
	latest.current = { name, images, onChange, onPrimaryChange };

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

	const handleUploadViaDrop = useCallback(
		async (files: ArrayLike<File>) => {
			if (!latest.current.onChange) return;
			let newImages: MultiImageImage[];
			try {
				newImages = await processFiles(files);
			} catch (e) {
				// one of the images couldn't be read or the browser couldn't decode it
				handleImageError(e);
				return;
			}

			manipulateImages((current) => current.concat(newImages));
		},
		[processFiles, manipulateImages, handleImageError],
	);

	const handlePreviewDrop = useCallback(
		async (files: FileList) => {
			if (!latest.current.onChange) return;
			if (files.length === 0) return;

			let newImages: MultiImageImage[];
			try {
				newImages = await processFiles(files);
			} catch (e) {
				// one of the images couldn't be read or the browser couldn't decode it
				handleImageError(e);
				return;
			}
			manipulateImages((current) => current.concat(newImages));
			const current = latest.current;
			current.onPrimaryChange?.(current.name, newImages[0].id);
		},
		[processFiles, manipulateImages, handleImageError],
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
				multiple={remainingFiles > 1}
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
						<DialogTitle>
							<Grid container sx={{ justifyContent: "flex-end" }}>
								<Grid>
									<IconButton
										ref={closeButtonRef}
										onClick={closeDialog}
										size="large"
										aria-label={t("standalone.file-upload.close")}
									>
										<CloseIcon />
									</IconButton>
								</Grid>
							</Grid>
						</DialogTitle>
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
												ref={addTileRef}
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
