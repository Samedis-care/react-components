import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * This file must not import any components-care module statically: the bug is about which
 * module is evaluated first. Each test starts from an empty module registry and imports one
 * selector module as the first components-care module. A module cycle shows up as
 * `Cannot read properties of undefined (reading '__emotion_styles')` at import time: the
 * standalone DataGrid's backend filters call styled(BackendSingleSelect) and
 * styled(BackendMultipleSelect) while those modules are still evaluating.
 */
describe("backend selector modules imported first", () => {
	beforeEach(() => {
		vi.resetModules();
	});

	it("[ISSUE-3510-ITEM-17] BackendSingleSelect can be the first components-care module imported", async () => {
		const module =
			await import("../../../src/backend-components/Selector/BackendSingleSelect");
		expect(module.default).toBeDefined();
		// transforming the whole module graph takes about 25s in jsdom
	}, 120_000);

	it("[ISSUE-3510-ITEM-17] BackendMultipleSelect can be the first components-care module imported", async () => {
		const module =
			await import("../../../src/backend-components/Selector/BackendMultipleSelect");
		expect(module.default).toBeDefined();
	}, 120_000);

	it("BackendMultiSelect can be the first components-care module imported", async () => {
		const module =
			await import("../../../src/backend-components/Selector/BackendMultiSelect");
		expect(module.default).toBeDefined();
	}, 120_000);

	it("BackendMultiSelectWithTags can be the first components-care module imported", async () => {
		const module =
			await import("../../../src/backend-components/Selector/BackendMultiSelectWithTags");
		expect(module.default).toBeDefined();
	}, 120_000);

	it("BackendDataGridMultiSelect can be the first components-care module imported", async () => {
		const module =
			await import("../../../src/backend-components/Selector/BackendDataGridMultiSelect");
		expect(module.default).toBeDefined();
	}, 120_000);

	it("FormSelectors can be the first components-care module imported", async () => {
		const module =
			await import("../../../src/backend-components/Selector/FormSelectors");
		expect(module.FormBackendSingleSelect).toBeDefined();
		expect(module.FormBackendMultiSelect).toBeDefined();
	}, 120_000);
});
