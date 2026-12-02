import { describe, expect, expectTypeOf, it } from "vitest";
import type * as PackageRoot from "../../../src";
import type {
	BackendSingleSelectLruOptions,
	BackendSingleSelectProps,
	BackendSingleSelectSwitchProps,
	BackendSingleSelectThemeProps,
} from "../../../src/backend-components/Selector/BackendSingleSelect";
import type {
	BackendMultiSelectLruOptions,
	BackendMultiSelectProps,
	BackendMultiSelectSwitchProps,
	BackendMultiSelectThemeProps,
	UseSelectedCacheResult,
} from "../../../src/backend-components/Selector/BackendMultiSelect";
import type {
	BackendMultipleSelectProps,
	BackendMultipleSelectThemeProps,
} from "../../../src/backend-components/Selector/BackendMultipleSelect";
import type {
	BackendMultiSelectWithTagsProps,
	BackendMultiSelectWithTagsSwitchProps,
	BackendMultiSelectWithTagsThemeProps,
} from "../../../src/backend-components/Selector/BackendMultiSelectWithTags";
import type {
	BackendDataGridMultiSelectClassKey,
	BackendDataGridMultiSelectProps,
} from "../../../src/backend-components/Selector/BackendDataGridMultiSelect";
import type {
	FormBackendMultiSelectProps,
	FormBackendSingleSelectProps,
	WithSelectorFormContextProps,
} from "../../../src/backend-components/Selector/FormSelectors";
import type { CrudMultiSelectProps } from "../../../src/backend-components/Selector/CrudMultiSelect";
import type { CrudMultiSelectWithGroupsProps } from "../../../src/backend-components/Selector/CrudMultiSelectWithGroups";
import type { ModelUnknown } from "../../../src/backend-integration";
import type {
	BaseSelectorData,
	MultiSelectorData,
} from "../../../src/standalone";

// Type-level checks: tsc (tsconfig-test.json) fails on a type the package root does not
// export. The runtime assertions compare the root's values with the defining modules'.

type M = ModelUnknown;
type Multi = MultiSelectorData;

describe("backend selectors: the API apps build on", () => {
	it("[ISSUE-3510-ITEM-18] exports BackendDataGridMultiSelect, the Form selectors and useSelectedCache from the package root", async () => {
		const root = (await import("../../../src")) as Record<string, unknown>;
		const dataGrid =
			await import("../../../src/backend-components/Selector/BackendDataGridMultiSelect");
		const form =
			await import("../../../src/backend-components/Selector/FormSelectors");
		const multi =
			await import("../../../src/backend-components/Selector/BackendMultiSelect");
		expect(root.BackendDataGridMultiSelect).toBe(dataGrid.default);
		expect(root.FormBackendSingleSelect).toBe(form.FormBackendSingleSelect);
		expect(root.FormBackendMultiSelect).toBe(form.FormBackendMultiSelect);
		expect(root.useSelectedCache).toBe(multi.useSelectedCache);
	}, 90000);

	it("[ISSUE-3510-ITEM-18] exports the backend selectors' props, LRU option, switch and theme types from the package root", () => {
		expectTypeOf<PackageRoot.BackendSingleSelectProps<M>>().toEqualTypeOf<
			BackendSingleSelectProps<M>
		>();
		expectTypeOf<
			PackageRoot.BackendSingleSelectLruOptions<BaseSelectorData>
		>().toEqualTypeOf<BackendSingleSelectLruOptions<BaseSelectorData>>();
		expectTypeOf<PackageRoot.BackendSingleSelectSwitchProps>().toEqualTypeOf<BackendSingleSelectSwitchProps>();
		expectTypeOf<PackageRoot.BackendSingleSelectThemeProps>().toEqualTypeOf<BackendSingleSelectThemeProps>();

		expectTypeOf<PackageRoot.BackendMultiSelectProps<M, Multi>>().toEqualTypeOf<
			BackendMultiSelectProps<M, Multi>
		>();
		expectTypeOf<
			PackageRoot.BackendMultiSelectLruOptions<Multi>
		>().toEqualTypeOf<BackendMultiSelectLruOptions<Multi>>();
		expectTypeOf<PackageRoot.BackendMultiSelectSwitchProps>().toEqualTypeOf<BackendMultiSelectSwitchProps>();
		expectTypeOf<PackageRoot.BackendMultiSelectThemeProps>().toEqualTypeOf<BackendMultiSelectThemeProps>();
		expectTypeOf<PackageRoot.UseSelectedCacheResult<M, Multi>>().toEqualTypeOf<
			UseSelectedCacheResult<M, Multi>
		>();

		expectTypeOf<
			PackageRoot.BackendMultipleSelectProps<M, Multi>
		>().toEqualTypeOf<BackendMultipleSelectProps<M, Multi>>();
		expectTypeOf<PackageRoot.BackendMultipleSelectThemeProps>().toEqualTypeOf<BackendMultipleSelectThemeProps>();

		expectTypeOf<
			PackageRoot.BackendMultiSelectWithTagsProps<M, M, BaseSelectorData, Multi>
		>().toEqualTypeOf<
			BackendMultiSelectWithTagsProps<M, M, BaseSelectorData, Multi>
		>();
		expectTypeOf<PackageRoot.BackendMultiSelectWithTagsSwitchProps>().toEqualTypeOf<BackendMultiSelectWithTagsSwitchProps>();
		expectTypeOf<PackageRoot.BackendMultiSelectWithTagsThemeProps>().toEqualTypeOf<BackendMultiSelectWithTagsThemeProps>();

		expectTypeOf<
			PackageRoot.BackendDataGridMultiSelectProps<M>
		>().toEqualTypeOf<BackendDataGridMultiSelectProps<M>>();
		expectTypeOf<PackageRoot.BackendDataGridMultiSelectClassKey>().toEqualTypeOf<BackendDataGridMultiSelectClassKey>();
	});

	it("[ISSUE-3510-ITEM-18] exports the Form selectors' and the CRUD selectors' props types from the package root", () => {
		expectTypeOf<PackageRoot.FormBackendSingleSelectProps<M>>().toEqualTypeOf<
			FormBackendSingleSelectProps<M>
		>();
		expectTypeOf<
			PackageRoot.FormBackendMultiSelectProps<M, Multi>
		>().toEqualTypeOf<FormBackendMultiSelectProps<M, Multi>>();
		expectTypeOf<
			PackageRoot.WithSelectorFormContextProps<
				BackendSingleSelectProps<M>,
				BaseSelectorData
			>
		>().toEqualTypeOf<
			WithSelectorFormContextProps<
				BackendSingleSelectProps<M>,
				BaseSelectorData
			>
		>();
		expectTypeOf<PackageRoot.CrudMultiSelectProps<M, Multi>>().toEqualTypeOf<
			CrudMultiSelectProps<M, Multi>
		>();
		expectTypeOf<
			PackageRoot.CrudMultiSelectWithGroupsProps<M, M, BaseSelectorData, Multi>
		>().toEqualTypeOf<
			CrudMultiSelectWithGroupsProps<M, M, BaseSelectorData, Multi>
		>();
	});
});
