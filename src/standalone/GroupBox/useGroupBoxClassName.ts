import { useTheme } from "@mui/material";
import combineClassNames from "../../utils/combineClassNames";

/**
 * The `className` for a GroupBox that a component renders as its frame
 * through a `styled()` wrapper.
 *
 * The wrapper always passes the class of its own styles to the GroupBox, so
 * the GroupBox never takes the `className` of the theme's `CcGroupBox`
 * `defaultProps`, which it takes only while its `className` is `undefined`.
 * With this, the frame gets it as a GroupBox without a `className` does.
 * Add `classes.root` and state classes to the result: like a GroupBox's
 * `classes.root`, they do not replace the theme's class.
 *
 * While the theme sets `components.mergeClassNameAndStyle`, the GroupBox
 * joins the theme's `className` with any it is given, the wrapper's class
 * among them, so this adds nothing to the classes.
 * @param classNames The classes the frame gets as its own `className`, e.g.
 *        the component's `className` prop and a slot's `className`.
 *        `undefined` entries are no class.
 * @returns The classes joined, or, while every entry is `undefined`, the
 *          `className` of the theme's `CcGroupBox` `defaultProps`
 *          (`undefined` while the theme sets `mergeClassNameAndStyle`)
 */
const useGroupBoxClassName = (
	...classNames: (string | undefined)[]
): string | undefined => {
	const { components } = useTheme();
	if (classNames.some((name) => name !== undefined))
		return combineClassNames(classNames);
	return components?.mergeClassNameAndStyle
		? undefined
		: components?.CcGroupBox?.defaultProps?.className;
};

export default useGroupBoxClassName;
