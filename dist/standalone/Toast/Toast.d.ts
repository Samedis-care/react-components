import React from "react";
import { AlertColor, AlertProps, SnackbarOrigin } from "@mui/material";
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
     * Milliseconds until the toast closes by itself (calls onClose), null keeps
     * it open until it is closed (see Toast). Unset, it is the theme's
     * autoHideDurations[severity], else the severity's default. As with MUI's
     * Snackbar, the timer waits while the pointer is over the toast, focus is
     * in it or the window is in the background, and then runs for half the
     * duration
     * @default autoHideDurations[severity], else 4000 for success and info and
     * null (stays until closed) for warning and error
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
     * 6 s. A severity left out keeps its default. Ignored where
     * autoHideDuration is set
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
 * a severity app-wide; null keeps the toast until it is closed.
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
export declare const Toast: React.MemoExoticComponent<(inProps: ToastProps) => React.JSX.Element>;
