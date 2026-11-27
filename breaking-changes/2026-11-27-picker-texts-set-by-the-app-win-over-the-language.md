# Picker texts an app sets for MUI's pickers take the place of the language's

- **Date:** 2026-11-27
- **Kind:** behavior
- **Scope:** `standalone/LocalizedDateTimePickers` (`LocalizedKeyboardDatePicker`,
  `LocalizedDatePicker`, `LocalizedDateTimePicker`), and through them `DateInput`,
  `DateTimeInput`, the date renderers of the model types and the DataGrid's date and
  date-time filters.

## What changed

The pickers show MUI's texts for the components-care language (the names of the field's
sections, of the date pickers' button that opens the calendar and of the calendar's
controls, the placeholders, the mobile dialog's title and buttons). These are now the
defaults under the texts an app sets for MUI's pickers, as MUI's English texts are for
MUI's own pickers. From lowest to highest:

1. the texts of the components-care language (English for a language MUI ships none for);
2. the theme's `components.MuiLocalizationProvider.defaultProps.localeText`;
3. the `localeText` of each `LocalizationProvider` above the picker, the closest last;
4. the picker's own `localeText` prop.

Before, the language's texts went over 2 and 3: a text set in the theme or on a provider
reached MUI's own pickers but not the library's. Now `localeText={{ okButtonLabel:
"Apply" }}` on the app's `LocalizationProvider` names the OK button of every picker
"Apply", in every language, and the other texts still follow the language when it
changes.

A complete MUI locale set in the theme or on a provider (`createTheme(theme, deDE)` with
a locale of `@mui/x-date-pickers/locales`) sets every text, in every language, as it does
for MUI's own pickers.

MUI hands a provider's texts on filled up with its English ones, so a text a
`LocalizationProvider` sets to MUI's own English one (the same string or function) is
read as not set, and the language's shows. The theme's texts are read as they are.

## Why

An app could not change a picker text once for all pickers, nor add texts for a language
MUI ships none for: only the `localeText` prop of each picker got through. MUI's order
lets it do that in the theme or on a provider, as for MUI's own pickers.

## Migration

Nothing to do for an app that sets no picker texts in its theme or on a
`LocalizationProvider`: its pickers show the same texts as before.

Required for any app that sets `localeText` in its theme or on a `LocalizationProvider`:
those texts now show in the library's pickers too. Where they are a complete locale for
one language and the app follows the components-care language, they fix the pickers to
that language. Set only the texts the app changes, or build them for the current
language:

```tsx
// the other texts follow the components-care language
const theme = createTheme(base, {
	components: {
		MuiLocalizationProvider: {
			defaultProps: { localeText: { okButtonLabel: "Apply" } },
		},
	},
});
```
