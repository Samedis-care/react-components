import { beforeAll, describe, expect, it } from "vitest";
import i18n from "i18next";
import ccI18n from "../../src/i18n";
import {
	validatePresence,
	validatePresenceCustomName,
	validatePresenceOptional,
} from "../../src";

beforeAll(async () => {
	await ccI18n.changeLanguage("en");
	// validatePresenceCustomName translates with the app's i18next instance, as an app sets it up
	await i18n.init({
		lng: "en",
		initAsync: false,
		resources: {
			en: {
				translation: {
					utils: {
						validation: { required: "The {{attribute}} field is required" },
					},
					order: { quantity: "Quantity" },
				},
			},
		},
	});
});

const field = { getLabel: () => "Quantity" };
const REQUIRED = "The Quantity field is required";
const MISSING = "The Quantity field is missing";

/** The values a required field may not hold */
const EMPTY: [string, unknown][] = [
	["null", null],
	["undefined", undefined],
	['""', ""],
	["false", false],
	["NaN", NaN],
	["[]", []],
	["an invalid date", new Date("not a date")],
];

/** Values that count as present, 0 among them */
const PRESENT: [string, unknown][] = [
	["0", 0],
	["-0", -0],
	["0.5", 0.5],
	["-3", -3],
	["true", true],
	['"0"', "0"],
	['" "', " "],
	["[0]", [0]],
	["a date", new Date(2026, 11, 9)],
];

describe("validatePresence", () => {
	it("[ISSUE-3501-ITEM-53] counts 0 as a value: a required number may be zero", () => {
		expect(validatePresence(0, {}, field)).toBeNull();
		expect(validatePresence(-0, {}, field)).toBeNull();
	});

	it("[ISSUE-3501-ITEM-53] refuses false: a required checkbox or switch must be ticked", () => {
		expect(validatePresence(false, {}, field)).toBe(REQUIRED);
		expect(validatePresence(true, {}, field)).toBeNull();
	});

	it.each(EMPTY)(
		"[ISSUE-3501-ITEM-53] refuses %s with the field's label",
		(_, value) => {
			expect(validatePresence(value, {}, field)).toBe(REQUIRED);
		},
	);

	it.each(PRESENT)("[ISSUE-3501-ITEM-53] accepts %s", (_, value) => {
		expect(validatePresence(value, {}, field)).toBeNull();
	});
});

describe("validatePresenceCustomName", () => {
	const validate = validatePresenceCustomName("order.quantity");

	it("[ISSUE-3501-ITEM-53] counts 0 as a value", () => {
		expect(validate(0)).toBeNull();
	});

	it.each(EMPTY)(
		"[ISSUE-3501-ITEM-53] refuses %s, as validatePresence does, with the custom label",
		(_, value) => {
			expect(validate(value)).toBe(REQUIRED);
		},
	);

	it.each(PRESENT)("[ISSUE-3501-ITEM-53] accepts %s", (_, value) => {
		expect(validate(value)).toBeNull();
	});
});

describe("validatePresenceOptional", () => {
	it("[ISSUE-3501-ITEM-53] gives no hint for 0, and the missing hint for a value validatePresence refuses", () => {
		expect(validatePresenceOptional(0, {}, field)).toBeNull();
		expect(validatePresenceOptional(5, {}, field)).toBeNull();
		expect(validatePresenceOptional(null, {}, field)).toBe(MISSING);
		expect(validatePresenceOptional(false, {}, field)).toBe(MISSING);
	});
});
