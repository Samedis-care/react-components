import React from "react";
import Type from "../Type";
import { ModelRenderParams } from "../index";
import FilterType from "../FilterType";
import ccI18n from "../../../i18n";
import getCurrentLocale from "../../../utils/getCurrentLocale";
import { ToLocaleStringCalendarOptions } from "../../../constants";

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

	stringify(value: Date | null): string {
		return value
			? value.toLocaleString(
					getCurrentLocale(ccI18n),
					ToLocaleStringCalendarOptions,
				)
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
