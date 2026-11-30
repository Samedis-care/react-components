import React from "react";
import { BaseSelectorProps } from "../../standalone/Selector/BaseSelector";
import { MultiSelectorData } from "../../standalone/Selector/MultiSelect";
import { ModelUnknown } from "../../backend-integration/Model/Model";
import { BackendMultiSelectProps } from "./BackendMultiSelect";
import { DistributiveOmit } from "../../utils/distributiveOmit";
export type BackendMultipleSelectProps<M extends ModelUnknown, DataT extends MultiSelectorData> = DistributiveOmit<BackendMultiSelectProps<M, DataT>, "classes" | "readOnly"> & Pick<BaseSelectorProps<DataT, true>, "classes">;
/**
 * Themable subset of BackendMultipleSelectProps (used for theme defaultProps)
 * @remarks Excludes the props which are specific to a single instance (model, selection, callbacks)
 */
export type BackendMultipleSelectThemeProps = DistributiveOmit<BackendMultipleSelectProps<ModelUnknown, MultiSelectorData>, "model" | "modelFetch" | "modelToSelectorData" | "selected" | "onSelect" | "initialData" | "lru">;
/**
 * Backend connected BaseSelector with multiple=true
 * @constructor
 */
declare const BackendMultipleSelect: <M extends ModelUnknown, DataT extends MultiSelectorData>(inProps: BackendMultipleSelectProps<M, DataT>) => React.JSX.Element;
declare const _default: typeof BackendMultipleSelect;
export default _default;
