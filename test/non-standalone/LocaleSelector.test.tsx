import React from "react";
import fs from "node:fs";
import path from "node:path";
import {
	describe,
	it,
	expect,
	vi,
	afterEach,
	beforeAll,
	beforeEach,
	expectTypeOf,
} from "vitest";
import {
	render,
	screen,
	fireEvent,
	cleanup,
	act,
	waitFor,
	within,
} from "@testing-library/react";
import { Dialog, DialogTitle as MuiDialogTitle } from "@mui/material";
import { createTheme, ThemeProvider, type Theme } from "@mui/material/styles";
import { createMemoryHistory } from "history";
import { setFrameworkHistory } from "../../src/framework/History";
import DialogContextProvider, {
	DialogContextType,
	useDialogContext,
} from "../../src/framework/DialogContextProvider";
import ccI18n from "../../src/i18n";
import { waitForCcI18n } from "../waitForCcI18n";
import LocaleSelectorDialog, {
	type LocaleSelectorDialogClassKey,
	type LocaleSelectorDialogProps,
} from "../../src/non-standalone/LocaleSelector/LocaleSelectorDialog";
import { showLocaleSelectorDialog } from "../../src/non-standalone/LocaleSelector/showLocaleSelectorDialog";
import type { DialogPromise } from "../../src/non-standalone/Dialog/Utils";
import type {
	showLocaleSelectorDialog as RootShowLocaleSelectorDialog,
	LocaleSelectorDialogClassKey as RootLocaleSelectorDialogClassKey,
	LocaleSelectorDialogContentClassKey as RootLocaleSelectorDialogContentClassKey,
	LocaleSelectorDialogProps as RootLocaleSelectorDialogProps,
	LocaleSelectorEntryClassKey as RootLocaleSelectorEntryClassKey,
} from "../../src";
import type { LocaleSelectorDialogContentClassKey } from "../../src/non-standalone/LocaleSelector/LocaleSelectorDialogContent";
import type { LocaleSelectorEntryClassKey } from "../../src/non-standalone/LocaleSelector/LocaleSelectorEntry";

const DE = ["de"];

/**
 * jsdom has no ResizeObserver, and without one react-window renders no rows at
 * all, so every "row X is absent" check would pass vacuously. The stub reports
 * this height for the list at once: 600px mounts rows 1-9 plus 2 overscan.
 * Rows measure 70px (react-window reads borderBoxSize for measured row heights).
 */
let listHeight = 600;

beforeAll(async () => {
	window.ResizeObserver = class {
		constructor(private cb: ResizeObserverCallback) {}
		observe(target: Element) {
			this.cb(
				[
					{
						target,
						contentRect: { height: listHeight, width: 400 },
						borderBoxSize: [{ blockSize: 70, inlineSize: 400 }],
					} as unknown as ResizeObserverEntry,
				],
				this,
			);
		}
		unobserve() {}
		disconnect() {}
	};
	await waitForCcI18n(["translation", "locale-switcher"]);
	await ccI18n.changeLanguage("en-US");
	// the dialog's rows come from a lazy chunk, which the file's first dialog waits for:
	// its first import alone can outlast waitFor's 1s on a loaded machine. Wait for the
	// chunk here, as for the namespace above, and React.lazy gets it from the module cache
	await import("../../src/non-standalone/LocaleSelector/LocaleSelectorDialogContent");
});
beforeEach(() => {
	setFrameworkHistory(createMemoryHistory());
	listHeight = 600;
});
afterEach(async () => {
	cleanup();
	vi.restoreAllMocks();
	// a real switch changes the shared instance and the detector's cache
	await ccI18n.changeLanguage("en-US");
	localStorage.clear();
});

let ctx: DialogContextType;
const Grab = () => {
	ctx = useDialogContext();
	return null;
};
const mount = (theme: Theme = createTheme()) =>
	render(
		<ThemeProvider theme={theme}>
			<DialogContextProvider>
				<Grab />
			</DialogContextProvider>
		</ThemeProvider>,
	);
const open = (dialog: React.ReactNode) =>
	act(() => {
		ctx[0](dialog);
	});
/** lets pending promise continuations and their state updates settle */
const flush = async () => {
	for (let i = 0; i < 20; i++) await act(() => Promise.resolve());
};
/** all mounted dialogs, including the ones a dialog on top hides */
const dialogEls = () =>
	Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"]'));
/** the rendered rows: the options of the list */
const rows = () =>
	Array.from(document.querySelectorAll<HTMLElement>('[role="option"]'));
/** the rows appear after the lazy content chunk and the locale-switcher namespace */
const waitRows = () =>
	waitFor(() => {
		if (!rows().length) throw new Error("no rows rendered");
		return rows();
	});
/** the row (role=option) whose texts include the given text */
const rowBtn = (text: string) =>
	waitFor(() => {
		const button = rows().find((el) => el.textContent?.includes(text));
		if (!button) throw new Error("no row " + text);
		return button;
	});
const search = async (query: string) => {
	fireEvent.change(searchInput(), { target: { value: query } });
	await flush();
};
const searchInput = () => {
	const input = document.querySelector<HTMLInputElement>(
		'[role="dialog"] input',
	);
	if (!input) throw new Error("no search input");
	return input;
};
/** what the list says when the search matches none of its rows */
const noLocalesText = () =>
	ccI18n.t("non-standalone.language-switcher.no-matches");
/** what the list says when supportedLocales leaves it without a row */
const noLanguagesText = () =>
	ccI18n.t("non-standalone.language-switcher.no-languages");
/**
 * The dialog's search status. The dialog has two status regions: the search's, which
 * always has a text, and the busy overlay's, which is empty until a locale is picked
 */
const searchStatus = () => {
	const statuses = within(screen.getByRole("dialog"))
		.getAllByRole("status")
		.filter((status) => status.textContent !== "");
	expect(statuses).toHaveLength(1);
	return statuses[0];
};

type ChangeLanguage = typeof ccI18n.changeLanguage;
/** replaces ccI18n.changeLanguage with a call that stays pending until released */
const holdSwitch = () => {
	let resolve: (() => void) | undefined;
	const spy = vi.spyOn(ccI18n, "changeLanguage").mockImplementation(
		(() =>
			new Promise<void>((res) => {
				resolve = res;
			})) as unknown as ChangeLanguage,
	);
	return {
		spy,
		release: async () => {
			await act(async () => {
				resolve?.();
				await Promise.resolve();
			});
			await flush();
		},
	};
};

type ReadFn = (
	lng: string,
	ns: string,
	cb: (err: unknown, data: unknown) => void,
) => void;
const backend = () =>
	(
		ccI18n.services.backendConnector as unknown as {
			backend: { read: ReadFn };
		}
	).backend;

/** the close button in the dialog's title */
const closeButton = () =>
	within(screen.getByRole("dialog")).getByRole("button", { name: "Close" });
/** a click on the area around the dialog box (MUI's backdrop click) */
const clickBackdrop = () => {
	const container = document.querySelector<HTMLElement>(".MuiDialog-container");
	if (!container) throw new Error("no dialog container");
	fireEvent.mouseDown(container);
	fireEvent.click(container);
};
const dismissals: [string, () => void][] = [
	["the close button", () => fireEvent.click(closeButton())],
	[
		"Escape",
		() => fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" }),
	],
	["a backdrop click", clickBackdrop],
];

/** renders the dialog from state, as an app does with an MUI Dialog */
const Inline = (props: { onClose: () => void }) => {
	const { onClose } = props;
	const [open, setOpen] = React.useState(true);
	const close = React.useCallback(() => {
		onClose();
		setOpen(false);
	}, [onClose]);
	return open ? (
		<LocaleSelectorDialog supportedLocales={DE} onClose={close} />
	) : null;
};

describe("LocaleSelectorDialog", () => {
	describe("onClose", () => {
		it.each(dismissals)(
			"[ISSUE-3499-ITEM-17] rendered without pushDialog, %s calls onClose, which closes it by no longer rendering it",
			async (_way, dismiss) => {
				const onClose = vi.fn();
				render(
					<DialogContextProvider>
						<Inline onClose={onClose} />
					</DialogContextProvider>,
				);
				await rowBtn("Austria");
				dismiss();
				expect(onClose).toHaveBeenCalledTimes(1);
				await waitFor(() => expect(dialogEls()).toHaveLength(0));
			},
		);

		it.each(dismissals)(
			"[ISSUE-3499-ITEM-17] pushed, %s closes it and calls onClose once",
			async (_way, dismiss) => {
				const onClose = vi.fn();
				mount();
				open(<LocaleSelectorDialog supportedLocales={DE} onClose={onClose} />);
				await rowBtn("Austria");
				dismiss();
				await waitFor(() => expect(dialogEls()).toHaveLength(0));
				await flush();
				expect(onClose).toHaveBeenCalledTimes(1);
			},
		);

		it("[ISSUE-3499-ITEM-17] rendered without pushDialog, a pick calls onClose once the language is applied", async () => {
			const onClose = vi.fn(() => {
				// the language is applied before the dialog reports itself closed
				expect(ccI18n.language).toBe("fr-FR");
			});
			render(
				<DialogContextProvider>
					<LocaleSelectorDialog supportedLocales={["fr"]} onClose={onClose} />
				</DialogContextProvider>,
			);
			fireEvent.click(await rowBtn("France"));
			await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1), {
				timeout: 10000,
			});
			expect(onClose).toHaveReturned();
		});

		it("[ISSUE-3499-ITEM-17] pushed, a pick closes it and calls onClose once", async () => {
			const onClose = vi.fn();
			mount();
			open(
				<LocaleSelectorDialog supportedLocales={["fr"]} onClose={onClose} />,
			);
			fireEvent.click(await rowBtn("France"));
			await waitFor(() => expect(dialogEls()).toHaveLength(0), {
				timeout: 10000,
			});
			await flush();
			expect(ccI18n.language).toBe("fr-FR");
			expect(onClose).toHaveBeenCalledTimes(1);
		});

		it("[ISSUE-3499-ITEM-17] removed while the picked language loads, neither onChange nor onClose is called when the load ends", async () => {
			const { release } = holdSwitch();
			const onChange = vi.fn();
			const onClose = vi.fn();
			const { rerender } = render(
				<DialogContextProvider>
					<LocaleSelectorDialog
						supportedLocales={DE}
						onChange={onChange}
						onClose={onClose}
					/>
				</DialogContextProvider>,
			);
			fireEvent.click(await rowBtn("Austria"));
			await flush();
			rerender(<DialogContextProvider>{null}</DialogContextProvider>);
			await flush();
			expect(dialogEls()).toHaveLength(0);
			await release();
			expect(onChange).not.toHaveBeenCalled();
			expect(onClose).not.toHaveBeenCalled();
		});

		it("[ISSUE-3499-ITEM-17] the onClose of the latest render is called", async () => {
			const first = vi.fn();
			const latest = vi.fn();
			const { rerender } = render(
				<DialogContextProvider>
					<LocaleSelectorDialog supportedLocales={DE} onClose={first} />
				</DialogContextProvider>,
			);
			await rowBtn("Austria");
			rerender(
				<DialogContextProvider>
					<LocaleSelectorDialog supportedLocales={DE} onClose={latest} />
				</DialogContextProvider>,
			);
			fireEvent.click(closeButton());
			expect(first).not.toHaveBeenCalled();
			expect(latest).toHaveBeenCalledTimes(1);
		});
	});

	describe("onChange", () => {
		it("[ISSUE-3499-ITEM-17] a pick calls onChange with the picked locale once it is applied, then onClose", async () => {
			const calls: string[] = [];
			const onChange = vi.fn((locale: string) => {
				calls.push(`change ${locale}, language ${ccI18n.language}`);
			});
			const onClose = vi.fn(() => {
				calls.push("close");
			});
			mount();
			open(
				<LocaleSelectorDialog
					supportedLocales={["fr"]}
					onChange={onChange}
					onClose={onClose}
				/>,
			);
			fireEvent.click(await rowBtn("France"));
			await waitFor(() => expect(dialogEls()).toHaveLength(0), {
				timeout: 10000,
			});
			await flush();
			expect(calls).toEqual(["change fr-FR, language fr-FR", "close"]);
		});

		it("[ISSUE-3499-ITEM-17] picking the current locale again calls onChange with it", async () => {
			const onChange = vi.fn();
			mount();
			open(
				<LocaleSelectorDialog
					supportedLocales={["en-US"]}
					onChange={onChange}
				/>,
			);
			fireEvent.click(await rowBtn("United States"));
			await waitFor(() => expect(dialogEls()).toHaveLength(0));
			await flush();
			expect(onChange).toHaveBeenCalledExactlyOnceWith("en-US");
		});

		it("[ISSUE-3499-ITEM-17] the onChange of the latest render is called", async () => {
			const first = vi.fn();
			const latest = vi.fn();
			const { rerender } = render(
				<DialogContextProvider>
					<LocaleSelectorDialog supportedLocales={["fr"]} onChange={first} />
				</DialogContextProvider>,
			);
			const row = await rowBtn("France");
			rerender(
				<DialogContextProvider>
					<LocaleSelectorDialog supportedLocales={["fr"]} onChange={latest} />
				</DialogContextProvider>,
			);
			fireEvent.click(row);
			await waitFor(() => expect(latest).toHaveBeenCalledTimes(1), {
				timeout: 10000,
			});
			expect(latest).toHaveBeenCalledWith("fr-FR");
			expect(first).not.toHaveBeenCalled();
		});

		it("[ISSUE-3499-ITEM-17] a language that fails to load calls neither onChange nor onClose, and the dialog can be closed again once the error is acknowledged", async () => {
			// es is used by no other test: i18next does not retry a failed load
			const read = backend().read.bind(backend());
			vi.spyOn(backend(), "read").mockImplementation((lng, ns, cb) =>
				lng.startsWith("es")
					? cb(new Error("ChunkLoadError"), null)
					: read(lng, ns, cb),
			);
			vi.spyOn(console, "error").mockImplementation(() => {});
			const onChange = vi.fn();
			const onClose = vi.fn();
			mount();
			open(
				<LocaleSelectorDialog
					supportedLocales={["es-ES"]}
					onChange={onChange}
					onClose={onClose}
				/>,
			);
			fireEvent.click(await rowBtn("Spain"));
			await waitFor(() => expect(dialogEls()).toHaveLength(2), {
				timeout: 10000,
			});
			fireEvent.click(
				within(dialogEls()[1]).getByRole("button", { name: "OK" }),
			);
			await waitFor(() => expect(dialogEls()).toHaveLength(1));
			await flush();
			expect(onChange).not.toHaveBeenCalled();
			expect(onClose).not.toHaveBeenCalled();
			fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
			await waitFor(() => expect(dialogEls()).toHaveLength(0));
			expect(onClose).toHaveBeenCalledTimes(1);
			expect(onChange).not.toHaveBeenCalled();
		});
	});

	describe("while the picked language loads", () => {
		it.each(dismissals)(
			"[ISSUE-3499-ITEM-17] %s is ignored, and the dialog closes once the language is applied",
			async (_way, dismiss) => {
				const { release } = holdSwitch();
				const onChange = vi.fn();
				const onClose = vi.fn();
				mount();
				open(
					<LocaleSelectorDialog
						supportedLocales={DE}
						onChange={onChange}
						onClose={onClose}
					/>,
				);
				fireEvent.click(await rowBtn("Austria"));
				await flush();
				dismiss();
				await flush();
				expect(dialogEls()).toHaveLength(1);
				expect(onClose).not.toHaveBeenCalled();
				await release();
				await waitFor(() => expect(dialogEls()).toHaveLength(0));
				expect(onChange).toHaveBeenCalledExactlyOnceWith("de-AT");
				expect(onClose).toHaveBeenCalledTimes(1);
			},
		);

		it.each(dismissals)(
			"[ISSUE-3499-ITEM-17] rendered without pushDialog, %s is ignored until the language is applied",
			async (_way, dismiss) => {
				const { release } = holdSwitch();
				const onClose = vi.fn();
				render(
					<DialogContextProvider>
						<Inline onClose={onClose} />
					</DialogContextProvider>,
				);
				fireEvent.click(await rowBtn("Austria"));
				await flush();
				dismiss();
				await flush();
				expect(onClose).not.toHaveBeenCalled();
				expect(dialogEls()).toHaveLength(1);
				await release();
				expect(onClose).toHaveBeenCalledTimes(1);
				await waitFor(() => expect(dialogEls()).toHaveLength(0));
			},
		);

		it("[ISSUE-3499-ITEM-6] the picked row keeps keyboard focus, also when it is rendered anew", async () => {
			holdSwitch();
			mount();
			open(<LocaleSelectorDialog supportedLocales={DE} />);
			const target = await rowBtn("Austria");
			act(() => target.focus());
			fireEvent.keyDown(target, { key: "Enter" });
			await flush();
			// the row's element, whether it is the same or a new one
			expect(document.activeElement).toBe(await rowBtn("Austria"));
		});
	});

	describe("showLocaleSelectorDialog", () => {
		const show = (props: Parameters<typeof showLocaleSelectorDialog>[1]) => {
			let result: DialogPromise<string | null> | undefined;
			act(() => {
				result = showLocaleSelectorDialog(ctx[0], props);
			});
			if (!result) throw new Error("nothing shown");
			const settled = vi.fn();
			result.then(settled, settled);
			return { result, settled };
		};

		it("[ISSUE-3499-ITEM-17] is exported from the package root", () => {
			const fromRoot: typeof RootShowLocaleSelectorDialog =
				showLocaleSelectorDialog;
			expect(fromRoot).toBeTypeOf("function");
		});

		it("[ISSUE-3499-ITEM-17] resolves to the picked locale once it is applied, and the dialog is closed", async () => {
			mount();
			const { settled } = show({ supportedLocales: ["fr"] });
			fireEvent.click(await rowBtn("France"));
			await waitFor(() => expect(settled).toHaveBeenCalledWith("fr-FR"), {
				timeout: 10000,
			});
			expect(ccI18n.language).toBe("fr-FR");
			await waitFor(() => expect(dialogEls()).toHaveLength(0));
			expect(settled).toHaveBeenCalledTimes(1);
		});

		it.each(dismissals)(
			"[ISSUE-3499-ITEM-17] resolves to null when %s dismisses the dialog",
			async (_way, dismiss) => {
				mount();
				const { settled } = show({ supportedLocales: DE });
				await rowBtn("Austria");
				dismiss();
				await waitFor(() => expect(dialogEls()).toHaveLength(0));
				await flush();
				expect(settled).toHaveBeenCalledExactlyOnceWith(null);
			},
		);

		it("[ISSUE-3499-ITEM-17] its close() closes the dialog and resolves to null at once", async () => {
			mount();
			const { result, settled } = show({ supportedLocales: DE });
			await rowBtn("Austria");
			act(() => result.close());
			await flush();
			expect(settled).toHaveBeenCalledExactlyOnceWith(null);
			await waitFor(() => expect(dialogEls()).toHaveLength(0));
		});

		it("[ISSUE-3499-ITEM-17] stays pending while the picked language loads, also through Escape", async () => {
			const { release } = holdSwitch();
			mount();
			const { settled } = show({ supportedLocales: DE });
			fireEvent.click(await rowBtn("Austria"));
			await flush();
			fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
			await flush();
			expect(settled).not.toHaveBeenCalled();
			await release();
			expect(settled).toHaveBeenCalledExactlyOnceWith("de-AT");
		});
	});

	describe("supportedLocales", () => {
		it("[ISSUE-3499-ITEM-12] is required: the app names the languages it can show", () => {
			expectTypeOf<
				Omit<LocaleSelectorDialogProps, "supportedLocales">
			>().not.toExtend<LocaleSelectorDialogProps>();
			type ShowProps = Parameters<typeof showLocaleSelectorDialog>[1];
			expectTypeOf<
				Omit<ShowProps, "supportedLocales">
			>().not.toExtend<ShowProps>();
		});

		it("[ISSUE-3499-ITEM-12] a dialog that gets none at all offers no language, not every Components-Care language", async () => {
			mount();
			// @ts-expect-error supportedLocales is required
			open(<LocaleSelectorDialog />);
			await waitFor(() =>
				expect(searchStatus()).toHaveTextContent(noLanguagesText()),
			);
			expect(rows()).toHaveLength(0);
		});

		it.each([["de-at"], ["de_AT"], ["DE-at"], ["De_aT"]])(
			"[ISSUE-3499-ITEM-17] %s is read as de-AT, ignoring case and with _ for -",
			async (entry) => {
				mount();
				open(<LocaleSelectorDialog supportedLocales={[entry]} />);
				await waitRows();
				expect(rows()).toHaveLength(1);
				expect(rows()[0]).toHaveTextContent("Austria");
			},
		);

		it("[ISSUE-3499-ITEM-17] a language matches ignoring case: DE offers every German row", async () => {
			mount();
			open(<LocaleSelectorDialog supportedLocales={["DE"]} />);
			await waitRows();
			expect(rows()[0]).toHaveAttribute("aria-setsize", "11");
		});

		it("[ISSUE-3499-ITEM-17] takes a readonly array (as const)", async () => {
			const langs = ["de-AT", "fr-FR"] as const;
			mount();
			open(<LocaleSelectorDialog supportedLocales={langs} />);
			await waitRows();
			const texts = rows().map((row) => row.textContent);
			expect(texts).toHaveLength(2);
			expect(texts).toEqual(
				expect.arrayContaining([
					expect.stringContaining("Austria"),
					expect.stringContaining("France"),
				]),
			);
		});
	});

	describe("paper slot", () => {
		it("[ISSUE-3499-ITEM-17] classes.paper lands on the visible box, MUI's dialog paper", async () => {
			mount();
			open(
				<LocaleSelectorDialog
					supportedLocales={DE}
					classes={{ paper: "app-paper" }}
				/>,
			);
			await waitRows();
			const box = screen.getByRole("dialog");
			expect(box).toHaveClass("app-paper");
			expect(box).toHaveClass("MuiDialog-paper");
		});
	});

	describe("rows", () => {
		it("[ISSUE-3499-ITEM-8] marks the row of the current locale", async () => {
			mount();
			open(<LocaleSelectorDialog supportedLocales={["en-US", "en-GB"]} />);
			const us = await rowBtn("United States");
			const uk = await rowBtn("United Kingdom");
			const current =
				'[aria-current="true"], [aria-current="page"], [aria-selected="true"]';
			// either the row control itself or its list entry may carry the state
			const marked = (el: HTMLElement) =>
				el.matches(current) ||
				el.closest(current) !== null ||
				el.querySelector(current) !== null;
			expect(marked(us)).toBe(true);
			expect(marked(uk)).toBe(false);
		});

		/** the country names of the rendered rows marked as current */
		const currentRows = () =>
			Array.from(
				document.querySelectorAll<HTMLElement>(
					'[role="option"][aria-selected="true"]',
				),
			).map((el) => el.querySelector("span[title]")?.textContent);

		it("[ISSUE-3499-ITEM-8] the current row shows a check, not only a color, hidden from assistive technology", async () => {
			mount();
			open(<LocaleSelectorDialog supportedLocales={["en-US", "en-GB"]} />);
			const us = await rowBtn("United States");
			const uk = await rowBtn("United Kingdom");
			const checks = (el: HTMLElement) =>
				el.querySelectorAll('[data-testid="CheckIcon"]');
			expect(checks(us)).toHaveLength(1);
			expect(checks(us)[0]).toHaveAttribute("aria-hidden", "true");
			expect(checks(uk)).toHaveLength(0);
			// the check adds nothing to the name, the row's texts; the state is
			// aria-selected
			expect(us).toHaveAccessibleName(/^United States\s*English$/);
		});

		it("[ISSUE-3499-ITEM-8] a current locale without a region marks the row of its likely region", async () => {
			await act(async () => {
				await ccI18n.changeLanguage("de");
			});
			mount();
			open(<LocaleSelectorDialog supportedLocales={DE} />);
			await rowBtn("Österreich");
			expect(currentRows()).toEqual(["Deutschland"]);
		});

		it("[ISSUE-3499-ITEM-8] the mark follows a locale change made elsewhere while open", async () => {
			mount();
			open(<LocaleSelectorDialog supportedLocales={["en-US", "en-GB"]} />);
			await rowBtn("United Kingdom");
			expect(currentRows()).toEqual(["United States"]);
			await act(async () => {
				await ccI18n.changeLanguage("en-GB");
			});
			await flush();
			expect(currentRows()).toEqual(["United Kingdom"]);
		});

		it("[ISSUE-3499-ITEM-9] marks the native names with the language they are written in", async () => {
			mount();
			open(<LocaleSelectorDialog supportedLocales={["ru"]} />);
			const row = await rowBtn("Russia");
			const langOf = (text: string) =>
				within(row).getByText(text).closest("[lang]")?.getAttribute("lang");
			expect([langOf("Россия"), langOf("русский")]).toEqual(["ru", "ru"]);
		});

		it("[ISSUE-3499-ITEM-9] leaves the names in the UI language in the page's language", async () => {
			mount();
			open(<LocaleSelectorDialog supportedLocales={["ru"]} />);
			const row = await rowBtn("Russia");
			// a lang on the row, or on a wrapper of all its names, would mark these too
			const markedInRow = (text: string) => {
				const marked = within(row).getByText(text).closest("[lang]");
				return marked !== null && row.contains(marked);
			};
			expect([markedInRow("Russia"), markedInRow("Russian")]).toEqual([
				false,
				false,
			]);
		});
	});

	describe("switching", () => {
		it("[ISSUE-3499-ITEM-1] a language that fails to load shows an error and keeps the previous language", async () => {
			// e.g. offline, or the old chunk hashes return 404 after a deploy.
			// nl is used by no other test: i18next does not retry a failed load.
			const read = backend().read.bind(backend());
			vi.spyOn(backend(), "read").mockImplementation((lng, ns, cb) =>
				lng.startsWith("nl")
					? cb(new Error("ChunkLoadError"), null)
					: read(lng, ns, cb),
			);
			vi.spyOn(console, "error").mockImplementation(() => {});
			mount();
			open(<LocaleSelectorDialog supportedLocales={["nl"]} />);
			fireEvent.click(await rowBtn("Netherlands"));
			// settled: either the selector closed, or an error dialog is on top of it
			await waitFor(() => expect([0, 2]).toContain(dialogEls().length), {
				timeout: 10000,
			});
			expect(
				dialogEls().map((el) => el.querySelector("h2")?.textContent),
			).toEqual([
				expect.stringContaining("Select your country and language"),
				expect.stringContaining("An error occurred"),
			]);
			expect(ccI18n.language).toBe("en-US");
		});

		it("[ISSUE-3499-ITEM-1] picking a language that failed to load again shows the error again, and the previous language stays remembered", async () => {
			// it is used by no other test: i18next does not retry a failed load,
			// so the second pick loads nothing and reports no error of its own
			const read = backend().read.bind(backend());
			vi.spyOn(backend(), "read").mockImplementation((lng, ns, cb) =>
				lng.startsWith("it")
					? cb(new Error("ChunkLoadError"), null)
					: read(lng, ns, cb),
			);
			vi.spyOn(console, "error").mockImplementation(() => {});
			const changed = vi.fn();
			ccI18n.on("languageChanged", changed);
			try {
				mount();
				open(<LocaleSelectorDialog supportedLocales={["it"]} />);
				for (let attempt = 1; attempt <= 2; attempt++) {
					fireEvent.click(await rowBtn("Italy"));
					await waitFor(() => expect([0, 2]).toContain(dialogEls().length), {
						timeout: 10000,
					});
					expect(dialogEls()).toHaveLength(2);
					const errorDialog = dialogEls()[1];
					expect(errorDialog).toHaveTextContent(
						ccI18n.t("non-standalone.language-switcher.load-error"),
					);
					expect(ccI18n.language).toBe("en-US");
					expect(localStorage.getItem("i18nextLng")).toBe("en-US");
					// listeners that followed the failed language are switched back
					expect(changed.mock.lastCall).toEqual(["en-US"]);
					fireEvent.click(
						within(errorDialog).getByRole("button", { name: "OK" }),
					);
					// the selector stays open for another pick
					await waitFor(() => expect(dialogEls()).toHaveLength(1));
				}
			} finally {
				ccI18n.off("languageChanged", changed);
			}
		});

		it("[ISSUE-3499-ITEM-1] a language that loads is applied, and the dialog closes without an error", async () => {
			mount();
			open(<LocaleSelectorDialog supportedLocales={["fr"]} />);
			fireEvent.click(await rowBtn("France"));
			await waitFor(() => expect(ccI18n.language).toBe("fr-FR"), {
				timeout: 10000,
			});
			await waitFor(() => expect(dialogEls()).toHaveLength(0));
			expect(localStorage.getItem("i18nextLng")).toBe("fr-FR");
		});

		it("[ISSUE-3499-ITEM-2] Escape while the language loads: the switch finishes without an error dialog", async () => {
			const { release } = holdSwitch();
			const error = vi.spyOn(console, "error").mockImplementation(() => {});
			mount();
			open(<LocaleSelectorDialog supportedLocales={DE} />);
			fireEvent.click(await rowBtn("Austria"));
			await flush();
			fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
			await flush();
			await release();
			// closed by Escape or by the finished switch, and nothing else shown
			expect(dialogEls().map((el) => el.textContent)).toEqual([]);
			expect(error).not.toHaveBeenCalled();
		});

		it("[ISSUE-3499-ITEM-2] Escape while the language loads: the dialog below stays open when the load ends", async () => {
			const { release } = holdSwitch();
			mount();
			open(
				<Dialog open>
					<MuiDialogTitle>Below</MuiDialogTitle>
				</Dialog>,
			);
			open(<LocaleSelectorDialog supportedLocales={DE} />);
			fireEvent.click(await rowBtn("Austria"));
			await flush();
			const top = dialogEls()[1];
			fireEvent.keyDown(top, { key: "Escape" });
			await flush();
			await release();
			expect(dialogEls().map((el) => el.textContent)).toEqual(["Below"]);
		});

		it("[ISSUE-3499-ITEM-7] the activated row keeps its node and keyboard focus while the language loads", async () => {
			holdSwitch();
			mount();
			open(<LocaleSelectorDialog supportedLocales={DE} />);
			const target = await rowBtn("Austria");
			act(() => target.focus());
			expect(target).toHaveFocus();
			fireEvent.keyDown(target, { key: "Enter" });
			await flush();
			expect(target.isConnected).toBe(true);
			expect(target).toHaveFocus();
		});

		it("[ISSUE-3499-ITEM-7] while the language loads, the activated row stays a tab stop marked aria-disabled, and the other rows are disabled", async () => {
			const { spy } = holdSwitch();
			mount();
			open(<LocaleSelectorDialog supportedLocales={DE} />);
			const target = await rowBtn("Austria");
			act(() => target.focus());
			fireEvent.keyDown(target, { key: "Enter" });
			await flush();
			expect(target).toHaveAttribute("aria-disabled", "true");
			expect(target).toHaveAttribute("tabindex", "0");
			const other = await rowBtn("Germany");
			expect(other).toHaveAttribute("aria-disabled", "true");
			expect(other).toHaveAttribute("tabindex", "-1");
			// it says it is disabled, and does nothing
			fireEvent.keyDown(target, { key: "Enter" });
			fireEvent.click(target);
			expect(spy.mock.calls).toEqual([["de-AT"]]);
		});

		it("[ISSUE-3499-ITEM-7] a language that fails to load: the rows keep their nodes, and focus goes back to the activated row once the error is acknowledged", async () => {
			vi.spyOn(ccI18n, "changeLanguage").mockRejectedValue(new Error("boom"));
			mount();
			open(<LocaleSelectorDialog supportedLocales={DE} />);
			const target = await rowBtn("Austria");
			const other = await rowBtn("Germany");
			act(() => target.focus());
			fireEvent.keyDown(target, { key: "Enter" });
			await waitFor(() => expect(dialogEls()).toHaveLength(2));
			fireEvent.click(
				within(dialogEls()[1]).getByRole("button", { name: "OK" }),
			);
			await waitFor(() => expect(dialogEls()).toHaveLength(1));
			await flush();
			expect(target.isConnected).toBe(true);
			expect(other.isConnected).toBe(true);
			expect(target).toHaveFocus();
			expect(target).not.toHaveAttribute("aria-disabled");
		});

		it("[ISSUE-3499-ITEM-7] the rows keep their nodes when the language changes while the dialog is open", async () => {
			mount();
			open(<LocaleSelectorDialog supportedLocales={DE} />);
			const before = await rowBtn("Austria");
			await act(async () => {
				await ccI18n.changeLanguage("de-DE");
			});
			await flush();
			expect(await rowBtn("Österreich")).toBe(before);
		});
	});

	describe("accessibility", () => {
		it("[ISSUE-3499-ITEM-3] the search box is named", async () => {
			mount();
			open(<LocaleSelectorDialog supportedLocales={DE} />);
			await waitRows();
			expect(searchInput()).toHaveAccessibleName(/search/i);
		});

		it("[ISSUE-3499-ITEM-3] the search result is announced in a status region", async () => {
			mount();
			open(<LocaleSelectorDialog supportedLocales={DE} />);
			await waitRows();
			await search("xyz");
			expect(searchStatus()).toHaveTextContent(noLocalesText());
		});

		it("[ISSUE-3499-ITEM-3] the status region states the number of rows, and stays the same element while the search changes", async () => {
			mount();
			open(<LocaleSelectorDialog supportedLocales={DE} />);
			await waitRows();
			// a live region announces changes of its text, not its insertion
			const status = searchStatus();
			const all = rows()[0].getAttribute("aria-setsize");
			expect(Number(all)).toBeGreaterThan(1);
			expect(status.textContent).toBe(`Results: ${all}`);
			await search("Germany");
			expect(rows()).toHaveLength(1);
			expect(status.textContent).toBe("Results: 1");
			await search("xyz");
			expect(status.textContent).toBe(noLocalesText());
			await search("");
			expect(status.textContent).toBe(`Results: ${all}`);
			expect(searchStatus()).toBe(status);
		});

		it("[ISSUE-3499-ITEM-10] the list is a single tab stop, and ArrowDown moves to the next row", async () => {
			mount();
			open(<LocaleSelectorDialog supportedLocales={DE} />);
			await waitRows();
			const list = screen.getByRole("listbox");
			expect(
				list.querySelectorAll('[tabindex="0"]').length,
			).toBeLessThanOrEqual(1);
			const first = rows()[0];
			act(() => first.focus());
			fireEvent.keyDown(document.activeElement!, { key: "ArrowDown" });
			await flush();
			// the active row: the focused one, or the one aria-activedescendant names
			const focused = document.activeElement!;
			const activeId = focused.getAttribute("aria-activedescendant");
			const active = activeId ? document.getElementById(activeId) : focused;
			expect(
				active?.closest("[aria-posinset]")?.getAttribute("aria-posinset"),
			).toBe("2");
		});
	});

	describe("keyboard", () => {
		/** the 1-based positions of the rendered rows that are tab stops */
		const tabStops = () =>
			rows()
				.filter((row) => row.getAttribute("tabindex") === "0")
				.map((row) => row.getAttribute("aria-posinset"));
		/** the 1-based position of the focused row */
		const focusedPosition = () =>
			document.activeElement?.getAttribute("aria-posinset");
		/** presses a key on the focused element; false when it was prevented */
		const press = (key: string) =>
			fireEvent.keyDown(document.activeElement!, { key });

		it("[ISSUE-3499-ITEM-10] the list is a listbox named by the dialog's title, and each row is an option with its position", async () => {
			mount();
			open(<LocaleSelectorDialog supportedLocales={DE} />);
			await waitRows();
			const list = screen.getByRole("listbox");
			expect(list).toHaveAccessibleName("Select your country and language");
			expect(within(list).getAllByRole("option")).toEqual(rows());
			expect(rows()[0]).toHaveAttribute("aria-posinset", "1");
			expect(rows()[0]).toHaveAttribute("aria-setsize", "11");
			expect(screen.queryByRole("list")).toBeNull();
			expect(screen.queryByRole("listitem")).toBeNull();
		});

		it("[ISSUE-3499-ITEM-10] the current locale's row is selected and the tab stop when the dialog opens", async () => {
			await act(async () => {
				await ccI18n.changeLanguage("en-GB");
			});
			mount();
			open(<LocaleSelectorDialog supportedLocales={["en-US", "en-GB"]} />);
			const us = await rowBtn("United States");
			const uk = await rowBtn("United Kingdom");
			// precondition: not the first row, which is the tab stop otherwise
			expect(uk).toHaveAttribute("aria-posinset", "2");
			expect(uk).toHaveAttribute("aria-selected", "true");
			expect(us).toHaveAttribute("aria-selected", "false");
			expect(uk).not.toHaveAttribute("aria-current");
			expect(tabStops()).toEqual(["2"]);
		});

		it("[ISSUE-3499-ITEM-10] the first row is the tab stop when the current locale has no row", async () => {
			mount();
			open(<LocaleSelectorDialog supportedLocales={DE} />);
			await waitRows();
			expect(tabStops()).toEqual(["1"]);
		});

		it("[ISSUE-3499-ITEM-10] ArrowUp, ArrowDown, Home, End, PageUp and PageDown move focus between the rows, without wrapping, and the focused row becomes the tab stop", async () => {
			mount();
			open(<LocaleSelectorDialog supportedLocales={DE} />);
			await waitRows();
			act(() => rows()[0].focus());
			// 600px show rows 1-9 (8.6 of them): a page is 8 rows
			const steps: [string, string][] = [
				["ArrowUp", "1"],
				["ArrowDown", "2"],
				["End", "11"],
				["ArrowDown", "11"],
				["PageUp", "3"],
				["ArrowUp", "2"],
				["Home", "1"],
				["PageDown", "9"],
				["PageDown", "11"],
				["PageUp", "3"],
				["PageUp", "1"],
			];
			const seen: string[] = [];
			for (const [key] of steps) {
				// the list handles the key, the browser doesn't scroll
				expect(press(key), key).toBe(false);
				await flush();
				seen.push(`${key} ${focusedPosition()} ${tabStops().join()}`);
			}
			expect(seen).toEqual(
				steps.map(([key, position]) => `${key} ${position} ${position}`),
			);
		});

		it("[ISSUE-3499-ITEM-10] the keys with a modifier and other keys are left alone", async () => {
			mount();
			open(<LocaleSelectorDialog supportedLocales={DE} />);
			await waitRows();
			act(() => rows()[0].focus());
			for (const init of [
				{ key: "ArrowDown", shiftKey: true },
				{ key: "End", ctrlKey: true },
				{ key: "ArrowDown", altKey: true },
				{ key: "F2" },
			])
				expect(fireEvent.keyDown(document.activeElement!, init)).toBe(true);
			await flush();
			expect(focusedPosition()).toBe("1");
		});

		it("[ISSUE-3499-ITEM-10] a row that gets focus otherwise, e.g. by a click, becomes the tab stop", async () => {
			mount();
			open(<LocaleSelectorDialog supportedLocales={DE} />);
			const austria = await rowBtn("Austria");
			act(() => austria.focus());
			await flush();
			expect(tabStops()).toEqual([austria.getAttribute("aria-posinset")]);
			press("ArrowDown");
			await flush();
			expect(focusedPosition()).toBe(
				String(Number(austria.getAttribute("aria-posinset")) + 1),
			);
		});

		it("[ISSUE-3499-ITEM-10] after a search, the first match is the tab stop", async () => {
			mount();
			open(<LocaleSelectorDialog supportedLocales={DE} />);
			await waitRows();
			const last = rows()[10];
			act(() => last.focus());
			await flush();
			expect(tabStops()).toEqual(["11"]);
			const country = last.textContent;
			// every row's locale, de-…, matches: the focused row keeps its place
			await search("de");
			expect(rows()[10]).toHaveTextContent(country);
			expect(tabStops()).toEqual(["1"]);
		});

		it("[ISSUE-3499-ITEM-10] while the picked language loads, the keys keep focus on the picked row", async () => {
			holdSwitch();
			mount();
			open(<LocaleSelectorDialog supportedLocales={DE} />);
			const austria = await rowBtn("Austria");
			act(() => austria.focus());
			fireEvent.keyDown(austria, { key: "Enter" });
			await flush();
			for (const key of ["ArrowDown", "ArrowUp", "End", "Home", "PageDown"])
				expect(press(key), key).toBe(false);
			await flush();
			expect(austria).toHaveFocus();
			expect(tabStops()).toEqual([austria.getAttribute("aria-posinset")]);
		});

		describe("type-ahead", () => {
			/** the country of the focused row, in the UI language (its first name) */
			const focusedCountry = () =>
				document.activeElement?.querySelector("[title]")?.getAttribute("title");
			/**
			 * Types the text on the focused element, a keydown and a keyup for each
			 * character (the keyup on the element that has focus then, as in a
			 * browser), all at the given time in ms (the events' timeStamp): the
			 * characters typed without a pause. Returns for each keydown whether it
			 * was left alone (not prevented)
			 */
			const type = (text: string, time: number, init: KeyboardEventInit = {}) =>
				Array.from(text).map((key) => {
					const fire = (eventType: string) => {
						const event = new KeyboardEvent(eventType, {
							key,
							bubbles: true,
							cancelable: true,
							...init,
						});
						Object.defineProperty(event, "timeStamp", { value: time });
						return fireEvent(document.activeElement!, event);
					};
					const leftAlone = fire("keydown");
					fire("keyup");
					return leftAlone;
				});
			const UNITED = ["en-US", "en-GB", "en-AE"];

			it('[ISSUE-3499-ITEM-23] typing on a row moves focus to the next row whose country starts with the typed text: "de" finds Denmark, which becomes the tab stop', async () => {
				mount();
				open(<LocaleSelectorDialog supportedLocales={DE} />);
				await waitRows();
				act(() => rows()[0].focus());
				expect(focusedCountry()).toBe("Germany");
				// the list handles both keys
				expect(type("de", 1000)).toEqual([false, false]);
				await flush();
				expect(focusedCountry()).toBe("Denmark");
				expect(tabStops()).toEqual([focusedPosition()]);
			});

			it("[ISSUE-3499-ITEM-23] the characters typed without a pause form one text, and the focused row keeps focus while its country starts with it", async () => {
				mount();
				open(<LocaleSelectorDialog supportedLocales={UNITED} />);
				await waitRows();
				act(() => rows()[0].focus());
				expect(focusedCountry()).toBe("United States");
				const seen: unknown[] = [];
				for (const [text, time] of [
					["u", 1000],
					// United Kingdom starts with "un" too: it stays
					["n", 1100],
					["ited a", 1200],
				] as const) {
					type(text, time);
					await flush();
					seen.push(focusedCountry());
				}
				expect(seen).toEqual([
					"United Kingdom",
					"United Kingdom",
					"United Arab Emirates",
				]);
			});

			it("[ISSUE-3499-ITEM-23] the same character typed again moves on to the next row whose country starts with it, round the end of the list", async () => {
				mount();
				open(<LocaleSelectorDialog supportedLocales={DE} />);
				await waitRows();
				act(() => rows()[0].focus());
				const seen: unknown[] = [];
				for (let i = 0; i < 3; i++) {
					type("l", 1000 + i * 100);
					await flush();
					seen.push(focusedCountry());
				}
				expect(seen).toEqual(["Luxembourg", "Liechtenstein", "Luxembourg"]);
			});

			it("[ISSUE-3499-ITEM-23] after a pause of more than half a second, the next character starts a new text", async () => {
				mount();
				open(<LocaleSelectorDialog supportedLocales={DE} />);
				await waitRows();
				act(() => rows()[0].focus());
				const seen: unknown[] = [];
				for (const [text, time] of [
					["l", 1000],
					// half a second later: "li"
					["i", 1500],
					// more than half a second later: "i"
					["i", 2001],
				] as const) {
					type(text, time);
					await flush();
					seen.push(focusedCountry());
				}
				expect(seen).toEqual(["Luxembourg", "Liechtenstein", "Iceland"]);
			});

			it('[ISSUE-3499-ITEM-23] a text that no country starts with leaves focus where it is: "x"', async () => {
				mount();
				open(<LocaleSelectorDialog supportedLocales={DE} />);
				await waitRows();
				act(() => rows()[0].focus());
				expect(type("x", 1000)).toEqual([true]);
				await flush();
				expect(focusedCountry()).toBe("Germany");
				expect(tabStops()).toEqual(["1"]);
			});

			it('[ISSUE-3499-ITEM-23] case and accents don\'t matter, as in the search: "O" finds Österreich, "da" Dänemark', async () => {
				await act(async () => {
					await ccI18n.changeLanguage("de-DE");
				});
				mount();
				open(<LocaleSelectorDialog supportedLocales={DE} />);
				await waitRows();
				act(() => rows()[0].focus());
				expect(focusedCountry()).toBe("Deutschland");
				type("O", 1000, { shiftKey: true });
				await flush();
				expect(focusedCountry()).toBe("Österreich");
				type("da", 2000);
				await flush();
				expect(focusedCountry()).toBe("Dänemark");
			});

			it("[ISSUE-3499-ITEM-23] the country's name in the row's own language counts too, the language's names don't: \"deu\" finds Germany (Deutschland), \"germ\" goes past the rows whose language is German to Germany", async () => {
				mount();
				open(<LocaleSelectorDialog supportedLocales={DE} />);
				const austria = await rowBtn("Austria");
				act(() => austria.focus());
				type("deu", 1000);
				await flush();
				expect(focusedCountry()).toBe("Germany");
				act(() => austria.focus());
				type("germ", 2000);
				await flush();
				expect(focusedCountry()).toBe("Germany");
			});

			it("[ISSUE-3499-ITEM-23] a space in a typed text is part of it and picks no row; after a pause, Space picks the focused row", async () => {
				const { spy } = holdSwitch();
				mount();
				open(<LocaleSelectorDialog supportedLocales={UNITED} />);
				await waitRows();
				act(() => rows()[0].focus());
				expect(type("united k", 1000)).toEqual(Array(8).fill(false));
				await flush();
				expect(focusedCountry()).toBe("United Kingdom");
				// also when the text matches no row
				type("ux ", 2000);
				await flush();
				expect(focusedCountry()).toBe("United Arab Emirates");
				expect(spy).not.toHaveBeenCalled();
				type(" ", 3000);
				await flush();
				expect(spy).toHaveBeenCalledExactlyOnceWith("en-AE");
			});

			it("[ISSUE-3499-ITEM-23] typed on the list itself, the tab stop while the active row is scrolled away, it moves focus to the matching row", async () => {
				mount();
				open(<LocaleSelectorDialog supportedLocales={DE} />);
				await waitRows();
				const list = screen.getByRole("listbox");
				act(() => list.focus());
				expect(list).toHaveFocus();
				type("lu", 1000);
				await flush();
				expect(focusedCountry()).toBe("Luxembourg");
				expect(tabStops()).toEqual([focusedPosition()]);
			});

			it("[ISSUE-3499-ITEM-23] a character typed with Ctrl, Alt or Meta (a shortcut) or in an IME composition is left alone; one typed with Shift or AltGr counts", async () => {
				mount();
				open(<LocaleSelectorDialog supportedLocales={DE} />);
				await waitRows();
				act(() => rows()[0].focus());
				for (const init of [
					{ ctrlKey: true },
					{ altKey: true },
					{ metaKey: true },
					{ isComposing: true },
				])
					expect(type("a", 1000, init), JSON.stringify(init)).toEqual([true]);
				await flush();
				expect(focusedCountry()).toBe("Germany");
				type("A", 1000, { shiftKey: true });
				await flush();
				expect(focusedCountry()).toBe("Austria");
				// AltGr, as Windows reports it: Ctrl and Alt
				type("l", 2000, {
					ctrlKey: true,
					altKey: true,
					modifierAltGraph: true,
				});
				await flush();
				expect(focusedCountry()).toBe("Luxembourg");
			});

			it("[ISSUE-3499-ITEM-23] while the picked language loads, typing keeps focus on the picked row", async () => {
				holdSwitch();
				mount();
				open(<LocaleSelectorDialog supportedLocales={DE} />);
				const austria = await rowBtn("Austria");
				act(() => austria.focus());
				fireEvent.keyDown(austria, { key: "Enter" });
				await flush();
				type("ge", 1000);
				await flush();
				expect(austria).toHaveFocus();
				expect(tabStops()).toEqual([austria.getAttribute("aria-posinset")]);
			});
		});
	});

	describe("search", () => {
		/** the result the search announces and the texts of the rendered rows */
		const result = () => [
			searchStatus().textContent,
			...rows().map((row) => row.textContent),
		];
		/** the result for each query, in the order given */
		const resultsOf = async (queries: string[]) => {
			const results: string[][] = [];
			for (const query of queries) {
				await search(query);
				results.push(result());
			}
			return results;
		};

		it("[ISSUE-3499-ITEM-14] a query without accents finds the names written with them", async () => {
			mount();
			open(<LocaleSelectorDialog supportedLocales={["de", "fr", "es"]} />);
			await waitRows();
			for (const [plain, accented] of [
				["osterreich", "Österreich"],
				["francais", "français"],
				["espanol", "español"],
			]) {
				const [withAccents, withoutAccents] = await resultsOf([
					accented,
					plain,
				]);
				// precondition: the names with the accents are rows of the list
				expect(withAccents[0], accented).not.toBe(noLocalesText());
				expect(withoutAccents, plain).toEqual(withAccents);
			}
			await search("osterreich");
			expect(rows()).toHaveLength(1);
			expect(rows()[0]).toHaveTextContent("Austria");
		});

		it("[ISSUE-3499-ITEM-14] a query with accents or in another case still finds the name, also typed as letter plus combining accent", async () => {
			mount();
			open(<LocaleSelectorDialog supportedLocales={DE} />);
			await waitRows();
			for (const query of [
				"Österreich",
				"ÖSTERREICH",
				"Österreich".normalize("NFD"),
				"Ósterreich",
			]) {
				await search(query);
				expect(
					rows().map((row) => row.textContent?.includes("Austria")),
					query,
				).toEqual([true]);
			}
		});

		it("[ISSUE-3499-ITEM-14] blanks around the query are ignored, and blanks inside it count as one", async () => {
			mount();
			open(<LocaleSelectorDialog supportedLocales={["en"]} />);
			await waitRows();
			const [exact, ...padded] = await resultsOf([
				"united states",
				"united states ",
				"  united states",
				"\tunited states\u00a0",
				"united   states",
			]);
			// precondition: the query finds a row
			expect(exact[0]).toBe("Results: 1");
			for (const [i, padding] of padded.entries())
				expect(padding, String(i)).toEqual(exact);
			const [all, blank] = await resultsOf(["", "   "]);
			expect(blank).toEqual(all);
		});

		it("[ISSUE-3499-ITEM-14] the apostrophe of the keyboard finds the names written with a typographic one or the Uzbek letter ʻ", async () => {
			mount();
			open(<LocaleSelectorDialog supportedLocales={["uz", "de"]} />);
			await waitRows();
			// native_language "o‘zbek" (U+2018) on every Uzbek row, native_country
			// "Oʻzbekiston" (U+02BB) on Uzbekistan's
			const [language, ...variants] = await resultsOf([
				"o\u2018zbek",
				"o'zbek",
				"o\u2019zbek",
				"o\u02bczbek",
				"o`zbek",
			]);
			expect(language[0]).toBe("Results: 4");
			for (const [i, variant] of variants.entries())
				expect(variant, String(i)).toEqual(language);
			await search("o'zbekiston");
			expect(rows()).toHaveLength(1);
			expect(rows()[0]).toHaveTextContent("Uzbekistan");
		});

		it("[ISSUE-3499-ITEM-15] Escape in the search box clears its query and the dialog stays open; the next Escape closes it", async () => {
			const onClose = vi.fn();
			mount();
			open(<LocaleSelectorDialog supportedLocales={DE} onClose={onClose} />);
			await waitRows();
			const unfiltered = result();
			await search("xyz");
			// precondition: the query hides every row
			expect(rows()).toHaveLength(0);
			fireEvent.keyDown(searchInput(), { key: "Escape" });
			await flush();
			expect(searchInput()).toHaveValue("");
			expect(result()).toEqual(unfiltered);
			expect(dialogEls()).toHaveLength(1);
			expect(onClose).not.toHaveBeenCalled();
			fireEvent.keyDown(searchInput(), { key: "Escape" });
			await waitFor(() => expect(dialogEls()).toHaveLength(0));
			await flush();
			expect(onClose).toHaveBeenCalledTimes(1);
		});

		it("[ISSUE-3499-ITEM-15] a query of blanks counts as one: Escape clears it first", async () => {
			const onClose = vi.fn();
			mount();
			open(<LocaleSelectorDialog supportedLocales={DE} onClose={onClose} />);
			await waitRows();
			await search("  ");
			fireEvent.keyDown(searchInput(), { key: "Escape" });
			await flush();
			expect(searchInput()).toHaveValue("");
			expect(dialogEls()).toHaveLength(1);
			expect(onClose).not.toHaveBeenCalled();
		});

		it("[ISSUE-3499-ITEM-15] Escape that ends an IME composition in the search box leaves its query", async () => {
			mount();
			open(<LocaleSelectorDialog supportedLocales={DE} />);
			await waitRows();
			await search("xyz");
			// 229: the key ends the composition; MUI's Dialog leaves it alone too
			fireEvent.keyDown(searchInput(), { key: "Escape", keyCode: 229 });
			await flush();
			expect(searchInput()).toHaveValue("xyz");
			expect(dialogEls()).toHaveLength(1);
		});

		it("[ISSUE-3499-ITEM-15] Escape on a row closes the dialog at once, also while the search box has a query", async () => {
			const onClose = vi.fn();
			mount();
			open(<LocaleSelectorDialog supportedLocales={DE} onClose={onClose} />);
			await waitRows();
			await search("austria");
			fireEvent.keyDown(await rowBtn("Austria"), { key: "Escape" });
			await waitFor(() => expect(dialogEls()).toHaveLength(0));
			await flush();
			expect(onClose).toHaveBeenCalledTimes(1);
		});
	});

	describe("empty list", () => {
		/** the messages with the text in the dialog, other than its status region */
		const messagesOf = (text: string) =>
			within(screen.getByRole("dialog"))
				.queryAllByText(text)
				.filter((element) => element.getAttribute("role") !== "status");

		it("[ISSUE-3499-ITEM-16] a search that matches no row says that no country or language matches it, and so does the status", async () => {
			mount();
			open(<LocaleSelectorDialog supportedLocales={DE} />);
			await waitRows();
			await search("xyz");
			expect(rows()).toHaveLength(0);
			expect(messagesOf(noLocalesText())).toHaveLength(1);
			expect(searchStatus()).toHaveTextContent(noLocalesText());
			expect(messagesOf(noLanguagesText())).toHaveLength(0);
		});

		it.each([[[]], [["pt-BR"]], [["en-DE"]]])(
			"[ISSUE-3499-ITEM-16] supportedLocales %j offers no row: the list says that no language is available, not that a search matches nothing",
			async (entries: string[]) => {
				mount();
				open(<LocaleSelectorDialog supportedLocales={entries} />);
				await waitFor(() =>
					expect(messagesOf(noLanguagesText())).toHaveLength(1),
				);
				expect(searchInput()).toHaveValue("");
				expect(rows()).toHaveLength(0);
				expect(searchStatus()).toHaveTextContent(noLanguagesText());
				expect(
					within(screen.getByRole("dialog")).queryAllByText(noLocalesText()),
				).toHaveLength(0);
			},
		);

		it("[ISSUE-3499-ITEM-16] a list without rows keeps saying that no language is available while a query is typed", async () => {
			mount();
			open(<LocaleSelectorDialog supportedLocales={[]} />);
			await waitFor(() =>
				expect(messagesOf(noLanguagesText())).toHaveLength(1),
			);
			await search("de");
			expect(messagesOf(noLanguagesText())).toHaveLength(1);
			expect(searchStatus()).toHaveTextContent(noLanguagesText());
			expect(
				within(screen.getByRole("dialog")).queryAllByText(noLocalesText()),
			).toHaveLength(0);
		});

		const i18nDir = path.resolve(__dirname, "../../src/assets/i18n");
		/** the dialog's texts in each locale folder, as [locale, texts] */
		const switcherTexts = () =>
			fs
				.readdirSync(i18nDir, { withFileTypes: true })
				.filter((entry) => entry.isDirectory())
				.map((entry) => {
					const translation = JSON.parse(
						fs.readFileSync(
							path.join(i18nDir, entry.name, "translation.json"),
							"utf8",
						),
					) as {
						"non-standalone": {
							"language-switcher": Record<string, string | undefined>;
						};
					};
					return [
						entry.name,
						translation["non-standalone"]["language-switcher"],
					] as const;
				});

		it("[ISSUE-3499-ITEM-16] every locale has both texts, and they differ", () => {
			const locales = switcherTexts();
			// precondition: the locale folders were found
			expect(locales.length).toBeGreaterThanOrEqual(8);
			const gaps = locales.flatMap(([lang, texts]) => [
				...["no-matches", "no-languages"]
					.filter((key) => !texts[key]?.trim())
					.map((key) => `${lang}: ${key}`),
				...(texts["no-matches"] === texts["no-languages"]
					? [`${lang}: the same text`]
					: []),
			]);
			expect(gaps).toEqual([]);
		});

		it("[ISSUE-3499-ITEM-16] the texts speak of countries and languages, not of locales or regional settings", () => {
			// the technical words for a locale that the earlier texts used
			const jargon: Record<string, RegExp> = {
				en: /locale/i,
				de: /gebietsschema/i,
				fr: /param[eè]tres? r[eé]giona/i,
				it: /impostazion[ei] local[ei]/i,
				nl: /locatie/i,
				ru: /региональн/i,
				uz: /mahalliy/i,
			};
			const found = switcherTexts().flatMap(([lang, texts]) =>
				Object.entries(texts)
					.filter(([, text]) => text && jargon[lang]?.test(text))
					.map(([key]) => `${lang}: ${key}`),
			);
			expect(found).toEqual([]);
		});

		it("[ISSUE-3499-ITEM-16] the German texts address the user as du, as the dialog's title does", () => {
			const de = Object.fromEntries(switcherTexts()).de;
			// precondition: the title says du
			expect(de.title).toMatch(/^Wähle /);
			const formal = Object.entries(de)
				.filter(
					([, text]) =>
						text && /\b(Sie|Ihr|Ihre|Ihrer|Ihren|Ihrem|Ihres)\b/.test(text),
				)
				.map(([key]) => key);
			expect(formal).toEqual([]);
		});
	});

	describe("structure", () => {
		it("[ISSUE-3499-ITEM-18] the dialog's props and the slot names of its theme components are exported from the package root", () => {
			expectTypeOf<RootLocaleSelectorDialogProps>().toEqualTypeOf<LocaleSelectorDialogProps>();
			expectTypeOf<RootLocaleSelectorDialogClassKey>().toEqualTypeOf<LocaleSelectorDialogClassKey>();
			expectTypeOf<RootLocaleSelectorDialogContentClassKey>().toEqualTypeOf<LocaleSelectorDialogContentClassKey>();
			expectTypeOf<RootLocaleSelectorEntryClassKey>().toEqualTypeOf<LocaleSelectorEntryClassKey>();
		});

		it("[ISSUE-3499-ITEM-18] the search box and its status sit in the theme slot CcLocaleSelectorDialogContent.search, which keeps their padding", async () => {
			mount(
				createTheme({
					components: {
						CcLocaleSelectorDialogContent: {
							styleOverrides: { search: { backgroundColor: "rgb(1, 2, 3)" } },
						},
					},
				}),
			);
			open(<LocaleSelectorDialog supportedLocales={DE} />);
			await waitRows();
			const ancestors: HTMLElement[] = [];
			for (let el = searchInput().parentElement; el; el = el.parentElement)
				ancestors.push(el);
			const slot = ancestors.find(
				(el) => getComputedStyle(el).backgroundColor === "rgb(1, 2, 3)",
			);
			if (!slot) throw new Error("no element has the slot's style");
			expect(slot).toContainElement(searchStatus());
			expect(slot).not.toContainElement(screen.getByRole("listbox"));
			const style = getComputedStyle(slot);
			expect([
				style.paddingLeft,
				style.paddingRight,
				style.paddingBottom,
			]).toEqual(["16px", "16px", "8px"]);
		});

		it("[ISSUE-3499-ITEM-18] a key that moves focus to the next row re-renders those two rows, not every row in view", async () => {
			// MUI runs a style override function each time a slot of the component
			// renders, with that slot's props: the row's own element reports its
			// position
			const rendered: number[] = [];
			mount(
				createTheme({
					components: {
						CcLocaleSelectorEntry: {
							styleOverrides: {
								root: (props) => {
									const position = (
										props as unknown as Record<string, unknown>
									)["aria-posinset"];
									if (typeof position === "number") rendered.push(position);
									return {};
								},
							},
						},
					},
				}),
			);
			open(<LocaleSelectorDialog supportedLocales={DE} />);
			await waitRows();
			// precondition: more rows are rendered than the two that change
			expect(rows().length).toBeGreaterThan(4);
			const first = rows()[0];
			act(() => first.focus());
			await flush();
			rendered.length = 0;
			fireEvent.keyDown(first, { key: "ArrowDown" });
			await flush();
			expect(document.activeElement).toHaveAttribute("aria-posinset", "2");
			expect([...new Set(rendered)].sort((a, b) => a - b)).toEqual([1, 2]);
		});
	});
});
