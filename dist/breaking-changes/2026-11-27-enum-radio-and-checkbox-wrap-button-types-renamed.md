# The wrapButton types of the MUI radio and checkbox enum renderers have names of their own

- **Date:** 2026-11-27
- **Kind:** type
- **Scope:** `backend-integration/Model/Types/Renderers/Material-UI` (`ModelDataTypeEnumRadioRendererMUI`, `ModelDataTypeEnumMultiCheckboxRendererMUI`)

## What changed

- The type of `ModelDataTypeEnumRadioRendererMUI`'s `wrapButton` is named
  `ModelDataTypeEnumRadioRendererMUIWrapButtonFunc`, and that of
  `ModelDataTypeEnumMultiCheckboxRendererMUI`'s `wrapButton` is named
  `ModelDataTypeEnumMultiCheckboxRendererMUIWrapButtonFunc`. Both were named `WrapButtonFunc`,
  which only their own modules (`…/Renderers/Material-UI/RendererEnumRadio` and
  `…/Renderers/Material-UI/RendererEnumMultiCheckbox`) exported. The package root exports both
  new names.
- Both take the enum's values as a type parameter, `string` by default. The renderers pass the
  enum value of each button as `EnumValue<T>`, so `value.value` has the type of the enum's values.

Nothing changes at runtime.

## Why

Two types of the same name cannot both come from the package root, and every public type comes
from there.

## Migration

**Required for any app that imports `WrapButtonFunc`** from one of the two modules: import the
new name from `components-care` instead. TypeScript reports each old import.

```ts
// before
import { WrapButtonFunc } from "components-care/dist/backend-integration/Model/Types/Renderers/Material-UI/RendererEnumRadio";
// after
import { ModelDataTypeEnumRadioRendererMUIWrapButtonFunc } from "components-care";
```

Nothing to do for a `wrapButton` passed inline, `(btn, value) => …`.
