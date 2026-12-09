# SignDialog's buttons and SignPad's info button draw a keyboard focus ring; SignDialog keeps its edge in forced colors

- **Date:** 2026-12-09
- **Kind:** behavior
- **Scope:** `non-standalone/Dialog/SignPadDialog` (SignDialog, also the dialog SignaturePad
  opens), `standalone/SignPad` (the info button of `openInfo`, also in SignaturePad)

## What changed

While one of these buttons has keyboard focus (MUI's `Mui-focusVisible`), it draws a 2px
solid outline in `palette.primary.main`:

- Save Changes and Clear signature of SignDialog: 2px outside the button, where MUI's own
  ring sits, as the buttons of the library's other dialogs do.
- The close button of SignDialog and the info button of the SignPad tile: around their
  circle, as the close button of `DialogTitle` does.

MUI's focus ripple stays, and a mouse click shows no ring. The tile's own button already
drew a ring.

In forced-colors mode (Windows High Contrast) the paper of SignDialog draws a 1px
`CanvasText` border, as the library's other dialogs do. Without forced colors the paper
looks as before.

When the theme sets MUI's `focusVisible` option, MUI draws that ring on these buttons, and
they add none of their own.

## Why

MUI's focus ripple, a faint disc at 30% of the text color, was the only sign of keyboard
focus: about 1.3:1 to 1.6:1 against the dialog and the tile, below the 3:1 that WCAG 1.4.11
asks of a focus indicator, and forced colors do not draw it. The ring has 4.6:1 on the white
dialog and 4.2:1 on the tile's grey, and forced colors keep outlines. They also drop the
paper's shadow, which was all that set the dialog apart from the page behind it.

## Migration

Nothing to do, but expect the ring in screenshots of a sign dialog or a tile whose button
has keyboard focus. To restyle the ring of the close button, override `&.Mui-focusVisible`
in `theme.components.CcSignPadDialog.styleOverrides.closeButton`; for the info button,
`& .Mui-focusVisible` in `theme.components.CcSignPad.styleOverrides.infoDiv`. To change the
ring of every button, set MUI's `focusVisible` theme option.
