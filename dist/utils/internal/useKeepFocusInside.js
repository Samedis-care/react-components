import { useEffect } from "react";
/**
 * Keeps the keyboard focus inside a container whose content comes and goes,
 * e.g. a virtualized grid that unrenders the cells it scrolls out of view.
 * When the element inside that has the focus is removed and the focus falls to
 * the page with it, the focus moves to the element `getFallback` returns,
 * without scrolling (`preventScroll`), instead of staying on the page.
 *
 * Only focus that falls to the page with the removal is moved. Focus that left
 * the container before (Tab, a click elsewhere, `blur()`) or went to another
 * element by the time the removal is noticed stays where it is. Removing the
 * container itself moves nothing.
 * @param containerRef The container: mounted with the component, the same
 * element for its whole life
 * @param getFallback Returns the element to focus, given the container, or
 * `null` to leave the focus on the page. A stable function: a new one reattaches
 * the listeners.
 */
const useKeepFocusInside = (containerRef, getFallback) => {
    useEffect(() => {
        const container = containerRef.current;
        if (!container)
            return;
        const doc = container.ownerDocument;
        const Observer = doc.defaultView?.MutationObserver;
        if (!Observer)
            return;
        // the element inside that has the focus, or had it when it was removed
        let focused = null;
        // Watches the container's content while an element inside has the focus.
        // Browsers fire no event when they drop the focus of a removed element
        // (or fire it before the removal), so a removal is noticed here.
        const observer = new Observer((_records, self) => {
            if (!focused || focused.isConnected)
                return;
            focused = null;
            self.disconnect();
            const active = doc.activeElement;
            if (active && active !== doc.body && active.isConnected)
                return;
            if (!container.isConnected)
                return;
            getFallback(container)?.focus({ preventScroll: true });
        });
        const handleFocusIn = (evt) => {
            focused = evt.target;
            observer.observe(container, { childList: true, subtree: true });
        };
        const handleFocusOut = (evt) => {
            const next = evt.relatedTarget;
            // focusin follows for the element inside that takes the focus over
            if (next && container.contains(next))
                return;
            const element = evt.target;
            // Decided once the DOM changes under way are done: still in the page
            // then, the element gave the focus away; removed, it lost it with the
            // removal (a browser that fires focusout for it does so before).
            queueMicrotask(() => {
                if (focused !== element || !element.isConnected)
                    return;
                focused = null;
                observer.disconnect();
            });
        };
        container.addEventListener("focusin", handleFocusIn);
        container.addEventListener("focusout", handleFocusOut);
        return () => {
            container.removeEventListener("focusin", handleFocusIn);
            container.removeEventListener("focusout", handleFocusOut);
            focused = null;
            observer.disconnect();
        };
    }, [containerRef, getFallback]);
};
export default useKeepFocusInside;
