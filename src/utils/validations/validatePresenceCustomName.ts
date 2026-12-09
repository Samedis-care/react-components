import i18n from "i18next";
import { isMissingValue } from "./validatePresence";

/**
 * validatePresence, but with a custom label (instead of the field label): it refuses the same
 * values (`0` is a value, `false` is not)
 * @param name The i18n key for getting the custom label
 */
const validatePresenceCustomName =
	<TypeT>(name: string) =>
	(value: TypeT): string | null => {
		if (isMissingValue(value)) {
			return i18n.t("utils.validation.required", {
				attribute: i18n.t(name),
			});
		}
		return null;
	};

export default validatePresenceCustomName;
