import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import React, { useId, useState } from "react";
import { InputLabel, styled } from "@mui/material";
import combineClassNames from "../../../utils/combineClassNames";
import visuallyHidden from "../../../utils/internal/visuallyHidden";
const ScheduleFilterRenderer = (props) => {
    const type = props.type;
    if (type === "select")
        return (_jsx(ScheduleFilterRendererSelect, { ...props }));
    if (type === "checkbox")
        return (_jsx(ScheduleFilterRendererSwitch, { ...props }));
    throw new Error(`Invalid filter type: ${type}`);
};
const StyledSelect = styled("select", {
    name: "CcScheduleFilterRendererSelect",
    slot: "root",
})(({ theme }) => ({
    border: "none",
    backgroundColor: "transparent",
    cursor: "pointer",
    width: "100%",
    "&.Cc-scrollable": {
        color: theme.palette.primary.contrastText,
    },
}));
// the theme's InputLabel, shrunk: looks like the label of a text field that has a value
const StyledSelectLabel = styled(InputLabel, {
    name: "CcScheduleFilterRendererSelect",
    slot: "label",
})(({ theme }) => ({
    // the shrink transform draws the label at 75 % of its box: the box is 133 % wide, as
    // MUI lets a shrunk label be, so the drawn label is as wide as its place, and the
    // select starts below the drawn label, not a quarter line further down
    width: "133%",
    marginBottom: "-0.25lh",
    "&.Cc-scrollable": {
        color: theme.palette.primary.contrastText,
    },
    // hidden from sight, kept as the select's name for screen readers: a 1px box in the
    // top left corner of the nearest positioned ancestor, out of the layout's flow, not
    // moved out of that corner by the shrink transform
    "&.CcScheduleFilterRendererSelect-labelHidden": {
        ...visuallyHidden,
        transform: "none",
    },
}));
const ScheduleFilterRendererSelect = (props) => {
    const id = useId();
    const className = combineClassNames([
        props.inline === "scrollable" && "Cc-scrollable",
    ]);
    const labelClassName = combineClassNames([
        className,
        props.hideLabel && "CcScheduleFilterRendererSelect-labelHidden",
    ]);
    return (_jsxs(_Fragment, { children: [_jsx(StyledSelectLabel, { htmlFor: id, shrink: true, disableAnimation: true, className: labelClassName, children: props.label }), _jsx(StyledSelect, { id: id, value: props.value, name: props.name, onChange: props.onChange, className: className, children: Object.entries(props.options).map(([value, label]) => (_jsx("option", { value: value, children: label }, value))) })] }));
};
const ScheduleFilterRendererSwitch = (props) => {
    const [id] = useState(Math.random().toString().substring(2));
    return (_jsxs(_Fragment, { children: [_jsx("input", { type: "checkbox", id: id, name: props.name, checked: props.value, onChange: props.onChange }), _jsx("label", { htmlFor: id, children: props.label })] }));
};
export default React.memo(ScheduleFilterRenderer);
