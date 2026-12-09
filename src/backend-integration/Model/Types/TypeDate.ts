import React from "react";
import Type from "../Type";
import { ModelRenderParams } from "../index";
import FilterType from "../FilterType";
import {
	formatDateOnly,
	normalizeDate,
	toDateOnly,
} from "../../../utils/dateOnlyUtils";
import ccI18n from "../../../i18n";
import getCurrentLocale from "../../../utils/getCurrentLocale";
import moment from "moment";

/**
 * Type for non-nullable dates
 */
abstract class TypeDate implements Type<Date> {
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
		return "date";
	}

	getDefaultValue(): Date {
		return normalizeDate(new Date());
	}

	stringify(value: Date): string {
		return formatDateOnly(value, getCurrentLocale(ccI18n));
	}

	serialize = (value: Date): unknown => {
		return value.toISOString();
	};

	deserialize = (value: unknown): Date => {
		return toDateOnly(value as string);
	};

	/**
	 * Formatting helper used in date renderers
	 * @param value The user input
	 * @returns The formatted value
	 */
	static format = (value: string): string => {
		// convert format to __/__/____
		let format = moment()
			.locale(getCurrentLocale(ccI18n))
			.localeData()
			.longDateFormat("L")
			.replace(/[DMY]/gm, "_");

		// get numeric values from user input
		const values = value.replace(/([^0-9])/gm, "");

		if (values.length === 0) return "";

		// replace _ in format with user input values
		let vI = 0;
		for (let i = 0; i < format.length && vI < values.length; ++i) {
			if (format[i] === "_") {
				format = format.replace("_", values[vI++]);
			}
		}

		return format;
	};
}

export default TypeDate;
