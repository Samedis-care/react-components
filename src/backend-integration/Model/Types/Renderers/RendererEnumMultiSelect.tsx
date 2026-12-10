import React from "react";
import { FormHelperText, Typography } from "@mui/material";
import ModelRenderParams from "../../RenderParams";
import TypeEnumMulti, { AdvancedMultiEnumValue } from "../TypeEnumMulti";
import ccI18n from "../../../../i18n";
import {
	BaseSelectorData,
	FormControlFieldsetCC,
	getStringLabel,
	MultiSelectorData,
	MultiSelectProps,
} from "../../../../standalone";
import MultiSelect from "../../../../standalone/Selector/MultiSelect";
import uniqueArray from "../../../../utils/uniqueArray";
import { DistributiveOmit } from "../../../../utils/distributiveOmit";

export type RendererEnumMultiSelectProps = DistributiveOmit<
	MultiSelectProps<MultiSelectorData>,
	"label" | "selected" | "onLoad" | "onSelect" | "disabled" | "autoFocus"
>;

/**
 * Renders TypeEnumMulti as selector.
 * An invisible value is left out of the options unless the field holds it,
 * which then lists it with the other selected values, marked disabled
 * (isDisabled, as ModelDataTypeEnumSelectRenderer marks it): the user can
 * remove it, but not pick it again.
 */
class RendererEnumMultiSelect<
	T extends string = string,
> extends TypeEnumMulti<T> {
	props?: RendererEnumMultiSelectProps;

	constructor(
		values: AdvancedMultiEnumValue<T>[],
		props?: RendererEnumMultiSelectProps,
	) {
		super(values);
		this.props = props;
	}

	render(params: ModelRenderParams<T[]>): React.ReactElement {
		const {
			visibility,
			field,
			label,
			handleChange,
			handleBlur,
			errorMsg,
			warningMsg,
			dirty,
			autoFocus,
			id,
			messageId,
			value,
		} = params;

		if (visibility.disabled) return <></>;
		if (visibility.hidden) {
			return (
				<input
					type="hidden"
					name={field}
					value={value}
					readOnly
					aria-hidden={"true"}
				/>
			);
		}
		if (visibility.editable) {
			if (visibility.grid) throw new Error("Not supported");

			// the values the constructor took
			const data: BaseSelectorData[] = (
				this.values as AdvancedMultiEnumValue<T>[]
			)
				.filter((entry) => !entry.invisible || value.includes(entry.value))
				.map((entry) => ({
					...entry,
					label: entry.getLabel(),
					isDisabled: entry.invisible || entry.isDisabled,
				}));
			// the options are the enum's values
			const selected = data.filter((entry) => value.includes(entry.value as T));

			const onLoad = (query: string) => ({
				options: uniqueArray([
					...data.filter((entry) =>
						getStringLabel(entry).toLowerCase().startsWith(query.toLowerCase()),
					),
					...data.filter((entry) =>
						getStringLabel(entry).toLowerCase().includes(query.toLowerCase()),
					),
				]),
			});

			return (
				<FormControlFieldsetCC
					component={"fieldset"}
					required={visibility.required}
					fullWidth
					error={!!errorMsg}
					warning={!!warningMsg}
					dirty={dirty}
					onBlur={handleBlur}
					name={field}
				>
					<MultiSelect
						refreshToken={this.values.map((e) => e.value).join(",")}
						label={label}
						selected={selected}
						onLoad={onLoad}
						onSelect={(selected) =>
							handleChange(
								field,
								selected.map((entry) => entry.value as T),
							)
						}
						disabled={visibility.readOnly}
						{...this.props}
						dirty={dirty}
						autoFocus={autoFocus}
						autocompleteId={id}
						error={!!errorMsg}
						warning={!!warningMsg}
					/>
					<FormHelperText id={messageId}>
						{errorMsg || warningMsg}
					</FormHelperText>
				</FormControlFieldsetCC>
			);
		}
		return (
			<Typography>
				{!visibility.grid && `${label}: `}
				{value
					.map((enumValue) => {
						const valueInfo = this.values.find(
							(entry) => entry.value === enumValue,
						);
						return valueInfo
							? valueInfo.getLabel()
							: ccI18n.t(
									"backend-integration.model.types.renderers.enum.unknown",
								);
					})
					.join(", ")}
			</Typography>
		);
	}
}

export default RendererEnumMultiSelect;
