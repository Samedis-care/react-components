import React, { useCallback, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
// eslint-disable-next-line import/no-unresolved
import { expect, fn, spyOn, userEvent, waitFor, within } from "storybook/test";
import {
	Button,
	createTheme,
	Stack,
	ThemeProvider,
	Typography,
} from "@mui/material";
import DialogContextProvider from "../../framework/DialogContextProvider";
import { useDialogContext } from "../../framework";
import LocaleSelectorDialog, {
	LocaleSelectorDialogProps,
} from "./LocaleSelectorDialog";
import { showLocaleSelectorDialog } from "./showLocaleSelectorDialog";
import { setFrameworkHistory } from "../../framework/History";
import { createMemoryHistory } from "history";
import ccI18n from "../../i18n";
import supportedLanguages from "../../assets/data/supported-languages.json";
import {
	edgesPast,
	rightToLeftPage,
} from "../../stories/test-utils/hiddenTextLayout";

setFrameworkHistory(createMemoryHistory());

const DialogDecorator = (Story: React.ComponentType) => (
	<DialogContextProvider>
		<Story />
	</DialogContextProvider>
);

const meta: Meta<LocaleSelectorDialogProps> = {
	title: "non-standalone/LocaleSelector",
	decorators: [DialogDecorator],
	parameters: { layout: "centered" },
};

export default meta;
type Story = StoryObj<LocaleSelectorDialogProps>;

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** what the samedis.care frontend passes (module level: a stable reference) */
const SCF = ["fr", "ru", "de", "en", "nl"];

const page = () => within(document.body);
const frames = (count: number) =>
	new Promise<void>((resolve) => {
		const step = (left: number) =>
			left <= 0 ? resolve() : requestAnimationFrame(() => step(left - 1));
		step(count);
	});

/** A button that pushes the dialog with the story's args */
const Opener = (props: LocaleSelectorDialogProps) => {
	const [pushDialog] = useDialogContext();
	const open = useCallback(() => {
		pushDialog(<LocaleSelectorDialog {...props} />);
	}, [pushDialog, props]);
	return (
		<Button variant="contained" onClick={open}>
			Open locale selector
		</Button>
	);
};

const opener = (canvasElement: HTMLElement) =>
	within(canvasElement).getByRole("button", { name: "Open locale selector" });

/**
 * Stories share the i18n instance with each other, so every play function
 * starts in en-US
 */
const reset = async () => {
	await ccI18n.changeLanguage("en-US");
};

/** waits for the rows: they appear after the lazy content and its namespace */
const waitForRows = async (dialog: HTMLElement) => {
	await waitFor(
		() => {
			if (!dialog.querySelector('[role="option"]'))
				throw new Error("no rows rendered");
		},
		{ timeout: 10000 },
	);
	await frames(4);
};

const openDialog = async (canvasElement: HTMLElement) => {
	await userEvent.click(opener(canvasElement));
	const dialog = await page().findByRole("dialog");
	await waitForRows(dialog);
	return dialog;
};

/** the row (an option) at the given 1-based position of the filtered list */
const rowButton = (dialog: HTMLElement, position: number) => {
	const button = dialog.querySelector<HTMLElement>(
		`[role="option"][aria-posinset="${position}"]`,
	);
	if (!button) throw new Error(`no row at position ${position}`);
	return button;
};

// ─── All locales ─────────────────────────────────────────────────────────────

/** every language Components-Care ships; an app passes the languages it has */
const LocaleSelectorAllDemo = () => {
	const [pushDialog] = useDialogContext();
	const open = useCallback(() => {
		pushDialog(<LocaleSelectorDialog supportedLocales={supportedLanguages} />);
	}, [pushDialog]);
	return (
		<Button variant="contained" onClick={open}>
			Open Locale Selector (all locales)
		</Button>
	);
};

export const AllLocales: StoryObj = {
	render: () => <LocaleSelectorAllDemo />,
};

// ─── Filtered locales ────────────────────────────────────────────────────────

const LocaleSelectorFilteredDemo = () => {
	const [pushDialog] = useDialogContext();
	const open = useCallback(() => {
		pushDialog(<LocaleSelectorDialog supportedLocales={["en", "de", "fr"]} />);
	}, [pushDialog]);
	return (
		<Button variant="contained" onClick={open}>
			Open Locale Selector (en, de, fr)
		</Button>
	);
};

export const FilteredLocales: StoryObj = {
	render: () => <LocaleSelectorFilteredDemo />,
};

// ─── Bugs ────────────────────────────────────────────────────────────────────

export const Issue3499Item3SearchBoxIsNamed: Story = {
	args: { supportedLocales: SCF },
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					'ISSUE-3499-ITEM-3: the search box is named "Search" and shows it as its placeholder next to the magnifier (axe `label`). A status region, visually hidden, states the number of rows the search leaves or that none match, so screen readers announce the result.',
			},
		},
	},
	render: (args) => <Opener {...args} />,
	play: async ({ canvasElement }) => {
		await reset();
		const dialog = await openDialog(canvasElement);
		const input = within(dialog).getByRole("textbox");
		await expect(input).toHaveAccessibleName("Search");
		await expect(input).toHaveAttribute("placeholder", "Search");
		// the search's status region; the dialog's other one, the busy overlay's, is
		// empty until a locale is picked
		const statuses = within(dialog)
			.getAllByRole("status")
			.filter((region) => region.textContent !== "");
		await expect(statuses).toHaveLength(1);
		const status = statuses[0];
		await expect(status).toHaveTextContent(/^Results: 220$/);
		await userEvent.type(input, "xyz");
		await expect(status).toHaveTextContent(
			/^No country or language matches your search$/,
		);
	},
};

export const Issue3499Item4CountryReadableOnPhone: Story = {
	args: { supportedLocales: SCF },
	globals: { viewport: { value: "mobile1", isRotated: false } },
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					'ISSUE-3499-ITEM-4: at 320px the dialog is 256px wide. The flag, the gaps and the fixed 120px language column leave 12px for the country, so every country shows as one letter (United States → "U").',
			},
		},
	},
	render: (args) => <Opener {...args} />,
	play: async ({ canvasElement }) => {
		await reset();
		const dialog = await openDialog(canvasElement);
		const country = rowButton(dialog, 1).querySelector<HTMLElement>(
			"span[title]",
		);
		if (!country) throw new Error("the first row shows no country");
		await expect(
			country.clientWidth,
			`"${country.textContent}" needs ${country.scrollWidth}px`,
		).toBeGreaterThanOrEqual(80);
	},
};

export const Issue3499Item4LongNamesWrapWithTextSpacing: Story = {
	args: { supportedLocales: SCF },
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					'ISSUE-3499-ITEM-4: in the 400px dialog, with the UI in German and WCAG text spacing applied, long names such as "Sonderverwaltungsregion Hongkong" and "Niederländisch" wrap within their row instead of being cut, so the full text is visible without a tooltip.',
			},
		},
	},
	render: (args) => <Opener {...args} />,
	play: async ({ canvasElement }) => {
		await ccI18n.changeLanguage("de-DE");
		// WCAG 1.4.12 text spacing
		const style = document.createElement("style");
		style.textContent =
			"* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }";
		document.head.append(style);
		try {
			const dialog = await openDialog(canvasElement);
			const input = dialog.querySelector("input");
			if (!input) throw new Error("the dialog has no search input");
			for (const [query, name] of [
				["hongkong", "Sonderverwaltungsregion Hongkong"],
				["niederl", "Niederländisch"],
			]) {
				await userEvent.clear(input);
				await userEvent.type(input, query);
				await waitFor(() =>
					expect(
						rowButton(dialog, 1).querySelector(`span[title="${name}"]`),
					).not.toBeNull(),
				);
				await frames(4);
				const cut: string[] = [];
				for (const row of dialog.querySelectorAll<HTMLElement>(
					'[role="option"]',
				)) {
					const box = row.getBoundingClientRect();
					for (const span of row.querySelectorAll<HTMLElement>("span[title]")) {
						const rect = span.getBoundingClientRect();
						if (
							span.scrollWidth > span.clientWidth ||
							rect.top < box.top - 0.5 ||
							rect.bottom > box.bottom + 0.5
						)
							cut.push(span.textContent ?? "");
					}
				}
				await expect(cut).toEqual([]);
			}
		} finally {
			style.remove();
			await reset();
		}
	},
};

export const Issue3499Item5RowFocusIsVisible: Story = {
	args: { supportedLocales: SCF },
	parameters: {
		// the open dialog has other axe findings; this story is about the focus ring
		a11y: { test: "todo" },
		docs: {
			description: {
				story:
					"ISSUE-3499-ITEM-5: Tab to the first row. The only focus cue is a 12% grey background (1.32:1 against the dialog), no outline, and nothing at all in forced-colors mode. Expected: a focus ring of at least 2px.",
			},
		},
	},
	render: (args) => <Opener {...args} />,
	play: async ({ canvasElement }) => {
		await reset();
		const dialog = await openDialog(canvasElement);
		await userEvent.tab(); // close button
		await userEvent.tab(); // search box
		await userEvent.tab(); // first row
		const row = rowButton(dialog, 1);
		await expect(row).toHaveFocus();
		await waitFor(() => expect(row).toHaveClass("Mui-focusVisible"));
		const cs = getComputedStyle(row);
		const ring =
			(cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) >= 2) ||
			cs.boxShadow !== "none";
		await expect(
			ring,
			`outline ${cs.outlineStyle} ${cs.outlineWidth}, box-shadow ${cs.boxShadow}`,
		).toBe(true);
	},
};

/** `[r, g, b, alpha]` of a computed `rgb()` or `rgba()` color */
const rgba = (color: string) => {
	const [r, g, b, alpha = 1] = (color.match(/[\d.]+/g) ?? []).map(Number);
	return [r, g, b, alpha];
};

/** WCAG contrast ratio of two opaque colors, given as `[r, g, b]` */
const contrast = (a: number[], b: number[]) => {
	const luminance = (color: number[]) => {
		const [r, g, bl] = color.slice(0, 3).map((value) => {
			const c = value / 255;
			return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
		});
		return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
	};
	const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return (light + 0.05) / (dark + 0.05);
};

export const Issue3499Item5RowFocusRingContrast: Story = {
	args: { supportedLocales: SCF },
	parameters: {
		// the open dialog has other axe findings; this story is about the focus ring
		a11y: { test: "todo" },
		docs: {
			description: {
				story:
					"ISSUE-3499-ITEM-5: the keyboard-focused row's ring is an outline, which forced-colors mode keeps (it drops background tints and box shadows), drawn inside the row so the scrolling list cannot clip it, and at least 3:1 against the row's focus background.",
			},
		},
	},
	render: (args) => <Opener {...args} />,
	play: async ({ canvasElement }) => {
		await reset();
		const dialog = await openDialog(canvasElement);
		await userEvent.tab(); // close button
		await userEvent.tab(); // search box
		await userEvent.tab(); // first row
		const row = rowButton(dialog, 1);
		await waitFor(() => expect(row).toHaveClass("Mui-focusVisible"));
		// the focus background fades in
		await Promise.all(row.getAnimations().map((anim) => anim.finished));
		const style = getComputedStyle(row);
		await expect(style.outlineStyle).toBe("solid");
		const width = parseFloat(style.outlineWidth);
		await expect(width).toBeGreaterThanOrEqual(2);
		await expect(parseFloat(style.outlineOffset)).toBeLessThanOrEqual(-width);
		const paper = rgba(getComputedStyle(dialog).backgroundColor);
		const tint = rgba(style.backgroundColor);
		const behind = paper.map(
			(value, i) => tint[3] * tint[i] + (1 - tint[3]) * value,
		);
		await expect(
			contrast(rgba(style.outlineColor), behind),
			`${style.outlineColor} on ${style.backgroundColor} over ${getComputedStyle(dialog).backgroundColor}`,
		).toBeGreaterThanOrEqual(3);
	},
};

export const Issue3499Item6FocusStaysInListWhenScrolled: Story = {
	args: { supportedLocales: SCF },
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3499-ITEM-6: the first row has keyboard focus, then the list scrolls (the wheel, a touch swipe, or the arrow and page keys, which scroll the list natively). The row is unrendered, and the list takes focus, so it does not fall out of the list to the dialog container.",
			},
		},
	},
	render: (args) => <Opener {...args} />,
	play: async ({ canvasElement }) => {
		await reset();
		const dialog = await openDialog(canvasElement);
		const list = within(dialog).getByRole("listbox");
		const row = rowButton(dialog, 1);
		row.focus();
		await expect(row).toHaveFocus();
		list.scrollTop = 2000;
		// precondition: the focused row is no longer rendered
		await waitFor(() => expect(row.isConnected).toBe(false));
		await frames(2);
		await expect(list).toContainElement(
			document.activeElement as HTMLElement | null,
		);
	},
};

/**
 * Gives the first row keyboard focus and scrolls the list until that row is
 * unrendered
 * @returns The list and the first row's (now removed) control
 */
const scrollFocusedRowAway = async (dialog: HTMLElement) => {
	const list = within(dialog).getByRole("listbox");
	const row = rowButton(dialog, 1);
	row.focus();
	await expect(row).toHaveFocus();
	// a scroll to the row (Tab back into the list) settles over a few frames, as
	// react-window measures the rows: a script's scroll would be undone meanwhile
	// (the wheel, a touch or a key stops it)
	await frames(4);
	list.scrollTop = 2000;
	await waitFor(() => expect(row.isConnected).toBe(false));
	await waitFor(() => expect(list).toHaveFocus());
	return { list, row };
};

export const Issue3499Item6FocusReturnsToRowWhenScrolledBack: Story = {
	args: { supportedLocales: SCF },
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3499-ITEM-6: while the focused row is scrolled away, the list holds keyboard focus and shows the focus ring. Scrolled back, the row is rendered again and gets focus back.",
			},
		},
	},
	render: (args) => <Opener {...args} />,
	play: async ({ canvasElement }) => {
		await reset();
		const dialog = await openDialog(canvasElement);
		const { list, row } = await scrollFocusedRowAway(dialog);
		// while its active row is scrolled away, the list is its tab stop
		await expect(list).toHaveAttribute("tabindex", "0");
		const ring = getComputedStyle(list);
		await expect(`${ring.outlineStyle} ${ring.outlineWidth}`).toBe("solid 2px");
		const country = row.textContent ?? "";
		list.scrollTop = 0;
		await waitFor(() => expect(rowButton(dialog, 1)).toHaveFocus());
		// a new element for the same row
		await expect(rowButton(dialog, 1)).not.toBe(row);
		await expect(rowButton(dialog, 1)).toHaveTextContent(country);
	},
};

export const Issue3499Item6TabFromListGoesToRows: Story = {
	args: { supportedLocales: SCF },
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3499-ITEM-6: while the list holds focus for a row that is scrolled away, Shift+Tab goes back to the search box, and Tab from there goes back to that row, scrolled into view again (ISSUE-3499-ITEM-10: the list is one tab stop). Tab from the list leaves it, to the close button.",
			},
		},
	},
	render: (args) => <Opener {...args} />,
	play: async ({ canvasElement }) => {
		await reset();
		const dialog = await openDialog(canvasElement);
		await scrollFocusedRowAway(dialog);
		await userEvent.tab({ shift: true });
		await expect(within(dialog).getByRole("textbox")).toHaveFocus();
		await userEvent.tab();
		await waitFor(() => expect(rowButton(dialog, 1)).toHaveFocus());
		await scrollFocusedRowAway(dialog);
		await userEvent.tab();
		await expect(
			within(dialog).getByRole("button", { name: "Close" }),
		).toHaveFocus();
	},
};

export const Issue3499Item6FocusMovedOnStaysWhenScrolledBack: Story = {
	args: { supportedLocales: SCF },
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3499-ITEM-6: the list holds focus for a row that is scrolled away, then the user moves on to the search box. Scrolling the row back into view leaves focus in the search box.",
			},
		},
	},
	render: (args) => <Opener {...args} />,
	play: async ({ canvasElement }) => {
		await reset();
		const dialog = await openDialog(canvasElement);
		const { list } = await scrollFocusedRowAway(dialog);
		const input = within(dialog).getByRole("textbox");
		await userEvent.click(input);
		await expect(input).toHaveFocus();
		list.scrollTop = 0;
		await waitFor(() => expect(rowButton(dialog, 1)).toBeVisible());
		await frames(2);
		await expect(input).toHaveFocus();
	},
};

export const Issue3499Item7PickedRowKeepsFocusWhileLoading: Story = {
	args: { supportedLocales: ["fr", "ru", "de", "en", "nl"] },
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3499-ITEM-7: Tab to the first row, ArrowDown to the second, and press Enter while the language loads (held here until the play function ends). The row keeps its node, keyboard focus and its focus ring, and stays the list's tab stop, marked `aria-disabled`; the other rows are disabled.",
			},
		},
	},
	render: (args) => <Opener {...args} />,
	play: async ({ canvasElement }) => {
		await reset();
		const dialog = await openDialog(canvasElement);
		await userEvent.tab(); // close button
		await userEvent.tab(); // search box
		await userEvent.tab(); // first row
		await userEvent.keyboard("{ArrowDown}"); // second row
		const row = rowButton(dialog, 2);
		await expect(row).toHaveFocus();
		let release = () => {};
		const load = spyOn(ccI18n, "changeLanguage").mockImplementation(
			(() =>
				new Promise<void>((resolve) => {
					release = resolve;
				})) as unknown as typeof ccI18n.changeLanguage,
		);
		try {
			await userEvent.keyboard("{Enter}");
			await waitFor(() =>
				expect(rowButton(dialog, 1)).toHaveClass("Mui-disabled"),
			);
			await frames(2);
			await expect(rowButton(dialog, 2)).toBe(row);
			await expect(row).toHaveFocus();
			await expect(row).toHaveClass("Mui-focusVisible");
			await expect(row).toHaveAttribute("aria-disabled", "true");
			// the other rows are no tab stops: Shift+Tab goes to the search box, and
			// Tab back to the picked row
			await userEvent.tab({ shift: true });
			await expect(within(dialog).getByRole("textbox")).toHaveFocus();
			await userEvent.tab();
			await expect(row).toHaveFocus();
		} finally {
			release();
			load.mockRestore();
		}
		// the held pick finishes, and the dialog closes
		await waitFor(() => expect(page().queryByRole("dialog")).toBeNull());
		await reset();
	},
};

/**
 * Opens the dialog with the UI in `locale` and checks the marked row: the only one
 * with `aria-selected="true"`, MUI's selected class, and a check of at least 3:1 against
 * the tint that neither covers the language name nor leaves the row. The language
 * column stays where the other rows have it. `place` then checks where the check
 * is, while the dialog is still open.
 */
const checkCurrentRow = async (
	canvasElement: HTMLElement,
	locale: string,
	country: string,
	place: (check: DOMRect, language: HTMLElement) => Promise<void>,
) => {
	await reset();
	await ccI18n.changeLanguage(locale);
	try {
		const dialog = await openDialog(canvasElement);
		const marked = dialog.querySelectorAll('[aria-selected="true"]');
		await expect(marked).toHaveLength(1);
		const row = marked[0] as HTMLElement;
		await expect(row).toHaveTextContent(new RegExp("^" + country));
		await expect(row).toHaveClass("Mui-selected");
		const check = row.querySelector<SVGElement>('[data-testid="CheckIcon"]');
		if (!check) throw new Error("the current row shows no check");
		const box = check.getBoundingClientRect();
		const rowBox = row.getBoundingClientRect();
		await expect(box.width).toBeGreaterThanOrEqual(20);
		await expect(box.left).toBeGreaterThanOrEqual(rowBox.left);
		await expect(box.right).toBeLessThanOrEqual(rowBox.right);
		await expect(box.top).toBeGreaterThanOrEqual(rowBox.top);
		await expect(box.bottom).toBeLessThanOrEqual(rowBox.bottom);
		const language = row.querySelectorAll("span[title]")[1];
		const name = language.getBoundingClientRect();
		const overlaps =
			box.left < name.right &&
			name.left < box.right &&
			box.top < name.bottom &&
			name.top < box.bottom;
		await expect(overlaps, "the check covers the language name").toBe(false);
		// the selected tint fades in
		await Promise.all(row.getAnimations().map((anim) => anim.finished));
		const over = (color: number[], below: number[]) =>
			below.map((value, i) => color[3] * color[i] + (1 - color[3]) * value);
		const behind = over(
			rgba(getComputedStyle(row).backgroundColor),
			rgba(getComputedStyle(dialog).backgroundColor),
		);
		const checkColor = getComputedStyle(check).color;
		await expect(
			contrast(over(rgba(checkColor), behind), behind),
			`${checkColor} on ${getComputedStyle(row).backgroundColor}`,
		).toBeGreaterThanOrEqual(3);
		const other = Array.from(dialog.querySelectorAll('[role="option"]')).find(
			(button) => button !== row,
		);
		if (!other) throw new Error("no other row");
		await expect(name.left).toBe(
			other.querySelectorAll("span[title]")[1].getBoundingClientRect().left,
		);
		await place(box, language as HTMLElement);
	} finally {
		await reset();
	}
};

export const Issue3499Item8CurrentRowMarked: Story = {
	args: { supportedLocales: ["de"] },
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3499-ITEM-8: with the UI in de-AT, the Österreich row is marked as the current one: MUI's selected tint, a check at the row's end (at least 3:1 against the tint, so not by color alone) and `aria-selected`. The check sits in the language column after the name, so the other rows keep their room and the columns stay aligned.",
			},
		},
	},
	render: (args) => <Opener {...args} />,
	play: async ({ canvasElement }) => {
		await checkCurrentRow(
			canvasElement,
			"de-AT",
			"Österreich",
			async (check, language) => {
				// on the name's line
				await expect(check.top).toBeLessThan(
					language.getBoundingClientRect().bottom,
				);
			},
		);
	},
};

export const Issue3499Item8CurrentRowMarkedOnPhone: Story = {
	args: { supportedLocales: ["nl"] },
	globals: { viewport: { value: "mobile1", isRotated: false } },
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					'ISSUE-3499-ITEM-8: at 320px with the UI in nl-NL, "Nederlands" and the check don\'t fit in the language column side by side: the check moves to the second line, which the current row has free, rather than breaking the name.',
			},
		},
	},
	render: (args) => <Opener {...args} />,
	play: async ({ canvasElement }) => {
		await checkCurrentRow(
			canvasElement,
			"nl-NL",
			"Nederland",
			async (check, language) => {
				await expect(check.top).toBeGreaterThanOrEqual(
					language.getBoundingClientRect().bottom,
				);
				// the name stays on one line
				const range = document.createRange();
				range.selectNodeContents(language);
				await expect(range.getClientRects()).toHaveLength(1);
			},
		);
	},
};

/** an app's languages: English and French have many rows with more speakers */
const APP_LANGUAGES = ["fr", "ru", "de", "en", "nl"];

/** fails unless the element is fully inside the list's visible box */
const expectInView = async (list: HTMLElement, element: HTMLElement) => {
	const box = element.getBoundingClientRect();
	const view = list.getBoundingClientRect();
	await expect(box.top).toBeGreaterThanOrEqual(view.top);
	await expect(box.bottom).toBeLessThanOrEqual(view.bottom);
};

export const Issue3499Item8OpensAtCurrentRow: Story = {
	args: { supportedLocales: APP_LANGUAGES },
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3499-ITEM-8: with the UI in de-AT, Österreich is far down the list, below the rows of the browser's languages and those with more speakers. The dialog opens with the list scrolled to it, as MUI's Select opens its menu at the selected option. The order stays the same, and keyboard focus stays on the dialog: the list only scrolls.",
			},
		},
	},
	render: (args) => <Opener {...args} />,
	play: async ({ canvasElement }) => {
		await reset();
		await ccI18n.changeLanguage("de-AT");
		try {
			const dialog = await openDialog(canvasElement);
			const list = within(dialog).getByRole("listbox");
			const current = () => {
				const row = list.querySelector<HTMLElement>('[aria-selected="true"]');
				if (!row) throw new Error("the current row is not rendered");
				return row;
			};
			await waitFor(() => expectInView(list, current()));
			await expect(current()).toHaveTextContent(/^Österreich/);
			// it keeps its place, far below the first rows
			const item = current().closest('[role="option"]');
			await expect(Number(item?.getAttribute("aria-posinset"))).toBeGreaterThan(
				20,
			);
			await expect(list).not.toContainElement(
				document.activeElement as HTMLElement | null,
			);
		} finally {
			await reset();
		}
	},
};

export const Issue3499Item8SearchShowsMatchesFromTop: Story = {
	args: { supportedLocales: APP_LANGUAGES },
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3499-ITEM-8: the list is scrolled down (by the user, or because the dialog opened at the current row). Typing in the search box shows the matches from the top, and so does clearing it. Focus stays in the search box.",
			},
		},
	},
	render: (args) => <Opener {...args} />,
	play: async ({ canvasElement }) => {
		await reset();
		const dialog = await openDialog(canvasElement);
		const list = within(dialog).getByRole("listbox");
		const input = within(dialog).getByRole("textbox");
		const scrollDown = async () => {
			list.scrollTop = 2000;
			await waitFor(() => expect(list.scrollTop).toBe(2000));
		};
		await scrollDown();
		await userEvent.type(input, "e");
		// precondition: the matches are still far more than the list shows
		await expect(
			Number(
				list.querySelector('[role="option"]')?.getAttribute("aria-setsize"),
			),
		).toBeGreaterThan(50);
		await waitFor(() => expect(list.scrollTop).toBe(0));
		await expectInView(list, rowButton(dialog, 1));
		await scrollDown();
		await userEvent.clear(input);
		await waitFor(() => expect(list.scrollTop).toBe(0));
		await expectInView(list, rowButton(dialog, 1));
		await expect(input).toHaveFocus();
	},
};

/** the 1-based positions of the list's tab stops, `"list"` for the list itself */
const tabStops = (list: HTMLElement) =>
	[list, ...list.querySelectorAll<HTMLElement>('[role="option"]')]
		.filter((element) => element.getAttribute("tabindex") === "0")
		.map((element) =>
			element === list ? "list" : element.getAttribute("aria-posinset"),
		);

export const Issue3499Item10ListIsOneTabStop: Story = {
	args: { supportedLocales: SCF },
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					'ISSUE-3499-ITEM-10: the list is a listbox named "Select your country and language", and one tab stop: Tab from the search box goes to the active row (when the dialog opens, the current locale\'s row), the next Tab leaves the list, and Shift+Tab comes back to the same row.',
			},
		},
	},
	render: (args) => <Opener {...args} />,
	play: async ({ canvasElement }) => {
		await reset();
		const dialog = await openDialog(canvasElement);
		const list = within(dialog).getByRole("listbox", {
			name: "Select your country and language",
		});
		await expect(tabStops(list)).toEqual(["1"]);
		await userEvent.tab(); // close button
		await userEvent.tab(); // search box
		await userEvent.tab(); // the active row
		const row = rowButton(dialog, 1);
		await expect(row).toHaveFocus();
		await expect(row).toHaveAttribute("aria-selected", "true");
		const close = within(dialog).getByRole("button", { name: "Close" });
		await userEvent.tab();
		await expect(close).toHaveFocus();
		await userEvent.tab({ shift: true });
		await expect(row).toHaveFocus();
	},
};

export const Issue3499Item10KeysMoveBetweenRows: Story = {
	args: { supportedLocales: SCF },
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3499-ITEM-10: ArrowDown and ArrowUp move focus to the next and previous row, PageDown and PageUp by the rows in view, End and Home to the last and first of the 220 rows. The list scrolls the focused row into view, and that row is the list's tab stop.",
			},
		},
	},
	render: (args) => <Opener {...args} />,
	play: async ({ canvasElement }) => {
		await reset();
		const dialog = await openDialog(canvasElement);
		const list = within(dialog).getByRole("listbox");
		await userEvent.tab(); // close button
		await userEvent.tab(); // search box
		await userEvent.tab(); // first row
		/** presses the key and waits for the row at that position to have focus */
		const step = async (key: string, position: number) => {
			await userEvent.keyboard(`{${key}}`);
			await waitFor(() => expect(rowButton(dialog, position)).toHaveFocus());
			await frames(2);
			const row = rowButton(dialog, position);
			await expect(row).toHaveClass("Mui-focusVisible");
			await waitFor(() => expectInView(list, row));
			await expect(tabStops(list), key).toEqual([String(position)]);
		};
		await step("ArrowDown", 2);
		await step("End", 220);
		await step("ArrowUp", 219);
		await step("Home", 1);
		await step("PageDown", 1 + pageOf(list));
		await step("PageUp", 1);
	},
};

/** the rows in view of the list less one: the rows a page key moves */
const pageOf = (list: HTMLElement) => {
	const view = list.getBoundingClientRect();
	const inView = Array.from(
		list.querySelectorAll<HTMLElement>('[role="option"]'),
	).filter((row) => {
		const box = row.getBoundingClientRect();
		return box.bottom > view.top && box.top < view.bottom;
	});
	return inView.length - 1;
};

export const Issue3499Item10TabReturnsToScrolledAwayRow: Story = {
	args: { supportedLocales: SCF },
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3499-ITEM-10: ArrowDown to the third row, Shift+Tab to the search box, then the list is scrolled far down (the wheel), so the third row is no longer rendered. The list itself is the tab stop meanwhile: Tab goes back to the third row and scrolls it into view.",
			},
		},
	},
	render: (args) => <Opener {...args} />,
	play: async ({ canvasElement }) => {
		await reset();
		const dialog = await openDialog(canvasElement);
		const list = within(dialog).getByRole("listbox");
		await userEvent.tab(); // close button
		await userEvent.tab(); // search box
		await userEvent.tab(); // first row
		await userEvent.keyboard("{ArrowDown}{ArrowDown}");
		const third = rowButton(dialog, 3);
		await expect(third).toHaveFocus();
		const country = third.textContent ?? "";
		await userEvent.tab({ shift: true });
		await expect(within(dialog).getByRole("textbox")).toHaveFocus();
		list.scrollTop = 4000;
		await waitFor(() => expect(third.isConnected).toBe(false));
		await waitFor(() => expect(tabStops(list)).toEqual(["list"]));
		await userEvent.tab();
		await waitFor(() => expect(rowButton(dialog, 3)).toHaveFocus());
		await expect(rowButton(dialog, 3)).toHaveTextContent(country);
		await waitFor(() => expectInView(list, rowButton(dialog, 3)));
		await expect(tabStops(list)).toEqual(["3"]);
	},
};

export const Issue3499Item15EscapeClearsSearchFirst: Story = {
	args: { supportedLocales: SCF, onClose: fn() },
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3499-ITEM-15: in the search box, the first Escape clears the query: focus stays in the search box, and the list shows every row again from the top. The next Escape closes the dialog, and focus returns to the button that opened it. Escape on a row closes the dialog at once, also while the search box has a query.",
			},
		},
	},
	render: (args) => <Opener {...args} />,
	play: async ({ args, canvasElement }) => {
		await reset();
		let dialog = await openDialog(canvasElement);
		let input = within(dialog).getByRole("textbox");
		await userEvent.type(input, "xyz");
		// precondition: the query hides every row
		await waitFor(() =>
			expect(within(dialog).queryByRole("listbox")).toBeNull(),
		);
		await userEvent.keyboard("{Escape}");
		await expect(input).toHaveValue("");
		await expect(input).toHaveFocus();
		await waitFor(() => expect(rowButton(dialog, 1)).toBeVisible());
		const status = within(dialog)
			.getAllByRole("status")
			.find((region) => region.textContent !== "");
		await expect(status).toHaveTextContent(/^Results: 220$/);
		await expect(page().getByRole("dialog")).toBe(dialog);
		await expect(args.onClose).not.toHaveBeenCalled();
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(page().queryByRole("dialog")).toBeNull());
		await expect(args.onClose).toHaveBeenCalledTimes(1);
		await waitFor(() => expect(opener(canvasElement)).toHaveFocus());

		dialog = await openDialog(canvasElement);
		input = within(dialog).getByRole("textbox");
		await userEvent.type(input, "Austria");
		await waitFor(() =>
			expect(rowButton(dialog, 1)).toHaveTextContent(/Austria/),
		);
		await userEvent.tab();
		await expect(rowButton(dialog, 1)).toHaveFocus();
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(page().queryByRole("dialog")).toBeNull());
		await expect(args.onClose).toHaveBeenCalledTimes(2);
	},
};

// ─── The empty list ──────────────────────────────────────────────────────────

/** offers no row (module level: a stable reference) */
const NO_LOCALES: string[] = [];

/**
 * The message that takes the place of the rows (`no-matches` or `no-languages`);
 * the visually hidden status region says the same text
 */
const emptyListMessage = (dialog: HTMLElement, key: string) => {
	const text = ccI18n.t(`non-standalone.language-switcher.${key}`);
	return waitFor(
		() => {
			const message = within(dialog)
				.getAllByText(text)
				.find((element) => element.getAttribute("role") !== "status");
			if (!message) throw new Error(`no message "${text}"`);
			return message;
		},
		{ timeout: 10000 },
	);
};

/**
 * Checks that the message has the search box's side padding: its content box spans
 * the search box's width, and its text starts at the search box's start edge and
 * stays inside it
 */
const expectInSearchBoxColumn = async (
	dialog: HTMLElement,
	message: HTMLElement,
) => {
	const field = within(dialog)
		.getByRole("textbox")
		.closest<HTMLElement>(".MuiOutlinedInput-root");
	if (!field) throw new Error("no search box");
	const box = field.getBoundingClientRect();
	const rect = message.getBoundingClientRect();
	const style = getComputedStyle(message);
	await expect(rect.left + parseFloat(style.paddingLeft)).toBeCloseTo(
		box.left,
		0,
	);
	await expect(rect.right - parseFloat(style.paddingRight)).toBeCloseTo(
		box.right,
		0,
	);
	const range = document.createRange();
	range.selectNodeContents(message);
	const lines = Array.from(range.getClientRects());
	await expect(lines.length).toBeGreaterThan(0);
	for (const line of lines) {
		await expect(line.left).toBeGreaterThanOrEqual(box.left - 0.5);
		await expect(line.right).toBeLessThanOrEqual(box.right + 0.5);
	}
	await expect(lines[0].left).toBeCloseTo(box.left, 0);
};

export const Issue3499Item16NoMatchMessageHasSidePadding: Story = {
	args: { supportedLocales: APP_LANGUAGES },
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					'ISSUE-3499-ITEM-16: a search that matches no row says "No country or language matches your search", in the secondary text color and with the search box\'s side padding, as MUI\'s Autocomplete shows its "No options". It said "No locales match your search query" (German switched to "Sie"), from one edge of the dialog to the other.',
			},
		},
	},
	render: (args) => <Opener {...args} />,
	play: async ({ canvasElement }) => {
		await reset();
		const dialog = await openDialog(canvasElement);
		await userEvent.type(within(dialog).getByRole("textbox"), "xyz");
		const message = await emptyListMessage(dialog, "no-matches");
		await expect(message).toHaveTextContent(
			/^No country or language matches your search$/,
		);
		await expect(getComputedStyle(message).color).toBe(
			createTheme().palette.text.secondary,
		);
		await expectInSearchBoxColumn(dialog, message);
	},
};

export const Issue3499Item16EmptyListMessageOnPhone: Story = {
	args: { supportedLocales: NO_LOCALES },
	globals: { viewport: { value: "mobile1", isRotated: false } },
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					'ISSUE-3499-ITEM-16: at 320px, supportedLocales that match no row (`[]` here) leave the list saying "No languages available", with the search box\'s side padding. It said "No locales match your search query" while the search box was empty.',
			},
		},
	},
	render: (args) => <Opener {...args} />,
	play: async ({ canvasElement }) => {
		await reset();
		await userEvent.click(opener(canvasElement));
		const dialog = await page().findByRole("dialog");
		const message = await emptyListMessage(dialog, "no-languages");
		await expect(message).toHaveTextContent(/^No languages available$/);
		await expect(within(dialog).getByRole("textbox")).toHaveValue("");
		await expectInSearchBoxColumn(dialog, message);
		await expect(dialog.scrollWidth).toBeLessThanOrEqual(dialog.clientWidth);
	},
};

export const Issue3466Item8FlagsOutlined: Story = {
	args: { supportedLocales: SCF },
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3466-ITEM-8: each row shows its flag as a `CountryFlag` 30px high in a 60x30 box, outlined in the theme's divider color like every flag of the library (not a fixed light grey border).",
			},
		},
	},
	render: (args) => <Opener {...args} />,
	play: async ({ canvasElement }) => {
		await reset();
		const dialog = await openDialog(canvasElement);
		// the flags load with the first one shown
		await waitFor(() =>
			expect(
				dialog.querySelectorAll('[role="option"] img').length,
			).toBeGreaterThan(3),
		);
		const imgs = Array.from(
			dialog.querySelectorAll<HTMLImageElement>('[role="option"] img'),
		);
		await waitFor(
			() =>
				expect(
					imgs.filter((img) => !img.complete || img.naturalWidth === 0),
				).toEqual([]),
			{ timeout: 10000 },
		);
		const divider = createTheme().palette.divider;
		const misfit = imgs
			.map((img) => {
				const style = getComputedStyle(img);
				const box = img.parentElement!.getBoundingClientRect();
				const rect = img.getBoundingClientRect();
				const ratio = img.naturalWidth / img.naturalHeight;
				const height = ratio > 2 ? 60 / ratio : 30;
				return `${style.outlineStyle} ${style.outlineWidth} ${style.outlineColor}` !==
					`solid 1px ${divider}` ||
					style.borderStyle !== "none" ||
					box.width !== 60 ||
					box.height !== 30 ||
					Math.abs(rect.height - height) > 0.5
					? `${img.getAttribute("src")?.slice(0, 40)}: ${style.outline} / ${style.border}, ${rect.width}x${rect.height} in ${box.width}x${box.height}`
					: null;
			})
			.filter((entry) => entry !== null);
		await expect(misfit).toEqual([]);
	},
};

/**
 * A button that renders the dialog from state, without pushDialog, as an app does
 * with an MUI Dialog
 */
const StateOpener = (props: LocaleSelectorDialogProps) => {
	const { onClose, ...dialogProps } = props;
	const [open, setOpen] = useState(false);
	const show = useCallback(() => setOpen(true), []);
	const close = useCallback(() => {
		onClose?.();
		setOpen(false);
	}, [onClose]);
	return (
		<>
			<Button variant="contained" onClick={show}>
				Open locale selector
			</Button>
			{open && <LocaleSelectorDialog {...dialogProps} onClose={close} />}
		</>
	);
};

export const Issue3499Item17RenderedFromState: Story = {
	args: { supportedLocales: SCF, onClose: fn() },
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3499-ITEM-17: rendered from state, without pushDialog, the close button and Escape call `onClose`, which closes the dialog by no longer rendering it, and focus returns to the button that opened it.",
			},
		},
	},
	render: (args) => <StateOpener {...args} />,
	play: async ({ args, canvasElement }) => {
		await reset();
		const dialog = await openDialog(canvasElement);
		await userEvent.click(
			within(dialog).getByRole("button", { name: "Close" }),
		);
		await waitFor(() => expect(page().queryByRole("dialog")).toBeNull());
		await expect(args.onClose).toHaveBeenCalledTimes(1);
		await waitFor(() => expect(opener(canvasElement)).toHaveFocus());
		await openDialog(canvasElement);
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(page().queryByRole("dialog")).toBeNull());
		await expect(args.onClose).toHaveBeenCalledTimes(2);
		await waitFor(() => expect(opener(canvasElement)).toHaveFocus());
	},
};

export const Issue3499Item17OnChange: Story = {
	args: { supportedLocales: SCF, onChange: fn(), onClose: fn() },
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3499-ITEM-17: picking a row calls `onChange` with the picked locale once it is applied, then `onClose`. The close button, Escape and the backdrop don't report a pick.",
			},
		},
	},
	render: (args) => <Opener {...args} />,
	play: async ({ args, canvasElement }) => {
		await reset();
		try {
			let dialog = await openDialog(canvasElement);
			await userEvent.keyboard("{Escape}");
			await waitFor(() => expect(page().queryByRole("dialog")).toBeNull());
			await expect(args.onClose).toHaveBeenCalledTimes(1);
			await expect(args.onChange).not.toHaveBeenCalled();
			dialog = await openDialog(canvasElement);
			await userEvent.type(within(dialog).getByRole("textbox"), "France");
			await waitFor(() =>
				expect(rowButton(dialog, 1)).toHaveTextContent(/France/),
			);
			await userEvent.click(rowButton(dialog, 1));
			await waitFor(() => expect(page().queryByRole("dialog")).toBeNull(), {
				timeout: 10000,
			});
			await expect(args.onChange).toHaveBeenCalledTimes(1);
			await expect(args.onChange).toHaveBeenCalledWith("fr-FR");
			await expect(args.onClose).toHaveBeenCalledTimes(2);
			await expect(ccI18n.language).toBe("fr-FR");
		} finally {
			await reset();
		}
	},
};

/** centers the buttons of a story */
const centered = { alignItems: "center" };

/**
 * A button that shows the dialog with showLocaleSelectorDialog and states the result
 */
const PromiseOpener = (props: LocaleSelectorDialogProps) => {
	const { supportedLocales } = props;
	const [pushDialog] = useDialogContext();
	const [result, setResult] = useState("");
	const open = useCallback(async () => {
		const locale = await showLocaleSelectorDialog(pushDialog, {
			supportedLocales,
		});
		setResult(locale === null ? "Dismissed" : `Picked ${locale}`);
	}, [pushDialog, supportedLocales]);
	return (
		<Stack spacing={2} sx={centered}>
			<Button variant="contained" onClick={open}>
				Open locale selector
			</Button>
			<Typography role={"status"}>{result}</Typography>
		</Stack>
	);
};

export const Issue3499Item17ShowLocaleSelectorDialog: Story = {
	args: { supportedLocales: SCF },
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3499-ITEM-17: `showLocaleSelectorDialog(pushDialog, props)` resolves to the picked locale once it is applied, or to `null` when the dialog is dismissed.",
			},
		},
	},
	render: (args) => <PromiseOpener {...args} />,
	play: async ({ canvasElement }) => {
		await reset();
		try {
			const status = within(canvasElement).getByRole("status");
			let dialog = await openDialog(canvasElement);
			await userEvent.click(
				within(dialog).getByRole("button", { name: "Close" }),
			);
			await waitFor(() => expect(status).toHaveTextContent(/^Dismissed$/));
			await expect(page().queryByRole("dialog")).toBeNull();
			dialog = await openDialog(canvasElement);
			await userEvent.type(within(dialog).getByRole("textbox"), "France");
			await waitFor(() =>
				expect(rowButton(dialog, 1)).toHaveTextContent(/France/),
			);
			await userEvent.click(rowButton(dialog, 1));
			await waitFor(() => expect(status).toHaveTextContent(/^Picked fr-FR$/), {
				timeout: 10000,
			});
			await expect(page().queryByRole("dialog")).toBeNull();
		} finally {
			await reset();
		}
	},
};

/** a theme that widens the dialog's visible box through its paper slot */
const widePaperTheme = createTheme({
	components: {
		CcLocaleSelectorDialog: {
			styleOverrides: { paper: { width: 600 } },
		},
	},
});

/** A button that pushes the dialog with the story's args, in the wide theme */
const WideOpener = (props: LocaleSelectorDialogProps) => {
	const [pushDialog] = useDialogContext();
	const open = useCallback(() => {
		pushDialog(<LocaleSelectorDialog {...props} />);
	}, [pushDialog, props]);
	return (
		<Button variant="outlined" onClick={open}>
			Open wide
		</Button>
	);
};

export const Issue3499Item17PaperSlot: Story = {
	args: { supportedLocales: SCF, classes: { paper: "app-paper" } },
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3499-ITEM-17: the visible box is the `paper` slot. It is 400px wide from the `sm` breakpoint up; a theme changes that with `components.CcLocaleSelectorDialog.styleOverrides.paper` (600px here), and `classes.paper` lands on it.",
			},
		},
	},
	render: (args) => (
		<Stack spacing={2} sx={centered}>
			<Opener {...args} />
			<ThemeProvider theme={widePaperTheme}>
				<DialogContextProvider>
					<WideOpener {...args} />
				</DialogContextProvider>
			</ThemeProvider>
		</Stack>
	),
	play: async ({ canvasElement }) => {
		await reset();
		let dialog = await openDialog(canvasElement);
		await expect(dialog).toHaveClass("app-paper");
		await expect(dialog.getBoundingClientRect().width).toBe(400);
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(page().queryByRole("dialog")).toBeNull());
		await userEvent.click(
			within(canvasElement).getByRole("button", { name: "Open wide" }),
		);
		dialog = await page().findByRole("dialog");
		await waitForRows(dialog);
		await expect(dialog).toHaveClass("app-paper");
		await expect(dialog.getBoundingClientRect().width).toBe(600);
	},
};

export const Issue3499Item17PaperSlotOnPhone: Story = {
	args: { supportedLocales: SCF },
	globals: { viewport: { value: "mobile1", isRotated: false } },
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3499-ITEM-17: below the `sm` breakpoint the dialog stays full screen, also when the theme widens the `paper` slot (600px here).",
			},
		},
	},
	render: Issue3499Item17PaperSlot.render,
	play: async ({ canvasElement }) => {
		await reset();
		await userEvent.click(
			within(canvasElement).getByRole("button", { name: "Open wide" }),
		);
		const dialog = await page().findByRole("dialog");
		await waitForRows(dialog);
		const rect = dialog.getBoundingClientRect();
		await expect([rect.left, rect.width]).toEqual([
			0,
			document.documentElement.clientWidth,
		]);
	},
};

/** A few locales (module level: a stable reference) */
const FEW_LOCALES = ["de", "en", "fr"];

export const Issue3473Item16HiddenSearchStatusStaysInside: Story = {
	args: { supportedLocales: FEW_LOCALES },
	globals: { viewport: { value: "mobile1", isRotated: false } },
	beforeEach: rightToLeftPage,
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3473-ITEM-16: at 320px in a right-to-left page, the visually hidden status region of the search lies inside the box it is placed in (the nearest positioned ancestor), so it never makes the dialog scroll sideways. With MUI's visually hidden style, its -1px margin put it 1px past the top and start edges of its container wherever it began the container.",
			},
		},
	},
	render: (args) => <Opener {...args} />,
	play: async ({ canvasElement }) => {
		await reset();
		const dialog = await openDialog(canvasElement);
		const status = within(dialog).getByText(/^Results: /);
		await expect(edgesPast(status)).toEqual([]);
		// the dialog, not the page behind it, scrolls
		await expect(dialog.scrollWidth).toBeLessThanOrEqual(dialog.clientWidth);
	},
};

/** the element the pointer reaches at the centre of `element` */
const hitAtCentre = (element: Element) => {
	const rect = element.getBoundingClientRect();
	return document.elementFromPoint(
		rect.left + rect.width / 2,
		rect.top + rect.height / 2,
	);
};

/** the element's box: left, top, width and height */
const boxOf = (element: Element) => {
	const rect = element.getBoundingClientRect();
	return [rect.left, rect.top, rect.width, rect.height];
};

/**
 * Picks the second row while its language loads (held here until the checks end)
 * and checks that the loader's wash covers the list and nothing else: its box is
 * the list's, the pointer reaches the title, the close button and the search box,
 * and not the rows
 */
const checkWashCoversListOnly = async (canvasElement: HTMLElement) => {
	await reset();
	const dialog = await openDialog(canvasElement);
	let release = () => {};
	const load = spyOn(ccI18n, "changeLanguage").mockImplementation(
		(() =>
			new Promise<void>((resolve) => {
				release = resolve;
			})) as unknown as typeof ccI18n.changeLanguage,
	);
	try {
		await userEvent.click(rowButton(dialog, 2));
		const wash = await waitFor(() => {
			const shown = dialog.querySelector(".CcFormLoaderOverlay-visible");
			if (!shown) throw new Error("no wash shown");
			return shown;
		});
		const list = within(dialog).getByRole("listbox");
		await expect(boxOf(wash)).toEqual(boxOf(list));
		// the pointer reaches the wash (or its spinner), not the rows
		const hitInList = hitAtCentre(list);
		await expect(
			hitInList !== null && wash.contains(hitInList),
			"the wash leaves the rows free",
		).toBe(true);
		// the parts the wash covers, by name: none
		const parts = {
			title: within(dialog).getByRole("heading"),
			"close button": within(dialog).getByRole("button", { name: "Close" }),
			"search box": within(dialog).getByRole("textbox"),
		};
		const covered = Object.entries(parts)
			.filter(([, part]) => {
				const hit = hitAtCentre(part);
				return hit === null || !part.contains(hit);
			})
			.map(([name]) => name);
		await expect(covered).toEqual([]);
	} finally {
		release();
		load.mockRestore();
	}
	// the held pick finishes, and the dialog closes
	await waitFor(() => expect(page().queryByRole("dialog")).toBeNull());
	await reset();
};

export const Issue3499Item22LoaderCoversListOnly: Story = {
	args: { supportedLocales: SCF },
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3499-ITEM-22: pick a row while its language loads (held here until the play function ends). The loader's wash covers the list, and only the list: the title, the close button and the search box stay in view and within the pointer's reach.",
			},
		},
	},
	render: (args) => <Opener {...args} />,
	play: async ({ canvasElement }) => {
		await checkWashCoversListOnly(canvasElement);
	},
};

export const Issue3499Item22LoaderCoversListOnlyOnPhone: Story = {
	args: { supportedLocales: SCF },
	globals: { viewport: { value: "mobile1", isRotated: false } },
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3499-ITEM-22: on a phone, where the dialog is full screen and the list fills the height below the search box, the loader's wash covers the list only, as from the `sm` breakpoint up.",
			},
		},
	},
	render: (args) => <Opener {...args} />,
	play: async ({ canvasElement }) => {
		await checkWashCoversListOnly(canvasElement);
	},
};

export const Issue3499Item23TypeAheadMovesToRow: Story = {
	args: { supportedLocales: SCF },
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					"ISSUE-3499-ITEM-23: typing on a row moves focus to the next row whose country starts with the typed text, as in MUI's menus: \"vatican\" goes from the first row past Vanuatu to Vatican City, far down the 220 rows. The list scrolls it into view, and it is the list's tab stop. Characters typed without a pause of more than half a second form one text; neither case nor accents matter, and the country's name in the row's own language counts too.",
			},
		},
	},
	render: (args) => <Opener {...args} />,
	play: async ({ canvasElement }) => {
		await reset();
		const dialog = await openDialog(canvasElement);
		const list = within(dialog).getByRole("listbox");
		await userEvent.tab(); // close button
		await userEvent.tab(); // search box
		await userEvent.tab(); // first row
		await expect(rowButton(dialog, 1)).toHaveFocus();
		await userEvent.keyboard("vatican");
		await waitFor(() =>
			expect(document.activeElement).toHaveTextContent(/^Vatican City/),
		);
		const row = document.activeElement as HTMLElement;
		await expect(row).toHaveAttribute("role", "option");
		await expect(Number(row.getAttribute("aria-posinset"))).toBeGreaterThan(
			200,
		);
		await expect(row).toHaveClass("Mui-focusVisible");
		await waitFor(() => expectInView(list, row));
		await expect(tabStops(list)).toEqual([row.getAttribute("aria-posinset")]);
	},
};

export const Issue3499Item23SpaceInTypedTextPicksNothing: Story = {
	args: { supportedLocales: SCF },
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					'ISSUE-3499-ITEM-23: a space typed after other characters is part of their text, as in a native select: "united k" moves focus to United Kingdom, and its space picks no row, so the dialog stays open. A space after a pause picks the focused row, as before.',
			},
		},
	},
	render: (args) => <Opener {...args} />,
	play: async ({ canvasElement }) => {
		await reset();
		const dialog = await openDialog(canvasElement);
		await userEvent.tab(); // close button
		await userEvent.tab(); // search box
		await userEvent.tab(); // first row
		const load = spyOn(ccI18n, "changeLanguage");
		try {
			await userEvent.keyboard("united k");
			await waitFor(() =>
				expect(document.activeElement).toHaveTextContent(/^United Kingdom/),
			);
			await frames(2);
			await expect(load).not.toHaveBeenCalled();
			await expect(dialog).toBeInTheDocument();
		} finally {
			load.mockRestore();
		}
	},
};

/**
 * Searches for "canada", which two rows match, and clicks the list's area below
 * them, on the element the pointer reaches there: the click focuses the list
 */
const checkClickBelowRowsFocusesList = async (canvasElement: HTMLElement) => {
	await reset();
	const dialog = await openDialog(canvasElement);
	await userEvent.type(within(dialog).getByRole("textbox"), "canada");
	await waitFor(() =>
		expect(rowButton(dialog, 1)).toHaveAttribute("aria-setsize", "2"),
	);
	await frames(2);
	const list = within(dialog).getByRole("listbox");
	// the localeList slot, the area below the search box that holds the list
	const area = list.parentElement as HTMLElement;
	const rows = rowButton(dialog, 2).getBoundingClientRect();
	const box = area.getBoundingClientRect();
	// precondition: the area reaches well below the last row
	await expect(box.bottom - rows.bottom).toBeGreaterThan(100);
	const hit = document.elementFromPoint(
		box.left + box.width / 2,
		(rows.bottom + box.bottom) / 2,
	);
	await expect(list, "the pointer reaches the list").toContainElement(
		hit as HTMLElement | null,
	);
	// the elements that get focus, in order: captured, because the list's own
	// focus handler moves focus on before the event bubbles up
	const focused: EventTarget[] = [];
	const record = (evt: FocusEvent) => {
		if (evt.target) focused.push(evt.target);
	};
	document.addEventListener("focusin", record, true);
	try {
		await userEvent.click(hit as HTMLElement);
	} finally {
		document.removeEventListener("focusin", record, true);
	}
	await expect(focused[0], "the element the click focuses").toBe(list);
	// userEvent focuses by script, which Chromium shows as keyboard focus after the
	// search box, so the list passes it on to its active row, as on Tab; a mouse
	// click leaves it on the list. Either way it stays in the list
	await expect(list).toContainElement(
		document.activeElement as HTMLElement | null,
	);
};

export const Issue3499Item24ClickBelowRowsFocusesList: Story = {
	args: { supportedLocales: SCF },
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					'ISSUE-3499-ITEM-24: search for "canada", which two rows match, and click the list\'s area below them. The list fills its area, so the click focuses the list, as a click on any empty part of it does, not the dialog.',
			},
		},
	},
	render: (args) => <Opener {...args} />,
	play: async ({ canvasElement }) => {
		await checkClickBelowRowsFocusesList(canvasElement);
	},
};

export const Issue3499Item24ClickBelowRowsFocusesListOnPhone: Story = {
	args: { supportedLocales: SCF },
	globals: { viewport: { value: "mobile1", isRotated: false } },
	parameters: {
		a11y: { test: "error" },
		docs: {
			description: {
				story:
					'ISSUE-3499-ITEM-24: on a phone, where the dialog is full screen and the list\'s area fills the height below the search box, a click below the two rows "canada" matches focuses the list too.',
			},
		},
	},
	render: (args) => <Opener {...args} />,
	play: async ({ canvasElement }) => {
		await checkClickBelowRowsFocusesList(canvasElement);
	},
};
