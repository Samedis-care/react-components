# RoutedTabs keep their open tab in state where the URL is not theirs

- **Date:** 2026-12-07
- **Kind:** behavior
- **Scope:** `non-standalone/RoutedTabs` (`RoutedTabs`, `RoutedTabPanelWrapper`) in a
  `backend-components/Form/Form` with `disableRouting` (so in the record page of a `CRUD`
  with `disableRouting`), in a dialog pushed with `useDialogContext`, and outside of every
  Route

## What changed

`RoutedTabs` and its `RoutedTabPanelWrapper` keep the open tab in component state instead of
the URL where the tabs have no Route of their own: in a pushed dialog, in a `disableRouting`
Form and outside of every Route. Under a Route of their own nothing changes.

| Where the tabs are                                                                                    | Before                                                                                                                                                                      | Now                                                                          |
| ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| A dialog pushed with `useDialogContext`, e.g. a `FullFormDialog` with a `disableRouting` CRUD or Form | throws "RouteContext missing"                                                                                                                                               | tabs in state                                                                |
| A dialog pushed from a CRUD record page (under the record's Route)                                    | a tab opens `<record url>/<tab>`, which closes the dialog                                                                                                                   | tabs in state, the dialog stays open                                         |
| A `disableRouting` Form or CRUD record page under a Route `/page/*`                                   | a tab opens `/page/<tab>`; the segment stays after the form closes, the next record opens on that tab, and a tab bar of the page with a tab of the same name switches to it | tabs in state: the URL stays `/page`, every record starts on the default tab |
| Outside of every Route, e.g. a page rendered straight in a `HistoryRouter`                            | throws "RouteContext missing"                                                                                                                                               | tabs in state                                                                |
| Under a Route of their own: a routed page, CRUD or Form, also a Route rendered inside a dialog        | tabs in the URL                                                                                                                                                             | tabs in the URL, unchanged                                                   |

In state, the tabs work as in the URL, nested bars included, except that:

- opening a tab adds no history entry, so browser Back leaves the page or dialog instead of
  going to the tab before, and no link opens a tab there;
- each dialog and each Form starts on the default tab;
- the ids of the tabs and panels are made from an id of the state, not from a url:
  `getTabPanelId(url, value)` does not reach them, so a panel of your own next to such a bar
  is not linked to its tab. Render the panels with `RoutedTabPanelWrapper`.

## Why

A form page with `RoutedTabs` could not be shown in a dialog: the tabs threw outside of a
Route, and since a navigation to another path closes the pushed dialogs, a dialog's tabs
cannot live in the URL either. In a `disableRouting` Form the tabs wrote into the URL of the
page around the form: the segment outlived the form, the next record opened on the previous
record's tab, and a tab bar of the page could switch away from the form. MUI's `Tabs` keep
their value in state; `RoutedTabs` now do the same where no URL is theirs, so one form page
works routed and in a dialog.

## Migration

- Required for any app that opens a tab of a `disableRouting` Form or CRUD record page by URL
  (a `Link` or `navigate()` to `<page url>/<tab>`): that no longer opens the tab, the page
  shows what its own Routes render there. Give the form a Route of its own instead (a routed
  CRUD or Form), where the tabs keep their URLs.
- Required for any app test that expects a tab switch in a `disableRouting` Form or in a
  dialog to change the URL: assert the selected tab (`aria-selected`) or the panel instead.
- Optional: a form page that uses MUI's `Tabs` with a `useState` only so that it can be shown
  in a dialog can use `RoutedTabs` and `RoutedTabPanelWrapper` again: their tabs are in the
  URL where the Form is routed, and in state in the dialog.
