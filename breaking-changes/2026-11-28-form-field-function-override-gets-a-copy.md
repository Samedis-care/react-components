# A FormField's function override gets a copy of the field definition

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `backend-components/Form`: `FormField` (`overrides`)

## What changed

A function passed as `overrides` to `FormField` receives a shallow copy of the model's field
definition instead of the model's own definition. Setting a key of its argument and returning
it, such as `(original) => { original.getLabel = () => "Company name"; return original; }`,
now changes this FormField only. The model keeps its definition, so other FormFields, grids,
the form's validators and everything else that reads the model no longer see what a FormField
rendered before them set on its argument.

The copy is shallow: the objects it holds (`type` with its props and settings, `visibility`,
`getRelationModelValues`, `customData`) are still the model's own objects.

## Why

The function got the model's own definition, so a FormField that changed its argument
changed the field for every user of the model afterwards: a grid, another form or a
validator's message showed the label the last rendered FormField had set.

## Migration

Nothing to do for an object override, or for a function that returns a new object
(`(original) => ({ ...original, getLabel })`).

**Required for any app whose function override changes its argument so that the change
reaches the model** (e.g. to relabel the field in a grid as well): put the change into the
model's definition instead. The override now changes only the FormField it is passed to.

**Required for any app whose function override sets the label by assignment
(`original.getLabel = …`) on a field whose validator writes the label into its message**, such
as `validatePresence`: the form validates with the model's definition, not the FormField's, so
the message now names the model's label ("The Last name field is required" under a field the
override labels "Company name"). It named the overridden label only because the override had
changed the model. Give the validator the label it should use:

```ts
validate: (value, values) =>
	validatePresence(value, values, {
		getLabel: () => (values.kind === "company" ? companyLabel : personLabel),
	}),
```

**Required for any app whose override changes an object the definition holds**, e.g.
`original.type.props.placeholder = …` or `original.visibility.edit = …`: that still changes
the model for everyone using it. Replace the object with one of your own (a type configured
like the model's, with the props you change), created once so that the field does not render
again each time the component that passes it renders:

```tsx
const overrides = useMemo(
	() => ({
		type: new ModelDataTypeStringRendererMUI({ placeholder }),
		getLabel: () => label,
	}),
	[placeholder, label],
);

<FormField name={"last_name"} overrides={overrides} />;
```
