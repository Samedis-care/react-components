# Tree entries call onAuxClick for the middle button only

- **Date:** 2026-12-10
- **Kind:** behavior
- **Scope:** `standalone/Tree` (`TreeView`, `TreeData.onAuxClick`, `TreeViewRendererProps.onAuxClick`)

## What changed

An entry's `onAuxClick` (`TreeData`) is now called only when the entry is clicked with the
middle button (`event.button === 1`). Browsers fire `auxclick` for every non-primary button,
the right one (which also opens the context menu) and the back and forward buttons of some
mice included, and those used to call it as well.

TreeView passes the renderer a handler that ignores every button but the middle one, so this
holds for the built-in renderers (`TreeViewDefaultRenderer`,
`TreeViewCheckboxSelectionRenderer`, which call it for a click on the icon or the label) and
for a custom renderer that puts `onAuxClick` on its element. The event is the one the browser
fired, with the renderer's element as `currentTarget`. An entry without `onAuxClick` still
passes `undefined`.

## Why

`onAuxClick` is the middle-click handler, as on the menu and schedule entries, and apps pass
it an "open in a new tab" handler. With such a handler, a right click on an entry opened the
entry in a new tab next to the browser's context menu, unless the handler checked the button
itself.

## Migration

Nothing to do for an app whose `onAuxClick` opens the entry in a new tab: a middle click still
does, and a handler that checked `event.button` itself keeps working.

An `onAuxClick` that relied on the right, back or forward button no longer sees them. Handle
the right button with `onContextMenu` on an element of a custom renderer instead.
