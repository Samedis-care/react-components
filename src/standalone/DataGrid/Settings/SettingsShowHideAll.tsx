import React from "react";
import { FormControlLabel } from "@mui/material";
import useCCTranslations from "../../../utils/useCCTranslations";
import FocusRingCheckbox from "../../../utils/internal/FocusRingCheckbox";

export interface IDataGridSettingsShowHideAllProps {
	/**
	 * Is every listed column shown? The checkbox is ticked then.
	 */
	checked: boolean;
	/**
	 * Are some of the listed columns shown and others hidden? The checkbox is
	 * mixed then.
	 */
	indeterminate: boolean;
	/**
	 * Is the checkbox disabled? (no column is listed)
	 */
	disabled: boolean;
	/**
	 * Called when the user ticks or unticks the checkbox, without arguments:
	 * the handler hides every listed column while all are shown, and shows them
	 * all otherwise
	 */
	onToggle: () => void;
}

/**
 * "Show/Hide all" of the column settings, as in MUI X's columns panel: a
 * checkbox that is ticked while every listed column is shown, mixed while
 * some are, and that hides every listed column while all are shown, or shows
 * them all otherwise. Keyboard focus shows the library's focus ring around
 * the box.
 */
const SettingsShowHideAll = (props: IDataGridSettingsShowHideAllProps) => {
	const { checked, indeterminate, disabled, onToggle } = props;
	const { t } = useCCTranslations();
	return (
		<FormControlLabel
			control={
				<FocusRingCheckbox
					checked={checked}
					indeterminate={indeterminate}
					disabled={disabled}
					onChange={onToggle}
				/>
			}
			label={t("standalone.data-grid.settings.show-hide-all")}
		/>
	);
};

export default React.memo(SettingsShowHideAll);
