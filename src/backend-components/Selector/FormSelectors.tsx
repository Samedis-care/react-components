import React, { useCallback } from "react";
import {
	BaseSelectorData,
	BaseSelectorProps,
	MultiSelectorData,
} from "../../standalone";
import { useFormContextLite } from "../Form";
import BackendSingleSelect, {
	BackendSingleSelectProps,
} from "./BackendSingleSelect";
import BackendMultiSelect, {
	BackendMultiSelectProps,
} from "./BackendMultiSelect";
import { ModelUnknown } from "../../backend-integration";
import { DistributiveOmit } from "../../utils/distributiveOmit";

interface WithoutFormContext<DataT extends BaseSelectorData> {
	onAddNew?: BaseSelectorProps<DataT, false>["onAddNew"];
}

interface WithFormContext<DataT extends BaseSelectorData> {
	/**
	 * Handler of the add-new entry, which is listed only when this is set
	 * @param data The current values of the surrounding Form (`getFieldValues()`), e.g.
	 *        to prefill the new record
	 * @returns The entry of the created record, which is then selected (added to the
	 *          selection, in a multi select), or null if the user cancelled
	 */
	onAddNew?: (
		data: Record<string, unknown>,
	) => ReturnType<NonNullable<BaseSelectorProps<DataT, false>["onAddNew"]>>;
}

/**
 * A selector's props, with `onAddNew` called with the surrounding Form's current values
 */
export type WithSelectorFormContextProps<
	PropsT,
	DataT extends BaseSelectorData,
> = DistributiveOmit<PropsT, keyof WithoutFormContext<DataT>> &
	WithFormContext<DataT>;

const WithSelectorFormContext = <
	DataT extends BaseSelectorData,
	PropsT extends WithoutFormContext<DataT>,
>(
	SelectorComponent: React.ComponentType<PropsT>,
) =>
	function WithSelectorFormContext(
		props: WithSelectorFormContextProps<PropsT, DataT>,
	) {
		const { onAddNew } = props;
		const { getFieldValues } = useFormContextLite<ModelUnknown>();
		const handleAddNew: WithFormContext<DataT>["onAddNew"] =
			useCallback((): ReturnType<
				NonNullable<WithoutFormContext<DataT>["onAddNew"]>
			> => {
				if (!onAddNew) return null;
				return onAddNew(getFieldValues());
			}, [getFieldValues, onAddNew]);

		// PropsT can be a union (the switch props), which the spread keeps apart; the cast
		// puts the form-aware onAddNew back in place
		const patchedProps = {
			...props,
			onAddNew: onAddNew ? handleAddNew : undefined,
		} as unknown as PropsT;

		return <SelectorComponent {...patchedProps} />;
	};

/**
 * Props of FormBackendSingleSelect: BackendSingleSelect's, with `onAddNew` called with
 * the Form's current values
 */
export type FormBackendSingleSelectProps<M extends ModelUnknown> =
	WithSelectorFormContextProps<BackendSingleSelectProps<M>, BaseSelectorData>;
/**
 * BackendSingleSelect inside a Form: `onAddNew` is called with the form's current
 * values. Needs a Form around it, also without `onAddNew` (it throws otherwise).
 */
export const FormBackendSingleSelect = <M extends ModelUnknown>(
	props: FormBackendSingleSelectProps<M>,
) => WithSelectorFormContext(BackendSingleSelect<M>)(props);

/**
 * Props of FormBackendMultiSelect: BackendMultiSelect's, with `onAddNew` called with
 * the Form's current values
 */
export type FormBackendMultiSelectProps<
	M extends ModelUnknown,
	DataT extends MultiSelectorData,
> = WithSelectorFormContextProps<BackendMultiSelectProps<M, DataT>, DataT>;
/**
 * BackendMultiSelect inside a Form: `onAddNew` is called with the form's current
 * values. Needs a Form around it, also without `onAddNew` (it throws otherwise).
 */
export const FormBackendMultiSelect = <
	M extends ModelUnknown,
	DataT extends MultiSelectorData,
>(
	props: FormBackendMultiSelectProps<M, DataT>,
) => WithSelectorFormContext(BackendMultiSelect<M, DataT>)(props);
