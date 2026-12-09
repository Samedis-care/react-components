# ColorInput's picker draws its field captions and borders darker

- **Date:** 2026-12-09
- **Kind:** behavior
- **Scope:** `standalone/UIKit` (ColorInput), and through it every model field of the
  color type (`ModelDataTypeColorRendererCC`)

## What changed

The text fields of ColorInput's color picker and their captions (HEX; R, G, B, A;
H, S, L, A) have darker colors on the picker's white:

| Part                 | Before            | After             |
| -------------------- | ----------------- | ----------------- |
| Captions below       | `#969696`, 2.96:1 | `#666666`, 5.74:1 |
| Border of each field | `#dadada`, 1.40:1 | `#949494`, 3.03:1 |

The new colors are those of MUI's light theme on white: the captions take the
secondary text color (`rgba(0, 0, 0, 0.6)`), and the borders the underline of MUI's
standard input (`rgba(0, 0, 0, 0.42)`). They don't follow the theme, as the picker stays
white in a dark theme too.

## Why

The captions failed the 4.5:1 that text needs (WCAG 1.4.3), and the borders, the only
thing that shows where a field is, failed the 3:1 that a control's boundary needs
(WCAG 1.4.11). Low-vision users could barely see either.

## Migration

Nothing to do. Expect darker captions and field borders in screenshots of the open
picker.
