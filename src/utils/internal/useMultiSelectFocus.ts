import React, { useCallback, useLayoutEffect, useRef } from "react";

/**
 * The last element inside an element that Tab reaches, e.g. a selected entry's remove
 * button, which follows its row
 * @param element The element to look in
 * @returns The element, or `null` if Tab reaches none inside
 */
export const lastTabStop = (
	element: Element | null | undefined,
): HTMLElement | null => {
	if (!element) return null;
	const candidates = element.querySelectorAll<HTMLElement>(
		"button, [href], input, select, textarea, [tabindex]",
	);
	for (let i = candidates.length - 1; i >= 0; --i) {
		const candidate = candidates[i];
		if (candidate.tabIndex >= 0 && !candidate.matches(":disabled"))
			return candidate;
	}
	return null;
};

export interface MultiSelectFocusParams {
	/**
	 * The id of the search field's input (BaseSelector's `autocompleteId`)
	 */
	inputId: string;
	/**
	 * The ids of the selected entries
	 */
	selectedIds: string[];
	/**
	 * The ids of the listed entries (the selected and the removed ones), in the order
	 * they are shown. A new array for every change.
	 */
	listedIds: string[];
	/**
	 * Returns the control that takes the focus for a listed entry, e.g. its remove button
	 * @param root The multi select's root element (`rootRef`)
	 * @param index The entry's index in `listedIds`
	 * @returns The control, or `null` if the entry has none
	 */
	getEntryControl: (root: HTMLElement, index: number) => HTMLElement | null;
}

export interface MultiSelectFocus {
	/**
	 * For the multi select's root element, which holds the search field and the entries
	 */
	rootRef: React.RefObject<HTMLDivElement | null>;
	/**
	 * For the root element: notes whether a press is a touch
	 */
	onPointerDownCapture: (evt: React.PointerEvent) => void;
	/**
	 * For the root element: a key press is no touch
	 */
	onKeyDownCapture: (evt: React.KeyboardEvent) => void;
	/**
	 * Call when the search field reports a pick that is added to the selection, before
	 * reporting the new selection
	 */
	notePick: () => void;
	/**
	 * Call when the user asks to remove or restore an entry, before anything else (a
	 * `canUnselect` or confirmation that is awaited)
	 * @param id The entry's id
	 */
	noteEntryAction: (id: string) => void;
	/**
	 * Call when a removal asked for is not made (turned down by `canUnselect` or the
	 * confirmation, or the entry is gone already)
	 * @param id The entry's id
	 */
	dropEntryAction: (id: string) => void;
}

/**
 * Keeps the focus of a multi select (MultiSelect, MultiSelectWithoutGroup) from falling to
 * the page when the user changes the selection. The search field is replaced with each
 * change of the selection (its refreshToken holds the selected ids), a pick blurs it, and
 * a removed entry's remove button unmounts with it. Once the new selection has rendered:
 * - after a pick, the search field gets the focus back; not after a touch, whose blur
 *   closes the on-screen keyboard
 * - after a removal, the focus goes to the control of the entry that took the removed one's
 *   place, else to the one before it, else to the search field (not after a touch)
 * - an entry that is still listed after its removal or restore (as removed, or selected
 *   again) gets the focus on its own control when it lost it, e.g. because its renderer
 *   replaced the focused control, or a browser that drops the focus of a moved element
 *   moved it among the entries
 *
 * Only focus that fell to the page is moved: focus the user moved elsewhere meanwhile (e.g.
 * while `canUnselect` was pending) stays there.
 */
const useMultiSelectFocus = (
	params: MultiSelectFocusParams,
): MultiSelectFocus => {
	const { inputId, selectedIds, listedIds, getEntryControl } = params;
	const rootRef = useRef<HTMLDivElement>(null);
	/** pointerType of the last press in the control, null after a key press */
	const lastPointerTypeRef = useRef<string | null>(null);
	/** a pick was reported while the search field had the focus */
	const pickRef = useRef(false);
	/** the entry the user asked to remove or restore, and whether it was selected then */
	const entryActionRef = useRef<{ id: string; selected: boolean } | null>(null);
	/** listedIds as the last layout effect saw them */
	const prevListedIdsRef = useRef(listedIds);
	/** selectedIds of the latest render, for noteEntryAction */
	const selectedIdsRef = useRef(selectedIds);
	selectedIdsRef.current = selectedIds;

	const getInput = useCallback(
		() => rootRef.current?.ownerDocument.getElementById(inputId) ?? null,
		[inputId],
	);

	const onPointerDownCapture = useCallback((evt: React.PointerEvent) => {
		lastPointerTypeRef.current = evt.pointerType;
	}, []);

	const onKeyDownCapture = useCallback(() => {
		lastPointerTypeRef.current = null;
	}, []);

	const notePick = useCallback(() => {
		const input = getInput();
		// once set, a second report of the same pick (MUI's autoSelect commits the
		// highlighted option again when the pick blurs the field) does not clear it
		if (input && input === input.ownerDocument.activeElement)
			pickRef.current = true;
	}, [getInput]);

	const noteEntryAction = useCallback((id: string) => {
		entryActionRef.current = {
			id,
			selected: selectedIdsRef.current.includes(id),
		};
	}, []);

	const dropEntryAction = useCallback((id: string) => {
		if (entryActionRef.current?.id === id) entryActionRef.current = null;
	}, []);

	useLayoutEffect(() => {
		const before = prevListedIdsRef.current;
		prevListedIdsRef.current = listedIds;
		// the first change after a pick is the pick's
		const picked = pickRef.current;
		pickRef.current = false;
		const action = entryActionRef.current;
		const acted =
			!!action &&
			selectedIdsRef.current.includes(action.id) !== action.selected;
		if (acted) entryActionRef.current = null;
		const root = rootRef.current;
		if (!root || !(picked || acted)) return;
		const doc = root.ownerDocument;
		const active = doc.activeElement;
		// a browser may still report a removed element as focused
		if (active && active !== doc.body && active.isConnected) return;

		let target: HTMLElement | null = null;
		if (acted) {
			const index = listedIds.indexOf(action.id);
			if (index !== -1) {
				target = getEntryControl(root, index);
			} else {
				// the entry that took its place, then the ones after it, then the ones before
				const at = Math.min(
					Math.max(before.indexOf(action.id), 0),
					listedIds.length,
				);
				for (let i = at; !target && i < listedIds.length; ++i)
					target = getEntryControl(root, i);
				for (let i = at - 1; !target && i >= 0; --i)
					target = getEntryControl(root, i);
			}
		}
		// the search field opens the on-screen keyboard, which a touch does not ask for
		if (!target && lastPointerTypeRef.current !== "touch") target = getInput();
		target?.focus();
	}, [listedIds, getEntryControl, getInput]);

	return {
		rootRef,
		onPointerDownCapture,
		onKeyDownCapture,
		notePick,
		noteEntryAction,
		dropEntryAction,
	};
};

export default useMultiSelectFocus;
