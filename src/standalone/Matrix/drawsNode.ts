import React from "react";

/**
 * Whether a node of a tile draws anything: a corner, a secondary label or a
 * placeholder. React renders nothing for null, undefined and a boolean
 * (`flag && <Icon />`), and an empty string shows nothing either, so they
 * draw nothing, nor what comes with them: the corner's element, the arrow
 * before the secondary label, the panel behind the placeholder. 0 is drawn,
 * a count of zero is a value.
 * @param node The node
 * @returns true if it is to be drawn
 */
const drawsNode = (node: React.ReactNode): boolean =>
	node != null && typeof node !== "boolean" && node !== "";

export default drawsNode;
