import React from "react";
import { CircularProgress, styled } from "@mui/material";

// centered in the 24px square of the chevron it stands in for, so that the
// row does not shift
const Indicator = styled(CircularProgress)({
	display: "block",
	margin: 4,
});

/**
 * What the built-in renderers show in place of an entry's chevron while its
 * children load (`childrenLoading`). It is hidden from assistive technology,
 * which learns of the load from the row's `aria-busy`, so the row keeps its
 * name.
 */
const TreeViewLoadingIndicator = () => (
	<Indicator size={16} thickness={4.5} aria-hidden />
);

export default React.memo(TreeViewLoadingIndicator);
