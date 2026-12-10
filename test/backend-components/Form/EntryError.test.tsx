import { describe, expect, it, vi } from "vitest";
import React, { useState } from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { computeAccessibleDescription } from "dom-accessibility-api";
import { Framework } from "../../../src/framework";
import Form from "../../../src/backend-components/Form/Form";
import FormField from "../../../src/backend-components/Form/Field";
import DefaultErrorComponent from "../../../src/backend-components/Form/DefaultErrorComponent";
import ValidationError from "../../../src/backend-components/Form/ValidationError";
import MockConnector from "../../../src/stories/test-utils/MockConnector";
import {
	ModelDataTypeDateNullableRendererCC,
	ModelDataTypeDecimalCurrencyRendererCC,
	ModelDataTypeDecimalRendererCC,
	ModelDataTypeIntegerRendererCC,
	ModelFieldDefinitionUnknown,
	ModelUnknown,
	ModelVisibilityHidden,
} from "../../../src/backend-integration";
import validatePresence from "../../../src/utils/validations/validatePresence";
import {
	capture,
	editRequired,
	loaded,
	makeModel,
	mountForm,
	recordData,
	settle,
	setupFormTests,
	Sink,
	trySubmit,
} from "./formFixture";

/**
 * A date the picker rejects (after its maxDate, …) is kept in the field, but the picker
 * does not report it as the value: the form still holds the previous one. The rejection
 * has to be an error of that form's field, whichever type instance renders it, so the
 * form refuses the save with it, and it must not reach another form of the same model.
 */

setupFormTests();

/** The latest day the limited date types accept, a date-only value (12:00 UTC) */
const LIMIT = new Date("2020-06-15T12:00:00.000Z");
const ENTRY_ERROR = "Please enter a valid date";

/** The fixture's records, with an empty date `due` */
const records = () => recordData().map((record) => ({ ...record, due: null }));

/**
 * The model of the fixture with a nullable date `due`, rendered by the UIKit renderer
 * @param type The model's own type of `due`
 * @param extra More of the field's definition, e.g. `{ validate }`
 * @param connector The connector, by default one holding records()
 */
const dateModel = (
	type = new ModelDataTypeDateNullableRendererCC(),
	extra: Partial<ModelFieldDefinitionUnknown> = {},
	connector = new MockConnector(records()),
): ModelUnknown =>
	makeModel({}, connector, {
		due: {
			type,
			getLabel: () => "Due",
			visibility: editRequired,
			customData: null,
			...extra,
		},
	});

const focus = (element: Element) => {
	act(() => {
		(element as HTMLElement).focus();
	});
};

/** The field group of the date field labelled "Due" inside the container */
const dueGroup = (container: HTMLElement = document.body) =>
	within(container).getByRole("group", { name: /^Due/ });

/**
 * Enters a date into the empty date field from the keyboard, one ArrowUp per section,
 * which gives a day of the current year, after LIMIT, and leaves the field
 */
const enterDateAfterLimit = async (container: HTMLElement = document.body) => {
	for (const section of within(dueGroup(container)).getAllByRole(
		"spinbutton",
	)) {
		focus(section);
		act(() => {
			fireEvent.keyDown(section, { key: "ArrowUp" });
		});
	}
	focus(within(container).getByRole("button", { name: "outside" }));
	await settle();
};

/**
 * Changes the title, so the form has a change to save: a form without one does not
 * submit at all
 * @param sink The form's sink
 */
const changeTitle = async (sink: Sink) => {
	act(() => sink.ctx!.setFieldValue("title", "changed"));
	await settle();
};

/** The page: `due` with the given FormField props, and a button to leave the field to */
const page = (sink: Sink, field: () => React.ReactNode) =>
	capture(sink, () => (
		<>
			{field()}
			<button type="button">outside</button>
		</>
	));

describe("a date the picker rejects", () => {
	it.each([
		["a required field", true],
		["a field that may be empty", false],
	])(
		"[ISSUE-3501-ITEM-68] in %s whose type comes from FormField overrides, marks the field invalid and refuses the save with its own error",
		async (_case, isRequired) => {
			const connector = new MockConnector(records());
			const update = vi.spyOn(connector, "update");
			const sink: Sink = {};
			mountForm(
				dateModel(
					undefined,
					isRequired ? { validate: validatePresence } : {},
					connector,
				),
				page(sink, () => (
					<FormField
						name="due"
						overrides={{
							type: new ModelDataTypeDateNullableRendererCC({
								maxDate: LIMIT,
							}),
						}}
					/>
				)),
			);
			await loaded(sink);

			await enterDateAfterLimit();
			await changeTitle(sink);

			// read before the submit, whose error dialog hides the page
			const invalid = dueGroup().getAttribute("aria-invalid");
			const message = computeAccessibleDescription(dueGroup());
			const error = await trySubmit(sink);
			expect({
				invalid,
				message,
				refusedWith: (error as ValidationError | null)?.result,
				saved: update.mock.calls.length,
			}).toEqual({
				invalid: "true",
				message: ENTRY_ERROR,
				refusedWith: { due: ENTRY_ERROR },
				saved: 0,
			});
		},
	);

	it("[ISSUE-3501-ITEM-68] in one form does not refuse the save of another form of the same model", async () => {
		const connector = new MockConnector(records());
		const update = vi.spyOn(connector, "update");
		// one model, and with it one type instance, for both forms, as a model created at
		// module level is
		const model = dateModel(
			new ModelDataTypeDateNullableRendererCC({ maxDate: LIMIT }),
			{},
			connector,
		);
		const first: Sink = {};
		const second: Sink = {};
		const formOf = (id: string, sink: Sink) => (
			<div data-testid={"form-" + id}>
				<Form
					model={model}
					id={id}
					errorComponent={DefaultErrorComponent}
					customProps={undefined}
					disableRouting
				>
					{page(sink, () => (
						<FormField name="due" />
					))}
				</Form>
			</div>
		);
		render(
			<Framework>
				{formOf("1", first)}
				{formOf("2", second)}
			</Framework>,
		);
		await loaded(first);
		await loaded(second, "T2");

		await enterDateAfterLimit(screen.getByTestId("form-1"));
		await changeTitle(first);
		await changeTitle(second);

		expect({
			first: ((await trySubmit(first)) as ValidationError | null)?.result,
			second: await trySubmit(second),
			saved: update.mock.calls.map(([record]) => record.id),
		}).toEqual({
			first: { due: ENTRY_ERROR },
			second: null,
			saved: ["2"],
		});
	});

	it("[ISSUE-3501-ITEM-68] does not validate the form once the form unmounts with it", async () => {
		const validate = vi.fn(() => null);
		const sink: Sink = {};
		const { unmount } = mountForm(
			dateModel(new ModelDataTypeDateNullableRendererCC({ maxDate: LIMIT }), {
				validate,
			}),
			page(sink, () => <FormField name="due" />),
		);
		await loaded(sink);
		await enterDateAfterLimit();
		expect(sink.ctx?.errors).toEqual({ due: ENTRY_ERROR });
		const validations = validate.mock.calls.length;

		unmount();
		await settle();

		expect(validate).toHaveBeenCalledTimes(validations);
	});

	it("[ISSUE-3501-ITEM-68] stays while the field shows it, also after a form reset", async () => {
		const sink: Sink = {};
		mountForm(
			dateModel(new ModelDataTypeDateNullableRendererCC({ maxDate: LIMIT })),
			page(sink, () => <FormField name="due" />),
		);
		await loaded(sink);
		await enterDateAfterLimit();

		// the form's value of the field stays empty, so the field keeps the entry
		act(() => sink.ctx!.resetForm());
		await settle();
		await changeTitle(sink);

		const year = within(dueGroup()).getAllByRole("spinbutton")[2];
		expect({
			shown: year.textContent,
			refusedWith: ((await trySubmit(sink)) as ValidationError | null)?.result,
		}).toEqual({
			shown: String(new Date().getFullYear()),
			refusedWith: { due: ENTRY_ERROR },
		});
	});

	it("[ISSUE-3501-ITEM-68] goes with its field: once the field unmounts, the save is no longer refused for it", async () => {
		const connector = new MockConnector(records());
		const update = vi.spyOn(connector, "update");
		const sink: Sink = {};
		let hideField: () => void = () => {};
		const Due = () => {
			const [shown, setShown] = useState(true);
			hideField = () => setShown(false);
			return shown ? <FormField name="due" /> : null;
		};
		mountForm(
			dateModel(
				new ModelDataTypeDateNullableRendererCC({ maxDate: LIMIT }),
				{},
				connector,
			),
			page(sink, () => <Due />),
		);
		await loaded(sink);
		await enterDateAfterLimit();
		await changeTitle(sink);
		expect(((await trySubmit(sink)) as ValidationError | null)?.result).toEqual(
			{ due: ENTRY_ERROR },
		);

		act(() => hideField());
		await settle();

		expect({
			error: await trySubmit(sink),
			errors: sink.ctx?.errors,
			saved: update.mock.calls.length,
		}).toEqual({ error: null, errors: {}, saved: 1 });
	});
});

describe("text a number field flags as no number", () => {
	const MAX = Number.MAX_SAFE_INTEGER;
	/** the number types, text each flags, and the message it shows for it (en) */
	const NUMBER_FIELDS: [
		string,
		() => ModelFieldDefinitionUnknown["type"],
		string,
		string,
	][] = [
		[
			"a decimal field",
			() => new ModelDataTypeDecimalRendererCC(),
			"5a3",
			`Enter a number, such as ${(1234.56).toLocaleString("en")}`,
		],
		[
			"a currency field",
			() => new ModelDataTypeDecimalCurrencyRendererCC({ currency: "EUR" }),
			"5a3",
			`Enter a number, such as ${(1234.56).toLocaleString("en", { style: "currency", currency: "EUR" })}`,
		],
		[
			"an integer field",
			() => new ModelDataTypeIntegerRendererCC(),
			"99999999999999999",
			`Enter a number from ${(-MAX).toLocaleString("en")} to ${MAX.toLocaleString("en")}`,
		],
	];

	/**
	 * The model of the fixture with a number field `amount` that holds 5
	 * @param type The type of `amount`
	 * @param connector The connector, by default one holding the fixture's records
	 */
	const numberModel = (
		type: ModelFieldDefinitionUnknown["type"],
		connector: MockConnector,
	): ModelUnknown =>
		makeModel({}, connector, {
			amount: {
				type,
				getLabel: () => "Amount",
				visibility: editRequired,
				customData: null,
			},
		});

	/** a connector holding the fixture's records, each with the amount 5 */
	const numberConnector = () =>
		new MockConnector(recordData().map((record) => ({ ...record, amount: 5 })));

	const amountInput = () => screen.getByRole("textbox", { name: /^Amount/ });

	/** types the text into the field "Amount" and leaves it */
	const enter = async (text: string) => {
		const input = amountInput();
		focus(input);
		fireEvent.change(input, { target: { value: text } });
		focus(screen.getByRole("button", { name: "outside" }));
		await settle();
	};

	it.each(NUMBER_FIELDS)(
		"[ISSUE-3484-ITEM-42] in %s, refuses the save with the field's message, which shows once, under the field",
		async (_case, type, text, message) => {
			const connector = numberConnector();
			const update = vi.spyOn(connector, "update");
			const sink: Sink = {};
			mountForm(
				numberModel(type(), connector),
				page(sink, () => <FormField name="amount" />),
			);
			await loaded(sink);

			await enter(text);
			await changeTitle(sink);

			// read before the submit, whose error dialog hides the page
			const input = amountInput();
			const shown = {
				invalid: input.getAttribute("aria-invalid"),
				description: computeAccessibleDescription(input),
				times: screen.getAllByText(message).length,
				text: (input as HTMLInputElement).value,
			};
			const error = await trySubmit(sink);
			expect({
				shown,
				refusedWith: (error as ValidationError | null)?.result,
				saved: update.mock.calls.length,
			}).toEqual({
				shown: { invalid: "true", description: message, times: 1, text },
				refusedWith: { amount: message },
				saved: 0,
			});
		},
	);

	it.each(NUMBER_FIELDS)(
		"[ISSUE-3484-ITEM-42] in %s, a valid edit after it lets the form save the typed number",
		async (_case, type, text) => {
			const connector = numberConnector();
			const update = vi.spyOn(connector, "update");
			const sink: Sink = {};
			mountForm(
				numberModel(type(), connector),
				page(sink, () => <FormField name="amount" />),
			);
			await loaded(sink);

			await enter(text);
			await enter("7");

			expect({
				error: await trySubmit(sink),
				errors: sink.ctx?.errors,
				saved: update.mock.calls.map(([record]) => record.amount),
			}).toEqual({ error: null, errors: {}, saved: [7] });
		},
	);

	it.each(NUMBER_FIELDS)(
		"[ISSUE-3484-ITEM-42] in %s, goes with the text once the field stops showing its input",
		async (_case, type, text, message) => {
			const connector = numberConnector();
			const update = vi.spyOn(connector, "update");
			const sink: Sink = {};
			let hideInput: () => void = () => {};
			const Amount = () => {
				const [hidden, setHidden] = useState(false);
				hideInput = () => setHidden(true);
				return (
					<FormField
						name="amount"
						overrides={
							hidden
								? {
										visibility: {
											overview: ModelVisibilityHidden,
											edit: ModelVisibilityHidden,
											create: ModelVisibilityHidden,
										},
									}
								: undefined
						}
					/>
				);
			};
			mountForm(
				numberModel(type(), connector),
				page(sink, () => <Amount />),
			);
			await loaded(sink);
			await enter(text);
			await changeTitle(sink);
			expect(
				((await trySubmit(sink)) as ValidationError | null)?.result,
			).toEqual({ amount: message });

			act(() => hideInput());
			await settle();

			expect({
				error: await trySubmit(sink),
				saved: update.mock.calls.length,
			}).toEqual({ error: null, saved: 1 });
		},
	);
});
