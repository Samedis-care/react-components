import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import React, { useEffect, useRef, useState } from "react";
import { FormHelperText } from "@mui/material";
import useCCTranslations from "../../utils/useCCTranslations";
/**
 * How long the status region is in the page before it says "Loading…", in ms. A screen
 * reader announces a change of a live region's text, but not every one announces a region
 * that comes with its text, and it picks up a new region with a delay: react-aria's live
 * announcer waits as long before it fills a new region, as text set sooner was not
 * announced consistently.
 */
const LOADING_DELAY = 100;
/**
 * The lines under a CRUD select's field.
 *
 * A status region (`role="status"`), rendered as long as the field and the same element
 * all along, so that a screen reader announces each of its texts: "Loading…" while the
 * selection loads, from 100ms after the field mounted on (a load that takes less shows
 * nothing, one that starts later says it at once), "Saving…" while a change of it is being
 * written, and nothing otherwise. Empty, it takes no room. The delay is timed only while a
 * load is pending: a field whose selection loaded sooner does not render again for it.
 *
 * After it, when loading the selection failed, an alert that names the field (announced as
 * it is added). The error itself is not shown: its message is technical.
 */
const CrudSelectLoadState = (props) => {
    const { loading, loadError, label, writing } = props;
    const { t } = useCCTranslations();
    // when the status region came into the page (performance.now())
    const mountedAt = useRef(0);
    useEffect(() => {
        mountedAt.current = performance.now();
    }, []);
    // whether the status region had been in the page for LOADING_DELAY while a load was
    // pending; set only then, so that a load that ended sooner costs no render
    const [regionSettled, setRegionSettled] = useState(false);
    useEffect(() => {
        if (!loading || regionSettled)
            return;
        const left = mountedAt.current + LOADING_DELAY - performance.now();
        if (left <= 0) {
            setRegionSettled(true);
            return;
        }
        const timer = setTimeout(() => setRegionSettled(true), left);
        return () => clearTimeout(timer);
    }, [loading, regionSettled]);
    // the alert speaks for a failed load
    let status = "";
    if (loading) {
        if (regionSettled)
            status = t("backend-components.selector.loading");
    }
    else if (writing && !loadError) {
        status = t("backend-components.selector.saving");
    }
    return (_jsxs(_Fragment, { children: [_jsx("div", { role: "status", children: status && _jsx(FormHelperText, { children: status }) }), !loading && loadError && (_jsx(FormHelperText, { error: true, role: "alert", children: label
                    ? t("backend-components.selector.selection-load-error", {
                        LABEL: label,
                    })
                    : t("backend-components.selector.selection-load-error-unlabelled") }))] }));
};
export default React.memo(CrudSelectLoadState);
