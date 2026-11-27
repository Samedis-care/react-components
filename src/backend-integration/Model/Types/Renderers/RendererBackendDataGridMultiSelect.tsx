import React from "react";
import { FormControl } from "@mui/material";
import { ModelUnknown } from "../../Model";
import ModelRenderParams from "../../RenderParams";
import BackendDataGridMultiSelect, {
	BackendDataGridMultiSelectProps,
} from "../../../../backend-components/Selector/BackendDataGridMultiSelect";
import { FormHelperTextCC } from "../../../../standalone/UIKit/MuiFieldState";
import TypeIds from "../TypeIds";

type OmitProperties = "selected" | "onChange" | "readOnly" | "model";

/**
 * Renders an ids field (TypeIds) editable as a BackendDataGridMultiSelect over the
 * field's relation model (getRelationModel): a grid with a checkbox per record. It
 * passes the field's label, value, onChange and read-only state, and puts the relation
 * model's query key (getReactQueryKeyFetchAll: its name and cache keys) in front of
 * forceRefreshToken, so a relation model for other data (other cache keys, e.g. built
 * from other record values through getRelationModelValues) reloads the rows, while one
 * rebuilt for the same data (e.g. with the labels of another language) keeps them
 * without a request.
 */
class RendererBackendDataGridMultiSelect<
	M extends ModelUnknown,
> extends TypeIds {
	private readonly props?: Omit<
		BackendDataGridMultiSelectProps<M>,
		OmitProperties
	>;

	/**
	 * @param props The props of the BackendDataGridMultiSelect, except those it takes
	 *              from the field (selected, onChange, readOnly, model); a
	 *              forceRefreshToken is put after the relation model's query key
	 */
	constructor(
		props?: Omit<BackendDataGridMultiSelectProps<M>, OmitProperties>,
	) {
		super();
		this.props = props;
	}

	render(params: ModelRenderParams<string[]>): React.ReactElement {
		const {
			visibility,
			field,
			label,
			handleChange,
			handleBlur,
			errorMsg,
			warningMsg,
			relationModel,
			value,
		} = params;

		if (visibility.disabled) return <></>;
		if (visibility.hidden) {
			return (
				<input
					type="hidden"
					name={field}
					value={this.stringify(value)}
					readOnly
					aria-hidden={"true"}
				/>
			);
		}
		if (visibility.editable) {
			if (visibility.grid) throw new Error("Not supported");

			if (!relationModel)
				throw new Error(
					"Type BackendDataGridMultiSelect requires relation model: " + field,
				);

			return (
				<FormControl
					required={visibility.required}
					fullWidth
					error={!!errorMsg}
					onBlur={handleBlur}
					data-name={field}
					style={{ height: "100%" }}
				>
					<BackendDataGridMultiSelect
						label={label}
						selected={value}
						// the field's relation model is the M this renderer was created for
						model={relationModel as M}
						onChange={(value) => handleChange(field, value)}
						readOnly={visibility.readOnly}
						{...this.props}
						// a relation model for other data (other cache keys) reloads the rows,
						// one rebuilt for the same data keeps them
						forceRefreshToken={
							JSON.stringify(relationModel.getReactQueryKeyFetchAll()) +
							(this.props?.forceRefreshToken ?? "")
						}
					/>
					<FormHelperTextCC error={!!errorMsg} warning={!!warningMsg}>
						{errorMsg || warningMsg}
					</FormHelperTextCC>
				</FormControl>
			);
		}

		throw new Error("view-only rendering not supported");
	}
}

export default RendererBackendDataGridMultiSelect;
