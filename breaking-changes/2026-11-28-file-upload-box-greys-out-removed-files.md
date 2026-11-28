# The classic layout greys out a removed file's icon, and an icon that opens its file shows the pointer

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `standalone/FileUpload`: FilePreview (the default export of `Generic/File`) in the
  `box` variant, and so `FileUploadGeneric`'s classic variant and `CrudFileUpload` with it

## What changed

- A file shown `disabled`, which `FileUploadGeneric` does for a stored file marked for removal,
  has its icon or image preview at half opacity in the `box` variant too, as the list variants
  already had. Its restore button stays as it was.
- Over the icon or image preview of a file with a link, the mouse shows the pointer (hand)
  cursor in the `box` variant, as over its name and as in the list variants. The rest of the
  box beside the icon keeps the default cursor.
- Theme: the slot `CcFile.iconWrapper` now has the rules `&.Mui-disabled` (`opacity: 0.5`) and
  `&.Mui-active > *` (`cursor: pointer`).

## Why

`disabled` is documented as "Display grayed-out", but the classic layout ignored it, so only
the struck-through name told a removed file apart. A click on the icon opens the file, but the
cursor did not show that it can be clicked.

## Migration

Nothing to do. Expect the greyed-out icons of removed files in screenshots of the classic
layout.
