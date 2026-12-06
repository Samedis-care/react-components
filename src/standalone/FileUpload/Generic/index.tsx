import React, {
	ForwardedRef,
	RefAttributes,
	useCallback,
	useEffect,
	useImperativeHandle,
	useRef,
} from "react";
import {
	Box,
	Button,
	FormHelperText,
	styled,
	Tooltip,
	Typography,
	Grid,
} from "@mui/material";
import useCCThemeProps from "../../../utils/internal/useCCThemeProps";
import { AttachFile } from "@mui/icons-material";
import FilePreview, { FileChangeState, getFileIconOrDefault } from "./File";
import { FileSelectorError } from "./Errors";
import processImage, { IDownscaleProps } from "../../../utils/processImage";
import GroupBox, { GroupBoxHTMLProps } from "../../GroupBox";
import useGroupBoxClassName from "../../GroupBox/useGroupBoxClassName";
import useCCTranslations from "../../../utils/useCCTranslations";
import isTouchDevice from "../../../utils/isTouchDevice";
import combineClassNames from "../../../utils/combineClassNames";
import getFileExt from "../../../utils/getFileExt";
import formatFileSize from "../../../utils/formatFileSize";
import useCurrentLocale from "../../../utils/useCurrentLocale";
import matchMime from "../../../utils/matchMime";
import useDropZone from "../../../utils/useDropZone";
import useRefState from "../../../utils/useRefState";
import { isImageLoadError } from "../../../utils/ImageLoadError";
import { captureError } from "../../../framework/ErrorReporting";
import useFileActionButtonFocus from "./useFileActionButtonFocus";

export interface FileUploadProps {
	/**
	 * The HTML name attribute on the upload button
	 * @remarks classic: the Upload button; modern: the button around the call to action.
	 *          Unset means none.
	 */
	name?: string;
	/**
	 * Maximum amount of files allowed
	 * @remarks Counts every listed file that is not removed, except one with
	 *          `excludeFromLimits`. A selection (pick, drop or `addFile`) with more files
	 *          than slots are free is refused as a whole (`files.selector.too-many`). The
	 *          free slots are counted on the list as it is when the selection is added,
	 *          after its images are processed, so selections added at the same time
	 *          cannot share a slot. A restore that would list more files than this is
	 *          refused as well (`files.selector.limit-reached`), counted after the files
	 *          it replaces (see `allowDuplicates`).
	 */
	maxFiles?: number;
	/**
	 * Smallest size a picked file may have, in bytes
	 * @remarks Checked against what is uploaded: the processed image where the control
	 *          makes one (`FileData.preview`, see `convertImagesTo`,
	 *          `imageDownscaleOptions` and `previewImages`), otherwise the file. A
	 *          selection with a smaller file is refused as a whole
	 *          (`files.size.too-small`). Unset means no minimum.
	 */
	minFileSize?: number;
	/**
	 * Largest size a picked file may have, in bytes
	 * @remarks Checked like `minFileSize`, so a photo counts at its processed size. A
	 *          selection with a larger file is refused as a whole
	 *          (`files.size.too-large`). Unset means no maximum.
	 */
	maxFileSize?: number;
	/**
	 * Largest size all listed files may have together, in bytes
	 * @remarks Counts every listed file that is not removed, except one with
	 *          `excludeFromLimits`: a picked one at its upload size (see `minFileSize`),
	 *          any other at its `FileMeta.size`, which counts as 0 bytes where it is
	 *          unset. A selection that would go over the limit is refused as a whole
	 *          (`files.selector.too-large`), and so is a restore. Unset means no maximum.
	 */
	maxTotalFileSize?: number;
	/**
	 * Filter for allowed mime types and file extensions (see <input accept="VALUE">)
	 */
	accept?: string;
	/**
	 * Custom label for accepted file formats ("File formats:" prefix is prepended)
	 */
	acceptLabel?: string;
	/**
	 * Optional resolution restrictions for images
	 */
	imageDownscaleOptions?: IDownscaleProps;
	/**
	 * Optional mime type to convert images to
	 */
	convertImagesTo?: string;
	/**
	 * Properties for preview
	 * @remarks The size in px of each file's icon or image preview (FileProps.size),
	 *          required, no default. A file icon is scaled to a square of this size, an
	 *          image preview is this high. In the classic variant it is also the width of
	 *          a file, and the name is truncated to it.
	 */
	previewSize: number;
	/**
	 * The label type of the box
	 */
	smallLabel?: boolean;
	/**
	 * Should we show images instead of file icons?
	 */
	previewImages?: boolean;
	/**
	 * Should file duplicates be allowed? If not files with the same file name will be replaced
	 * @remarks The replaced file is removed as the remove button removes it: one that exists
	 *          on the server stays listed with `delete` set. A file with `preventDelete` is
	 *          not replaced, and the new one is listed next to it.
	 *
	 *          A restored file replaces the files of its name in the same way, so
	 *          restoring a file that a pick replaced takes that pick out of the list again.
	 */
	allowDuplicates?: boolean;
	/**
	 * Called if an error occurred. Should provide feedback to the user
	 * @param err The error that occurred
	 * @param message A localized, human readable message
	 */
	handleError: (err: FileSelectorError, message: string) => void;
	/**
	 * Currently displayed files (for controlled input. for uncontrolled use defaultFiles)
	 */
	files?: FileData<FileMeta>[];
	/**
	 * Already selected files (for loading existing data)
	 */
	defaultFiles?: FileData<FileMeta>[];
	/**
	 * Called on file selection update
	 * @param files The newly selected files
	 */
	onChange?: (files: FileData[]) => void;
	/**
	 * Callback for delete confirmation, asked before a file is removed with its remove button
	 * @param file The file that the user wants to remove
	 * @returns Should the file be removed?
	 * @remarks The file stays if it returns false, and if it throws or rejects, which is
	 *          reported. A file replaced by picking one of the same name is not asked about.
	 */
	onDelete?: (file: FileData) => Promise<boolean> | boolean;
	/**
	 * Called instead of the built-in restore when a pending removal is undone
	 * @remarks The built-in restore just clears the `delete` flag, which is all that is
	 *          needed while the removal is only a flag on the file. Where it has already
	 *          been handed to a connector queue, only the owner of that queue can undo
	 *          it, so that owner takes the callback.
	 *
	 *          The control checks the restore first, as it does without the callback: a
	 *          restore it refuses (see `maxFiles`, `maxTotalFileSize`) is reported to
	 *          `handleError` and not passed on. Where the restored file replaces files of
	 *          its name (see `allowDuplicates`), `onChange` reports the list without them
	 *          before the callback is called.
	 */
	onRestoreFile?: (file: FileData) => void;
	/**
	 * onBlur event handler
	 * @remarks Called when the upload button (see `name`) loses focus
	 */
	onBlur?: React.FocusEventHandler<HTMLElement>;
	/**
	 * Custom label for the upload files button
	 * @remarks classic: the Upload button's text, "Upload" by default; modern: the call to
	 *          action, "Drag & drop file here or click for an upload dialog" by default.
	 *          It is the button's accessible name in both.
	 */
	uploadLabel?: string;
	/**
	 * Makes the file upload control read only
	 */
	readOnly?: boolean;
	/**
	 * The label of the component
	 */
	label?: string;
	/**
	 * Does the value differ from the server-side value?
	 * @remarks Marks the frame with GroupBox's `dirty`: a dot after the label (after the
	 *          asterisk of a required field), and "(modified)" in the frame's name. Set by
	 *          the form engine from `RenderParams.dirty`.
	 */
	dirty?: boolean;
	/**
	 * Is a file required?
	 * @remarks Marks the frame with GroupBox's `required`: an asterisk after the label,
	 *          and "Required" at the start of the frame's description. Display only: it
	 *          neither validates nor stops a pick or a removal. Set by the form engine
	 *          from `RenderParams.visibility.required`. A custom variant gets it as well.
	 * @default false
	 */
	required?: boolean;
	/**
	 * Is the field in error?
	 * @remarks Draws the frame and its label in the error colour, with GroupBox's
	 *          `error`, as an outlined MUI field in error. A colour only: show the
	 *          message as text too, below the frame, and tie it to the frame with
	 *          `slotProps.root["aria-describedby"]`. Set by the form engine while the
	 *          field has an error message. A custom variant gets it as well.
	 * @default false
	 */
	error?: boolean;
	/**
	 * Is there a warning on the field?
	 * @remarks Draws the frame and its label in the warning colour, with GroupBox's
	 *          `warning`, and yields to `error` where both are set. Like `error`, a
	 *          colour only: show the warning as text too, below the frame. Set by the
	 *          form engine while the field has a warning message. A custom variant gets
	 *          it as well.
	 * @default false
	 */
	warning?: boolean;
	/**
	 * Is the field busy, e.g. writing its changes?
	 * @remarks Sets `aria-busy` on the field. While it is false, the `aria-busy` of
	 *          `slotProps.root` applies. A custom variant gets it as well.
	 * @default false
	 */
	busy?: boolean;
	/**
	 * Props for the parts of the control
	 * @remarks A custom variant gets them as well.
	 */
	slotProps?: {
		/**
		 * HTML attributes for the field's frame (`GroupBox`), e.g. `aria-describedby` for an
		 * error shown next to it
		 * @remarks `className` is added to the frame's own, and like `className` replaces
		 *          the class of the theme's `CcGroupBox` `defaultProps`.
		 */
		root?: GroupBoxHTMLProps;
	};
	/**
	 * CSS class to apply to root, the frame's `<fieldset>`
	 * @remarks Without a class here (also none from the theme's `CcFileUpload`
	 *          `defaultProps`) or in `slotProps.root.className`, the frame gets the
	 *          `className` of the theme's `CcGroupBox` `defaultProps`, as a GroupBox
	 *          without a `className` does. A class in either replaces it, as a
	 *          `className` replaces a GroupBox's default. `classes.root` is added in
	 *          either case.
	 */
	className?: string;
	/**
	 * Custom CSS classes for styling
	 */
	classes?: Partial<Record<FileUploadClassKey, string>>;
	/**
	 * Variant (design) to use
	 * @default classic
	 * @remarks When using 'modern' preview size should be set to 24
	 */
	variant?: "classic" | "modern" | React.ComponentType<FileUploadRendererProps>;
}

export interface FileUploadRendererProps extends Omit<
	FileUploadProps,
	"variant" | "onChange" | "defaultFiles" | "files"
> {
	/**
	 * Drag over event handler for drop zone
	 */
	handleDragOver: React.DragEventHandler;
	/**
	 * Drop handler for drop zone
	 */
	handleDrop: React.DragEventHandler;
	/**
	 * Dragging flag to display "drop here" styles
	 * @remarks true while files are dragged anywhere over the page, not only over the drop
	 *          zone; dragged text, links and images from the page don't count
	 */
	dragging: boolean;
	/**
	 * Open the upload dialog
	 */
	handleUpload: (capture?: FileCaptureConfig) => void;
	/**
	 * Get remaining uploadable file count (maxFiles - currentFiles).
	 * @remarks Only call when maxFiles is specified!
	 */
	getRemainingFileCount: () => number;
	/**
	 * onChange handler for file input
	 * @remarks Adds the picked files as a pick in the built-in variants does, and clears the
	 *          input (`value = ""`) right away, so that picking the same file again fires a
	 *          change event too. The input's `files` are empty afterwards.
	 */
	handleFileChange: React.ChangeEventHandler<HTMLInputElement>;
	/**
	 * ref for file input
	 */
	inputRef: React.MutableRefObject<HTMLInputElement | null>;
	/**
	 * The current files
	 * @remarks Key each file's element by something that stays with the file while files
	 *          before it leave the list: its record id, or its name and how many files of
	 *          that name come before it, as the built-in variants do. A key by position
	 *          builds the files after a removed one anew, which takes the keyboard focus
	 *          off their remove buttons (see useFileActionButtonFocus).
	 */
	files: FileData[];
	/**
	 * Remove a file
	 * @param file The file to remove
	 * @remarks A picked file leaves the list, and its remove button with it. The built-in
	 *          variants then move keyboard focus to the next file's remove or restore
	 *          button, after the last file to the previous one, and once no file's button
	 *          is left to the upload control. A custom variant gets the same with
	 *          useFileActionButtonFocus, whose refs it passes to its FilePreviews as
	 *          `actionButtonRef`.
	 */
	removeFile: (file: FileData) => void;
	/**
	 * Undo a pending removal
	 * @param file The file to restore
	 * @remarks Replaces the files of its name unless `allowDuplicates` is set, and is
	 *          refused through `handleError` where the list would break `maxFiles` or
	 *          `maxTotalFileSize`, as a pick is.
	 */
	restoreFile: (file: FileData) => void;
}

export interface FileMeta {
	/**
	 * The file name
	 */
	name: string;
	/**
	 * The file mime type
	 */
	type: string;
	/**
	 * The download link for the file
	 * @remarks A URL, or the file itself while it is only held locally (e.g. a file whose
	 *          upload is queued)
	 *
	 *          A click on the file opens it in a new tab without access to the app window.
	 *          Only http(s), blob and data URLs, and URLs relative to the page, are
	 *          opened; a link with any other scheme (e.g. `javascript:`) is shown as no
	 *          link.
	 */
	downloadLink?: string | Blob;
	/**
	 * The file size in bytes, if known
	 * @remarks Counts towards `FileUploadProps.maxTotalFileSize`, where a file without it
	 *          counts as 0 bytes
	 */
	size?: number;
}

export interface FileData<T = File | FileMeta> {
	/**
	 * The file from the file upload
	 */
	file: T;
	/**
	 * Prevent the file from getting deleted
	 */
	preventDelete?: boolean;
	/**
	 * Leave the file out of `maxFiles` and `maxTotalFileSize`
	 * @remarks For a file that is listed but not part of what the limits are about, like
	 *          CrudFileUpload's `additionalFiles`.
	 */
	excludeFromLimits?: boolean;
	/**
	 * The file can be uploaded? (has it been selected by the user?)
	 * If canBeUploaded is true T is File, otherwise T is FileMeta
	 */
	canBeUploaded?: boolean;
	/**
	 * The processed image, if present: should be uploaded instead of file.
	 * @remarks A URL for a file from the server, a Blob for an image the user picked
	 */
	preview?: string | Blob;
	/**
	 * Set to true if the file should be deleted from the server, only true if canBeUploaded is false
	 */
	delete?: boolean;
	/**
	 * The file's pending change relative to the server, for display
	 * @remarks Leave it unset and the control derives the state from the flags above,
	 *          which is all a plain FileUpload needs: a picked file has `canBeUploaded`,
	 *          a file marked for removal has `delete`.
	 *
	 *          It exists for CrudFileUpload, where handing an upload to the connector
	 *          destroys that signal on purpose: the picked File is replaced by the
	 *          `deserialize`d backend representation, so it is no longer a Blob and must
	 *          not keep `canBeUploaded` or it would upload twice. With a LazyConnector the
	 *          upload is only queued, so it then looks exactly like a file that was
	 *          always on the server. A queued removal keeps `delete`.
	 */
	changeState?: FileChangeState;
}

/**
 * The file's pending change relative to the server side state
 * @param file The file
 * @remarks An explicit changeState wins: only whoever queued the operation can know it.
 *          Otherwise it follows from the flags the control maintains itself — a file the
 *          user picked is not on the server yet, a marked one is still on it.
 */
const getChangeState = (file: FileData): FileChangeState | undefined =>
	file.changeState ??
	(file.delete ? "removed" : file.canBeUploaded ? "added" : undefined);

/**
 * Removes files from the list as the user's remove does
 * @param files The list
 * @param isRemoved Selects the files to remove
 * @remarks A file that exists on the server is only marked, so that the removal can be
 *          undone and so that the submit knows to delete it. A file the user just picked
 *          has nothing to delete server side, so it goes.
 */
const removeFiles = (
	files: FileData[],
	isRemoved: (file: FileData) => boolean,
): FileData[] =>
	files.flatMap((file) =>
		!isRemoved(file)
			? [file]
			: "downloadLink" in file.file
				? [{ ...file, delete: true }]
				: [],
	);

/**
 * React keys for the listed files that stay with their files while other files leave
 * @param files The list
 * @returns A key per file: its name, and how many files of that name come before it
 * @remarks A key by position changes for every file after one that leaves, which builds
 *          their FilePreview anew and takes the keyboard focus off a remove button there.
 *          CrudFileUpload with a LazyConnector drops a removed queued upload a render
 *          after its button went, when the focus is on the next file's button already
 *          (see useFileActionButtonFocus).
 */
const getFileKeys = (files: FileData[]): string[] => {
	const seen = new Map<string, number>();
	return files.map((data) => {
		const name = data?.file.name ?? "";
		const before = seen.get(name) ?? 0;
		seen.set(name, before + 1);
		return `${before}:${name}`;
	});
};

/**
 * The size of what a file uploads, in bytes
 * @param file The file
 * @remarks A picked file uploads its processed image if the control made one. Any other
 *          file has the size it was listed with, if it was listed with one.
 */
const getUploadSize = (file: FileData): number =>
	file.file instanceof Blob
		? (file.preview instanceof Blob ? file.preview : file.file).size
		: (file.file.size ?? 0);

/**
 * The number of files that count towards maxFiles: those not removed and not excluded
 * @param files The list
 */
const countLimitedFiles = (files: FileData[]): number =>
	files.filter((file) => !file.delete && !file.excludeFromLimits).length;

/**
 * The size of all files that are not removed, in bytes
 * @param files The list
 */
const getTotalSize = (files: FileData[]): number =>
	files.reduce(
		(total, file) =>
			file.delete || file.excludeFromLimits
				? total
				: total + getUploadSize(file),
		0,
	);

export interface FileUploadDispatch {
	/**
	 * Add the given file as if the user selected it
	 * @param file The file
	 */
	addFile: (file: File) => Promise<void>;
	/**
	 * Open the upload dialog
	 */
	openUploadDialog: (capture?: FileCaptureConfig) => void;
}

export interface FileCaptureConfig {
	type: "image" | "audio" | "video";
	source: "user" | "environment";
}

const StyledGroupBox = styled(GroupBox, { name: "CcFileUpload", slot: "root" })(
	{},
);
/**
 * The drop zone of both built-in variants, with a border in the primary colour while
 * files are dragged over the page (`Mui-active`)
 */
const Dropzone = styled(Grid, { name: "CcFileUpload", slot: "dropzone" })(
	({ theme }) => ({
		"&.Mui-active": {
			border: `2px solid ${theme.palette.primary.main}`,
		},
	}),
);

const FormatTextModern = styled(Typography, {
	name: "CcFileUpload",
	slot: "formatTextModern",
})(({ theme }) => ({
	color: theme.palette.action.disabled,
}));

const FormatIconsModern = styled(Grid, {
	name: "CcFileUpload",
	slot: "formatIconsModern",
})(({ theme }) => ({
	color: theme.palette.action.disabled,
}));

export const FileInput: React.ComponentType<
	React.InputHTMLAttributes<HTMLInputElement> &
		React.RefAttributes<HTMLInputElement>
> = styled("input", {
	name: "CcFileUpload",
	slot: "fileInput",
})({
	display: "none",
});

const FormatText = styled(FormHelperText, {
	name: "CcFileUpload",
	slot: "formatText",
})({
	textAlign: "right",
});

/**
 * The modern variant's upload control: a button around its call to action that looks
 * like the text, with an outline on keyboard focus
 */
const ModernUploadButton = styled("button", {
	name: "CcFileUpload",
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

const ModernUploadLabel = styled("span", {
	name: "CcFileUpload",
	slot: "modernUploadLabel",
})(({ theme }) => ({
	textAlign: "center",
	color: theme.palette.action.disabled,
	display: "block",
	width: "100%",
	"&.CcFileUpload-modernUploadLabel-empty": theme.typography.h5,
}));

export type FileUploadClassKey =
	| "root"
	| "dropzone"
	| "formatTextModern"
	| "formatIconsModern"
	| "fileInput"
	| "formatText"
	| "modernUploadButton"
	| "modernUploadLabel";

const FileUpload = (
	inProps: FileUploadProps & RefAttributes<FileUploadDispatch>,
	ref: ForwardedRef<FileUploadDispatch>,
): React.ReactElement => {
	const props = useCCThemeProps({ props: inProps, name: "CcFileUpload" });
	const {
		name,
		convertImagesTo,
		imageDownscaleOptions,
		previewImages,
		previewSize,
		maxFiles,
		minFileSize,
		maxFileSize,
		maxTotalFileSize,
		handleError,
		accept,
		acceptLabel,
		onChange,
		onDelete,
		onRestoreFile,
		label,
		dirty,
		required,
		error,
		warning,
		busy,
		slotProps,
		smallLabel,
		readOnly,
		onBlur,
		uploadLabel,
		allowDuplicates,
		className,
		classes,
	} = props;
	const variant = props.variant ?? "classic";
	const loadInitialFiles = () =>
		(props.files || props.defaultFiles || []).map((meta) => ({
			canBeUploaded: false,
			delete: false,
			...meta,
		}));
	const {
		state: files,
		get: getFiles,
		set: setFiles,
	} = useRefState<FileData[]>(loadInitialFiles);
	const inputRef = useRef<HTMLInputElement | null>(null);
	const { t } = useCCTranslations();
	const locale = useCurrentLocale();
	const frameClassName = useGroupBoxClassName(
		className,
		slotProps?.root?.className,
	);

	const getRemainingFileCount = useCallback(() => {
		if (!maxFiles)
			throw new Error("max files isn't set, this function shouldn't be called");

		return maxFiles - countLimitedFiles(files);
	}, [maxFiles, files]);

	const processFiles = useCallback(
		async (files: FileList | File[]) => {
			const processImages = !!(
				convertImagesTo ||
				imageDownscaleOptions ||
				previewImages
			);

			// counted on the list as it is now, not as the render that made this function
			// saw it: the caller may keep the ref's handle across calls, and other files may
			// be added while this selection's images are processed
			const refuseIfTooMany = (): boolean => {
				if (
					!maxFiles ||
					files.length <= maxFiles - countLimitedFiles(getFiles())
				)
					return false;
				handleError(
					"files.selector.too-many",
					t("standalone.file-upload.error.too-many"),
				);
				return true;
			};

			if (refuseIfTooMany()) return;

			const newFiles: FileData<File>[] = [];
			for (let i = 0; i < files.length; i++) {
				let file = files[i];

				// fix for mobile safari image capture. name is always image.jpg
				if (!allowDuplicates && isTouchDevice() && file.name === "image.jpg") {
					file = new File(
						[file],
						`image-${new Date()
							.toISOString()
							.replace(/[:.T]/g, "-")
							.replace(/Z/g, "")}.jpg`,
						{
							type: file.type,
							lastModified: file.lastModified,
						},
					);
				}

				const isImage = file.type.startsWith("image/");
				if (isImage && processImages) {
					let preview: File;
					try {
						preview = await processImage(
							file,
							convertImagesTo,
							imageDownscaleOptions,
						);
					} catch (e) {
						// the image couldn't be read or the browser couldn't decode it (HEIC, TIFF, corrupt
						// file). abort the whole selection, a partial upload would be confusing.
						const err = e instanceof Error ? e : new Error(String(e));
						captureError(err, { source: "FileUpload.processFiles" });
						const loadFailed = isImageLoadError(err);
						handleError(
							loadFailed
								? "files.image.load-failed"
								: "files.image.process-failed",
							t(
								loadFailed
									? "standalone.file-upload.error.image-load-failed"
									: "standalone.file-upload.error.image-process-failed",
							),
						);
						return;
					}
					newFiles.push({
						file,
						preview,
						canBeUploaded: true,
						delete: false,
					});
				} else {
					newFiles.push({ file, canBeUploaded: true, delete: false });
				}
			}

			if (accept) {
				const allowedTypes = accept.split(",").map((type) => type.trim());
				const allowedFileExt = allowedTypes
					.filter((type) => type.startsWith("."))
					.map((type) => type.substring(1).toLowerCase());
				const allowedMimes = allowedTypes.filter((type) => type.includes("/"));

				if (
					newFiles.find(
						(file) =>
							!allowedMimes
								.map((allowed) => matchMime(allowed, file.file.type))
								.includes(true) &&
							!allowedFileExt.includes(
								getFileExt(file.file.name).toLowerCase(),
							),
					)
				) {
					handleError(
						"files.type.invalid",
						t("standalone.file-upload.error.invalid-type"),
					);
					return;
				}
			}

			if (minFileSize !== undefined) {
				const tooSmall = newFiles.find(
					(file) => getUploadSize(file) < minFileSize,
				);
				if (tooSmall) {
					handleError(
						"files.size.too-small",
						t("standalone.file-upload.error.too-small", {
							NAME: tooSmall.file.name,
							SIZE: formatFileSize(minFileSize, locale),
						}),
					);
					return;
				}
			}
			if (maxFileSize !== undefined) {
				const tooLarge = newFiles.find(
					(file) => getUploadSize(file) > maxFileSize,
				);
				if (tooLarge) {
					handleError(
						"files.size.too-large",
						t("standalone.file-upload.error.too-large", {
							NAME: tooLarge.file.name,
							SIZE: formatFileSize(maxFileSize, locale),
						}),
					);
					return;
				}
			}

			// again, as files added while the images above were processed took slots too
			if (refuseIfTooMany()) return;

			const newNames = new Set(newFiles.map((newFile) => newFile.file.name));
			const addNewFiles = (prev: FileData[]): FileData[] => [
				...(allowDuplicates
					? prev
					: // a file of the same name is replaced, which is a removal like any
						// other: one on the server stays listed for the submit to delete. One
						// that cannot be removed is not replaced.
						removeFiles(
							prev,
							(file) => !file.preventDelete && newNames.has(file.file.name),
						)),
				...newFiles,
			];

			// on the list as it would be, so a file that replaces another counts once
			if (
				maxTotalFileSize !== undefined &&
				getTotalSize(addNewFiles(getFiles())) > maxTotalFileSize
			) {
				handleError(
					"files.selector.too-large",
					t("standalone.file-upload.error.total-too-large", {
						SIZE: formatFileSize(maxTotalFileSize, locale),
					}),
				);
				return;
			}

			setFiles((prev) => {
				const newValue = addNewFiles(prev);
				if (onChange) onChange(newValue);
				return newValue;
			});
		},
		[
			accept,
			allowDuplicates,
			convertImagesTo,
			getFiles,
			handleError,
			imageDownscaleOptions,
			locale,
			maxFileSize,
			maxFiles,
			maxTotalFileSize,
			minFileSize,
			onChange,
			previewImages,
			setFiles,
			t,
		],
	);
	const handleUpload = useCallback(
		(capture?: FileCaptureConfig) => {
			const elem = inputRef.current;

			if (!elem) return;

			const prevAccept = elem.accept;
			const prevCapture = elem.capture;
			if (capture) {
				elem.accept = capture.type + "/*";
				elem.capture = capture.source;
			}

			if (maxFiles) {
				// the list as it is now, also for a handle kept from an earlier render
				if (maxFiles - countLimitedFiles(getFiles()) === 0) {
					handleError(
						"files.selector.limit-reached",
						t("standalone.file-upload.error.limit-reached"),
					);
					return;
				}
			}

			elem.click();

			if (capture) {
				if (prevCapture) elem.capture = prevCapture;
				else elem.removeAttribute("capture");
				if (prevAccept) elem.accept = prevAccept;
				else elem.removeAttribute("accept");
			}
		},
		[maxFiles, getFiles, handleError, t],
	);

	const handleFileChange = useCallback(
		async (evt: React.ChangeEvent<HTMLInputElement>) => {
			const input = evt.currentTarget;
			if (!input.files) return;
			// a copy, because clearing the input can empty its FileList
			const files = Array.from(input.files);
			// cleared on every pick, also a refused one: browsers fire no change event for
			// a selection equal to the input's current one, so picking the same file again
			// would do nothing
			input.value = "";
			return processFiles(files);
		},
		[processFiles],
	);

	// A removal that waits for onDelete applies to the field as it is by then: it may have
	// been unmounted, made read-only or been given a new handler meanwhile.
	const afterConfirmRef = useRef({ mounted: false, readOnly, onChange });
	afterConfirmRef.current.readOnly = readOnly;
	afterConfirmRef.current.onChange = onChange;
	useEffect(() => {
		const afterConfirm = afterConfirmRef.current;
		afterConfirm.mounted = true;
		return () => {
			afterConfirm.mounted = false;
		};
	}, []);

	const removeFile = useCallback(
		(file: FileData) => {
			if (!onDelete) {
				setFiles((prev) => {
					const newValue = removeFiles(prev, (f) => f === file);
					if (onChange) onChange(newValue);
					return newValue;
				});
				return;
			}
			void (async () => {
				let confirmed: boolean;
				try {
					confirmed = await onDelete(file);
				} catch (e) {
					captureError(e, { source: "FileUpload.onDelete" });
					confirmed = false;
				}
				const afterConfirm = afterConfirmRef.current;
				if (!confirmed || !afterConfirm.mounted || afterConfirm.readOnly)
					return;
				// by what it holds, not by identity: files passed in again meanwhile are
				// listed as new entries
				const isRemoved = (f: FileData) =>
					f.file === file.file && !f.delete && !f.preventDelete;
				if (!getFiles().some(isRemoved)) return;
				setFiles((prev) => {
					const newValue = removeFiles(prev, isRemoved);
					afterConfirm.onChange?.(newValue);
					return newValue;
				});
			})();
		},
		[getFiles, onChange, onDelete, setFiles],
	);

	// A restore brings a file back as a pick adds one: it replaces the files of its name,
	// which undoes the pick that replaced it, and it is refused where the list it makes
	// would break maxFiles or maxTotalFileSize.
	const restoreFile = useCallback(
		(file: FileData) => {
			const prev = getFiles();
			const isNamesake = (f: FileData) =>
				!allowDuplicates &&
				f !== file &&
				!f.delete &&
				!f.preventDelete &&
				f.file.name === file.file.name;
			const withoutNamesakes = prev.some(isNamesake)
				? removeFiles(prev, isNamesake)
				: prev;
			const restored = withoutNamesakes.map((f) =>
				f === file ? { ...f, delete: false } : f,
			);
			if (maxFiles && countLimitedFiles(restored) > maxFiles) {
				handleError(
					"files.selector.limit-reached",
					t("standalone.file-upload.error.limit-reached"),
				);
				return;
			}
			if (
				maxTotalFileSize !== undefined &&
				getTotalSize(restored) > maxTotalFileSize
			) {
				handleError(
					"files.selector.too-large",
					t("standalone.file-upload.error.total-too-large", {
						SIZE: formatFileSize(maxTotalFileSize, locale),
					}),
				);
				return;
			}
			// the owner restores the file itself, after the change that drops its namesakes
			const newValue = onRestoreFile ? withoutNamesakes : restored;
			if (newValue !== prev) {
				setFiles(newValue);
				onChange?.(newValue);
			}
			onRestoreFile?.(file);
		},
		[
			allowDuplicates,
			getFiles,
			handleError,
			locale,
			maxFiles,
			maxTotalFileSize,
			onChange,
			onRestoreFile,
			setFiles,
			t,
		],
	);

	// Keyboard focus on a file's remove or restore button that goes away, as it does when a
	// removed pick leaves the list, moves on to another file's button, or else to the
	// upload control, instead of falling to the page. Unused by a custom variant, which
	// calls the hook itself.
	const uploadControlRef = useRef<HTMLButtonElement | null>(null);
	const getActionButtonRef = useFileActionButtonFocus(uploadControlRef);
	const { handleDrop, handleDragOver, dragging } = useDropZone(
		readOnly ? undefined : processFiles,
	);

	// update files if necessary
	useEffect(() => {
		setFiles(loadInitialFiles);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [props.files]);

	useImperativeHandle<FileUploadDispatch, FileUploadDispatch>(ref, () => ({
		addFile: (file) => {
			return processFiles([file]);
		},
		openUploadDialog: handleUpload,
	}));

	if (typeof variant !== "string") {
		return React.createElement(variant, {
			...props,
			handleDragOver,
			handleDrop,
			dragging,
			handleUpload,
			getRemainingFileCount,
			// eslint-disable-next-line @typescript-eslint/no-misused-promises
			handleFileChange,
			inputRef,
			files,
			removeFile,
			restoreFile,
		});
	}
	const fileKeys = getFileKeys(files);
	if (variant === "classic") {
		return (
			<StyledGroupBox
				{...slotProps?.root}
				aria-busy={busy || slotProps?.root?.["aria-busy"]}
				label={label}
				smallLabel={smallLabel}
				required={required}
				dirty={dirty}
				error={error}
				warning={warning}
				className={combineClassNames([frameClassName, classes?.root])}
			>
				<Dropzone
					container
					spacing={2}
					sx={{ alignContent: "space-between" }}
					onDragOver={handleDragOver}
					onDrop={handleDrop}
					className={combineClassNames([
						"components-care-dropzone",
						classes?.dropzone,
						dragging && "Mui-active",
					])}
				>
					{!readOnly && (
						<Grid key={"upload"} size="grow">
							<Button
								startIcon={<AttachFile />}
								variant={"contained"}
								color={"primary"}
								onClick={() => handleUpload()}
								name={name}
								onBlur={onBlur}
								ref={uploadControlRef}
							>
								{uploadLabel || t("standalone.file-upload.upload")}
							</Button>
							<FileInput
								type={"file"}
								accept={accept || undefined}
								multiple={maxFiles ? getRemainingFileCount() > 1 : true}
								onChange={handleFileChange}
								className={classes?.fileInput}
								ref={inputRef}
							/>
						</Grid>
					)}
					<Grid key={"files"} size={12}>
						<Grid
							container
							spacing={2}
							sx={{ alignContent: "flex-start", alignItems: "flex-start" }}
						>
							{files.map(
								(data: FileData, index) =>
									data && (
										<FilePreview
											name={data.file.name}
											mimeType={data.file.type}
											downloadLink={
												"downloadLink" in data.file
													? data.file.downloadLink
													: undefined
											}
											key={fileKeys[index]}
											size={previewSize}
											preview={previewImages ? data.preview : undefined}
											disabled={data.delete || false}
											changeState={getChangeState(data)}
											onRemove={
												readOnly || data.preventDelete
													? undefined
													: () => removeFile(data)
											}
											onRestore={
												readOnly || data.preventDelete
													? undefined
													: () => restoreFile(data)
											}
											actionButtonRef={getActionButtonRef(index)}
											variant={"box"}
										/>
									),
							)}
							{readOnly && files.length === 0 && (
								<Grid>
									<Typography>
										{t("standalone.file-upload.no-files")}
									</Typography>
								</Grid>
							)}
						</Grid>
					</Grid>
					{!readOnly && (
						<Grid key={"info"} size={12}>
							<FormatText className={classes?.formatText}>
								({t("standalone.file-upload.formats")}:{" "}
								{acceptLabel ||
									accept ||
									t("standalone.file-upload.format.any")}
								)
							</FormatText>
						</Grid>
					)}
				</Dropzone>
			</StyledGroupBox>
		);
	} else if (variant === "modern") {
		const acceptFiles = accept ? accept.split(",") : [];
		return (
			<StyledGroupBox
				{...slotProps?.root}
				aria-busy={busy || slotProps?.root?.["aria-busy"]}
				label={label}
				smallLabel={smallLabel}
				required={required}
				dirty={dirty}
				error={error}
				warning={warning}
				className={combineClassNames([frameClassName, classes?.root])}
			>
				<Dropzone
					container
					spacing={2}
					sx={{ alignContent: "space-between" }}
					onDragOver={handleDragOver}
					onDrop={handleDrop}
					onClick={() => handleUpload()}
					className={combineClassNames([
						classes?.dropzone,
						"components-care-dropzone",
						dragging && "Mui-active",
					])}
				>
					{!readOnly && (
						<Grid key={"upload"} size="grow">
							{/* no click handler of its own: its click, by mouse or by Enter and
							    Space, reaches the drop zone's, which opens the picker */}
							<ModernUploadButton
								ref={uploadControlRef}
								type={"button"}
								name={name}
								onBlur={onBlur}
								className={classes?.modernUploadButton}
							>
								<ModernUploadLabel
									className={combineClassNames([
										classes?.modernUploadLabel,
										files.length === 0 &&
											"CcFileUpload-modernUploadLabel-empty",
									])}
								>
									{uploadLabel || t("standalone.file-upload.upload-modern")}
								</ModernUploadLabel>
							</ModernUploadButton>
							<FileInput
								type={"file"}
								accept={accept || undefined}
								multiple={maxFiles ? getRemainingFileCount() > 1 : true}
								onChange={handleFileChange}
								className={classes?.fileInput}
								ref={inputRef}
							/>
						</Grid>
					)}
					{files.length > 0 && (
						<Grid key={"files"} size={12}>
							<Box sx={{ mx: 1 }}>
								<Grid
									container
									spacing={1}
									sx={{ alignContent: "flex-start", alignItems: "flex-start" }}
								>
									{files.map(
										(data: FileData, index) =>
											data && (
												<FilePreview
													name={data.file.name}
													mimeType={data.file.type}
													downloadLink={
														"downloadLink" in data.file
															? data.file.downloadLink
															: undefined
													}
													key={fileKeys[index]}
													size={previewSize}
													preview={previewImages ? data.preview : undefined}
													disabled={data.delete || false}
													changeState={getChangeState(data)}
													onRemove={
														readOnly || data.preventDelete
															? undefined
															: () => removeFile(data)
													}
													onRestore={
														readOnly || data.preventDelete
															? undefined
															: () => restoreFile(data)
													}
													actionButtonRef={getActionButtonRef(index)}
													variant={"list"}
												/>
											),
									)}
								</Grid>
							</Box>
						</Grid>
					)}
					{readOnly && files.length === 0 && (
						<Grid key={"no-files"} size={12}>
							<Typography>{t("standalone.file-upload.no-files")}</Typography>
						</Grid>
					)}
					{!readOnly && (
						<Grid key={"info"} container wrap={"nowrap"} spacing={1} size={12}>
							<Grid size="grow">
								<FormatTextModern
									align={"right"}
									className={classes?.formatTextModern}
								>
									{t("standalone.file-upload.formats-modern")}{" "}
									{acceptFiles.length == 0 &&
										t("standalone.file-upload.format.any")}
								</FormatTextModern>
							</Grid>
							{acceptFiles.map((entry, idx) => (
								<FormatIconsModern
									className={classes?.formatIconsModern}
									key={idx.toString(16)}
								>
									<Tooltip title={acceptLabel || accept || ""}>
										<span>
											{React.createElement(getFileIconOrDefault(entry, entry))}
										</span>
									</Tooltip>
								</FormatIconsModern>
							))}
						</Grid>
					)}
				</Dropzone>
			</StyledGroupBox>
		);
	} else {
		throw new Error("Invalid variant prop passed");
	}
};

export default React.forwardRef(FileUpload);
