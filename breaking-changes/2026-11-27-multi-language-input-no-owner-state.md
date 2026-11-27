# MultiLanguageInput's language buttons get no ownerState

- **Date:** 2026-11-27
- **Kind:** type, theme
- **Scope:** `standalone/UIKit/InputControls/MultiLanguageInput`, `theme-def`:
  `components.CcMultiLanguageInput.styleOverrides`

## What changed

- No MultiLanguageInput slot receives an `ownerState` any more. The `languageLabel` slot (a
  language button below a multiline field) used to get `ownerState.active`; the
  `languageSwitcher` and `languageLabelInputAdornment` slots never got one.
- A function in `components.CcMultiLanguageInput.styleOverrides` is typed as receiving
  `{ theme }`. Reading `ownerState` in it is a type error.
- `MultiLanguageInputLanguageLabelOwnerState` is no longer exported.

The pressed language button, whose language the textarea edits, keeps MUI's `Mui-selected`
class and `aria-pressed="true"`. Nothing looks different.

## Why

MUI calls every function in a component's `styleOverrides` while it styles each slot of the
component. A theme function that read `ownerState.active` for the language buttons therefore
threw while a slot without one was styled (the code adornment of a single-line field, the
group of language buttons of a multiline one), and every MultiLanguageInput crashed. The
theme reaches the pressed button through its `Mui-selected` class instead, which needs no
per-slot state.

## Migration

Required for a theme whose `components.CcMultiLanguageInput.styleOverrides` has a function
that reads `ownerState`: it no longer compiles, and it throws on the first MultiLanguageInput.
Style the pressed button through its class instead:

```ts
createTheme({
	components: {
		CcMultiLanguageInput: {
			styleOverrides: {
				// was: languageLabel: ({ ownerState }) => ({ color: ownerState.active ? "red" : "blue" })
				languageLabel: {
					color: "blue",
					"&.Mui-selected": { color: "red" },
				},
			},
		},
	},
});
```

Required for code that imports `MultiLanguageInputLanguageLabelOwnerState`: remove the
import, there is no replacement.

A theme with plain style objects for `languageSwitcher`, `languageLabel` and
`languageLabelInputAdornment` needs nothing.
