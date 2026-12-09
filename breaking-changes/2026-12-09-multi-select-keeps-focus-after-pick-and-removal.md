# MultiSelect and MultiSelectWithoutGroup keep the focus after a pick or a removal

- **Date:** 2026-12-09
- **Kind:** behavior
- **Scope:** `standalone/Selector` (`MultiSelect`, `MultiSelectWithoutGroup`, and the
  selectors built on them, e.g. `BackendMultiSelect` and the entries field of
  `MultiSelectWithTags`)

## What changed

- After the user picks an entry in the search field, with the keyboard or the mouse, the
  search field has the focus again once the new selection has rendered. Before, the pick
  blurred the field and the field was replaced with the new selection, so focus fell to
  the page (`document.body`). A touch pick still leaves the field without focus, which
  closes the on-screen keyboard.
- After the user removes an entry (its remove button, or `handleDelete` of a
  `selectedEntryRenderer`), the focus goes to the control of the entry that took its
  place, else to the entry before it, else to the search field (not after a touch). It
  does so also once `canUnselect` or the `confirmDelete` question has allowed the
  removal. Before, the focused button was removed and focus fell to the page.
- With pending changes (`removed`), an entry that stays listed after its removal or
  restore keeps the focus on its button, or gets it on the control that replaced the
  focused one.
- MultiSelectWithoutGroup's chips are keyed by their entry (`getIdOfData`), no longer by
  their position. Before, removing a chip left the focus on the same button, which then
  removed the next chip, and no focus change was announced.
- Only focus that fell to the page is moved: focus the user moved elsewhere meanwhile (e.g.
  while `canUnselect` was pending) stays there.
- With a `selectedEntryRenderer`, the focus goes to the last element Tab reaches in the
  neighbouring entry's list item, as it goes to MultiSelectEntry's remove button.

## Why

Keyboard and screen-reader users who picked or removed an entry ended up on the page: the
next Tab started at the top of the document, and adding several entries meant finding the
field again after each one (WCAG 2.4.3 Focus Order).

## Migration

Nothing required in app code. An app test that picks or removes an entry and then expects
focus on `document.body`, or on the same chip button after a removal in
MultiSelectWithoutGroup, needs to expect the new behavior. A `selectedEntryRenderer` whose
entry's main control is not the last one in its list item gets the focus on that last one.
