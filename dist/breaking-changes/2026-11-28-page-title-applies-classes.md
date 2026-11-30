# PageTitle applies its `classes`

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `non-standalone/PageTitle`

## What changed

A `classes` prop passed to `PageTitle` reaches MUI's `Typography`, which puts the class names
on the heading as it does without the wrapper:
`<PageTitle classes={{ root: "my-title", h1: "my-h1" }}>Devices</PageTitle>` renders an `<h1>`
with `my-title`, and with `my-h1` while its variant is `h1`.

Class names that a theme sets through `defaultProps.classes` of `CcPageTitle` apply as well. As
on MUI's components, a `classes` prop replaces the theme's `classes`; the two are not merged.

Before, PageTitle dropped `classes` although TypeScript accepted it; `className` and `sx`
already reached the heading.

## Why

PageTitle takes the props of MUI's `Typography`, `classes` included, so a class name passed to
it has to reach the heading, as it does on MUI's own `Typography`.

## Migration

Nothing required. Code that passes `classes` to `PageTitle`, or a theme that sets
`defaultProps.classes` of `CcPageTitle`, gets those class names, and the styles that target
them, now: check that these headings look as intended.
