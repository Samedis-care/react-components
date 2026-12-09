import { describe, expect, it } from "vitest";
import { ModelDataTypeEnumMultiCheckboxRendererMUI } from "../../src/backend-integration/Model/Types/Renderers/Material-UI";

/**
 * The MUI multi-checkbox enum renderer's class, under the name devtools, stack traces and
 * `constructor.name` show for it.
 */
describe("ModelDataTypeEnumMultiCheckboxRendererMUI: class name", () => {
	it("[ISSUE-3501-ITEM-52] is named RendererEnumMultiCheckbox, not RendererEnumRadio like the radio renderer", () => {
		const renderer = new ModelDataTypeEnumMultiCheckboxRendererMUI([
			{ value: "a", getLabel: () => "A" },
		]);
		expect(ModelDataTypeEnumMultiCheckboxRendererMUI.name).toBe(
			"RendererEnumMultiCheckbox",
		);
		expect(renderer.constructor.name).toBe("RendererEnumMultiCheckbox");
	});
});
