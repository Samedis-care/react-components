# A toast that closes with focus in it gives the focus back

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `standalone/Toast` (also every toast shown through the Framework's `useToastContext`)

## What changed

- When a toast starts to close while keyboard focus is in it, focus goes back to the
  element that had it before it went into the toast. That covers the close button,
  Escape on the toast, the app setting `open` to false and, through `useToastContext`, a
  new toast replacing the one shown. Before, focus stayed in the toast and fell to the
  page (`document.body`) once the close animation had removed it.
- Focus that goes into a toast during its close animation goes back the same way once
  the animation has ended.
- Focus that is not in the toast as it closes stays where it is. If the element it came
  from is gone or cannot take focus (e.g. it is disabled now), focus falls to the page as
  before, and so it does when it came into the toast from the page itself (nothing had
  focus, e.g. Shift+Tab after a click on blank space).
- A closed toast no longer calls `onClose` for a timeout. MUI's Snackbar starts its
  timer again when focus or the pointer leaves the toast, also after it has closed, so
  `onClose` was called a second time half the `autoHideDuration` after the toast had
  closed. Focus going back from the toast leaves it on every keyboard close.

## Why

A keyboard user who closed a toast, or whose focused toast was closed or replaced, ended
up on the page: the next Tab started at the top of the document, and they had to find
their way back to the form (WCAG 2.4.3 Focus Order). MUI's dialogs and menus give the
focus back as they start to close; the toast now does the same.

## Migration

Nothing required in app code. What to expect: after a toast is closed from the keyboard,
focus is on the control the user came from (e.g. Save), with its focus ring. An app test
that closes a focused toast and then expects focus on `document.body`, or that counts the
`onClose` calls of a toast after it has closed, needs to expect the new behavior.
