import { afterEach, describe, expect, it, vi } from "vitest";
import { loadFreshCcI18n, recordI18nextOutput } from "./freshCcI18n";

/** The localStorage key that asks the library's i18next instance for its debug output */
const DEBUG_KEY = "ComponentsCareI18nDebug";

describe("ComponentsCareI18n", () => {
	afterEach(() => {
		vi.restoreAllMocks();
		vi.unstubAllEnvs();
		localStorage.removeItem(DEBUG_KEY);
	});

	it.each([
		["nothing in localStorage", null],
		[`${DEBUG_KEY} set to "false"`, "false"],
	])(
		"[TOOLING-I18N-DEBUG-OUTPUT] logs nothing while it initializes and loads its translations in a development build, with %s",
		async (_, stored) => {
			if (stored !== null) localStorage.setItem(DEBUG_KEY, stored);
			vi.stubEnv("NODE_ENV", "development");
			const printed = recordI18nextOutput();

			const freshI18n = await loadFreshCcI18n();

			expect(freshI18n.t("common.buttons.cancel")).toBe("Cancel");
			expect(printed()).toEqual([]);
		},
	);

	it(`[TOOLING-I18N-DEBUG-OUTPUT] logs i18next's debug output, also in a production build, when localStorage.${DEBUG_KEY} is "true" as it loads`, async () => {
		localStorage.setItem(DEBUG_KEY, "true");
		vi.stubEnv("NODE_ENV", "production");
		const printed = recordI18nextOutput();

		await loadFreshCcI18n();

		expect(printed()).toContain("i18next: initialized");
		expect(printed()).toContainEqual(
			expect.stringMatching(
				/^i18next::backendConnector: loaded namespace translation for language en\b/,
			),
		);
	});
});
