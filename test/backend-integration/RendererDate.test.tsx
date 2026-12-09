import { afterEach, describe, expect, it, type Mock, vi } from "vitest";
import React from "react";
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
} from "@testing-library/react";
import { ThemeProvider, createTheme } from "@mui/material";
import { LocalizationProvider } from "@mui/x-date-pickers";
import { AdapterMoment } from "@mui/x-date-pickers/AdapterMoment";
import RendererDate from "../../src/backend-integration/Model/Types/Renderers/Material-UI/RendererDate";
import type ModelRenderParams from "../../src/backend-integration/Model/RenderParams";
import { normalizeDate } from "../../src/utils/dateOnlyUtils";

/**
 * `RendererDate` backs a non-nullable date field, but the field it renders can
 * still be emptied — by the clear button, or by deleting a single section. That
 * used to `throw` inside a React event handler.
 */

afterEach(cleanup);

const theme = createTheme();

interface Handlers {
	handleChange: Mock<ModelRenderParams<Date>["handleChange"]>;
	setEntryError: Mock<NonNullable<ModelRenderParams<Date>["setEntryError"]>>;
}

const handlers = (): Handlers => ({
	handleChange: vi.fn(),
	setEntryError: vi.fn(),
});

const renderParams = (
	value: Date,
	handlers: Handlers,
): ModelRenderParams<Date> => ({
	field: "birthday",
	value,
	initialValue: value,
	label: "Birthday",
	touched: false,
	dirty: false,
	autoFocus: false,
	visibility: {
		disabled: false,
		hidden: false,
		editable: true,
		readOnly: false,
		required: true,
		grid: false,
	},
	handleBlur: vi.fn(),
	setFieldTouched: vi.fn(),
	errorMsg: null,
	warningMsg: null,
	setError: vi.fn(),
	setFieldValue: vi.fn(),
	values: {},
	...handlers,
});

/** Renders the editable field and hands back the picker's `onChange` */
const renderEditable = (value: Date, handlers: Handlers) => {
	const renderer = new RendererDate();
	const element = renderer.render(renderParams(value, handlers));
	render(
		<ThemeProvider theme={theme}>
			<LocalizationProvider dateAdapter={AdapterMoment}>
				{element}
			</LocalizationProvider>
		</ThemeProvider>,
	);
	return renderer;
};

/**
 * Calls the picker's `onChange` the way the field does. Reaching into the
 * element tree keeps this independent of how the value gets emptied in the DOM,
 * which is the picker's business, not the renderer's.
 */
const emitChange = (renderer: RendererDate, value: Date, date: unknown) => {
	const h = handlers();
	const picker = renderer.render(renderParams(value, h)) as React.ReactElement<{
		onChange: (date: unknown) => void;
	}>;
	picker.props.onChange(date);
	return h;
};

describe("RendererDate", () => {
	const stored = normalizeDate(new Date(2026, 7, 12));

	it("[ISSUE-3474-ITEM-11] keeps the validation error of a rejected date after focus leaves the field", () => {
		const h = handlers();
		renderEditable(normalizeDate(new Date(2099, 7, 12)), h);
		render(<button type="button">outside</button>);
		// ArrowUp in the year gives 2100, past the picker's default maxDate
		const year = screen.getAllByRole("spinbutton")[2];
		act(() => {
			year.focus();
		});
		act(() => {
			fireEvent.keyDown(year, { key: "ArrowUp" });
		});
		expect(h.setEntryError).toHaveBeenLastCalledWith(
			"Please enter a valid date",
		);

		act(() => {
			screen.getByRole("button", { name: "outside" }).focus();
		});
		// the form still refuses to save the field: it shows 2100, not the stored day
		expect({
			year: year.textContent,
			error: h.setEntryError.mock.lastCall,
		}).toEqual({
			year: "2100",
			error: ["Please enter a valid date"],
		});
	});

	it("reports a validation error instead of throwing when emptied", () => {
		const renderer = renderEditable(stored, handlers());

		const h = emitChange(renderer, stored, null);

		// an error of the form's field, which validates the form
		expect(h.setEntryError).toHaveBeenCalledWith("Please enter a valid date");
		// the model value is left alone — there is no null to store
		expect(h.handleChange).not.toHaveBeenCalled();
	});

	it("clears the error again once a date is entered", async () => {
		const moment = (await import("moment")).default;
		const renderer = renderEditable(stored, handlers());

		emitChange(renderer, stored, null);

		const h = emitChange(renderer, stored, moment("2030-01-15"));

		expect(h.setEntryError.mock.calls).toEqual([[null]]);
		expect(h.handleChange).toHaveBeenCalledTimes(1);
		const emitted = h.handleChange.mock.calls[0][1];
		expect(emitted.toISOString()).toBe("2030-01-15T12:00:00.000Z");
	});
});
