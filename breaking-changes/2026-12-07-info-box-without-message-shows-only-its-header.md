# An InfoBox without a message shows only its header

- **Date:** 2026-12-07
- **Kind:** behavior, type
- **Scope:** `standalone/InfoBox`

## What changed

A box whose `message` renders nothing (not set, `null`, `undefined`, `false`, `true`, `""`,
or an array of only these) is a heading-only notice:

- It shows its header alone. While `expanded`, `defaultExpanded` or `alwaysExpanded` was
  `true`, it used to show an empty 18px strip with a grey border below the header.
- Its header is static, as the header of a forced box: no button, no `aria-expanded`, no
  tab stop, no chevron, and a click calls no `onChange`. It used to be a toggle that opened
  and closed nothing.
- It has no message panel (`details`, `detailsText`) and no region. Neither the root nor the
  header has `Mui-expanded`, also while `alwaysExpanded` is `true`; both keep the state
  classes (`CcInfoBox-status…`, `CcInfoBox-alwaysExpanded`).
- A message set later brings back the toggle (or a forced box's panel), in the state the box
  had: `expanded`, or the state the user last toggled to. A header that has keyboard focus
  when the message comes or goes passes the focus on to the header that replaces it.
- `message` is optional in `InfoBoxProps`.

`0` is a message, and so is every element, also one that renders nothing (e.g. a component
that returns `null`): it still opens an empty panel, so pass `null` instead.

## Why

A box without a message has nothing to show and nothing to open. The empty panel looked
like a rendering fault, and the toggle was a tab stop that told screen reader users it
opened content that does not exist.

## Migration

Required for any app whose tests find the header of a box without a message as a button
(`getByRole("button", { name: heading })`) or click it to open the box: find it as the
heading (`getByRole("heading", { name: heading })`). There is nothing to open.

Required for any app whose theme styles the header of a box without a message through
`components.MuiAccordionSummary`, a `.MuiAccordionSummary-root` / `.MuiButtonBase-root`
selector inside the box, or `Mui-expanded`: style the `summary` slot
(`components.CcInfoBox.styleOverrides.summary`) instead, which the static header has too.

Required for any app with screenshots or visual tests of a box without a message: expect
its header alone, without the strip below it and without the chevron.

Nothing to do for an app that renders a box only when its message is set
(`{message != null && <InfoBox heading={heading} message={message} />}`); it may pass the
message unguarded now if a heading-only notice is what it wants.
