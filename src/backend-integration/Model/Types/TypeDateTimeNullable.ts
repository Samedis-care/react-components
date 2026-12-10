import React from "react";
import Type from "../Type";
import { ModelRenderParams } from "../index";
import FilterType from "../FilterType";
import ccI18n from "../../../i18n";
import getCurrentLocale from "../../../utils/getCurrentLocale";
import { formatDateTime } from "../../../utils/internal/dateTimeFormat";

/**
 * Type for nullable dates
 */
abstract class TypeDateTimeNullable implements Type<Date | null> {
	abstract render(params: ModelRenderParams<Date | null>): React.ReactElement;

	/**
	 * Accepts every value. An entry the field's picker rejects is no value of the type:
	 * the renderer reports it as an error of the form's field (`setEntryError` of the render
	 * params), which every form keeps for itself.
	 * @returns null
	 */
	validate(): string | null {
		return null;
	}

	getFilterType(): FilterType {
		return "datetime";
	}

	getDefaultValue(): Date | null {
		return null;
	}

	/**
	 * Writes the date and time as the renderers show it, in the current
	 * locale: the short date the date renderers show and the time as the
	 * locale writes it, with its AM/PM on a 12-hour clock
	 * (`01/05/2026, 1:30:07 PM` in en-US, `05.01.2026, 13:30:07` in de-DE)
	 * @param value The date and time, or null
	 * @returns The text; for null, the translated "not set"
	 */
	stringify(value: Date | null): string {
		return value
			? formatDateTime(value, getCurrentLocale(ccI18n))
			: ccI18n.t("backend-integration.model.types.date-nullable.not-set");
	}

	serialize = (value: Date | null): unknown => {
		if (!value) return null;
		return value.toISOString();
	};

	deserialize = (value: unknown): Date | null => {
		if (value) return new Date(value as string);
		return null;
	};
}

export default TypeDateTimeNullable;
