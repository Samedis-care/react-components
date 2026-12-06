import React, { useCallback, useId, useMemo } from "react";
import {
	Chip,
	CSSObject,
	Grid,
	IconButton,
	styled,
	SvgIconProps,
	Theme,
	Tooltip,
	Typography,
} from "@mui/material";
import useCCThemeProps from "../../../utils/internal/useCCThemeProps";
import {
	Cancel as CancelIconList,
	CancelOutlined as CancelIcon,
	InsertDriveFile as DefaultFileIcon,
	RestoreFromTrash as RestoreIconSvg,
} from "@mui/icons-material";
import {
	ArchiveFileIcon,
	AudioFileIcon,
	CodeFileIcon,
	CsvFileIcon,
	ExcelFileIcon,
	ImageFileIcon,
	PdfFileIcon,
	PowerPointFileIcon,
	TextFileIcon,
	VideoFileIcon,
	WordFileIcon,
} from "../FileIcons";
import dataToFile from "../../../utils/dataToFile";
import combineClassNames from "../../../utils/combineClassNames";
import getFileExt from "../../../utils/getFileExt";
import useObjectUrl from "../../../utils/useObjectUrl";
import useCCTranslations from "../../../utils/useCCTranslations";
import focusRing from "../../../utils/internal/focusRing";
import { captureError } from "../../../framework/ErrorReporting";

/**
 * A file's pending change relative to the server side state
 */
export type FileChangeState = "added" | "removed";

export interface FileProps {
	/**
	 * The file name, including extension
	 */
	name: string;
	/**
	 * Mime Type of the file
	 */
	mimeType: string;
	/**
	 * the file label
	 */
	label?: string;
	/**
	 * Optional callback for removing the file
	 * @remarks Called by the file's remove button, an IconButton named "Remove <name>" (see
	 *          actionButtonRef). The button is shown only with this callback, and not while
	 *          disabled or while the restore button is shown in its place.
	 */
	onRemove?: () => void;
	/**
	 * The file's pending change relative to the server, if any
	 * @remarks Shown as a text, "Added" or "Removed", in an outlined chip after the name
	 *          (in the box variant under it; the `changeState` slot), as MultiSelect marks
	 *          its entries: the text says it, not the colour, also to screen readers and
	 *          in forced-colors mode. The name, and in icon-only the icon when it opens
	 *          the file, is described by that text (`aria-describedby`).
	 *
	 *          The name is marked as well: green for a file the user added, struck through
	 *          for one they removed. Not the icon — in the list variants that is already
	 *          `palette.error.main` — and removal is not coloured at all, because red
	 *          reads as an error and this is a pending change, not a problem.
	 * @default undefined (no pending change: no chip, the name unmarked)
	 */
	changeState?: FileChangeState;
	/**
	 * Optional callback for undoing a pending removal
	 * @remarks Called by the file's restore button, an IconButton named "Restore <name>",
	 *          shown in place of the remove button while changeState is "removed". It is the
	 *          same button element: a remove or restore turns it into the other, and keyboard
	 *          focus stays on it.
	 */
	onRestore?: () => void;
	/**
	 * Ref to the file's remove or restore button
	 * @remarks Set while one of the two is shown, null otherwise. A list that removes the
	 *          file passes the ref from useFileActionButtonFocus here, which moves keyboard
	 *          focus on when the focused button goes away; FileUploadGeneric does so for its
	 *          built-in variants.
	 *
	 *          That ref follows the button by its position in the list, so the list's keys
	 *          must stay with their files while files before them leave: a record id, or
	 *          the name and how many files of that name come before it, never the
	 *          position. A key by position builds the next file's FilePreview anew when
	 *          a removed file leaves a render after its button (CrudFileUpload with a
	 *          LazyConnector), and the focus moves one file further.
	 */
	actionButtonRef?: React.Ref<HTMLButtonElement>;
	/**
	 * The size of the preview
	 * @remarks In px. A file icon is scaled to it, a square of this size like an MUI icon
	 *          with this `fontSize`; an image preview is this high, at its own aspect ratio.
	 *          In the box variant it is also the width of the file; in the others also the
	 *          line height of the name.
	 */
	size: number;
	/**
	 * The preview to show instead of the file icon: a URL, or an image the user picked
	 */
	preview?: string | Blob;
	/**
	 * Display grayed-out (marked as deleted)
	 * @remarks Greys out the icon or image preview (at half opacity) in every variant and
	 *          hides the remove button. The name stays as it is: a removed file's name is
	 *          marked through changeState.
	 */
	disabled: boolean;
	/**
	 * The download link to open if the file is clicked: a URL, or the file itself
	 * @remarks A Blob is opened through an object URL, revoked once the link changes or
	 *          the file unmounts
	 *
	 *          A data URI is opened through an object URL of the data it holds, base64 or
	 *          percent-encoded (`data:text/plain;charset=utf-8,h%C3%A9llo`), see
	 *          dataToFile; the URL is revoked once it has been opened (with onClick: once
	 *          onClick has resolved or rejected). A data URI that cannot be decoded (no
	 *          comma, invalid base64) is opened as it is, and reported through captureError
	 *          (source `File.downloadLink`, see configureErrorReporting).
	 *
	 *          The link is opened in a new tab that gets no access to the app window
	 *          (`noopener`) and no referrer. Only http(s), blob and data URLs, and URLs
	 *          relative to the page, count as a link. A link with any other scheme (e.g.
	 *          `javascript:`) is ignored: the file is shown as one without a link, nothing
	 *          opens and onClick is not called.
	 *
	 *          A file with a link is opened through one control: its name (in icon-only
	 *          its icon) is a link to the file (`<a href target="_blank">`), or a button
	 *          with onClick. It is a tab stop, named by name and activated with Enter, as
	 *          a click does. A click on the icon or the preview opens the file as well.
	 *          Without a link the name is plain text and nothing is focusable.
	 */
	downloadLink?: string | Blob;
	/**
	 * CSS class to apply to root element
	 */
	className?: string;
	/**
	 * Custom styles
	 */
	classes?: Partial<Record<FileClassKey, string>>;
	/**
	 * Display file as...
	 * - box: Box with label below
	 * - list: Full width list
	 * - compact-list: List with compact width, display inline block
	 * - icon only compact list - file name as tooltip, best used with read-only
	 */
	variant: "box" | "list" | "compact-list" | "icon-only";
	/**
	 * custom onClick handler
	 * @remarks Called instead of opening the link, only for a downloadLink that counts as
	 *          a link. The control that opens the file is then a button instead of a link
	 *          (see downloadLink).
	 *
	 *          A rejection (or a throw) is reported through captureError (source
	 *          `File.onClick`, see configureErrorReporting), not left unhandled.
	 * @param name The file name including extension
	 * @param url The file URL. For a Blob or data URI link an object URL, which stays
	 *            valid at least until the handler has resolved or rejected. A data URI that
	 *            cannot be decoded is passed as it is.
	 */
	onClick?: (name: string, url: string) => Promise<void> | void;
}

const CompactListWrapper = styled(Grid, {
	name: "CcFile",
	slot: "compactListWrapper",
})({
	maxWidth: "100%",
});

const IconContainer = styled(Grid, { name: "CcFile", slot: "iconContainer" })({
	position: "relative",
});

const ListEntryText = styled(Grid, { name: "CcFile", slot: "listEntryText" })({
	minWidth: 0,
	position: "relative",
});

/**
 * The remove or restore button of a file, around its icon slot (closeIcon, closeIconList,
 * removeIcon, restoreIconBox or restoreIcon). One button for both, so that it keeps
 * keyboard focus when a remove turns it into a restore and back.
 * @remarks As large as its icon, but at least 24 x 24 px (WCAG 2.5.8); the icon slots
 *          set the colour. In the box variant (`CcFile-actionButton-box`) it lies over
 *          the top left corner of the file icon.
 */
const ActionButton = styled(IconButton, {
	name: "CcFile",
	slot: "actionButton",
})(({ theme }) => ({
	padding: 0,
	minWidth: 24,
	minHeight: 24,
	// where the icon was without a button: at the top of its line, not in its middle
	verticalAlign: "top",
	"&.Mui-focusVisible": focusRing(theme, 2),
	"&.CcFile-actionButton-box": {
		position: "absolute",
	},
}));

const CloseIconList = styled(CancelIconList, {
	name: "CcFile",
	slot: "closeIconList",
})(({ theme }) => ({
	width: "auto",
	position: "static",
	color: theme.palette.action.active,
}));

const CloseIcon = styled(CancelIcon, {
	name: "CcFile",
	slot: "closeIcon",
})(({ theme }) => ({
	color: theme.palette.error.main,
}));

const RemoveIcon = styled(CancelIcon, {
	name: "CcFile",
	slot: "removeIcon",
})({});

/**
 * Makes the control that opens a file (a link, or a button with onClick, see
 * FileProps.downloadLink) look like the plain name or icon, and gives it an outline on
 * keyboard focus. On the plain `p` and `div` these declarations change nothing.
 */
const openControlStyles = (theme: Theme): CSSObject => ({
	display: "block",
	padding: 0,
	border: 0,
	background: "none",
	color: "inherit",
	textDecoration: "none",
	"&:focus-visible": {
		outline: `2px solid ${theme.palette.primary.main}`,
		outlineOffset: 2,
	},
});

const IconWrapperList = styled("div", {
	name: "CcFile",
	slot: "iconWrapperList",
})(({ theme }) => ({
	...openControlStyles(theme),
	height: "100%",
	width: "auto",
	color: theme.palette.error.main,
	"&.Mui-disabled": {
		opacity: 0.5,
	},
	"&.Mui-active": {
		cursor: "pointer",
	},
}));

/**
 * The icon or image preview of the box variant (iconWrapperList in the others)
 * @remarks Greyed out while the file is disabled (`Mui-disabled`), as iconWrapperList is.
 *          While a click on the icon or preview opens the file (`Mui-active`), that icon or
 *          preview shows the pointer cursor; the rest of the wrapper, which is as wide as
 *          the box, does not, since a click there opens nothing.
 */
const IconWrapper = styled("div", {
	name: "CcFile",
	slot: "iconWrapper",
})({
	width: "100%",
	height: "auto",
	marginTop: 16,
	objectFit: "contain",
	"&.Mui-disabled": {
		opacity: 0.5,
	},
	"&.Mui-active > *": {
		cursor: "pointer",
	},
});

/**
 * Marks a file as added or removed relative to the server side state
 * @remarks Applied to the file name rather than to the icon, see FileProps.changeState
 */
const changeStateStyles = (theme: Theme): CSSObject => ({
	'&[data-cc-change="added"]': {
		color: theme.palette.success.main,
	},
	'&[data-cc-change="removed"]': {
		textDecoration: "line-through",
	},
});

const StyledLabelList = styled(Typography, {
	name: "CcFile",
	slot: "listLabel",
})(({ theme }) => ({
	...openControlStyles(theme),
	position: "absolute",
	maxWidth: "100%",
	"&.Mui-active": {
		cursor: "pointer",
		"&:hover": {
			textDecoration: "underline",
		},
	},
	...changeStateStyles(theme),
})) as typeof Typography;

const StyledLabel = styled(Typography, {
	name: "CcFile",
	slot: "label",
})(({ theme }) => ({
	...openControlStyles(theme),
	// a button is only as wide as its text otherwise
	width: "100%",
	"&.Mui-active": {
		cursor: "pointer",
		"&:hover": {
			textDecoration: "underline",
		},
	},
	...changeStateStyles(theme),
})) as typeof Typography;

/**
 * The size of the preview (FileProps.size), in px, on the changeState slot of a row
 */
const SIZE_VAR = "--CcFile-size";

/**
 * The text of a file's pending change ("Added", "Removed"), see FileProps.changeState: an
 * outlined chip like MultiSelectEntry's `changeState`.
 * @remarks In a row it keeps its width, and its middle is on the middle of the name's line,
 *          the top `size` px of the row (the icon's line box makes the row taller). In the
 *          box variant (`CcFile-changeState-box`) it is centred under the name and at most
 *          as wide as the file.
 */
const ChangeState = styled(Chip, {
	name: "CcFile",
	slot: "changeState",
})({
	flexShrink: 0,
	alignSelf: "flex-start",
	position: "relative",
	top: `calc(var(${SIZE_VAR}) / 2)`,
	transform: "translateY(-50%)",
	"&.CcFile-changeState-box": {
		display: "flex",
		width: "fit-content",
		margin: "4px auto 0",
		top: 0,
		transform: "none",
	},
});

// the restore icon of the box variant and of every other variant, like the
// CloseIcon/CloseIconList pair
const RestoreIconBox = styled(RestoreIconSvg, {
	name: "CcFile",
	slot: "restoreIconBox",
})(({ theme }) => ({
	color: theme.palette.action.active,
}));

const RestoreIcon = styled(RestoreIconSvg, {
	name: "CcFile",
	slot: "restoreIcon",
})(({ theme }) => ({
	width: "auto",
	position: "static",
	color: theme.palette.action.active,
}));

export type FileClassKey =
	| "actionButton"
	| "compactListWrapper"
	| "iconContainer"
	| "listEntryText"
	| "closeIconList"
	| "closeIcon"
	| "removeIcon"
	| "iconWrapperList"
	| "iconWrapper"
	| "listLabel"
	| "label"
	| "changeState"
	| "restoreIcon"
	| "restoreIconBox";

/*
 * The extension (lower case, without dot) and MIME tables getFileType classifies by. Audio,
 * image and video MIME types are matched by their prefix instead. An extension or MIME
 * type belongs to one table only.
 */
export const ExcelFileExtensions = [
	"xlsx",
	"xlsm",
	"xlsb",
	"xltx",
	"xltm",
	"xlam",
	"xls",
	"xlt",
	"xlm",
];
export const ExcelMimeType = [
	"application/vnd.ms-excel",
	"application/vnd.ms-excel.addin.macroenabled.12",
	"application/vnd.ms-excel.sheet.binary.macroenabled.12",
	"application/vnd.ms-excel.sheet.macroenabled.12",
	"application/vnd.ms-excel.template.macroenabled.12",
	"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
	"application/vnd.openxmlformats-officedocument.spreadsheetml.template",
];

export const WordFileExtensions = [
	"doc",
	"dot",
	"docx",
	"docm",
	"dotx",
	"dotm",
	"docb",
];

export const WordMimeType = [
	"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
	"application/vnd.openxmlformats-officedocument.wordprocessingml.template",
	"application/msword",
	"application/vnd.ms-word.document.macroenabled.12",
	"application/vnd.ms-word.template.macroenabled.12",
];

export const PowerPointFileExtensions = [
	"ppt",
	"pot",
	"pps",
	"pptx",
	"pptm",
	"potx",
	"potm",
	"ppsx",
	"ppsm",
	"ppam",
	"sldx",
	"sldm",
];
export const PowerPointMimeType = [
	"application/vnd.ms-powerpoint",
	"application/vnd.ms-powerpoint.addin.macroenabled.12",
	"application/vnd.ms-powerpoint.presentation.macroenabled.12",
	"application/vnd.ms-powerpoint.slide.macroenabled.12",
	"application/vnd.ms-powerpoint.slideshow.macroenabled.12",
	"application/vnd.ms-powerpoint.template.macroenabled.12",
	"application/vnd.openxmlformats-officedocument.presentationml.presentation",
	"application/vnd.openxmlformats-officedocument.presentationml.slide",
	"application/vnd.openxmlformats-officedocument.presentationml.slideshow",
	"application/vnd.openxmlformats-officedocument.presentationml.template",
];

export const ArchiveFileExtensions = [
	"zip",
	"7z",
	"rar",
	"tar",
	"gz",
	"tgz",
	"bz2",
	"xz",
];
export const ArchiveMimeType = [
	"application/x-zip-compressed",
	"application/zip",
	"application/zip-compressed",
	"application/x-7z-compressed",
	"application/x-rar-compressed",
	"application/vnd.rar",
	"application/x-tar",
	"application/gzip",
	"application/x-gzip",
	"application/x-bzip2",
	"application/x-xz",
];
export const AudioFileExtensions = [
	"aac",
	"m4a",
	"mp3",
	"wav",
	"flac",
	"aif",
	"aiff",
	"wma",
	"ogg",
	"oga",
	"opus",
	"weba",
];
export const ImageFileExtensions = [
	"jpg",
	"jpeg",
	"png",
	"gif",
	"bmp",
	"svg",
	"webp",
	"avif",
	"tif",
	"tiff",
	"heic",
	"heif",
	"ico",
	"jfif",
];
export const CodeFileExtensions = [
	"js",
	"jsx",
	"ts",
	"tsx",
	"cs",
	"c",
	"cpp",
	"cxx",
	"h",
	"hpp",
	"py",
	"pyw",
	"rb",
	"html",
	"htm",
	"xml",
	"css",
	"scss",
	"php",
	"java",
	"sh",
	"sql",
	"json",
	"yaml",
	"yml",
	"mjs",
	"cjs",
];
export const CodeMimeType = [
	"text/javascript",
	"application/javascript",
	"text/css",
	"text/html",
	"application/xml",
	"text/xml",
	"application/json",
];
export const CsvFileExtensions = ["csv"];
export const TextFileExtensions = ["txt", "md", "log"];
export const TextFileMimeType = ["text/plain", "text/markdown"];
export const VideoFileExtensions = [
	"mp4",
	"m4v",
	"mov",
	"mkv",
	"avi",
	"wmv",
	"mpeg",
	"mpg",
	"ogv",
	"webm",
	"3gp",
	"3g2",
];

export const AudioMimeType = /^audio\//;
export const ImageMimeType = /^image\//;
export const VideoMimeType = /^video\//;
export const PdfFileExtensions = ["pdf"];
export const PdfMimeType = ["application/pdf"];
export const CsvMimeType = ["text/csv"];

export type FileType =
	| "archive"
	| "audio"
	| "code"
	| "csv"
	| "excel"
	| "image"
	| "pdf"
	| "power-point"
	| "text"
	| "video"
	| "word"
	| null;

export const getFileType = (
	fileName: string | null,
	mimeType: string | null,
): FileType => {
	if (mimeType && mimeType.includes("/")) {
		if (ArchiveMimeType.includes(mimeType)) return "archive";
		if (AudioMimeType.test(mimeType)) return "audio";
		if (CodeMimeType.includes(mimeType)) return "code";
		if (CsvMimeType.includes(mimeType)) return "csv";
		if (ExcelMimeType.includes(mimeType)) return "excel";
		if (ImageMimeType.test(mimeType)) return "image";
		if (PdfMimeType.includes(mimeType)) return "pdf";
		if (PowerPointMimeType.includes(mimeType)) return "power-point";
		if (TextFileMimeType.includes(mimeType)) return "text";
		if (VideoMimeType.test(mimeType)) return "video";
		if (WordMimeType.includes(mimeType)) return "word";
	}
	if (fileName) {
		const fileExt = getFileExt(fileName).toLowerCase();
		if (ArchiveFileExtensions.includes(fileExt)) return "archive";
		if (AudioFileExtensions.includes(fileExt)) return "audio";
		if (CodeFileExtensions.includes(fileExt)) return "code";
		if (CsvFileExtensions.includes(fileExt)) return "csv";
		if (ExcelFileExtensions.includes(fileExt)) return "excel";
		if (ImageFileExtensions.includes(fileExt)) return "image";
		if (PdfFileExtensions.includes(fileExt)) return "pdf";
		if (PowerPointFileExtensions.includes(fileExt)) return "power-point";
		if (TextFileExtensions.includes(fileExt)) return "text";
		if (VideoFileExtensions.includes(fileExt)) return "video";
		if (WordFileExtensions.includes(fileExt)) return "word";
	}
	return null;
};

export const getFileIcon = (
	fileName: string | null,
	mimeType: string | null,
): React.ComponentType<SvgIconProps> | null => {
	return getFileTypeIcon(getFileType(fileName, mimeType));
};

export const getFileTypeIcon = (
	type: FileType,
): React.ComponentType<SvgIconProps> | null => {
	switch (type) {
		case "archive":
			return ArchiveFileIcon;
		case "audio":
			return AudioFileIcon;
		case "code":
			return CodeFileIcon;
		case "csv":
			return CsvFileIcon;
		case "excel":
			return ExcelFileIcon;
		case "image":
			return ImageFileIcon;
		case "pdf":
			return PdfFileIcon;
		case "power-point":
			return PowerPointFileIcon;
		case "text":
			return TextFileIcon;
		case "video":
			return VideoFileIcon;
		case "word":
			return WordFileIcon;
		default:
			return null;
	}
};

export const getFileIconOrDefault = (
	fileName: string | null,
	mimeType: string | null,
): React.ComponentType<SvgIconProps> =>
	getFileIcon(fileName, mimeType) ?? DefaultFileIcon;

/**
 * The URL schemes a file's link may have. Any other (`javascript:`, `vbscript:`, …) does
 * not count as a link: opening it would run script with access to the app window.
 */
const LINK_PROTOCOLS = ["http:", "https:", "blob:", "data:"];

/**
 * The scheme of a file's link, if it counts as a link
 * @param url The link: absolute, or relative to the page
 * @returns The scheme as the browser reads it (lower case, with the colon, after leading
 *          spaces and control characters and with tabs and newlines removed), or null for
 *          no link, a link that cannot be parsed and a scheme not in LINK_PROTOCOLS
 */
const getLinkProtocol = (url: string | undefined): string | null => {
	if (!url) return null;
	let protocol: string;
	try {
		protocol = new URL(url, document.baseURI).protocol;
	} catch {
		return null;
	}
	return LINK_PROTOCOLS.includes(protocol) ? protocol : null;
};

/**
 * Opens a file's link in a new tab, without giving that tab access to the app window
 * (`window.opener`) and without sending a referrer
 * @param url A link getLinkProtocol accepted
 */
const openInNewTab = (url: string) => {
	window.open(url, "_blank", "noopener,noreferrer");
};

/**
 * One file of FileUploadGeneric: its icon or image preview, its name, the text of its
 * pending change, and its remove or restore button. The default export of this module,
 * imported as FilePreview by apps.
 * @remarks A file with a link is opened by keyboard through its name (in icon-only its
 *          icon), see FileProps.downloadLink. The remove and restore buttons are named
 *          after the file ("Remove contract.pdf"), see FileProps.onRemove and onRestore.
 *          A pending change is a text ("Added", "Removed") that describes the name, see
 *          FileProps.changeState.
 */
const File = (inProps: FileProps) => {
	const props = useCCThemeProps({ props: inProps, name: "CcFile" });
	const {
		name,
		downloadLink,
		variant,
		className,
		classes,
		onClick,
		changeState,
	} = props;
	const { t } = useCCTranslations();
	const changeStateId = useId();
	// what the name (icon-only: the icon that opens the file) is described by
	const describedBy = changeState ? changeStateId : undefined;
	const changeStateStyle = useMemo(
		() => ({ [SIZE_VAR]: `${props.size}px` }) as React.CSSProperties,
		[props.size],
	);
	// scales the file icon as an MUI icon's fontSize does: its box is 1em square
	const fileIconStyle = useMemo(() => ({ fontSize: props.size }), [props.size]);

	const FileIcon = getFileIconOrDefault(props.name, props.mimeType);
	const previewSrc = useObjectUrl(props.preview);
	const downloadUrl = useObjectUrl(downloadLink);
	const linkProtocol = useMemo(
		() => getLinkProtocol(downloadUrl),
		[downloadUrl],
	);
	const hasLink = linkProtocol != null;

	// never rejects: what fails is reported
	const openDownload = useCallback(async () => {
		if (!downloadUrl || !linkProtocol) return;
		// a data: link opens through an object URL: browsers open no data URL in a new tab
		let file: Blob | null = null;
		if (linkProtocol === "data:") {
			try {
				file = dataToFile(downloadUrl);
			} catch (err) {
				// opened as it is
				captureError(err, { source: "File.downloadLink" });
			}
		}
		const url = file ? URL.createObjectURL(file) : downloadUrl;
		try {
			if (onClick) await onClick(name, url);
			else openInNewTab(url);
		} catch (err) {
			captureError(err, { source: "File.onClick" });
		} finally {
			if (file) URL.revokeObjectURL(url);
		}
	}, [downloadUrl, linkProtocol, name, onClick]);

	// a click on the open control, also one by keyboard. openDownload opens the file, not
	// the browser: a data: link needs an object URL, and onClick replaces opening it.
	const handleOpen = useCallback(
		(evt: React.MouseEvent) => {
			evt.preventDefault();
			void openDownload();
		},
		[openDownload],
	);

	// what makes the name (icon-only: the icon) the control that opens the file
	const openControl = useMemo(
		() =>
			!hasLink
				? undefined
				: onClick
					? {
							component: "button" as const,
							props: { type: "button" as const, onClick: handleOpen },
						}
					: {
							component: "a" as const,
							props: {
								href: downloadUrl,
								target: "_blank",
								rel: "noopener noreferrer",
								onClick: handleOpen,
							},
						},
		[hasLink, onClick, handleOpen, downloadUrl],
	);

	const handleListClick = useCallback((evt: React.MouseEvent) => {
		evt.stopPropagation();
	}, []);

	const isList =
		variant === "list" || variant === "compact-list" || variant === "icon-only";
	const renderIcon = () => {
		const IconWrapperComp = isList ? IconWrapperList : IconWrapper;
		// icon-only shows no name, so its icon is the open control
		const control = variant === "icon-only" ? openControl : undefined;
		// elsewhere a click on the icon opens the file too, for the mouse only: the name
		// is the control
		const iconClick = hasLink && !control ? openDownload : undefined;
		return (
			<IconWrapperComp
				as={control?.component}
				{...control?.props}
				aria-describedby={control ? describedBy : undefined}
				className={combineClassNames([
					isList ? classes?.iconWrapperList : classes?.iconWrapper,
					props.disabled && "Mui-disabled",
					hasLink && "Mui-active",
				])}
			>
				{props.preview ? (
					<img
						src={previewSrc}
						alt={props.name}
						onClick={iconClick}
						style={{ height: props.size }}
					/>
				) : (
					<FileIcon onClick={iconClick} style={fileIconStyle} />
				)}
			</IconWrapperComp>
		);
	};

	const renderName = () => {
		const TypographyComp = variant === "list" ? StyledLabelList : StyledLabel;
		const nameProps = {
			align: isList ? "left" : "center",
			noWrap: true,
			className: combineClassNames([
				variant === "list" ? classes?.listLabel : classes?.label,
				hasLink && "Mui-active",
			]),
			"data-cc-change": changeState,
			"aria-describedby": describedBy,
			variant: "body2",
			style: isList
				? {
						lineHeight: `${props.size}px`,
					}
				: undefined,
			children: props.label ?? props.name,
		} as const;

		return (
			<Tooltip title={props.name}>
				{openControl ? (
					<TypographyComp
						{...nameProps}
						component={openControl.component}
						{...openControl.props}
					/>
				) : (
					<TypographyComp {...nameProps} />
				)}
			</Tooltip>
		);
	};

	// the pending change as a text, which the name is described by
	const changeStateChip = changeState && (
		<ChangeState
			id={changeStateId}
			size={"small"}
			variant={"outlined"}
			color={changeState === "added" ? "success" : "default"}
			label={t(`standalone.file-upload.change.${changeState}`)}
			className={combineClassNames([
				classes?.changeState,
				variant === "box" && "CcFile-changeState-box",
			])}
			style={changeStateStyle}
		/>
	);

	// a removed file offers a restore where it used to offer a remove, in the same button:
	// keyboard focus stays on it
	const restoring = changeState === "removed" && !!props.onRestore;
	const removing = !restoring && !!props.onRemove && !props.disabled;
	const actionLabel = restoring
		? t("standalone.file-upload.restore-file", { NAME: name })
		: t("standalone.file-upload.remove-file", { NAME: name });
	const actionIconStyle =
		variant === "list" ? { height: props.size } : undefined;
	const actionBtn = (restoring || removing) && (
		<Tooltip title={actionLabel}>
			<ActionButton
				ref={props.actionButtonRef}
				color={"inherit"}
				aria-label={actionLabel}
				onClick={restoring ? props.onRestore : props.onRemove}
				className={combineClassNames([
					classes?.actionButton,
					variant === "box" && "CcFile-actionButton-box",
				])}
			>
				{restoring ? (
					variant === "box" ? (
						<RestoreIconBox className={classes?.restoreIconBox} />
					) : (
						<RestoreIcon
							className={classes?.restoreIcon}
							style={actionIconStyle}
						/>
					)
				) : variant === "list" ? (
					<CloseIconList
						className={classes?.closeIconList}
						style={actionIconStyle}
					/>
				) : variant === "box" ? (
					<CloseIcon className={classes?.closeIcon} />
				) : (
					<RemoveIcon className={classes?.removeIcon} />
				)}
			</ActionButton>
		</Tooltip>
	);

	if (variant === "box") {
		return (
			<Grid className={className} style={{ width: props.size }}>
				<Grid container spacing={2}>
					<IconContainer size={12} className={classes?.iconContainer}>
						{actionBtn}
						{renderIcon()}
					</IconContainer>
					<Grid size={12}>
						{renderName()}
						{changeStateChip}
					</Grid>
				</Grid>
			</Grid>
		);
	} else if (variant === "list") {
		return (
			<Grid
				onClick={handleListClick}
				container
				spacing={2}
				sx={{ alignItems: "stretch" }}
				wrap={"nowrap"}
				className={className}
				size={12}
			>
				<Grid>{renderIcon()}</Grid>
				<ListEntryText size={"grow"} className={classes?.listEntryText}>
					{renderName()}
				</ListEntryText>
				{changeStateChip}
				{actionBtn && <Grid>{actionBtn}</Grid>}
			</Grid>
		);
	} else if (variant === "compact-list") {
		return (
			<CompactListWrapper
				onClick={handleListClick}
				className={combineClassNames([className, classes?.compactListWrapper])}
			>
				<Grid
					container
					spacing={2}
					sx={{ alignItems: "stretch" }}
					wrap={"nowrap"}
				>
					<Grid>{renderIcon()}</Grid>
					<ListEntryText className={classes?.listEntryText}>
						{renderName()}
					</ListEntryText>
					{changeStateChip}
					{actionBtn && <Grid>{actionBtn}</Grid>}
				</Grid>
			</CompactListWrapper>
		);
	} else if (variant === "icon-only") {
		return (
			<CompactListWrapper
				onClick={handleListClick}
				className={combineClassNames([className, classes?.compactListWrapper])}
			>
				<Grid
					container
					spacing={2}
					sx={{ alignItems: "stretch" }}
					wrap={"nowrap"}
				>
					<Grid>
						<Tooltip title={props.name}>
							{openControl ? renderIcon() : <span>{renderIcon()}</span>}
						</Tooltip>
					</Grid>
					{changeStateChip}
					{actionBtn && <Grid>{actionBtn}</Grid>}
				</Grid>
			</CompactListWrapper>
		);
	} else {
		throw new Error("Invalid variant passed");
	}
};

export default React.memo(File);
