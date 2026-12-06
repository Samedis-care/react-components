# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
pnpm run build           # Compile TypeScript to dist/ and copy assets
pnpm run lint            # Lint src/ and test/ with ESLint
pnpm run lint-fix        # Auto-fix lint issues
pnpm run storybook       # Start Storybook dev server (port 6006)
pnpm run test            # Run all tests (unit + stories)
pnpm run test:unit       # Run unit tests only (test/**/*.test.{ts,tsx})
pnpm run test:stories    # Run story-based component tests only
pnpm run test:watch      # Run tests in watch mode
pnpm run docgen          # Generate TypeDoc documentation
```

## Architecture

This is a Material-UI v9 based React component library published as `components-care`. It's organized into five tiers that build on each other:

1. **`src/standalone/`** — Controlled UI components with no external dependencies; the pure view layer
2. **`src/framework/`** — Application framework wiring: i18n (i18next), theming (MUI), data fetching (React Query), permissions, dialogs, error tracking (Sentry optional)
3. **`src/non-standalone/`** — Framework-dependent UI components (require the Framework context)
4. **`src/backend-integration/`** — Data layer abstractions: `Connector`, `Model`, `Store` backed by React Query
5. **`src/backend-components/`** — Backend-connected UI components (Form, DataGrid, FileUpload, Selector, CRUD) that wire standalone views to backend-integration models

All exports are aggregated in `src/index.ts`. Theme slot overrides for all components are declared in `src/theme-def.ts` using MUI's module augmentation pattern with the `Cc<ComponentName>` naming convention.

## Component Conventions

- All components must be wrapped with `React.memo`. Name the inner function before wrapping — anonymous memo components are rejected.
- Avoid inline functions/objects in render; use `useCallback`/`useMemo` or static variables.
- Component styling uses MUI's `styled()`; props are resolved with `useCCThemeProps()` (`src/utils/internal/useCCThemeProps.ts`), not MUI's `useThemeProps()`, which ignores `theme.components.mergeClassNameAndStyle`. No global CSS or inline styles.
- Each component folder exports via its own `index.ts`. Do not mix component definitions and re-export indexes in the same file.
- Storybook stories are required for all visible components.
- `@ts-ignore` requires an explanatory comment.
- Style names follow `Cc<ComponentName>` to avoid collisions in MUI theme.
- All `IconButton` elements must have an `aria-label` attribute for accessibility.
- Every new component and every change is held to the **review checklist in
  [`CONTRIBUTING.md`](CONTRIBUTING.md#review-checklist)**: correctness (edge cases, prop
  changes after mount, effect cleanup, latest callbacks, async races, no unhandled
  rejections), structure (DataGrid as the reference, no `ownerState`, applied `classes`,
  root exports, `forwardRef`), accessibility (WCAG 2.2 AA: names, keyboard, visible focus,
  focus never lost, announcements, 320 px reflow, translated labels), JSDoc on every prop,
  and tests. Go through it before calling a change done.

## Adding a New Component

1. Decide which tier it belongs to (standalone → non-standalone → backend-component).
2. Create a folder under the appropriate `src/<tier>/` directory with its own `index.ts`.
3. Export it from the parent tier's `index.ts`.
4. Register theme overrides in `src/theme-def.ts`.
5. Add a Storybook story capturing all props via controls/actions, with `play` functions and axe in error mode.
6. Write JSDoc for the component, its props interface and every prop, and go through the review checklist in `CONTRIBUTING.md`.

## Testing

- **Unit tests** live in `test/standalone/` — run with `pnpm run test:unit`
- **Story tests** use Storybook's Vitest addon with Playwright browser mode — run with `pnpm run test:stories`
- Stories support `play` functions for interaction tests (click, type, assert). Import `fn`/`expect` from `storybook/test`. Use `fn()` only in `args`, never inside render functions.
- Stories run axe in error mode: `parameters: { a11y: { test: "error" } }` (the global default in `.storybook/preview.ts` is `"todo"`, which only reports). Disable a single rule only with a comment saying why.
- Pick the level that can observe the behavior: jsdom for logic, rendering and ARIA; a story for layout, focus, keyboard and real events; `globals: { viewport: { value: "mobile1", isRotated: false } }` for xs-only UI.
- Check every new assertion once by breaking it (flip the expectation, see it fail). No whole-tree snapshots, no real sleeps, no timers left pending when a file ends. A bug fix comes with a test that failed before it.
- `preview.ts` wraps all stories in MUI `ThemeProvider` via `createElement`

## CI/CD

- **PR checks**: lint + unit tests + build (`.github/workflows/pull-request.yml`)
- **Push to master**: lint + unit tests + build → publish dist to `master_dist` branch → deploy Storybook + TypeDoc to GitHub Pages (`.github/workflows/main.yml`)
- GitHub Pages serves: `/storybook/` (component library) and `/typedoc/` (API docs)

## Breaking Changes

Backward compatibility is not required — prefer the clean API. Every breaking change
gets its own file in `breaking-changes/` (`YYYY-MM-DD-<slug>.md`) plus a row in
`breaking-changes/README.md`. Behavioral changes count: new UI rendered by default, a
changed default, or a previously ignored prop starting to take effect.

## i18n

Translation files live in `src/assets/i18n/<lang>/translation.json`, one folder per
locale. `en` is the source language and the fallback, so a key missing from another locale
silently renders in English — when you add a key, add it to **every** locale, not just
`en`. Edit the JSON directly; see [`src/assets/i18n/README.md`](src/assets/i18n/README.md)
for the translation platform and for adding a new language.

The library's i18next instance is exported as `ComponentsCareI18n` (defined in `src/i18n.ts`).
