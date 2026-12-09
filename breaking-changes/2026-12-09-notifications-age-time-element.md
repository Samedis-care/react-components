# Notifications: the default row's age is a `<time>`, and screen readers read the date after it

- **Date:** 2026-12-09
- **Kind:** behavior
- **Scope:** `standalone/Notifications`, the default row (without a `notificationRenderer`)

## What changed

The default row shows a notification's age ("5 minutes ago") in a `<time>` element, whose
`dateTime` is the `created` time in ISO 8601 (UTC), instead of a `<span>`. The date and time
are no longer the age's `aria-label`: they follow the age as visually hidden text, in the
current locale and the browser's time zone, e.g. "5 minutes ago (10/17/2026, 11:44:33 PM)",
so screen readers read them without hovering. The tooltip on the age still shows them on
hover, as before.

A notification with an invalid `created` date shows no age and no date (before: an empty
age with the tooltip "Invalid Date").

## Why

The date and time were only in the age's hover tooltip, which MUI's `Tooltip` set as the
`aria-label` of a plain `<span>`. The age takes no focus, so screen-reader users never got
the tooltip, and a `<span>` may not have an `aria-label`: depending on the screen reader it
was ignored or read instead of the age (WCAG 1.3.1 Info and Relationships).

## Migration

- Nothing required for the default row: it looks as before. Its text content (in tests,
  or text copied from the popover) now has the date in parentheses after the age, and
  styles or tests that select the age as a `span` select a `time` now.
- **Required for any app whose `notificationRenderer` shows the date in a MUI `Tooltip`
  on the age with a string `title`** (as the default row did): screen readers read the date
  instead of the age, or not at all. Give the date as text too, and keep the tooltip out of
  the age's name: `describeChild`, and the date as an element, not a string.

```tsx
import { Tooltip } from "@mui/material";
import { visuallyHidden } from "@mui/utils";
import {
	NotificationData,
	timestampToAge,
	useAgeTick,
	useCurrentLocale,
} from "components-care";

const Row = (notification: NotificationData) => {
	const locale = useCurrentLocale();
	useAgeTick(notification.created);
	const date = notification.created.toLocaleString(locale);
	return (
		<div>
			{notification.message}
			<Tooltip describeChild title={<>{date}</>}>
				<time dateTime={notification.created.toISOString()}>
					{timestampToAge(notification.created)}
				</time>
			</Tooltip>
			<span style={visuallyHidden}>{` (${date})`}</span>
		</div>
	);
};
```
