import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import React from "react";
import fs from "node:fs";
import path from "node:path";
import {
	act,
	cleanup,
	fireEvent,
	renderHook,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import { Framework } from "../../../src/framework";
import { useBackendDataGridDeleteHandler } from "../../../src/backend-components/DataGrid";
import {
	Model,
	ModelDataTypeStringRendererMUI,
	ModelVisibilityEdit,
} from "../../../src/backend-integration";
import BackendError from "../../../src/backend-integration/Connector/BackendError";
import MockConnector from "../../../src/stories/test-utils/MockConnector";
import ccI18n from "../../../src/i18n";
import type { DataGridSelectionDetails } from "../../../src/standalone/DataGrid/DataGrid";

// jsdom does not implement matchMedia, which the Framework's ThemeProvider needs.
beforeAll(() => {
	if (!window.matchMedia) {
		window.matchMedia = (query: string) => ({
			matches: false,
			media: query,
			onchange: null,
			addListener: () => {},
			removeListener: () => {},
			addEventListener: () => {},
			removeEventListener: () => {},
			dispatchEvent: () => false,
		});
	}
});

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
});

const FILTER = { quickFilter: "", additionalFilters: {}, fieldFilter: {} };

/**
 * What the grid passes with a delete (DataGridProps.onDelete): none of the rows loaded
 * @param ids The ids
 * @param count The number of entries the delete removes, by default the number of ids
 */
const detailsOf = (
	ids: string[],
	count = ids.length,
): DataGridSelectionDetails => ({
	filter: FILTER,
	count,
	rows: [],
	rowLabels: [],
});

const createModel = () => {
	const connector = new MockConnector([
		{ id: "1", title: "One" },
		{ id: "2", title: "Two" },
	]);
	const model = new Model(
		"delete-handler-" + Math.random().toString(16),
		{
			title: {
				type: new ModelDataTypeStringRendererMUI(),
				getLabel: () => "Title",
				visibility: {
					overview: ModelVisibilityEdit,
					edit: ModelVisibilityEdit,
					create: ModelVisibilityEdit,
				},
				customData: null,
			},
		},
		connector,
	);
	return { model, connector };
};

type DeleteHandlerProps = Parameters<typeof useBackendDataGridDeleteHandler>[0];

/**
 * Renders the hook under the Framework (dialogs, translations, query client).
 * The confirmation is skipped unless the props replace customDeleteConfirm
 * (customDeleteConfirm: undefined shows the built-in dialog).
 * @param props Overrides of the hook's props
 * @param prepare Called with the connector before the first render, e.g. to give it
 *                deleteAdvanced
 */
const renderDeleteHandler = (
	props: Partial<DeleteHandlerProps>,
	prepare?: (connector: MockConnector) => void,
) => {
	const { model, connector } = createModel();
	prepare?.(connector);
	const refreshGrid = vi.fn();
	const { result } = renderHook(
		() =>
			useBackendDataGridDeleteHandler(
				{
					model,
					enableDelete: true,
					// skip the confirmation dialog
					customDeleteConfirm: () => {},
					...props,
				},
				refreshGrid,
			),
		{
			wrapper: ({ children }: { children: React.ReactNode }) => (
				<Framework>{children}</Framework>
			),
		},
	);
	return {
		handleDelete: result.current!,
		result,
		connector,
		model,
		refreshGrid,
	};
};

/** Keeps the console clean of the cancel that the handler logs (ISSUE-3497-ITEM-4) */
const silenceConsoleError = () =>
	vi.spyOn(console, "error").mockImplementation(() => {});

const CONFIRM = "backend-components.data-grid.delete.confirm-dialog.";
const ERROR_DIALOG = "backend-components.data-grid.delete.error-dialog.";

describe("useBackendDataGridDeleteHandler onDeleteSettled", () => {
	it("is called after a delete, once the grid refreshed", async () => {
		const onDeleteSettled = vi.fn();
		const { handleDelete, connector, refreshGrid } = renderDeleteHandler({
			onDeleteSettled,
		});
		const deleteMultiple = vi.spyOn(connector, "deleteMultiple");

		await act(() =>
			handleDelete(false, ["1", "2"], FILTER, detailsOf(["1", "2"])),
		);

		expect(deleteMultiple).toHaveBeenCalledWith(["1", "2"], expect.anything());
		expect(onDeleteSettled).toHaveBeenCalledExactlyOnceWith(
			false,
			["1", "2"],
			FILTER,
			undefined,
		);
		expect(refreshGrid.mock.invocationCallOrder[0]).toBeLessThan(
			onDeleteSettled.mock.invocationCallOrder[0],
		);
	});

	it("is called with the error of a failed delete, before the error is shown", async () => {
		const onDeleteSettled = vi.fn();
		const customDeleteErrorHandler = vi.fn();
		const { handleDelete, connector } = renderDeleteHandler({
			onDeleteSettled,
			customDeleteErrorHandler,
		});
		const error = new BackendError("conflict", "conflict");
		vi.spyOn(connector, "deleteMultiple").mockRejectedValue(error);

		await act(() => handleDelete(false, ["1"], FILTER, detailsOf(["1"])));

		expect(onDeleteSettled).toHaveBeenCalledExactlyOnceWith(
			false,
			["1"],
			FILTER,
			error,
		);
		expect(customDeleteErrorHandler).toHaveBeenCalledWith(error);
		expect(onDeleteSettled.mock.invocationCallOrder[0]).toBeLessThan(
			customDeleteErrorHandler.mock.invocationCallOrder[0],
		);
	});

	it("isn't called when the user cancels the confirmation", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const onDeleteSettled = vi.fn();
		const { handleDelete, connector } = renderDeleteHandler({
			onDeleteSettled,
			customDeleteConfirm: () => {
				throw new Error("cancelled");
			},
		});
		const deleteMultiple = vi.spyOn(connector, "deleteMultiple");

		await act(() => handleDelete(false, ["1"], FILTER, detailsOf(["1"])));

		expect(deleteMultiple).not.toHaveBeenCalled();
		expect(onDeleteSettled).not.toHaveBeenCalled();
	});

	it("doesn't turn an error thrown by the callback into a failed delete", async () => {
		const customDeleteErrorHandler = vi.fn();
		const { handleDelete } = renderDeleteHandler({
			onDeleteSettled: () => {
				throw new Error("callback bug");
			},
			customDeleteErrorHandler,
		});

		await expect(
			act(() => handleDelete(false, ["1"], FILTER, detailsOf(["1"]))),
		).rejects.toThrow("callback bug");
		expect(customDeleteErrorHandler).not.toHaveBeenCalled();
	});

	it("[ISSUE-3506-ITEM-8] a failed delete is still reported when onDeleteSettled throws", async () => {
		const customDeleteErrorHandler = vi.fn();
		const { handleDelete, connector } = renderDeleteHandler({
			onDeleteSettled: () => {
				throw new Error("callback bug");
			},
			customDeleteErrorHandler,
		});
		const error = new BackendError("locked", "locked");
		vi.spyOn(connector, "deleteMultiple").mockRejectedValue(error);

		await act(() =>
			handleDelete(false, ["1"], FILTER, detailsOf(["1"])).catch(
				() => undefined,
			),
		);

		expect(
			customDeleteErrorHandler,
			"the failed delete reached the error handler",
		).toHaveBeenCalledExactlyOnceWith(error);
	});

	it("[ISSUE-3506-ITEM-8] the built-in error dialog shows a failed delete when onDeleteSettled throws, and the handler then rejects with what it threw", async () => {
		const { handleDelete, connector } = renderDeleteHandler({
			onDeleteSettled: () => {
				throw new Error("callback bug");
			},
		});
		vi.spyOn(connector, "deleteMultiple").mockRejectedValue(
			new BackendError("The record is locked", "locked"),
		);

		await expect(
			act(() => handleDelete(false, ["1"], FILTER, detailsOf(["1"]))),
		).rejects.toThrow("callback bug");
		const dialog = await screen.findByRole("dialog", { name: "Error" });
		expect(dialog).toHaveTextContent("The record is locked");
	});
});

describe("useBackendDataGridDeleteHandler", () => {
	it("[ISSUE-3506-ITEM-6] a delete rejected with undefined is reported as a failure", async () => {
		const onDeleteSettled = vi.fn();
		const customDeleteErrorHandler = vi.fn();
		const { handleDelete, connector } = renderDeleteHandler({
			onDeleteSettled,
			customDeleteErrorHandler,
		});
		vi.spyOn(connector, "deleteMultiple").mockRejectedValue(undefined);

		await act(() => handleDelete(false, ["1"], FILTER, detailsOf(["1"])));

		expect(onDeleteSettled).toHaveBeenCalledTimes(1);
		expect(
			onDeleteSettled.mock.calls[0][3],
			"the error onDeleteSettled gets",
		).toBeDefined();
		expect(customDeleteErrorHandler).toHaveBeenCalledTimes(1);
	});

	it("[ISSUE-3506-ITEM-6] the error dialog shows a reason the connector rejected with as a string", async () => {
		const { handleDelete, connector } = renderDeleteHandler({});
		vi.spyOn(connector, "deleteMultiple").mockRejectedValue("HTTP 500");

		await act(() => handleDelete(false, ["1"], FILTER, detailsOf(["1"])));

		const dialog = await screen.findByRole("dialog", { name: "Error" });
		expect(dialog).toHaveTextContent("HTTP 500");
	});

	it("[ISSUE-3506-ITEM-6] a reason that is not an Error reaches onDeleteSettled and customDeleteErrorHandler wrapped in one, with the reason as its cause", async () => {
		const onDeleteSettled = vi.fn();
		const customDeleteErrorHandler = vi.fn();
		const { handleDelete, connector } = renderDeleteHandler({
			onDeleteSettled,
			customDeleteErrorHandler,
		});
		vi.spyOn(connector, "deleteMultiple").mockRejectedValue("HTTP 500");

		await act(() => handleDelete(false, ["1"], FILTER, detailsOf(["1"])));

		const error: unknown = onDeleteSettled.mock.calls[0][3];
		expect(error).toBeInstanceOf(Error);
		expect(error).toMatchObject({ message: "HTTP 500", cause: "HTTP 500" });
		expect(customDeleteErrorHandler).toHaveBeenCalledExactlyOnceWith(error);
	});

	it("[ISSUE-3506-ITEM-6] a delete rejected without a reason announces no success, and its error dialog says that no details are available", async () => {
		const { handleDelete, connector } = renderDeleteHandler({});
		vi.spyOn(connector, "deleteMultiple").mockRejectedValue(undefined);

		await act(() => handleDelete(false, ["1"], FILTER, detailsOf(["1"])));

		const dialog = await screen.findByRole("dialog", { name: "Error" });
		expect(dialog).toHaveTextContent(
			ccI18n.t(ERROR_DIALOG + "message", {
				ERROR: ccI18n.t("common.dialogs.error-no-details"),
			}),
		);
		expect(screen.queryByRole("status"), "a success toast").toBeNull();
	});

	it("[ISSUE-3506-ITEM-6] the error dialog says that no details are available for an Error without a message", async () => {
		const onDeleteSettled = vi.fn();
		const { handleDelete, connector } = renderDeleteHandler({
			onDeleteSettled,
		});
		const error = new Error();
		vi.spyOn(connector, "deleteMultiple").mockRejectedValue(error);

		await act(() => handleDelete(false, ["1"], FILTER, detailsOf(["1"])));

		const dialog = await screen.findByRole("dialog", { name: "Error" });
		expect(dialog).toHaveTextContent(
			ccI18n.t(ERROR_DIALOG + "message", {
				ERROR: ccI18n.t("common.dialogs.error-no-details"),
			}),
		);
		expect(
			onDeleteSettled.mock.calls[0][3],
			"an Error reaches onDeleteSettled as it is",
		).toBe(error);
	});

	it("[ISSUE-3506-ITEM-7] renders for a user who cannot delete when enableDeleteAll is set without deleteAdvanced", () => {
		silenceConsoleError();
		let handleDelete: unknown = "not rendered";
		expect(() => {
			handleDelete = renderDeleteHandler({
				enableDelete: false,
				enableDeleteAll: true,
			}).handleDelete;
		}).not.toThrow();
		expect(handleDelete).toBe(undefined);
	});

	it("[ISSUE-3506-ITEM-7] still throws during render while delete is enabled, when enableDeleteAll is set without deleteAdvanced", () => {
		silenceConsoleError();
		expect(() =>
			renderDeleteHandler({ enableDelete: true, enableDeleteAll: true }),
		).toThrow(
			"Delete All functionality requested, but not provided by model backend connector",
		);
	});

	it("[ISSUE-3506-ITEM-5] the confirmation uses the singular for one entry", async () => {
		silenceConsoleError();
		const { handleDelete } = renderDeleteHandler({
			customDeleteConfirm: undefined,
		});
		let pending!: Promise<boolean>;
		act(() => {
			pending = handleDelete(false, ["1"], FILTER, detailsOf(["1"]));
		});
		const dialog = await screen.findByRole("dialog", { name: "Delete" });
		const shown = dialog.textContent;
		fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
		await act(() => pending.catch(() => undefined));

		await ccI18n.loadLanguages(["de"]);
		const german = ccI18n.getFixedT("de")(CONFIRM + "message", {
			NUM: 1,
			count: 1,
		});
		expect(
			{
				en: /\b1 entry\b/.test(shown ?? ""),
				de: /\b1 Eintrag\b/.test(german),
			},
			`singular in ${JSON.stringify({ en: shown, de: german })}`,
		).toEqual({ en: true, de: true });
	});

	it("[ISSUE-3506-ITEM-5] the French Delete is spelled right, the Dutch error title is Dutch and the Uzbek OK is spelled right", async () => {
		await ccI18n.loadLanguages(["fr", "nl", "uz"]);
		const text = (lang: string, key: string) =>
			ccI18n.getResource(lang, "translation", key) as unknown;
		expect({
			// Yes read "Qui"; the button is Delete since ISSUE-3506-ITEM-15
			fr: text("fr", CONFIRM + "buttons.delete"),
			nl: text("nl", ERROR_DIALOG + "title"),
			uz: text("uz", ERROR_DIALOG + "buttons.okay"),
		}).toEqual({
			fr: "Supprimer",
			// "Fout" is what the other Dutch error titles use
			nl: expect.stringMatching(/^Fout\b/) as unknown,
			// "OK" as in the other Uzbek dialogs, or the word spelled with its apostrophe
			uz: expect.stringMatching(/^(OK|xo['ʻ‘’]p)$/i) as unknown,
		});
	});

	it("[ISSUE-3506-ITEM-5] each language puts the number where it belongs and uses the form the number needs", async () => {
		const langs = ["de", "fr", "ru", "uz"];
		await ccI18n.loadLanguages(langs);
		const confirm = (
			lang: string,
			key: "message" | "messageAll",
			count: number,
		) => ccI18n.getFixedT(lang)(CONFIRM + key, { count });
		expect({
			de: confirm("de", "message", 3),
			deAll: confirm("de", "messageAll", 3),
			fr: confirm("fr", "message", 3),
			frAll: confirm("fr", "messageAll", 1),
			ru1: confirm("ru", "message", 1),
			ru3: confirm("ru", "message", 3),
			ru5: confirm("ru", "message", 5),
			ru21: confirm("ru", "message", 21),
			ruAll1: confirm("ru", "messageAll", 1),
			ruAll3: confirm("ru", "messageAll", 3),
			ruAll5: confirm("ru", "messageAll", 5),
			uz: confirm("uz", "message", 3),
		}).toEqual({
			de: "Wirklich 3 Einträge löschen?",
			// the select all confirmation (ISSUE-3506-ITEM-15)
			deAll:
				"Wirklich alle 3 Einträge löschen, die zur aktuellen Suche und zu den Filtern passen?",
			fr: "Souhaitez-vous vraiment supprimer 3 entrées\u00a0?",
			frAll:
				"Souhaitez-vous vraiment supprimer 1 entrée correspondant à la recherche et aux filtres actuels\u00a0?",
			ru1: "Вы действительно хотите удалить 1 запись?",
			ru3: "Вы действительно хотите удалить 3 записи?",
			ru5: "Вы действительно хотите удалить 5 записей?",
			ru21: "Вы действительно хотите удалить 21 запись?",
			ruAll1:
				"Вы действительно хотите удалить 1 запись, соответствующую текущему поиску и фильтрам?",
			ruAll3:
				"Вы действительно хотите удалить все 3 записи, соответствующие текущему поиску и фильтрам?",
			ruAll5:
				"Вы действительно хотите удалить все 5 записей, соответствующих текущему поиску и фильтрам?",
			uz: "Haqiqatan ham 3 ta yozuvni o'chirmoqchimisiz?",
		});
	});

	it("[ISSUE-3506-ITEM-5] has both confirmations in every locale, for each of their plural forms", () => {
		const i18nDir = path.resolve(__dirname, "../../../src/assets/i18n");
		const missing = fs
			.readdirSync(i18nDir, { withFileTypes: true })
			.filter((entry) => entry.isDirectory())
			.flatMap((entry) => {
				const translation = JSON.parse(
					fs.readFileSync(
						path.join(i18nDir, entry.name, "translation.json"),
						"utf8",
					),
				) as {
					"backend-components": {
						"data-grid": {
							delete: { "confirm-dialog": Record<string, unknown> };
						};
					};
				};
				const dialog =
					translation["backend-components"]["data-grid"].delete[
						"confirm-dialog"
					];
				const categories = new Intl.PluralRules(entry.name).resolvedOptions()
					.pluralCategories;
				return ["message", "messageAll"].flatMap((key) => [
					...categories
						.map((category) => `${key}_${category}`)
						.filter((plural) => {
							const text = dialog[plural];
							return !(
								typeof text === "string" &&
								text.includes("{{count}}") &&
								!text.includes("{{NUM}}")
							);
						})
						.map((plural) => `${entry.name}: ${plural}`),
					// the old key without a plural suffix is gone
					...(key in dialog ? [`${entry.name}: ${key} (unsuffixed)`] : []),
				]);
			});
		expect(missing).toEqual([]);
	});
});

describe("useBackendDataGridDeleteHandler result", () => {
	it("[ISSUE-3495-ITEM-4] resolves false when the user cancels, so the grid keeps the selection", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const { handleDelete, connector } = renderDeleteHandler({
			customDeleteConfirm: () => {
				throw new Error("cancelled");
			},
		});
		const deleteMultiple = vi.spyOn(connector, "deleteMultiple");

		await expect(
			act(() => handleDelete(false, ["1"], FILTER, detailsOf(["1"]))),
		).resolves.toBe(false);
		expect(deleteMultiple).not.toHaveBeenCalled();
	});

	it("[ISSUE-3495-ITEM-4] resolves true once the delete ran, also when it failed", async () => {
		const { handleDelete, connector } = renderDeleteHandler({
			customDeleteErrorHandler: vi.fn(),
		});

		await expect(
			act(() => handleDelete(false, ["1"], FILTER, detailsOf(["1"]))),
		).resolves.toBe(true);
		// a failed delete may have deleted some of the records
		vi.spyOn(connector, "deleteMultiple").mockRejectedValue(
			new BackendError("conflict", "conflict"),
		);
		await expect(
			act(() => handleDelete(false, ["2"], FILTER, detailsOf(["2"]))),
		).resolves.toBe(true);
	});
});

describe("useBackendDataGridDeleteHandler announcement", () => {
	it("[ISSUE-3506-ITEM-11] announces a finished delete politely, with the number of entries", async () => {
		const { handleDelete } = renderDeleteHandler({});

		await act(() =>
			handleDelete(false, ["1", "2"], FILTER, detailsOf(["1", "2"])),
		);
		// the toast's text is written into it a frame after the toast
		await waitFor(() =>
			expect(screen.getByRole("status")).toHaveTextContent("2 entries deleted"),
		);
	});

	it("[ISSUE-3506-ITEM-11] says one entry for a single one", async () => {
		const { handleDelete } = renderDeleteHandler({});

		await act(() => handleDelete(false, ["1"], FILTER, detailsOf(["1"])));
		// the toast's text is written into it a frame after the toast
		await waitFor(() =>
			expect(screen.getByRole("status")).toHaveTextContent("1 entry deleted"),
		);
	});

	it("[ISSUE-3506-ITEM-11] says that the selected entries were deleted after a delete of everything except some", async () => {
		const deleteAdvanced = vi.fn();
		const { handleDelete } = renderDeleteHandler(
			{ enableDeleteAll: true },
			(connector) => {
				connector.deleteAdvanced = deleteAdvanced;
			},
		);

		await act(() => handleDelete(true, ["1"], FILTER, detailsOf(["1"])));
		expect(deleteAdvanced).toHaveBeenCalledOnce();
		// the toast's text is written into it a frame after the toast
		await waitFor(() =>
			expect(screen.getByRole("status")).toHaveTextContent(
				"The selected entries have been deleted",
			),
		);
	});

	it("[ISSUE-3506-ITEM-11] announces nothing when the user cancels or the delete fails", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const customDeleteErrorHandler = vi.fn();
		const { handleDelete } = renderDeleteHandler({
			customDeleteConfirm: () => {
				throw new Error("cancelled");
			},
			customDeleteErrorHandler,
		});
		await act(() => handleDelete(false, ["1"], FILTER, detailsOf(["1"])));
		expect(screen.queryByRole("status"), "after a cancel").toBeNull();
		cleanup();

		const failing = renderDeleteHandler({ customDeleteErrorHandler });
		vi.spyOn(failing.connector, "deleteMultiple").mockRejectedValue(
			new BackendError("conflict", "conflict"),
		);
		await act(() =>
			failing.handleDelete(false, ["1"], FILTER, detailsOf(["1"])),
		);
		expect(customDeleteErrorHandler).toHaveBeenCalledOnce();
		expect(screen.queryByRole("status"), "after a failure").toBeNull();
	});

	it("[ISSUE-3506-ITEM-11] customDeleteSuccessHandler replaces the toast, before onDeleteSettled", async () => {
		const customDeleteSuccessHandler = vi.fn();
		const onDeleteSettled = vi.fn();
		const { handleDelete } = renderDeleteHandler({
			customDeleteSuccessHandler,
			onDeleteSettled,
		});

		await act(() =>
			handleDelete(false, ["1", "2"], FILTER, detailsOf(["1", "2"])),
		);
		expect(customDeleteSuccessHandler).toHaveBeenCalledExactlyOnceWith(
			false,
			["1", "2"],
			FILTER,
		);
		expect(customDeleteSuccessHandler.mock.invocationCallOrder[0]).toBeLessThan(
			onDeleteSettled.mock.invocationCallOrder[0],
		);
		expect(screen.queryByRole("status")).toBeNull();
	});

	it("[ISSUE-3506-ITEM-11] has the message in every locale, for each of its plural forms", () => {
		const i18nDir = path.resolve(__dirname, "../../../src/assets/i18n");
		const missing = fs
			.readdirSync(i18nDir, { withFileTypes: true })
			.filter((entry) => entry.isDirectory())
			.flatMap((entry) => {
				const translation = JSON.parse(
					fs.readFileSync(
						path.join(i18nDir, entry.name, "translation.json"),
						"utf8",
					),
				) as {
					"backend-components": {
						"data-grid": {
							delete: { "success-toast"?: Record<string, string> };
						};
					};
				};
				const toast =
					translation["backend-components"]["data-grid"].delete[
						"success-toast"
					] ?? {};
				return [
					...new Intl.PluralRules(entry.name)
						.resolvedOptions()
						.pluralCategories.filter(
							(category) =>
								!toast[`message_${category}`]?.includes("{{count}}"),
						)
						.map((category) => `${entry.name}: message_${category}`),
					...(toast.messageInverted ? [] : [`${entry.name}: messageInverted`]),
				];
			});
		expect(missing).toEqual([]);
	});
});

const PEOPLE = [
	"Alice Mueller",
	"Bob Smith",
	"Carol Jones",
	"Dave Brown",
	"Eve Davis",
	"Frank Wilson",
	"Grace Lee",
];

/**
 * What the grid passes with a delete of the people of PEOPLE with these labels
 * @param labels The labels of the selected rows the grid has loaded
 * @param count The number of entries the delete removes
 */
const detailsWithLabels = (
	labels: string[],
	count = labels.length,
): DataGridSelectionDetails => ({
	filter: FILTER,
	count,
	rows: labels.map((label, index) => ({ id: String(index + 1), name: label })),
	rowLabels: labels,
});

/**
 * Starts a delete with the built-in confirmation and waits for the dialog
 * @returns The dialog, the pending handler and what renderDeleteHandler returns
 */
const openConfirmation = async (
	invert: boolean,
	ids: string[],
	details: DataGridSelectionDetails,
) => {
	silenceConsoleError();
	const rendered = renderDeleteHandler({ customDeleteConfirm: undefined });
	let pending!: Promise<boolean>;
	act(() => {
		pending = rendered.handleDelete(invert, ids, FILTER, details);
	});
	const dialog = await screen.findByRole("dialog", { name: "Delete" });
	return { ...rendered, dialog, pending };
};

/** The texts of the list of names in the confirmation, null without one */
const namesIn = (dialog: HTMLElement) =>
	within(dialog).queryByRole("list") &&
	within(dialog)
		.getAllByRole("listitem")
		.map((item) => item.textContent);

/** Cancels the confirmation and waits for the handler */
const cancel = async (dialog: HTMLElement, pending: Promise<boolean>) => {
	fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
	return act(() => pending);
};

describe("useBackendDataGridDeleteHandler confirmation and error dialog", () => {
	it("[ISSUE-3506-ITEM-15] the confirmation names the first five selected rows by their labels and counts the others", async () => {
		const ids = PEOPLE.map((_label, index) => String(index + 1));
		const { dialog, pending } = await openConfirmation(
			false,
			ids,
			detailsWithLabels(PEOPLE),
		);

		expect(dialog).toHaveTextContent("Do you really want to delete 7 entries?");
		expect(namesIn(dialog)).toEqual([
			"Alice Mueller",
			"Bob Smith",
			"Carol Jones",
			"Dave Brown",
			"Eve Davis",
			"and 2 more entries",
		]);
		// the names are part of the dialog's description, which a screen reader reads with it
		expect(dialog).toHaveAccessibleDescription(/Alice Mueller.*Eve Davis/);
		await expect(cancel(dialog, pending)).resolves.toBe(false);
	});

	it("[ISSUE-3506-ITEM-15] the confirmation counts selected rows that are not loaded or have no label with the others, and lists no one without a label", async () => {
		const first = await openConfirmation(
			false,
			["1", "2", "3", "4"],
			detailsWithLabels(["", "Bob Smith"], 4),
		);
		expect(namesIn(first.dialog)).toEqual(["Bob Smith", "and 3 more entries"]);
		await cancel(first.dialog, first.pending);
		cleanup();

		const second = await openConfirmation(
			false,
			["1", "2"],
			detailsWithLabels(["", ""]),
		);
		expect(second.dialog).toHaveTextContent(
			"Do you really want to delete 2 entries?",
		);
		expect(namesIn(second.dialog), "a list without names").toBeNull();
		await cancel(second.dialog, second.pending);
	});

	it("[ISSUE-3506-ITEM-15] after select all the confirmation counts the entries the delete removes, those matching the search and filters, not the ones kept", async () => {
		// select all over 12 entries, two of them unticked again
		const { dialog, pending } = await openConfirmation(
			true,
			["2", "4"],
			detailsWithLabels(["Alice Mueller", "Carol Jones"], 10),
		);

		expect(dialog).toHaveTextContent(
			"Do you really want to delete all 10 entries that match the current search and filters?",
		);
		expect(dialog).not.toHaveTextContent(/except|2 entries/);
		expect(namesIn(dialog)).toEqual([
			"Alice Mueller",
			"Carol Jones",
			"and 8 more entries",
		]);
		await cancel(dialog, pending);
		cleanup();

		const one = await openConfirmation(true, ["2"], detailsWithLabels([], 1));
		expect(one.dialog).toHaveTextContent(
			"Do you really want to delete the 1 entry that matches the current search and filters?",
		);
		await cancel(one.dialog, one.pending);
	});

	it("[ISSUE-3506-ITEM-15] the confirmation's buttons are Delete and Cancel", async () => {
		const first = await openConfirmation(
			false,
			["1"],
			detailsWithLabels(["One"]),
		);
		const deleteMultiple = vi.spyOn(first.connector, "deleteMultiple");
		expect(
			within(first.dialog)
				.getAllByRole("button")
				.map((button) => button.textContent),
		).toEqual(["Delete", "Cancel"]);
		await expect(cancel(first.dialog, first.pending)).resolves.toBe(false);
		expect(deleteMultiple).not.toHaveBeenCalled();
		cleanup();

		const second = await openConfirmation(
			false,
			["1"],
			detailsWithLabels(["One"]),
		);
		const confirmedDelete = vi.spyOn(second.connector, "deleteMultiple");
		fireEvent.click(
			within(second.dialog).getByRole("button", { name: "Delete" }),
		);
		await expect(act(() => second.pending)).resolves.toBe(true);
		expect(confirmedDelete).toHaveBeenCalledWith(["1"], expect.anything());
	});

	it("[ISSUE-3506-ITEM-15] customDeleteConfirm gets the number of entries the delete removes and the selected rows with their labels", async () => {
		const customDeleteConfirm = vi.fn();
		const deleteAdvanced = vi.fn();
		const { handleDelete } = renderDeleteHandler(
			{ customDeleteConfirm, enableDeleteAll: true },
			(connector) => {
				connector.deleteAdvanced = deleteAdvanced;
			},
		);
		const details = detailsWithLabels(["Alice Mueller"], 10);

		await act(() => handleDelete(true, ["2", "4"], FILTER, details));

		expect(customDeleteConfirm).toHaveBeenCalledExactlyOnceWith(
			true,
			["2", "4"],
			FILTER,
			details,
		);
		expect(deleteAdvanced).toHaveBeenCalledOnce();
	});

	it("[ISSUE-3506-ITEM-15] the error dialog says that some entries may have been deleted and that the list has been reloaded", async () => {
		const { handleDelete, connector, refreshGrid } = renderDeleteHandler({});
		vi.spyOn(connector, "deleteMultiple").mockRejectedValue("HTTP 500");

		await act(() =>
			handleDelete(false, ["1", "2"], FILTER, detailsOf(["1", "2"])),
		);

		const dialog = await screen.findByRole("dialog", { name: "Error" });
		expect(dialog).toHaveTextContent(
			"Deleting the selected entries failed: HTTP 500",
		);
		expect(dialog).toHaveTextContent(
			"Some of them may have been deleted anyway. The list has been reloaded and shows the entries that are left.",
		);
		expect(refreshGrid).toHaveBeenCalledOnce();
	});

	it("[ISSUE-3506-ITEM-15] has the confirmation's list, its buttons and the error dialog's note in every locale, and none of the replaced keys", () => {
		const i18nDir = path.resolve(__dirname, "../../../src/assets/i18n");
		const missing = fs
			.readdirSync(i18nDir, { withFileTypes: true })
			.filter((entry) => entry.isDirectory())
			.flatMap((entry) => {
				const translation = JSON.parse(
					fs.readFileSync(
						path.join(i18nDir, entry.name, "translation.json"),
						"utf8",
					),
				) as {
					"backend-components": {
						"data-grid": {
							delete: {
								"confirm-dialog": Record<string, unknown> & {
									buttons: Record<string, unknown>;
								};
								"error-dialog": Record<string, unknown>;
							};
						};
					};
				};
				const { "confirm-dialog": dialog, "error-dialog": error } =
					translation["backend-components"]["data-grid"].delete;
				const isText = (text: unknown) =>
					typeof text === "string" && text.trim() !== "";
				return [
					...new Intl.PluralRules(entry.name)
						.resolvedOptions()
						.pluralCategories.map((category) => `more_${category}`)
						.filter((key) => {
							const text = dialog[key];
							return !(typeof text === "string" && text.includes("{{count}}"));
						}),
					...["delete", "cancel"]
						.filter((key) => !isText(dialog.buttons[key]))
						.map((key) => `buttons.${key}`),
					...(isText(error.reloaded) ? [] : ["error-dialog.reloaded"]),
					...Object.keys(dialog)
						.filter((key) => key.startsWith("messageInverted"))
						.concat(["yes", "no"].filter((key) => key in dialog.buttons))
						.map((key) => `${key} (replaced)`),
				].map((key) => `${entry.name}: ${key}`);
			});
		expect(missing).toEqual([]);
	});
});
