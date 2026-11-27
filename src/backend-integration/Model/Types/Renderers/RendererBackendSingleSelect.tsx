import React from "react";
import { FormHelperText } from "@mui/material";
import { ModelIdFilterData, ModelRecord, ModelUnknown } from "../../Model";
import ModelRenderParams from "../../RenderParams";
import TypeId from "../TypeId";
import { BackendSingleSelectProps } from "../../../../backend-components/Selector/BackendSingleSelect";
import { FormControlFieldsetCC } from "../../../../standalone";
import {
	FormBackendSingleSelect,
	FormBackendSingleSelectProps,
} from "../../../../backend-components/Selector/FormSelectors";
import { DistributiveOmit } from "../../../../utils/distributiveOmit";

type OmitProperties =
	"selected" | "onSelect" | "disabled" | "model" | "initialData" | "autoFocus";

/**
 * The params of ModelDataTypeBackendSingleSelectRenderer: the props of the
 * FormBackendSingleSelect it renders while the field is editable, except those
 * it takes from the field (selected, onSelect, disabled, model, initialData,
 * autoFocus). It also sets dirty, error, warning and autocompleteId from the
 * field, and puts the relation model's query key in front of refreshToken.
 * @typeParam M The field's relation model (its getRelationModel)
 */
export type RendererBackendSingleSelectProps<M extends ModelUnknown> =
	DistributiveOmit<
		FormBackendSingleSelectProps<M>,
		OmitProperties | "modelFetch"
	> & {
		/**
		 * The model the select fetches records through, e.g. to batch requests
		 * (BackendSingleSelect's modelFetch); the relation model if omitted. Or a
		 * function that returns it from the record's values, called on every
		 * render of the field, like the model field's getRelationModel
		 */
		modelFetch?:
			| BackendSingleSelectProps<M>["modelFetch"]
			| ((
					data: Record<string, unknown>,
			  ) => BackendSingleSelectProps<M>["modelFetch"]);
	};

/**
 * Renders TypeId, the id of one record of the field's relation model (the
 * field's getRelationModel), as a backend single select
 * (FormBackendSingleSelect): a drop-down that searches the relation model's
 * records. The grid filters the field by the same model.
 * @remarks Renders the field in a form only: in a grid cell and when the field
 *          is not editable it throws, as it does without a relation model.
 */
class RendererBackendSingleSelect<M extends ModelUnknown> extends TypeId {
	idFilter?: ModelIdFilterData;
	private readonly props: RendererBackendSingleSelectProps<M>;

	constructor(props: RendererBackendSingleSelectProps<M>) {
		super();
		this.props = props;
		// the grid's ID filter selects records of the same relation model
		this.idFilter = {
			...props,
			lru: undefined,
			onAddNew: undefined,
			defaultQuery: undefined,
			classes: undefined,
			endAdornment: undefined,
			modelFetch: props.modelFetch as unknown as ModelUnknown,
		} as ModelIdFilterData;
	}

	render(params: ModelRenderParams<string | null>): React.ReactElement {
		const {
			visibility,
			field,
			value,
			values,
			label,
			handleChange,
			handleBlur,
			errorMsg,
			warningMsg,
			dirty,
			autoFocus,
			id,
			messageId,
			relationData,
			relationModel,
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
					"Type BackendMultiSelect requires relation model: " + field,
				);

			const modelFetch =
				typeof this.props.modelFetch === "function"
					? this.props.modelFetch(values)
					: this.props.modelFetch;

			const typedRelationModel = relationModel as unknown as M;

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
					<FormBackendSingleSelect<M>
						selected={value}
						label={label}
						onSelect={(value) => handleChange(field, value)}
						disabled={visibility.readOnly}
						required={visibility.required}
						model={typedRelationModel}
						// the form's relations hold deserialized records of the relation model
						initialData={relationData as ModelRecord<M>[] | undefined}
						{...this.props}
						dirty={dirty}
						autoFocus={autoFocus}
						autocompleteId={id}
						error={!!errorMsg}
						warning={!!warningMsg}
						modelFetch={modelFetch}
						refreshToken={
							JSON.stringify(relationModel.getReactQueryKeyFetchAll()) +
							this.props.refreshToken
						}
					/>
					<FormHelperText id={messageId}>
						{errorMsg || warningMsg}
					</FormHelperText>
				</FormControlFieldsetCC>
			);
		}

		throw new Error("view-only rendering not supported");
	}
}

export default RendererBackendSingleSelect;
