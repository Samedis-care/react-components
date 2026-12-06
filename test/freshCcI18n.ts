import { vi } from "vitest";
import type { i18n as I18nInstance } from "i18next";

/**
 * Imports a fresh copy of the library's i18next instance, as an app does when it loads
 * the library, and resolves once that copy has initialized and loaded its translations.
 * test/setup.ts has already imported the copy that every other import in the test file
 * gets.
 */
export const loadFreshCcI18n = async (): Promise<I18nInstance> => {
	vi.resetModules();
	const { default: freshI18n } = await import("../src/i18n");
	const { waitForCcI18n } = await import("./waitForCcI18n");
	await waitForCcI18n();
	return freshI18n;
};

/**
 * Records what i18next prints to the console from now on (its lines start with
 * "i18next:"), without printing it. `vi.restoreAllMocks()` ends the recording.
 * @returns Reads the lines printed so far, the first argument of each console call
 */
export const recordI18nextOutput = (): (() => string[]) => {
	const spies = (["log", "info", "warn", "error"] as const).map((level) =>
		vi.spyOn(console, level).mockImplementation(() => {}),
	);
	return () =>
		spies
			.flatMap((spy) => spy.mock.calls.map((args: unknown[]) => args[0]))
			.filter(
				(first): first is string =>
					typeof first === "string" && first.startsWith("i18next:"),
			);
};
