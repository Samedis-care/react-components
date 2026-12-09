import ccI18n from "../../i18n";
import {
	ModelFieldDefinition,
	ModelFieldName,
	PageVisibility,
} from "../../backend-integration";
import validatePresence from "./validatePresence";

/**
 * A hint that the field is empty: the values `validatePresence` refuses (`0` is a value)
 * get the `utils.validation.missing` message with the field's label ("The Title field is
 * missing"), e.g. as a field's `validateHint`
 */
const validatePresenceOptional = <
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
	return validatePresence(value, values, fieldDef)
		? ccI18n.t("utils.validation.missing", {
				attribute: fieldDef.getLabel(),
			})
		: null;
};

export default validatePresenceOptional;
