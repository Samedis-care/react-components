# SignalPortlet's Refresh button is named after its card

- **Date:** 2026-12-09
- **Kind:** behavior
- **Scope:** `standalone/SignalPortlet`

## What changed

The Refresh button in the footer of `SignalPortlet` (shown with `onRefresh`) is named
"Refresh" followed by the text of the card's `title`: "Refresh Incidents" on a card titled
"Incidents". It used to be named "Refresh" on every card. A card with an empty title keeps
the name "Refresh".

The name is made with `aria-labelledby`, which points at the button itself (its
`aria-label`, the translated "Refresh") and at the title, which now has an `id`. A title
given as elements contributes its text. Nothing changes visually.

## Why

A page with several cards had as many buttons named "Refresh". In a screen reader's list
of buttons, or when tabbing from button to button, they could not be told apart, and the
card's title was several tab stops back (WCAG 2.4.6 Headings and Labels).

## Migration

Nothing required. Tests or scripts that find the button by its exact name
(`getByRole("button", { name: "Refresh" })`) need the new name, such as
`{ name: "Refresh Incidents" }`, or a pattern such as `{ name: /^Refresh\b/ }`.
