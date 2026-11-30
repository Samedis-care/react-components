# A collapsible InfoBox shows a chevron

- **Date:** 2026-11-28
- **Kind:** behavior, type, theme
- **Scope:** `standalone/InfoBox`

## What changed

- The header of a box the user can toggle (`alwaysExpanded` not `true`) shows the chevron of
  MUI's Accordion (`ExpandMore`) at its end, 8px after the heading, in the heading's color. It
  points down while the box is closed and turns in place to point up while it is open, with
  MUI's Accordion transition. It is hidden from assistive technology, which reads the header's
  `aria-expanded`. A forced box (`alwaysExpanded`) shows none.
- The heading of a box the user can toggle is 32px narrower (the chevron and its gap), so a
  long heading can wrap one word earlier.
- New prop `expandIcon`, like MUI AccordionSummary's: another icon for the chevron, or `null`
  for none. Default `<ExpandMore />`. A theme sets it for every box through
  `components.CcInfoBox.defaultProps.expandIcon`.
- New class key `expandIcon` (`classes.expandIcon`,
  `components.CcInfoBox.styleOverrides.expandIcon`): the `<span>` around the chevron.

## Why

A collapsible box looked like a forced one. Only the pointer cursor showed that its header
opens it, touch devices show no cursor, so users could not tell which box hides content. The
chevron is the sign MUI's Accordion uses for a header that opens and closes content.

## Migration

Required for any app that shows a notice the user should not close as a box with `expanded`
and no `onChange`: pass `alwaysExpanded` instead and drop `expanded`. Otherwise the box shows a
chevron that points up, but a click on the header changes nothing.

```tsx
// before
<InfoBox status="warning" heading={heading} message={message} expanded />
// after
<InfoBox status="warning" heading={heading} message={message} alwaysExpanded />
```

Required for any app that wants a box the user can toggle without the chevron: pass
`expandIcon={null}`, or set it for every box in the theme:

```tsx
createTheme({ components: { CcInfoBox: { defaultProps: { expandIcon: null } } } });
```

Required for any app with screenshots or visual tests of a box the user can toggle: expect
the chevron at the end of its header.
