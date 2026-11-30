import React from "react";
import { ModelUnknown } from "../../Model";
import ModelRenderParams from "../../RenderParams";
import { BackendDataGridMultiSelectProps } from "../../../../backend-components/Selector/BackendDataGridMultiSelect";
import TypeIds from "../TypeIds";
type OmitProperties = "selected" | "onChange" | "readOnly" | "model";
/**
 * Renders an ids field (TypeIds) editable as a BackendDataGridMultiSelect over the
 * field's relation model (getRelationModel): a grid with a checkbox per record. It
 * passes the field's label, value, onChange and read-only state, and puts the relation
 * model's query key (getReactQueryKeyFetchAll: its name and cache keys) in front of
 * forceRefreshToken, so a relation model for other data (other cache keys, e.g. built
 * from other record values through getRelationModelValues) reloads the rows, while one
 * rebuilt for the same data (e.g. with the labels of another language) keeps them
 * without a request.
 */
declare class RendererBackendDataGridMultiSelect<M extends ModelUnknown> extends TypeIds {
    private readonly props?;
    /**
     * @param props The props of the BackendDataGridMultiSelect, except those it takes
     *              from the field (selected, onChange, readOnly, model); a
     *              forceRefreshToken is put after the relation model's query key
     */
    constructor(props?: Omit<BackendDataGridMultiSelectProps<M>, OmitProperties>);
    render(params: ModelRenderParams<string[]>): React.ReactElement;
}
export default RendererBackendDataGridMultiSelect;
