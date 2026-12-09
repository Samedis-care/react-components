import ccI18n from "../../i18n";
import {
	ModelFieldDefinition,
	ModelFieldName,
	PageVisibility,
} from "../../backend-integration";

/**
 * Whether a required field's value is missing: `null`, `undefined`, `""`, `false`, `NaN`, an
 * empty array and an invalid date are, `0` is a value
 * @param value The field's value
 * @returns true for a value that `validatePresence` refuses
 */
export const isMissingValue = (value: unknown): boolean =>
	value == null ||
	value === "" ||
	value === false ||
	(typeof value === "number" && isNaN(value)) ||
	(Array.isArray(value) && value.length === 0) ||
	(value instanceof Date && isNaN(value.getTime()));

/**
 * Validate that the given value is present: `null`, `undefined`, `""`, `false`, `NaN`, an
 * empty array and an invalid date get the `utils.validation.required` message with the
 * field's label ("The Title field is required").
 * `0` is a value, so a required number may be zero. `false` is not: a boolean field starts as
 * `false`, so a required checkbox or switch must be ticked, as a native required checkbox must
 * be checked. A yes/no field where "no" is an answer always holds a value and needs no
 * presence check.
 * @remarks The validator of a required field: a `required` visibility only marks the field
 *          (see Visibility.required).
 */
const validatePresence = <
	TypeT,
	KeyT extends ModelFieldName,
	VisibilityT extends PageVisibility,
	CustomT,
>(
	value: TypeT,
	values: Record<string, unknown>,
	fieldDef: Pick<
		ModelFieldDefinition<TypeT, KeyT, VisibilityT, CustomT>,
		"getLabel"
	>,
): Promise<string | null> | string | null => {
	if (isMissingValue(value)) {
		return ccI18n.t("utils.validation.required", {
			attribute: fieldDef.getLabel(),
		});
	}
	return null;
};

export default validatePresence;
