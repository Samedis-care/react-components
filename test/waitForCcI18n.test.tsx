import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import ccI18n from "../src/i18n";
import { waitForCcI18n } from "./waitForCcI18n";

const ENGLISH = "../src/assets/i18n/en/translation.json";

describe("waitForCcI18n", () => {
	it("waits for the library's own init while its translations still load, so a first render shows them", async () => {
		// test/setup.ts has already waited for the instance this file imports. A fresh copy of
		// it, with the helper and the hook bound to that copy, gets its English translations
		// only when the test releases them, as on a busy machine where their import takes
		// longer than the test file's own imports.
		let release!: () => void;
		const released = new Promise<void>((resolve) => {
			release = resolve;
		});
		vi.resetModules();
		vi.doMock(ENGLISH, async (importOriginal) => {
			await released;
			return importOriginal();
		});
		try {
			const { default: freshI18n } = await import("../src/i18n");
			const { waitForCcI18n: waitForFreshI18n } =
				await import("./waitForCcI18n");
			const { default: useFreshTranslations } =
				await import("../src/utils/useCCTranslations");
			/** Translated by the fresh instance: suspends (renders nothing) until it has loaded */
			const CancelLabel = () => {
				const { t } = useFreshTranslations();
				return <span>{t("common.buttons.cancel")}</span>;
			};

			expect(freshI18n.isInitialized).toBeFalsy();
			let resolved = false;
			const ready = waitForFreshI18n().then(() => {
				resolved = true;
			});
			// i18next runs an init's load in a setTimeout(0): after one, a second init() would
			// have resolved, with an empty resource store
			await new Promise((resolve) => setTimeout(resolve, 0));
			expect(resolved).toBe(false);

			release();
			await ready;
			render(<CancelLabel />);
			expect(screen.getByText("Cancel")).toBeInTheDocument();
		} finally {
			// also when the test fails before it releases them
			release();
			vi.doUnmock(ENGLISH);
		}
	});

	it("loads the other namespaces it is given", async () => {
		await waitForCcI18n(["translation", "countries"]);
		expect(ccI18n.hasLoadedNamespace("countries")).toBe(true);
	});
});
