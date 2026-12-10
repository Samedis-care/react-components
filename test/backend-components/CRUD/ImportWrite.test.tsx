/**
 * Step 4 of the import wizard ("Import data", useImportStep4Logic and Step4Import): which
 * fields of a row are written, when a row creates or updates a record (update key), how many
 * requests run at once, the counters and the last error, and when Finish may be pressed.
 */
import React, { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
	act,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { createMemoryHistory } from "history";
import Step4Import, {
	useImportStep4Logic,
} from "../../../src/backend-components/CRUD/Import/Step4Import";
import type { CrudImporterState } from "../../../src/backend-components/CRUD/Import";
import { Framework } from "../../../src/framework";
import { setFrameworkHistory } from "../../../src/framework/History";
import {
	ModelDataTypeDateTimeNullableRendererCC,
	ModelDataTypeDateTimeRendererCC,
	ModelFieldDefinitionUnknown,
} from "../../../src/backend-integration";
import type FilterType from "../../../src/backend-integration/Model/FilterType";
import { toDateOnly } from "../../../src/utils/dateOnlyUtils";
import MockConnector from "../../../src/stories/test-utils/MockConnector";
import { LOAD, setupCrudTests } from "./crudFixture";
import {
	baseFields,
	EDIT,
	extraFields,
	importModel,
	initState,
	KeyConnector,
	renderStep,
	renderStepComponent,
	script,
} from "./importFixture";

setupCrudTests();

afterEach(() => {
	vi.unstubAllEnvs();
});

/**
 * Holds every create of the connector until the test releases it
 */
const holdCreates = (connector: MockConnector) => {
	const original = connector.create.bind(connector);
	const held: (() => void)[] = [];
	let active = 0;
	let peak = 0;
	const spy = vi.spyOn(connector, "create").mockImplementation(
		(data) =>
			new Promise((resolve) => {
				active++;
				peak = Math.max(peak, active);
				held.push(() => {
					active--;
					resolve(original(data));
				});
			}) as never,
	);
	return {
		spy,
		held,
		peak: () => peak,
		releaseAll: async () => {
			await act(async () => {
				held.splice(0).forEach((release) => release());
				await Promise.resolve();
			});
		},
	};
};

/** Runs step 4 over the rows and waits until the import is done */
const importRows = async (
	connector: MockConnector,
	data: Record<string, unknown>[],
	scripts: CrudImporterState["conversionScripts"],
	extra: Parameters<typeof renderStep>[3] = {},
	fields = { ...baseFields(), ...extraFields() },
) => {
	const harness = renderStep(
		useImportStep4Logic,
		importModel(connector, fields),
		initState(data, scripts),
		extra,
	);
	await waitFor(
		() => expect(harness.result.current.state.importDone).toBe(true),
		LOAD,
	);
	return harness;
};

describe("Step 4: what a row writes", () => {
	it("[ISSUE-3508-ITEM-8] keeps the calendar day of a date-only field converted with new Date (east of UTC)", async () => {
		vi.stubEnv("TZ", "Europe/Berlin");
		const connector = new MockConnector([]);
		const create = vi.spyOn(connector, "create");
		// a date cell as step 1 hands it over: local time, no offset
		await importRows(connector, [{ n: "Alice", b: "2024-03-31T00:00:00" }], {
			first_name: script((r) => r.n),
			born: script((r) => new Date(r.b as string)),
		});
		const born = create.mock.calls[0][0].born as string;
		expect(born.slice(0, 10)).toBe("2024-03-31");
	});

	it.each([
		// a date cell (step 1: local time without an offset) through new Date
		["Pacific/Kiritimati", "new Date(cell)", (r) => new Date(r.b as string)],
		["Asia/Tokyo", "new Date(cell)", (r) => new Date(r.b as string)],
		["America/New_York", "new Date(cell)", (r) => new Date(r.b as string)],
		["Pacific/Pago_Pago", "new Date(cell)", (r) => new Date(r.b as string)],
		// the library's date-only helper, also where local midnight is 12:00 UTC
		["Pacific/Fiji", "toDateOnly(cell)", (r) => toDateOnly(r.b as string)],
		["Europe/Berlin", "toDateOnly(cell)", (r) => toDateOnly(r.b as string)],
		// a date without a time is parsed as UTC midnight
		[
			"America/New_York",
			'new Date("2024-03-31")',
			() => new Date("2024-03-31"),
		],
		[
			"Pacific/Fiji",
			"new Date(cell.slice(0, 10))",
			(r) => new Date((r.b as string).slice(0, 10)),
		],
		["Europe/Berlin", "Date.UTC", () => new Date(Date.UTC(2024, 2, 31))],
	] as [string, string, (r: Record<string, unknown>) => unknown][])(
		"[ISSUE-3508-ITEM-8] writes a date-only field as the day the Date names (%s, %s)",
		async (tz, _conversion, convert) => {
			vi.stubEnv("TZ", tz);
			const connector = new MockConnector([]);
			const create = vi.spyOn(connector, "create");
			await importRows(connector, [{ n: "Alice", b: "2024-03-31T00:00:00" }], {
				first_name: script((r) => r.n),
				born: script(convert),
			});
			// the date-only value the date pickers write: 12:00 UTC of the day
			expect(create.mock.calls[0][0].born).toBe("2024-03-31T12:00:00.000Z");
		},
	);

	it("[ISSUE-3508-ITEM-8] keeps the time of a date-time field, also of one filtered by day", async () => {
		vi.stubEnv("TZ", "Europe/Berlin");
		class DateTimeFilteredByDay extends ModelDataTypeDateTimeNullableRendererCC {
			getFilterType(): FilterType {
				return "date";
			}
		}
		const field = (
			type: ModelFieldDefinitionUnknown["type"],
		): ModelFieldDefinitionUnknown => ({
			type,
			getLabel: () => "At",
			visibility: EDIT,
			customData: null,
		});
		const connector = new MockConnector([]);
		const create = vi.spyOn(connector, "create");
		await importRows(
			connector,
			[{ n: "Alice", t: "2024-03-31T08:30:00" }],
			{
				first_name: script((r) => r.n),
				at: script((r) => new Date(r.t as string)),
				day_at: script((r) => new Date(r.t as string)),
			},
			{},
			{
				...baseFields(),
				at: field(new ModelDataTypeDateTimeRendererCC()),
				day_at: field(new DateTimeFilteredByDay()),
			},
		);
		// 08:30 in Berlin (CEST since 02:00 that day)
		expect(create.mock.calls[0][0]).toEqual(
			expect.objectContaining({
				at: "2024-03-31T06:30:00.000Z",
				day_at: "2024-03-31T06:30:00.000Z",
			}),
		);
	});

	it("[ISSUE-3508-ITEM-1] writes the record the review validates: null, empty, 0 and false are sent, undefined is left out", async () => {
		const connector = new MockConnector([]);
		const create = vi.spyOn(connector, "create");
		await importRows(connector, [{ n: "Alice" }], {
			first_name: script(() => null),
			email: script(() => ""),
			count: script(() => 0),
			active: script(() => false),
			dept: script(() => undefined),
		});
		const sent = create.mock.calls[0][0];
		expect(Object.keys(sent).sort()).toEqual([
			"active",
			"count",
			"email",
			"first_name",
		]);
		expect(sent).toEqual({
			first_name: null,
			email: "",
			count: 0,
			active: false,
		});
	});
});

describe("Step 4: the run", () => {
	it("[ISSUE-3508-ITEM-7] imports each row once under React.StrictMode", async () => {
		const connector = new MockConnector([]);
		const create = vi.spyOn(connector, "create");
		const model = importModel(connector);
		let done = false;
		// the step mounts after a click, as it does in the wizard
		const Host = () => {
			const [state, setState] = useState(
				initState([{ n: "Alice" }, { n: "Bob" }], {
					first_name: script((r) => r.n),
				}),
			);
			done = state.importDone;
			const [show, setShow] = useState(false);
			return (
				<>
					<button type={"button"} onClick={() => setShow(true)}>
						Start
					</button>
					{show && (
						<Step4Import
							model={model}
							updateKey={undefined}
							additionalUpdateKeyFilters={undefined}
							hasImportConfig={false}
							validate={undefined}
							state={state}
							setState={setState}
						/>
					)}
				</>
			);
		};
		setFrameworkHistory(createMemoryHistory({ initialEntries: ["/page"] }));
		render(
			<Framework>
				<React.StrictMode>
					<Host />
				</React.StrictMode>
			</Framework>,
		);
		fireEvent.click(await screen.findByRole("button", { name: "Start" }, LOAD));
		await waitFor(() => expect(done).toBe(true), LOAD);
		expect(create).toHaveBeenCalledTimes(2);
	});

	it("[ISSUE-3508-ITEM-7] looks each row's update key up once under React.StrictMode, so a new key creates one record", async () => {
		const connector = new KeyConnector([
			{ id: "1", first_name: "Old", email: "a@x.de" },
		]);
		const create = vi.spyOn(connector, "create");
		const update = vi.spyOn(connector, "update");
		const model = importModel(connector);
		let done = false;
		const Host = () => {
			const [state, setState] = useState(
				initState(
					[
						{ n: "Alice", m: "a@x.de" },
						{ n: "Bob", m: "b@x.de" },
					],
					{ first_name: script((r) => r.n), email: script((r) => r.m) },
				),
			);
			done = state.importDone;
			const [show, setShow] = useState(false);
			return (
				<>
					<button type={"button"} onClick={() => setShow(true)}>
						Start
					</button>
					{show && (
						<Step4Import
							model={model}
							updateKey={"email"}
							additionalUpdateKeyFilters={undefined}
							hasImportConfig={false}
							validate={undefined}
							state={state}
							setState={setState}
						/>
					)}
				</>
			);
		};
		setFrameworkHistory(createMemoryHistory({ initialEntries: ["/page"] }));
		render(
			<Framework>
				<React.StrictMode>
					<Host />
				</React.StrictMode>
			</Framework>,
		);
		fireEvent.click(await screen.findByRole("button", { name: "Start" }, LOAD));
		await waitFor(() => expect(done).toBe(true), LOAD);
		expect(connector.indexCalls).toHaveLength(2);
		expect(update).toHaveBeenCalledTimes(1);
		expect(create).toHaveBeenCalledTimes(1);
		expect(screen.getByText("Success: 2")).toBeInTheDocument();
		expect(screen.getByText("In queue: 0")).toBeInTheDocument();
	});
});

describe("Step 4: the update key", () => {
	const EXISTING = [
		{ id: "1", first_name: "Old", email: "a@x.de", count: 7, dept: "eng" },
		{ id: "2", first_name: "B1", email: "b@x.de" },
		{ id: "3", first_name: "B2", email: "b@x.de" },
	];

	it("[ISSUE-3508-ITEM-2] does not create a record without a required value for a row whose update key value no record has, and updates one without it", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const connector = new KeyConnector([
			{ id: "1", first_name: "Old", email: "a@x.de" },
		]);
		const create = vi.spyOn(connector, "create");
		const update = vi.spyOn(connector, "update");
		// the name column is "Name " in the file: the conversion finds no value
		const { result } = await importRows(
			connector,
			[
				{ "Name ": "Alice", m: "a@x.de" },
				{ "Name ": "Cleo", m: "c@x.de" },
			],
			{ first_name: script((r) => r.Name), email: script((r) => r.m) },
			{ updateKey: "email" },
		);
		// the stored name stays
		expect(update).toHaveBeenCalledTimes(1);
		expect(update.mock.calls[0][0]).toEqual({ id: "1", email: "a@x.de" });
		expect(create).not.toHaveBeenCalled();
		expect(result.current.result.counters).toEqual({
			todo: 0,
			success: 1,
			failed: 1,
		});
		expect(JSON.parse(result.current.result.lastError)).toEqual({
			error: "Error: First Name: The First Name field is required",
			destRecord: { email: "c@x.de" },
			sourceRecord: { "Name ": "Cleo", m: "c@x.de" },
		});
	});

	it("[ISSUE-3508-ITEM-13] creates a row whose number update key has no value", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const connector = new KeyConnector(EXISTING);
		const create = vi.spyOn(connector, "create");
		const { result } = await importRows(
			connector,
			[{ n: "NoNr" }],
			{
				first_name: script((r) => r.n),
				count: script((r) => (r.Nr ? Number(r.Nr) : undefined)),
			},
			{ updateKey: "count" },
		);
		expect(result.current.result.lastError).toBe("");
		expect(create).toHaveBeenCalledTimes(1);
	});

	it("[ISSUE-3508-ITEM-13] looks a row up by a number update key of 0, and no row without one", async () => {
		const connector = new KeyConnector(EXISTING);
		const create = vi.spyOn(connector, "create");
		const update = vi.spyOn(connector, "update");
		const { result } = await importRows(
			connector,
			[{ n: "Seven", Nr: 7 }, { n: "Zero", Nr: 0 }, { n: "NoNr" }],
			{ first_name: script((r) => r.n), count: script((r) => r.Nr) },
			{ updateKey: "count" },
		);
		// the rows run concurrently, so the order of the lookups is not the file's
		expect(
			connector.indexCalls
				.map((params) => params.fieldFilter?.count.value1)
				.sort(),
		).toEqual(["0", "7"]);
		expect(update).toHaveBeenCalledTimes(1);
		expect(update.mock.calls[0][0]).toEqual({
			id: "1",
			first_name: "Seven",
			count: 7,
		});
		expect(create.mock.calls.map((call) => call[0])).toEqual(
			expect.arrayContaining([
				{ first_name: "Zero", count: 0 },
				{ first_name: "NoNr" },
			]),
		);
		expect(create).toHaveBeenCalledTimes(2);
		expect(result.current.result.counters).toEqual({
			todo: 0,
			success: 3,
			failed: 0,
		});
	});
});

describe("Step4Import", () => {
	it("[ISSUE-3508-ITEM-26] announces the result of the import in a status message", async () => {
		renderStepComponent(
			Step4Import,
			importModel(),
			initState([{ n: "Alice" }, { n: "Bob" }], {
				first_name: script((r) => r.n),
			}),
		);
		await screen.findByText("Success: 2", undefined, LOAD);
		expect(
			await screen.findByRole("status", undefined, { timeout: 3000 }),
		).toHaveTextContent(/\b2\b/);
	});

	it("[ISSUE-3508-ITEM-26] shows the settled rows in a progressbar named after the import, and announces nothing before the end", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const connector = new MockConnector([]);
		const creates = holdCreates(connector);
		renderStepComponent(
			Step4Import,
			importModel(connector),
			initState([{ n: "Alice" }, { n: "Bob" }, { n: "Cleo" }], {
				first_name: script((r) => {
					if (r.n === "Cleo") throw new Error("Cleo cannot be converted");
					return r.n;
				}),
			}),
		);
		const progress = screen.getByRole("progressbar", { name: "Import data" });
		expect(progress).toHaveAttribute("aria-valuemin", "0");
		expect(progress).toHaveAttribute("aria-valuemax", "3");
		// Cleo has failed, Alice and Bob wait for their requests
		await waitFor(() => expect(creates.held).toHaveLength(2), LOAD);
		expect(progress).toHaveAttribute("aria-valuenow", "1");
		const status = screen.getByRole("status");
		expect(status).toBeEmptyDOMElement();
		await creates.releaseAll();
		await waitFor(
			() =>
				expect(status).toHaveTextContent(
					"Import finished: 2 imported, 1 failed",
				),
			LOAD,
		);
		expect(progress).toHaveAttribute("aria-valuenow", "3");
		expect(screen.getAllByRole("status")).toHaveLength(1);
	});

	it("[ISSUE-3508-ITEM-26] shows no progressbar without rows, and announces that none was imported", async () => {
		renderStepComponent(
			Step4Import,
			importModel(),
			initState([], { first_name: script((r) => r.n) }),
		);
		await waitFor(() =>
			expect(screen.getByRole("status")).toHaveTextContent(
				"Import finished: 0 imported, 0 failed",
			),
		);
		expect(screen.queryByRole("progressbar")).toBeNull();
	});
});
