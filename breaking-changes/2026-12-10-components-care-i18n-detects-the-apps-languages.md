# Apps name their languages, and ComponentsCareI18n detects only those

- **Date:** 2026-12-10
- **Kind:** API
- **Scope:** `i18n` (`ComponentsCareI18n`, new `setComponentsCareLanguages`)

## What changed

New: `setComponentsCareLanguages(languages, fallbackLanguage = "en")`, exported from the
package root. An app calls it at its entry point with the languages it has translations
for. `ComponentsCareI18n`'s start-up detection then passes over every language the app
lacks (in the `lng` query parameter, the cookie, `localStorage.i18nextLng`,
sessionStorage, `navigator.languages` and `<html lang>`) and takes the first one that
remains, or `fallbackLanguage` when none does. That is the language an app's own i18next
instance picks with the same `supportedLngs`, `nonExplicitSupportedLngs: true` and
`fallbackLng`, so the app and the Components-Care widgets start in the same language.
`cimode` is kept.

Called after the start-up detection has found a language the app lacks, it switches
`ComponentsCareI18n` to the language the detection finds now (`languageChanged` fires
again).

Without the call nothing changes: `ComponentsCareI18n` detects among every language
Components-Care ships (ru, fr, de, it, es, uz, en, nl). The call doesn't restrict
`ComponentsCareI18n.changeLanguage`.

## Why

On a first visit with a browser language the app lacks (say `es-ES`, for an app without
Spanish), Components-Care started in Spanish and the app in English: the Components-Care
widgets (DataGrid, dialogs, pickers) spoke Spanish inside an English app, and the
language dialog had no row for the language they showed. The app's language detector then
stored `en` in `localStorage.i18nextLng`, which both instances read, so the next visit was
English throughout.

## Migration

Required for every app that has translations for fewer languages than Components-Care
ships: call `setComponentsCareLanguages` at the entry point, right after the imports and
before the app renders, with the languages the app passes to its own i18next instance
(`supportedLngs`) and to `LocaleSelectorDialog`'s `supportedLocales`. Without it, a first
visit with a browser language the app lacks shows the Components-Care widgets in that
language, inside the app's texts in its fallback language.

```ts
import {
	ComponentsCareI18n,
	getCurrentLocale,
	setComponentsCareLanguages,
} from "components-care";
import supportedLanguages from "./assets/data/supported-languages.json";

// Components-Care i18n: the app's languages, and locale sync
setComponentsCareLanguages(supportedLanguages);
ComponentsCareI18n.on("languageChanged", () => {
	void i18n.changeLanguage(getCurrentLocale(ComponentsCareI18n));
});
```

Pass the app's `fallbackLng` as the second argument when it isn't `"en"`.
