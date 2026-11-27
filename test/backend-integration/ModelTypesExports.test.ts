import { describe, expect, expectTypeOf, it } from "vitest";
import type * as PackageRoot from "../../src";
import TypeNumber from "../../src/backend-integration/Model/Types/TypeNumber";
import TypeCurrency from "../../src/backend-integration/Model/Types/TypeCurrency";
import TypeLocalizedString from "../../src/backend-integration/Model/Types/TypeLocalizedString";
import type RendererEnumSelect from "../../src/backend-integration/Model/Types/Renderers/RendererEnumSelect";
import type {
	AdvancedEnumValue,
	RendererEnumSelectProps,
} from "../../src/backend-integration/Model/Types/Renderers/RendererEnumSelect";
import type RendererBackendSingleSelect from "../../src/backend-integration/Model/Types/Renderers/RendererBackendSingleSelect";
import type { RendererBackendSingleSelectProps } from "../../src/backend-integration/Model/Types/Renderers/RendererBackendSingleSelect";
import type { ModelUnknown } from "../../src/backend-integration";
import type React from "react";
import type { ComponentNameToClassKey } from "@mui/material/styles";
import type { EnumValue } from "../../src/backend-integration/Model/Types/TypeEnum";
import type { AdvancedMultiEnumValue } from "../../src/backend-integration/Model/Types/TypeEnumMulti";
import type { TypeFilesParams } from "../../src/backend-integration/Model/Types/TypeFiles";
import type { RendererDateProps } from "../../src/backend-integration/Model/Types/Renderers/UIKit/RendererDate";
import type { RendererDateNullableProps } from "../../src/backend-integration/Model/Types/Renderers/UIKit/RendererDateNullable";
import type { ModelDataTypeBooleanSwitchRendererMUIProps } from "../../src/backend-integration/Model/Types/Renderers/Material-UI/RendererBooleanSwitch";
import type { ModelDataTypeEnumRadioRendererMUIWrapButtonFunc } from "../../src/backend-integration/Model/Types/Renderers/Material-UI/RendererEnumRadio";
import type { ModelDataTypeEnumMultiCheckboxRendererMUIWrapButtonFunc } from "../../src/backend-integration/Model/Types/Renderers/Material-UI/RendererEnumMultiCheckbox";
import { SignatureNameContext } from "../../src/backend-integration/Model/Types/Renderers/RendererSignature";
import type { FilesGridClassKey } from "../../src/backend-integration/Model/Types/Renderers/FilesGrid/FilesGrid";

// Type-level checks: tsc (tsconfig-test.json) fails on a type that is not exported. The runtime
// assertions check that the package root hands out the module's own classes.

describe("Model data types: the API apps build their own renderers on", () => {
	it("[TOOLING-MODEL-TYPES-ROOT-EXPORTS] exports the abstract number, currency and localized string types from the package root", async () => {
		const root = (await import("../../src")) as Record<string, unknown>;
		const expected: Record<string, unknown> = {
			ModelDataTypeNumber: TypeNumber,
			ModelDataTypeCurrency: TypeCurrency,
			ModelDataTypeLocalizedString: TypeLocalizedString,
		};
		for (const [name, value] of Object.entries(expected)) {
			expect(root[name], `${name} is missing from the package root`).toBe(
				value,
			);
		}
		// checked by tsc (tsconfig-test.json), not at runtime
		expectTypeOf<typeof PackageRoot.ModelDataTypeNumber>().toEqualTypeOf<
			typeof TypeNumber
		>();
		expectTypeOf<typeof PackageRoot.ModelDataTypeCurrency>().toEqualTypeOf<
			typeof TypeCurrency
		>();
		expectTypeOf<
			typeof PackageRoot.ModelDataTypeLocalizedString
		>().toEqualTypeOf<typeof TypeLocalizedString>();
	}, 90000);

	it("[TOOLING-MODEL-TYPES-ROOT-EXPORTS] exports the params types of the enum select and backend single select renderers from the package root", () => {
		// checked by tsc (tsconfig-test.json), not at runtime
		expectTypeOf<PackageRoot.RendererEnumSelectProps>().toEqualTypeOf<RendererEnumSelectProps>();
		expectTypeOf<PackageRoot.AdvancedEnumValue>().toEqualTypeOf<AdvancedEnumValue>();
		expectTypeOf<PackageRoot.AdvancedEnumValue<"a" | "b">>().toEqualTypeOf<
			AdvancedEnumValue<"a" | "b">
		>();
		expectTypeOf<
			PackageRoot.RendererBackendSingleSelectProps<ModelUnknown>
		>().toEqualTypeOf<RendererBackendSingleSelectProps<ModelUnknown>>();
		// the types the package root names are the ones the renderers take
		expectTypeOf<
			typeof PackageRoot.ModelDataTypeEnumSelectRenderer
		>().toEqualTypeOf<typeof RendererEnumSelect>();
		expectTypeOf<
			ConstructorParameters<typeof RendererEnumSelect<"a" | "b">>
		>().toEqualTypeOf<
			[
				values: PackageRoot.AdvancedEnumValue<"a" | "b">[],
				defaultValue: "a" | "b",
				props?: PackageRoot.RendererEnumSelectProps,
				numericMode?: boolean,
			]
		>();
		expectTypeOf<
			typeof PackageRoot.ModelDataTypeBackendSingleSelectRenderer
		>().toEqualTypeOf<typeof RendererBackendSingleSelect>();
		expectTypeOf<
			ConstructorParameters<typeof RendererBackendSingleSelect<ModelUnknown>>
		>().toEqualTypeOf<
			[props: PackageRoot.RendererBackendSingleSelectProps<ModelUnknown>]
		>();
	});
});

describe("Model data types: the rest of their public surface", () => {
	it("[TOOLING-MODEL-TYPES-ROOT-EXPORTS-2] exports the value types of the enum types and the params type of the files type from the package root", () => {
		// checked by tsc (tsconfig-test.json), not at runtime
		expectTypeOf<PackageRoot.EnumValue>().toEqualTypeOf<EnumValue>();
		expectTypeOf<PackageRoot.EnumValue<"a" | "b">>().toEqualTypeOf<
			EnumValue<"a" | "b">
		>();
		expectTypeOf<PackageRoot.AdvancedMultiEnumValue<"a" | "b">>().toEqualTypeOf<
			AdvancedMultiEnumValue<"a" | "b">
		>();
		expectTypeOf<PackageRoot.TypeFilesParams>().toEqualTypeOf<TypeFilesParams>();
		// the types the package root names are the ones the types take
		expectTypeOf<
			ConstructorParameters<typeof PackageRoot.ModelDataTypeEnum<"a" | "b">>
		>().toEqualTypeOf<
			[
				values: PackageRoot.EnumValue<"a" | "b">[],
				defaultValue: "a" | "b",
				numericMode?: boolean,
			]
		>();
		expectTypeOf<
			ConstructorParameters<
				typeof PackageRoot.ModelDataTypeEnumMultiSelectRenderer<"a" | "b">
			>
		>().toEqualTypeOf<
			[
				values: PackageRoot.AdvancedMultiEnumValue<"a" | "b">[],
				props?: PackageRoot.RendererEnumMultiSelectProps,
			]
		>();
		expectTypeOf<
			ConstructorParameters<typeof PackageRoot.ModelDataTypeFilesRenderer>
		>().toEqualTypeOf<[params?: PackageRoot.TypeFilesParams]>();
	});

	it("[TOOLING-MODEL-TYPES-ROOT-EXPORTS-2] exports the params types of the date renderers and of the MUI boolean switch renderer from the package root", () => {
		// checked by tsc (tsconfig-test.json), not at runtime
		expectTypeOf<PackageRoot.RendererDateProps>().toEqualTypeOf<RendererDateProps>();
		expectTypeOf<PackageRoot.RendererDateNullableProps>().toEqualTypeOf<RendererDateNullableProps>();
		expectTypeOf<PackageRoot.ModelDataTypeBooleanSwitchRendererMUIProps>().toEqualTypeOf<ModelDataTypeBooleanSwitchRendererMUIProps>();
		// the params the package root names are the ones the renderers take
		expectTypeOf<
			ConstructorParameters<typeof PackageRoot.ModelDataTypeDateRendererCC>
		>().toEqualTypeOf<[props?: PackageRoot.RendererDateProps]>();
		expectTypeOf<
			ConstructorParameters<
				typeof PackageRoot.ModelDataTypeDateNullableRendererCC
			>
		>().toEqualTypeOf<[props?: PackageRoot.RendererDateNullableProps]>();
		expectTypeOf<
			ConstructorParameters<
				typeof PackageRoot.ModelDataTypeBooleanSwitchRendererMUI
			>
		>().toEqualTypeOf<
			[
				invert?: boolean,
				props?: PackageRoot.ModelDataTypeBooleanSwitchRendererMUIProps,
			]
		>();
	});

	it("[TOOLING-MODEL-TYPES-ROOT-EXPORTS-2] exports SignatureNameContext, which gives the signature fields the signer's name, from the package root", async () => {
		const root = (await import("../../src")) as Record<string, unknown>;
		expect(root.SignatureNameContext).toBe(SignatureNameContext);
		// checked by tsc (tsconfig-test.json), not at runtime
		expectTypeOf<typeof PackageRoot.SignatureNameContext>().toEqualTypeOf<
			React.Context<string | null>
		>();
	}, 90000);

	it("[TOOLING-MODEL-TYPES-ROOT-EXPORTS-2] exports the wrapButton types of the MUI radio and checkbox enum renderers from the package root, each under a name of its own", () => {
		// checked by tsc (tsconfig-test.json), not at runtime
		type RadioWrap =
			PackageRoot.ModelDataTypeEnumRadioRendererMUIWrapButtonFunc<"a" | "b">;
		type CheckboxWrap =
			PackageRoot.ModelDataTypeEnumMultiCheckboxRendererMUIWrapButtonFunc<
				"a" | "b"
			>;
		expectTypeOf<RadioWrap>().toEqualTypeOf<
			ModelDataTypeEnumRadioRendererMUIWrapButtonFunc<"a" | "b">
		>();
		expectTypeOf<CheckboxWrap>().toEqualTypeOf<
			ModelDataTypeEnumMultiCheckboxRendererMUIWrapButtonFunc<"a" | "b">
		>();
		// the button and the enum value it is for, typed with the enum's values
		expectTypeOf<RadioWrap>().toEqualTypeOf<
			(
				btn: React.ReactElement,
				value: PackageRoot.EnumValue<"a" | "b">,
			) => React.ReactElement
		>();
		expectTypeOf<CheckboxWrap>().toEqualTypeOf<
			(
				btn: React.ReactElement,
				value: PackageRoot.EnumValue<"a" | "b">,
			) => React.ReactElement
		>();
		expectTypeOf<PackageRoot.ModelDataTypeEnumRadioRendererMUIWrapButtonFunc>().toEqualTypeOf<
			PackageRoot.ModelDataTypeEnumRadioRendererMUIWrapButtonFunc<string>
		>();
		expectTypeOf<PackageRoot.ModelDataTypeEnumMultiCheckboxRendererMUIWrapButtonFunc>().toEqualTypeOf<
			PackageRoot.ModelDataTypeEnumMultiCheckboxRendererMUIWrapButtonFunc<string>
		>();
		// the types the package root names are the ones the renderers take
		expectTypeOf<
			ConstructorParameters<
				typeof PackageRoot.ModelDataTypeEnumRadioRendererMUI<"a" | "b">
			>
		>().toEqualTypeOf<
			[
				values: PackageRoot.EnumValue<"a" | "b">[],
				defaultValue: "a" | "b",
				horizontal?: boolean,
				wrapButton?: RadioWrap,
				numericMode?: boolean,
			]
		>();
		expectTypeOf<
			ConstructorParameters<
				typeof PackageRoot.ModelDataTypeEnumMultiCheckboxRendererMUI<"a" | "b">
			>
		>().toEqualTypeOf<
			[
				values: PackageRoot.EnumValue<"a" | "b">[],
				horizontal?: boolean,
				wrapButton?: CheckboxWrap,
			]
		>();
	});

	it("[TOOLING-MODEL-TYPES-ROOT-EXPORTS-2] exports the slots of the CcFilesGrid theme name from the package root", () => {
		// checked by tsc (tsconfig-test.json), not at runtime
		expectTypeOf<PackageRoot.FilesGridClassKey>().toEqualTypeOf<FilesGridClassKey>();
		expectTypeOf<PackageRoot.FilesGridClassKey>().toEqualTypeOf<
			ComponentNameToClassKey["CcFilesGrid"]
		>();
	});

	it("[TOOLING-MODEL-TYPES-ROOT-EXPORTS-2] leaves the props the enum select renderer sets from the field out of its params", () => {
		// checked by tsc (tsconfig-test.json), not at runtime
		// the keys of each member of the union, not only those all members share
		type KeysOfMembers<T> = T extends unknown ? keyof T : never;
		expectTypeOf<
			Extract<
				KeysOfMembers<PackageRoot.RendererEnumSelectProps>,
				"label" | "required" | "dirty" | "error" | "warning" | "autocompleteId"
			>
		>().toBeNever();
		// the props of the select it renders stay
		expectTypeOf({
			placeholder: "Pick one",
			enableIcons: true,
			disableClearable: true,
			disableSearch: true,
			refreshToken: "1",
		}).toExtend<PackageRoot.RendererEnumSelectProps>();
	});
});
