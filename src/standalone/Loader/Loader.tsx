import React from "react";
import {
	CircularProgress,
	CircularProgressProps,
	styled,
	SxProps,
	Theme,
	Typography,
	TypographyProps,
} from "@mui/material";
import useCCThemeProps from "../../utils/internal/useCCThemeProps";
import { useTranslation } from "react-i18next";
import combineClassNames from "../../utils/combineClassNames";
import ccI18n from "../../i18n";

/**
 * Props of {@link Loader}. Besides its own props, the Loader takes the HTML
 * attributes of a `div` (`id`, `style`, `data-*`, `aria-*`, event handlers,
 * ...) and passes them to its `root` slot, the status region, except
 * `aria-label` and `aria-labelledby`, which name the spinner's progressbar
 * instead of `text` or the default name. `color` is not the HTML attribute but
 * the spinner's color.
 */
export interface LoaderProps extends Omit<
	React.HTMLAttributes<HTMLDivElement>,
	"children" | "color"
> {
	/**
	 * Optional status message to show, already translated. It is a paragraph
	 * (`<p>`), never a heading, whatever `typographyVariant` it has. It wraps
	 * to the Loader's width, also inside a word that is wider than that, so a
	 * long translated word does not make the page scroll sideways. It also names
	 * the spinner's progressbar, unless `aria-label` or `aria-labelledby` is
	 * set. Without it (`undefined` or `""`) the progressbar is named
	 * "Loading…", in the library's current language. Text and progressbar are
	 * the content of the Loader's status region, so a changed text is
	 * announced (see `aria-live`).
	 */
	text?: string;
	/**
	 * Typography variant of `text`: any variant MUI's `Typography` takes,
	 * including `"inherit"` and the variants a theme adds through
	 * `TypographyPropsVariantOverrides`. Ignored without `text`. It sets the
	 * text's look, not its element: the text stays a `<p>`, also in the
	 * variants that `Typography` renders as a heading (`h1`-`h6`,
	 * `subtitle1`, `subtitle2`).
	 * @default "h6"
	 */
	typographyVariant?: TypographyProps["variant"];
	/**
	 * Size of the spinner, as `size` of MUI's `CircularProgress`: a number in
	 * px, or a string with a CSS unit (`"3rem"`). It sets the spinner's width
	 * and height; the `theme.spacing(2)` above and below the spinner stays. The
	 * theme's `styleOverrides.progress` cannot size the spinner, because
	 * CircularProgress sets its size inline: set this prop instead, or
	 * `components.CcLoader.defaultProps.size` for every Loader of an app.
	 * @default 40
	 */
	size?: CircularProgressProps["size"];
	/**
	 * Color of the spinner, as `color` of MUI's `CircularProgress`: a palette
	 * color of the theme (`"primary"`, `"secondary"`, `"error"`, `"info"`,
	 * `"success"`, `"warning"`, or one the theme adds through
	 * `CircularProgressPropsColorOverrides`), or `"inherit"`, the text color
	 * around the Loader, such as the contrast text color of a primary-colored
	 * surface. It does not color `text`, which always has the text color
	 * around the Loader.
	 * @default "primary"
	 */
	color?: CircularProgressProps["color"];
	/**
	 * Class name added to the `root` slot. As on MUI components, the styles
	 * of `styled(Loader)` and of a parent's theme slot that is a Loader
	 * (FormLoaderOverlay's `loader`) arrive this way and win over the Loader's
	 * own `root` styles.
	 */
	className?: string;
	/**
	 * Class names added to the Loader's slots, one per {@link LoaderClassKey}:
	 * `root` (together with `className`), `innerWrapper` and `progress`
	 */
	classes?: Partial<Record<LoaderClassKey, string>>;
	/**
	 * System styles for the `root` slot, as on MUI components
	 */
	sx?: SxProps<Theme>;
	/**
	 * Accessible name of the spinner's progressbar. It replaces the name the
	 * Loader gives it otherwise: `text`, or without text "Loading…" in the
	 * library's current language.
	 */
	"aria-label"?: string;
	/**
	 * Id (or space-separated ids) of the element(s) whose text names the
	 * spinner's progressbar. Like `aria-label`, it replaces `text` and the
	 * default name, and it wins over `aria-label`.
	 */
	"aria-labelledby"?: string;
	/**
	 * Politeness of the Loader's status region. The `root` slot has
	 * `role="status"`, which makes its content (the text and the named
	 * progressbar) a polite status message. Set `"off"` where many Loaders
	 * show at once, such as one per chart on a dashboard, so that they do not
	 * each announce themselves: the Loader stays a status, and its progressbar
	 * keeps its name.
	 * @default "polite", implied by `role="status"` (no attribute is set)
	 */
	"aria-live"?: React.AriaAttributes["aria-live"];
}

/**
 * Props of the root slot: `text`, `typographyVariant`, `size` and `color`, so
 * that theme `variants` can match them (they do not reach the DOM), and the
 * HTML attributes the Loader passes on
 */
type LoaderRootProps = Pick<
	LoaderProps,
	"text" | "typographyVariant" | "size" | "color"
>;

/**
 * What MUI keeps off the DOM of a root slot, plus the Loader's own props
 */
const ROOT_PROPS_NOT_FORWARDED = new Set<PropertyKey>([
	"text",
	"typographyVariant",
	"size",
	"color",
	"ownerState",
	"theme",
	"sx",
	"as",
	"classes",
]);

const Root = styled("div", {
	name: "CcLoader",
	slot: "root",
	shouldForwardProp: (prop) => !ROOT_PROPS_NOT_FORWARDED.has(prop),
})<LoaderRootProps>({
	// in flow, so that a parent of automatic height makes room for the content;
	// a parent with a definite height is filled, its content centered
	display: "flex",
	flexDirection: "column",
	justifyContent: "center",
	height: "100%",
	width: "100%",
});

// text and spinner as one block; the padding is equal above and below, so
// centering the block centers text and spinner
const InnerWrapper = styled("div", { name: "CcLoader", slot: "innerWrapper" })(
	({ theme }) => ({
		alignItems: "center",
		display: "flex",
		flexDirection: "column",
		gap: theme.spacing(1),
		// a word wider than the Loader (a German compound on a phone) breaks
		// inside, and does not widen the Loader or the page
		overflowWrap: "anywhere",
		padding: theme.spacing(2, 0),
		textAlign: "center",
		width: "100%",
	}),
);

const Progress = styled(CircularProgress, {
	name: "CcLoader",
	slot: "progress",
})({});

/**
 * Theme style slots of {@link Loader}
 * (`components.CcLoader.styleOverrides.<slot>`), and the keys of its
 * `classes` prop:
 * - `root`: the outermost box, 100% of the parent's width and height, a flex
 *   column that centers `innerWrapper` vertically, and the Loader's status
 *   region (`role="status"`). It gets `className`, `sx` and the HTML
 *   attributes the Loader passes on. Theme
 *   `components.CcLoader.variants` apply to it. They match the Loader's
 *   `text`, `typographyVariant`, `size` and `color` after theme
 *   `defaultProps`, with `typographyVariant` `"h6"`, `size` `40` and `color`
 *   `"primary"` when they are not set.
 * - `innerWrapper`: the block of text and spinner: a flex column that
 *   centers them horizontally, with `theme.spacing(1)` between them and
 *   `theme.spacing(2)` of padding above and below. It sets
 *   `overflow-wrap: anywhere`, so the text breaks inside a word that is wider
 *   than the Loader.
 * - `progress`: the MUI `CircularProgress`. Its size comes from the `size`
 *   prop: CircularProgress sets its width and height inline, so a `width` or
 *   `height` here has no effect.
 */
export type LoaderClassKey = "root" | "innerWrapper" | "progress";

/**
 * Name of the progressbar without text while the library's translations are
 * still loading
 */
const DEFAULT_NAME = "Loading…";

/**
 * The Loader is a Suspense fallback, also the app's while it boots, so its
 * translation must not suspend: until the translations have loaded it uses
 * {@link DEFAULT_NAME}, then re-renders
 */
const TRANSLATION_OPTIONS = { i18n: ccI18n, useSuspense: false };

const Loader = (inProps: LoaderProps) => {
	const props = useCCThemeProps({ props: inProps, name: "CcLoader" });
	const {
		text,
		typographyVariant: typographyVariantProp,
		size: sizeProp,
		color: colorProp,
		className,
		classes,
		"aria-label": ariaLabel,
		"aria-labelledby": ariaLabelledBy,
		...rootProps
	} = props;
	const typographyVariant = typographyVariantProp ?? "h6";
	const size = sizeProp ?? 40;
	const color = colorProp ?? "primary";
	const { t, ready } = useTranslation("translation", TRANSLATION_OPTIONS);
	const textId = React.useId();

	// a name the caller gives wins; otherwise the text names the progressbar,
	// and without text the default name does
	let progressLabel = ariaLabel;
	let progressLabelledBy = ariaLabelledBy;
	if (!ariaLabel && !ariaLabelledBy) {
		progressLabel = undefined;
		progressLabelledBy = undefined;
		if (text) progressLabelledBy = textId;
		else progressLabel = ready ? t("standalone.loader.label") : DEFAULT_NAME;
	}

	return (
		<Root
			role={"status"}
			{...rootProps}
			text={text}
			typographyVariant={typographyVariant}
			size={size}
			color={color}
			className={combineClassNames([className, classes?.root])}
		>
			<InnerWrapper className={classes?.innerWrapper}>
				{text && (
					<Typography id={textId} variant={typographyVariant} component={"p"}>
						{text}
					</Typography>
				)}
				<Progress
					size={size}
					color={color}
					className={classes?.progress}
					aria-label={progressLabel}
					aria-labelledby={progressLabelledBy}
				/>
			</InnerWrapper>
		</Root>
	);
};

/**
 * Indeterminate loading indicator: a MUI `CircularProgress` with an optional
 * status `text` above it, centered in its parent. The spinner is 40px and in
 * the theme's primary color unless `size` and `color` say otherwise.
 *
 * Layout: text and spinner form one block. In a parent with a definite height
 * (a fixed height, or a box that a flex or grid layout stretches) the Loader
 * fills the parent and centers that block in it; a block taller than the
 * parent overflows it equally above and below. In a parent of automatic
 * height the Loader is as tall as the block: without text the spinner's
 * `size` and 16px above and below it (72px at the default size), and with
 * text the text's height and 8px more (at MUI's default spacing).
 *
 * For a spinner inside a button, a menu or list item, or a line of text, use
 * MUI's `CircularProgress` directly: the Loader is a block that fills its
 * parent and keeps 16px above and below the spinner.
 *
 * Styling: `className`, `sx`, `style` and the other HTML attributes go to
 * the `root` slot, `classes` to the slot of each key, so `styled(Loader)`
 * styles the outer box.
 *
 * Accessibility: the `root` slot is a polite status region
 * (`role="status"`) around text and spinner, so screen readers announce the
 * loading; `aria-live="off"` silences it where many Loaders show at once.
 * The text is a paragraph, not a heading, in every `typographyVariant`.
 * Nothing in it is focusable. The spinner is a `progressbar`, named by
 * `text`, or without text "Loading…" in the library's current language.
 * `aria-label` and `aria-labelledby` replace that name. A status region
 * that mounts together with its content is not announced by every screen
 * reader: a message that must be heard belongs in a status region the app
 * keeps mounted. The Loader sets no `aria-busy`; that belongs on the region
 * whose content is loading. The Loader does not suspend, also not before
 * the library's translations have loaded, so it can be a Suspense fallback.
 *
 * Theme: `components.CcLoader.defaultProps` ({@link LoaderProps}, such as
 * `size` and `color` for every Loader of an app),
 * `components.CcLoader.styleOverrides` per {@link LoaderClassKey} slot, and
 * `components.CcLoader.variants`, which apply to the `root` slot.
 */
export default React.memo(Loader);
