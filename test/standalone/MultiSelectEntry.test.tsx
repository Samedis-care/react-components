import React from "react";
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { createTheme, ThemeProvider } from "@mui/material";
import MultiSelectEntry, {
	MultiSelectEntryProps,
} from "../../src/standalone/Selector/MultiSelectEntry";
import { MultiSelectorData } from "../../src/standalone/Selector/MultiSelect";
import ccI18n from "../../src/i18n";

afterEach(async () => {
	cleanup();
	if (ccI18n.language !== "en") {
		await act(async () => {
			await ccI18n.changeLanguage("en");
		});
	}
});

const APPLE: MultiSelectorData = { value: "apple", label: "Apple" };

const renderEntry = (
	props: Partial<MultiSelectEntryProps<MultiSelectorData>>,
	theme = createTheme(),
) =>
	render(
		<ThemeProvider theme={theme}>
			<MultiSelectEntry
				enableDivider={false}
				setData={() => {}}
				data={APPLE}
				{...props}
			/>
		</ThemeProvider>,
	);

/** the elements from `element` up to the entry's list item, both included */
const upToEntry = (element: HTMLElement) => {
	const elements: HTMLElement[] = [];
	for (
		let current: HTMLElement | null = element;
		current;
		current = current.parentElement
	) {
		elements.push(current);
		if (current.tagName === "LI") return elements;
	}
	throw new Error("not inside the entry");
};

/**
 * Is the text of `element` struck through: by its own style, or by an element around it in
 * the entry, whose decoration the browser draws through the text of its children too?
 */
const struckThrough = (element: HTMLElement) =>
	upToEntry(element).some((current) =>
		getComputedStyle(current).textDecoration.includes("line-through"),
	);

describe("MultiSelectEntry", () => {
	it('[ISSUE-3488-ITEM-31] says ", inactive" after the label of an ignored entry, in text that screen readers read', () => {
		renderEntry({ data: { ...APPLE, ignore: true } });
		expect(screen.getByRole("listitem")).toHaveTextContent(/^Apple, inactive$/);
	});

	it('[ISSUE-3488-ITEM-31] names a clickable ignored entry "<label>, inactive"', () => {
		renderEntry({ data: { ...APPLE, ignore: true, onClick: () => {} } });
		expect(
			screen.getByRole("button", { name: "Apple, inactive" }),
		).toBeInTheDocument();
	});

	it("[ISSUE-3488-ITEM-31] says nothing more for an entry that is not ignored", () => {
		renderEntry({
			data: { ...APPLE, onClick: () => {} },
			changeState: "added",
		});
		expect(screen.queryByText(/inactive/i)).toBeNull();
		expect(
			screen.getByRole("button", { name: "Apple Added" }),
		).toBeInTheDocument();
		expect(struckThrough(screen.getByText("Apple"))).toBe(false);
	});

	it('[ISSUE-3488-ITEM-31] says ", inactive" before "Removed" for an ignored entry that is removed', () => {
		renderEntry({
			data: { ...APPLE, ignore: true, onClick: () => {} },
			changeState: "removed",
			handleRestore: () => {},
		});
		expect(
			screen.getByRole("button", { name: "Apple, inactive Removed" }),
		).toBeInTheDocument();
		expect(
			screen.getByRole("button", { name: "Restore Apple" }),
		).toBeInTheDocument();
	});

	it("[ISSUE-3488-ITEM-31] still strikes through an ignored entry's label, with or without onClick", () => {
		const { unmount } = renderEntry({ data: { ...APPLE, ignore: true } });
		expect(struckThrough(screen.getByText("Apple"))).toBe(true);
		unmount();
		renderEntry({ data: { ...APPLE, ignore: true, onClick: () => {} } });
		expect(struckThrough(screen.getByText("Apple"))).toBe(true);
	});

	it("[ISSUE-3488-ITEM-31] says that an ignored entry is inactive in the user's language", async () => {
		await act(async () => {
			await ccI18n.changeLanguage("de");
		});
		renderEntry({ data: { ...APPLE, ignore: true } });
		expect(screen.getByRole("listitem")).toHaveTextContent(/^Apple, inaktiv$/);
	});

	it("[ISSUE-3488-ITEM-31] applies classes.ignoredText and the theme's ignoredText styles to the text", () => {
		renderEntry(
			{
				data: { ...APPLE, ignore: true, onClick: () => {} },
				classes: { ignoredText: "custom-ignored-text" },
			},
			createTheme({
				components: {
					CcMultiSelectEntry: {
						styleOverrides: { ignoredText: { display: "none" } },
					},
				},
			}),
		);
		expect(screen.getByText(", inactive")).toHaveClass("custom-ignored-text");
		// display: none takes the text out of the entry's name too
		expect(screen.getByRole("button", { name: "Apple" })).toBeInTheDocument();
	});

	it("[ISSUE-3488-ITEM-31] has the word in every locale, without the separator before it", () => {
		const i18nDir = path.resolve(__dirname, "../../src/assets/i18n");
		const words = Object.fromEntries(
			fs
				.readdirSync(i18nDir, { withFileTypes: true })
				.filter((entry) => entry.isDirectory())
				.map((entry) => {
					const translation = JSON.parse(
						fs.readFileSync(
							path.join(i18nDir, entry.name, "translation.json"),
							"utf8",
						),
					) as { standalone: { selector: { ignored?: string } } };
					return [entry.name, translation.standalone.selector.ignored];
				}),
		);
		expect(Object.keys(words)).toHaveLength(8);
		for (const [locale, word] of Object.entries(words)) {
			// the entry puts ", " before it
			expect(word, locale).toMatch(/^[^\s,](.*\S)?$/);
		}
	});
});
