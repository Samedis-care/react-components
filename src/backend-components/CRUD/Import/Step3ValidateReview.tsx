import React, { useEffect, useMemo } from "react";
import { CrudImporterStepProps } from "./index";
import GenericDataPreview from "./GenericDataPreview";
import convertImportRow, {
	getImportCreateValues,
	getImportFields,
	isImportCreate,
} from "./convertImportRow";
import { getImportValueErrors } from "./checkImportValue";
import isObjectEmpty from "../../../utils/isObjectEmpty";
import useAsyncMemo from "../../../utils/useAsyncMemo";
import useCCTranslations from "../../../utils/useCCTranslations";
import { dotInObject, getValueByDot } from "../../../utils/dotUtils";
import { Loader } from "../../../standalone";

type RecordT = [Record<string, unknown>, Record<string, string>, Error | null];

/**
 * The cells of a row in the review, one per key, in the row's order: the value of a dotted
 * field (nested in the record, `{ contact: { email } }`) under the field's name
 * (`"contact.email"`), in place of the object it is nested in, so that it shows in the
 * field's column; every other value under its own key, as it is (a localized text's object
 * included)
 * @param data The record of the row, or the worksheet row of a row whose conversion threw
 * @param dottedFields The model's field names that contain a dot
 */
const getReviewCells = (
	data: Record<string, unknown>,
	dottedFields: string[],
): Record<string, unknown> => {
	const cells: Record<string, unknown> = {};
	Object.entries(data).forEach(([key, value]) => {
		const nested = dottedFields.filter(
			(name) => name.startsWith(key + ".") && dotInObject(name, data),
		);
		if (nested.length === 0) cells[key] = value;
		nested.forEach((name) => (cells[name] = getValueByDot(name, data)));
	});
	return cells;
};

export const useImportStep3Logic = (props: CrudImporterStepProps) => {
	const { model, state, setState, validate, updateKey } = props;

	const { t } = useCCTranslations();

	// the factory never rejects: what fails for a record is kept in its row
	const { value: records } = useAsyncMemo<RecordT[]>(
		() =>
			Promise.all(
				state.data.map(async (record): Promise<RecordT> => {
					// the record step 4 writes; a row whose conversion throws shows the row
					let modelRecord: Record<string, unknown> | null = null;
					// the values step 4 cannot write, also shown when a validate throws
					let valueErrors: Record<string, string> = {};
					try {
						const row = convertImportRow(
							model,
							state.conversionScripts,
							record,
						);
						modelRecord = row.record;
						valueErrors = getImportValueErrors(model, row.record);
						// a row that creates a record has its fields without a value validated
						// empty; a row that may update keeps their stored values. A value step 4
						// cannot write is not handed to its field's validators.
						const validation = await model.validate(
							isImportCreate(updateKey, row.record)
								? getImportCreateValues(model, row)
								: row.record,
							undefined,
							isObjectEmpty(valueErrors)
								? undefined
								: Object.keys(model.fields).filter(
										(name) => !(name in valueErrors),
									),
						);
						return [
							modelRecord,
							{
								...(validate ? await validate(modelRecord) : {}),
								...validation,
								...valueErrors,
							},
							null,
						];
					} catch (e) {
						return [modelRecord ?? record, valueErrors, e as Error];
					}
				}),
			),
		[model, state.conversionScripts, state.data, updateKey],
	);

	// the model's field names with a dot: a record holds their values nested
	const dottedFields = useMemo(
		() => Object.keys(model.fields).filter((name) => name.includes(".")),
		[model.fields],
	);

	const recordsNormalized = useMemo(
		() =>
			(records ?? []).map((record) => {
				const [data, validation, error] = record;
				// verify that update key is unique in our import data set, otherwise we might create multiple records with the same update key
				const updateKey = props.updateKey;
				// read as step 4 reads it: a dotted key's value is nested in the record
				const keyValue = updateKey ? getValueByDot(updateKey, data) : undefined;
				if (updateKey && !(updateKey in validation) && keyValue) {
					const recordsWithUpdateKey = (records ?? []).filter(
						(r) => getValueByDot(updateKey, r[0]) === keyValue,
					);
					if (recordsWithUpdateKey.length > 1) {
						validation[updateKey] = t(
							"backend-components.crud.import.errors.update-key-not-uniq",
							{
								UPDATE_KEY: model.fields[updateKey].getLabel(),
							},
						);
					}
				}
				return {
					// a row whose conversion or validate threw is not "-" (no errors): the
					// review's filter on this column shows it, as it blocks the import
					validation_errors: isObjectEmpty(validation)
						? error
							? t("backend-components.crud.import.not_validated")
							: "-"
						: Object.entries(validation)
								.map(
									([name, error]) =>
										model.fields[name].getLabel() + ": " + error,
								)
								.join("; "),
					conversion_errors: error?.toString() ?? "-",
					...getReviewCells(data, dottedFields),
				};
			}),
		[dottedFields, model.fields, props.updateKey, records, t],
	);

	const everythingOkay = useMemo(
		() =>
			records
				? !records.find((record) => !isObjectEmpty(record[1]) || record[2])
				: false,
		[records],
	);
	useEffect(() => {
		setState((prev) => ({
			...prev,
			validationPassed: everythingOkay,
		}));
	}, [setState, everythingOkay]);

	return {
		records,
		recordsNormalized,
		everythingOkay,
	};
};

const Step3ValidateReview = (props: CrudImporterStepProps) => {
	const { model, state } = props;
	const { records, recordsNormalized, everythingOkay } =
		useImportStep3Logic(props);

	const { t } = useCCTranslations();

	// the error columns, then a column for every field the import converts, also for one
	// no row has a value for (its errors name it)
	const fields = useMemo(
		() => [
			"validation_errors",
			"conversion_errors",
			...getImportFields(model, state.conversionScripts),
		],
		[model, state.conversionScripts],
	);

	if (!records) return <Loader />;

	return (
		<GenericDataPreview
			model={model}
			data={recordsNormalized}
			fields={fields}
			existingDefinition={[
				...model.toDataGridColumnDefinition().map((columnDef) => ({
					...columnDef,
					filterable: true,
					sortable: true,
					isLocked: false,
					hidden: false,
				})),
				{
					field: "validation_errors",
					type: "string",
					headerName: t("backend-components.crud.import.validation_errors"),
					filterable: true,
					sortable: true,
					isLocked: false,
					hidden: false,
				},
				{
					field: "conversion_errors",
					type: "string",
					headerName: t("backend-components.crud.import.conversion_errors"),
					filterable: true,
					sortable: true,
					isLocked: false,
					hidden: false,
				},
			]}
			// the rows with an error: each says so in its validation errors
			defaultFilter={
				everythingOkay
					? []
					: [
							{
								field: "validation_errors",
								filter: {
									type: "notEqual",
									value1: "-",
									value2: "",
								},
							},
						]
			}
		/>
	);
};

export default React.memo(Step3ValidateReview);
