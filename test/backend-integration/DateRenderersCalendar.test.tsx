import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import ccI18n from "../../src/i18n";
import type ModelRenderParams from "../../src/backend-integration/Model/RenderParams";
import MuiRendererDate from "../../src/backend-integration/Model/Types/Renderers/Material-UI/RendererDate";
import MuiRendererDateNullable from "../../src/backend-integration/Model/Types/Renderers/Material-UI/RendererDateNullable";
import UIKitRendererDate from "../../src/backend-integration/Model/Types/Renderers/UIKit/RendererDate";
import UIKitRendererDateNullable from "../../src/backend-integration/Model/Types/Renderers/UIKit/RendererDateNullable";
import RendererDateTime from "../../src/backend-integration/Model/Types/Renderers/UIKit/RendererDateTime";
import RendererDateTimeNullable from "../../src/backend-integration/Model/Types/Renderers/UIKit/RendererDateTimeNullable";
import { parseDateOnly } from "../../src/utils/dateOnlyUtils";

/**
 * The model's date and date-time renderers write dates in the Gregorian
 * calendar and Latin digits, which the date pickers take, also in a locale
 * whose own are others: Intl writes uz-AF's dates in the Persian calendar and
 * Eastern Arabic digits (2026-01-05 is ۱۴۰۴-۱۰-۱۵).
 */

/** A date field's value: a date-only value, or an instant at a local time */
const DAY = parseDateOnly("2026-01-05");
const INSTANT = new Date(2026, 0, 5, 13, 30, 7);

/** A grid cell's params: the value, shown, not edited */
const cell = <T,>(value: T): ModelRenderParams<T> => ({
	field: "due_at",
	value,
	initialValue: value,
	label: "Due",
	touched: false,
	dirty: false,
	autoFocus: false,
	visibility: {
		disabled: false,
		hidden: false,
		editable: false,
		readOnly: true,
		required: false,
		grid: true,
	},
	handleChange: vi.fn(),
	handleBlur: vi.fn(),
	setFieldTouched: vi.fn(),
	errorMsg: null,
	warningMsg: null,
	setError: vi.fn(),
	setFieldValue: vi.fn(),
	values: {},
});

/** A date or date-time renderer, which also stringifies a value of its type */
interface DateRenderer<T> {
	render(params: ModelRenderParams<T>): ReactElement;
	stringify(value: T): string;
}

/** A case: what the renderer shows of the value in a grid cell, and its text */
const shows = <T,>(
	name: string,
	renderer: DateRenderer<T>,
	value: T,
	shownAs: string,
): [
	name: string,
	view: () => ReactElement,
	text: () => string,
	shownAs: string,
] => [
	name,
	() => renderer.render(cell(value)),
	() => renderer.stringify(value),
	shownAs,
];

const CASES = [
	shows("Material-UI RendererDate", new MuiRendererDate(), DAY, "2026-01-05"),
	shows(
		"Material-UI RendererDateNullable",
		new MuiRendererDateNullable(),
		DAY,
		"2026-01-05",
	),
	shows("UIKit RendererDate", new UIKitRendererDate(), DAY, "2026-01-05"),
	shows(
		"UIKit RendererDateNullable",
		new UIKitRendererDateNullable(),
		DAY,
		"2026-01-05",
	),
	shows(
		"UIKit RendererDateTime",
		new RendererDateTime(),
		INSTANT,
		"2026-01-05 13:30:07",
	),
	shows(
		"UIKit RendererDateTimeNullable",
		new RendererDateTimeNullable(),
		INSTANT,
		"2026-01-05 13:30:07",
	),
];

beforeEach(async () => {
	await act(async () => {
		await ccI18n.changeLanguage("uz-AF");
	});
});
afterEach(async () => {
	cleanup();
	// a real switch changes the shared instance and the detector's cache
	await ccI18n.changeLanguage("en-US");
	localStorage.clear();
});

describe("the model's date renderers in uz-AF", () => {
	it.each(CASES)(
		"[ISSUE-3474-ITEM-41] %s shows the Gregorian date in Latin digits",
		(_, view, _text, shownAs) => {
			const { container } = render(view());
			expect(container.textContent).toBe(shownAs);
		},
	);

	it.each(CASES)(
		"[ISSUE-3474-ITEM-41] %s stringifies the Gregorian date in Latin digits",
		(_, _view, text, shownAs) => {
			expect(text()).toBe(shownAs);
		},
	);
});
