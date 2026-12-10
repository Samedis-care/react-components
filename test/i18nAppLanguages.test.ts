import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { i18n as I18nInstance } from "i18next";
import { loadFreshCcI18n } from "./freshCcI18n";

/**
 * The localStorage key in which the language detectors of the library and of the app
 * store the language they detected
 */
const LANGUAGE_KEY = "i18nextLng";
/** The languages of an app that has no Spanish (nor Italian or Uzbek) */
const APP_LANGUAGES = ["fr", "ru", "de", "en", "nl"];
/** The languages of an app that has Portuguese, which the library doesn't ship */
const PORTUGUESE_APP_LANGUAGES = ["pt", "nl", "en"];

/** The library's Spanish texts, as its i18next instance imports them */
const SPANISH_TEXTS = "../src/assets/i18n/es/translation.json";

/** Makes the browser report these languages, the preferred one first */
const stubBrowserLanguages = (...languages: string[]) => {
	vi.spyOn(navigator, "languages", "get").mockReturnValue(languages);
	vi.spyOn(navigator, "language", "get").mockReturnValue(languages[0]);
};

/** Resolves with the language the instance changes to next */
const nextLanguageChange = (instance: I18nInstance) =>
	new Promise<string>((resolve) => {
		instance.once("languageChanged", resolve);
	});

describe("ComponentsCareI18n's language detection", () => {
	beforeEach(() => {
		// test/setup.ts's copy of the instance has stored the language it detected
		localStorage.removeItem(LANGUAGE_KEY);
	});
	afterEach(() => {
		vi.restoreAllMocks();
		vi.doUnmock(SPANISH_TEXTS);
		localStorage.removeItem(LANGUAGE_KEY);
	});

	it("[ISSUE-3499-ITEM-21] starts in the app's fallback language, and stores it, when the app lacks the browser's language", async () => {
		stubBrowserLanguages("es-ES", "es");

		const ccI18n = await loadFreshCcI18n((fresh) => {
			expect(fresh.default.language).toBeUndefined();
			fresh.setComponentsCareLanguages(APP_LANGUAGES);
		});

		expect(ccI18n.language).toBe("en");
		expect(ccI18n.t("common.buttons.cancel")).toBe("Cancel");
		expect(localStorage.getItem(LANGUAGE_KEY)).toBe("en");
	});

	it("[ISSUE-3499-ITEM-21] starts in the first of the browser's languages that the app has", async () => {
		stubBrowserLanguages("es-ES", "it-IT", "de-AT", "en-US");

		const ccI18n = await loadFreshCcI18n((fresh) => {
			fresh.setComponentsCareLanguages(APP_LANGUAGES);
		});

		expect(ccI18n.language).toBe("de-AT");
		expect(localStorage.getItem(LANGUAGE_KEY)).toBe("de-AT");
	});

	it("[ISSUE-3499-ITEM-21] passes over a stored language the app lacks", async () => {
		localStorage.setItem(LANGUAGE_KEY, "es-ES");
		stubBrowserLanguages("nl-BE");

		const ccI18n = await loadFreshCcI18n((fresh) => {
			fresh.setComponentsCareLanguages(APP_LANGUAGES);
		});

		expect(ccI18n.language).toBe("nl-BE");
		expect(localStorage.getItem(LANGUAGE_KEY)).toBe("nl-BE");
	});

	it("[ISSUE-3499-ITEM-21] starts in the app's own fallback language when the app names one", async () => {
		stubBrowserLanguages("es-ES", "en-US");

		const ccI18n = await loadFreshCcI18n((fresh) => {
			fresh.setComponentsCareLanguages(["de", "fr"], "de");
		});

		expect(ccI18n.language).toBe("de");
		expect(localStorage.getItem(LANGUAGE_KEY)).toBe("de");
	});

	it("[ISSUE-3499-ITEM-21] keeps cimode, which shows the keys instead of the texts", async () => {
		localStorage.setItem(LANGUAGE_KEY, "cimode");
		stubBrowserLanguages("es-ES");

		const ccI18n = await loadFreshCcI18n((fresh) => {
			fresh.setComponentsCareLanguages(APP_LANGUAGES);
		});

		expect(ccI18n.language).toBe("cimode");
		expect(ccI18n.t("common.buttons.cancel")).toBe("common.buttons.cancel");
	});

	it("[ISSUE-3499-ITEM-21] switches to the app's fallback language when the app names its languages after the start, and the app lacks the one detected", async () => {
		stubBrowserLanguages("es-ES", "es");
		const ccI18n = await loadFreshCcI18n();
		const { setComponentsCareLanguages } = await import("../src/i18n");
		expect(ccI18n.language).toBe("es-ES");
		const changed = nextLanguageChange(ccI18n);

		setComponentsCareLanguages(APP_LANGUAGES);

		expect(await changed).toBe("en");
		expect(ccI18n.language).toBe("en");
		expect(localStorage.getItem(LANGUAGE_KEY)).toBe("en");
	});

	it("[ISSUE-3499-ITEM-21] switches to the app's fallback language when the app names its languages while the translations of the one detected still load, also when they arrive last", async () => {
		stubBrowserLanguages("es-ES", "es");
		// the Spanish texts arrive once the English ones (the fallback) have
		let deliverSpanish = () => {};
		const spanishDelivered = new Promise<void>((resolve) => {
			deliverSpanish = resolve;
		});
		vi.doMock(SPANISH_TEXTS, async (importOriginal) => {
			await spanishDelivered;
			return importOriginal();
		});
		let namedWhile: { language: string; spanishLoaded: boolean } | undefined;

		const ccI18n = await loadFreshCcI18n((fresh) => {
			fresh.default.store.on("added", (language: string) => {
				if (language === "en") deliverSpanish();
			});
			fresh.default.once("languageChanging", () => {
				// right after the start-up detection, before its translations arrive
				queueMicrotask(() => {
					namedWhile = {
						language: fresh.default.language,
						spanishLoaded: fresh.default.hasResourceBundle("es", "translation"),
					};
					fresh.setComponentsCareLanguages(APP_LANGUAGES);
				});
			});
		});

		expect(namedWhile).toEqual({ language: "es-ES", spanishLoaded: false });
		expect(ccI18n.hasResourceBundle("es", "translation")).toBe(true);
		await vi.waitFor(() => expect(ccI18n.language).toBe("en"));
		expect(ccI18n.t("common.buttons.cancel")).toBe("Cancel");
		expect(localStorage.getItem(LANGUAGE_KEY)).toBe("en");
	});

	it("[ISSUE-3499-ITEM-21] passes over a language of the app that the library doesn't ship", async () => {
		stubBrowserLanguages("es-ES", "pt-BR", "nl-NL");

		const ccI18n = await loadFreshCcI18n((fresh) => {
			fresh.setComponentsCareLanguages(PORTUGUESE_APP_LANGUAGES);
		});

		expect(ccI18n.language).toBe("nl-NL");
	});

	it("[ISSUE-3499-ITEM-21] switches to the language it starts in when named before, when the app names its languages after the start", async () => {
		stubBrowserLanguages("es-ES", "pt-BR", "nl-NL");
		const ccI18n = await loadFreshCcI18n();
		const { setComponentsCareLanguages } = await import("../src/i18n");
		expect(ccI18n.language).toBe("es-ES");
		const changed = nextLanguageChange(ccI18n);

		setComponentsCareLanguages(PORTUGUESE_APP_LANGUAGES);

		expect(await changed).toBe("nl-NL");
		expect(ccI18n.language).toBe("nl-NL");
	});

	it("[ISSUE-3499-ITEM-21] stays in its language when the app names its languages after the start, and the app has the one detected", async () => {
		stubBrowserLanguages("de-AT", "de");
		const ccI18n = await loadFreshCcI18n();
		const { setComponentsCareLanguages } = await import("../src/i18n");
		expect(ccI18n.language).toBe("de-AT");
		const changeLanguage = vi.spyOn(ccI18n, "changeLanguage");

		setComponentsCareLanguages(APP_LANGUAGES);

		expect(changeLanguage).not.toHaveBeenCalled();
		expect(ccI18n.language).toBe("de-AT");
	});
});
