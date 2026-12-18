import type React from "react";
import type ModelRenderParams from "./RenderParams";
import type FilterType from "./FilterType";
import type { EnumValue } from "./Types/TypeEnum";
import type { IDataGridColumnDef } from "../../standalone/DataGrid/DataGrid";
import { ModelCustomFilterData, ModelFieldDefinition, ModelIdFilterData, PageVisibility } from "./Model";
export interface TypeSettings {
    /**
     * Additional field changes which cause re-render
     */
    updateHooks?: string[];
}
export interface Type<T> {
    /**
     * Validates the given value
     * @param value The value to verify
     * @param field The field that's being validated
     * @returns An error string or null if no validation error occurred
     */
    validate(value: T, field: ModelFieldDefinition<T, string, PageVisibility, unknown>): Promise<string | null> | string | null;
    /**
     * Validate the given value for hints
     * @param value The value to verify
     * @param field The field that's being validated
     * @returns An warning string or null if no validation warning occurred
     */
    validateHint?: (value: T, field: ModelFieldDefinition<T, string, PageVisibility, unknown>) => Promise<string | null> | string | null;
    /**
     * Renders the value
     * @param params The render parameters
     */
    render(params: ModelRenderParams<T>): React.ReactElement;
    /**
     * Gets the filter type for grid sorting
     */
    getFilterType(): FilterType;
    /**
     * Gets the default value for the type
     * @returns an empty value or null
     */
    getDefaultValue(): T;
    /**
     * Turns value into string
     * @param value The value to stringify
     */
    stringify(value: T): string;
    /**
     * Optional serialization handler. Turns value into a JSON serializable value.
     * @param value The raw value
     * @returns The JSON serializable value
     */
    serialize?: (value: T) => unknown | Promise<unknown>;
    /**
     * Optional deserialization handler. Turns value into a raw value
     * @param value The JSON serialized value
     * @returns The raw value (of type T)
     */
    deserialize?: (value: unknown) => T | Promise<T>;
    /**
     * Get enum values
     */
    getEnumValues?: () => EnumValue[];
    /**
     * Custom filter props for data grid column filter if filter type is ID.
     * Set to null to opt into manual ID entry: the data grid column filter renders a plain text
     * field (like a string filter) instead of the ID selector, no relation model is required.
     * Leaving this undefined keeps throwing if no ID selector can be built for the field.
     */
    idFilter?: ModelIdFilterData | null;
    /**
     * Custom filter props for data grid column filter if filter type is custom
     */
    customFilter?: ModelCustomFilterData;
    /**
     * Turns one value of a data grid column filter into the value the backend
     * compares with, for a type that stores its values in another unit or
     * format than it shows them (see serialize). Shown in euros and stored in
     * cents, it turns "499.99" into "49999". A value it can't convert it
     * returns as it is.
     *
     * Components-Care doesn't call it. Model.toDataGridColumnDefinition copies
     * it, bound to the type, into the column definition
     * (IDataGridColumnDef.serializeFilterValue), where the connector that
     * builds the backend's filter (its index and index2, an exporter's
     * onRequest) finds it. The connector applies it in every condition of the
     * column's filter (the first one and each nextFilter) to value1 (for inSet
     * and notInSet to each of its comma-separated values) and, for inRange, to
     * value2; not to an empty value and not to the value1 of empty and
     * notEmpty, which only marks the condition. The grid's own filtering
     * (filterSortPaginate) compares the values as they are shown.
     *
     * What the value holds, by getFilterType():
     * - "number": a number as text, such as "499.99". It can also be the text
     *   as the user typed it, "499,99" in a language with a decimal comma.
     * - "date": the day as an ISO string at 12:00 UTC,
     *   "2026-12-18T12:00:00.000Z"
     * - "datetime": the moment as an ISO string in UTC,
     *   "2026-12-18T08:30:00.000Z"
     * - "string", "localized-string", "combined-string", "currency": the text
     *   as typed
     * - "boolean": "true" or "false"
     * - "enum": the value of a ticked entry (EnumValue.value)
     * - "id": an id; with manual ID entry (idFilter null) the text as typed
     * - "custom": the JSON the custom filter stored
     *
     * A filter an app sets (defaultFilter, overrideFilter) or one restored
     * from storage holds its values as they were set or stored.
     * @param value One value of a filter condition, not ""
     * @returns The value the backend compares with
     */
    serializeFilterValue?: (value: string) => string;
    /**
     * Initial size info for data grid
     */
    dataGridColumnSizingHint?: IDataGridColumnDef["width"] | (() => IDataGridColumnDef["width"]);
    /**
     * Renderer settings
     */
    settings?: TypeSettings;
}
export default Type;
