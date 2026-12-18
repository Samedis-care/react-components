import { describe, expect, it } from "vitest";
import {
	Model,
	ModelDataTypeDecimalCurrencyRendererCC,
	ModelDataTypeStringRendererCC,
	ModelVisibilityDisabled,
	ModelVisibilityEdit,
} from "../../src/backend-integration";
import MockConnector from "../../src/stories/test-utils/MockConnector";

/**
 * A price shown in euros and stored in cents: its filter values are converted
 * as its records are, by a method that reads the type's own setting
 */
class CentsType extends ModelDataTypeDecimalCurrencyRendererCC {
	factor = 100;

	serializeFilterValue(value: string): string {
		const euros = Number(value);
		return value.trim() === "" || Number.isNaN(euros)
			? value
			: String(Math.round(euros * this.factor));
	}
}

const VISIBILITY = {
	overview: ModelVisibilityEdit,
	edit: ModelVisibilityEdit,
	create: ModelVisibilityEdit,
};

const createModel = () =>
	new Model(
		"filter-value-serialize-" + Math.random().toString(16),
		{
			name: {
				type: new ModelDataTypeStringRendererCC(),
				getLabel: () => "Name",
				visibility: VISIBILITY,
				filterable: true,
				customData: null,
			},
			price: {
				type: new CentsType({ currency: "EUR" }),
				getLabel: () => "Price",
				visibility: VISIBILITY,
				filterable: true,
				customData: null,
			},
			// not in the overview: a column of toDataGridColumnDefinition(true) only
			cost: {
				type: new CentsType({ currency: "EUR" }),
				getLabel: () => "Cost",
				visibility: { ...VISIBILITY, overview: ModelVisibilityDisabled },
				filterable: true,
				customData: null,
			},
		},
		new MockConnector([]),
	);

describe("Model.toDataGridColumnDefinition", () => {
	it("[FOUND-FILTER-VALUE-SERIALIZE] copies the type's serializeFilterValue into the column, bound to the type", () => {
		const columns = createModel().toDataGridColumnDefinition();
		const price = columns.find((column) => column.field === "price")!;
		expect(price.serializeFilterValue).toBeTypeOf("function");
		expect(price.serializeFilterValue!("499.99")).toBe("49999");
	});

	it("[FOUND-FILTER-VALUE-SERIALIZE] copies it for the columns outside the overview too (includeHidden)", () => {
		const model = createModel();
		expect(
			model
				.toDataGridColumnDefinition()
				.some((column) => column.field === "cost"),
		).toBe(false);
		const cost = model
			.toDataGridColumnDefinition(true)
			.find((column) => column.field === "cost")!;
		expect(cost.serializeFilterValue!("0.5")).toBe("50");
	});

	it("[FOUND-FILTER-VALUE-SERIALIZE] a column whose type has no serializeFilterValue has none", () => {
		const name = createModel()
			.toDataGridColumnDefinition()
			.find((column) => column.field === "name")!;
		expect(name.serializeFilterValue).toBeUndefined();
	});
});
