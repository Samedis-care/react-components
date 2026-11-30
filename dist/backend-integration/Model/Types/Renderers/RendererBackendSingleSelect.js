import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { FormHelperText } from "@mui/material";
import TypeId from "../TypeId";
import { FormControlFieldsetCC } from "../../../../standalone";
import { FormBackendSingleSelect, } from "../../../../backend-components/Selector/FormSelectors";
/**
 * Renders TypeId, the id of one record of the field's relation model (the
 * field's getRelationModel), as a backend single select
 * (FormBackendSingleSelect): a drop-down that searches the relation model's
 * records. The grid filters the field by the same model.
 * @remarks Renders the field in a form only: in a grid cell and when the field
 *          is not editable it throws, as it does without a relation model.
 */
class RendererBackendSingleSelect extends TypeId {
    idFilter;
    props;
    constructor(props) {
        super();
        this.props = props;
        // the grid's ID filter selects records of the same relation model
        this.idFilter = {
            ...props,
            lru: undefined,
            onAddNew: undefined,
            defaultQuery: undefined,
            classes: undefined,
            endAdornment: undefined,
            modelFetch: props.modelFetch,
        };
    }
    render(params) {
        const { visibility, field, value, values, label, handleChange, handleBlur, errorMsg, warningMsg, dirty, autoFocus, id, messageId, relationData, relationModel, } = params;
        if (visibility.disabled)
            return _jsx(_Fragment, {});
        if (visibility.hidden) {
            return (_jsx("input", { type: "hidden", name: field, value: this.stringify(value), readOnly: true, "aria-hidden": "true" }));
        }
        if (visibility.editable) {
            if (visibility.grid)
                throw new Error("Not supported");
            if (!relationModel)
                throw new Error("Type BackendMultiSelect requires relation model: " + field);
            const modelFetch = typeof this.props.modelFetch === "function"
                ? this.props.modelFetch(values)
                : this.props.modelFetch;
            const typedRelationModel = relationModel;
            return (_jsxs(FormControlFieldsetCC, { component: "fieldset", required: visibility.required, fullWidth: true, error: !!errorMsg, warning: !!warningMsg, dirty: dirty, onBlur: handleBlur, name: field, children: [_jsx(FormBackendSingleSelect, { selected: value, label: label, onSelect: (value) => handleChange(field, value), disabled: visibility.readOnly, required: visibility.required, model: typedRelationModel, 
                        // the form's relations hold deserialized records of the relation model
                        initialData: relationData, ...this.props, dirty: dirty, autoFocus: autoFocus, autocompleteId: id, error: !!errorMsg, warning: !!warningMsg, modelFetch: modelFetch, refreshToken: JSON.stringify(relationModel.getReactQueryKeyFetchAll()) +
                            this.props.refreshToken }), _jsx(FormHelperText, { id: messageId, children: errorMsg || warningMsg })] }));
        }
        throw new Error("view-only rendering not supported");
    }
}
export default RendererBackendSingleSelect;
