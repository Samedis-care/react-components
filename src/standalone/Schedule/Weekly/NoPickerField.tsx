import React from "react";

/**
 * The `field` slot of WeekView's week picker: renders nothing. The week
 * button opens the picker and anchors its popup, so the picker needs no field
 * of its own, and while it is closed it adds nothing to the page, the tab
 * order or the accessibility tree.
 */
const NoPickerField = () => null;

export default React.memo(NoPickerField);
