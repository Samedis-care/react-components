import React, { useCallback, useEffect, useRef } from "react";
import {
	FormControlLabel,
	FormControlLabelProps,
	styled,
	Typography,
	TypographyProps,
} from "@mui/material";
import useCCThemeProps from "../../utils/internal/useCCThemeProps";
import wrapperRootShouldForwardProp from "../../utils/internal/wrapperRootShouldForwardProp";

export interface ComponentWithLabelProps extends Omit<
	FormControlLabelProps,
	"label"
> {
	/**
	 * The caption, as a plain string. It wraps at its spaces where it has less
	 * room than its text needs (e.g. in a row of captioned buttons on a phone),
	 * and a `"\n"` in it starts a new line (`white-space: pre-line`).
	 */
	labelText: string;
	/**
	 * Typography variant of the caption. Like `labelDisplay` and `labelAlign`,
	 * it styles the caption of `labelText` only: a plain `label` ignores it,
	 * also when a theme's `defaultProps` set it.
	 * @default "caption"
	 */
	labelVariant?: TypographyProps["variant"];
	/**
	 * CSS `display` of the caption. Where the caption sits relative to the
	 * control is set by `labelPlacement`.
	 * @default "block"
	 */
	labelDisplay?: "block" | "inline";
	/**
	 * Text alignment of the caption
	 * @default away from the control: "right" for `labelPlacement="start"`,
	 * "left" for "end" (MUI's default placement), "center" for "top" and
	 * "bottom"
	 */
	labelAlign?: TypographyProps["align"];
	/**
	 * custom class name to apply to root
	 */
	className?: string;
	/**
	 * Class names added to the slots: `root`, the `<label>`, and `label`, the
	 * caption shown for `labelText`. Given a `label` instead of `labelText`,
	 * ComponentWithLabel takes MUI's `FormControlLabelProps`, and `classes`
	 * takes FormControlLabel's keys (`label`, `disabled`, `asterisk`, …).
	 */
	classes?: Partial<Record<ComponentWithLabelClassKey, string>>;
	/**
	 * Called once per click on the control or on its caption (a keyboard
	 * activation of the control is a click too), with that click; its
	 * `currentTarget` is the `<label>` root. For a click on the caption, the
	 * label then forwards a click to the control (it toggles a checkbox, it
	 * clicks a button): that click doesn't call `onClick` again and is stopped
	 * at the label if `onClick` stopped the first one. `preventDefault()` keeps
	 * the label from forwarding the click.
	 */
	onClick?: React.MouseEventHandler<HTMLLabelElement>;
}

const StyledFormControlLabel = styled(FormControlLabel, {
	name: "CcComponentWithLabel",
	slot: "root",
	// FormControlLabel applies `classes`, which a root slot would keep back
	shouldForwardProp: wrapperRootShouldForwardProp,
})({});

const Label = styled(Typography, {
	name: "CcComponentWithLabel",
	slot: "label",
})({
	// wraps at spaces where the caption has less room than its text needs;
	// keeps the line breaks of the text
	whiteSpace: "pre-line",
});

/**
 * Keys of the theme's `components.CcComponentWithLabel.styleOverrides`, also
 * the keys of the `classes` prop:
 * - `root`: the `<label>` (MUI's FormControlLabel)
 * - `label`: the caption shown for `labelText`
 *
 * No slot receives an `ownerState`: a function override is called with the
 * theme. Theme `variants` style the root and match its props, which are all
 * of ComponentWithLabel's but `labelText`, `labelVariant`, `labelDisplay`
 * and `labelAlign`; a `props` function gets them directly.
 */
export type ComponentWithLabelClassKey = "root" | "label";

/** What the click on the caption did, for the click the label forwards */
interface ForwardedClick {
	/**
	 * `onClick` stopped the click on the caption, so the forwarded click
	 * stops at the label as well
	 */
	stopped: boolean;
}

const ComponentWithLabel = (
	inProps: ComponentWithLabelProps | FormControlLabelProps,
) => {
	let props = useCCThemeProps({ props: inProps, name: "CcComponentWithLabel" });
	const { onClick } = props;

	// A click on the caption reaches the <label> twice: as itself, and as the
	// click the label's activation behavior then sends to its control, which
	// bubbles back up. onClick gets the first one only. The browser sends the
	// second click in the same task, but after the microtasks of the first
	// one's handlers have run, so the mark is dropped by a timeout.
	const forwardedClick = useRef<ForwardedClick | null>(null);
	const forwardedClickTimeout = useRef<number | undefined>(undefined);
	useEffect(() => () => window.clearTimeout(forwardedClickTimeout.current), []);
	const handleClick = useCallback(
		(evt: React.MouseEvent<HTMLLabelElement>) => {
			const label = evt.currentTarget;
			const control = label.control;
			const forwarded = forwardedClick.current;
			if (forwarded && evt.target === control) {
				forwardedClick.current = null;
				if (forwarded.stopped) evt.stopPropagation();
				return;
			}
			onClick?.(evt);
			if (
				control &&
				label.contains(control) &&
				!control.contains(evt.target as Node) &&
				!evt.isDefaultPrevented()
			) {
				// the label forwards this click to the control, unless a later
				// handler cancels it, the control is disabled or the click is on
				// other interactive content in the label
				forwardedClick.current = { stopped: evt.isPropagationStopped() };
				window.clearTimeout(forwardedClickTimeout.current);
				forwardedClickTimeout.current = window.setTimeout(() => {
					forwardedClick.current = null;
				});
			}
		},
		[onClick],
	);

	// The caption's props never reach FormControlLabel, which would put them
	// on the <label>. With a plain label they do nothing, also where a
	// theme's defaultProps set them for every ComponentWithLabel.
	const { labelVariant, labelDisplay, labelAlign, ...formControlLabelProps } =
		props as typeof props &
			Pick<
				ComponentWithLabelProps,
				"labelVariant" | "labelDisplay" | "labelAlign"
			>;
	let label: FormControlLabelProps["label"];

	if ("labelText" in formControlLabelProps) {
		const { labelText, ...propsCopy } = formControlLabelProps;
		// `label` is the caption's; FormControlLabel would put it on the
		// Typography it wraps the caption in as well
		const { label: labelClassName, ...formControlLabelClasses } =
			propsCopy.classes ?? {};
		const labelPlacement = props.labelPlacement || "end";
		label = (
			<Label
				variant={labelVariant ?? "caption"}
				sx={{ display: labelDisplay ?? "block" }}
				align={
					labelAlign ??
					({
						start: "right",
						end: "left",
						top: "center",
						bottom: "center",
					}[labelPlacement] as TypographyProps["align"])
				}
				className={labelClassName}
			>
				{labelText}
			</Label>
		);
		props = { ...propsCopy, classes: formControlLabelClasses, label: "" };
	} else {
		label = formControlLabelProps.label;
		props = formControlLabelProps;
	}
	return (
		<StyledFormControlLabel
			{...props}
			label={label}
			onClick={onClick && handleClick}
		/>
	);
};

export default React.memo(ComponentWithLabel);
