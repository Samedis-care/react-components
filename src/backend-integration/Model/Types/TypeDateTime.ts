import React from "react";
import Type from "../Type";
import { ModelRenderParams } from "../index";
import FilterType from "../FilterType";
import ccI18n from "../../../i18n";
import getCurrentLocale from "../../../utils/getCurrentLocale";
import { formatDateTime } from "../../../utils/internal/dateTimeFormat";

/**
 * Type for non-nullable dates with time
 */
abstract class TypeDateTime implements Type<Date> {
	abstract render(params: ModelRenderParams<Date>): React.ReactElement;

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

	getDefaultValue(): Date {
		return new Date();
	}

	/**
	 * Writes the date and time as the renderers show it, in the current
	 * locale: the short date the date renderers show and the time as the
	 * locale writes it, with its AM/PM on a 12-hour clock
	 * (`01/05/2026, 1:30:07 PM` in en-US, `05.01.2026, 13:30:07` in de-DE)
	 * @param value The date and time
	 * @returns The text
	 */
	stringify(value: Date): string {
		return formatDateTime(value, getCurrentLocale(ccI18n));
	}

	serialize = (value: Date): unknown => {
		return value.toISOString();
	};

	deserialize = (value: unknown): Date => {
		return new Date(value as string);
	};
}

export default TypeDateTime;
