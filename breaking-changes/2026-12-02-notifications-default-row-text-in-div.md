# Notifications: the default row's message and origin are in a `<div>`, not a `<p>`

- **Date:** 2026-12-02
- **Kind:** behavior
- **Scope:** `standalone/Notifications`, the default row (without a `notificationRenderer`)

## What changed

The default row shows a notification's `message`, and its `origin` with the age, each in a
`<div>` (MUI `Typography` with `component="div"`). Before, each was in a `<p>`. They keep
their `MuiTypography-body1` and `MuiTypography-body2` classes and their look.

## Why

`message` and `origin` are React nodes and may be block content, e.g. a heading and
paragraphs. Inside a `<p>` that is invalid HTML: React logged "In HTML, `<div>` cannot be a
descendant of `<p>`", and an HTML parser, as in server rendering and hydration, closes the
paragraph before the block content and splits the row.

## Migration

- Nothing required for the look.
- A theme or `sx` that styles the message or the origin line by its element (`& p`) no
  longer matches it. Select its class instead: `& .MuiTypography-body1` for the message,
  `& .MuiTypography-body2` for the origin and age.
