import React, { useCallback, useEffect, useMemo, useRef } from "react";
import {
	Alert,
	alertClasses,
	AlertColor,
	AlertProps,
	AlertTitle,
	buttonBaseClasses,
	CSSObject,
	Portal,
	Snackbar,
	SnackbarCloseReason,
	SnackbarOrigin,
	SnackbarProps,
	styled,
	Theme,
	useMediaQuery,
	useTheme,
} from "@mui/material";
import useCCThemeProps from "../../utils/internal/useCCThemeProps";
import { useForkRef } from "@mui/material/utils";
import combineClassNames from "../../utils/combineClassNames";
import focusRing from "../../utils/internal/focusRing";
import readableFill from "../../utils/internal/readableFill";
import useLiveRegionText from "../../utils/internal/useLiveRegionText";
import visuallyHidden from "../../utils/internal/visuallyHidden";
import useCCTranslations from "../../utils/useCCTranslations";

export interface ToastProps {
	/**
	 * Is the toast shown? Turning false while focus is in the toast moves focus
	 * back to where it came from (see Toast)
	 */
	open: boolean;
	/**
	 * The severity, sets the color, the icon and how urgently screen readers
	 * announce the toast (error and warning interrupt, success and info wait).
	 * Screen readers also read it, before the title and message ("Error: Not
	 * saved."): the translated severity is visually hidden text in the toast
	 * (`severityName` slot). A title or message that names it too is read
	 * with it twice
	 * @default "info"
	 */
	severity?: AlertColor;
	/**
	 * Optional bold title above the message. Like the message, it is rendered a
	 * frame after the toast opens (see Toast)
	 */
	title?: React.ReactNode;
	/**
	 * The message. Its text and the title wrap within the toast; a word too
	 * long for a line (a URL, an id) breaks where it has to, so the toast stays
	 * within the screen. Shown through the ToastContext, the title and message
	 * render where the ToastContextProvider renders its toasts, not where
	 * showToast was called (see useToastContext). It is rendered a frame after
	 * the toast opens, and rendered anew (its components mount again) each time
	 * the toast opens and when a new severity switches its role (see Toast)
	 */
	message: React.ReactNode;
	/**
	 * Milliseconds until the toast closes by itself (calls onClose); 0 or less
	 * closes it at once. null keeps it open until it is closed (see Toast), and
	 * so do Infinity, NaN and anything above 2147483647 (about 24.8 days, the
	 * longest a browser's timer counts). Unset, it is the theme's
	 * autoHideDurations[severity], else the theme's autoHideDuration
	 * (`components.CcToast.defaultProps.autoHideDuration`, for the severities
	 * its autoHideDurations leave out), else the severity's default. As with
	 * MUI's Snackbar, the timer waits while the pointer is over the toast,
	 * focus is in it or the window is in the background, and then runs for
	 * half the duration
	 * @default autoHideDurations[severity], else the theme's autoHideDuration,
	 * else 4000 for success and info and null (stays until closed) for warning
	 * and error
	 * @remarks A toast that closes by itself can be gone before a keyboard user
	 * reaches it or a screen reader user has read it: null keeps a toast the
	 * user must be able to read again
	 */
	autoHideDuration?: number | null;
	/**
	 * The default autoHideDuration per severity, for use in the theme
	 * (`components.CcToast.defaultProps.autoHideDurations`): milliseconds, or
	 * null for toasts that stay until closed, e.g. `{ success: null }` to keep
	 * success toasts too, or `{ error: 6000 }` to have error toasts close after
	 * 6 s. A severity left out keeps the theme's autoHideDuration, else its
	 * default. Ignored where autoHideDuration is passed to the toast
	 * @default 4000 for success and info, null (stays until closed) for warning
	 * and error
	 */
	autoHideDurations?: Partial<Record<AlertColor, number | null>>;
	/**
	 * Where the toast is shown from the sm breakpoint up, e.g. at the top where
	 * the bottom of the screen holds controls the toast must not cover. Below
	 * sm the toast spans the screen's width and phoneVertical sets whether it
	 * is at the top or the bottom
	 * @default { vertical: "bottom", horizontal: "right" }
	 * @remarks The theme's default props set it app-wide, this per toast
	 */
	anchorOrigin?: SnackbarOrigin;
	/**
	 * Where the toast is shown below the sm breakpoint (phones, and wider
	 * windows zoomed in), where it spans the screen's width: at the top or at
	 * the bottom edge. At the top it keeps clear of the action bars and dialog
	 * buttons at the bottom of the screen, which the full-width toast would
	 * otherwise cover; it covers the top of the page (e.g. an app bar) instead
	 * @default "top"
	 * @remarks The theme's default props set it app-wide, this per toast
	 */
	phoneVertical?: SnackbarOrigin["vertical"];
	/**
	 * The alert variant
	 * @default "filled"
	 * @remarks `filled` is MUI's filled Alert: MUI's text color
	 * (`palette.getContrastText(palette[severity].main)`) on MUI's fill
	 * (`palette[severity].main`, in a dark palette `.dark`). Where that text has
	 * less than the 4.5:1 that text needs, the toast darkens the fill (behind
	 * dark text: lightens it) just enough, keeping its hue; with MUI's default
	 * light palette that is info and warning. A custom palette needs nothing
	 * more: only a color the toast cannot measure (a CSS variable, a keyword) is
	 * used as it is, and must then reach 4.5:1 with its contrast text itself.
	 * `standard` and `outlined` keep MUI's colors.
	 */
	variant?: AlertProps["variant"];
	/**
	 * Called when the toast times out or the user closes it: with its close
	 * button, or with Escape, wherever focus is, unless something else used
	 * that Escape (an open dialog, menu or autocomplete closes instead, as
	 * does anything that prevents the key's default). Called without
	 * arguments. A click elsewhere does not call it, and nothing calls it while
	 * the toast is closing (open false): its close button and Escape then do
	 * nothing
	 */
	onClose: () => void;
	/**
	 * Called when the close transition has finished: the moment to unmount the
	 * toast or clear its content. A toast rendered closed without having been
	 * in the page (e.g. closed in the update that opened it) has no close
	 * transition and calls it right after that render, once. Optional: the
	 * closed toast leaves the page after its close transition with or without it
	 */
	onExited?: () => void;
	/**
	 * CSS class to apply to the root
	 */
	className?: string;
	/**
	 * Custom CSS classes
	 */
	classes?: Partial<Record<ToastClassKey, string>>;
}

/**
 * Theme style slots of Toast (`components.CcToast.styleOverrides.<slot>`), and
 * the keys of its `classes` prop:
 * - `root`: the Snackbar
 * - `alert`: the Alert in it, the toast's live region
 * - `severityName`: the visually hidden severity read before the title and
 * message
 */
export type ToastClassKey = "root" | "alert" | "severityName";

/**
 * How long a toast of each severity stays without a duration of its own or
 * from the theme. Errors and warnings stay until they are closed, so keyboard
 * and screen reader users can still get to them and read them; success and
 * info close by themselves, after screen readers have announced them
 */
const DEFAULT_AUTO_HIDE_DURATIONS: Record<AlertColor, number | null> = {
	success: 4000,
	info: 4000,
	warning: null,
	error: null,
};

/**
 * The longest delay a browser's timer counts, 2^31 - 1 ms (about 24.8 days). It
 * runs a longer one at once, as it does Infinity and NaN
 */
const MAX_TIMER_DELAY = 2147483647;

const DEFAULT_ANCHOR_ORIGIN: SnackbarOrigin = {
	vertical: "bottom",
	horizontal: "right",
};

/**
 * The translation key of each severity's name, which screen readers read before
 * the toast's text. The translation carries the separator ("Error:"), so a
 * locale can set it
 */
const SEVERITY_NAME_KEYS: Record<AlertColor, string> = {
	success: "standalone.toast.severity.success",
	info: "standalone.toast.severity.info",
	warning: "standalone.toast.severity.warning",
	error: "standalone.toast.severity.error",
};

const COLOR_CLASSES: Record<AlertColor, string> = {
	success: alertClasses.colorSuccess,
	info: alertClasses.colorInfo,
	warning: alertClasses.colorWarning,
	error: alertClasses.colorError,
};

/**
 * The fills of the filled variant that differ from MUI's: for each severity
 * whose text has less than 4.5:1 on MUI's fill, that fill moved away from the
 * text just enough (MUI's own aims at 3:1). The text color stays MUI's.
 * @param theme The theme
 * @returns The rules for the alert slot
 */
const readableFilledFills = (theme: Theme): CSSObject => {
	const rules: CSSObject = {};
	for (const [severity, colorClass] of Object.entries(COLOR_CLASSES)) {
		const color = theme.palette[severity as AlertColor];
		const fill = theme.palette.mode === "dark" ? color.dark : color.main;
		const readable = readableFill(
			fill,
			theme.palette.getContrastText(color.main),
		);
		if (readable !== fill) {
			rules[`&.${alertClasses.filled}.${colorClass}`] = {
				backgroundColor: readable,
			};
		}
	}
	// with CSS theme variables, only in the color scheme theme.palette
	// describes; other schemes keep MUI's fills
	return theme.applyStyles(theme.palette.mode, rules);
};

const Root = styled(Snackbar, { name: "CcToast", slot: "root" })({});

const ToastAlert = styled(Alert, { name: "CcToast", slot: "alert" })(
	({ theme }) => ({
		flexGrow: 1,
		// below sm the toast spans the screen: content that cannot wrap (an
		// image, preformatted text) scrolls inside the message, as on wider
		// screens, instead of pushing the toast past the screen's edge
		minWidth: 0,
		[theme.breakpoints.up("sm")]: {
			flexGrow: "initial",
			minWidth: 288,
			maxWidth: 560,
		},
		// a word too long for a line (a German compound, a URL, an id in a
		// server error) breaks where it has to instead of making the message
		// scroll sideways. "break-word" would not lower the toast's minimum
		// width, which on a phone pushed it past the screen's left edge
		[`& .${alertClasses.message}`]: {
			overflowWrap: "anywhere",
		},
		// the keyboard-focused close button: MUI shows only its focus ripple,
		// faint and gone in forced colors. The ring takes the toast's text
		// color, which contrasts with every fill, where the primary color may not
		[`& .${alertClasses.action} .${buttonBaseClasses.focusVisible}`]: focusRing(
			theme,
			2,
			"currentColor",
		),
		...readableFilledFills(theme),
	}),
);

/**
 * The severity in front of the title and message. It is only read out and
 * visually hidden (`severityName` slot): screen readers announce "Error: Not
 * saved.", where the icon and the color would be the only sign of the
 * severity.
 */
const SeverityName = styled("span", {
	name: "CcToast",
	slot: "severityName",
})(visuallyHidden);

const ToastRaw = (inProps: ToastProps) => {
	const props = useCCThemeProps({ props: inProps, name: "CcToast" });
	const {
		open,
		severity = "info",
		title,
		message,
		autoHideDuration,
		autoHideDurations,
		anchorOrigin = DEFAULT_ANCHOR_ORIGIN,
		phoneVertical = "top",
		variant = "filled",
		onClose,
		onExited,
		className,
		classes,
	} = props;
	const { t } = useCCTranslations();
	const theme = useTheme();

	const role =
		severity === "error" || severity === "warning" ? "alert" : "status";
	// the alert element is the live region: the severity's name, the title and
	// the message go into it a frame after it is in the page (and after each
	// opening and role change), so screen readers announce them
	const [regionRef, textShown] = useLiveRegionText(open, role);

	// below sm MUI's Snackbar spans the screen's width: there only the
	// vertical position counts, and it is phoneVertical's
	const phone = useMediaQuery(theme.breakpoints.down("sm"));
	const placement = useMemo(
		() =>
			phone && anchorOrigin.vertical !== phoneVertical
				? { vertical: phoneVertical, horizontal: anchorOrigin.horizontal }
				: anchorOrigin,
		[phone, anchorOrigin, phoneVertical],
	);

	// the toast's own, else the one for the severity, else the theme's for
	// every severity, else the default; a null set by any of them keeps the
	// toast until it is closed. The toast's own is read from inProps: in the
	// merged props, the theme's autoHideDuration looks like the toast's own
	const ownDuration = inProps.autoHideDuration;
	const severityDuration = autoHideDurations?.[severity];
	const duration =
		ownDuration !== undefined
			? ownDuration
			: severityDuration !== undefined
				? severityDuration
				: autoHideDuration !== undefined
					? autoHideDuration
					: DEFAULT_AUTO_HIDE_DURATIONS[severity];

	// the timer would close the toast at once for NaN and for a duration longer
	// than it counts, Infinity included: they keep the toast until it is
	// closed, like null
	const timerDuration =
		duration !== null && (Number.isNaN(duration) || duration > MAX_TIMER_DELAY)
			? null
			: duration;

	// a closing toast has been closed already: its close button, Escape and
	// timer do nothing until it opens again. Through the ToastContext, a second
	// close would drop the toast waiting to replace this one. The Snackbar
	// starts its timer again when focus or the pointer leaves it, also after it
	// has closed (focus in the toast leaves it as it closes, see returnFocus)
	const close = useCallback(() => {
		if (open) onClose();
	}, [onClose, open]);

	const handleSnackbarClose = useCallback(
		(_evt: unknown, reason: SnackbarCloseReason) => {
			// a click elsewhere belongs to the page. Escape anywhere closes the
			// toast, as MUI's Snackbar does: its document listener skips an
			// Escape whose default was prevented, and a dialog or menu stops
			// the Escape that closes it before it gets there
			if (reason === "clickaway") return;
			close();
		},
		[close],
	);

	const handleKeyDown = useCallback(
		(evt: React.KeyboardEvent) => {
			// a closing toast leaves Escape to the page (see close)
			if (evt.key !== "Escape" || !open) return;
			// handled: the Snackbar's document listener skips it, so onClose is
			// called once
			evt.preventDefault();
			onClose();
		},
		[onClose, open],
	);

	const alertRef = useRef<HTMLDivElement | null>(null);
	const handleAlertRef = useForkRef(alertRef, regionRef);
	// the element that had focus before focus moved into the toast
	const returnFocusRef = useRef<HTMLElement | SVGElement | null>(null);

	const handleFocus = useCallback((evt: React.FocusEvent<HTMLDivElement>) => {
		const from = evt.relatedTarget;
		// focus coming back from another window, or from nowhere (the page),
		// keeps the element it came from before
		if (
			(from instanceof HTMLElement || from instanceof SVGElement) &&
			!evt.currentTarget.contains(from)
		) {
			returnFocusRef.current = from;
		}
	}, []);

	// focus in the closing toast goes back to where it came from: left in the
	// toast, it falls to the page when the toast leaves it. If that element is
	// gone, it stays and falls to the page all the same
	const returnFocus = useCallback(() => {
		const alert = alertRef.current;
		const target = returnFocusRef.current;
		if (!alert || !target?.isConnected) return;
		if (!alert.contains(alert.ownerDocument.activeElement)) return;
		target.focus();
	}, []);

	// as soon as the toast starts to close, as MUI's dialogs and menus do
	useEffect(() => {
		if (!open) returnFocus();
	}, [open, returnFocus]);

	const onExitedRef = useRef(onExited);
	onExitedRef.current = onExited;
	// the toast has been in the page (its close transition calls onExited), or
	// has called onExited without one
	const exitHandledRef = useRef(false);

	const handleEnter = useCallback(() => {
		exitHandledRef.current = true;
	}, []);
	const handleExited = useCallback(() => {
		// focus that went into the toast while it was closing
		returnFocus();
		// the next toast in these elements starts afresh
		returnFocusRef.current = null;
		onExitedRef.current?.();
	}, [returnFocus]);

	// rendered closed without having been in the page (e.g. closed in the
	// update that opened it), the Snackbar renders nothing and runs no close
	// transition: the toast has exited already. Once, also when StrictMode runs
	// the effect twice
	useEffect(() => {
		if (open || exitHandledRef.current) return;
		exitHandledRef.current = true;
		onExitedRef.current?.();
	}, [open]);

	// both handlers are functions: an onExited key, even undefined, replaces
	// the Snackbar's own exit handler, so the closed toast would stay in the page
	const slotProps: SnackbarProps["slotProps"] = useMemo(
		() => ({ transition: { onEnter: handleEnter, onExited: handleExited } }),
		[handleEnter, handleExited],
	);

	return (
		// in a portal, so the toast is appended to the body while a dialog is
		// open and doesn't sit in the app root the dialog hides from screen readers
		<Portal>
			<Root
				open={open}
				autoHideDuration={timerDuration}
				anchorOrigin={placement}
				onClose={handleSnackbarClose}
				slotProps={slotProps}
				className={combineClassNames([className, classes?.root])}
			>
				<ToastAlert
					ref={handleAlertRef}
					severity={severity}
					variant={variant}
					role={role}
					closeText={t("standalone.toast.close")}
					onClose={close}
					onFocus={handleFocus}
					onKeyDown={handleKeyDown}
					className={classes?.alert}
				>
					{textShown && (
						<>
							<SeverityName className={classes?.severityName}>
								{t(SEVERITY_NAME_KEYS[severity])}
							</SeverityName>{" "}
						</>
					)}
					{textShown && title && <AlertTitle>{title}</AlertTitle>}
					{textShown && message}
				</ToastAlert>
			</Root>
		</Portal>
	);
};

/**
 * A short, non-blocking notice: a MUI Alert in a Snackbar, rendered in a portal
 * at the end of the page. Apps usually show it through useToastContext.
 *
 * Error and warning toasts stay until they are closed, as MUI's Snackbar does
 * by default: with their close button, with Escape, by the app, or by the next
 * toast of the ToastContext, which replaces them. Keyboard users reach a toast
 * only after the rest of the page, and screen reader users read it when they
 * get to it: a toast that closes by itself can be gone by then. Success and
 * info toasts close by themselves after 4 s; screen readers announce them as
 * they show (see below). The timer waits while the pointer is over the toast
 * or focus is in it. autoHideDuration sets the time for one toast, the theme's
 * autoHideDurations (`components.CcToast.defaultProps.autoHideDurations`) for
 * a severity app-wide, and the theme's autoHideDuration for the severities
 * its autoHideDurations leave out; null keeps the toast until it is closed.
 *
 * Screen readers announce it: errors and warnings at once (role="alert"),
 * success and info when the user is idle (role="status"). They announce the
 * text written into such a live region after it is in the page, and often
 * skip a region that appears with its text already in it. So the toast's title
 * and message are written into it a frame after the toast is in the page (it is
 * still fading in), and written anew each time the toast opens and when a new
 * severity switches it between the two roles. A test that finds the toast by
 * its role waits for its text, e.g.
 * `await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Saved."))`.
 *
 * The translated severity is written in front of the title and message,
 * visually hidden, so screen readers announce "Error: Not saved." where
 * sighted users tell the severity by the icon and the color. The toast's
 * `textContent` therefore starts with it ("Error: Not saved."); `getByText`
 * still finds the message by its own text.
 *
 * When the toast starts to close while keyboard focus is in it (its close
 * button, Escape, the app, or a toast replacing it through the ToastContext),
 * focus goes back to the element that had it before it went into the toast,
 * as MUI's dialogs do, instead of falling to the page with the toast. Focus
 * that goes in while the toast closes goes back once it has closed. Focus
 * elsewhere stays where it is; if the element focus came from is gone or
 * cannot take focus, focus falls to the page.
 */
export const Toast = React.memo(ToastRaw);
