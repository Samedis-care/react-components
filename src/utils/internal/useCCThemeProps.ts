import type { Components } from "@mui/material/styles";
import { useDefaultProps } from "@mui/material/DefaultPropsProvider";

/**
 * The name of a CC component in the theme (`Cc<ComponentName>`), as
 * registered in `src/theme-def.ts`
 */
export type CCThemeComponentName = Extract<keyof Components, `Cc${string}`>;

/**
 * Resolves a CC component's props against its theme default props
 * (`theme.components[name].defaultProps`), the way MUI resolves the props of
 * its own components:
 * - a prop that is not `undefined` replaces the theme's value; a prop left out
 *   takes it;
 * - `slots` are merged per slot, `slotProps` per slot entry;
 * - with `theme.components.mergeClassNameAndStyle` set, `className` and
 *   `style` are joined with the theme's instead of replacing them, also in
 *   each `slotProps` entry: the classes of both are applied, and a style
 *   property set by both takes the prop's value.
 *
 * Every CC component resolves its props through this hook instead of MUI's
 * `useThemeProps`, which ignores `mergeClassNameAndStyle`, so a theme treats
 * the CC components and MUI's own components alike.
 * @param params.props The props the component was given
 * @param params.name The component's name in the theme
 * @returns The props with the theme's default props applied
 */
const useCCThemeProps = <Props extends object>(params: {
	props: Props;
	name: CCThemeComponentName;
}): Props => useDefaultProps(params);

export default useCCThemeProps;
