/**
 * Step 3 of the import wizard ("Validation & Review", useImportStep3Logic and
 * Step3ValidateReview), the only gate before records are written: which record is built per
 * row, what is validated, how errors are reported and when the step lets the import start.
 * Also GenericDataPreview, the grid of the review and of step 1's preview.
 */
import React, { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryHistory } from "history";
import Step3ValidateReview, {
	useImportStep3Logic,
} from "../../../src/backend-components/CRUD/Import/Step3ValidateReview";
import GenericDataPreview, {
	GenericDataPreviewProps,
} from "../../../src/backend-components/CRUD/Import/GenericDataPreview";
import type { CrudImporterStepProps } from "../../../src/backend-components/CRUD/Import";
import {
	ModelDataTypeEnumSelectRenderer,
	ModelDataTypeLocalizedStringRenderer,
	ModelVisibilityDisabled,
} from "../../../src/backend-integration";
import { Framework } from "../../../src/framework";
import { setFrameworkHistory } from "../../../src/framework/History";
import MockConnector from "../../../src/stories/test-utils/MockConnector";
import { LOAD, setupCrudTests } from "./crudFixture";
import {
	baseFields,
	EDIT,
	extraFields,
	importModel,
	initState,
	renderStep,
	renderStepComponent,
	script,
} from "./importFixture";

setupCrudTests();

afterEach(() => {
	vi.unstubAllEnvs();
});

const headerLabels = () =>
	Array.from(
		document.querySelectorAll("[class*=CcDataGrid-columnHeaderLabel]"),
	).map((label) => label.textContent);

const fullModel = () =>
	importModel(new MockConnector([]), { ...baseFields(), ...extraFields() });

/** Runs step 3 over the rows and waits for its records */
const validateRows = async (
	data: Record<string, unknown>[],
	scripts: Parameters<typeof initState>[1],
	extra: Partial<CrudImporterStepProps> = {},
	model = fullModel(),
) => {
	const harness = renderStep(
		useImportStep3Logic,
		model,
		initState(data, scripts),
		extra,
	);
	await waitFor(
		() => expect(harness.result.current.result.records).not.toBeNull(),
		LOAD,
	);
	return harness;
};

describe("Step 3: the records it validates", () => {
	it("[ISSUE-3508-ITEM-8] reviews the calendar day of a date-only field converted with new Date (east of UTC)", async () => {
		vi.stubEnv("TZ", "Europe/Berlin");
		const validate = vi.fn(() => ({}));
		// a date cell as step 1 hands it over: local time, no offset
		const { result } = await validateRows(
			[{ n: "Alice", b: "2024-03-31T00:00:00" }],
			{
				first_name: script((r) => r.n),
				born: script((r) => new Date(r.b as string)),
			},
			{ validate },
		);
		const reviewed = (
			result.current.result.recordsNormalized[0] as Record<string, unknown>
		).born as Date;
		expect(reviewed.toISOString()).toBe("2024-03-31T12:00:00.000Z");
		// validate sees the value the import writes
		expect(validate).toHaveBeenCalledWith({
			first_name: "Alice",
			born: new Date("2024-03-31T12:00:00.000Z"),
		});
	});

	it("[ISSUE-3508-ITEM-1] validates the record the import writes: falsy results are kept and checked", async () => {
		const { result } = await validateRows([{ a: "" }], {
			first_name: script((r) => r.a || null),
			active: script(() => false),
			count: script(() => 0),
		});
		const [record, validation] = result.current.result.records![0];
		expect(record).toEqual({ first_name: null, active: false, count: 0 });
		expect(validation).toEqual({
			first_name: expect.stringMatching(/First Name/) as string,
		});
		expect(result.current.result.everythingOkay).toBe(false);
	});

	it("[ISSUE-3508-ITEM-1] runs each conversion once per row", async () => {
		const convert = vi.fn((r: Record<string, unknown>) => r.n);
		await validateRows([{ n: "Alice" }], { first_name: script(convert) });
		expect(convert).toHaveBeenCalledTimes(1);
	});

	it("[ISSUE-3508-ITEM-2] reports a required field whose conversion finds no value (a renamed column)", async () => {
		const { result } = await validateRows([{ "Name ": "Alice", Count: "1" }], {
			first_name: script((r) => r.Name),
			count: script((r) => Number(r.Count)),
		});
		expect(result.current.result.records![0][1]).toHaveProperty("first_name");
		expect(result.current.result.everythingOkay).toBe(false);
	});

	it("[ISSUE-3508-ITEM-2] validates the optional fields a new row has no value for as a new record has them, and leaves them out of the record", async () => {
		const validate = vi.fn(() => ({}));
		// every column but the name is empty in the file: its key is absent
		const empty = (r: Record<string, unknown>) => r.missing;
		const { result } = await validateRows(
			[{ n: "Alice" }],
			{
				first_name: script((r) => r.n),
				email: script(empty),
				count: script(empty),
				active: script(empty),
				born: script(empty),
				dept: script(empty),
				tags: script(empty),
				"contact.email": script(empty),
			},
			{ validate },
		);
		const [record, validation] = result.current.result.records![0];
		expect(validation).toEqual({});
		expect(record).toEqual({ first_name: "Alice" });
		expect(validate).toHaveBeenCalledWith({ first_name: "Alice" });
		expect(result.current.result.everythingOkay).toBe(true);
	});

	it("[ISSUE-3508-ITEM-2] keeps the stored value of a field a row with an update key value has no value for, and reports it on a row without one", async () => {
		const { result } = await validateRows(
			[{ "Name ": "Alice", m: "a@x.de" }, { "Name ": "Bob" }],
			{ first_name: script((r) => r.Name), email: script((r) => r.m) },
			{ updateKey: "email" },
		);
		expect(
			result.current.result.recordsNormalized.map((r) => r.validation_errors),
		).toEqual(["-", "First Name: The First Name field is required"]);
		expect(result.current.result.everythingOkay).toBe(false);
	});

	it("[ISSUE-3508-ITEM-2] does not require a field the create form does not show on a new row without a value for it", async () => {
		const fields = baseFields();
		const { result } = await validateRows(
			[{ n: "Alice" }],
			{ first_name: script((r) => r.n), code: script((r) => r.Code) },
			{},
			importModel(new MockConnector([]), {
				...fields,
				// required once the record exists, set by the backend on create
				code: {
					...fields.first_name,
					getLabel: () => "Code",
					visibility: { ...EDIT, create: ModelVisibilityDisabled },
				},
			}),
		);
		expect(result.current.result.records![0][1]).toEqual({});
		expect(result.current.result.everythingOkay).toBe(true);
	});

	it("[ISSUE-3508-ITEM-3] reports results the import cannot write: an invalid date and a number that is NaN", async () => {
		const { result } = await validateRows(
			[{ n: "Alice", b: "n/a", c: "abc" }],
			{
				first_name: script((r) => r.n),
				born: script((r) => new Date(r.b as string)),
				count: script((r) => Number(r.c)),
			},
		);
		const validation = result.current.result.records![0][1];
		expect(Object.keys(validation).sort()).toEqual(["born", "count"]);
		expect(result.current.result.everythingOkay).toBe(false);
	});

	it("[ISSUE-3508-ITEM-3] refuses a result of another type than the field's, and says why in the review", async () => {
		const { result } = await validateRows(
			[
				{ n: 5, c: "5", a: "yes", b: "2024-03-31", t: "a" },
				{ n: "Alice", c: Infinity, a: true, b: "n/a", t: ["a"] },
			],
			{
				first_name: script((r) => r.n),
				count: script((r) => r.c),
				active: script((r) => r.a),
				// an Invalid Date, and the text of the cell
				born: script((r) => (r.b === "n/a" ? new Date(r.b) : r.b)),
				tags: script((r) => r.t),
			},
		);
		expect(
			result.current.result.recordsNormalized.map((r) => r.validation_errors),
		).toEqual([
			"First Name: Result must be a string or null; " +
				"Count: Result must be a number or null; " +
				"Active: Result must be a boolean or null; " +
				"Born: Result must be a Date or null; " +
				"Tags: Result must be an array of strings",
			"Count: Result must be a number or null; " +
				"Born: Result must be a valid date or null",
		]);
		expect(result.current.result.everythingOkay).toBe(false);
	});

	it("[ISSUE-3508-ITEM-3] passes null for a text, number, boolean and date field, and an array of strings for a multi-enum", async () => {
		const { result } = await validateRows([{ n: "Alice" }], {
			first_name: script((r) => r.n),
			email: script(() => null),
			count: script(() => null),
			active: script(() => null),
			born: script(() => null),
			dept: script(() => "ops"),
			tags: script(() => ["a", "b"]),
		});
		expect(result.current.result.records![0][1]).toEqual({});
		expect(result.current.result.everythingOkay).toBe(true);
	});

	it("[ISSUE-3508-ITEM-3] hands a value the import cannot write to no validator of its field, and validates the other fields", async () => {
		const bornValidate = vi.fn(() => null);
		const fields = baseFields();
		fields.born = { ...fields.born, validate: bornValidate };
		const { result } = await validateRows(
			[
				{ n: "", b: "n/a" },
				{ n: "Bob", b: "2024-03-31" },
			],
			{
				first_name: script((r) => r.n),
				born: script((r) => new Date(r.b as string)),
			},
			{},
			importModel(new MockConnector([]), fields),
		);
		expect(
			result.current.result.records!.map(([, validation]) =>
				Object.keys(validation).sort(),
			),
		).toEqual([["born", "first_name"], []]);
		// only the valid date of the second row
		expect(bornValidate).toHaveBeenCalledTimes(1);
		expect(bornValidate.mock.calls[0]).toEqual([
			expect.any(Date),
			expect.objectContaining({ first_name: "Bob" }),
			expect.anything(),
		]);
	});

	it("[ISSUE-3508-ITEM-3] keeps the values the import cannot write next to the error of a validate that throws", async () => {
		const { result } = await validateRows(
			[{ n: "Alice", c: "abc" }],
			{
				first_name: script((r) => r.n),
				count: script((r) => Number(r.c)),
			},
			{
				validate: () => {
					throw new Error("vthrow");
				},
			},
		);
		expect(result.current.result.recordsNormalized[0]).toMatchObject({
			validation_errors: "Count: Result must be a number or null",
			conversion_errors: "Error: vthrow",
		});
		expect(result.current.result.everythingOkay).toBe(false);
	});

	it("[ISSUE-3508-ITEM-4] says a row is not validated when its conversion or validate threw and no error was found", async () => {
		const { result } = await validateRows(
			[{ n: "Alice" }, { n: "X" }],
			{
				first_name: script((r) => {
					if (r.n === "X") throw new Error("boom");
					return r.n;
				}),
			},
			{
				validate: (record) => {
					if (record.first_name === "Alice") throw new Error("vthrow");
					return {};
				},
			},
		);
		expect(result.current.result.recordsNormalized).toEqual([
			{
				validation_errors: "Not validated",
				conversion_errors: "Error: vthrow",
				first_name: "Alice",
			},
			{
				validation_errors: "Not validated",
				conversion_errors: "Error: boom",
				n: "X",
			},
		]);
	});

	it("[ISSUE-3508-ITEM-5] finds repeated update key values of a dotted field", async () => {
		const { result } = await validateRows(
			[
				{ n: "A", m: "a@x.de" },
				{ n: "B", m: "a@x.de" },
			],
			{
				first_name: script((r) => r.n),
				"contact.email": script((r) => r.m),
			},
			{ updateKey: "contact.email" },
		);
		expect(
			result.current.result.recordsNormalized.map((r) => r.validation_errors),
		).toEqual([
			"Contact email: Contact email is not unique in import dataset",
			"Contact email: Contact email is not unique in import dataset",
		]);
	});

	it("[ISSUE-3508-ITEM-5] does not let the import start while a dotted update key value repeats", async () => {
		const { result } = await validateRows(
			[
				{ n: "A", m: "a@x.de" },
				{ n: "B", m: "a@x.de" },
			],
			{
				first_name: script((r) => r.n),
				"contact.email": script((r) => r.m),
			},
			{ updateKey: "contact.email" },
		);
		expect(result.current.result.everythingOkay).toBe(false);
	});

	it("[ISSUE-3508-ITEM-5] gives each dotted field its own cell in the record's order, and keeps an object value of a field whole", async () => {
		const fields = { ...baseFields(), ...extraFields() };
		const { result } = await validateRows(
			[
				{ n: "A", m: "a@x.de", p: "1" },
				{ n: "B", m: "b@x.de", p: "2" },
			],
			{
				first_name: script((r) => r.n),
				"contact.email": script((r) => r.m),
				"contact.phone": script((r) => r.p),
				title: script((r) => ({ en: r.n, de: r.n })),
			},
			{ updateKey: "contact.email" },
			importModel(new MockConnector([]), {
				...fields,
				"contact.phone": {
					...fields["contact.email"],
					getLabel: () => "Contact phone",
				},
				title: {
					type: new ModelDataTypeLocalizedStringRenderer({
						enabledLanguages: ["en", "de"],
					}),
					getLabel: () => "Title",
					visibility: EDIT,
					customData: null,
				},
			}),
		);
		const rows = result.current.result.recordsNormalized;
		expect(rows.map((row) => Object.keys(row))).toEqual([
			[
				"validation_errors",
				"conversion_errors",
				"first_name",
				"contact.email",
				"contact.phone",
				"title",
			],
			[
				"validation_errors",
				"conversion_errors",
				"first_name",
				"contact.email",
				"contact.phone",
				"title",
			],
		]);
		// two key values, each once: no repeat
		expect(rows[1]).toEqual({
			validation_errors: "-",
			conversion_errors: "-",
			first_name: "B",
			"contact.email": "b@x.de",
			"contact.phone": "2",
			title: { en: "B", de: "B" },
		});
		expect(rows[0].validation_errors).toBe("-");
	});
});

describe("Step3ValidateReview", () => {
	it("[ISSUE-3508-ITEM-4] shows the rows whose conversion failed when it opens", async () => {
		renderStepComponent(
			Step3ValidateReview,
			fullModel(),
			initState([{ n: "Alice" }, { n: "X" }], {
				first_name: script((r) => {
					if (r.n === "X") throw new Error("boom");
					return r.n;
				}),
			}),
		);
		// the grid is up
		await screen.findByText(/Total: 2/, undefined, LOAD);
		expect(
			await screen.findByText("Error: boom", undefined, { timeout: 3000 }),
		).toBeInTheDocument();
	});

	it("[ISSUE-3508-ITEM-5] shows the values of dotted fields in their own column", async () => {
		renderStepComponent(
			Step3ValidateReview,
			fullModel(),
			initState([{ n: "Alice", m: "a@x.de" }], {
				first_name: script((r) => r.n),
				"contact.email": script((r) => r.m),
			}),
		);
		await screen.findByText("Alice", undefined, LOAD);
		expect(screen.queryByText("[object Object]")).toBeNull();
		expect(screen.getByText("a@x.de")).toBeInTheDocument();
	});

	it("[ISSUE-3508-ITEM-5] heads the column of a dotted field with the field's label", async () => {
		renderStepComponent(
			Step3ValidateReview,
			fullModel(),
			initState([{ n: "Alice", m: "a@x.de" }], {
				first_name: script((r) => r.n),
				"contact.email": script((r) => r.m),
			}),
		);
		await screen.findByText("Alice", undefined, LOAD);
		expect(headerLabels()).toEqual([
			"Validation errors",
			"Data conversion errors",
			"First Name",
			"Contact email",
		]);
	});

	it("[ISSUE-3508-ITEM-4] opens filtered to the rows with either kind of error", async () => {
		const fields = baseFields();
		fields.first_name = {
			...fields.first_name,
			validate: (value: unknown) => (value === "Bob" ? "not allowed" : null),
		} as typeof fields.first_name;
		renderStepComponent(
			Step3ValidateReview,
			importModel(new MockConnector([]), fields),
			initState([{ n: "Alice" }, { n: "Bob" }, { n: "X" }], {
				first_name: script((r) => {
					if (r.n === "X") throw new Error("boom");
					return r.n;
				}),
			}),
		);
		expect(
			await screen.findByText("First Name: not allowed", undefined, LOAD),
		).toBeInTheDocument();
		expect(screen.getByText("Error: boom")).toBeInTheDocument();
		expect(screen.queryByText("Alice")).toBeNull();
		expect(screen.getByText(/Filtered: 2/)).toBeInTheDocument();
	});
});

describe("GenericDataPreview", () => {
	it("[ISSUE-3508-ITEM-20] shows the rows of new data", async () => {
		setFrameworkHistory(createMemoryHistory({ initialEntries: ["/page"] }));
		const Swap = () => {
			const [data, setData] = useState([{ a: "A-one" }]);
			return (
				<div style={{ height: 500, width: 1000 }}>
					<button type={"button"} onClick={() => setData([{ a: "B-one" }])}>
						Swap
					</button>
					<GenericDataPreview data={data} />
				</div>
			);
		};
		render(
			<Framework>
				<Swap />
			</Framework>,
		);
		expect(await screen.findByText("A-one", undefined, LOAD)).toBeVisible();
		fireEvent.click(screen.getByRole("button", { name: "Swap" }));
		expect(await screen.findByText("B-one")).toBeVisible();
	});

	it("[ISSUE-3508-ITEM-20] renders the rows with a new model", async () => {
		setFrameworkHistory(createMemoryHistory({ initialEntries: ["/page"] }));
		// the same rows: only the model changes, as after a language change
		const rows = [{ dept: "eng" }];
		const deptModel = (label: string) => {
			const fields = baseFields();
			fields.dept = {
				...fields.dept,
				type: new ModelDataTypeEnumSelectRenderer(
					[{ value: "eng", getLabel: () => label }],
					"eng",
				),
			};
			return importModel(new MockConnector([]), fields);
		};
		const Swap = () => {
			const [model, setModel] = useState(() => deptModel("Engineering"));
			return (
				<div style={{ height: 500, width: 1000 }}>
					<button
						type={"button"}
						onClick={() => setModel(deptModel("Technik"))}
					>
						Swap
					</button>
					<GenericDataPreview data={rows} model={model} />
				</div>
			);
		};
		render(
			<Framework>
				<Swap />
			</Framework>,
		);
		expect(
			await screen.findByText("Engineering", undefined, LOAD),
		).toBeVisible();
		fireEvent.click(screen.getByRole("button", { name: "Swap" }));
		expect(await screen.findByText("Technik")).toBeVisible();
		expect(screen.queryByText("Engineering")).toBeNull();
	});

	it("[ISSUE-3508-ITEM-20] keeps its filter on new data", async () => {
		setFrameworkHistory(createMemoryHistory({ initialEntries: ["/page"] }));
		// the review's filter on the rows with errors, rebuilt in another language
		const filter: GenericDataPreviewProps["defaultFilter"] = [
			{ field: "e", filter: { type: "notEqual", value1: "-", value2: "" } },
		];
		const Swap = () => {
			const [data, setData] = useState([
				{ n: "Alice", e: "-" },
				{ n: "Bob", e: "Name: ungültig" },
			]);
			return (
				<div style={{ height: 500, width: 1000 }}>
					<button
						type={"button"}
						onClick={() =>
							setData([
								{ n: "Alice", e: "-" },
								{ n: "Bob", e: "Name: invalid" },
							])
						}
					>
						Swap
					</button>
					<GenericDataPreview data={data} defaultFilter={filter} />
				</div>
			);
		};
		render(
			<Framework>
				<Swap />
			</Framework>,
		);
		expect(
			await screen.findByText("Name: ungültig", undefined, LOAD),
		).toBeVisible();
		fireEvent.click(screen.getByRole("button", { name: "Swap" }));
		expect(await screen.findByText("Name: invalid")).toBeVisible();
		expect(screen.queryByText("Alice")).toBeNull();
		expect(screen.getByText(/Filtered: 1/)).toBeInTheDocument();
	});

	it("[ISSUE-3508-ITEM-46] shows a column for each given field, also one no row has a value for, then the data's other keys", async () => {
		setFrameworkHistory(createMemoryHistory({ initialEntries: ["/page"] }));
		const data = [{ c: "C-one", b: "B-one" }];
		const fields = ["a", "b"];
		render(
			<Framework>
				<div style={{ height: 500, width: 1000 }}>
					<GenericDataPreview data={data} fields={fields} />
				</div>
			</Framework>,
		);
		expect(await screen.findByText("B-one", undefined, LOAD)).toBeVisible();
		expect(headerLabels()).toEqual(["a", "b", "c"]);
	});
});

describe("Step3ValidateReview: the columns of the review", () => {
	it("[ISSUE-3508-ITEM-46] shows a column for a field whose conversion finds no value in any row, which its error names", async () => {
		// a renamed header ("Name " for "Name"): no row has a first name
		renderStepComponent(
			Step3ValidateReview,
			fullModel(),
			initState(
				[
					{ "Name ": "Alice", Count: "1" },
					{ "Name ": "Bob", Count: "2" },
				],
				{
					first_name: script((r) => r.Name),
					count: script((r) => Number(r.Count)),
				},
			),
		);
		expect(
			await screen.findAllByText(
				"First Name: The First Name field is required",
				undefined,
				LOAD,
			),
		).toHaveLength(2);
		// the error columns, then every field the import converts, in the model's order;
		// none for a field without a conversion (Email)
		expect(headerLabels()).toEqual([
			"Validation errors",
			"Data conversion errors",
			"First Name",
			"Count",
		]);
	});
});
