import React from "react";
import {
	afterEach,
	beforeAll,
	describe,
	expect,
	expectTypeOf,
	it,
	vi,
} from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import SignPad, {
	SignPadClassKey,
	SignPadProps,
} from "../../src/standalone/SignPad";
import type * as PackageRoot from "../../src";
import ccI18n, { langs } from "../../src/i18n";
import userEvent from "@testing-library/user-event";
import { ThemeProvider, createTheme } from "@mui/material";

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
});

// SignPad suspends until the components-care "translation" namespace is loaded, which
// test/setup.ts waits for
beforeAll(() => {
	expect(ccI18n.hasLoadedNamespace("translation")).toBe(true);
});

const SIG =
	"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

const prompt = () => ccI18n.t("standalone.signature-pad.sign-here");

const rootOf = (container: HTMLElement) => {
	const root = container.firstElementChild;
	if (!(root instanceof HTMLElement)) throw new Error("tile root missing");
	return root;
};

describe("SignPad tile", () => {
	it("[ISSUE-3467-ITEM-6] a disabled tile does not call openSignPad", () => {
		const open = vi.fn();
		const { container } = render(
			<SignPad signature={null} disabled openSignPad={open} />,
		);
		fireEvent.click(rootOf(container));
		expect(
			open,
			"openSignPad called on a disabled tile",
		).not.toHaveBeenCalled();
	});
	it("[ISSUE-3467-ITEM-6] a disabled tile opens nothing by click, Enter or Space, signed or not, and opens again once enabled; its info button keeps working", async () => {
		const user = userEvent.setup();
		const open = vi.fn();
		const info = vi.fn();
		const { container, rerender } = render(
			<SignPad signature={null} disabled openSignPad={open} openInfo={info} />,
		);
		const button = screen.getByRole("button", { name: "Not signed" });
		await user.click(button);
		await user.click(screen.getByText("Not signed"));
		button.focus();
		await user.keyboard("{Enter}");
		await user.keyboard(" ");
		expect(
			open,
			"openSignPad called on a disabled tile",
		).not.toHaveBeenCalled();
		expect(rootOf(container)).toHaveClass("CcSignPad-disabled");

		rerender(
			<SignPad signature={SIG} disabled openSignPad={open} openInfo={info} />,
		);
		fireEvent.click(container.querySelector("img")!);
		expect(
			open,
			"openSignPad called on a disabled tile",
		).not.toHaveBeenCalled();

		await user.click(screen.getByRole("button", { name: "More information" }));
		expect(info).toHaveBeenCalledTimes(1);

		rerender(<SignPad signature={SIG} openSignPad={open} openInfo={info} />);
		expect(rootOf(container)).not.toHaveClass("CcSignPad-disabled");
		await user.click(screen.getByRole("button", { name: "Signature" }));
		expect(open).toHaveBeenCalledTimes(1);
	});
	it("[ISSUE-3467-ITEM-6] a tile disabled by the theme's default props does not call openSignPad, and its own disabled={false} wins over the theme", () => {
		const theme = createTheme({
			components: { CcSignPad: { defaultProps: { disabled: true } } },
		});
		const open = vi.fn();
		const { container, rerender } = render(
			<ThemeProvider theme={theme}>
				<SignPad signature={null} openSignPad={open} />
			</ThemeProvider>,
		);
		fireEvent.click(screen.getByRole("button"));
		expect(
			open,
			"openSignPad called on a disabled tile",
		).not.toHaveBeenCalled();
		expect(rootOf(container)).toHaveClass("CcSignPad-disabled");

		rerender(
			<ThemeProvider theme={theme}>
				<SignPad signature={null} openSignPad={open} disabled={false} />
			</ThemeProvider>,
		);
		fireEvent.click(screen.getByRole("button"));
		expect(open).toHaveBeenCalledTimes(1);
	});
	it("[ISSUE-3467-ITEM-31] a theme style for the disabled tile, keyed on the root's CcSignPad-disabled class, reaches the root of a tile disabled by its prop or by the theme's default props, and of no enabled tile", () => {
		const styleOverrides = {
			root: { "&.CcSignPad-disabled": { opacity: 0.5 } },
		};
		const theme = createTheme({
			components: { CcSignPad: { styleOverrides } },
		});
		const { container, rerender } = render(
			<ThemeProvider theme={theme}>
				<SignPad signature={null} disabled />
			</ThemeProvider>,
		);
		const opacity = () => getComputedStyle(rootOf(container)).opacity;
		expect(opacity(), "the theme's style on a disabled tile").toBe("0.5");

		rerender(
			<ThemeProvider theme={theme}>
				<SignPad signature={null} />
			</ThemeProvider>,
		);
		expect(opacity(), "the theme's style on an enabled tile").not.toBe("0.5");

		const disabledByTheme = createTheme({
			components: {
				CcSignPad: { defaultProps: { disabled: true }, styleOverrides },
			},
		});
		rerender(
			<ThemeProvider theme={disabledByTheme}>
				<SignPad signature={SIG} />
			</ThemeProvider>,
		);
		expect(
			opacity(),
			"the theme's style on a tile disabled by the theme's default props",
		).toBe("0.5");

		rerender(
			<ThemeProvider theme={disabledByTheme}>
				<SignPad signature={SIG} disabled={false} />
			</ThemeProvider>,
		);
		expect(opacity(), "the theme's style on an enabled tile").not.toBe("0.5");
	});
	it("[ISSUE-3467-ITEM-5] the unsigned prompt asks to sign instead of saying the field is signed", async () => {
		// the past participle ("signed") in each locale that uses it today
		const signedWords: Record<string, RegExp> = {
			en: /\bsigned\b/i,
			es: /firmado/i,
			fr: /signé/i,
			it: /firmato/i,
			nl: /ondertekend/i,
			uz: /imzolangan/i,
		};
		await ccI18n.loadLanguages(langs);
		const wrong: string[] = [];
		for (const [lng, signed] of Object.entries(signedWords)) {
			const text = String(
				ccI18n.getResource(
					lng,
					"translation",
					"standalone.signature-pad.sign-here",
				),
			);
			if (signed.test(text)) wrong.push(`${lng}: ${text}`);
		}
		expect(wrong, "prompts that read as already signed").toEqual([]);
	});
	it("[ISSUE-3467-ITEM-5] an unsigned tile asks to sign", () => {
		render(<SignPad signature={null} />);
		expect(screen.getByText("Sign here digitally")).toBeInTheDocument();
	});
	it("[ISSUE-3467-ITEM-5] every locale has its own prompt", async () => {
		await ccI18n.loadLanguages(langs);
		const missing = langs.filter(
			(lng) =>
				!ccI18n.getResource(
					lng.split("-")[0],
					"translation",
					"standalone.signature-pad.sign-here",
				),
		);
		expect(missing, "locales without the prompt").toEqual([]);
	});
	it("[ISSUE-3467-ITEM-14] the tile is a keyboard-operable button named by its prompt", async () => {
		const user = userEvent.setup();
		const open = vi.fn();
		render(
			<>
				<button>before</button>
				<SignPad signature={null} openSignPad={open} openInfo={() => {}} />
			</>,
		);
		screen.getByRole("button", { name: "before" }).focus();
		await user.tab();
		const tile = document.activeElement as HTMLElement;
		expect(tile, "Tab from 'before' skips the tile").not.toBe(
			screen.getByRole("button", { name: "More information" }),
		);
		expect(tile).toBe(screen.getByRole("button", { name: /sign/i }));
		await user.keyboard("{Enter}");
		await user.keyboard(" ");
		expect(open).toHaveBeenCalledTimes(2);
		await user.tab();
		expect(
			screen.getByRole("button", { name: "More information" }),
		).toHaveFocus();
	});
	it("[ISSUE-3467-ITEM-14] the button's name is the prompt while unsigned and the signature once signed, with the signer when known", () => {
		const { rerender } = render(<SignPad signature={null} />);
		const button = screen.getByRole("button");
		expect(button).toHaveAccessibleName(prompt());

		rerender(<SignPad signature={null} signerName="  Alice Müller " />);
		expect(button).toHaveAccessibleName(`${prompt()} (Alice Müller)`);

		rerender(<SignPad signature={SIG} signerName="Alice Müller" />);
		expect(button).toHaveAccessibleName("Signature (Alice Müller)");

		rerender(<SignPad signature={SIG} signerName="   " />);
		expect(button).toHaveAccessibleName("Signature");
	});
	it("[ISSUE-3467-ITEM-14] the info button is a sibling of the tile's button, not inside it", () => {
		render(<SignPad signature={SIG} openInfo={() => {}} />);
		const info = screen.getByRole("button", { name: "More information" });
		const tile = screen.getByRole("button", { name: "Signature" });
		expect(tile.contains(info)).toBe(false);
		expect(info.contains(tile)).toBe(false);
	});
	it("[ISSUE-3467-ITEM-14] a click on the button, its prompt, its preview or the tile calls openSignPad once each", () => {
		const open = vi.fn();
		const { container, rerender } = render(
			<SignPad signature={null} openSignPad={open} />,
		);
		fireEvent.click(screen.getByRole("button"));
		fireEvent.click(screen.getByText(prompt()));
		fireEvent.click(rootOf(container));
		expect(open).toHaveBeenCalledTimes(3);

		rerender(<SignPad signature={SIG} openSignPad={open} />);
		fireEvent.click(container.querySelector("img")!);
		expect(open).toHaveBeenCalledTimes(4);
	});
	it("[ISSUE-3467-ITEM-14] the tile's button does not submit a surrounding form", async () => {
		const user = userEvent.setup();
		const submit = vi.fn((evt: React.FormEvent) => evt.preventDefault());
		render(
			<form onSubmit={submit}>
				<SignPad signature={null} />
			</form>,
		);
		await user.click(screen.getByRole("button"));
		screen.getByRole("button").focus();
		await user.keyboard("{Enter}");
		expect(submit).not.toHaveBeenCalled();
	});
	it("[ISSUE-3467-ITEM-15] a signed tile tells assistive technology that, and whose, it is", () => {
		render(<SignPad signature={SIG} signerName="Alice Müller" />);
		// today the preview has alt="" (role presentation) and the tile no text;
		// the preview's alt or the name of the activator (ISSUE-3467-ITEM-14) may carry it
		const saysSigned = (name: string) =>
			/signature|signed/i.test(name) && name.includes("Alice Müller");
		const named = [
			...screen.queryAllByRole("img", { name: saysSigned }),
			...screen.queryAllByRole("button", { name: saysSigned }),
		];
		expect(
			named,
			"no image or button named as Alice Müller's signature",
		).not.toHaveLength(0);
	});
	it("[ISSUE-3467-ITEM-15] a disabled tile exposes its disabled state", () => {
		const { container } = render(<SignPad signature={null} disabled />);
		expect(
			container.querySelector('[aria-disabled="true"], :disabled'),
			"no element of the disabled tile is aria-disabled",
		).not.toBeNull();
	});
	it("[ISSUE-3467-ITEM-15] the tile's button is aria-disabled exactly while the tile is disabled, signed or not, and stays focusable", () => {
		const { rerender } = render(<SignPad signature={null} />);
		const button = screen.getByRole("button");
		expect(button).not.toHaveAttribute("aria-disabled");

		rerender(<SignPad signature={null} disabled />);
		expect(button).toHaveAttribute("aria-disabled", "true");
		// no native disabled: a focused tile that gets disabled keeps the focus
		expect(button).toBeEnabled();

		rerender(<SignPad signature={SIG} signerName="Bob Smith" disabled />);
		expect(button).toHaveAttribute("aria-disabled", "true");
		expect(button).toHaveAccessibleName("Signature (Bob Smith)");

		rerender(<SignPad signature={SIG} signerName="Bob Smith" />);
		expect(button).not.toHaveAttribute("aria-disabled");
	});
	it("[ISSUE-3467-ITEM-15] a tile disabled by the theme's default props is aria-disabled, as its grey icon shows", () => {
		const theme = createTheme({
			components: { CcSignPad: { defaultProps: { disabled: true } } },
		});
		const { container } = render(
			<ThemeProvider theme={theme}>
				<SignPad signature={null} />
			</ThemeProvider>,
		);
		expect(container.querySelector("svg")).toHaveClass(
			"MuiSvgIcon-colorDisabled",
		);
		expect(screen.getByRole("button")).toHaveAttribute("aria-disabled", "true");
	});
	it("[ISSUE-3467-ITEM-17] the button is named by the field's label, then by its own name, signed or not", () => {
		const { rerender } = render(
			<>
				<span id="sig-label">Trainer signature</span>
				<SignPad signature={null} aria-labelledby="sig-label" />
			</>,
		);
		const button = screen.getByRole("button");
		expect(button).toHaveAccessibleName(`Trainer signature ${prompt()}`);

		rerender(
			<>
				<span id="sig-label">Trainer signature</span>
				<SignPad
					signature={SIG}
					signerName="Alice Müller"
					aria-labelledby=" sig-label "
				/>
			</>,
		);
		expect(button).toHaveAccessibleName(
			"Trainer signature Signature (Alice Müller)",
		);

		rerender(
			<>
				<span id="sig-label">Trainer signature</span>
				<SignPad signature={SIG} signerName="Alice Müller" />
			</>,
		);
		expect(button).toHaveAccessibleName("Signature (Alice Müller)");
		expect(button).not.toHaveAttribute("aria-labelledby");
	});
	it("[ISSUE-3467-ITEM-17] id goes to the button; without one, every tile's button gets its own", () => {
		const { rerender } = render(
			<>
				<SignPad signature={null} />
				<SignPad signature={null} />
			</>,
		);
		const [first, second] = screen.getAllByRole("button");
		expect(first.id).not.toBe("");
		expect(second.id).not.toBe("");
		expect(first.id).not.toBe(second.id);

		rerender(
			<>
				<SignPad signature={null} id="trainer-signature" />
				<SignPad signature={null} />
			</>,
		);
		expect(first).toHaveAttribute("id", "trainer-signature");
	});
	it("[ISSUE-3467-ITEM-17] the info buttons of two labelled pads are told apart by the field's label", () => {
		render(
			<>
				<span id="trainer">Trainer signature</span>
				<span id="trainee">Trainee signature</span>
				<SignPad
					signature={null}
					openInfo={() => {}}
					aria-labelledby="trainer"
				/>
				<SignPad
					signature={SIG}
					openInfo={() => {}}
					aria-labelledby="trainee"
				/>
			</>,
		);
		const infos = screen.getAllByRole("button", { name: /^More information/ });
		expect(infos[0]).toHaveAccessibleName("More information Trainer signature");
		expect(infos[1]).toHaveAccessibleName("More information Trainee signature");
	});
	it("[ISSUE-3467-ITEM-17] aria-describedby describes the button, and aria-invalid marks it, only while set", () => {
		const { rerender } = render(
			<>
				<span id="sig-help">Sign with your finger</span>
				<SignPad signature={null} aria-describedby="sig-help" aria-invalid />
			</>,
		);
		const button = screen.getByRole("button");
		expect(button).toHaveAccessibleDescription("Sign with your finger");
		expect(button).toHaveAttribute("aria-invalid", "true");

		rerender(
			<>
				<span id="sig-help">Sign with your finger</span>
				<SignPad signature={null} />
			</>,
		);
		expect(button).not.toHaveAttribute("aria-describedby");
		expect(button).not.toHaveAttribute("aria-invalid");
	});
	it("[ISSUE-3467-ITEM-17] a required tile's button is described as required, before its other description, and not with aria-required", () => {
		const { rerender } = render(
			<>
				<span id="sig-error">Please sign</span>
				<SignPad signature={null} required aria-describedby="sig-error" />
			</>,
		);
		const button = screen.getByRole("button");
		expect(button).toHaveAccessibleDescription("Required Please sign");
		// ARIA does not allow aria-required on a button, and browsers drop it
		expect(button).not.toHaveAttribute("aria-required");
		expect(screen.queryByText("Required")).not.toBeVisible();

		rerender(
			<>
				<span id="sig-error">Please sign</span>
				<SignPad signature={null} required />
			</>,
		);
		expect(button).toHaveAccessibleDescription("Required");

		rerender(
			<>
				<span id="sig-error">Please sign</span>
				<SignPad signature={null} />
			</>,
		);
		expect(button).toHaveAccessibleDescription("");
		expect(screen.queryByText("Required")).toBeNull();
	});
	it("[ISSUE-3467-ITEM-26] a disabled, unsigned tile says it is not signed instead of asking to sign, in its text and in its button's name", () => {
		const { rerender } = render(<SignPad signature={null} disabled />);
		const button = screen.getByRole("button");
		expect(button).toHaveTextContent("Not signed");
		expect(screen.queryByText(prompt()), "the prompt").toBeNull();
		expect(button).toHaveAccessibleName("Not signed");

		rerender(<SignPad signature="" signerName=" Alice Müller " disabled />);
		expect(button).toHaveTextContent("Not signed");
		expect(button).toHaveAccessibleName("Not signed (Alice Müller)");

		// enabled again, it asks to sign
		rerender(<SignPad signature="" signerName="Alice Müller" />);
		expect(button).not.toHaveTextContent("Not signed");
		expect(button).toHaveTextContent(prompt());
		expect(button).toHaveAccessibleName(`${prompt()} (Alice Müller)`);

		// a signed tile says neither, disabled or not
		rerender(<SignPad signature={SIG} signerName="Alice Müller" disabled />);
		expect(button).toHaveTextContent("");
		expect(button).toHaveAccessibleName("Signature (Alice Müller)");
	});
	it("[ISSUE-3467-ITEM-26] a tile disabled by the theme's default props says it is not signed, after the field's label", () => {
		const theme = createTheme({
			components: { CcSignPad: { defaultProps: { disabled: true } } },
		});
		render(
			<ThemeProvider theme={theme}>
				<span id="sig-label">Trainer signature</span>
				<SignPad signature={null} aria-labelledby="sig-label" />
			</ThemeProvider>,
		);
		const button = screen.getByRole("button");
		expect(button).toHaveTextContent("Not signed");
		expect(button).toHaveAccessibleName("Trainer signature Not signed");
	});
	it("[ISSUE-3467-ITEM-26] every locale says that a tile is not signed", async () => {
		await ccI18n.loadLanguages(langs);
		const missing = langs.filter(
			(lng) =>
				!ccI18n.getResource(
					lng.split("-")[0],
					"translation",
					"standalone.signature-pad.not-signed",
				),
		);
		expect(missing, "locales without the text").toEqual([]);
	});
	it("[ISSUE-3467-ITEM-17] every locale says that a signature is required", async () => {
		await ccI18n.loadLanguages(langs);
		const missing = langs.filter(
			(lng) =>
				!ccI18n.getResource(
					lng.split("-")[0],
					"translation",
					"standalone.signature-pad.required",
				),
		);
		expect(missing, "locales without the text").toEqual([]);
	});

	const importTimeout = 90000;
	it(
		"[ISSUE-3467-ITEM-13] exports SignPad from the package root",
		async () => {
			const root = (await import("../../src")) as Record<string, unknown>;
			expect(root.SignPad, "SignPad is missing from the package root").toBe(
				SignPad,
			);
		},
		importTimeout,
	);
	it("[ISSUE-3467-ITEM-13] exports SignPadProps and SignPadClassKey from the package root", () => {
		// checked by tsc (tsconfig-test.json), not at runtime
		expectTypeOf<PackageRoot.SignPadProps>().toEqualTypeOf<SignPadProps>();
		expectTypeOf<PackageRoot.SignPadClassKey>().toEqualTypeOf<SignPadClassKey>();
	});
});
