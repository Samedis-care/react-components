import { jsx as _jsx } from "react/jsx-runtime";
import React, { useCallback, useContext, useEffect, useId, useMemo, useRef, useState, } from "react";
import { useFormContext } from "./Form";
import { getVisibility } from "../../backend-integration/Model/Visibility";
import { dotsToObject, getValueByDot } from "../../utils/dotUtils";
import shallowCompare from "../../utils/shallowCompare";
import { useDirtyState } from "./DirtyStateContext";
export const FormFieldContext = React.createContext(null);
export const useFormFieldContext = () => {
    const ctx = useContext(FormFieldContext);
    if (!ctx)
        throw new Error("FormFieldContext not set");
    return ctx;
};
export const useFieldRelationModel = (fieldDef) => {
    const { values } = useFormContext();
    const { getRelationModel, getRelationModelValues } = fieldDef;
    const hasId = "id" in values && values["id"];
    // cache these, so we don't trigger useless re-renders every time a value changes
    const prevRelationModelValues = useRef({});
    const prevRelationModelValuesResult = useRef({});
    const relationModelValues = useMemo(() => {
        const pick = getRelationModelValues ?? [];
        const result = {};
        pick.forEach((field) => (result[field] = getValueByDot(field, values)));
        if (shallowCompare(prevRelationModelValues.current, result)) {
            return prevRelationModelValuesResult.current;
        }
        prevRelationModelValues.current = result;
        return (prevRelationModelValuesResult.current = dotsToObject(result));
    }, [values, getRelationModelValues]);
    return useMemo(() => getRelationModel
        ? getRelationModel(hasId || null, relationModelValues)
        : undefined, [getRelationModel, hasId, relationModelValues]);
};
const Field = (props) => {
    const { values, errors, warnings, touched, setFieldValue, handleBlur, initialValues, setFieldTouched, setError, model, markFieldMounted, relations, readOnly, } = useFormContext();
    let fieldDef = model.fields[props.name];
    if (!fieldDef)
        throw new Error("Invalid field name specified: " + props.name);
    if (props.overrides) {
        if (typeof props.overrides === "function") {
            // a copy: setting its keys must not change the model for everyone
            fieldDef = props.overrides({ ...fieldDef });
        }
        else if (typeof props.overrides === "object") {
            fieldDef = Object.assign({}, fieldDef, props.overrides);
        }
    }
    const { type } = fieldDef;
    const setFieldValueHookWrapper = useCallback((field, 
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    value, shouldValidate, triggerOnChange) => {
        setFieldValue(field, value, shouldValidate, triggerOnChange ?? true);
    }, [setFieldValue]);
    // mark field as mounted
    useEffect(() => {
        markFieldMounted(props.name, true);
        return () => markFieldMounted(props.name, false);
    }, [markFieldMounted, props.name]);
    // only while the field mounts: a control that remounts its input later (a
    // selector refreshing its options) must not pull the focus back to itself
    const [autoFocus, setAutoFocus] = useState(!!props.autoFocus);
    useEffect(() => setAutoFocus(false), []);
    const generatedId = useId();
    const id = props.id ?? generatedId;
    const messageId = id + "-message";
    const { name } = props;
    const value = getValueByDot(name, values);
    const initialValue = getValueByDot(name, initialValues);
    const hasId = "id" in values && values["id"];
    const label = fieldDef.getLabel();
    const touch = touched[props.name] || false;
    const errorMsg = (touch && errors[props.name]) || null;
    const warningMsg = (touch && warnings[props.name]) || null;
    // the app's description first, then what is wrong with the value
    const describedBy = [props["aria-describedby"], (errorMsg || warningMsg) && messageId]
        .filter(Boolean)
        .join(" ") || undefined;
    const relationData = relations[props.name];
    const dirty = useDirtyState(props.name);
    const visibility = getVisibility(hasId ? fieldDef.visibility.edit : fieldDef.visibility.create, values, initialValues);
    const relationModel = useFieldRelationModel(fieldDef);
    // the values of the fields the type's updateHooks name, as one dependency of the memo
    // below that stays the same array while they don't change: an override may switch to a
    // type with another number of hooks, and the memo's dependency list must keep its size
    const updateHooks = type.settings?.updateHooks;
    const prevHookedValues = useRef([]);
    const hookedValues = useMemo(() => {
        const result = (updateHooks ?? []).map((key) => getValueByDot(key, values));
        const prev = prevHookedValues.current;
        if (result.length === prev.length &&
            result.every((entry, idx) => Object.is(entry, prev[idx]))) {
            return prev;
        }
        return (prevHookedValues.current = result);
    }, [updateHooks, values]);
    return useMemo(() => {
        const renderParams = {
            field: name,
            id,
            messageId,
            describedBy,
            value: value,
            touched: touch,
            dirty: dirty,
            autoFocus: autoFocus,
            initialValue: initialValue,
            visibility: readOnly ? { ...visibility, readOnly: true } : visibility,
            handleChange: setFieldValueHookWrapper,
            setFieldValue: setFieldValueHookWrapper,
            handleBlur,
            label: label,
            errorMsg,
            warningMsg,
            setError,
            setFieldTouched,
            relationModel,
            relationData,
            values,
        };
        return (_jsx(FormFieldContext.Provider, { value: { ...renderParams, type }, children: type.render(renderParams) }));
    }, 
    // do not update every time values change
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
        value,
        name,
        id,
        describedBy,
        type,
        label,
        visibility,
        setFieldValueHookWrapper,
        handleBlur,
        errorMsg,
        warningMsg,
        setError,
        setFieldTouched,
        initialValue,
        touch,
        dirty,
        autoFocus,
        relationModel,
        relationData,
        readOnly,
        hookedValues, // check for important values changes
    ]);
};
export default React.memo(Field);
