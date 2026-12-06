import React, {
	CSSProperties,
	useCallback,
	useEffect,
	useId,
	useMemo,
	useRef,
	useState,
} from "react";
import { Notifications as NotificationsIcon } from "@mui/icons-material";
import {
	Badge,
	BadgeProps,
	Box,
	Divider,
	Grid,
	IconButton,
	IconButtonProps,
	Popover,
	PopoverOrigin,
	PopoverOwnerState,
	PopoverPaper,
	PopoverProps,
	styled,
	SxProps,
	Theme,
	Tooltip,
	Typography,
} from "@mui/material";
import useCCThemeProps from "../../utils/internal/useCCThemeProps";
import InfiniteScroll, { InfiniteScrollProps } from "../InfiniteScroll";
import timestampToAge from "../../utils/timestampToAge";
import useAgeTick from "../../utils/useAgeTick";
import useCCTranslations from "../../utils/useCCTranslations";
import useCurrentLocale from "../../utils/useCurrentLocale";
import visuallyHidden from "../../utils/internal/visuallyHidden";

/**
 * One notification, as the app passes it in `notifications` (e.g. converted
 * from an API record) and as a `notificationRenderer` gets it as its props.
 * Not named `Notification`: that is the browser's global type of the Web
 * Notifications API, which a file that uses the name without importing it
 * would get instead.
 */
export interface NotificationData {
	/**
	 * An unique identifier for the notification
	 */
	id: string;
	/**
	 * An optional image for the notification (URL)
	 */
	image?: string;
	/**
	 * The main message of the notification. The default row shows it in a
	 * `<div>` with MUI `Typography`'s `body1` text style, so it may be text or
	 * block content, e.g. a heading and paragraphs.
	 */
	message: React.ReactNode;
	/**
	 * The sub message of the notification, e.g. the sender. The default row
	 * shows it before the notification's age, in a `<div>` with `Typography`'s
	 * `body2` text style, so it may be text or block content; after block
	 * content the age starts a line of its own.
	 */
	origin?: React.ReactNode;
	/**
	 * When the notification was created. The default row shows its age, e.g.
	 * "5 minutes ago", which advances while the row is shown, in a `<time>`
	 * element whose `dateTime` is the creation time in ISO 8601 (UTC). The
	 * date and time, in the current locale and the browser's time zone, follow
	 * the age as visually hidden text, so screen readers read them without
	 * hovering, and show in a tooltip while the pointer rests on the age. An
	 * invalid date shows neither the age nor the date.
	 */
	created: Date;
	/**
	 * When the notification expires. From then on it is left out of the list
	 * and of the unread count the badge infers (an `unreadCount` you pass is
	 * not reduced): Notifications renders again at that time, so it leaves
	 * also while nothing else changes. An invalid date counts as expired; a
	 * notification without `expires` does not expire.
	 */
	expires?: Date;
	/**
	 * Has the user already read the notification? The default row shows the
	 * message of an unread one in bold and dims a read one, so new
	 * notifications stand out by more than lightness, and starts an unread one
	 * with the visually hidden text "Unread" (translated), so screen readers
	 * say which notifications are new.
	 */
	read: boolean;
}

/**
 * Props of {@link Notifications}. Theme defaults go in
 * `theme.components.CcNotifications.defaultProps`.
 */
export interface NotificationsProps {
	/**
	 * Properties to pass to the notification count badge. A `badgeContent` of
	 * your own changes only what the badge shows: the bell's accessible name
	 * keeps the unread count (see `IconButtonProps`).
	 */
	BadgeProps?: BadgeProps;
	/**
	 * Props for the MUI `Popover` that lists the notifications, spread over the
	 * defaults `anchorOrigin` bottom/right and `transformOrigin` top/right (the
	 * popover opens below the bell, right edges aligned). `open`, `anchorEl`
	 * and `onClose` are managed internally.
	 *
	 * The paper is `min(400px, 100% - 32px)` wide by default: 400px, and on a
	 * window narrower than 432px the window's width less 16px on each side.
	 * Set another width with e.g. `{ slotProps: { paper: { sx: { width: 600 } } } }`,
	 * here or, for every Notifications that passes no `PopoverProps` of its
	 * own, in the theme's `CcNotifications.defaultProps.PopoverProps`; MUI
	 * keeps it 16px from the window edges. A paper width in the theme's
	 * `MuiPopover.styleOverrides.paper` does not apply: the default width
	 * outranks it. The theme's other `MuiPopover` paper settings do apply
	 * (`styleOverrides.paper`, `defaultProps.slotProps.paper`). Keep it a
	 * fixed width: MUI repositions the paper after every render while it is
	 * open, and a paper sized by its content (`width: "auto"`) gets wider each
	 * time. `slots` is merged into the defaults, so only a `slots.paper` of
	 * your own replaces the default paper and its width; one in the theme's
	 * `MuiPopover.defaultProps.slots` does not.
	 *
	 * The paper is a modal dialog named by the popover's "Notifications"
	 * heading: `role="dialog"`, `aria-modal` and `aria-labelledby` (the
	 * heading's id). A `slotProps.paper` of your own (an object, or a function
	 * of the owner state) is spread over these, so it can change them, e.g.
	 * name the dialog by another element with `aria-labelledby`. The paper's
	 * `id` is managed internally: the bell's `aria-controls` refers to it.
	 */
	PopoverProps?: Omit<PopoverProps, "open" | "onClose" | "anchorEl">;
	/**
	 * Props to pass to the icon button. `aria-haspopup`, `aria-expanded` and
	 * `aria-controls` are managed internally: the bell says that it opens a
	 * dialog, whether that is open, and while it is, which element it is.
	 *
	 * The bell's accessible name is "Notifications" and, while anything is
	 * unread, the unread count: "Notifications, 2 unread" (translated, with
	 * the language's plural forms). It gives the exact count, also above 99
	 * where the badge shows "99+". An `aria-label` of your own replaces the
	 * whole name, the badge's number included: put the count into it.
	 */
	IconButtonProps?: Omit<
		IconButtonProps,
		"onClick" | "aria-haspopup" | "aria-expanded" | "aria-controls"
	>;
	/**
	 * Callback which is fired by the infinite scroll to load old notifications
	 *
	 * Called while the popover is open and the list is near its bottom (see
	 * InfiniteScroll's `loadMoreBottom`): when it is scrolled there, and when
	 * the popover opens or a new `notifications` array arrives while the
	 * notifications do not fill the list. Not called while the popover is
	 * closed or closes: a call that still waits then is dropped. Return
	 * early once there is nothing more to load.
	 */
	loadRead: NonNullable<InfiniteScrollProps["loadMoreBottom"]>;
	/**
	 * Callback which is fired by the infinite scroll to load new (unread) notifications
	 * Should load the oldest unread notifications
	 *
	 * Called when the list is scrolled to its top, and once when the popover
	 * opens and the notifications fill the list (see InfiniteScroll's
	 * `loadMoreTop`). Add what it loads to the start of `notifications`: the
	 * new notifications stay out of view above the ones shown until the user
	 * scrolls up. Pass `undefined` while there is nothing more to load. Like
	 * `loadRead`, it is only called while the popover is open.
	 */
	loadUnread: InfiniteScrollProps["loadMoreTop"] | undefined;
	/**
	 * Load the latest notifications. Called on mount, at `refreshInterval` and
	 * on window focus. Each call uses the latest function passed: a new
	 * function (e.g. an inline one on every render) neither calls it nor
	 * restarts the interval, so it need not be stable.
	 *
	 * Return the promise of the load (an async function does): the unread
	 * count the first load (the call on mount) brings is then not announced
	 * as new notifications (see `disableAnnouncement`). A function that
	 * returns nothing counts as done on mount, so a count it brings later is
	 * announced. The component does not catch a rejection of the promise:
	 * handle errors inside `loadLatest`.
	 */
	loadLatest: () => void | Promise<unknown>;
	/**
	 * Delay between `loadLatest` calls in ms: a positive number up to 2^31 - 1
	 * (about 24.8 days, the longest timer delay browsers support). `0`
	 * switches polling off, and so does any longer delay, `Infinity` included;
	 * `loadLatest` is then still called on mount and on window focus. A
	 * negative number or `NaN` uses the default. A change restarts the
	 * interval, without an immediate call.
	 * @default 60000
	 */
	refreshInterval?: number;
	/**
	 * A custom notification renderer (optional): renders one row, the content
	 * of a list item. Notifications renders the rows as a list, each in an
	 * `<li>` (theme slot `listItem`) of a `<ul>` (`list`), so the renderer
	 * returns flow content, not an `<li>` of its own. The list item is
	 * `position: relative`: it is the containing block of what the row
	 * positions absolutely.
	 *
	 * A renderer that shows whether a notification is read (dimmed, bold, a
	 * dot) has to say it in text too, as the default row does: e.g. a visually
	 * hidden "Unread" at the start of an unread row. Dimming alone is not
	 * enough: it is a step in lightness, which users with low vision or a
	 * color vision deficiency may not see, so the default row also shows the
	 * message of an unread notification in bold.
	 *
	 * A renderer that shows the notification's age, computed during render
	 * (e.g. with `timestampToAge`), calls `useAgeTick(created)` as the default
	 * row does, so the age advances while the row is shown: Notifications
	 * itself does not keep the ages current.
	 *
	 * A renderer that shows the date and time in a tooltip on the age gives
	 * them as text too, as the default row does (visually hidden after the
	 * age): the age takes no focus, so screen readers never get the tooltip.
	 * Pass MUI's `Tooltip` `describeChild` and the date as an element
	 * (`title={<>{date}</>}`): with a string title, Tooltip puts the date into
	 * the age's `aria-label` (without `describeChild`) or `title` (with it),
	 * and screen readers read the date instead of the age, or twice.
	 * @param notification The notification to render
	 */
	notificationRenderer?: React.ComponentType<NotificationData>;
	/**
	 * The notifications to display (should be updated by loadMore)
	 *
	 * The rows render again when this array, `notificationRenderer` or the
	 * list's `classes` change, or a notification expires; other renders of
	 * Notifications leave them as they are. Pass a new array, with a new
	 * object for a notification that changed, rather than changing one in
	 * place. Keep the array while nothing changed: a new one lets the list
	 * check again whether it needs more (see `loadRead`).
	 */
	notifications: NotificationData[];
	/**
	 * Number of unread notifications, shown by the badge and part of the bell's
	 * accessible name ("Notifications, 2 unread"). When omitted, the number of
	 * the non-expired `notifications` with `read: false`. `0` hides the badge
	 * and leaves the name "Notifications". A rise is announced as new
	 * notifications (see `disableAnnouncement`).
	 */
	unreadCount?: number;
	/**
	 * Switches off the announcement of new notifications.
	 *
	 * By default, when the unread count rises, a visually hidden polite status
	 * region (`role="status"`, theme slot `announcement`) says by how much,
	 * e.g. "1 new notification" (translated, with the language's plural
	 * forms): screen-reader users learn of a notification that arrives while
	 * they work elsewhere on the page, as sighted users see the badge change.
	 * The text is removed after a few seconds. Not announced: the count on
	 * mount, the count the first `loadLatest` brings (when it returns the
	 * load's promise), a falling count, and a rise while this is set.
	 *
	 * The component only sees the count, so any rise is announced, also one
	 * that brings no new notification (e.g. an `unreadCount` that changes from
	 * the number of loaded notifications to the server's total after the
	 * first load). While the popover is open, the page behind it, the status
	 * region included, is hidden from assistive technology.
	 *
	 * Set it for every Notifications in the theme's
	 * `CcNotifications.defaultProps`.
	 * @default false
	 */
	disableAnnouncement?: boolean;
	/**
	 * Event handler which fires when the user opens the notifications
	 */
	onOpen?: React.EventHandler<React.MouseEvent<HTMLButtonElement>>;
	/**
	 * Custom CSS class to apply
	 */
	className?: string;
	/**
	 * Custom styles
	 */
	classes?: Partial<Record<NotificationsClassKey, string>>;
}

/** The longest delay browsers support for a timer (about 24.8 days) */
const MAX_TIMER_DELAY = 2 ** 31 - 1;
const DEFAULT_REFRESH_INTERVAL = 60000;
/**
 * How long the announcement of new notifications stays in the status region:
 * then it is removed, so the region holds no outdated text and the next
 * announcement is a new text, also when it reads the same.
 */
const ANNOUNCEMENT_DURATION = 7000;
/** The longest wait between two checks for an expired notification */
const MAX_EXPIRY_CHECK_DELAY = 60000;

/**
 * When a notification expires, in milliseconds since the epoch: `Infinity`
 * without an `expires`, `NaN` for an invalid date, which counts as expired
 * @param notification The notification
 */
const getExpiry = ({ expires }: NotificationData): number =>
	expires ? Number(expires) : Infinity;

/**
 * The delay of the polling interval for a `refreshInterval`, or `null` for no
 * polling. Browsers convert a delay to a 32-bit integer: they run `0`, `NaN`,
 * `Infinity` and negative numbers at their minimum delay of a few ms, and wrap
 * values of 2^31 and more around (2^31 itself to a negative number), so none
 * of them may reach `setInterval`.
 * @param refreshInterval The prop value
 */
const getPollingDelay = (
	refreshInterval = DEFAULT_REFRESH_INTERVAL,
): number | null => {
	if (refreshInterval === 0 || refreshInterval > MAX_TIMER_DELAY) return null;
	if (!(refreshInterval > 0)) return DEFAULT_REFRESH_INTERVAL; // negative, NaN
	return refreshInterval;
};

const anchorOrigin: PopoverOrigin = {
	vertical: "bottom",
	horizontal: "right",
};

const transformOrigin: PopoverOrigin = {
	vertical: "top",
	horizontal: "right",
};

/**
 * The popover's paper: MUI's own `PopoverPaper` with a fixed width. Without
 * one the paper shrinks to fit between its left edge and the window edge, and
 * MUI's repositioning after every render while it is open moves that edge
 * 16px further left: the paper would grow with every render and touch the
 * window edge.
 *
 * Built on `PopoverPaper` on purpose, as MUI's `Menu` builds its paper: MUI's
 * paper styles, the `.MuiPopover-paper` class and the theme's `MuiPopover`
 * paper overrides stay, except a `width` there, which this default outranks
 * (as `Menu`'s `maxHeight` outranks one). It is not a `CcNotifications` theme
 * slot: a width for every Notifications goes through
 * `CcNotifications.defaultProps.PopoverProps`.
 */
const NotificationsPaper = styled(PopoverPaper)({
	width: "min(400px, 100% - 32px)",
});

const defaultImageStyle: CSSProperties = {
	width: "auto",
	height: 96,
	borderRadius: "100%",
};

const unreadStyle: CSSProperties = {};

const readStyle: CSSProperties = {
	...unreadStyle,
	opacity: 0.7,
};

/**
 * The default row's message while unread: bold, the theme's
 * `typography.fontWeightBold`. The read rows' dimming is a step in lightness
 * only, which users with low vision or a color vision deficiency may not see
 * (WCAG 1.4.1 Use of Color).
 */
const unreadMessageSx: SxProps<Theme> = { fontWeight: "fontWeightBold" };

/**
 * The default row's "Unread", which only screen readers read: the row's look
 * (a bold message, a dimmed read row) is not seen by them. It sits in the top
 * left corner of the list item.
 */
const UnreadLabel = styled("span")(visuallyHidden);

/**
 * The default row's date and time after the age, which only screen readers
 * read: the age's tooltip, which shows them, needs a pointer to rest on the
 * age, which takes no focus. It sits in the top left corner of the list item.
 */
const CreatedLabel = styled("span")(visuallyHidden);

const DefaultRenderer = (
	notification: NotificationData,
): React.ReactElement => {
	const locale = useCurrentLocale();
	const { t } = useCCTranslations();
	// renders the row again whenever its age can have changed, so the age
	// advances while the row is shown
	useAgeTick(notification.created);
	const { created } = notification;
	// an invalid date has no age, and toISOString would throw for it
	const createdValid = Number.isFinite(created.getTime());
	const createdText = createdValid ? created.toLocaleString(locale) : "";
	return (
		<Box
			sx={{ p: 2 }}
			style={notification.read ? readStyle : unreadStyle}
			key={notification.id}
		>
			{!notification.read && (
				// the space parts it from the message where text is joined
				// without layout, e.g. when the popover's text is copied
				<UnreadLabel>{`${t("standalone.notifications.unread")} `}</UnreadLabel>
			)}
			<Grid container spacing={2}>
				<Grid size="grow">
					{notification.image && (
						<img style={defaultImageStyle} src={notification.image} alt={""} />
					)}
				</Grid>
				<Grid size={9}>
					<Box sx={{ py: 2 }}>
						<Grid container spacing={2}>
							{/* message and origin may be block content (a heading,
							paragraphs), which a <p>, Typography's default element,
							cannot hold: both are in a <div> with the same text style */}
							<Grid size={12}>
								<Typography
									component={"div"}
									sx={notification.read ? undefined : unreadMessageSx}
								>
									{notification.message}
								</Typography>
							</Grid>
							<Grid size={12}>
								<Typography component={"div"} variant={"body2"}>
									<React.Fragment>
										{notification.origin && <>{notification.origin} </>}
									</React.Fragment>
									{createdValid && (
										<>
											{/* the title is an element, not a string: a string
											would become the age's aria-label, or with
											describeChild its title attribute, and screen
											readers would read the date instead of the age, or
											twice with the text after it */}
											<Tooltip describeChild title={<>{createdText}</>}>
												<time dateTime={created.toISOString()}>
													{timestampToAge(created)}
												</time>
											</Tooltip>
											<CreatedLabel>{` (${createdText})`}</CreatedLabel>
										</>
									)}
								</Typography>
							</Grid>
						</Grid>
					</Box>
				</Grid>
				<Grid size={12}>
					<Divider />
				</Grid>
			</Grid>
		</Box>
	);
};

const StyledInfiniteScroll = styled(InfiniteScroll, {
	name: "CcNotifications",
	slot: "notificationArea",
})({
	height: "50vh",
	overflow: "auto",
});

// the rows as a list: screen readers say how many there are and move from row
// to row. Without markers, as MUI's List: role="list" keeps the list role,
// which WebKit drops from a list styled list-style: none.
const StyledList = styled("ul", {
	name: "CcNotifications",
	slot: "list",
})({
	listStyle: "none",
	margin: 0,
	padding: 0,
});

// a row, positioned as MUI's ListItem is, so what the row positions
// absolutely (the default row's visually hidden "Unread") stays in it
const StyledListItem = styled("li", {
	name: "CcNotifications",
	slot: "listItem",
})({
	position: "relative",
});

const StyledHeader = styled(Typography, {
	name: "CcNotifications",
	slot: "header",
})({}) as typeof Typography;

// announces new notifications (a live region must exist before its text
// changes, so it is rendered while announcements are on)
const StyledAnnouncement = styled("span", {
	name: "CcNotifications",
	slot: "announcement",
})(visuallyHidden);

/**
 * Theme style slots of Notifications
 * (`components.CcNotifications.styleOverrides.<slot>`), and the keys of its
 * `classes` prop:
 * - `notificationArea`: the scroll container in the popover, which holds the
 *   list
 * - `list`: the list of notifications, a `<ul>` without markers, margin or
 *   padding. Not rendered while there are no notifications.
 * - `listItem`: each row's `<li>`, `position: relative`. It holds the row
 *   the default or a custom renderer (`notificationRenderer`) renders.
 * - `header`: the popover's "Notifications" heading
 * - `announcement`: the visually hidden status region that announces new
 *   notifications (see `disableAnnouncement`)
 */
export type NotificationsClassKey =
	"notificationArea" | "list" | "listItem" | "header" | "announcement";

/** An announcement of new notifications */
interface Announcement {
	/** By how much the unread count rose */
	count: number;
	/** Tells announcements apart: each one is a new element */
	id: number;
}

const Notifications = (inProps: NotificationsProps) => {
	const props = useCCThemeProps({ props: inProps, name: "CcNotifications" });
	const { t } = useCCTranslations();
	const headerId = useId();
	const dialogId = useId();

	const [anchor, setAnchor] = useState<HTMLElement | null>(null);
	const open = anchor !== null;
	const {
		onOpen,
		loadLatest,
		loadRead,
		loadUnread,
		refreshInterval,
		unreadCount,
		disableAnnouncement,
		classes,
		className,
		IconButtonProps,
		PopoverProps: popoverProps,
	} = props;

	const customPopoverSlots = popoverProps?.slots;
	const popoverSlots = useMemo(
		() => ({
			...customPopoverSlots,
			paper: customPopoverSlots?.paper ?? NotificationsPaper,
		}),
		[customPopoverSlots],
	);

	const customPopoverSlotProps = popoverProps?.slotProps;
	// the paper is a modal dialog (focus trap, the page behind is hidden from
	// assistive technology) named by its heading. The caller's paper props go
	// over these, except the id the bell's aria-controls refers to.
	const popoverSlotProps = useMemo((): PopoverProps["slotProps"] => {
		const customPaper = customPopoverSlotProps?.paper;
		const dialogProps = {
			role: "dialog",
			"aria-modal": true,
			"aria-labelledby": headerId,
		};
		return {
			...customPopoverSlotProps,
			paper:
				typeof customPaper === "function"
					? (ownerState: PopoverOwnerState) => ({
							...dialogProps,
							...customPaper(ownerState),
							id: dialogId,
						})
					: { ...dialogProps, ...customPaper, id: dialogId },
		};
	}, [customPopoverSlotProps, headerId, dialogId]);

	const onIconClick = useCallback(
		(evt: React.MouseEvent<HTMLButtonElement>) => {
			setAnchor(evt.currentTarget);
			if (onOpen) onOpen(evt);
		},
		[setAnchor, onOpen],
	);

	const onClose = useCallback(() => {
		setAnchor(null);
	}, [setAnchor]);

	// the latest loadLatest, which the polling and the focus listener call: a
	// new function (e.g. an inline one) neither restarts the interval nor is
	// called for the change
	const loadLatestRef = useRef(loadLatest);
	loadLatestRef.current = loadLatest;

	const pollingDelay = getPollingDelay(refreshInterval);
	useEffect(() => {
		const handleLoadLatest = () => {
			void loadLatestRef.current();
		};
		window.addEventListener("focus", handleLoadLatest);
		const intervalHandle =
			pollingDelay === null
				? undefined
				: window.setInterval(handleLoadLatest, pollingDelay);
		return () => {
			window.removeEventListener("focus", handleLoadLatest);
			window.clearInterval(intervalHandle);
		};
	}, [pollingDelay]);
	// the first load: the count it brings is not announced
	const [firstLoadDone, setFirstLoadDone] = useState(false);
	useEffect(() => {
		let mounted = true;
		const done = () => {
			if (mounted) setFirstLoadDone(true);
		};
		const load = loadLatestRef.current();
		// React renders the state the app sets before its promise settles
		// together with firstLoadDone (its render waits for the promise
		// callbacks), so counting starts from the first load's count. A
		// rejection stays unhandled, as on every other call: the promise
		// finally() returns rejects with it.
		if (load instanceof Promise) void load.finally(done);
		else done();
		return () => {
			mounted = false;
		};
	}, []);

	const Renderer = props.notificationRenderer || DefaultRenderer;
	const renderTime = Date.now();
	const notifications = props.notifications.filter(
		(not) => getExpiry(not) > renderTime,
	);
	// renders again when the next of them expires, so it leaves the list and
	// the inferred unread count also while nothing else renders Notifications.
	// Until then it checks at least once a minute: a timer the browser delayed
	// (a background tab, a computer that slept) catches up within a minute,
	// and an expiry further ahead than a timer can wait is still reached.
	const nextExpiry = notifications.reduce(
		(next, not) => Math.min(next, getExpiry(not)),
		Infinity,
	);
	const [expiryChecks, setExpiryChecks] = useState(0);
	useEffect(() => {
		if (nextExpiry === Infinity) return;
		const timeout = window.setTimeout(
			() => setExpiryChecks((prev) => prev + 1),
			Math.min(nextExpiry - Date.now(), MAX_EXPIRY_CHECK_DELAY),
		);
		return () => window.clearTimeout(timeout);
	}, [nextExpiry, expiryChecks]);
	const unread = unreadCount ?? notifications.filter((not) => !not.read).length;

	// the unread count as the announcement counts it: null until the first
	// load is done and while announcements are off, 0 for a negative count or
	// NaN. A rise from the count of the render before is announced.
	const counted =
		firstLoadDone && !disableAnnouncement ? (unread > 0 ? unread : 0) : null;
	const [lastCounted, setLastCounted] = useState<number | null>(null);
	const [announcement, setAnnouncement] = useState<Announcement | null>(null);
	if (lastCounted !== counted) {
		setLastCounted(counted);
		if (counted === null) {
			setAnnouncement(null);
		} else if (lastCounted !== null && counted > lastCounted) {
			const count = counted - lastCounted;
			setAnnouncement((prev) => ({ count, id: (prev?.id ?? 0) + 1 }));
		}
	}
	useEffect(() => {
		if (!announcement) return;
		const timeout = window.setTimeout(
			() => setAnnouncement(null),
			ANNOUNCEMENT_DURATION,
		);
		return () => window.clearTimeout(timeout);
	}, [announcement]);

	// the rows, InfiniteScroll's children, are created again only when what
	// they show changes: new children run its fill check, which calls loadRead
	// while the list is short. They show the notifications that expire no
	// earlier than the next expiry, the same as `notifications`, but found
	// from the props and nextExpiry: those change with the array or at an
	// expiry, not on the renders in between (an expiry check, an
	// announcement, the one that closes the popover, a parent's render).
	const listClassName = classes?.list;
	const listItemClassName = classes?.listItem;
	const rows = useMemo(() => {
		const shown = props.notifications.filter(
			(not) => getExpiry(not) >= nextExpiry,
		);
		if (shown.length === 0) return null;
		return (
			<StyledList role={"list"} className={listClassName}>
				{shown.map((notification) => (
					<StyledListItem key={notification.id} className={listItemClassName}>
						<Renderer {...notification} />
					</StyledListItem>
				))}
			</StyledList>
		);
	}, [
		props.notifications,
		nextExpiry,
		Renderer,
		listClassName,
		listItemClassName,
	]);

	return (
		<div className={className}>
			<IconButton
				size="large"
				// the label replaces the button's content, the badge's number included
				aria-label={
					unread > 0
						? t("standalone.notifications.bell-label", { count: unread })
						: t("standalone.notifications.title")
				}
				{...IconButtonProps}
				onClick={onIconClick}
				aria-haspopup="dialog"
				aria-expanded={open}
				aria-controls={open ? dialogId : undefined}
			>
				<Badge
					badgeContent={unread}
					max={99}
					color={"error"}
					{...props.BadgeProps}
				>
					<NotificationsIcon />
				</Badge>
			</IconButton>
			{!disableAnnouncement && (
				<StyledAnnouncement role={"status"} className={classes?.announcement}>
					{announcement && (
						<span key={announcement.id}>
							{t("standalone.notifications.announce-new", {
								count: announcement.count,
							})}
						</span>
					)}
				</StyledAnnouncement>
			)}
			<Popover
				open={open}
				anchorEl={anchor}
				anchorOrigin={anchorOrigin}
				transformOrigin={transformOrigin}
				onClose={onClose}
				{...popoverProps}
				slots={popoverSlots}
				slotProps={popoverSlotProps}
			>
				<Box sx={{ p: 2 }}>
					<Grid container spacing={2}>
						<Grid size={12}>
							<StyledHeader
								component={"h2"}
								variant={"h6"}
								className={classes?.header}
								id={headerId}
							>
								{t("standalone.notifications.title")}
							</StyledHeader>
						</Grid>
						<Grid size={12}>
							<Divider />
						</Grid>
						<Grid size={12}>
							<StyledInfiniteScroll
								// loads only while the popover is open: not for a list
								// that closes (a call that still waits is dropped) or
								// stays mounted while closed
								loadMoreBottom={open ? loadRead : undefined}
								loadMoreTop={open ? loadUnread : undefined}
								className={classes?.notificationArea}
								role={"region"}
								aria-labelledby={headerId}
							>
								{rows}
							</StyledInfiniteScroll>
						</Grid>
					</Grid>
				</Box>
			</Popover>
		</div>
	);
};

/**
 * A notification bell: a button whose badge shows the unread count and that
 * opens a popover listing the notifications. The app loads them and passes
 * them in `notifications`: Notifications calls `loadLatest` on mount, at
 * `refreshInterval` and on window focus, and `loadRead` and `loadUnread`
 * while the open list needs more. Theme name `CcNotifications`.
 */
export default React.memo(Notifications);
