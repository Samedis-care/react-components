import { RefObject } from "react";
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
declare const useKeepFocusInside: (containerRef: RefObject<HTMLElement | null>, getFallback: (container: HTMLElement) => HTMLElement | null) => void;
export default useKeepFocusInside;
