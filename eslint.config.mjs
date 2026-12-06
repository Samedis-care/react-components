// For more info, see https://github.com/storybookjs/eslint-plugin-storybook#configuration-flat-config-format
import storybook from "eslint-plugin-storybook";

import importLint from "eslint-plugin-import";
import jsLint from "@eslint/js";
import tsLint from "typescript-eslint";
import tsParser from "@typescript-eslint/parser";
import prettierConfig from "eslint-plugin-prettier/recommended";
import eslintPluginReact from "eslint-plugin-react";
import eslintPluginReactHooks from "eslint-plugin-react-hooks";
import { fixupConfigRules } from "@eslint/compat";
import globals from "globals";
import noOwnStateInSetter from "./eslint-rules/no-own-state-in-setter.mjs";

eslintPluginReactHooks.configs.recommended.plugins = {
	"react-hooks": eslintPluginReactHooks,
};

export default [
	jsLint.configs.recommended,
	...fixupConfigRules(tsLint.configs.recommendedTypeChecked),
	...fixupConfigRules(eslintPluginReact.configs.flat.recommended),
	...fixupConfigRules(importLint.flatConfigs.recommended),
	...fixupConfigRules(importLint.flatConfigs.typescript),
	...fixupConfigRules(eslintPluginReactHooks.configs.recommended),
	...fixupConfigRules(prettierConfig),
	{
		files: ["**/*.{js,mjs,cjs,ts,mts,jsx,tsx}"],
		plugins: {
			local: {
				rules: { "no-own-state-in-setter": noOwnStateInSetter },
			},
		},

		languageOptions: {
			parser: tsParser,
			ecmaVersion: 2022,
			sourceType: "module",

			globals: {
				...globals.browser,
			},

			parserOptions: {
				ecmaFeatures: {
					jsx: true,
				},

				// One program for src, its stories and test: typed linting keeps a TypeScript
				// program and type checker per tsconfig, and the test and story programs each
				// load all of src and the MUI types again (three of them ran out of node's
				// default 4 GB heap). tsc still checks each part with its own tsconfig.
				project: ["./tsconfig-eslint.json"],
			},
		},

		settings: {
			react: {
				version: "detect",
			},
			// eslint-plugin-import parses every imported module to list its exports. The
			// typescript package resolves to a 9 MB CommonJS bundle: parsing it takes over
			// 1 GB of heap, and the plugin then drops the result, as it lists the exports
			// of ES modules only.
			"import/ignore": ["node_modules/typescript/"],
		},

		rules: {
			"no-console": "warn",
			"no-debugger": "warn",
			"no-eval": "error",
			"import/first": "error",
			"import/no-named-as-default-member": "off",
			"import/no-named-as-default": "off",
			"prettier/prettier": "warn",
			"react/prop-types": "off",
			// a state update computed from the state reads it through the updater's
			// parameter: this.setState((prevState) => …), setX((prev) => …)
			"react/no-access-state-in-setstate": "error",
			"local/no-own-state-in-setter": "error",
			"@typescript-eslint/no-redundant-type-constituents": "off",
			"@typescript-eslint/no-misused-promises": [
				"error",
				{
					checksVoidReturn: {
						arguments: false,
						attributes: false,
					},
				},
			],
		},
	},
	{
		files: ["src/**/*.{ts,tsx}"],
		ignores: ["src/standalone/Routes/SentryBrowserTracingIntegration.ts"],
		rules: {
			"@typescript-eslint/no-restricted-imports": [
				"error",
				{
					paths: ["@mui/material", "@mui/material/styles"].map((name) => ({
						name,
						importNames: ["useThemeProps"],
						message:
							"Resolve a CC component's theme default props with useCCThemeProps (src/utils/internal/useCCThemeProps): MUI's useThemeProps ignores theme.components.mergeClassNameAndStyle",
					})),
					patterns: [
						{
							group: ["@sentry/*"],
							message:
								"Sentry is an optional peer dependency: load it with import(), or use it in the Sentry integration (components-care/dist/sentry)",
							allowTypeImports: true,
						},
					],
				},
			],
		},
	},
	...storybook.configs["flat/recommended"],
];
