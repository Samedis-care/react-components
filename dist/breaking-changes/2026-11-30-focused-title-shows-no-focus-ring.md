# A page or dialog title that takes the focus shows no focus ring

- **Date:** 2026-11-30
- **Kind:** behavior
- **Scope:** `non-standalone/PageTitle`, `non-standalone/Dialog` (`DialogTitle`), and through
  them `standalone/Routes` (`HistoryRouter`) and `backend-components/Form` (`FullFormDialog`)

## What changed

The library moves the keyboard focus to a title in two places: `HistoryRouter` to the new
page's `PageTitle` after a navigation, and `FullFormDialog` to its title when the title shows
only after the dialog opened. The focus still moves there, so screen readers read the title,
but the title no longer shows a focus ring:

- `PageTitle` (theme `CcPageTitle`, slot `root`) and the heading of `DialogTitle` (theme
  `CcDialogTitle`, slot `text`, the title of `FullFormDialog`) have `outline: none`.
- Before, the browser drew its focus ring around the title after a keyboard navigation and
  after opening such a dialog with the keyboard, and, depending on the browser, after a mouse
  click on a link or menu entry that went away with the navigation.
- Controls keep their focus rings: Tab from the title goes on to the next control, which shows
  its ring.
- An `<h1>` of the app's own, which `HistoryRouter` focuses on a page without a `PageTitle`,
  keeps the styles the app gives it: by default the browser draws its ring around it.

## Why

The ring around a title read as a stray outline. The title is not a control: it has
`tabindex="-1"`, so it is not in the tab order, and it does nothing when activated. The focus is
on it so that screen readers read it; a visible focus indicator is needed for controls (WCAG
2.4.7 Focus Visible), not for it. MUI's `Dialog` draws no ring on the dialog it focuses either.

## Migration

Nothing required. What to expect:

- Screenshots or visual tests taken after a keyboard navigation, or after opening a dialog
  whose title shows late, show no ring around the title.
- A theme that wants a ring there sets it in `CcPageTitle.styleOverrides.root` or
  `CcDialogTitle.styleOverrides.text`, e.g. `"&:focus-visible": { outline: "2px solid" }`.
- A page whose heading is an `<h1>` of the app's own looks the same once it renders a
  `PageTitle`, or gives its `<h1>` `outline: none`.
