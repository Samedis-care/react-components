import i18n, { type i18n as I18nInstance } from "i18next";
import LanguageDetector, {
	type DetectorOptions,
} from "i18next-browser-languagedetector";
import supportedLanguages from "./assets/data/supported-languages.json";
import resourcesToBackend from "i18next-resources-to-backend";

export const langs = supportedLanguages;

/**
 * The i18next instance of Components-Care, exported as `ComponentsCareI18n`. It leads the
 * app's UI language: the Components-Care widgets render in its language, and the
 * Framework's `CCI18nProvider` sets moment's locale and `<html lang>` from it.
 *
 * Change the language through it, `ComponentsCareI18n.changeLanguage(locale)`, e.g. after
 * login to the language of the user's profile; `LocaleSelectorDialog` does the same.
 * Changing only the app's own i18next instance leaves the Components-Care widgets, moment
 * and `<html lang>` in the old language. The app's own instance follows this one: add
 * something like this to the app's entry point (`languageChanged` also fires when the
 * language is detected at start-up).
 * ```ts
 * // Components-Care i18n: the app's languages, and locale sync
 * setComponentsCareLanguages(["fr", "ru", "de", "en", "nl"]);
 * ComponentsCareI18n.on("languageChanged", () => {
 *   void i18n.changeLanguage(getCurrentLocale(ComponentsCareI18n));
 * });
 * ```
 * It detects the language at start-up, from the browser, among the languages the app
 * names with {@link setComponentsCareLanguages} (until then among every language
 * Components-Care ships), and its language detector stores the language in
 * `localStorage.i18nextLng`.
 *
 * It logs i18next's debug output (the translations it loads, language changes, missing
 * keys and i18next's warnings) only when asked for; i18next's own `debug` option is off by
 * default too. To ask for it, in development and production builds alike, run
 * `localStorage.setItem("ComponentsCareI18nDebug", "true")` in the browser's console and
 * reload the page; `localStorage.removeItem("ComponentsCareI18nDebug")` and a reload turn
 * it off again. The instance reads the key once, when the library is loaded.
 */
const ccI18n: I18nInstance = i18n.createInstance();
const isJest =
	typeof process !== "undefined" && process.env && process.env.JEST_WORKER_ID;

/** The localStorage key that asks {@link ccI18n} for i18next's debug output */
const DEBUG_STORAGE_KEY = "ComponentsCareI18nDebug";

/**
 * Whether localStorage asks for i18next's debug output; `false` where localStorage can't
 * be read (outside a browser, or a browser that blocks site data)
 */
const isDebugRequested = (): boolean => {
	try {
		return globalThis.localStorage?.getItem(DEBUG_STORAGE_KEY) === "true";
	} catch {
		// reading window.localStorage throws when the browser blocks site data
		return false;
	}
};

/** The language of a language code, in lower case: `"de"` for `"de-AT"`, `"de_AT"` or `"DE"` */
const languageOf = (code: string): string =>
	code.split(/[-_]/)[0].toLowerCase();

/** The languages the app has, see {@link setComponentsCareLanguages} */
interface AppLanguages {
	/** The languages, as {@link languageOf} gives them */
	languages: ReadonlySet<string>;
	/** The language to detect when the browser has none of {@link languages} */
	fallbackLanguage: string;
}

/**
 * The browser language detector of {@link ccI18n}. Once the app has named its languages
 * ({@link setComponentsCareLanguages}), it passes over the languages the app lacks and
 * ends with the app's fallback language, so i18next picks a language the app has, as the
 * app's own i18next instance does: the first one it finds.
 */
class AppLanguageDetector extends LanguageDetector {
	/** The app's languages; `null` until the app names them, every language counts then */
	appLanguages: AppLanguages | null = null;

	/**
	 * Whether the app has the language of this code; always `true` for `cimode` (which
	 * shows the keys instead of the texts) and while the app hasn't named its languages
	 */
	isAppLanguage(code: string): boolean {
		return (
			!this.appLanguages ||
			code === "cimode" ||
			this.appLanguages.languages.has(languageOf(code))
		);
	}

	/**
	 * The languages the browser asks for, the preferred one first. Once the app has named
	 * its languages, only those the app has and Components-Care ships (and `cimode`),
	 * followed by the app's fallback language.
	 */
	override detect(detectionOrder?: DetectorOptions["order"]): string[] {
		const detected = ([] as string[]).concat(
			super.detect(detectionOrder) ?? [],
		);
		if (!this.appLanguages) return detected;
		return detected
			.filter(
				(code) =>
					this.isAppLanguage(code) &&
					(code === "cimode" || langs.includes(languageOf(code))),
			)
			.concat(this.appLanguages.fallbackLanguage);
	}
}

const languageDetector = new AppLanguageDetector();

/**
 * Switches {@link ccI18n} to the language its detector finds now, if its language is one
 * the app lacks (see {@link setComponentsCareLanguages})
 */
const leaveLanguageTheAppLacks = () => {
	const current = ccI18n.language;
	if (!current || languageDetector.isAppLanguage(current)) return;
	// with a language, not without one (a new detection): i18next applies a change without
	// a language when its translations arrive, also after a change made later
	void ccI18n.changeLanguage(languageDetector.detect()[0]);
};

/**
 * Names the languages the app has translations for, so that `ComponentsCareI18n` only
 * detects one of them. Without it, it detects every language Components-Care ships (ru,
 * fr, de, it, es, uz, en, nl): in a browser set to Spanish, the Components-Care widgets
 * start in Spanish while an app without Spanish starts in English.
 *
 * Call it in the app's entry point, right after the imports: `ComponentsCareI18n` detects
 * its language once the task that loaded the library has ended, and takes the app's
 * languages into account from then on. Pass the languages the app passes to its own
 * i18next instance (`supportedLngs`) and to `LocaleSelectorDialog`:
 * ```ts
 * setComponentsCareLanguages(["fr", "ru", "de", "en", "nl"]);
 * ```
 *
 * The detection goes through the languages the browser asks for in the language
 * detector's order (the `lng` query parameter, the `i18next` cookie,
 * `localStorage.i18nextLng`, sessionStorage, `navigator.languages`, `<html lang>`),
 * passes over those the app lacks and takes the first that remains, e.g. `de-AT` in a
 * browser set to Spanish, then Austrian German. When none remains, it takes
 * `fallbackLanguage`. An app's own i18next instance with these `supportedLngs`,
 * `nonExplicitSupportedLngs: true` and `fallbackLng` picks the same language, so the app
 * and the Components-Care widgets start in one language, and `localStorage.i18nextLng`
 * keeps one the app has. `cimode` (the keys instead of the texts, e.g. in tests) is kept.
 * A language of the app that Components-Care doesn't ship is passed over too: the
 * Components-Care widgets can't show it.
 *
 * Called after `ComponentsCareI18n` has detected a language the app lacks, it switches
 * to the language the detection finds now, once the translations of the one detected
 * before have loaded (`languageChanged` fires for both); a language the app has stays.
 * Calling it again replaces the languages. It doesn't restrict
 * `ComponentsCareI18n.changeLanguage`: a language the app sets itself, e.g. the one of the
 * user's profile after login, is used as given.
 * @param languages The languages the app has translations for, e.g.
 * `["fr", "ru", "de", "en", "nl"]`. Compared by language, ignoring case: `"de"` covers
 * `de-AT` and `de-CH`, and a `language-COUNTRY` entry such as `"de-AT"` counts as its
 * language, `de`. A readonly array (`as const`) works too. `[]` leaves only
 * `fallbackLanguage`.
 * @param fallbackLanguage The language to start in when the browser asks for none of
 * `languages`: the app's own `fallbackLng`. Default: `"en"`.
 */
export const setComponentsCareLanguages = (
	languages: readonly string[],
	fallbackLanguage = "en",
): void => {
	languageDetector.appLanguages = {
		languages: new Set(languages.map(languageOf)),
		fallbackLanguage,
	};
	// The start-up detection, while still to come, takes the languages into account. Once
	// it has picked a language, i18next applies that one when its translations have loaded,
	// also after a change made meanwhile: switch after that.
	if (ccI18n.isInitialized) leaveLanguageTheAppLacks();
	else ccI18n.once("initialized", leaveLanguageTheAppLacks);
};

void ccI18n
	// async fetch locales
	.use(
		resourcesToBackend(
			(lang: string, namespace: string) =>
				import(`./assets/i18n/${lang.split("-")[0]}/${namespace}.json`),
		),
	)
	// detect user language
	// see: https://github.com/i18next/i18next-browser-languageDetector
	.use(languageDetector)
	// init i18next
	// for all options read: https://www.i18next.com/overview/configuration-options
	.init({
		// when running under jest we load all namespaces because otherwise we'd just have snapshots of react suspense
		ns: isJest
			? [
					"translation",
					"countries",
					"currencies",
					"languages",
					"locale-switcher",
				]
			: ["translation"],
		defaultNS: "translation",
		supportedLngs: langs,
		nonExplicitSupportedLngs: true,
		fallbackLng: "en",
		debug: isDebugRequested(),
		initAsync:
			// when running under jest we init immediately because otherwise we'd just have snapshots of react suspense
			!isJest,

		interpolation: {
			escapeValue: false, // not needed for react as it escapes by default
		},
	});

export default ccI18n;
