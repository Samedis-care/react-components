# Typing on the locale selector's list moves focus to the row of the typed country

- **Date:** 2026-12-09
- **Kind:** behavior
- **Scope:** `non-standalone/LocaleSelector` (`LocaleSelectorDialog`'s list)

## What changed

- A character typed on the list (on a row, or on the list itself while the focused row is
  scrolled away) moves focus to the next row whose country starts with the typed text, in the
  UI language or in the row's own language ("deu" finds Germany through "Deutschland"), as
  MUI's menus do. The search goes on round the end of the list; the row with focus keeps it
  while its country still starts with the text. The list scrolls the row into view, also when
  it was not rendered yet, and the row becomes the list's tab stop.
- The characters typed without a pause of more than half a second form one text; the same
  character typed again moves on to the next row that starts with it. Case and accents don't
  matter, as in the search box ("o" finds "Österreich"). A text that no country starts with
  leaves focus where it is.
- A space typed after other characters, without a pause, is part of their text and picks no
  row ("united k" finds United Kingdom). Before, Space always picked the focused row; a space
  that starts a text still does.
- Characters typed with Ctrl, Alt or Meta (shortcuts) and during an IME composition are left
  alone; AltGr characters count. While a picked language loads, typing keeps focus on the
  picked row.

## Why

The list has up to 261 rows, and typing on it did nothing. The WAI-ARIA Authoring Practices
recommend type-ahead for listboxes with more than seven options, and MUI's menus and the
browser's own select have it.

## Migration

Nothing to do in an app. A test that types letters on a row and expects focus to stay, or
presses Space right after typing letters there to pick the row, now sees focus move, or no
pick: press Space after a pause of more than half a second, or use Enter.
