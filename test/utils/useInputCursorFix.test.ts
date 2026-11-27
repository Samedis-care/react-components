import { describe, expectTypeOf, it } from "vitest";
import type * as PackageRoot from "../../src";
import type useInputCursorFix from "../../src/utils/useInputCursorFix";
import type { InputCursorFixHook } from "../../src/utils/useInputCursorFix";

describe("useInputCursorFix", () => {
	it("[TOOLING-MODEL-TYPES-ROOT-EXPORTS-2] exports the type of its result, InputCursorFixHook, from the package root", () => {
		// checked by tsc (tsconfig-test.json), not at runtime
		expectTypeOf<PackageRoot.InputCursorFixHook>().toEqualTypeOf<InputCursorFixHook>();
		expectTypeOf<typeof PackageRoot.useInputCursorFix>().toEqualTypeOf<
			typeof useInputCursorFix
		>();
		expectTypeOf<
			ReturnType<typeof PackageRoot.useInputCursorFix>
		>().toEqualTypeOf<PackageRoot.InputCursorFixHook>();
	});
});
