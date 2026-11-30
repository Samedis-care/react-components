# The locale selector's empty list says in plain words why it is empty

- **Date:** 2026-11-28
- **Kind:** behavior, i18n
- **Scope:** `non-standalone/LocaleSelector` (LocaleSelectorDialog, showLocaleSelectorDialog)

## What changed

The message that takes the place of the rows when the list has none tells two cases
apart, in plain words, and in each locale with the form of address the rest of its texts
use:

| The list has no rows because                             | Message (en)                               |
| -------------------------------------------------------- | ------------------------------------------ |
| the query in the search box matches none of them         | No country or language matches your search |
| `supportedLocales` matches no row (`[]`, `["pt-BR"]`, …) | No languages available                     |

The second message stays while a query is typed, since there is nothing to search in. The
search's status region (`role="status"`) states the same text as the message.

The message looks like the "No options" of MUI's Autocomplete: the secondary text color,
starting at the search box's start edge, with the search box's side padding (`14px 16px`
at the default spacing). It was centered, in the primary text color, and ran from one
edge of the dialog to the other. The theme slot
`components.CcLocaleSelectorDialogContent.styleOverrides.noLocalesMessage` keeps its name
and still applies on top of these styles.

The translation key `non-standalone.language-switcher.no-locales` is gone;
`non-standalone.language-switcher.no-matches` and
`non-standalone.language-switcher.no-languages` replace it, in every locale.

## Why

The message said "No locales match your search query" (German "Keine Gebietsschemas
entsprechen Ihrer Suchanfrage", formal while the rest of the dialog addresses the user
informally): "locale" is a technical word. It had no side padding, and a
`supportedLocales` that matched nothing showed the same text about a search query while
the search box was empty.

## Migration

Nothing to do in an app that leaves these texts to Components-Care.

Required for any app that overrides `non-standalone.language-switcher.no-locales` in
`ComponentsCareI18n` (e.g. with `addResourceBundle`): the dialog no longer reads that key,
so the override stops showing. Move it to the new keys:

```ts
ComponentsCareI18n.addResourceBundle(
	"en",
	"translation",
	{
		"non-standalone": {
			"language-switcher": {
				"no-matches": "…", // was "no-locales"
				"no-languages": "…",
			},
		},
	},
	true,
	true,
);
```

A test that looks for "No locales match your search query" has to look for the new text.
