import { describe, expectTypeOf, it } from "vitest";
import type * as PackageRoot from "../../src";
import type { UseImageZoomPanResult } from "../../src/utils/useImageZoomPan";

describe("useImageZoomPan: exports", () => {
	it("[ISSUE-3490-ITEM-39] exports its result type from the package root, next to the hook", () => {
		// checked by tsc (tsconfig-test.json), not at runtime
		expectTypeOf<PackageRoot.UseImageZoomPanResult>().toEqualTypeOf<UseImageZoomPanResult>();
		// the type the package root names is what the hook returns
		expectTypeOf<
			ReturnType<typeof PackageRoot.useImageZoomPan>
		>().toEqualTypeOf<PackageRoot.UseImageZoomPanResult>();
	});
});
