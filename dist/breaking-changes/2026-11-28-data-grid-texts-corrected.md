# DataGrid texts corrected in French, Russian, Dutch and Uzbek; unused keys removed

- **Date:** 2026-11-28
- **Kind:** behavior, i18n
- **Scope:** `standalone/DataGrid` and the grids built on it (`BackendDataGrid`, `CRUD`); the
  `standalone.data-grid.header.*`, `.footer.*` and `.settings.*` translation keys

## What changed

- Corrected texts of the header, the footer and the column settings:
  - French: the reset menu's "Reset all" reads "Tout réinitialiser" (was "Effacer tout"),
    the footer's Delete "Supprimer" (was "Effacer"), the settings' Pin "Épingler" (was
    "Accrocher").
  - Russian: the footer's More reads "Ещё" (was "Больше").
  - Dutch: the footer's All reads "Alle" (was "Allen").
  - Uzbek: the settings' Pin reads "Mahkamlash" (was "Qoplash uchun"), their Close
    "Yopish" (was "Yoping"), the reset menu's Refresh "Qayta yuklash" (was "Qayta yuklang").
- The keys no component reads are removed from every locale:
  `standalone.data-grid.header.delete`, `.header.edit`, `.footer.first-page`,
  `.footer.last-page`, `.footer.next-page`, `.footer.page-of`, `.footer.page-size`,
  `.footer.page-size-tooltip` and `.footer.prev-page`.

## Why

The old texts said something else ("erase all", "hang", "bigger", "everyone", "for
covering") or were commands where the other labels are nouns. The removed keys belonged to
a pager the grid no longer has.

## Migration

Nothing to do; expect the new texts in screenshots. An app that reads one of the removed
keys through the components-care i18n instance gets the key itself back: use its own
translation instead (`standalone.data-grid.footer.delete` and `.footer.edit` stay for
Delete and Edit).
