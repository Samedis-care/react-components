import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { FormControl } from "@mui/material";
import BackendDataGridMultiSelect from "../../../../backend-components/Selector/BackendDataGridMultiSelect";
import { FormHelperTextCC } from "../../../../standalone/UIKit/MuiFieldState";
import TypeIds from "../TypeIds";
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
class RendererBackendDataGridMultiSelect extends TypeIds {
    props;
    /**
     * @param props The props of the BackendDataGridMultiSelect, except those it takes
     *              from the field (selected, onChange, readOnly, model); a
     *              forceRefreshToken is put after the relation model's query key
     */
    constructor(props) {
        super();
        this.props = props;
    }
    render(params) {
        const { visibility, field, label, handleChange, handleBlur, errorMsg, warningMsg, relationModel, value, } = params;
        if (visibility.disabled)
            return _jsx(_Fragment, {});
        if (visibility.hidden) {
            return (_jsx("input", { type: "hidden", name: field, value: this.stringify(value), readOnly: true, "aria-hidden": "true" }));
        }
        if (visibility.editable) {
            if (visibility.grid)
                throw new Error("Not supported");
            if (!relationModel)
                throw new Error("Type BackendDataGridMultiSelect requires relation model: " + field);
            return (_jsxs(FormControl, { required: visibility.required, fullWidth: true, error: !!errorMsg, onBlur: handleBlur, "data-name": field, style: { height: "100%" }, children: [_jsx(BackendDataGridMultiSelect, { label: label, selected: value, 
                        // the field's relation model is the M this renderer was created for
                        model: relationModel, onChange: (value) => handleChange(field, value), readOnly: visibility.readOnly, ...this.props, 
                        // a relation model for other data (other cache keys) reloads the rows,
                        // one rebuilt for the same data keeps them
                        forceRefreshToken: JSON.stringify(relationModel.getReactQueryKeyFetchAll()) +
                            (this.props?.forceRefreshToken ?? "") }), _jsx(FormHelperTextCC, { error: !!errorMsg, warning: !!warningMsg, children: errorMsg || warningMsg })] }));
        }
        throw new Error("view-only rendering not supported");
    }
}
export default RendererBackendDataGridMultiSelect;
