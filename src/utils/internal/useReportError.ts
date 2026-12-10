import { useEffect, useRef } from "react";

/**
 * Reports the message a field shows about its entry to the field's `onError`: the message
 * once it shows and whenever it changes (another language), `null` once it goes, and `null`
 * when the field unmounts while it shows one, as the entry goes with the field. An
 * `<Activity>` that hides the field counts as an unmount, and showing the field again
 * reports the message again. The reports come from effects, as the message also goes during
 * a render (a new value replaces the entry), so `onError` may set state.
 * @param message The message the field shows about its entry, or `null` while it shows none
 * @param onError The field's `onError`; the one passed in the field's last render is called
 */
const useReportError = (
	message: string | null,
	onError: ((message: string | null) => void) | undefined,
): void => {
	const onErrorRef = useRef(onError);
	onErrorRef.current = onError;
	// what onError was last told, so that a render with the same message reports nothing
	const reportedRef = useRef<string | null>(null);
	useEffect(() => {
		if (reportedRef.current === message) return;
		reportedRef.current = message;
		onErrorRef.current?.(message);
	}, [message]);
	useEffect(
		() => () => {
			if (reportedRef.current === null) return;
			reportedRef.current = null;
			onErrorRef.current?.(null);
		},
		[],
	);
};

export default useReportError;
