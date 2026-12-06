import React, { useCallback, useContext, useEffect, useState } from "react";
import type {
	BasicFormPageRendererProps,
	EnhancedCustomProps,
} from "./BasicFormPage";
import type { CrudFormProps } from "../CRUD";
import { useDialogContext } from "../../framework";
import { showConfirmDialog } from "../../non-standalone";
// deep imports, not the standalone barrel: this module is reached through the Form
// barrel, and pulling the whole standalone barrel back in from here evaluates
// styled(ActionButton) before ActionButton's own module has finished
import ActionButton, {
	ActionButtonProps,
} from "../../standalone/UIKit/ActionButton";
import FormButtons from "../../standalone/UIKit/FormButtons";
import combineClassNames from "../../utils/combineClassNames";
import { IsInFormDialogContext } from "./FormDialog";
import useCCTranslations from "../../utils/useCCTranslations";
import { CSSObject, PaletteMode, styled, Theme } from "@mui/material";
import useCCThemeProps from "../../utils/internal/useCCThemeProps";
import FormPageSaveButton from "./FormPageSaveButton";
import { useFormContextLite } from "./Form";
import { ModelUnknown } from "../../backend-integration/Model/Model";
import type { DefaultFormPageProps } from "./DefaultFormPage";

/**
 * Class BackActionButton sets when it gets no `color`. While the button is enabled, it paints it
 * in MUI's grey for a contained button without a palette color (`grey[300]` in the light palette,
 * `grey[800]` in the dark one) with the palette's contrast text for that grey, and under a
 * pointer in MUI's hover grey for such a button (`grey.A100`, `grey[700]`); a disabled one
 * (e.g. during a save) looks like every disabled ActionButton, like Save next to it. With CSS
 * theme variables, the greys are those of the active color scheme. Restyle it through
 * `CcDefaultFormPageButtons.styleOverrides.backButton` with the selector
 * `&.${BackButtonDefaultColorClass}:not(.Mui-disabled)`, which keeps that disabled look, and set
 * `color` together with `backgroundColor` there, or the text keeps the contrast color of the grey.
 * That rule applies in every color scheme and replaces the hover grey as well, so the button keeps
 * its fill under a pointer; give it a hover fill of its own with `&:hover` inside the rule.
 */
export const BackButtonDefaultColorClass =
	"CcDefaultFormPageButtons-backButtonDefaultColor";

/**
 * The default Back button's colors in the `mode` palette: MUI's grey for a contained button
 * without a palette color and, under a pointer, its hover grey, each with the palette's
 * contrast text
 * @param theme The theme
 * @param mode The palette mode the greys are for
 * @returns The rules for the enabled button
 */
const backGreys = (theme: Theme, mode: PaletteMode): CSSObject => {
	const { grey } = theme.palette;
	const light = mode === "light";
	const background = light ? grey[300] : grey[800];
	const hover = light ? grey.A100 : grey[700];
	return {
		backgroundColor: background,
		color: theme.palette.getContrastText(background),
		// MUI's contained hover, here in its color="inherit" greys
		"@media (hover: hover)": {
			// :where() keeps the specificity of the enclosing rule, so a theme that restyles
			// that rule also wins under the pointer, rather than this grey under its text
			"&:where(:hover)": {
				backgroundColor: hover,
				color: theme.palette.getContrastText(hover),
			},
		},
	};
};

const BackActionButtonRoot = styled(ActionButton, {
	name: "CcDefaultFormPageButtons",
	slot: "backButton",
})(({ theme }) => ({
	// not while disabled: it would outrank ActionButton's disabled look
	[`&.${BackButtonDefaultColorClass}:not(.Mui-disabled)`]: {
		...backGreys(theme, "light"),
		// a dark palette's greys and, with CSS theme variables, the dark color scheme's, as
		// theme.palette stays the default scheme's there. The scheme's selector (a media
		// query, or a class or data attribute inside *:where()) adds no specificity, so a
		// theme that restyles this rule wins in every scheme
		...theme.applyStyles("dark", backGreys(theme, "dark")),
	},
	boxShadow: "none",
	border: "none",
	"&:hover": {
		boxShadow: "none",
		border: "none",
	},
}));

const BackActionButtonInner = ({
	color,
	className,
	...props
}: ActionButtonProps) => (
	<BackActionButtonRoot
		color={color}
		className={combineClassNames([
			!color && BackButtonDefaultColorClass,
			className,
		])}
		{...props}
	/>
);

/**
 * ActionButton styled as the secondary "back" action of a form footer: no shadow, no border, and
 * grey (BackButtonDefaultColorClass), a lighter grey under a pointer, unless a `color` is given;
 * disabled, it looks like any disabled ActionButton. Takes ActionButton's props.
 */
export const BackActionButton = React.memo(
	BackActionButtonInner,
) as typeof ActionButton;

export type DefaultFormPageButtonsClassKey = "backButton";
export type DefaultFormPageButtonsProps = BasicFormPageRendererProps<
	EnhancedCustomProps<CrudFormProps> | undefined
> &
	Pick<
		DefaultFormPageProps,
		"extraButtons" | "textButtonSave" | "textButtonBack"
	>;

const DefaultFormPageButtons = (inProps: DefaultFormPageButtonsProps) => {
	const props = useCCThemeProps({
		props: inProps,
		name: "CcDefaultFormPageButtons",
	});
	const {
		showBackButtonOnly,
		readOnly,
		dirty,
		isSubmitting,
		safeSubmit,
		customProps,
		confirmDialogMessage,
		autoBack,
		extraButtons,
		textButtonSave,
		textButtonBack,
	} = props;
	const goBack = customProps?.goBack;
	const hasCustomCloseHandler = customProps?.hasCustomSubmitHandler;
	const { t } = useCCTranslations();
	// the form does not save while a nested form loads (FormContextData.nestedFormsLoading)
	const { nestedFormsLoading } = useFormContextLite<ModelUnknown>();
	const isInDialog = useContext(IsInFormDialogContext);
	const [pushDialog] = useDialogContext();
	const displayConfirmDialog = !!confirmDialogMessage;

	const handleBack = useCallback(() => goBack && goBack(), [goBack]);
	const [autoBackTrigger, setAutoBackTrigger] = useState<null | number>(null);

	const submitAndAutoBack = useCallback(async () => {
		if (!(await safeSubmit())) return; // error is shown and reported regardless
		if (autoBack) setAutoBackTrigger(Date.now());
	}, [autoBack, safeSubmit]);

	const submitWithConfirmDialog = useCallback(async () => {
		try {
			await showConfirmDialog(pushDialog, {
				title: t("common.dialogs.are-you-sure"),
				message:
					confirmDialogMessage ?? t("common.dialogs.are-you-sure-submit"),
				textButtonYes: t("common.buttons.yes"),
				textButtonNo: t("common.buttons.cancel"),
			});
		} catch {
			// user cancelled
			return;
		}

		await submitAndAutoBack();
	}, [confirmDialogMessage, pushDialog, submitAndAutoBack, t]);

	useEffect(() => {
		if (autoBackTrigger === null) return;
		void handleBack();
	}, [autoBackTrigger, handleBack]);

	return (
		<FormButtons>
			{!showBackButtonOnly && (
				<FormPageSaveButton
					disabled={!dirty || isSubmitting || readOnly || nestedFormsLoading}
					onClick={
						displayConfirmDialog ? submitWithConfirmDialog : submitAndAutoBack
					}
				>
					{textButtonSave}
				</FormPageSaveButton>
			)}
			{extraButtons}
			{goBack && !(isInDialog && hasCustomCloseHandler) && (
				<BackActionButton disabled={isSubmitting} onClick={handleBack}>
					{textButtonBack ?? t("common.buttons.back")}
				</BackActionButton>
			)}
		</FormButtons>
	);
};

export default React.memo(DefaultFormPageButtons);
