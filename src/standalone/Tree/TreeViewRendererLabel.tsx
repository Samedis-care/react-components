import React, { useCallback, useEffect, useRef, useState } from "react";
import { Grid, styled, Tooltip, Typography } from "@mui/material";

/**
 * The label cell of the built-in renderers: it takes the width the row's other
 * cells leave, but at least 96px. A row whose indent and cells leave less
 * grows wider than the tree, and the tree scrolls sideways.
 */
const LabelCell = styled(Grid)({
	minWidth: 96,
	// the label's text does not widen the row (TreeViewRendererRow), so the row
	// is only as wide as its cells need with the label at its minimum
	contain: "inline-size",
});

/**
 * Whether the element shows a keyboard focus ring, that is it got focus from
 * the keyboard rather than from a click
 */
const isFocusVisible = (element: HTMLElement) => {
	try {
		return element.matches(":focus-visible");
	} catch {
		// a browser without :focus-visible
		return true;
	}
};

interface TreeViewRendererLabelProps {
	/**
	 * The entry's label
	 */
	label: string;
	/**
	 * The id of the label's text element, for an `aria-labelledby`
	 */
	id?: string;
	/**
	 * The entry's click handler
	 */
	onClick?: React.MouseEventHandler;
	/**
	 * The entry's aux click handler
	 */
	onAuxClick?: React.MouseEventHandler;
}

/**
 * The label of an entry in the built-in renderers, on one line. A label that
 * does not fit is cut with an ellipsis, and shows in full in a tooltip on
 * hover, on a long press, and while its row has keyboard focus.
 */
const TreeViewRendererLabel = (props: TreeViewRendererLabelProps) => {
	const { label, id, onClick, onAuxClick } = props;
	const textRef = useRef<HTMLElement>(null);
	const [tooltipOpen, setTooltipOpen] = useState(false);

	// only a cut label has a tooltip: the others show all there is
	const openTooltip = useCallback(() => {
		const text = textRef.current;
		if (text && text.scrollWidth > text.clientWidth) setTooltipOpen(true);
	}, []);
	const closeTooltip = useCallback(() => setTooltipOpen(false), []);

	// keyboard focus is on the row, the treeitem TreeView draws around the
	// renderer, not on the label
	useEffect(() => {
		const row = textRef.current?.closest<HTMLElement>('[role="treeitem"]');
		if (!row) return;
		const handleFocus = () => {
			if (isFocusVisible(row)) openTooltip();
		};
		row.addEventListener("focus", handleFocus);
		row.addEventListener("blur", closeTooltip);
		return () => {
			row.removeEventListener("focus", handleFocus);
			row.removeEventListener("blur", closeTooltip);
		};
	}, [openTooltip, closeTooltip]);

	return (
		<LabelCell onClick={onClick} onAuxClick={onAuxClick} size="grow">
			<Tooltip
				title={label}
				open={tooltipOpen}
				onOpen={openTooltip}
				onClose={closeTooltip}
				// the text names itself: the tooltip only repeats it, and a paragraph
				// must not get the aria-label MUI would give it otherwise
				describeChild
			>
				<Typography noWrap id={id} ref={textRef}>
					{label}
				</Typography>
			</Tooltip>
		</LabelCell>
	);
};

export default React.memo(TreeViewRendererLabel);
