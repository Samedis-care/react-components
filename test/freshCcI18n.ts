import { vi } from "vitest";
import type { i18n as I18nInstance } from "i18next";
import type * as CcI18nModule from "../src/i18n";

/**
 * Imports a fresh copy of the library's i18next instance, as an app does when it loads
 * the library, and resolves once that copy has initialized and loaded its translations.
 * test/setup.ts has already imported the copy that every other import in the test file
 * gets.
 * @param beforeDetection Called with the fresh copy's module right after the import,
 * before the copy detects its language, as an app's entry point runs its own code right
 * after its imports. Default: none.
 */
export const loadFreshCcI18n = async (
	beforeDetection?: (freshModule: typeof CcI18nModule) => void,
): Promise<I18nInstance> => {
	vi.resetModules();
	const freshModule = await import("../src/i18n");
	beforeDetection?.(freshModule);
	const { waitForCcI18n } = await import("./waitForCcI18n");
	await waitForCcI18n();
	return freshModule.default;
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
