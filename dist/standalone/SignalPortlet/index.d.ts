import React from "react";
import { SignalPortletItemProps } from "./SignalPortletItem";
export interface SignalPortletProps {
    /**
     * The title of the portlet
     */
    title: React.ReactNode;
    /**
     * The portlet items, one row each, in order. An item's `className` is
     * added to `classes.item`, which every row gets.
     */
    items: SignalPortletItemProps[];
    /**
     * When the shown data was produced, as a Date or in milliseconds since the
     * epoch (e.g. `Date.now()`). Shows "Last refresh: <age>" in the footer, with
     * the date and time in a tooltip. The age advances while the card stays
     * mounted.
     *
     * `null`, `undefined`, an invalid time (`NaN`, `new Date("garbage")`) and 0
     * (the epoch, also as `new Date(0)`, which is what `new Date(null)` gives)
     * hide the label. So react-query's `dataUpdatedAt`, 0 until the first
     * successful fetch, can be passed as it is.
     */
    updatedAt?: number | Date | null | undefined;
    /**
     * Shows a refresh icon button (named "Refresh") at the end of the footer,
     * and is called without arguments on every click or keyboard activation of
     * it. So a function whose parameters are optional, such as react-query's
     * `refetch`, can be passed as it is. Omit it to hide the button.
     *
     * Return the promise of the refresh to show its progress. Until that
     * promise settles, the button shows a progress circle in place of its
     * icon, is `aria-busy` and `aria-disabled`, keeps keyboard focus and
     * ignores clicks, so `onRefresh` is not called again meanwhile. Once it
     * settles, a polite status region next to the button tells screen readers
     * "Refreshed", or "Could not refresh" when the promise rejected or resolved
     * with an object whose `isError` is true (react-query's `refetch` resolves
     * with such a result when the fetch failed). A rejection is reported
     * (captureError, source `"SignalPortlet.onRefresh"`). A handler that
     * returns no promise gets neither the progress nor the message.
     */
    onRefresh?: () => void | Promise<unknown>;
    /**
     * Class names per slot, see {@link SignalPortletClassKey}. Each one is
     * added to its slot's element, next to the slot's theme `styleOverrides`.
     */
    classes?: Partial<Record<SignalPortletClassKey, string>>;
    /**
     * Class name to apply to root
     */
    className?: string;
}
/**
 * Slots of SignalPortlet, for its `classes` and for the theme's
 * `components.CcSignalPortlet.styleOverrides`:
 * - `root`: the outer `div`, which also gets `className`. It takes the
 *   parent's height (`height: 100%`), grows into the free space of a flex
 *   parent (`flex-grow: 1`) and lays out the Paper as a flex column
 * - `paper`: the MUI Paper in it, which grows to the root's height
 *   (`flex-grow: 1`) and lays out the inner container as a flex column
 * - `innerContainer`: the column Grid container in the Paper, which grows to
 *   the Paper's height (`flex-grow: 1`), with the title, divider and list at
 *   the top and the footer at the bottom
 * - `titleWrapper`: the Grid item around the title
 * - `title`: the title Typography (`<h5>`)
 * - `divider`: the Grid item around the MUI Divider
 * - `list`: the MUI List (`<ul>`)
 * - `item`: the `<li>` of every row, the element of CcSignalPortletItem's
 *   `root` slot
 * - `lastUpdatedAt`: the `span` with the "Last refresh" text, shown while
 *   `updatedAt` holds a time
 * - `refreshIconButton`: the Refresh IconButton, shown with `onRefresh`. It
 *   has the class `CcSignalPortlet-refreshing` while the promise that
 *   `onRefresh` returned is pending
 * - `refreshIcon`: the refresh icon (`svg`) in that button
 */
export type SignalPortletClassKey = "root" | "paper" | "divider" | "titleWrapper" | "title" | "list" | "item" | "refreshIconButton" | "refreshIcon" | "lastUpdatedAt" | "innerContainer";
declare const _default: React.MemoExoticComponent<(inProps: SignalPortletProps) => React.JSX.Element>;
export default _default;
