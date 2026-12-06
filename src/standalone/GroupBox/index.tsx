import React from "react";
import combineClassNames from "../../utils/combineClassNames";
import { styled, SxProps, Theme } from "@mui/material";
import useCCThemeProps from "../../utils/internal/useCCThemeProps";
import GroupBoxRequiredText from "./GroupBoxRequiredText";
import { DirtyMarker } from "../UIKit/MuiFieldState";
import readableTextColor from "../../utils/internal/readableTextColor";

/**
 * The props the root slot gets besides the fieldset's attributes: GroupBox's
 * `label`, `headingComponent`, `smallLabel`, `required`, `dirty`, `error` and
 * `warning`, so that theme `variants` can match them. They do not reach the
 * DOM.
 */
type GroupBoxRootProps = Pick<GroupBoxProps, "label" | "headingComponent"> &
	Required<
		Pick<
			GroupBoxProps,
			"smallLabel" | "required" | "dirty" | "error" | "warning"
		>
	>;

/**
 * What MUI keeps off the DOM of a root slot, plus GroupBox's own props
 */
const ROOT_PROPS_NOT_FORWARDED = new Set<PropertyKey>([
	"label",
	"headingComponent",
	"smallLabel",
	"required",
	"dirty",
	"error",
	"warning",
	"ownerState",
	"theme",
	"sx",
	"as",
	"classes",
]);

/**
 * State class of the fieldset while `error` is set, MUI's own
 */
const ERROR_CLASS = "Mui-error";

/**
 * State class of the fieldset while `warning` is set
 */
const WARNING_CLASS = "CcGroupBox-warning";

/**
 * The colour of an outlined MUI field's outline, as MUI's OutlinedInput draws
 * it: black at 0.23 alpha in a light palette, white in a dark one, and the
 * palette's `common.onBackground` with CSS theme variables
 */
const outlineColor = (theme: Theme) =>
	theme.vars
		? theme.alpha(theme.vars.palette.common.onBackground, 0.23)
		: theme.palette.mode === "light"
			? "rgba(0, 0, 0, 0.23)"
			: "rgba(255, 255, 255, 0.23)";

const GroupBoxRoot = styled("fieldset", {
	name: "CcGroupBox",
	slot: "root",
	shouldForwardProp: (prop) => !ROOT_PROPS_NOT_FORWARDED.has(prop),
})<GroupBoxRootProps>(({ theme }) => ({
	padding: "8px",
	borderStyle: "solid",
	// the outline of the outlined fields next to the frame, from the palette, so
	// it also fits a dark one
	borderColor: outlineColor(theme),
	borderRadius: theme.shape.borderRadius,
	borderWidth: 1,
	position: "relative",
	// No height: the frame is as tall as its content in every parent, as
	// MUI's Card and Paper are. A caller stretches it with a height of its own.
	marginLeft: 0,
	marginRight: 0,
	minWidth: 0,
	width: "100%",
	// The width and a height set by the caller include padding and border, so
	// the frame fits its parent also where box-sizing is content-box (a page
	// without CssBaseline, or a subtree that resets it).
	boxSizing: "border-box",
	// A frame in error or with a warning draws its border and title in the
	// state's colour, as an outlined MUI field draws its outline and label. The
	// state class outweighs the theme's root and legend overrides, as MUI's
	// Mui-error does, so a theme colour for the frame keeps the state visible.
	[`&.${ERROR_CLASS}`]: {
		borderColor: theme.palette.error.main,
		"& > legend": {
			color: theme.palette.error.main,
		},
	},
	// the title in the warning colour as far as it reaches the 4.5:1 of text, as
	// on a MUI field with `warning`; the border needs 3:1 and keeps the colour
	[`&.${WARNING_CLASS}:not(.${ERROR_CLASS})`]: {
		borderColor: theme.palette.warning.main,
		"& > legend": {
			color: readableTextColor(theme, theme.palette.warning.main),
		},
	},
}));

/**
 * State class of the legend while `smallLabel` is set
 */
const SMALL_LABEL_CLASS = "CcGroupBox-smallLabel";

const GroupBoxLegend = styled("legend", {
	name: "CcGroupBox",
	slot: "legend",
	// A legend with the state class gets the theme's smallLabel overrides
	// after its legend overrides.
	overridesResolver: (props: { className?: string }, styles) => [
		styles.legend,
		!!props.className?.split(" ").includes(SMALL_LABEL_CLASS) &&
			styles.smallLabel,
	],
})(({ theme }) => ({
	// the colour of an outlined field's label, and with the 0.75em of
	// smallLabel, on by default, the size of its shrunk label
	color: (theme.vars || theme).palette.text.secondary,
	paddingInlineStart: 5,
	paddingInlineEnd: 5,
	// A word wider than the frame (a German compound, a file name or a URL on
	// a phone) breaks inside, so the title stays in the frame and does not
	// widen the page, also where the frame sits in a flex row or a grid cell.
	// The element of a ReactNode label inherits it.
	overflowWrap: "anywhere",
	// :where() keeps the rule at zero specificity, so a font size from the
	// theme (legend or smallLabel), from classes.smallLabel or from app CSS
	// wins. The leading * stops emotion from reading the selector as a
	// pseudo-class of the legend.
	[`*:where(&.${SMALL_LABEL_CLASS})`]: {
		fontSize: "0.75em",
	},
}));

/**
 * Class of the heading that holds the title while `headingComponent` is set
 */
const HEADING_CLASS = "CcGroupBox-heading";

/**
 * The heading that holds the title in the legend while `headingComponent` is
 * set, rendered as that `<h1>` to `<h6>`. HTML allows a heading in a legend,
 * and the legend still names the group.
 */
const GroupBoxHeading = styled("h2", {
	name: "CcGroupBox",
	slot: "heading",
})({
	// the legend's look: the legend's font instead of a heading's larger,
	// bolder one, and no margin
	margin: 0,
	font: "inherit",
	// on the legend's line, so the asterisk and the dirty marker's dot follow
	// the title as on a frame without a heading. A long word breaks inside, as
	// overflow-wrap is inherited from the legend.
	display: "inline",
});

/**
 * Class of the asterisk of a required frame's legend
 */
const ASTERISK_CLASS = "CcGroupBox-asterisk";

/**
 * The asterisk after a required frame's title. It has no style of its own, as
 * MUI's FormLabel asterisk, and takes the legend's font and colour.
 */
const GroupBoxAsterisk = styled("span", {
	name: "CcGroupBox",
	slot: "asterisk",
})({});

/**
 * Keys of the theme's `components.CcGroupBox.styleOverrides`, also the keys
 * of the `classes` prop:
 * - `root`: the `<fieldset>` frame. Its border has the colour of an outlined
 *   MUI field's outline, which a `borderColor` replaces.
 * - `legend`: the `<legend>` title, in `palette.text.secondary`. It sets
 *   `overflow-wrap: anywhere`, so a word wider than the frame breaks inside
 *   it.
 * - `smallLabel`: the legend while `smallLabel` is set, which it is by
 *   default. Its theme overrides apply after those of `legend`.
 * - `heading`: the `<h1>` to `<h6>` in the legend that holds the title while
 *   `headingComponent` is set, with the class `CcGroupBox-heading`. It takes
 *   the legend's font, has no margin and is inline.
 * - `asterisk`: the asterisk after the title while `required` is set, a
 *   `<span>` in the legend with the class `CcGroupBox-asterisk`
 *
 * No slot receives an `ownerState`: a function override is called with the
 * theme. The small legend has the class `CcGroupBox-smallLabel`, so a
 * `legend` override can also style it with `"&.CcGroupBox-smallLabel"`. The
 * fieldset has the class `Mui-error` while `error` is set and
 * `CcGroupBox-warning` while `warning` is set, so a `root` override restyles
 * a state with `"&.Mui-error"` (the legend with `"&.Mui-error > legend"`).
 */
export type GroupBoxClassKey =
	"root" | "legend" | "smallLabel" | "heading" | "asterisk";

/**
 * The HTML attributes of the GroupBox's fieldset, e.g. `aria-busy` or `aria-describedby`
 */
export type GroupBoxHTMLProps = Omit<
	React.ComponentPropsWithoutRef<"fieldset">,
	"children"
>;

/**
 * @remarks Every HTML attribute the box does not take itself is set on its fieldset, e.g.
 *          `aria-describedby` for an error shown next to the frame, or `aria-labelledby`
 *          for a frame without a title. A `ref` gets the fieldset.
 */
export interface GroupBoxProps extends GroupBoxHTMLProps {
	/**
	 * Title drawn as the `<legend>` in the frame's top border, already
	 * translated. It is also the group's accessible name. It is no heading
	 * unless `headingComponent` is set.
	 *
	 * The values React renders as nothing, `null`, `undefined`, `false`,
	 * `true` and `""`, render no legend: the frame has no title and the
	 * group no name (name it with `aria-label` or `aria-labelledby`). Pass
	 * `null` for a frame without a title, as `undefined` is replaced by a
	 * `label` from the theme's `defaultProps`. Any other value is the legend,
	 * as React renders it: `0` shows "0", `NaN` shows "NaN". An element always
	 * renders a legend, even one that renders nothing, so a label that is only
	 * the dirty marker of `labelWithDirtyMarker("", true)` keeps its legend, as
	 * does a frame without a title while `dirty` is set.
	 *
	 * A title wider than the frame wraps at spaces. A word wider than the
	 * frame, such as a long compound, a file name or a URL, breaks between any
	 * two characters, so it stays inside the frame and the page does not
	 * scroll sideways on a phone.
	 */
	label: React.ReactNode;
	/**
	 * The heading element of the title, `"h1"` to `"h6"`, for a frame that
	 * divides a page or dialog into sections, such as the parts of a read-only
	 * record, like InfoBox's `headingComponent` and the `component` of MUI
	 * Accordion's `heading` slot. The title is rendered in that element inside
	 * the legend, so heading navigation (a screen reader's H key or rotor)
	 * finds the section at that level, and the group keeps the title as its
	 * name. Without it, a screen reader announces the title only when focus
	 * enters the group, which never happens in a section without focusable
	 * content. Pick the level from the headings around the frame, e.g. `"h3"`
	 * below a page's `<h2>`.
	 *
	 * The heading looks like the legend: it takes the legend's font, has no
	 * margin and is inline, so the asterisk of `required` and the dot of
	 * `dirty` follow it on its line, outside the heading's name. It has the
	 * class `CcGroupBox-heading` and `classes.heading`, and gets the theme's
	 * `styleOverrides.heading`. A frame without a title has no heading. Pass
	 * the plain title in `label`, not a heading of its own.
	 *
	 * Leave it unset on a frame around a form control, such as a files field,
	 * whose title names the control rather than a section. Theme `variants`
	 * keyed on `headingComponent` match, with `headingComponent` `undefined`
	 * when it is not set.
	 * @default undefined, the title is no heading
	 */
	headingComponent?: "h1" | "h2" | "h3" | "h4" | "h5" | "h6";
	/**
	 * Renders the title at 0.75em of the inherited font size, the size of an
	 * outlined MUI field's shrunk label (12px in 16px text), so a framed
	 * control looks like the outlined fields next to it. `false` renders it at
	 * the inherited font size, for a title that stands out more. While it is
	 * set, the legend has the class `CcGroupBox-smallLabel` and
	 * `classes.smallLabel`, and gets the theme's `styleOverrides.smallLabel`; a
	 * font size from the theme replaces the 0.75em. Theme `variants` keyed on
	 * `smallLabel` match, with `smallLabel` `true` when it is not set, and style
	 * the fieldset (the legend through `"& > legend"`).
	 * @default true
	 */
	smallLabel?: boolean;
	/**
	 * Marks the frame as the frame of a required field, as MUI's `required` marks
	 * a FormLabel: an asterisk after the title (`classes.asterisk`), hidden from
	 * assistive technology like MUI's, and a hidden "Required" in the user's
	 * language that the fieldset's `aria-describedby` names before the ids passed
	 * in `aria-describedby`, so a screen reader hears it when focus enters the
	 * group. ARIA allows `aria-required` on neither a group nor a button, so the
	 * frame says it this way. A frame without a title gets the description but no
	 * asterisk. The text is a translation of the library, which suspends the frame
	 * until it has loaded (the Framework's `Suspense` shows its fallback meanwhile).
	 *
	 * It is display only, like MUI's `required`: it neither validates nor blocks a
	 * submit. Theme `variants` keyed on `required` match, with `required` `false`
	 * when it is not set.
	 * @default false
	 */
	required?: boolean;
	/**
	 * Marks the frame as the frame of a modified field, one whose value differs
	 * from the server-side value: the library's dirty marker, a dot after the
	 * title, and "(modified)" in the user's language in the group's name
	 * ("Attachments (modified)"), as `labelWithDirtyMarker` adds them to a
	 * label. The dot follows the asterisk of a required frame, as on a MUI field
	 * with `dirty`. A frame without a title gets a legend with only the dot.
	 * Pass the plain title in `label`: a label from `labelWithDirtyMarker` would
	 * draw a second dot. Restyle the dot through the `CcDirtyMarker` theme
	 * component. Theme `variants` keyed on `dirty` match, with `dirty` `false`
	 * when it is not set.
	 * @default false
	 */
	dirty?: boolean;
	/**
	 * Marks the frame as the frame of a field in error, as MUI's `error` marks an
	 * outlined field: the border and the title in `palette.error.main`, the
	 * asterisk of a required frame too. The fieldset gets MUI's `Mui-error`
	 * class.
	 *
	 * It is a colour only: show what is wrong as text too, e.g. a
	 * `FormHelperTextCC` with `error` below the frame, and tie it to the group with
	 * `aria-describedby`, as the library's files and string list fields do.
	 * Theme `variants` keyed on `error` match, with `error` `false` when it is
	 * not set.
	 * @default false
	 */
	error?: boolean;
	/**
	 * Marks the frame as the frame of a field with a warning, a step below
	 * `error`, as `warning` marks a field of this library: the border in
	 * `palette.warning.main`, and the title in the same colour, darkened
	 * (lightened on a dark background) just enough to reach the 4.5:1 that text
	 * needs. The fieldset gets the class `CcGroupBox-warning`. Yields to `error`
	 * where both are set.
	 *
	 * Like `error`, a colour only: show the warning as text too, e.g. a
	 * `FormHelperTextCC` with `warning` below the frame. Theme `variants` keyed on
	 * `warning` match, with `warning` `false` when it is not set.
	 * @default false
	 */
	warning?: boolean;
	/**
	 * Box contents
	 */
	children?: React.ReactNode;
	/**
	 * CSS class to apply to fieldset
	 */
	className?: string;
	/**
	 * Additional class names per {@link GroupBoxClassKey}: `root` is added to
	 * the `<fieldset>`, `legend` to the `<legend>`, `smallLabel` to the
	 * legend while `smallLabel` is set, `heading` to the heading of a frame
	 * with `headingComponent`, and `asterisk` to the asterisk of a required
	 * frame. As on MUI components, a `classes` prop
	 * replaces the `classes` of the theme's `defaultProps` rather than adding
	 * to them.
	 */
	classes?: Partial<Record<GroupBoxClassKey, string>>;
	/**
	 * System styles for the `<fieldset>`, as on MUI components. They apply after
	 * GroupBox's own styles and the theme's `styleOverrides.root`. E.g.
	 * `{ height: "100%" }` makes the frame fill a parent of definite height.
	 */
	sx?: SxProps<Theme>;
}

/** whether React renders the label as nothing, so that no legend is drawn */
const isEmptyLabel = (label: React.ReactNode) =>
	label == null || typeof label === "boolean" || label === "";

const GroupBox = React.forwardRef(function GroupBox(
	inProps: GroupBoxProps,
	ref: React.ForwardedRef<HTMLFieldSetElement>,
) {
	const props = useCCThemeProps({ props: inProps, name: "CcGroupBox" });
	const {
		label,
		headingComponent,
		children,
		smallLabel = true,
		required = false,
		dirty = false,
		error = false,
		warning = false,
		className,
		classes,
		...fieldsetProps
	} = props;
	const generatedId = React.useId();
	const requiredId = `${fieldsetProps.id ?? generatedId}-required`;
	const describedBy = fieldsetProps["aria-describedby"];
	const hasTitle = !isEmptyLabel(label);
	return (
		<GroupBoxRoot
			{...fieldsetProps}
			// "Required" first, then what the caller describes the frame with
			aria-describedby={
				required
					? describedBy
						? `${requiredId} ${describedBy}`
						: requiredId
					: describedBy
			}
			ref={ref}
			label={label}
			headingComponent={headingComponent}
			smallLabel={smallLabel}
			required={required}
			dirty={dirty}
			error={error}
			warning={warning}
			className={combineClassNames([
				className,
				classes?.root,
				error && ERROR_CLASS,
				warning && WARNING_CLASS,
			])}
		>
			{(hasTitle || dirty) && (
				<GroupBoxLegend
					className={combineClassNames([
						classes?.legend,
						smallLabel && SMALL_LABEL_CLASS,
						smallLabel && classes?.smallLabel,
					])}
				>
					{headingComponent && hasTitle ? (
						<GroupBoxHeading
							as={headingComponent}
							className={combineClassNames([HEADING_CLASS, classes?.heading])}
						>
							{label}
						</GroupBoxHeading>
					) : (
						label
					)}
					{required && hasTitle && (
						<GroupBoxAsterisk
							aria-hidden={"true"}
							className={combineClassNames([ASTERISK_CLASS, classes?.asterisk])}
						>
							{"\u2009*"}
						</GroupBoxAsterisk>
					)}
					{dirty && <DirtyMarker />}
				</GroupBoxLegend>
			)}
			{required && <GroupBoxRequiredText id={requiredId} />}
			{children}
		</GroupBoxRoot>
	);
});

/**
 * A frame with an optional title: a native `<fieldset>` whose `label` is drawn
 * as a `<legend>` in its top border.
 *
 * The frame is as wide as its parent and as tall as its content, in every
 * parent, as MUI's `Card` and `Paper` are: a frame in a side panel that is
 * stretched to the height of the form next to it ends below its last line.
 * To make it fill its parent, give it a height, as a `Card`:
 * `sx={{ height: "100%" }}` fills a parent of definite height, such as a Grid
 * item, which is stretched to its row, so frames in one Grid row are equally
 * tall. In a Grid item with `display: "flex"` the frame is stretched as a flex
 * item, without a height of its own. Its width and height include its
 * padding and border (`box-sizing: border-box`), so it fits its parent also
 * where `box-sizing` is `content-box`, e.g. on a page without MUI's
 * `CssBaseline`. A `max-height` on the parent does not limit the frame: it
 * encloses its content, and a parent with `overflow: auto` scrolls.
 *
 * The frame looks like an outlined MUI field: its border has the colour of
 * the field's outline, and its title the colour and size of the field's
 * shrunk label, `palette.text.secondary` at three quarters of the text's size
 * (see `smallLabel`). Both come from the theme's palette, so they follow a
 * dark palette and an app's own colours. A theme's `root` and `legend`
 * overrides replace them.
 *
 * Every other HTML attribute, `sx` and `ref` reach the fieldset. A framed
 * form control shows its state on the frame, as an outlined MUI field shows it
 * on its outline and label: `error` and `warning` draw the border and the
 * title in the state's colour, `required` and `dirty` follow the title in the
 * order of a MUI field, "Attachments *" and then the dirty marker's dot. Its
 * message goes below the frame, as an outlined field's helper text goes below
 * the outline, tied to the group with `aria-describedby`: screen readers read
 * it when focus enters the group. A frame without a title can be named by a
 * heading inside it with `aria-labelledby`.
 *
 * A frame that divides a page or dialog into sections, rather than framing a
 * form control, exposes its title as a heading with `headingComponent`, so
 * heading navigation finds the section. The title keeps the legend's look.
 *
 * Theme: `components.CcGroupBox.defaultProps` ({@link GroupBoxProps}),
 * `styleOverrides` per {@link GroupBoxClassKey} slot, and `variants`, which
 * apply to the fieldset. A variant's `props` match `label`,
 * `headingComponent`, `smallLabel`, `required`, `dirty`, `error`, `warning`
 * and the fieldset's HTML attributes after the theme's default props, with
 * `smallLabel` `true` and `required`, `dirty`, `error` and `warning` `false`
 * when they are not set.
 * A `props` function gets these props directly: there is no `ownerState`. A
 * variant reaches the legend through a nested selector.
 *
 * @example
 * <GroupBox
 *   label={t("files")}
 *   required
 *   dirty={dirty}
 *   error={!!errorMsg}
 *   aria-describedby={"files-error"}
 * >…</GroupBox>
 * <FormHelperTextCC id={"files-error"} error>{errorMsg}</FormHelperTextCC>
 *
 * @example
 * // sections of a read-only page below its level 2 heading, which heading
 * // navigation finds
 * <Typography variant={"h5"} component={"h2"}>{t("device")}</Typography>
 * <GroupBox label={t("service")} headingComponent={"h3"}>…</GroupBox>
 * <GroupBox label={t("regulatory")} headingComponent={"h3"}>…</GroupBox>
 *
 * @example
 * // frames of equal height in one Grid row
 * <Grid container spacing={2}>
 *   <Grid size={{ xs: 12, md: 6 }}>
 *     <GroupBox label={t("service")} sx={{ height: "100%" }}>…</GroupBox>
 *   </Grid>
 *   <Grid size={{ xs: 12, md: 6 }}>
 *     <GroupBox label={t("contract")} sx={{ height: "100%" }}>…</GroupBox>
 *   </Grid>
 * </Grid>
 *
 * @example
 * // a theme that gives frames with a small legend a tighter frame
 * createTheme({ components: { CcGroupBox: { variants: [{
 *   props: { smallLabel: true },
 *   style: { padding: 4, "& > legend": { paddingInline: 2 } },
 * }] } } });
 */
export default React.memo(GroupBox);
