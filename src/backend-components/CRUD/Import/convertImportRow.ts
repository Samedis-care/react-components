import { ModelRecord, ModelUnknown } from "../../../backend-integration";
import { getVisibility } from "../../../backend-integration/Model/Visibility";
import deepAssign from "../../../utils/deepAssign";
import deepClone from "../../../utils/deepClone";
import { dotToObject, getValueByDot } from "../../../utils/dotUtils";
import { CrudImporterState, isFieldImportable } from "./index";
import normalizeImportValue from "./normalizeImportValue";

/**
 * One row of the worksheet, converted by convertImportRow
 */
export interface ConvertedImportRow {
	/**
	 * The model record of the row: the record step 3 validates and step 4 writes. Every
	 * conversion result except `undefined`, dotted field names nested.
	 */
	record: ModelRecord<ModelUnknown>;
	/**
	 * The importable fields whose conversion's result is `undefined`, left out of record: a
	 * row that updates a record keeps their stored values, a row that creates one is
	 * validated with them empty (see getImportCreateValues)
	 */
	unset: string[];
}

/**
 * The fields the import converts: the importable fields (isFieldImportable) that have a
 * conversion, in the model's order. convertImportRow runs their conversions, and the
 * review (step 3) shows a column for each, also for one no row has a value for.
 * @param model The model to import into
 * @param conversionScripts The conversion per field name
 * @returns The field names, dotted ones ("contact.email") as the model names them
 */
export const getImportFields = (
	model: ModelUnknown,
	conversionScripts: CrudImporterState["conversionScripts"],
): string[] =>
	Object.entries(model.fields)
		.filter(
			([name, field]) =>
				isFieldImportable(name, field) && !!conversionScripts[name],
		)
		.map(([name]) => name);

/**
 * Converts one row of the uploaded worksheet into the model record of the import: the
 * record step 3 validates and step 4 writes.
 *
 * Runs the conversion of every field getImportFields lists (the importable fields with a
 * conversion) once and passes its result through normalizeImportValue. A result of
 * `undefined` is left out of the record and its field listed in unset; a field without a
 * conversion is left out too, but not listed. Every other result is kept, `null`, `""`,
 * `0` and `false` included. Dotted field names ("contact.email") are written nested.
 * @param model The model to import into
 * @param conversionScripts The conversion per field name
 * @param row The row of the worksheet
 * @returns The model record and the fields whose conversion found no value
 * @throws The error of a conversion that throws
 */
const convertImportRow = (
	model: ModelUnknown,
	conversionScripts: CrudImporterState["conversionScripts"],
	row: CrudImporterState["data"][number],
): ConvertedImportRow => {
	const record: ModelRecord<ModelUnknown> = {};
	const unset: string[] = [];
	getImportFields(model, conversionScripts).forEach((name) => {
		const value = normalizeImportValue(
			model.fields[name],
			conversionScripts[name].scriptFn(row),
		);
		if (value === undefined) {
			unset.push(name);
			return;
		}
		deepAssign(record, dotToObject(name, value));
	});
	return { record, unset };
};

/**
 * Whether a row creates a record whatever the backend holds: the import has no update key
 * (CrudImportProps.updateKey), or the row's record has no value for it (`undefined`,
 * `null` or `""`). Step 4 looks every other row up by its update key value: it updates the
 * record that has it, and creates one only when none does.
 * @param updateKey The update key of the import
 * @param record The record of the row (ConvertedImportRow.record)
 */
export const isImportCreate = (
	updateKey: string | undefined,
	record: ModelRecord<ModelUnknown>,
): boolean => {
	if (!updateKey) return true;
	const value = getValueByDot(updateKey, record);
	return value === undefined || value === null || value === "";
};

/**
 * The values a row that creates a record is validated with: its record, and each field of
 * unset that the create form asks for (create visibility not disabled) with the value its
 * type gives a new record (the type's getDefaultValue: `""` for text, `null` for a nullable
 * type, `[]` for a multi-select, an enum's default value). Model.validate skips a field
 * without a value, so this way a required field the row has no value for is refused, as
 * the create form refuses it left empty. The import still leaves these fields out of the
 * record it writes.
 * @param model The model to import into
 * @param row The converted row
 * @returns A copy of the record with the empty values added
 */
export const getImportCreateValues = (
	model: ModelUnknown,
	row: ConvertedImportRow,
): ModelRecord<ModelUnknown> => {
	const { record, unset } = row;
	// the record is the one step 4 writes: the empty values go into a copy
	const values = deepClone(record);
	unset.forEach((name) => {
		const field = model.fields[name];
		if (getVisibility(field.visibility.create, record, record).disabled) return;
		deepAssign(values, dotToObject(name, field.type.getDefaultValue()));
	});
	return values;
};

export default convertImportRow;
