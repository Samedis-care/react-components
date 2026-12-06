import React, { useCallback, useId, useMemo, useRef } from "react";
import {
	ErrorOutlined,
	ExpandMore,
	InfoOutlined,
	ReportProblemOutlined,
	TaskAlt,
} from "@mui/icons-material";
import {
	Accordion,
	AccordionDetails,
	AccordionProps,
	AccordionSummary,
	accordionSummaryClasses,
	CSSObject,
	PaletteColor,
	styled,
	SxProps,
	Theme,
	Typography,
	TypographyProps,
} from "@mui/material";
import useCCThemeProps from "../../utils/internal/useCCThemeProps";
import { useControlled } from "@mui/material/utils";
import { useTranslation } from "react-i18next";
import combineClassNames from "../../utils/combineClassNames";
import ccI18n from "../../i18n";
import visuallyHidden from "../../utils/internal/visuallyHidden";

/**
 * InfoBox never suspended, and the status it reads out is only heard: while
 * the translations load it uses the English defaults, then re-renders, like the
 * Loader's non-suspending options
 */
const TRANSLATION_OPTIONS = { i18n: ccI18n, useSuspense: false };

// the chevron of MUI's Accordion, see expandIcon
const DEFAULT_EXPAND_ICON = <ExpandMore />;

/**
 * The box. MUI's Accordion styles accordions as a group: it rounds only the
 * top corners of the first of its element type among its siblings and the
 * bottom corners of the last. Every InfoBox is rounded on all four corners
 * instead, and clips its header to them.
 */
const AccordionStyled = styled(Accordion, { name: "CcInfoBox", slot: "root" })(
	({ theme }) => ({
		boxShadow: "none",
		"&.MuiAccordion-rounded": {
			borderRadius: theme.shape.borderRadius,
			overflow: "hidden",
		},
	}),
);

// state classes of the root and the header, see InfoBoxClassKey
const STATUS_CLASSES: Record<NonNullable<InfoBoxProps["status"]>, string> = {
	info: "CcInfoBox-statusInfo",
	warning: "CcInfoBox-statusWarning",
	success: "CcInfoBox-statusSuccess",
	error: "CcInfoBox-statusError",
};
const ALWAYS_EXPANDED_CLASS = "CcInfoBox-alwaysExpanded";

// The header's colors, set by its status class. The header's own declarations
// read them, so a background or color in the theme's summary override, which
// comes after them, replaces them for every status.
const HEADER_BACKGROUND = "--cc-info-box-header-background";
const HEADER_COLOR = "--cc-info-box-header-color";

/**
 * The header's colors for one status
 * @param color The palette color of the status
 * @returns The custom properties the header's colors read
 */
const headerColors = (color: PaletteColor): CSSObject => ({
	[HEADER_BACKGROUND]: color.main,
	[HEADER_COLOR]: color.contrastText,
});

/**
 * The look of the header, the same for the toggle and for the static header
 * of a forced box: its height and its status colors
 * @param theme The theme
 * @returns The styles of the header
 */
const headerStyles = (theme: Theme): CSSObject => ({
	// a stacking context for the icon column (zIndex -1), so the column is
	// drawn over the header's background, and the focus ring over the column
	// instead of under its shade
	isolation: "isolate",
	minHeight: 48,
	backgroundColor: `var(${HEADER_BACKGROUND})`,
	color: `var(${HEADER_COLOR})`,
	[`&.${STATUS_CLASSES.info}`]: headerColors(theme.palette.primary),
	[`&.${STATUS_CLASSES.error}`]: headerColors(theme.palette.error),
	[`&.${STATUS_CLASSES.warning}`]: headerColors(theme.palette.warning),
	[`&.${STATUS_CLASSES.success}`]: headerColors(theme.palette.success),
});

/**
 * The keyboard focus ring of the header, 2px inside its edges, see the
 * toggle's focus rule
 */
const HEADER_FOCUS_RING: CSSObject = {
	outline: "2px solid currentColor",
	outlineOffset: -4,
};

const AccordionSummaryStyled = styled(AccordionSummary, {
	name: "CcInfoBox",
	slot: "summary",
})(({ theme }) => ({
	...headerStyles(theme),
	// MUI's content wrapper (and the summaryRoot in it) is never wider than
	// the header: the heading wraps anywhere, and heading content that cannot
	// wrap (e.g. `white-space: nowrap`) runs past the header's end, where the
	// root clips it. Otherwise the wrapper grew to that content's width, and
	// the header button, which centers its content, cut off the heading's
	// start under the icon column.
	[`& .${accordionSummaryClasses.content}`]: {
		minWidth: 0,
	},
	// MUI's wrapper around the chevron, which turns it while the box is open,
	// draws it in the heading's color, which contrasts with the status color,
	// where MUI's `palette.action.active` would be a grey on it. Its margin
	// keeps the chevron 8px after the heading: a margin lies outside the box
	// that turns, so the chevron turns in place. A margin inside the wrapper
	// would turn with it, to the chevron's right, and move the open box's
	// chevron 8px towards the heading.
	[`& .${accordionSummaryClasses.expandIconWrapper}`]: {
		color: "inherit",
		marginLeft: theme.spacing(1),
	},
	// A keyboard-focused header keeps its status color, where MUI's
	// AccordionSummary would replace the background with
	// `palette.action.focus`, and shows a 2px outline in the text color, 2px
	// inside its edges: the text color contrasts with the status color as the
	// heading does (`palette.primary.main` would vanish on the info header),
	// the status color around it sets it off from the page, the root's
	// `overflow: hidden` cannot clip it, and forced colors keep outlines. It
	// also replaces the ring of the theme's `focusVisible` option, which the
	// root would clip.
	[`&.${accordionSummaryClasses.focusVisible}`]: {
		backgroundColor: `var(${HEADER_BACKGROUND})`,
		...HEADER_FOCUS_RING,
	},
}));

/**
 * The header of a forced box (`alwaysExpanded`) and of a box without a
 * message: the toggle's look without the button and its chevron, so it is no
 * tab stop, has no `aria-expanded`, shows nothing to open, and the heading can
 * be selected and copied. It lays out its content as MUI's `AccordionSummary`
 * and its content wrapper do (but for the chevron): 16px at the sides, at
 * least 12px above and below, centered vertically. A `span`, as the box's
 * heading element around it (`headingComponent`) takes phrasing content. It
 * is focusable but no tab stop (`tabIndex` -1), so it can take over the
 * keyboard focus from the toggle when the box becomes forced or loses its
 * message.
 */
const StaticHeader = styled("span", { name: "CcInfoBox", slot: "summary" })(
	({ theme }) => ({
		...headerStyles(theme),
		// the containing block of the icon column
		position: "relative",
		display: "flex",
		alignItems: "center",
		boxSizing: "border-box",
		padding: theme.spacing(1.5, 2),
		textAlign: "start",
		"&:focus-visible": HEADER_FOCUS_RING,
	}),
);

// A `span`, as all of the header's content: the toggle is a button, which
// holds only phrasing content
const SummaryRoot = styled("span", { name: "CcInfoBox", slot: "summaryRoot" })(
	({ theme }) => ({
		display: "block",
		margin: 0,
		// room for the icon column at the header's start: the left, the right
		// in right-to-left text
		paddingInlineStart: theme.spacing(5),
		// never wider than the header, see the summary's content wrapper
		minWidth: 0,
	}),
);

/**
 * The heading's text. It is a `span` in every Typography variant (see
 * `headingVariant`), as the header's content takes phrasing content only and
 * the box's heading is the element around the header. The `component` it
 * takes is passed on to `Typography`.
 */
const SummaryHeading = styled(Typography, {
	name: "CcInfoBox",
	slot: "heading",
})<{ component: "span" }>({
	// a block in every variant: its lines are as high as its variant's line
	// height, in both headers. Inline, it would share each line with the
	// header's content (summaryRoot), whose line height is the page's in the
	// static header (e.g. 24px under CssBaseline).
	display: "block",
	// a word wider than the header (a long compound, a file name or a URL on a
	// phone) breaks inside, so it stays in the box, which clips its content
	overflowWrap: "anywhere",
});

/**
 * The status name in front of the heading, with the separator the translation
 * carries. It is only read out and visually hidden (`statusName` slot): the
 * header announces "Warning: Please review", where the icon and the color
 * would be the only sign of the status.
 */
const StatusName = styled("span", {
	name: "CcInfoBox",
	slot: "statusName",
})(visuallyHidden);

/**
 * The chevron at the end of the toggle (`expandIcon`). It sits in MUI's
 * `expandIconWrapper`, which turns it while the box is open and keeps it 8px
 * after the heading (see the toggle).
 */
const ExpandIcon = styled("span", { name: "CcInfoBox", slot: "expandIcon" })({
	display: "flex",
});

const SpanIconButton = styled("span", {
	name: "CcInfoBox",
	slot: "iconButton",
})(({ theme }) => ({
	position: "absolute",
	// below the header's focus ring (the header isolates it)
	zIndex: -1,
	// at the header's start: the left, the right in right-to-left text
	insetInlineStart: 0,
	top: 0,
	bottom: 0,
	alignItems: "center",
	justifyContent: "center",
	display: "flex",
	backgroundColor: "rgba(0,0,0,.2)",
	width: theme.spacing(6),
}));

const AccordionDetailsStyled = styled(AccordionDetails, {
	name: "CcInfoBox",
	slot: "details",
})(({ theme }) => ({
	border: "1px solid grey",
	borderRadius: `0px 0px ${theme.shape.borderRadius}px ${theme.shape.borderRadius}px`,
	padding: "8px 24px",
	whiteSpace: "pre-line",
	// a word wider than the panel (a long compound, a file name or a URL on a
	// phone) breaks inside, so it stays in the box, which clips its content,
	// also where the box sits in a flex row or a grid cell
	overflowWrap: "anywhere",
}));

const DetailsText = styled("div", { name: "CcInfoBox", slot: "detailsText" })(
	{},
);

/**
 * Keys of the theme's `components.CcInfoBox.styleOverrides`, also the keys of
 * the `classes` prop:
 * - `root`: the MUI `Accordion` around everything
 * - `summary`: the header, filled with the status color: the toggle button
 *   (`AccordionSummary`), or, while `alwaysExpanded` is `true` or the box has
 *   no `message`, a static `<span>` that looks the same, without MUI's
 *   `MuiAccordionSummary-*` and `MuiButtonBase-root` classes
 * - `summaryRoot`: the header content, the icon column and the heading, a
 *   `<span>` with `display: block`. It has `min-width: 0`, as has MUI's
 *   content wrapper around it, so it never grows wider than the header
 * - `iconButton`: the column with the status icon at the header's start edge:
 *   the left, the right in right-to-left text (`dir="rtl"`), where the
 *   heading starts left of it
 * - `heading`: the heading `Typography`, a `<span>` with `display: block` in
 *   every `headingVariant`. It sets `overflow-wrap: anywhere`, so a word
 *   wider than the header breaks inside it
 * - `statusName`: the visually hidden status name read before the heading
 * - `expandIcon`: the `<span>` around the chevron (`expandIcon`) at the end of
 *   the toggle, in the heading's color. It is in MUI's
 *   `MuiAccordionSummary-expandIconWrapper`, which turns it by 180° in place
 *   while the box is open, and whose margin keeps it 8px after the heading.
 *   A margin set on this slot turns with it (it is on the chevron's right
 *   while the box is open); set the gap on the wrapper instead, e.g.
 *   `summary: { "& .MuiAccordionSummary-expandIconWrapper": { marginLeft } }`.
 *   A forced box (`alwaysExpanded`), a box without a `message` and
 *   `expandIcon={null}` have none.
 * - `details`: the bordered message panel (`AccordionDetails`). It sets
 *   `white-space: pre-line` and `overflow-wrap: anywhere`, which the message
 *   inherits. A box without a `message` has none.
 * - `detailsText`: the `<div>` around `message`, in `details`
 *
 * No slot receives an `ownerState`, and the theme has no `variants` for
 * InfoBox: a function override is called with the theme. The props are state
 * classes on the root and on the header instead: `CcInfoBox-statusInfo`
 * (`status` `info` or not set), `CcInfoBox-statusWarning`,
 * `CcInfoBox-statusSuccess` or `CcInfoBox-statusError`, and
 * `CcInfoBox-alwaysExpanded` while `alwaysExpanded` is `true`; an open box
 * also has MUI's `Mui-expanded` there. A theme styles a state with a
 * selector, e.g. `summary: { "&.CcInfoBox-statusError": { … } }`, or reaches
 * the other slots from the root, e.g.
 * `root: { "&.CcInfoBox-statusError .MuiAccordionDetails-root": { … } }`.
 *
 * A header background set for a status class stays while the header has
 * keyboard focus. One set for the header alone
 * (`summary: { backgroundColor }`) replaces the status colors, but the
 * focused header (`Mui-focusVisible`) shows the status color unless the
 * theme sets the background for `"&.Mui-focusVisible"` too.
 */
export type InfoBoxClassKey =
	| "root"
	| "summary"
	| "summaryRoot"
	| "iconButton"
	| "heading"
	/** The visually hidden status name read before the heading */
	| "statusName"
	/** The `<span>` around the chevron at the end of the toggle */
	| "expandIcon"
	| "details"
	| "detailsText";

/**
 * The HTML attributes InfoBox sets on its root, the `<div>` of MUI's
 * `Accordion` around the header and the message: those of a `div`, except
 * `children` and `onChange`, which InfoBox takes itself.
 */
export type InfoBoxHTMLProps = Omit<
	React.ComponentPropsWithoutRef<"div">,
	"children" | "onChange"
>;

/**
 * @remarks Every HTML attribute the box does not take itself is set on its
 *          root, the `<div>` around the header and the message, e.g. `id`,
 *          `role`, `aria-live`, `aria-label`, `style`, `data-*` and event
 *          handlers. A `ref` gets the root.
 */
export interface InfoBoxProps extends InfoBoxHTMLProps {
	/**
	 * Title of the info box, shown in the header: text, or any node that may
	 * stand inside a button, such as a `<Trans>` element or text with
	 * emphasis. The whole header is a button, which must not hold a link or
	 * another control (assistive technology reads its content as plain
	 * text): put those into `message`. It names the header button, and the
	 * message's region while the box is open, so it must not be empty (`""`,
	 * `null`, `undefined`).
	 * For a `warning`, `success` or `error` status the translated status is
	 * read before it (e.g. "Warning: Please review"), so don't repeat the
	 * status here.
	 *
	 * The heading wraps at spaces. A word wider than the header, such as a
	 * long compound, a file name or a URL, breaks between any two characters,
	 * so it stays inside the box on a phone. Content that cannot wrap (e.g. an
	 * element with `white-space: nowrap`) runs past the header's end and is
	 * cut off there.
	 */
	heading: React.ReactNode;
	/**
	 * Controlled expanded state, like MUI Accordion's `expanded`: `true`
	 * shows the message, `false` shows only the header. The box shows this
	 * value and follows every change of it. A click on the header does not
	 * change it by itself: it calls `onChange` with the requested state, so
	 * pass that back (`onChange={(_, next) => setOpen(next)}`) to let the
	 * user toggle the box.
	 *
	 * Leave it unset (`undefined`) for a box the user toggles on its own,
	 * starting at `defaultExpanded`. Decide at mount: switching between set
	 * and unset later logs a MUI error in development; a value set later is
	 * ignored, and removing the value closes the box.
	 * While `alwaysExpanded` is `true` the box is open whatever this says. A
	 * box without a `message` shows only its header, see `message`.
	 */
	expanded?: boolean;
	/**
	 * Initial expanded state of a box without `expanded` (uncontrolled), like
	 * MUI Accordion's `defaultExpanded`: `true` shows the message, `false`
	 * only the header, until the user toggles it. Read once at mount: a later
	 * change is ignored and logs a MUI error in development. Ignored while
	 * `expanded` is set.
	 * @default false
	 */
	defaultExpanded?: boolean;
	/**
	 * `true` keeps the box open: the message is shown and the user cannot
	 * collapse it. The header is static then: the heading, still in the box's
	 * heading element (`headingComponent`), without a toggle button, so it has
	 * no `aria-expanded`, is no tab stop, its text can be selected and copied,
	 * and a click on it calls no `onChange`. It shows no chevron
	 * (`expandIcon`), so it does not look like a box that hides content. For
	 * a box the user may close, pass `expanded` with `onChange`, or
	 * `defaultExpanded`, instead.
	 *
	 * `false` is the same as not set: the box shows `expanded`, or, without
	 * it, the user opens and closes it starting at `defaultExpanded`, so a
	 * condition can be passed directly (`alwaysExpanded={isLocked}`). A
	 * change after mount takes effect: once it is no longer `true`, the box
	 * shows `expanded`, or, without it, the state the user last toggled to
	 * (initially `defaultExpanded`), and the user can toggle it again. A
	 * header that has keyboard focus when it changes passes the focus on to
	 * the header that replaces it.
	 * While it is `true`, the root and the header have the class
	 * `CcInfoBox-alwaysExpanded`. A forced box without a `message` shows only
	 * its header, see `message`.
	 * @default false
	 */
	alwaysExpanded?: boolean;
	/**
	 * The message inside the info box: text or any node. It wraps at spaces.
	 * A word wider than the panel, such as a long compound, a file name or a
	 * URL, breaks between any two characters, so it stays inside the box on a
	 * phone, also where the box sits in a flex row or a grid cell. A `"\n"` in
	 * text starts a new line (the panel has `white-space: pre-line`). Both
	 * rules are inherited by nested elements.
	 *
	 * While the box is open, the message is a region (`role="region"`) named
	 * by the header, e.g. "Warning: Please review", which the toggle
	 * references with `aria-controls`: a landmark that screen readers list and
	 * can jump to. Give boxes that are open on the same page different
	 * headings, so their landmarks can be told apart.
	 *
	 * Without a message the box is a heading-only notice, e.g. a success
	 * "Saved": its header alone, with no panel below it, whatever `expanded`,
	 * `defaultExpanded` and `alwaysExpanded` say. The header is static, as in
	 * a forced box: no button, no chevron, no tab stop, and a click calls no
	 * `onChange`. No message is what React renders nothing for: not set,
	 * `null`, `undefined`, `false`, `true`, `""`, and an array of only these.
	 * `0` is a message, and so is every element, also one that renders
	 * nothing (e.g. a component that returns `null`), which opens an empty
	 * panel: pass `null` instead. A message set later brings back the toggle
	 * (or a forced box's panel), in the state the box had: `expanded`, or the
	 * state the user last toggled to. The header that has keyboard focus when
	 * the message comes or goes passes the focus on to the header that
	 * replaces it.
	 */
	message?: React.ReactNode;
	/**
	 * Called when the user toggles the header (a click, or Enter or Space on
	 * it), with the requested expanded state. Not called when `expanded`
	 * changes. With `expanded` set, the box changes only once that new state
	 * is passed back into `expanded`. Never called while `alwaysExpanded` is
	 * `true` or the box has no `message`: the header is static then.
	 * @param event The click event
	 * @param expanded The requested expanded state: `true` to open the box
	 */
	onChange?: AccordionProps["onChange"];
	/**
	 * The icon at the end of the header of a box the user can toggle, like
	 * MUI AccordionSummary's `expandIcon`: it shows that the header opens and
	 * closes the box. It points down while the box is closed, and turns by
	 * 180° to point up while it is open, with the transition of MUI's
	 * Accordion, which follows the theme's `motion.reducedMotion` (e.g.
	 * `"system"` drops it when the OS asks for reduced motion). It is drawn
	 * in the heading's color and hidden from assistive technology, which
	 * reads the header's `aria-expanded` instead. A forced box
	 * (`alwaysExpanded`) and a box without a `message` show none, as they have
	 * nothing to toggle.
	 *
	 * Any node: an icon that points down when closed, as MUI's Accordion
	 * demos use. `null` shows no icon. A theme sets it for every box through
	 * `components.CcInfoBox.defaultProps.expandIcon`.
	 * @default <ExpandMore /> (from `@mui/icons-material`)
	 */
	expandIcon?: React.ReactNode;
	/**
	 * Typography variant of the heading: any variant MUI's `Typography`
	 * takes, including `"inherit"` and the variants a theme adds through
	 * `TypographyPropsVariantOverrides`. It sets only the look (font, size,
	 * weight, line height): the heading is a `<span>` in every variant, with
	 * the variant's class (`MuiTypography-<variant>`), and the box's heading
	 * element and level are set by `headingComponent`. So `"h6"` does not
	 * make a second heading of level 6, and `"body1"` puts no `<p>` into the
	 * header button.
	 * @default "caption"
	 */
	headingVariant?: TypographyProps["variant"];
	/**
	 * The element of the box's heading, which holds the header (the toggle
	 * button, or the static header of a forced box or a box without a
	 * `message`), like
	 * the `component` of MUI Accordion's `heading` slot. `"h1"` to `"h6"` set
	 * the heading's level: pick the one that fits the page's outline, e.g.
	 * `"h2"` for a box right below the page's `<h1>`. Any other element, e.g.
	 * `"div"`, makes the header no heading, for a box that should not appear
	 * in the page's outline. It holds the header button, so it must not be
	 * interactive itself (no `button` or `a`).
	 *
	 * The look does not depend on it: MUI's heading slot resets every style
	 * of the element (`all: unset`), and `headingVariant` sets the heading's
	 * font.
	 * @default "h3"
	 */
	headingComponent?: React.ElementType;
	/**
	 * The id of the root, the `<div>` around the header and the message. A
	 * field whose `aria-describedby` points at it is described by the box:
	 * the status name, the heading and, while the box is open, the message,
	 * e.g. "Error: Saving failed The name is taken." The ids of the header
	 * and of the message's region are InfoBox's own, whatever this is.
	 */
	id?: string;
	/**
	 * The ARIA role of the root. Not set by default, as a box is mostly
	 * static content, read where it stands. A notice that appears after an
	 * action, e.g. an error below a Save button while the focus stays on the
	 * button, is announced only as a live region:
	 * - `"alert"` for an error or a warning the user must notice: screen
	 *   readers announce the box as soon as it appears, interrupting what
	 *   they read.
	 * - `"status"` for an advisory notice, e.g. a success: announced when
	 *   the screen reader is idle, but only for content that changes inside
	 *   a status already on the page. Keep the box rendered and change its
	 *   heading and message, or render it into an element with
	 *   `role="status"` that is on the page from the start.
	 *
	 * `aria-live`, `aria-atomic` and the other ARIA attributes are set on the
	 * root as well.
	 */
	role?: React.AriaRole;
	/**
	 * custom class name to apply to root
	 */
	className?: string;
	/**
	 * Custom styles
	 */
	classes?: Partial<Record<InfoBoxClassKey, string>>;
	/**
	 * System styles for the root, as on MUI components. They apply after the
	 * theme's `styleOverrides.root`.
	 */
	sx?: SxProps<Theme>;
	/**
	 * For which status InfoBox used. It sets the header's color, which stays
	 * while the header has keyboard focus; the focused header shows a 2px
	 * ring in its text color, 2px inside its edges. `warning`, `success` and
	 * `error` also put the translated status in front of the heading, read
	 * out with it (e.g. "Warning: Please review"), so the status is not
	 * conveyed by color and icon alone. `info` and an unset status announce
	 * nothing: they are the neutral default.
	 *
	 * The root and the header have the state class of the status:
	 * `CcInfoBox-statusInfo` (also while it is not set),
	 * `CcInfoBox-statusWarning`, `CcInfoBox-statusSuccess` or
	 * `CcInfoBox-statusError`.
	 */
	status?: "info" | "warning" | "success" | "error";
}

/**
 * The translated name of a status for the header, with the separator the
 * translation carries (so a locale can set it). `undefined` for `info` and an
 * unset status: they are the neutral default, so announcing "Info" on every
 * notice would only add noise.
 * @param status The `status` prop
 * @param t The library's translate function
 * @returns The status name and separator, or `undefined` when the status is
 * not announced
 */
const statusName = (
	status: InfoBoxProps["status"],
	t: (key: string, options: { defaultValue: string }) => string,
) => {
	switch (status) {
		case "warning":
			return t("standalone.info-box.status.warning", {
				defaultValue: "Warning:",
			});
		case "success":
			return t("standalone.info-box.status.success", {
				defaultValue: "Success:",
			});
		case "error":
			return t("standalone.info-box.status.error", {
				defaultValue: "Error:",
			});
		default:
			return undefined;
	}
};

/**
 * Whether React renders nothing for a node: `null`, `undefined`, a boolean,
 * `""`, or an array of only these. Elements count as content, as what they
 * render is not known here.
 * @param node The node
 * @returns `true` for a node that renders nothing
 */
const rendersNothing = (node: React.ReactNode): boolean =>
	node == null ||
	typeof node === "boolean" ||
	node === "" ||
	(Array.isArray(node) && node.every(rendersNothing));

const InfoBox = React.forwardRef(function InfoBox(
	inProps: InfoBoxProps,
	ref: React.ForwardedRef<HTMLDivElement>,
) {
	const props = useCCThemeProps({ props: inProps, name: "CcInfoBox" });
	const {
		heading,
		onChange,
		expanded: expandedProp,
		defaultExpanded = false,
		alwaysExpanded,
		message,
		status,
		headingVariant,
		headingComponent = "h3",
		expandIcon = DEFAULT_EXPAND_ICON,
		className,
		classes,
		// the HTML attributes and sx of the root
		...rootProps
	} = props;

	const { t } = useTranslation("translation", TRANSLATION_OPTIONS);
	// The header announces the status in front of the heading, so a screen
	// reader gets what sighted users read from the color and the icon.
	const statusLabel = statusName(status, t);

	const getIcon = useCallback(() => {
		switch (status) {
			case "warning":
				return <ReportProblemOutlined />;
			case "success":
				return <TaskAlt />;
			case "error":
				return <ErrorOutlined />;
			default:
				return <InfoOutlined />;
		}
	}, [status]);

	// `expanded` when set, otherwise the state the user toggles, starting at
	// `defaultExpanded`. The Accordion is always controlled, with a boolean,
	// so `alwaysExpanded` can change after mount, and `expanded` can be
	// removed, without switching it between controlled and uncontrolled.
	const [expanded, setExpanded] = useControlled({
		controlled: expandedProp,
		default: defaultExpanded,
		name: "InfoBox",
		state: "expanded",
	});
	// A box without a message is a heading-only notice: it has nothing to open,
	// so its header is static and it has no panel (see message). It keeps its
	// expanded state for a message that comes later.
	const hasMessage = !rendersNothing(message);
	const headerIsStatic = !!alwaysExpanded || !hasMessage;
	const open = hasMessage && (!!alwaysExpanded || !!expanded);
	// the state classes of the root and the header, see InfoBoxClassKey
	const stateClasses = combineClassNames([
		STATUS_CLASSES[status ?? "info"],
		alwaysExpanded && ALWAYS_EXPANDED_CLASS,
	]);

	const handleChange = useCallback(
		(event: React.SyntheticEvent, newExpanded: boolean) => {
			setExpanded(newExpanded);
			onChange?.(event, newExpanded);
		},
		[onChange, setExpanded],
	);

	// The header that has keyboard focus keeps it when alwaysExpanded or the
	// message coming or going replaces the toggle with the static header, or
	// back: the header that unmounts notes that it had focus, the one that
	// mounts takes it.
	const headerElement = useRef<HTMLElement | null>(null);
	const headerHadFocus = useRef(false);
	const headerRef = useCallback((element: HTMLElement | null) => {
		if (element) {
			headerElement.current = element;
			if (headerHadFocus.current) {
				headerHadFocus.current = false;
				element.focus();
			}
			return;
		}
		const previous = headerElement.current;
		headerHadFocus.current =
			!!previous && previous.contains(previous.ownerDocument.activeElement);
		headerElement.current = null;
	}, []);

	// The open message is a region named by the header, MUI's pattern: the
	// Accordion gives its region the header's `id` as `aria-labelledby`, and
	// the toggle's `aria-controls` as `id`. Unique per box, so two open boxes
	// are two distinct landmarks.
	const id = useId();
	const headerId = `${id}-header`;
	const regionId = `${id}-region`;

	// the element of MUI's heading slot, which holds the header
	const accordionSlotProps = useMemo(
		() => ({ heading: { component: headingComponent } }),
		[headingComponent],
	);

	// the toggle's chevron, see expandIcon; MUI renders a wrapper only for one
	const expandIconElement = useMemo(
		() =>
			expandIcon ? (
				<ExpandIcon className={classes?.expandIcon}>{expandIcon}</ExpandIcon>
			) : undefined,
		[expandIcon, classes?.expandIcon],
	);

	const headerClassName = combineClassNames([classes?.summary, stateClasses]);
	const headerContent = (
		<SummaryRoot className={classes?.summaryRoot}>
			<SpanIconButton className={classes?.iconButton}>
				{getIcon()}
			</SpanIconButton>
			<SummaryHeading
				variant={headingVariant ?? "caption"}
				// the variant sets only the look, see headingVariant
				component={"span"}
				className={classes?.heading}
			>
				{statusLabel && (
					<>
						<StatusName className={classes?.statusName}>
							{statusLabel}
						</StatusName>{" "}
					</>
				)}
				{heading}
			</SummaryHeading>
		</SummaryRoot>
	);

	return (
		<AccordionStyled
			{...rootProps}
			ref={ref}
			className={combineClassNames([className, classes?.root, stateClasses])}
			// opening the box keeps the header at 48px and adds no margin around
			// the box, where MUI's gutters grow both
			disableGutters
			expanded={open}
			onChange={handleChange}
			slotProps={accordionSlotProps}
		>
			{headerIsStatic ? (
				// a forced box, or one without a message, has nothing to toggle:
				// its header is no button
				<StaticHeader
					ref={headerRef}
					// names the region; no aria-controls, as it controls nothing
					id={headerId}
					tabIndex={-1}
					// MUI's state class of an open header, as the toggle has it
					className={combineClassNames([
						headerClassName,
						open && accordionSummaryClasses.expanded,
					])}
				>
					{headerContent}
				</StaticHeader>
			) : (
				<AccordionSummaryStyled
					ref={headerRef}
					id={headerId}
					aria-controls={regionId}
					className={headerClassName}
					expandIcon={expandIconElement}
				>
					{headerContent}
				</AccordionSummaryStyled>
			)}
			{hasMessage && (
				<AccordionDetailsStyled className={classes?.details}>
					<DetailsText className={classes?.detailsText}>{message}</DetailsText>
				</AccordionDetailsStyled>
			)}
		</AccordionStyled>
	);
});

export default React.memo(InfoBox);
