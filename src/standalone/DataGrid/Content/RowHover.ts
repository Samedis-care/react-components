import { useCallback, useSyncExternalStore } from "react";

/**
 * The row the mouse is over in a grid's content, held outside React state.
 *
 * Every cell of the hovered row is drawn as hovered (see Cell). Each cell
 * subscribes to whether its own row is the hovered one (useRowHovered), so a
 * hover change re-renders the cells of the row the mouse left and of the row it
 * entered, and nothing else: neither the other rows' cells nor Content.
 * @internal
 */
export class RowHoverStore {
	/** the hovered row (grid row index, the header row is 0), or null */
	private row: number | null = null;
	/** the listeners of each row's cells, by row */
	private listeners = new Map<number, Set<() => void>>();

	/**
	 * The hovered row
	 * @returns The grid row index (the header row is 0), or null for none
	 */
	get = (): number | null => this.row;

	/**
	 * Sets the hovered row and notifies the cells of the row that was hovered
	 * and of the row that is now. Setting the hovered row again notifies none.
	 * @param row The grid row index, or null for none
	 */
	set(row: number | null): void {
		const prev = this.row;
		if (prev === row) return;
		this.row = row;
		if (prev !== null) this.notify(prev);
		if (row !== null) this.notify(row);
	}

	/**
	 * Subscribes a cell to the hover of its row
	 * @param row The cell's grid row index
	 * @param listener Called when the row becomes or stops being the hovered one
	 * @returns Unsubscribes the listener
	 */
	subscribe(row: number, listener: () => void): () => void {
		const rowListeners = this.listeners.get(row) ?? new Set<() => void>();
		this.listeners.set(row, rowListeners);
		rowListeners.add(listener);
		return () => {
			rowListeners.delete(listener);
			// the rows scrolled past leave no entries behind
			if (rowListeners.size === 0 && this.listeners.get(row) === rowListeners)
				this.listeners.delete(row);
		};
	}

	private notify(row: number): void {
		this.listeners.get(row)?.forEach((listener) => listener());
	}
}

/**
 * Whether the mouse is over the given row. The calling component re-renders
 * only when that changes.
 * @param store The grid's hover store
 * @param row The grid row index of the calling cell
 * @returns true while the row is the hovered one
 * @internal
 */
export const useRowHovered = (store: RowHoverStore, row: number): boolean => {
	const subscribe = useCallback(
		(listener: () => void) => store.subscribe(row, listener),
		[store, row],
	);
	const getSnapshot = useCallback(() => store.get() === row, [store, row]);
	return useSyncExternalStore(subscribe, getSnapshot);
};

/** the cells of a grid, by the classes Cell gives every one of them */
const CELL_SELECTOR = ".CcDataGrid-dataCell, .CcDataGrid-headerCell";

/**
 * Whether an element is in one of the cells of a grid. When the mouse leaves a
 * cell for such an element, the mouseenter of that element's cell follows in
 * the same event and sets the hovered row, so the leave doesn't clear it first.
 * @param gridRoot The grid's root element (DataGridRootRefContext)
 * @param target The element the mouse moves to (the leave event's
 *        relatedTarget), or null when it leaves the window
 * @returns true if `target` is in a cell inside `gridRoot`
 * @internal
 */
export const isInCellOfGrid = (
	gridRoot: HTMLElement | null,
	target: EventTarget | null,
): boolean => {
	// duck typed: a grid in another window's document has that window's Element
	const element = target as Element | null;
	if (!gridRoot || typeof element?.closest !== "function") return false;
	return gridRoot.contains(element) && element.closest(CELL_SELECTOR) !== null;
};
