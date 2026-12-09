import React from "react";
import Type from "../Type";
import { ModelRenderParams } from "../index";
import FilterType from "../FilterType";
import ccI18n from "../../../i18n";
import getCurrentLocale from "../../../utils/getCurrentLocale";
import { ToLocaleStringCalendarOptions } from "../../../constants";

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

	stringify(value: Date): string {
		return value.toLocaleString(
			getCurrentLocale(ccI18n),
			ToLocaleStringCalendarOptions,
		);
	}

	serialize = (value: Date): unknown => {
		return value.toISOString();
	};

	deserialize = (value: unknown): Date => {
		return new Date(value as string);
	};
}

export default TypeDateTime;
