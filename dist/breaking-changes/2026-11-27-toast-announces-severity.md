# A toast announces its severity before its text

- **Date:** 2026-11-27
- **Kind:** behavior, type
- **Scope:** `standalone/Toast` (also every toast shown through the Framework's `useToastContext`)

## What changed

A toast now starts its text with its translated severity, which screen readers read
before the title and message: an error toast "This label belongs to another project."
is announced as "Error: This label belongs to another project.", a success toast
"Saved." as "Success: Saved.". Each of the four severities has its word ("Success:",
"Info:", "Warning:", "Error:", in every locale, keys `standalone.toast.severity.*`).

The word is visually hidden, in front of the title and message inside the toast's live
region: nothing changes visibly. It is written into the toast together with the title
and message, a frame after the toast appears. While a toast's title and message are
still loading (skeleton lines), the word is already in.

The word is a new theme style slot and `classes` key, `severityName`
(`ToastClassKey` now includes it).

## Why

The severity was shown only by the toast's color and icon, which screen readers don't
announce (WCAG 1.3.1 Info and Relationships): an error and a warning sounded the same,
and so did a success and an info.

## Migration

- Required for any app that puts the severity into a toast's title or message as a
  prefix (e.g. ``message: `${t("error")}: ${text}` ``): remove the prefix, or the
  severity is read twice ("Error: Error: …"). A message that says what happened in its
  own words ("Device not saved.") stays as it is.
- Required for any app test that compares a toast's whole text: the toast element's
  `textContent` now starts with the severity, so
  `expect(screen.getByRole("status").textContent).toBe("Saved.")` and anchored
  regular expressions (`toHaveTextContent(/^Saved\.$/)`) fail. Expect the severity in
  front (`"Success: Saved."`) or match a substring (`toHaveTextContent("Saved.")`).
  `getByText("Saved.")` still finds the message, since the word is its own element.
- Nothing to do for the look of toasts.
