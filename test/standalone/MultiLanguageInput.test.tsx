import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import React, { useState } from "react";
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	within,
} from "@testing-library/react";
import { ThemeProvider, badgeClasses, createTheme } from "@mui/material";
import {
	computeAccessibleDescription,
	computeAccessibleName,
} from "dom-accessibility-api";
import ccI18n from "../../src/i18n";
import { waitForCcI18n } from "../waitForCcI18n";
import MultiLanguageInput, {
	MultiLanguageInputProps,
	MultiLanguageInputSupportedLanguages,
} from "../../src/standalone/UIKit/InputControls/MultiLanguageInput";

/**
 * MultiLanguageInput: one text per language. Single-line shows the default
 * language's field, and a toggle at its end shows the other languages' fields
 * below it. Multiline shows one textarea, and the language codes after the
 * label switch the language it edits. The default language is the
 * components-care UI language when it is enabled (and ignoreI18nLocale is not
 * set), otherwise enabledLanguages[0]. jsdom's UI language is en-US, so "en".
 */

type Values = MultiLanguageInputProps["values"];

type Lang = MultiLanguageInputSupportedLanguages;

beforeAll(async () => {
	// the language names are a namespace of their own that loads on first use;
	// loading it here keeps the first render of each test from suspending
	await waitForCcI18n(["translation", "languages"]);
});

afterEach(async () => {
	cleanup();
	vi.restoreAllMocks();
	if (ccI18n.language !== "en") {
		await act(async () => {
			await ccI18n.changeLanguage("en");
		});
	}
});

const setLanguage = (lng: string) =>
	act(async () => {
		await ccI18n.changeLanguage(lng);
	});

/** Holds the values the way a form does, so a change shows in the fields */
const Controlled = function Controlled(
	props: Partial<MultiLanguageInputProps> & {
		initial: Values;
		spy?: (next: Values) => void;
	},
) {
	const { initial, spy, ...other } = props;
	const [values, setValues] = useState<Values>(initial);
	return (
		<MultiLanguageInput
			enabledLanguages={["en", "de", "fr"]}
			label="Title"
			name="title"
			{...other}
			values={values}
			onChange={(next) => {
				spy?.(next);
				setValues(next);
			}}
		/>
	);
};

const noop = () => {};

/** the input or textarea of a language, by its name attribute */
const field = (name: string) =>
	document.querySelector<HTMLInputElement & HTMLTextAreaElement>(
		`input[name="${name}"], textarea[name="${name}"]`,
	);

/** the names of the rendered language fields, in DOM order */
const fieldNames = () =>
	Array.from(
		document.querySelectorAll<HTMLInputElement>(
			"input[name]:not([type=hidden]), textarea[name]",
		),
	).map((el) => el.name);

/** the translate toggle: named after its field, or generically without a label */
const toggle = () =>
	screen.getByRole("button", {
		name: /Show translations|Toggle language inputs/,
	});

/**
 * The name of a field whose label reads its language: "Title (German)". jsdom
 * does not blockify the visually hidden (absolutely positioned) language name,
 * so dom-accessibility-api drops the space before it that Chromium keeps.
 */
const labelledName = (label: string, language: string) =>
	new RegExp(`^${label} ?\\(${language}\\)$`);

/** a multiline field's language button */
const labelCode = (lang: Lang) =>
	document.querySelector<HTMLElement>(`button[data-lang="${lang}"]`)!;

const type = (el: Element | null, value: string) =>
	fireEvent.change(el!, { target: { value } });

/** Records the first error a render throws, so a crash fails an assertion */
class Boundary extends React.Component<
	{ children: React.ReactNode },
	{ error: string | null }
> {
	state = { error: null as string | null };
	static getDerivedStateFromError(error: Error) {
		return { error: String(error?.message ?? error) };
	}
	render() {
		return this.state.error ? (
			<div data-testid="crash">{this.state.error}</div>
		) : (
			this.props.children
		);
	}
}

/** Collects errors that escape event handlers (jsdom reports them on window) */
const collectWindowErrors = () => {
	const errors: string[] = [];
	const onError = (event: ErrorEvent) => {
		const error = event.error as Error | undefined;
		errors.push(String(error?.message ?? event.message));
		event.preventDefault();
	};
	window.addEventListener("error", onError);
	return {
		errors,
		stop: () => window.removeEventListener("error", onError),
	};
};

describe("bugs", () => {
	it("[ISSUE-3486-ITEM-1] shows an empty textarea for a language without a value after switching to it, and saves only what is typed there", () => {
		const spy = vi.fn();
		render(
			<Controlled
				initial={{ en: "Hello" }}
				spy={spy}
				label="Desc"
				name="desc"
				multiline
			/>,
		);
		fireEvent.click(labelCode("de"));
		const textarea = field("desc-de")!;
		expect(textarea).toHaveValue("");
		type(textarea, textarea.value + "X");
		expect(spy).toHaveBeenLastCalledWith({ en: "Hello", de: "X" });
	});
	it("[ISSUE-3486-ITEM-1] shows the new default language's value after the UI language changes", async () => {
		render(<Controlled initial={{ en: "Hello" }} />);
		expect(field("title-en")).toHaveValue("Hello");
		await setLanguage("de");
		// the English text now shows below the empty default field (ISSUE-3486-ITEM-18)
		expect(fieldNames()).toEqual(["title-de", "title-en", "title-fr"]);
		expect(field("title-de")).toHaveValue("");
		expect(field("title-en")).toHaveValue("Hello");
	});
	it("[ISSUE-3486-ITEM-1] empties a field when the parent removes its language from values", () => {
		const props = {
			enabledLanguages: ["en", "de"] as Lang[],
			label: "Title",
			name: "title",
			onChange: noop,
		};
		const { rerender } = render(
			<MultiLanguageInput {...props} values={{ en: "Hello", de: "Hallo" }} />,
		);
		fireEvent.click(toggle());
		rerender(<MultiLanguageInput {...props} values={{ de: "Hallo" }} />);
		expect(field("title-en")).toHaveValue("");
		rerender(<MultiLanguageInput {...props} values={{}} />);
		expect(field("title-de")).toHaveValue("");
	});
	it("[ISSUE-3486-ITEM-1] keeps showing the parent's value when the parent does not apply a change", () => {
		render(
			<MultiLanguageInput
				enabledLanguages={["en", "de"]}
				label="Title"
				name="title"
				values={{}}
				onChange={noop}
			/>,
		);
		type(field("title-en"), "b");
		expect(field("title-en")).toHaveValue("");
	});
	it("[ISSUE-3486-ITEM-1] empties a field when the backend sends its language as null", () => {
		const props = {
			enabledLanguages: ["en", "de"] as Lang[],
			label: "Title",
			name: "title",
			onChange: noop,
		};
		const { rerender } = render(
			<MultiLanguageInput {...props} values={{ en: "Hello" }} />,
		);
		rerender(
			<MultiLanguageInput
				{...props}
				values={{ en: null } as unknown as Values}
			/>,
		);
		expect(field("title-en")).toHaveValue("");
	});
	it("[ISSUE-3486-ITEM-2] keeps required on the default field when the default language changes after mount", () => {
		const props = {
			label: "Title",
			name: "title",
			required: true,
			ignoreI18nLocale: true,
			values: { de: "Pumpe" },
			onChange: noop,
		};
		const { rerender } = render(
			<MultiLanguageInput {...props} enabledLanguages={["en", "de"]} />,
		);
		expect(field("title-en")).toBeRequired();
		rerender(<MultiLanguageInput {...props} enabledLanguages={["de", "en"]} />);
		expect(fieldNames()).toEqual(["title-de"]);
		expect(field("title-de")).toBeRequired();
	});
	it("[ISSUE-3486-ITEM-2] edits the default language in a multiline field mounted before its languages arrived", () => {
		const spy = vi.fn();
		const props = {
			label: "Desc",
			name: "desc",
			multiline: true,
			values: {},
			onChange: spy,
		};
		const { rerender } = render(
			<MultiLanguageInput {...props} enabledLanguages={[]} />,
		);
		rerender(<MultiLanguageInput {...props} enabledLanguages={["en", "de"]} />);
		const caught = collectWindowErrors();
		try {
			expect(fieldNames()).toEqual(["desc-en"]);
			type(field("desc-en"), "x");
		} finally {
			caught.stop();
		}
		expect(caught.errors).toEqual([]);
		expect(spy).toHaveBeenLastCalledWith({ en: "x" });
	});
	it("[ISSUE-3486-ITEM-2] falls back to the default language when the active one is no longer enabled", () => {
		const spy = vi.fn();
		const props = {
			label: "Desc",
			name: "desc",
			multiline: true,
			values: { en: "Hello", de: "Hallo" },
			onChange: spy,
		};
		const { rerender } = render(
			<MultiLanguageInput {...props} enabledLanguages={["en", "de"]} />,
		);
		fireEvent.click(labelCode("de"));
		rerender(<MultiLanguageInput {...props} enabledLanguages={["en", "fr"]} />);
		const caught = collectWindowErrors();
		try {
			expect(fieldNames()).toEqual(["desc-en"]);
			expect(field("desc-en")).toHaveValue("Hello");
			type(field("desc-en"), "Hello!");
		} finally {
			caught.stop();
		}
		expect(caught.errors).toEqual([]);
		expect(spy).toHaveBeenLastCalledWith({ en: "Hello!", de: "Hallo" });
	});
	it("[ISSUE-3486-ITEM-2] moves required to the new default field when the UI language changes after mount", async () => {
		render(<Controlled initial={{ en: "Pump", de: "Pumpe" }} required />);
		expect(field("title-en")).toBeRequired();
		await setLanguage("de");
		expect(fieldNames()).toEqual(["title-de"]);
		expect(field("title-de")).toBeRequired();
		// the toggle's name is German now
		fireEvent.click(screen.getByRole("button"));
		expect(fieldNames()).toEqual(["title-de", "title-en", "title-fr"]);
		expect(field("title-en")).not.toBeRequired();
		expect(field("title-fr")).not.toBeRequired();
		// and back, while expanded
		await setLanguage("en");
		expect(fieldNames()).toEqual(["title-en", "title-de", "title-fr"]);
		expect(field("title-en")).toBeRequired();
		expect(field("title-de")).not.toBeRequired();
		fireEvent.click(toggle());
		expect(fieldNames()).toEqual(["title-en"]);
	});
	it("[ISSUE-3486-ITEM-2] shows the new default language in a multiline field when the UI language changes before a code was clicked", async () => {
		render(
			<Controlled
				initial={{ en: "Hello", de: "Hallo" }}
				label="Desc"
				name="desc"
				multiline
				required
			/>,
		);
		expect(field("desc-en")).toHaveValue("Hello");
		await setLanguage("de");
		expect(fieldNames()).toEqual(["desc-de"]);
		expect(field("desc-de")).toHaveValue("Hallo");
		expect(field("desc-de")).toBeRequired();
		// the active language's button is pressed
		expect(labelCode("de")).toHaveAttribute("aria-pressed", "true");
		expect(labelCode("en")).toHaveAttribute("aria-pressed", "false");
	});
	it("[ISSUE-3486-ITEM-2] keeps a clicked language in a multiline field when the default language changes", async () => {
		render(
			<Controlled
				initial={{ en: "Hello", de: "Hallo", fr: "Bonjour" }}
				label="Desc"
				name="desc"
				multiline
			/>,
		);
		fireEvent.click(labelCode("fr"));
		await setLanguage("de");
		expect(fieldNames()).toEqual(["desc-fr"]);
		expect(field("desc-fr")).toHaveValue("Bonjour");
	});

	it("[ISSUE-3486-ITEM-3] raises no error when typing while no language is enabled", () => {
		const caught = collectWindowErrors();
		try {
			render(
				<MultiLanguageInput
					enabledLanguages={[]}
					label="Title"
					name="title"
					values={{}}
					onChange={noop}
				/>,
			);
			// the field may be hidden or disabled; if it can be typed in, typing must not throw
			const input = document.querySelector<HTMLInputElement>(
				"input[name]:not(:disabled)",
			);
			if (input) type(input, "x");
		} finally {
			caught.stop();
		}
		expect(caught.errors).toEqual([]);
	});

	it("[ISSUE-3486-ITEM-3] renders one field per language when enabledLanguages repeats one", () => {
		const consoleError = vi
			.spyOn(console, "error")
			.mockImplementation(() => {});
		render(
			<MultiLanguageInput
				enabledLanguages={["en", "de", "de"]}
				label="Title"
				name="title"
				values={{}}
				onChange={noop}
			/>,
		);
		fireEvent.click(toggle());
		expect(fieldNames()).toEqual(["title-en", "title-de"]);
		expect(
			consoleError.mock.calls.filter((call) =>
				/same key/.test(call.map(String).join(" ")),
			),
		).toEqual([]);
	});
	it("[ISSUE-3486-ITEM-3] shows the field disabled with its label while no language is enabled, and editable once the languages arrive", () => {
		const spy = vi.fn();
		const props = {
			label: "Title",
			name: "title",
			required: true,
			values: {},
			onChange: spy,
		};
		const { rerender } = render(
			<MultiLanguageInput {...props} enabledLanguages={[]} />,
		);
		const input = screen.getByRole("textbox", { name: "Title" });
		expect(input).toBeDisabled();
		expect(input).toBeRequired();
		expect(fieldNames()).toEqual([]);
		// no translate button: there is nothing to translate into
		expect(screen.queryAllByRole("button")).toEqual([]);
		rerender(<MultiLanguageInput {...props} enabledLanguages={["en", "de"]} />);
		expect(fieldNames()).toEqual(["title-en"]);
		expect(field("title-en")).toBeEnabled();
		expect(field("title-en")).toBeRequired();
		type(field("title-en"), "Pump");
		expect(spy).toHaveBeenLastCalledWith({ en: "Pump" });
		expect(toggle()).toBeInTheDocument();
	});
	it("[ISSUE-3486-ITEM-3] shows a multiline field disabled and without language buttons while no language is enabled", () => {
		render(
			<MultiLanguageInput
				enabledLanguages={[]}
				label="Desc"
				name="desc"
				multiline
				values={{}}
				onChange={noop}
			/>,
		);
		expect(screen.getByRole("textbox", { name: "Desc" })).toBeDisabled();
		expect(screen.queryAllByRole("button")).toEqual([]);
	});
	it("[ISSUE-3486-ITEM-3] shows one multiline language button per language when enabledLanguages repeats one", () => {
		render(
			<MultiLanguageInput
				enabledLanguages={["en", "de", "de"]}
				label="Desc"
				name="desc"
				multiline
				values={{}}
				onChange={noop}
			/>,
		);
		expect(
			Array.from(
				document.querySelectorAll<HTMLElement>("button[data-lang]"),
				(button) => button.dataset.lang,
			),
		).toEqual(["en", "de"]);
	});

	it("[ISSUE-3486-ITEM-5] passes slotProps.htmlInput, slotProps.input and slotProps.formHelperText on to the fields", () => {
		render(
			<MultiLanguageInput
				enabledLanguages={["en", "de"]}
				label="Title"
				name="title"
				helperText="Hint"
				values={{}}
				onChange={noop}
				slotProps={{
					htmlInput: { maxLength: 5, "data-x": "1" },
					input: { readOnly: true },
					formHelperText: { "data-h": "1" } as object,
				}}
			/>,
		);
		const input = field("title-en")!;
		expect(input.maxLength).toBe(5);
		expect(input).toHaveAttribute("data-x", "1");
		expect(input).toHaveAttribute("readonly");
		expect(screen.getByText("Hint")).toHaveAttribute("data-h", "1");
		// the built-in adornments stay
		expect(toggle()).toBeInTheDocument();
	});

	it("[ISSUE-3486-ITEM-5] passes slotProps to the other languages' fields too, which keep their names", () => {
		render(
			<MultiLanguageInput
				enabledLanguages={["en", "de"]}
				label="Title"
				name="title"
				values={{}}
				onChange={noop}
				slotProps={{
					htmlInput: { maxLength: 5, "aria-label": "Caption" },
					input: { readOnly: true },
				}}
			/>,
		);
		fireEvent.click(toggle());
		const german = field("title-de")!;
		expect(german.maxLength).toBe(5);
		expect(german).toHaveAttribute("readonly");
		// a field named after its language keeps that name; the labelled field
		// takes the aria-label, as MUI's TextField does
		expect(german).toHaveAccessibleName(labelledName("Title", "German"));
		expect(field("title-en")).toHaveAccessibleName("Caption");
		// the language code stays in front of the field
		const code = within(
			german.closest<HTMLElement>(".MuiInputBase-root")!,
		).getByText("de");
		expect(
			code.compareDocumentPosition(german) & Node.DOCUMENT_POSITION_FOLLOWING,
		).toBeTruthy();
	});

	it("[ISSUE-3486-ITEM-5] calls slotProps given as functions", () => {
		const { container } = render(
			<MultiLanguageInput
				enabledLanguages={["en", "de"]}
				label="Title"
				name="title"
				helperText="Hint"
				values={{}}
				onChange={noop}
				slotProps={{
					root: () => ({ "data-r": "1" }) as object,
					inputLabel: () => ({ "data-l": "1" }) as object,
					htmlInput: () => ({ "data-x": "1" }),
					input: () => ({ readOnly: true }),
					formHelperText: () => ({ "data-h": "1" }) as object,
				}}
			/>,
		);
		const input = field("title-en")!;
		expect(input).toHaveAttribute("data-x", "1");
		expect(input).toHaveAttribute("readonly");
		expect(container.querySelector("label")).toHaveAttribute("data-l", "1");
		expect(screen.getByText("Hint")).toHaveAttribute("data-h", "1");
		expect(input.closest(".MuiFormControl-root")).toHaveAttribute(
			"data-r",
			"1",
		);
		expect(toggle()).toBeInTheDocument();
	});

	it("[ISSUE-3486-ITEM-5] shows the caller's adornments next to the language code and the translate button", () => {
		render(
			<MultiLanguageInput
				enabledLanguages={["en", "de"]}
				label="Title"
				name="title"
				values={{}}
				onChange={noop}
				slotProps={{
					input: {
						startAdornment: <span data-testid="start">S</span>,
						endAdornment: <span data-testid="end">E</span>,
					},
				}}
			/>,
		);
		const root = field("title-en")!.closest<HTMLElement>(".MuiInputBase-root")!;
		const start = within(root).getByTestId("start");
		const end = within(root).getByTestId("end");
		const code = within(root).getByText("en");
		// the language code, the caller's start, the input, the caller's end, the toggle
		const order = [code, start, field("title-en")!, end, toggle()];
		order.slice(1).forEach((el, i) => {
			expect(
				order[i].compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING,
			).toBeTruthy();
		});
	});

	it("[ISSUE-3486-ITEM-5] keeps a multiline field's label shrunk with slotProps.inputLabel set", () => {
		const { container } = render(
			<MultiLanguageInput
				enabledLanguages={["en", "de"]}
				label="Desc"
				name="desc"
				multiline
				values={{}}
				onChange={noop}
				slotProps={{ inputLabel: () => ({ "data-l": "1" }) as object }}
			/>,
		);
		const labelEl = container.querySelector("label")!;
		expect(labelEl).toHaveAttribute("data-l", "1");
		expect(labelEl).toHaveAttribute("data-shrink", "true");
	});

	it("[ISSUE-3486-ITEM-6] keeps ids unique and shows the helper text once when the languages are expanded", () => {
		const { container } = render(
			<MultiLanguageInput
				enabledLanguages={["en", "de", "fr"]}
				label="Title"
				name="title"
				id="title"
				helperText="Max 20 chars"
				values={{}}
				onChange={noop}
			/>,
		);
		fireEvent.click(toggle());
		const ids = Array.from(container.querySelectorAll("[id]")).map(
			(el) => el.id,
		);
		expect(ids).toEqual(Array.from(new Set(ids)));
		expect(screen.getAllByText("Max 20 chars")).toHaveLength(1);
	});

	it("[ISSUE-3486-ITEM-6] gives the default language's input the id, and the other languages' inputs the id followed by their language", () => {
		const { container, rerender } = render(
			<MultiLanguageInput
				enabledLanguages={["en", "de", "fr"]}
				label="Title"
				name="title"
				id="title"
				values={{}}
				onChange={noop}
			/>,
		);
		fireEvent.click(toggle());
		expect(field("title-en")).toHaveAttribute("id", "title");
		expect(field("title-de")).toHaveAttribute("id", "title-de");
		expect(field("title-fr")).toHaveAttribute("id", "title-fr");
		// the label is the default language's field's alone
		expect(container.querySelector("label")).toHaveAttribute("for", "title");
		// the id moves with the default language
		rerender(
			<MultiLanguageInput
				enabledLanguages={["en", "de", "fr"]}
				defaultLanguage="de"
				label="Title"
				name="title"
				id="title"
				values={{}}
				onChange={noop}
			/>,
		);
		expect(field("title-de")).toHaveAttribute("id", "title");
		expect(field("title-en")).toHaveAttribute("id", "title-en");
	});

	it("[ISSUE-3486-ITEM-6] shows the helper text under the last field shown, and describes every field with it", () => {
		render(
			<MultiLanguageInput
				enabledLanguages={["en", "de", "fr"]}
				label="Title"
				name="title"
				id="title"
				helperText="Max 20 chars"
				values={{}}
				onChange={noop}
			/>,
		);
		const helper = () => screen.getByText("Max 20 chars");
		const formControl = (name: string) =>
			field(name)!.closest<HTMLElement>(".MuiFormControl-root");
		expect(formControl("title-en")).toContainElement(helper());
		expect(field("title-en")).toHaveAccessibleDescription("Max 20 chars");
		fireEvent.click(toggle());
		expect(screen.getAllByText("Max 20 chars")).toHaveLength(1);
		expect(formControl("title-fr")).toContainElement(helper());
		expect(helper()).toHaveAttribute("id", "title-helper-text");
		for (const name of ["title-en", "title-de", "title-fr"]) {
			expect(field(name)).toHaveAccessibleDescription("Max 20 chars");
		}
		// collapsed again, it is back under the default language's field
		fireEvent.click(toggle());
		expect(formControl("title-en")).toContainElement(helper());
		expect(field("title-en")).toHaveAccessibleDescription("Max 20 chars");
	});

	it("[ISSUE-3486-ITEM-6] keeps ids unique and every field described by the helper text without an id", () => {
		// two fields without an id on one form
		const { container } = render(
			<>
				<MultiLanguageInput
					enabledLanguages={["en", "de", "fr"]}
					label="Title"
					name="title"
					helperText="Max 20 chars"
					values={{}}
					onChange={noop}
				/>
				<MultiLanguageInput
					enabledLanguages={["en", "de", "fr"]}
					label="Subtitle"
					name="subtitle"
					helperText="Max 40 chars"
					values={{}}
					onChange={noop}
				/>
			</>,
		);
		for (const button of screen.getAllByRole("button", {
			name: /Show translations/,
		})) {
			fireEvent.click(button);
		}
		const ids = Array.from(container.querySelectorAll("[id]")).map(
			(el) => el.id,
		);
		expect(ids).toEqual(Array.from(new Set(ids)));
		expect(screen.getAllByText("Max 20 chars")).toHaveLength(1);
		for (const lang of ["en", "de", "fr"]) {
			expect(field(`title-${lang}`)).toHaveAccessibleDescription(
				"Max 20 chars",
			);
			expect(field(`subtitle-${lang}`)).toHaveAccessibleDescription(
				"Max 40 chars",
			);
		}
	});

	it("[ISSUE-3486-ITEM-6] describes the fields with the helper text first, then with an aria-describedby given in slotProps.htmlInput", () => {
		const languages: Lang[] = ["en", "de", "fr"];
		const Field = (props: { helperText?: string }) => (
			<>
				<span id="extra">Extra</span>
				<MultiLanguageInput
					enabledLanguages={languages}
					label="Title"
					name="title"
					id="title"
					helperText={props.helperText}
					values={{}}
					onChange={noop}
					slotProps={{ htmlInput: { "aria-describedby": "extra" } }}
				/>
			</>
		);
		const { rerender } = render(<Field helperText="Hint" />);
		fireEvent.click(toggle());
		for (const lang of languages) {
			expect(field(`title-${lang}`)).toHaveAttribute(
				"aria-describedby",
				"title-helper-text extra",
			);
			expect(field(`title-${lang}`)).toHaveAccessibleDescription("Hint Extra");
		}
		// without a helper text, the given ids alone
		rerender(<Field />);
		for (const lang of languages) {
			expect(field(`title-${lang}`)).toHaveAttribute(
				"aria-describedby",
				"extra",
			);
		}
	});

	it("[ISSUE-3486-ITEM-6] makes ids given in slotProps unique per language field, and keeps the helper text's", () => {
		const { container, rerender } = render(
			<MultiLanguageInput
				enabledLanguages={["en", "de", "fr"]}
				label="Title"
				name="title"
				helperText="Hint"
				values={{}}
				onChange={noop}
				slotProps={{
					root: { id: "root" } as object,
					input: () => ({ id: "input" }),
					formHelperText: () => ({ id: "hint" }) as object,
				}}
			/>,
		);
		fireEvent.click(toggle());
		expect(field("title-en")).toHaveAttribute("id", "input");
		expect(field("title-de")).toHaveAttribute("id", "input-de");
		expect(field("title-fr")).toHaveAttribute("id", "input-fr");
		expect(
			Array.from(container.querySelectorAll(".MuiFormControl-root")).map(
				(el) => el.id,
			),
		).toEqual(["root", "root-de", "root-fr"]);
		// the helper text is shown once, with its id, and describes every field
		expect(screen.getByText("Hint")).toHaveAttribute("id", "hint");
		for (const name of ["title-en", "title-de", "title-fr"]) {
			expect(field(name)).toHaveAttribute("aria-describedby", "hint");
		}
		rerender(
			<MultiLanguageInput
				enabledLanguages={["en", "de", "fr"]}
				label="Title"
				name="title"
				values={{}}
				onChange={noop}
				slotProps={{ htmlInput: { id: "html" } }}
			/>,
		);
		expect(field("title-en")).toHaveAttribute("id", "html");
		expect(field("title-de")).toHaveAttribute("id", "html-de");
		expect(field("title-fr")).toHaveAttribute("id", "html-fr");
	});

	it("[ISSUE-3486-ITEM-6] points inputRef at the default language's input, while the other languages are shown and after they are hidden again", () => {
		const ref = React.createRef<HTMLInputElement>();
		render(
			<MultiLanguageInput
				enabledLanguages={["en", "de", "fr"]}
				label="Title"
				name="title"
				values={{}}
				onChange={noop}
				inputRef={ref}
			/>,
		);
		expect(ref.current).toBe(field("title-en"));
		fireEvent.click(toggle());
		expect(ref.current).toBe(field("title-en"));
		fireEvent.click(toggle());
		expect(ref.current).toBe(field("title-en"));
	});

	it("[ISSUE-3486-ITEM-6] keeps the id, the helper text and inputRef on the multiline textarea, whichever language it edits", () => {
		const ref = React.createRef<HTMLTextAreaElement>();
		render(
			<MultiLanguageInput
				enabledLanguages={["en", "de", "fr"]}
				label="Description"
				name="desc"
				id="desc"
				helperText="Hint"
				multiline
				values={{}}
				onChange={noop}
				inputRef={ref}
			/>,
		);
		fireEvent.click(labelCode("de"));
		const textarea = field("desc-de")!;
		expect(textarea.tagName).toBe("TEXTAREA");
		expect(textarea).toHaveAttribute("id", "desc");
		expect(ref.current).toBe(textarea);
		expect(screen.getAllByText("Hint")).toHaveLength(1);
		expect(textarea).toHaveAccessibleDescription("Hint");
	});

	it("[ISSUE-3486-ITEM-7] renders single-line and multiline fields with function styleOverrides for every slot, and passes none of them an ownerState", () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		// MUI calls every function of styleOverrides while it styles each slot:
		// what a function reads has to be there for all of them
		const ownerStates: unknown[] = [];
		const record = (props: object) => {
			ownerStates.push((props as { ownerState?: unknown }).ownerState);
			return {};
		};
		const theme = createTheme({
			components: {
				CcMultiLanguageInput: {
					styleOverrides: {
						languageSwitcher: record,
						languageLabel: record,
						languageLabelInputAdornment: record,
					},
				},
			},
		});
		render(
			<ThemeProvider theme={theme}>
				<Boundary>
					<MultiLanguageInput
						enabledLanguages={["en", "de"]}
						label="Title"
						name="title"
						values={{}}
						onChange={noop}
					/>
					<MultiLanguageInput
						enabledLanguages={["en", "de"]}
						label="Description"
						name="desc"
						multiline
						values={{}}
						onChange={noop}
					/>
				</Boundary>
			</ThemeProvider>,
		);
		expect(screen.queryByTestId("crash")).toBeNull();
		expect(field("title-en")).toBeInTheDocument();
		expect(labelCode("de")).toBeInTheDocument();
		expect(ownerStates).not.toHaveLength(0);
		expect(ownerStates).toEqual(ownerStates.map(() => undefined));
	});

	it("[ISSUE-3486-ITEM-7] styles the pressed language button from a languageLabel override through its Mui-selected class", () => {
		const theme = createTheme({
			components: {
				CcMultiLanguageInput: {
					styleOverrides: {
						languageLabel: ({ theme: t }) => ({
							color: "rgb(0, 0, 255)",
							paddingInline: t.spacing(2),
							"&.Mui-selected": { color: "rgb(255, 0, 0)" },
						}),
					},
				},
			},
		});
		render(
			<ThemeProvider theme={theme}>
				<Boundary>
					<MultiLanguageInput
						enabledLanguages={["en", "de"]}
						label="Title"
						name="title"
						values={{}}
						onChange={noop}
					/>
					<MultiLanguageInput
						enabledLanguages={["en", "de"]}
						label="Description"
						name="desc"
						multiline
						values={{}}
						onChange={noop}
					/>
				</Boundary>
			</ThemeProvider>,
		);
		expect(screen.queryByTestId("crash")).toBeNull();
		expect(field("title-en")).toBeInTheDocument();
		expect(getComputedStyle(labelCode("en")).color).toBe("rgb(255, 0, 0)");
		expect(getComputedStyle(labelCode("de")).color).toBe("rgb(0, 0, 255)");
		expect(getComputedStyle(labelCode("de")).paddingInline).toBe("16px");
		fireEvent.click(labelCode("de"));
		expect(getComputedStyle(labelCode("en")).color).toBe("rgb(0, 0, 255)");
		expect(getComputedStyle(labelCode("de")).color).toBe("rgb(255, 0, 0)");
	});

	it("[ISSUE-3486-ITEM-7] types function styleOverrides without an ownerState, which no slot receives", () => {
		const theme = createTheme({
			components: {
				CcMultiLanguageInput: {
					styleOverrides: {
						// @ts-expect-error no slot of MultiLanguageInput receives an ownerState; the pressed language button has the class Mui-selected
						languageLabel: ({ ownerState }) => ({
							color: ownerState ? "red" : "blue",
						}),
					},
				},
			},
		});
		expect(
			theme.components?.CcMultiLanguageInput?.styleOverrides?.languageLabel,
		).toEqual(expect.any(Function));
	});

	it("[ISSUE-3486-ITEM-9] exposes the multiline language codes as focusable controls with the active one marked", () => {
		render(
			<MultiLanguageInput
				enabledLanguages={["en", "de"]}
				label="Desc"
				name="desc"
				multiline
				variant="standard"
				values={{}}
				onChange={noop}
			/>,
		);
		const control = (name: RegExp) =>
			screen.queryByRole("tab", { name }) ??
			screen.queryByRole("radio", { name }) ??
			screen.queryByRole("button", { name });
		const isOn = (el: HTMLElement | null) =>
			[
				el?.getAttribute("aria-selected"),
				el?.getAttribute("aria-pressed"),
				el?.getAttribute("aria-checked"),
			].includes("true");
		const en = control(/English/);
		const de = control(/German/);
		expect(en, "a control for English").not.toBeNull();
		expect(de, "a control for German").not.toBeNull();
		expect(isOn(en)).toBe(true);
		expect(isOn(de)).toBe(false);
		fireEvent.click(de!);
		expect(isOn(control(/German/))).toBe(true);
	});

	it("[ISSUE-3486-ITEM-9] names the multiline textarea with the language it edits", () => {
		render(
			<MultiLanguageInput
				enabledLanguages={["en", "de"]}
				label="Desc"
				name="desc"
				multiline
				variant="standard"
				values={{}}
				onChange={noop}
			/>,
		);
		// jest-dom's matcher: dom-accessibility-api's types do not resolve here
		const textarea = () => document.querySelector("textarea[name]")!;
		expect(textarea()).toHaveAccessibleName(/English/);
		expect(textarea()).not.toHaveAccessibleName(/German/);
		fireEvent.click(labelCode("de"));
		expect(textarea()).toHaveAccessibleName(/German/);
		expect(textarea()).not.toHaveAccessibleName(/English/);
	});

	it("[ISSUE-3486-ITEM-9] groups the language buttons under the field's label, and keeps them usable while the field is disabled", async () => {
		render(
			<Controlled
				initial={{ en: "Hello", de: "Hallo" }}
				label="Desc"
				name="desc"
				multiline
				disabled
			/>,
		);
		const group = screen.getByRole("group", { name: "Language of Desc" });
		const buttons = within(group).getAllByRole("button");
		expect(buttons.map((button) => button.textContent)).toEqual([
			"en",
			"de",
			"fr",
		]);
		for (const button of buttons) expect(button).toBeEnabled();
		fireEvent.click(labelCode("de"));
		expect(field("desc-de")).toHaveValue("Hallo");
		expect(field("desc-de")).toBeDisabled();
		expect(labelCode("de")).toHaveAttribute("aria-pressed", "true");
		await setLanguage("de");
		expect(
			screen.getByRole("group", { name: "Sprache für Desc" }),
		).toBeInTheDocument();
	});

	it("[ISSUE-3486-ITEM-10] names every language field with the label and its language", () => {
		render(
			<MultiLanguageInput
				enabledLanguages={["en", "de", "fr"]}
				label="Title"
				name="title"
				variant="standard"
				values={{}}
				onChange={noop}
			/>,
		);
		fireEvent.click(toggle());
		const names = ["en", "de", "fr"].map((lang) =>
			computeAccessibleName(field(`title-${lang}`)!),
		);
		expect(names[0]).toMatch(/Title.*English|English.*Title/);
		expect(names[1]).toMatch(/Title.*German|German.*Title/);
		expect(names[2]).toMatch(/Title.*French|French.*Title/);
	});

	it("[ISSUE-3486-ITEM-10] names the fields in the UI language rather than after the placeholder", async () => {
		render(
			<Controlled
				initial={{}}
				placeholder="Enter a title"
				variant="standard"
			/>,
		);
		fireEvent.click(toggle());
		expect(field("title-en")).toHaveAccessibleName(
			labelledName("Title", "English"),
		);
		expect(field("title-de")).toHaveAccessibleName("Title (German)");
		expect(field("title-fr")).toHaveAccessibleName("Title (French)");
		// the UI language makes German the default language, and names the languages
		await setLanguage("de");
		expect(fieldNames()).toEqual(["title-de", "title-en", "title-fr"]);
		expect(field("title-de")).toHaveAccessibleName(
			labelledName("Title", "Deutsch"),
		);
		expect(field("title-en")).toHaveAccessibleName("Title (Englisch)");
		expect(field("title-fr")).toHaveAccessibleName("Title (Französisch)");
	});

	it("[ISSUE-3486-ITEM-10] names the fields after their language alone when there is no label", () => {
		render(
			<Controlled
				initial={{}}
				label={undefined}
				placeholder="Enter a title"
				variant="standard"
			/>,
		);
		fireEvent.click(toggle());
		expect(field("title-en")).toHaveAccessibleName("English");
		expect(field("title-de")).toHaveAccessibleName("German");
		expect(field("title-fr")).toHaveAccessibleName("French");
		cleanup();
		render(<Controlled initial={{}} label={undefined} name="desc" multiline />);
		expect(field("desc-en")).toHaveAccessibleName("English");
		fireEvent.click(labelCode("de"));
		expect(field("desc-de")).toHaveAccessibleName("German");
	});

	it("[ISSUE-3486-ITEM-10] puts the language fields in a group named by the label", () => {
		render(<Controlled initial={{}} variant="standard" />);
		const group = screen.getByRole("group", { name: "Title" });
		expect(group).toContainElement(field("title-en"));
		expect(group).toContainElement(toggle());
		fireEvent.click(toggle());
		expect(group).toContainElement(field("title-de"));
		expect(group).toContainElement(field("title-fr"));
	});

	it("[ISSUE-3486-ITEM-10] puts a multiline field and its language buttons in a group named by the label", () => {
		render(<Controlled initial={{}} label="Desc" name="desc" multiline />);
		const group = screen.getByRole("group", { name: "Desc" });
		expect(group).toContainElement(field("desc-en"));
		expect(group).toContainElement(
			screen.getByRole("group", { name: "Language of Desc" }),
		);
	});

	it("[ISSUE-3486-ITEM-11] tells whether the other languages are shown, and which fields it controls", () => {
		render(
			<MultiLanguageInput
				enabledLanguages={["en", "de"]}
				label="Title"
				name="title"
				values={{}}
				onChange={noop}
			/>,
		);
		const button = screen.getByRole("button");
		expect(button).toHaveAttribute("aria-expanded", "false");
		fireEvent.click(button);
		expect(button).toHaveAttribute("aria-expanded", "true");
		const controls = button.getAttribute("aria-controls");
		expect(controls).toBeTruthy();
		expect(document.getElementById(controls!)).toContainElement(
			field("title-de"),
		);
	});

	it("[ISSUE-3486-ITEM-11] names each toggle after its field", () => {
		render(
			<>
				<MultiLanguageInput
					enabledLanguages={["en", "de"]}
					label="Title"
					name="title"
					values={{}}
					onChange={noop}
				/>
				<MultiLanguageInput
					enabledLanguages={["en", "de"]}
					label="Description"
					name="description"
					values={{}}
					onChange={noop}
				/>
			</>,
		);
		const [first, second] = screen
			.getAllByRole("button")
			.map((button) => computeAccessibleName(button));
		expect(first).toMatch(/Title/);
		expect(second).toMatch(/Description/);
	});

	it("[ISSUE-3486-ITEM-11] shows the toggle's name as its tooltip", async () => {
		render(
			<MultiLanguageInput
				enabledLanguages={["en", "de"]}
				label="Title"
				name="title"
				values={{}}
				onChange={noop}
			/>,
		);
		fireEvent.mouseOver(screen.getByRole("button"));
		const tooltip = await screen.findByRole("tooltip");
		expect(tooltip).toHaveTextContent("Show translations of Title");
	});

	it("[ISSUE-3486-ITEM-11] names the toggle in the UI language", async () => {
		render(
			<MultiLanguageInput
				enabledLanguages={["en", "de"]}
				label="Title"
				name="title"
				values={{}}
				onChange={noop}
			/>,
		);
		expect(screen.getByRole("button")).toHaveAccessibleName(
			"Show translations of Title",
		);
		await setLanguage("de");
		expect(screen.getByRole("button")).toHaveAccessibleName(
			"Übersetzungen für Title anzeigen",
		);
	});

	it("[ISSUE-3486-ITEM-13] says in text, not only by colour, that translations are missing, also while expanded", () => {
		const props = {
			enabledLanguages: ["en", "de"] as Lang[],
			label: "Title",
			onChange: noop,
		};
		render(
			<>
				<MultiLanguageInput
					{...props}
					name="complete"
					values={{ en: "a", de: "b" }}
				/>
				<MultiLanguageInput {...props} name="incomplete" values={{ en: "a" }} />
			</>,
		);
		const text = (button: HTMLElement) =>
			`${computeAccessibleName(button)} | ${computeAccessibleDescription(button)}`;
		const [complete, incomplete] = screen.getAllByRole("button");
		expect(text(incomplete)).not.toBe(text(complete));
		fireEvent.click(complete);
		fireEvent.click(incomplete);
		expect(text(incomplete)).not.toBe(text(complete));
	});

	it("[ISSUE-3486-ITEM-13] names the languages without text in the toggle's description until they are filled, also while expanded", () => {
		render(<Controlled initial={{}} />);
		expect(toggle()).toHaveAccessibleDescription(
			"Missing translations: English, German, French",
		);
		type(field("title-en"), "Pump");
		expect(toggle()).toHaveAccessibleDescription(
			"Missing translations: German, French",
		);
		fireEvent.click(toggle());
		expect(toggle()).toHaveAccessibleDescription(
			"Missing translations: German, French",
		);
		type(field("title-de"), "Pumpe");
		expect(toggle()).toHaveAccessibleDescription(
			"Missing translations: French",
		);
		// whitespace is no text
		type(field("title-fr"), "  ");
		expect(toggle()).toHaveAccessibleDescription(
			"Missing translations: French",
		);
		type(field("title-fr"), "Pompe");
		expect(toggle()).not.toHaveAttribute("aria-describedby");
		expect(toggle()).toHaveAccessibleDescription("");
	});

	it("[ISSUE-3486-ITEM-13] marks the toggle with a dot while a language has no text, also while expanded", () => {
		render(<Controlled initial={{ en: "Pump" }} />);
		const dot = () => toggle().querySelector(`.${badgeClasses.dot}`);
		expect(dot()).not.toHaveClass(badgeClasses.invisible);
		fireEvent.click(toggle());
		expect(toggle()).toHaveAttribute("aria-expanded", "true");
		expect(dot()).not.toHaveClass(badgeClasses.invisible);
		type(field("title-de"), "Pumpe");
		expect(dot()).not.toHaveClass(badgeClasses.invisible);
		type(field("title-fr"), "Pompe");
		expect(dot()).toHaveClass(badgeClasses.invisible);
	});

	it("[ISSUE-3486-ITEM-13] names the missing languages in the UI language", async () => {
		render(
			<MultiLanguageInput
				enabledLanguages={["en", "de", "fr"]}
				defaultLanguage="en"
				label="Title"
				name="title"
				values={{ en: "Pump" }}
				onChange={noop}
			/>,
		);
		await setLanguage("de");
		expect(screen.getByRole("button")).toHaveAccessibleDescription(
			"Fehlende Übersetzungen: Deutsch, Französisch",
		);
	});

	it("[ISSUE-3486-ITEM-13] shows the missing languages in the toggle's tooltip, which leaves the toggle's name and description as they are", async () => {
		const props = {
			enabledLanguages: ["en", "de", "fr"] as Lang[],
			label: "Title",
			name: "title",
			onChange: noop,
		};
		const { rerender } = render(
			<MultiLanguageInput {...props} values={{ en: "Pump" }} />,
		);
		fireEvent.mouseOver(toggle());
		const tooltip = await screen.findByRole("tooltip");
		expect(tooltip).toHaveTextContent(
			/^Show translations of Title\s*Missing translations: German, French$/,
		);
		expect(toggle()).toHaveAccessibleName("Show translations of Title");
		expect(toggle()).toHaveAccessibleDescription(
			"Missing translations: German, French",
		);
		// every language filled: the tooltip shows the name only and describes nothing
		rerender(
			<MultiLanguageInput
				{...props}
				values={{ en: "Pump", de: "Pumpe", fr: "Pompe" }}
			/>,
		);
		expect(screen.getByRole("tooltip")).toHaveTextContent(
			/^Show translations of Title$/,
		);
		expect(toggle()).toHaveAccessibleName("Show translations of Title");
		expect(toggle()).not.toHaveAttribute("aria-describedby");
	});

	it.each<[string, Partial<MultiLanguageInputProps>]>([
		["disabled", { disabled: true }],
		["with disableIncompleteMarker", { disableIncompleteMarker: true }],
	])(
		"[ISSUE-3486-ITEM-13] shows no marker for missing translations while %s",
		async (_name, props) => {
			render(
				<MultiLanguageInput
					enabledLanguages={["en", "de", "fr"]}
					label="Title"
					name="title"
					values={{ en: "Pump" }}
					onChange={noop}
					{...props}
				/>,
			);
			expect(toggle()).not.toHaveAttribute("aria-describedby");
			expect(toggle().querySelector(`.${badgeClasses.dot}`)).toHaveClass(
				badgeClasses.invisible,
			);
			fireEvent.mouseOver(toggle());
			expect(await screen.findByRole("tooltip")).toHaveTextContent(
				/^Show translations of Title$/,
			);
		},
	);

	it("[ISSUE-3486-ITEM-14] puts no aria-label on an element without a role", () => {
		const { container } = render(
			<>
				<MultiLanguageInput
					enabledLanguages={["en", "de"]}
					label="Title"
					name="title"
					variant="standard"
					values={{}}
					onChange={noop}
				/>
				<MultiLanguageInput
					enabledLanguages={["en", "de"]}
					label="Desc"
					name="desc"
					multiline
					variant="standard"
					values={{}}
					onChange={noop}
				/>
			</>,
		);
		fireEvent.click(toggle());
		const generic = Array.from(
			container.querySelectorAll<HTMLElement>("[aria-label]"),
		)
			.filter((el) => !el.closest('[aria-hidden="true"]'))
			.filter(
				(el) =>
					["SPAN", "DIV", "P"].includes(el.tagName) && !el.hasAttribute("role"),
			)
			.map((el) => `${el.tagName} "${el.getAttribute("aria-label")}"`);
		expect(generic).toEqual([]);
	});

	it("[ISSUE-3486-ITEM-14] hides the single-line language codes from assistive technology, which reads the language in the field's name", async () => {
		render(<Controlled initial={{}} />);
		fireEvent.click(toggle());
		const code = (lang: Lang) =>
			within(
				field(`title-${lang}`)!.closest<HTMLElement>(".MuiInputBase-root")!,
			).getByText(lang);
		for (const lang of ["en", "de", "fr"] as Lang[]) {
			expect(code(lang).closest('[aria-hidden="true"]'), lang).not.toBeNull();
			expect(code(lang), lang).not.toHaveAttribute("aria-label");
		}
		expect(field("title-en")).toHaveAccessibleName(
			labelledName("Title", "English"),
		);
		expect(field("title-de")).toHaveAccessibleName("Title (German)");
		// also while the code's tooltip is open
		fireEvent.mouseOver(code("de"));
		expect(await screen.findByRole("tooltip")).toHaveTextContent(
			"German Deutsch",
		);
		expect(code("de").closest('[aria-hidden="true"]')).not.toBeNull();
		expect(code("de")).not.toHaveAttribute("aria-label");
		expect(field("title-de")).toHaveAccessibleName("Title (German)");
	});

	it.each<{ ui: string; lang: Lang; tooltip: string }>([
		{ ui: "en", lang: "en", tooltip: "English" },
		{ ui: "en", lang: "de", tooltip: "German Deutsch" },
		{ ui: "en", lang: "fr", tooltip: "French français" },
		{ ui: "de", lang: "de", tooltip: "Deutsch" },
		{ ui: "de", lang: "en", tooltip: "Englisch English" },
	])(
		"[ISSUE-3486-ITEM-14] UI $ui: the $lang code's tooltip names the language ($tooltip)",
		async ({ ui, lang, tooltip }) => {
			await setLanguage(ui);
			render(
				<MultiLanguageInput
					enabledLanguages={["en", "de", "fr"]}
					label="Title"
					name="title"
					values={{}}
					onChange={noop}
				/>,
			);
			fireEvent.click(screen.getByRole("button"));
			const code = within(
				field(`title-${lang}`)!.closest<HTMLElement>(".MuiInputBase-root")!,
			).getByText(lang);
			fireEvent.mouseOver(code);
			expect((await screen.findByRole("tooltip")).textContent).toBe(tooltip);
		},
	);

	it.each<{ ui: string; lang: Lang; tooltip: string }>([
		{ ui: "en", lang: "en", tooltip: "English" },
		{ ui: "en", lang: "de", tooltip: "German Deutsch" },
		{ ui: "de", lang: "en", tooltip: "Englisch English" },
	])(
		"[ISSUE-3486-ITEM-14] UI $ui: the multiline $lang button is named after its language and shows the name as its tooltip ($tooltip)",
		async ({ ui, lang, tooltip }) => {
			await setLanguage(ui);
			render(
				<MultiLanguageInput
					enabledLanguages={["en", "de", "fr"]}
					label="Desc"
					name="desc"
					multiline
					values={{}}
					onChange={noop}
				/>,
			);
			expect(labelCode(lang)).toHaveAccessibleName(tooltip);
			fireEvent.mouseOver(labelCode(lang));
			expect((await screen.findByRole("tooltip")).textContent).toBe(tooltip);
		},
	);

	it("[ISSUE-3486-ITEM-18] makes defaultLanguage the first, labelled and required field, whatever the UI language", async () => {
		render(
			<MultiLanguageInput
				enabledLanguages={["en", "de", "fr"]}
				defaultLanguage="fr"
				label="Title"
				name="title"
				required
				values={{ en: "Pump", de: "Pumpe", fr: "Pompe" }}
				onChange={noop}
			/>,
		);
		expect(fieldNames()).toEqual(["title-fr"]);
		expect(field("title-fr")).toBeRequired();
		expect(field("title-fr")).toHaveAccessibleName(
			labelledName("Title", "French"),
		);
		fireEvent.click(toggle());
		expect(fieldNames()).toEqual(["title-fr", "title-en", "title-de"]);
		expect(field("title-en")).not.toBeRequired();
		// a viewer with a German UI gets the same required field
		await setLanguage("de");
		expect(fieldNames()).toEqual(["title-fr", "title-en", "title-de"]);
		expect(field("title-fr")).toBeRequired();
		expect(field("title-de")).not.toBeRequired();
	});

	it("[ISSUE-3486-ITEM-18] makes defaultLanguage the first and required language of a multiline field", () => {
		render(
			<MultiLanguageInput
				enabledLanguages={["en", "de", "fr"]}
				defaultLanguage="fr"
				label="Footer"
				name="footer"
				multiline
				required
				values={{ en: "Regards" }}
				onChange={noop}
			/>,
		);
		expect(fieldNames()).toEqual(["footer-fr"]);
		expect(field("footer-fr")).toBeRequired();
		expect(
			Array.from(document.querySelectorAll("button[data-lang]")).map((button) =>
				button.getAttribute("data-lang"),
			),
		).toEqual(["fr", "en", "de"]);
		expect(labelCode("fr")).toHaveAttribute("aria-pressed", "true");
	});

	it("[ISSUE-3486-ITEM-18] prefers defaultLanguage over ignoreI18nLocale", () => {
		render(
			<MultiLanguageInput
				enabledLanguages={["en", "de"]}
				ignoreI18nLocale
				defaultLanguage="de"
				label="Title"
				name="title"
				required
				values={{}}
				onChange={noop}
			/>,
		);
		expect(fieldNames()).toEqual(["title-de"]);
		expect(field("title-de")).toBeRequired();
	});

	it("[ISSUE-3486-ITEM-18] keeps the UI language as the default while defaultLanguage is null or not enabled, and follows it when it arrives", () => {
		const props = {
			enabledLanguages: ["en", "de", "fr"] as Lang[],
			label: "Title",
			name: "title",
			required: true,
			values: {},
			onChange: noop,
		};
		const { rerender } = render(
			<MultiLanguageInput {...props} defaultLanguage={null} />,
		);
		expect(fieldNames()).toEqual(["title-en"]);
		rerender(<MultiLanguageInput {...props} defaultLanguage="nl" />);
		expect(fieldNames()).toEqual(["title-en"]);
		expect(field("title-en")).toBeRequired();
		rerender(<MultiLanguageInput {...props} defaultLanguage="de" />);
		expect(fieldNames()).toEqual(["title-de"]);
		expect(field("title-de")).toBeRequired();
	});

	it("[ISSUE-3486-ITEM-18] shows the other languages while the default language is empty and another one has text", () => {
		render(<Controlled initial={{ de: "Infusionspumpe" }} required />);
		expect(fieldNames()).toEqual(["title-en", "title-de", "title-fr"]);
		expect(field("title-de")).toHaveValue("Infusionspumpe");
		expect(toggle()).toHaveAttribute("aria-expanded", "true");
		// the toggle still hides them
		fireEvent.click(toggle());
		expect(fieldNames()).toEqual(["title-en"]);
		expect(toggle()).toHaveAttribute("aria-expanded", "false");
		fireEvent.click(toggle());
		expect(fieldNames()).toEqual(["title-en", "title-de", "title-fr"]);
	});

	it("[ISSUE-3486-ITEM-18] keeps the other languages hidden while the default language has text or no language has", () => {
		const props = {
			enabledLanguages: ["en", "de", "fr"] as Lang[],
			label: "Title",
			name: "title",
			onChange: noop,
		};
		const { rerender } = render(
			<MultiLanguageInput {...props} values={{ en: "Pump", de: "Pumpe" }} />,
		);
		expect(fieldNames()).toEqual(["title-en"]);
		rerender(<MultiLanguageInput {...props} values={{}} />);
		expect(fieldNames()).toEqual(["title-en"]);
		// whitespace is no text, as for the incomplete marker
		rerender(<MultiLanguageInput {...props} values={{ en: "", de: "  " }} />);
		expect(fieldNames()).toEqual(["title-en"]);
		expect(toggle()).toHaveAttribute("aria-expanded", "false");
	});

	it("[ISSUE-3486-ITEM-18] shows the other languages when a record with text only in them arrives after mount", () => {
		const props = {
			enabledLanguages: ["en", "de", "fr"] as Lang[],
			label: "Title",
			name: "title",
			onChange: noop,
		};
		const { rerender } = render(<MultiLanguageInput {...props} values={{}} />);
		expect(fieldNames()).toEqual(["title-en"]);
		rerender(
			<MultiLanguageInput {...props} values={{ de: "Infusionspumpe" }} />,
		);
		expect(fieldNames()).toEqual(["title-en", "title-de", "title-fr"]);
	});

	it("[ISSUE-3486-ITEM-18] keeps the other languages shown while the user fills the default language", () => {
		render(<Controlled initial={{ de: "Infusionspumpe" }} />);
		type(field("title-en"), "I");
		expect(field("title-en")).toHaveValue("I");
		expect(fieldNames()).toEqual(["title-en", "title-de", "title-fr"]);
	});

	it("[ISSUE-3486-ITEM-18] does not show the other languages while the user empties the default language", () => {
		render(<Controlled initial={{ en: "Pump", de: "Pumpe" }} />);
		type(field("title-en"), "Pum");
		type(field("title-en"), "");
		expect(fieldNames()).toEqual(["title-en"]);
	});
});
