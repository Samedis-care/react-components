// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadFreshCcI18n, recordI18nextOutput } from "./freshCcI18n";

// In a browser that blocks site data, reading window.localStorage throws. jsdom can't
// stand in for that here: the language detector remembers, for every copy of the
// instance, that localStorage worked when test/setup.ts loaded the first copy, and would
// throw as well. Without a window it leaves localStorage alone, as it does in a browser
// where reading it throws, so this file runs without one and puts a throwing localStorage
// on the global object.
describe("ComponentsCareI18n where reading localStorage throws", () => {
	afterEach(() => {
		vi.restoreAllMocks();
		delete (globalThis as { localStorage?: Storage }).localStorage;
	});

	it("[TOOLING-I18N-DEBUG-OUTPUT] loads its translations and logs nothing", async () => {
		Object.defineProperty(globalThis, "localStorage", {
			configurable: true,
			get: () => {
				throw new DOMException("The operation is insecure.", "SecurityError");
			},
		});
		const printed = recordI18nextOutput();

		const freshI18n = await loadFreshCcI18n();

		expect(freshI18n.t("common.buttons.cancel")).toBe("Cancel");
		expect(printed()).toEqual([]);
	});
});
