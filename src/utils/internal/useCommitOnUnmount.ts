import { useEffect, useRef } from "react";

/**
 * Commits the edit of a text field that commits it on blur also when the field unmounts:
 * React fires no blur when it removes a focused input (a dialog closed by a keyboard
 * shortcut, a navigation, a field the page stops rendering), so the edit would be lost
 * without notice. An `<Activity>` that hides the field counts as an unmount.
 * @param commit Commits the edit, and does nothing without one; the one passed in the
 * field's last render is called
 */
const useCommitOnUnmount = (commit: () => void): void => {
	const commitRef = useRef(commit);
	commitRef.current = commit;
	useEffect(
		() => () => {
			commitRef.current();
		},
		[],
	);
};

export default useCommitOnUnmount;
