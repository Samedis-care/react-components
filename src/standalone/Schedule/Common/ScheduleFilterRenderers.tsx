import React, { useId, useState } from "react";
import {
	ScheduleFilterDefinitionSelect,
	ScheduleFilterDefinitionSwitch,
} from "./DayContents";
import { InputLabel, styled } from "@mui/material";
import combineClassNames from "../../../utils/combineClassNames";
import visuallyHidden from "../../../utils/internal/visuallyHidden";

const ScheduleFilterRenderer = (
	props: Omit<
		ScheduleFilterRendererSelectProps | ScheduleFilterRendererSwitchProps,
		"value"
	> & { value: string | boolean } & Pick<
			ScheduleFilterRendererSelectProps,
			"hideLabel"
		>,
) => {
	const type = props.type;
	if (type === "select")
		return (
			<ScheduleFilterRendererSelect
				{...(props as ScheduleFilterRendererSelectProps)}
			/>
		);
	if (type === "checkbox")
		return (
			<ScheduleFilterRendererSwitch
				{...(props as ScheduleFilterRendererSwitchProps)}
			/>
		);
	throw new Error(`Invalid filter type: ${type as string}`);
};

const StyledSelect = styled("select", {
	name: "CcScheduleFilterRendererSelect",
	slot: "root",
})(({ theme }) => ({
	border: "none",
	backgroundColor: "transparent",
	cursor: "pointer",
	width: "100%",
	"&.Cc-scrollable": {
		color: theme.palette.primary.contrastText,
	},
}));

// the theme's InputLabel, shrunk: looks like the label of a text field that has a value
const StyledSelectLabel = styled(InputLabel, {
	name: "CcScheduleFilterRendererSelect",
	slot: "label",
})(({ theme }) => ({
	// the shrink transform draws the label at 75 % of its box: the box is 133 % wide, as
	// MUI lets a shrunk label be, so the drawn label is as wide as its place, and the
	// select starts below the drawn label, not a quarter line further down
	width: "133%",
	marginBottom: "-0.25lh",
	"&.Cc-scrollable": {
		color: theme.palette.primary.contrastText,
	},
	// hidden from sight, kept as the select's name for screen readers: a 1px box in the
	// top left corner of the nearest positioned ancestor, out of the layout's flow, not
	// moved out of that corner by the shrink transform
	"&.CcScheduleFilterRendererSelect-labelHidden": {
		...visuallyHidden,
		transform: "none",
	},
}));

interface ScheduleFilterRendererSelectProps extends Pick<
	ScheduleFilterDefinitionSelect,
	"type" | "label" | "options"
> {
	/**
	 * The name of the filter
	 */
	name: string;
	/**
	 * The current value
	 */
	value: string;
	/**
	 * The change handler
	 */
	onChange: React.ChangeEventHandler<HTMLSelectElement>;
	/**
	 * render inline?
	 */
	inline?: "scrollable" | "weekly";
	/**
	 * Hides the label from sight: it takes no room and stays the select's
	 * accessible name, read by screen readers. Default: false (shown above
	 * the select).
	 */
	hideLabel?: boolean;
}

const ScheduleFilterRendererSelect = (
	props: ScheduleFilterRendererSelectProps,
) => {
	const id = useId();
	const className = combineClassNames([
		props.inline === "scrollable" && "Cc-scrollable",
	]);
	const labelClassName = combineClassNames([
		className,
		props.hideLabel && "CcScheduleFilterRendererSelect-labelHidden",
	]);
	return (
		<>
			<StyledSelectLabel
				htmlFor={id}
				shrink
				disableAnimation
				className={labelClassName}
			>
				{props.label}
			</StyledSelectLabel>
			<StyledSelect
				id={id}
				value={props.value}
				name={props.name}
				onChange={props.onChange}
				className={className}
			>
				{Object.entries(props.options).map(([value, label]) => (
					<option value={value} key={value}>
						{label}
					</option>
				))}
			</StyledSelect>
		</>
	);
};

interface ScheduleFilterRendererSwitchProps extends Pick<
	ScheduleFilterDefinitionSwitch,
	"type" | "label"
> {
	/**
	 * The name of the filter
	 */
	name: string;
	/**
	 * The current value
	 */
	value: boolean;
	/**
	 * The change handler
	 */
	onChange: React.ChangeEventHandler<HTMLInputElement>;
	/**
	 * render inline?
	 */
	inline?: "scrollable" | "weekly";
}

const ScheduleFilterRendererSwitch = (
	props: ScheduleFilterRendererSwitchProps,
) => {
	const [id] = useState(Math.random().toString().substring(2));

	return (
		<>
			<input
				type={"checkbox"}
				id={id}
				name={props.name}
				checked={props.value}
				onChange={props.onChange}
			/>
			<label htmlFor={id}>{props.label}</label>
		</>
	);
};

export default React.memo(ScheduleFilterRenderer);
