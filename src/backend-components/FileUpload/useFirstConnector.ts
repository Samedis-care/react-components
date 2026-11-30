import { useRef } from "react";
import { Connector } from "../../backend-integration";

/**
 * The connector a CrudFileUpload or CrudMultiImage lists and writes: the first one it gets
 * that is not null, for as long as it is mounted
 * @param connector The control's `connector` prop in this render
 * @param control The control's name, for the error message
 * @returns null until the control got a connector, then that connector, also when a later
 *          render passes null
 * @throws Error while the control renders, when a render passes another connector than the
 *         first: the control's list, queued changes and uploads in flight belong to the
 *         first, so another collection takes a new mount of the control, e.g. with a `key`
 *         per collection
 */
const useFirstConnector = (
	connector: Connector | null,
	control: string,
): Connector | null => {
	const first = useRef(connector);
	first.current ??= connector;
	if (connector && connector !== first.current) {
		throw new Error(
			`[Components-Care] ${control}: its connector changed. A ${control} lists and writes one connector for as long as it is mounted: to show another collection, remount it with a key per collection (e.g. key={recordId}); otherwise pass the same connector on every render (e.g. from useMemo).`,
		);
	}
	return first.current;
};

export default useFirstConnector;
