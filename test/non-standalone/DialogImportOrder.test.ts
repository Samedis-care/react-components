import { describe, it, expect } from "vitest";

/**
 * This file must not import any components-care module statically: the bug is
 * about which module is evaluated first. Dialog/Utils used to import the
 * backend-components barrel, which reaches LocaleSelectorDialog, which styles
 * DialogTitle from the Dialog index while that index is still evaluating.
 */
describe("Dialog index import", () => {
	it("[ISSUE-3497-ITEM-12] the Dialog index can be the first components-care module imported", async () => {
		const dialogs = await import("../../src/non-standalone/Dialog");
		expect(dialogs.DialogTitle).toBeDefined();
		expect(dialogs.showErrorDialog).toBeDefined();
		// transforming the whole module graph takes about 25s in jsdom
	}, 120_000);
});
