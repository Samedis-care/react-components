# The library's i18next instance logs its debug output only when asked for

- **Date:** 2026-12-06
- **Kind:** behavior
- **Scope:** `ComponentsCareI18n` (`src/i18n.ts`), the library's i18next instance

## What changed

`ComponentsCareI18n` no longer logs i18next's debug output in development builds. That
output covers the translation files it loads (each in full), its options at init, language
changes, missing keys and i18next's warnings, such as a translation file that failed to
load or a variable missing from an interpolation.

It logs that output only when `localStorage.ComponentsCareI18nDebug` is `"true"` as the
library loads, in development and production builds alike.

## Why

It printed about 400 lines each time the library loaded: in an app's development console
on every page load, and in every unit test file of an app that imports the library.
i18next itself logs its debug output only when asked for (its `debug` option is off by
default). The instance initializes as soon as the library is imported, before an app could
pass i18next's `debug` option, so the localStorage key is the way to ask.

## Migration

Nothing to do. To see the output while working on an app, run this in the browser's
console and reload the page:

```js
localStorage.setItem("ComponentsCareI18nDebug", "true");
```

`localStorage.removeItem("ComponentsCareI18nDebug")` and a reload turn it off again.
