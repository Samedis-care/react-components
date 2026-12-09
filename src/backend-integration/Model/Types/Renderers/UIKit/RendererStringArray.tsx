import React from "react";
import { TextFieldProps, Typography } from "@mui/material";
import ModelRenderParams from "../../../RenderParams";
import {
	FormHelperTextCC,
	GroupBox,
	TextFieldWithHelp,
} from "../../../../../standalone";
import { TextFieldWithHelpProps } from "../../../../../standalone/UIKit/TextFieldWithHelp";
import TypeStringArray from "../../TypeStringArray";
import { useMountLogging } from "../../../../../utils";
import useCCTranslations from "../../../../../utils/useCCTranslations";
import addSlotAttributes from "../../../../../utils/internal/addSlotAttributes";

export type ModelDataTypeStringArrayRendererCCParams = Omit<
	TextFieldProps,
	| "name"
	| "value"
	| "label"
	| "multiline"
	| "placeholder"
	| "disabled"
	| "required"
	| "onChange"
	| "onBlur"
	| "error"
	| "autoFocus"
> &
	Omit<TextFieldWithHelpProps, "warning">;

/**
 * Renders text fields inside a group box
 *
 * A required field needs at least one entry: while the list is empty, its only
 * input, the one for a new entry, is required; once it has entries, no input is.
 * Its frame shows that it is required, with or without entries (GroupBox's
 * `required`): an asterisk after the label, and "Required" before the message in
 * the group's description. An error or a warning draws the frame and its label in
 * the message's colour (GroupBox's `error` and `warning`), and the message is shown
 * below the frame, as below the frame of a files or image field. A modified list
 * is marked once, on its frame (GroupBox's `dirty`): the dirty marker's dot after
 * the label, and "(modified)" in the group's name. Its entries have no label of
 * their own and are not marked.
 */
class RendererStringArray extends TypeStringArray {
	props?: ModelDataTypeStringArrayRendererCCParams;

	constructor(props?: ModelDataTypeStringArrayRendererCCParams) {
		super();

		this.props = props;
	}

	render(params: ModelRenderParams<string[]>): React.ReactElement {
		const { visibility, field, value, label } = params;

		if (visibility.disabled) return <></>;
		if (visibility.hidden) {
			return (
				<input
					type="hidden"
					name={field}
					value={this.stringify(value ?? [])}
					readOnly
					aria-hidden={"true"}
				/>
			);
		}
		if (visibility.editable) {
			if (visibility.grid) throw new Error("Not supported");

			return <RendererStringArrayComponent options={this.props} {...params} />;
		}
		return (
			<Typography noWrap={visibility.grid}>
				{!visibility.grid && `${label}: `}
				{(value ?? []).join("; ")}
			</Typography>
		);
	}
}

const RendererStringArrayComponent = (
	props: {
		options?: ModelDataTypeStringArrayRendererCCParams;
	} & ModelRenderParams<string[]>,
) => {
	const {
		options,
		visibility,
		field,
		value,
		label,
		handleChange,
		handleBlur,
		errorMsg,
		warningMsg,
		dirty,
		autoFocus,
		id,
		messageId,
		describedBy,
	} = props;

	useMountLogging(RendererStringArrayComponent);
	const { t } = useCCTranslations();

	const textField = (idx: number) => (
		<TextFieldWithHelp
			key={"input_" + idx}
			fullWidth
			{...options}
			name={`${field}`}
			value={value[idx] ?? ""}
			disabled={visibility.readOnly}
			// A required list needs at least one entry, not every input filled: only the
			// new entry of an empty list, then the list's only input, is required.
			required={visibility.required && value.length === 0}
			onChange={(evt: React.ChangeEvent<HTMLInputElement>) => {
				const newValue = [...value];
				newValue[idx] = evt.target.value;
				handleChange(field, newValue);
			}}
			onBlur={(evt: React.FocusEvent<HTMLInputElement>) => {
				handleChange(field, value.filter(Boolean));
				handleBlur(evt);
			}}
			// the entries show the list's error and warning; its dirty marker is on
			// the group box's legend only, as an entry has no label to mark
			error={!!errorMsg}
			warning={!!warningMsg}
			// the empty entry at the end, where a new value goes
			autoFocus={autoFocus && idx === value.length}
			// the group box's legend shows the label once for all entries
			slotProps={addSlotAttributes(options?.slotProps, "htmlInput", {
				"aria-label":
					idx === value.length
						? t(
								"backend-integration.model.types.renderers.string-array.new-entry",
								{ LABEL: label },
							)
						: t(
								"backend-integration.model.types.renderers.string-array.entry",
								{ LABEL: label, NUM: idx + 1 },
							),
			})}
		/>
	);

	return (
		<>
			<GroupBox
				label={label}
				id={id}
				aria-describedby={describedBy}
				required={visibility.required}
				error={!!errorMsg}
				warning={!!warningMsg}
				dirty={dirty}
			>
				{value.map((_, idx) => textField(idx)).concat(textField(value.length))}
			</GroupBox>
			<FormHelperTextCC
				id={messageId}
				error={!!errorMsg}
				warning={!!warningMsg}
			>
				{errorMsg || warningMsg}
			</FormHelperTextCC>
		</>
	);
};

export default RendererStringArray;
