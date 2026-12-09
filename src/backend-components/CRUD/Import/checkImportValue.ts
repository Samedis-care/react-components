import {
	ModelFieldDefinitionUnknown,
	ModelRecord,
	ModelUnknown,
} from "../../../backend-integration";
import TypeMultiEnum from "../../../backend-integration/Model/Types/TypeEnumMulti";
import ccI18n from "../../../i18n";
import { getValueByDot } from "../../../utils/dotUtils";

/**
 * Checks that a conversion's result is a value of the field's type that the import can
 * write, by its type's filter type (getFilterType):
 * - `"string"`: a string
 * - `"enum"`: a string, and an array of strings for a multi-enum
 *   (ModelDataTypeEnumMultiSelectRenderer)
 * - `"number"`: a finite number: not `NaN` (as `Number("abc")` gives) or `Infinity`, which
 *   JSON sends as `null`
 * - `"date"`: a Date
 * - `"boolean"`: `true` or `false`
 * - `"currency"`: none, a currency cannot be imported yet
 *
 * `null` passes, except for a multi-enum. A Date must be valid for every field: an Invalid
 * Date (as `new Date("n/a")` gives) cannot be written. The results of other filter types
 * pass. The field's validators (its type's validate and its own) are not run.
 * @param field The field the result is for
 * @param value The conversion's result
 * @returns Why the value cannot be written (translated), or null when it passes
 */
const checkImportValue = (
	field: ModelFieldDefinitionUnknown,
	value: unknown,
): string | null => {
	switch (field.type.getFilterType()) {
		case "enum":
			if (field.type instanceof TypeMultiEnum) {
				if (
					!Array.isArray(value) ||
					!value.every((entry) => typeof entry === "string")
				)
					return ccI18n.t(
						"backend-components.crud.import.validations.string_array",
					);
			} else if (value != null && typeof value !== "string")
				return ccI18n.t("backend-components.crud.import.validations.string");
			break;
		case "string":
			if (value != null && typeof value !== "string")
				return ccI18n.t("backend-components.crud.import.validations.string");
			break;
		case "number":
			if (
				value != null &&
				(typeof value !== "number" || !Number.isFinite(value))
			)
				return ccI18n.t("backend-components.crud.import.validations.number");
			break;
		case "currency":
			if (value != null)
				return ccI18n.t(
					"backend-components.crud.import.validations.currency_unsupported",
				);
			break;
		case "date":
			if (value != null && !(value instanceof Date))
				return ccI18n.t("backend-components.crud.import.validations.date");
			break;
		case "boolean":
			if (value != null && typeof value !== "boolean")
				return ccI18n.t("backend-components.crud.import.validations.boolean");
			break;
	}
	if (value instanceof Date && isNaN(value.getTime()))
		return ccI18n.t("backend-components.crud.import.validations.valid_date");
	return null;
};

/**
 * The values of a row's record that the import cannot write (checkImportValue), by field
 * name
 * @param model The model to import into
 * @param record The record of the row (ConvertedImportRow.record)
 * @returns Why each refused value cannot be written; empty when every value passes. A field
 *          the record has no value for (`undefined`) is not checked.
 */
export const getImportValueErrors = (
	model: ModelUnknown,
	record: ModelRecord<ModelUnknown>,
): Record<string, string> => {
	const errors: Record<string, string> = {};
	Object.entries(model.fields).forEach(([name, field]) => {
		const value = getValueByDot(name, record);
		if (value === undefined) return;
		const error = checkImportValue(field, value);
		if (error) errors[name] = error;
	});
	return errors;
};

export default checkImportValue;
