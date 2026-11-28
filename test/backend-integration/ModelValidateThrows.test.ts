import {
	afterEach,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vitest";
import {
	Model,
	ModelDataType,
	ModelDataTypeStringRendererMUI,
	ModelFieldDefinition,
	ModelVisibilityEdit,
	PageVisibility,
} from "../../src/backend-integration";
import {
	configureErrorReporting,
	ErrorReportingConfig,
	getErrorReportingConfig,
} from "../../src/framework/ErrorReporting";
import MockConnector from "../../src/stories/test-utils/MockConnector";
import { waitForCcI18n } from "../waitForCcI18n";

beforeAll(async () => {
	// the error of a field whose validation threw no message is looked up by name
	await waitForCcI18n();
});

const report = vi.fn<ErrorReportingConfig["report"]>();
let configBefore: ErrorReportingConfig;

beforeEach(() => {
	configBefore = { ...getErrorReportingConfig() };
	report.mockClear();
	configureErrorReporting({ report });
	// Model.validate logs what its catches receive
	vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
	// the config is a module level singleton, so it leaks between tests
	configureErrorReporting(configBefore);
	vi.restoreAllMocks();
});

type TextField = ModelFieldDefinition<
	string,
	"title" | "note",
	PageVisibility,
	null
>;

/**
 * A text field, editable in every view
 * @param label The field's label
 * @param overrides Replaces parts of the definition
 */
const textField = (
	label: string,
	overrides?: Partial<TextField>,
): TextField => ({
	type: new ModelDataTypeStringRendererMUI(),
	getLabel: () => label,
	visibility: {
		overview: ModelVisibilityEdit,
		edit: ModelVisibilityEdit,
		create: ModelVisibilityEdit,
	},
	customData: null,
	...overrides,
});

let modelCounter = 0;

/**
 * A model with two text fields, title ("Title") and note ("Note")
 * @param title Replaces parts of title's definition
 * @param note Replaces parts of note's definition
 */
const makeModel = (title?: Partial<TextField>, note?: Partial<TextField>) =>
	new Model(
		"issue-3501-item-50-" + String(modelCounter++),
		{ title: textField("Title", title), note: textField("Note", note) },
		new MockConnector([]),
	);

/**
 * A text type whose validate (or validateHint) rejects with the given value
 * @param rejection What it rejects with
 * @param fn Which of the two rejects
 */
const rejectingType = (
	rejection: unknown,
	fn: "validate" | "validateHint" = "validate",
): ModelDataType<string> => {
	const type: ModelDataType<string> = new ModelDataTypeStringRendererMUI();
	// the type under test breaks this rule on purpose
	// eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
	type[fn] = () => Promise.reject(rejection);
	return type;
};

/**
 * A field validate (or validateHint) that throws the given value
 * @param thrown What it throws
 */
const throwing = (thrown: unknown) => () => {
	throw thrown;
};

describe("[ISSUE-3501-ITEM-50] a field whose validation throws is invalid", () => {
	it("[ISSUE-3501-ITEM-50] a field whose validate throws a string and one whose type's validate rejects with an object both get an error", async () => {
		const model = makeModel(
			{ validate: throwing("bad") },
			{ type: rejectingType({}) },
		);

		expect(await model.validate({ title: "T", note: "N" }, "edit")).toEqual({
			title: "bad",
			note: "The Note field could not be validated",
		});
	});

	it.each([
		{ thrown: "an Error", value: new Error("broken"), message: "broken" },
		{ thrown: "a string", value: "bad", message: "bad" },
		{ thrown: "an Error without a message", value: new Error(), message: null },
		{ thrown: "an empty string", value: "", message: null },
		{ thrown: "a plain object", value: { code: 1 }, message: null },
		{ thrown: "undefined", value: undefined, message: null },
	])(
		"[ISSUE-3501-ITEM-50] $thrown, thrown by a field's validate or rejected by its type's, is the field's error, else the generic text, and is reported",
		async ({ value, message }) => {
			const model = makeModel(
				{ validate: throwing(value) },
				{ type: rejectingType(value) },
			);

			expect(await model.validate({ title: "T", note: "N" }, "edit")).toEqual({
				title: message ?? "The Title field could not be validated",
				note: message ?? "The Note field could not be validated",
			});
			expect(report).toHaveBeenCalledTimes(2);
		},
	);

	it("[ISSUE-3501-ITEM-50] a field whose visibility callback throws while validating gets the generic error, not the thrown message", async () => {
		const model = makeModel({
			visibility: {
				overview: ModelVisibilityEdit,
				edit: () => {
					throw new Error("visibility broke");
				},
				create: ModelVisibilityEdit,
			},
		});

		expect(await model.validate({ title: "T", note: "N" }, "edit")).toEqual({
			title: "The Title field could not be validated",
		});
		expect(report).toHaveBeenCalledOnce();
	});

	it("[ISSUE-3501-ITEM-50] the generic error names a field whose label can't be read by its name", async () => {
		const model = makeModel(undefined, {
			getLabel: () => {
				throw new Error("no label");
			},
			validate: throwing({}),
		});

		expect(await model.validate({ title: "T", note: "N" }, "edit")).toEqual({
			note: "The note field could not be validated",
		});
	});

	it("[ISSUE-3501-ITEM-50] a validateHint that throws gives its field a warning", async () => {
		const model = makeModel(
			{ validateHint: throwing("short") },
			{ type: rejectingType({}, "validateHint") },
		);

		expect(
			await model.validate(
				{ title: "T", note: "N" },
				"edit",
				undefined,
				"hint",
			),
		).toEqual({
			title: "short",
			note: "The Note field could not be validated",
		});
	});
});
