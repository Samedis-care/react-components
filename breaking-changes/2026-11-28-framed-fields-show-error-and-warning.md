# Framed fields show an error or a warning on their frame, with the message below it

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `GroupBox`, `FileUpload` (`FileUploadGeneric`), `CrudFileUpload`, `ImageSelector`,
  `ModelDataTypeFilesRenderer`, `ModelDataTypeImageRenderer`,
  `ModelDataTypeStringArrayRendererCC`

## What changed

`GroupBox` takes `error` and `warning`, as an outlined MUI field does:

- `error` draws the frame's border and its title (the asterisk of a required frame too) in
  `palette.error.main`, and gives the fieldset MUI's `Mui-error` class.
- `warning` draws the border in `palette.warning.main` and the title in the same colour,
  darkened (lightened on a dark background) to the 4.5:1 that text needs, as a field with
  `warning` draws its label. The fieldset gets the class `CcGroupBox-warning`. `error` wins
  where both are set.
- Both colours outweigh the theme's `root` and `legend` overrides, as MUI's `Mui-error`
  does. Theme `variants` match `error` and `warning`, `false` when not set.

`FileUpload` (classic and modern), and through it `CrudFileUpload`, and `ImageSelector`
(normal and modern; `profile_picture` has no frame) take `error` and `warning` and hand them
to their frame. A custom `FileUpload` variant gets both in its props.

The library's renderers pass them while the field has an error or a warning message:

- A files or image field in error draws its frame in red, with a warning in orange. The
  message stays below the frame.
- A string list field does the same, and shows its message **below** its frame, where it
  used to be inside the frame after the last entry. The message is still the group's
  description. Its entries keep their own red or orange outline.

## Why

A framed field that failed validation showed red text, but its frame and title stayed
grey, while every outlined field next to it turned its outline and label red. The message
sat below the frame for files and images and inside it for string lists. Now a framed field
looks like an outlined field in the same state: the frame takes the colour, the message is
shown below it.

## Migration

Required for any app that renders a control of its own in a `GroupBox` and shows an error or
warning message for it (a custom renderer of a model type): pass the state to the frame and
render the message after the frame, not inside it. Without it, that frame stays grey next to
the library's framed fields, which now turn red:

```tsx
<>
	<GroupBox
		label={label}
		id={id}
		aria-describedby={describedBy}
		required={visibility.required}
		error={!!errorMsg}
		warning={!!warningMsg}
	>
		{/* the control */}
	</GroupBox>
	<FormHelperTextCC id={messageId} error={!!errorMsg} warning={!!warningMsg}>
		{errorMsg || warningMsg}
	</FormHelperTextCC>
</>
```

Required for any app that shows a validation message next to a `FileUpload`,
`CrudFileUpload` or `ImageSelector` of its own (not rendered by the library's renderers):
pass `error` and `warning` to it as well.

Required for any app whose theme recolours a frame in error or with a warning: the theme's
`root` and `legend` colours no longer apply to it. Style the state instead:

```ts
CcGroupBox: {
	styleOverrides: {
		root: {
			"&.Mui-error": { borderColor: "…", "& > legend": { color: "…" } },
			"&.CcGroupBox-warning:not(.Mui-error)": { borderColor: "…" },
		},
	},
},
```

Required for any app whose tests look for a string list field's message inside its group:
it is now the group's next sibling.
