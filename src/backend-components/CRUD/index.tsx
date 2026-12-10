import React, {
	Suspense,
	useCallback,
	useContext,
	useEffect,
	useImperativeHandle,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import {
	ModelRecord,
	ModelUnknown,
} from "../../backend-integration/Model/Model";
import BackendDataGrid, { BackendDataGridProps } from "../DataGrid";
import { Form, FormProps, PageProps } from "../Form";
import {
	FORM_PAGE_MOVE_STATE,
	FormPageGuard,
	FormPageGuardContext,
} from "../Form/FormPageGuard";
import {
	hasPermission,
	Permission,
	usePermissionContext,
} from "../../framework";
import { CrudImportProps, CrudImportType } from "./Import";
import Loader from "../../standalone/Loader";
import throwError from "../../utils/throwError";
import focusContainer from "../../utils/internal/focusContainer";
import {
	DataGridDispatch,
	DataGridQuery,
	IDataGridAddButton,
} from "../../standalone/DataGrid/DataGrid";
import useNavigate from "../../standalone/Routes/useNavigate";
import { useHistoryRouterContext } from "../../standalone/Routes/HistoryRouter";
import Route, { RouteContext, RouteProps } from "../../standalone/Routes/Route";
import useLocation from "../../standalone/Routes/useLocation";
import useParams from "../../standalone/Routes/useParams";
import { decodeSegment } from "../../standalone/Routes/matchPath";
import Routes from "../../standalone/Routes/Routes";
import { styled } from "@mui/material";
import { Visibility as ViewIcon } from "@mui/icons-material";
import DialogContextProvider from "../../framework/DialogContextProvider";
import useCCTranslations from "../../utils/useCCTranslations";

const CrudImport = React.lazy(() => import("./Import")) as CrudImportType;

export interface CrudFormProps {
	/**
	 * Callback for closing the form page
	 * @param forceGridRefresh force grid refresh? (default false)
	 */
	goBack: (forceGridRefresh?: boolean) => void;
	/**
	 * Open view
	 * @param id The ID of the record or special values for special views
	 * @param forceRefresh force refresh data grid?
	 * @remarks Another view gets a fresh record page (a new Form), also when
	 *          several switches happen in one go, e.g. `await submit();
	 *          open("new")` on the create form gives an empty create form.
	 *          Opening the view already shown keeps the page as it is.
	 *          A record page with unsaved changes asks "Leave form page?" first,
	 *          routed and with disableRouting, see CrudDispatch.openView.
	 * @see CrudSpecialIds
	 */
	open: (
		id: "import" | "devimport" | "new" | string,
		forceRefresh?: boolean,
	) => void;
	/**
	 * Does the Form have a custom submit handler?
	 */
	hasCustomSubmitHandler: boolean;
}

export interface GridWrapperProps {
	children: React.ReactNode;
}

export interface CrudProps<M extends ModelUnknown> {
	/**
	 * The model to use
	 */
	model: M;
	/**
	 * The properties to pass to form
	 * @remarks `onSubmit` is wrapped. After a successful save of the create form,
	 *          CRUD first moves on to the saved record, if that create form is
	 *          still shown then: routed, it replaces `<url>/new…` with
	 *          `<url>/<id>…` (the location when the save finishes, so a tab
	 *          opened meanwhile stays open); with disableRouting, the "new" view
	 *          becomes the saved id. The record page keeps its Form for this
	 *          move; every other view switch gives it a fresh one. A user who
	 *          left the create form while it saved (another record, the list,
	 *          another page, a closed view) stays there, also in a create form
	 *          opened again meanwhile. Then CRUD reloads the grid and awaits this
	 *          onSubmit, also when the user has left.
	 */
	formProps: Omit<
		FormProps<M, CrudFormProps>,
		| "id"
		| "model"
		| "children"
		| "customProps"
		| "disableRouting"
		| "readOnly"
		| "readOnlyReason"
	> & {
		/**
		 * override for default form custom props passed in by CRUD component
		 */
		customProps?: FormProps<M, CrudFormProps>["customProps"];
	};
	/**
	 * The page component of the record Form; it gets
	 * `PageProps<M, CrudFormProps>`.
	 * Pass `{undefined}` for a list without a record page: the grid then has
	 * no Edit/View, and no default New (it would open the create form);
	 * gridProps.onAddNew and gridProps.forceAddNew still apply.
	 */
	children: FormProps<M, CrudFormProps>["children"] | undefined;
	/**
	 * The properties to pass to the grid (BackendDataGrid, or gridComponent)
	 * @remarks `onAddNew` replaces what the grid's New does; see onAddNew and
	 *          forceAddNew below
	 */
	gridProps: Omit<
		BackendDataGridProps<M>,
		| "model"
		| "enableDelete"
		| "disableExport"
		| "onEdit"
		| "forceRefreshToken"
		| "onAddNew"
	> &
		Pick<Partial<BackendDataGridProps<M>>, never> & {
			/**
			 * What the grid's New does, for users with newPermission (users
			 * without it get newPermissionHint instead), with or without a record
			 * page (`children`):
			 * - not set: New opens the create form ("new"), and there is no New
			 *   without a record page;
			 * - a function: New calls it with `showNew`, which opens the create
			 *   form (call it only with a record page);
			 * - a string: a disabled New with this string as its tooltip;
			 * - an array: one button per entry, whose onClick gets `showNew`
			 *   (`onClick: undefined` disables the button).
			 * Any other value throws "invalid type" while rendering.
			 */
			onAddNew?:
				| ((showNew: () => void) => void)
				| string
				| (Omit<IDataGridAddButton, "onClick"> & {
						onClick: ((showNew: () => void) => void) | undefined;
				  })[];
			/**
			 * Passed to the grid's onAddNew as it is, without the newPermission
			 * check; replaces onAddNew and newPermissionHint when set
			 */
			forceAddNew?: BackendDataGridProps<M>["onAddNew"];
		};
	/**
	 * Component wrapping the DataGrid
	 */
	gridWrapper?: React.ComponentType<GridWrapperProps>;
	/**
	 * Custom BackendDataGrid component
	 * @remarks It gets a ref, which it has to pass on to BackendDataGrid for
	 *          CrudDispatch.getGridQuery
	 */
	gridComponent?: React.ComponentType<
		BackendDataGridProps<M> & React.RefAttributes<DataGridDispatch>
	>;
	/**
	 * The record delete permission
	 */
	deletePermission: Permission;
	/**
	 * Hint as to why delete permissions are not granted
	 */
	deletePermissionHint?: string;
	/**
	 * Viewing records: a record page needs readPermission or editPermission, and shows
	 * read-only without editPermission; the grid's Edit is then "View" (eye icon). Set it
	 * to `false` to show records only to users with editPermission.
	 * Users with neither get no Edit or View in the grid, and a record they open anyway
	 * (by URL, initialView, openView or the page's open) shows forbiddenPage (without one,
	 * the record page read-only). The one exception is the record the create form has just
	 * saved: it stays shown, read-only, until the next view switch, also to a user with
	 * newPermission only.
	 */
	readPermission: Permission;
	/**
	 * The record edit permission
	 */
	editPermission: Permission;
	/**
	 * For users without editPermission: the text of a record page's read-only reason
	 * (Save's tooltip and accessible description), also on the record the create form
	 * has just saved. Without it the reason has no text, and DefaultFormPage shows only
	 * Back. The create form uses newPermissionHint instead.
	 */
	editPermissionHint?: string;
	/**
	 * Creating records: the grid's New (see gridProps.onAddNew), the "new"
	 * view and the importer. A user without it who opens "new" anyway (by URL,
	 * initialView, openView or the page's open) gets forbiddenPage (without one,
	 * a read-only create form).
	 */
	newPermission: Permission;
	/**
	 * For users without newPermission: the grid shows a disabled New with this
	 * text as its tooltip, and the read-only create form they get without
	 * forbiddenPage (see newPermission) has it as the text of its read-only reason
	 * (Save's tooltip and accessible description). Without it they get no New, and
	 * that reason has no text, so DefaultFormPage shows only Back. Users with
	 * newPermission never see it.
	 */
	newPermissionHint?: string;
	/**
	 * The records export permission
	 */
	exportPermission: Permission;
	/**
	 * Disables routing and uses an internal state instead (useful for dialogs). The record
	 * page's Form gets `disableRouting` too, so `RoutedTabs` in it keep their open tab in
	 * state as well, and every record opens on the default tab.
	 */
	disableRouting?: boolean;
	/**
	 * Unmounts the grid when showing form. Resets scroll in grid when coming back from form.
	 * Useful for performance optimization or dialog handling where no Grid is shown
	 */
	disableBackgroundGrid?: boolean;
	/**
	 * If routing is disabled: set the initial view (id, "new", "import", "devimport" or null), defaults to null
	 * @see CrudSpecialIds
	 */
	initialView?: string | null;
	/**
	 * Shown instead of a view the user may not open, routed or with disableRouting: a
	 * record without readPermission and editPermission (see readPermission for the record
	 * the create form has just saved), "new" without newPermission, and an import view
	 * ("import" or "devimport") that is not enabled (enableUserImport, enableDevImport) or
	 * that the user may not import in (see enableUserImport)
	 * If not set: such a record or "new" shows its record page read-only, an enabled
	 * import view shows to every user, and an import view that is not enabled shows
	 * nothing
	 */
	forbiddenPage?: React.ComponentType;
	/**
	 * Route component to use
	 */
	routeComponent?: React.ComponentType<RouteProps>;
	/**
	 * Enables the import: the grid's Import, for users with newPermission (and
	 * editPermission when importUpdateKey is set), and the view it opens,
	 * `<url>/import` (with disableRouting the view "import"). Without it that
	 * view does not exist: it shows forbiddenPage, or nothing.
	 * @remarks The library's importer is the guided one with importConfig only;
	 *          without importConfig it is the unguided one (see enableDevImport)
	 * @default false
	 */
	enableUserImport?: boolean;
	/**
	 * Enables the unguided developer importer at `<url>/devimport` (with
	 * disableRouting the view "devimport"), for users who may import (see
	 * enableUserImport); the grid offers no button for it. Its Connect data step
	 * runs the JavaScript the user types for each field, and its last step creates
	 * (or updates) the records through the connector: a tool for developers
	 * working out an importConfig, not for end users, e.g.
	 * `enableDevImport={process.env.NODE_ENV === "development"}`. Without it
	 * that view does not exist: it shows forbiddenPage, or nothing.
	 * @default false
	 */
	enableDevImport?: boolean;
	/**
	 * Import config (should be set if enableUserImport set)
	 */
	importConfig?: CrudImportProps<M>["importConfig"];
	/**
	 * Import update key (primary key substitute)
	 */
	importUpdateKey?: CrudImportProps<M>["updateKey"];
	/**
	 * Additional filters to be sent when doing update key index requests
	 */
	importUpdateKeyAdditionalFilters?: CrudImportProps<M>["updateKeyAdditionalFilters"];
	/**
	 * How-to information for the import
	 */
	importHowTo?: CrudImportProps<M>["howTo"];
	/**
	 * Additional record validation for imported records
	 */
	importValidate?: CrudImportProps<M>["validate"];
	/**
	 * Custom Import UI
	 */
	importUI?: React.ComponentType<CrudImportProps<M>>;
	/**
	 * Callback called when goBack is called in form (returning from form to data grid), or
	 * showOverview, before the list shows. With disableRouting it waits until the user has
	 * confirmed leaving a record page with unsaved changes (see CrudDispatch.showOverview),
	 * so a goBackCallback that closes a dialog keeps it open after "No". Routed, it is
	 * called before the navigation, which such a record page holds back to ask.
	 */
	goBackCallback?: () => void;
}

export interface CRUDGridVisibilityWrapperOwnerState {
	hidden: boolean;
}
const GridVisibilityWrapper = styled("div", {
	name: "CcCrud",
	slot: "gridWrapper",
})({
	width: "100%",
	height: "100%",
	// takes the focus when the list comes back without a control to return it to, as long
	// as it has it (tabindex -1, not a tab stop): no focus ring
	outline: "none",
	"&.Mui-hidden": {
		display: "none",
	},
});

const ViewWrapper = styled("div", {
	name: "CcCrud",
	slot: "view",
})({
	width: "100%",
	height: "100%",
	// takes the focus when the view opens, as long as it has it (tabindex -1, not a tab
	// stop): no focus ring
	outline: "none",
});

/**
 * The theme slots of CRUD (`components.CcCrud.styleOverrides`):
 * - `gridWrapper`: the element around the grid (and gridWrapper); while another view
 *   shows it has the class `Mui-hidden` (display: none)
 * - `view`: the element around the record page or the importer, present while one of
 *   them shows
 * Both fill their parent (width and height 100%). When a view switch gives one of them the
 * keyboard focus, it has `tabindex="-1"` for as long as it keeps the focus, and no outline.
 */
export type CrudClassKey = "gridWrapper" | "view";

export interface CrudDispatch {
	/**
	 * Force-refreshes the grid: every call reloads it, also several in a row
	 */
	refreshGrid: () => void;
	/**
	 * Go back to datagrid
	 * @param forceRefresh refresh grid, default false
	 * @remarks Leaving a record page with unsaved changes asks "Leave form page?" first, as
	 *          openView does
	 */
	showOverview: (forceRefresh?: boolean) => void;
	/**
	 * Open view; a fresh record page for another view, see CrudFormProps.open
	 * @param id ID to open
	 * @param forceRefresh force refresh grid, default false
	 * @remarks Leaving a record page with unsaved changes (its form page's leave guard is on,
	 *          as DefaultFormPage switches it on) asks "Leave form page?" first, and the view
	 *          switches only after Yes. Routed, the navigation meets the guard. With
	 *          disableRouting, CRUD asks the guard itself, from wherever the switch is called
	 *          (the page's open or goBack, this dispatch, the ref), and the switch, with the
	 *          grid refresh and goBackCallback that go with it, waits for the answer; without
	 *          unsaved changes it happens at once. A switch made while the question is open
	 *          does not ask again: the open question answers for it, and Yes shows the view
	 *          of the latest switch.
	 */
	openView: (
		id: "import" | "devimport" | "new" | string,
		forceRefresh?: boolean,
	) => void;
	/**
	 * The query the grid currently shows
	 * @returns The query, see DataGridDispatch.getQuery, or undefined while the
	 *          grid isn't mounted (disableBackgroundGrid with a form open),
	 *          while it waits for the state its persistence provider loads, or
	 *          if the gridComponent doesn't pass its ref on
	 */
	getGridQuery: () => DataGridQuery | undefined;
}

const CrudDispatchContext = React.createContext<CrudDispatch | undefined>(
	undefined,
);
export const useCrudDispatchContext = (): CrudDispatch => {
	const ctx = useContext(CrudDispatchContext);
	if (!ctx) throw new Error("CrudDispatchContext not set");
	return ctx;
};

/**
 * The view ids a CRUD reserves next to record ids: "import" (the guided importer),
 * "devimport" (the unguided importer) and "new" (the create form). An id names one of them
 * in any case, as routes compare their literal segments: `<url>/NEW` is the create form as
 * `<url>/IMPORT` is the importer, and `openView("NEW")`, `open("NEW")` and (with
 * disableRouting) `initialView="NEW"` open the create form too. A record whose id is one of
 * them, in any case, cannot be opened in a CRUD, routed or with disableRouting. To tell one
 * from a record id as CRUD does: `CrudSpecialIds.includes(id.toLowerCase())`.
 */
export const CrudSpecialIds = ["import", "devimport", "new"];

/**
 * The view an id opens in a CRUD
 * @param id A record id, or a special id in any case
 * @returns The special id in lower case (see CrudSpecialIds), else the record id as it is
 */
const toViewId = (id: string): string => {
	const special = id.toLowerCase();
	return CrudSpecialIds.includes(special) ? special : id;
};

interface FormPageWrapperProps<M extends ModelUnknown> {
	children: CrudProps<M>["children"];
	form: (
		id: string,
		children: NonNullable<CrudProps<M>["children"]>,
	) => React.ReactElement;
}
const FormPageWrapper = <M extends ModelUnknown>(
	props: FormPageWrapperProps<M>,
) => {
	const params = useParams();
	if (!props.children) return <></>;
	return (
		<Suspense fallback={<Loader />}>
			{props.form(toViewId(params.id ?? ""), props.children)}
		</Suspense>
	);
};

/**
 * The record page as CRUD hands it to the Form: the page component of the app, which also
 * tells CRUD the leave guard of the Form it is shown in, for the view switches of a
 * disableRouting CRUD (see showView)
 * @param Page The page component (CrudProps.children)
 * @param guardRef Holds the guard while the page is mounted
 * @returns The page component to pass to the Form; create it once per Page
 */
const withRecordPageGuard = <M extends ModelUnknown>(
	Page: React.ComponentType<PageProps<M, CrudFormProps>>,
	guardRef: React.RefObject<FormPageGuard | null>,
) => {
	const CrudRecordPage = (props: PageProps<M, CrudFormProps>) => {
		const guard = useContext(FormPageGuardContext);
		// a layout effect: set before the passive effects of the page run, which may switch
		useLayoutEffect(() => {
			guardRef.current = guard;
			return () => {
				if (guardRef.current === guard) guardRef.current = null;
			};
		}, [guard]);
		return <Page {...props} />;
	};
	return CrudRecordPage;
};

/**
 * A location pathname in the form of a route's url, which has no trailing or repeated slashes
 * @param pathname The pathname
 */
const toRouteUrl = (pathname: string) =>
	"/" +
	pathname
		.split("/")
		.filter((segment) => segment)
		.join("/");

/**
 * The view a routed CRUD shows
 * @param pathname The location pathname
 * @param routeUrl The url of the CRUD's route
 * @returns null for the list, else the view of the first segment below the CRUD's url,
 *          percent-decoded as its route's `:id` param (see toViewId): a record id, "new",
 *          "import" or "devimport" (the record page's own sub-routes, e.g. tabs, are part
 *          of that view)
 */
const toRoutedView = (pathname: string, routeUrl: string): string | null => {
	const path = toRouteUrl(pathname);
	if (path === routeUrl) return null;
	return toViewId(
		decodeSegment(
			path
				.substring(routeUrl.length)
				.split("/")
				.find((segment) => segment) ?? "",
		),
	);
};

/**
 * A view of a CRUD, and how many view switches led to it
 */
interface CrudView {
	/**
	 * null for the list, else a record id, "new", "import" or "devimport"
	 */
	id: string | null;
	/**
	 * The view switches since the CRUD mounted
	 */
	switches: number;
}

/**
 * Has the keyboard focus no place to stay after a view switch: on no element, on the page or
 * on a container around the element that is to take it (where it falls when the focused
 * element is removed), or inside the part of the CRUD that was just hidden?
 * @param target The element that is to take the focus
 * @param hidden The part of the CRUD that was hidden, if any
 */
const isFocusLost = (target: HTMLElement, hidden: HTMLElement | null) => {
	const active = target.ownerDocument.activeElement;
	if (active === target) return false;
	return !active || active.contains(target) || !!hidden?.contains(active);
};

const CRUD = <M extends ModelUnknown>(
	props: CrudProps<M>,
	ref: React.Ref<CrudDispatch>,
) => {
	const { t } = useCCTranslations();
	const navigate = useNavigate();
	const routeCtx = useContext(RouteContext);
	if (!props.disableRouting && !routeCtx) throw new Error("no route match");
	const routeUrl = routeCtx ? routeCtx.url : "";
	const location = useLocation();
	const [perms] = usePermissionContext();
	const {
		disableRouting,
		disableBackgroundGrid,
		forbiddenPage: ForbiddenPage,
		enableUserImport: requestEnableUserImport,
		enableDevImport,
		importConfig,
		importUpdateKey,
		importHowTo,
		importUpdateKeyAdditionalFilters,
		importValidate,
		goBackCallback,
	} = props;
	const hasImportPermission =
		(!importUpdateKey || hasPermission(perms, props.editPermission)) &&
		hasPermission(perms, props.newPermission);
	const enableUserImport = requestEnableUserImport && hasImportPermission;
	const GridWrapper = props.gridWrapper ?? React.Fragment;
	const RouteComponent = props.routeComponent ?? Route;
	const ImportUI = props.importUI ?? CrudImport;
	const { history } = useHistoryRouterContext();
	// with disableRouting: the view initialView names, read at mount
	const initialView =
		props.initialView == null ? null : toViewId(props.initialView);
	const [id, setId] = useState<string | null>(initialView);
	// a count, not the time, so that every call reloads, also two within one millisecond
	const [gridRefreshToken, setGridRefreshToken] = useState(0);

	// The record page's Form is keyed by the number of view switches: every switch of the
	// view (to another record, "new", the list or an importer) gives it a fresh Form, except
	// the move of the create form to the record it has just saved (handleSubmit).
	const [viewSwitches, setViewSwitches] = useState(0);
	// The latest view, also one that has not rendered yet: switches made in one go (in one
	// event, or a save followed by open("new")) render once, but count one by one here, and
	// a save that resolves later reads from it whether its create form is still shown.
	const latestView = useRef<CrudView>({
		id: disableRouting
			? initialView
			: toRoutedView(location.pathname, routeUrl),
		switches: 0,
	});
	// set while the routed move of the create form to its saved record navigates: the view it
	// moves to, which keeps its switch count
	const formMove = useRef<CrudView | null>(null);
	// the view switch count at which the create form moved on to the record it has just saved:
	// that record shows to a user who may only create, until the next view switch
	const [savedRecordSwitches, setSavedRecordSwitches] = useState<number | null>(
		null,
	);
	const countViewSwitch = useCallback((view: string | null) => {
		const latest = latestView.current;
		if (latest.id === view) return;
		latestView.current = { id: view, switches: latest.switches + 1 };
		setViewSwitches(latest.switches + 1);
	}, []);

	// the leave guard of the Form of the record page shown, while its page is mounted (see
	// withRecordPageGuard); null once a switch leaves it
	const recordPageGuard = useRef<FormPageGuard | null>(null);
	const recordPage = useMemo(
		() =>
			props.children
				? withRecordPageGuard(props.children, recordPageGuard)
				: undefined,
		[props.children],
	);
	// with disableRouting, the switch that the open "Leave form page?" question of a record
	// page (its guard) decides about: a switch made while it is open takes its place, as a
	// navigation does routed
	const pendingSwitch = useRef<{ guard: FormPageGuard; go: () => void } | null>(
		null,
	);

	// shows a view: with disableRouting in state, routed by a navigation, which the location
	// listener below counts. A record page with unsaved changes asks first: routed, its leave
	// guard holds back the navigation; with disableRouting, the guard is asked here, and the
	// switch happens after Yes.
	// onSwitch runs right before the view switches (routed: before the navigation)
	const showView = useCallback(
		(target: string | null, onSwitch?: () => void) => {
			const view = target === null ? null : toViewId(target);
			if (!disableRouting) {
				onSwitch?.();
				navigate(view === null ? routeUrl : `${routeUrl}/${view}`);
				return;
			}
			const go = () => {
				onSwitch?.();
				// the record page is left: it asks no more, also before it unmounts
				if (latestView.current.id !== view) recordPageGuard.current = null;
				countViewSwitch(view);
				setId(view);
			};
			const guard = recordPageGuard.current;
			const pending = pendingSwitch.current;
			if (pending && pending.guard === guard) {
				pending.go = go;
				return;
			}
			// the open question of a record page that is gone went with it: it decides nothing
			pendingSwitch.current = null;
			// no record page to leave (the list, an importer, a Form still loading or forbidden),
			// or it stays
			if (!guard || latestView.current.id === view) {
				go();
				return;
			}
			const question = { guard, go };
			pendingSwitch.current = question;
			// never rejects; runs go at once when the page has no unsaved changes
			void guard
				.confirmLeave(() => {
					if (pendingSwitch.current !== question) return;
					pendingSwitch.current = null;
					question.go();
				})
				.then(() => {
					if (pendingSwitch.current === question) pendingSwitch.current = null;
				});
		},
		[countViewSwitch, disableRouting, navigate, routeUrl],
	);

	// routed: the view follows the location. The history reports every navigation, also each
	// of several in one go that render once
	useLayoutEffect(() => {
		if (disableRouting) return;
		const follow = (pathname: string) => {
			const view = toRoutedView(pathname, routeUrl);
			const move = formMove.current;
			if (move && move.id === view) {
				latestView.current = move;
				return;
			}
			countViewSwitch(view);
		};
		const unlisten = history.listen((update) =>
			follow(update.location.pathname),
		);
		// a navigation before the listener was added (e.g. in a mount effect of a child)
		follow(history.location.pathname);
		return unlisten;
	}, [countViewSwitch, disableRouting, history, routeUrl]);

	const showEditPage = useCallback((id: string) => showView(id), [showView]);

	const showNewPage = useCallback(() => showView("new"), [showView]);

	const refreshGrid = useCallback(() => {
		setGridRefreshToken((token) => token + 1);
	}, []);

	const gridRef = useRef<DataGridDispatch>(null);
	const getGridQuery = useCallback(() => gridRef.current?.getQuery(), []);

	// read when the list shows, which may wait for the user's answer (see showView)
	const goBackCallbackRef = useRef(goBackCallback);
	useLayoutEffect(() => {
		goBackCallbackRef.current = goBackCallback;
	}, [goBackCallback]);
	const showOverview = useCallback(
		(forceRefresh?: boolean) => {
			showView(null, () => {
				goBackCallbackRef.current?.();
				if (forceRefresh) refreshGrid();
			});
		},
		[showView, refreshGrid],
	);

	const openView = useCallback(
		(id: "import" | "devimport" | "new" | string, forceRefresh?: boolean) => {
			showView(id, forceRefresh ? refreshGrid : undefined);
		},
		[showView, refreshGrid],
	);

	// a save resolves long after the render it started in: handleSubmit reads from
	// latestView where the user is then, as they may have left the create form while it saved
	const mountedRef = useRef(false);
	useEffect(() => {
		mountedRef.current = true;
		return () => {
			mountedRef.current = false;
		};
	}, []);

	/**
	 * The onSubmit of the record page's Form
	 * @param formSwitches The view switch count of the Form that saved (its key)
	 */
	const handleSubmit = useCallback(
		async (
			formSwitches: number,
			data: ModelRecord<M>,
			submit: ModelRecord<M>,
			old: ModelRecord<M>,
		) => {
			// move on to the saved record if the create form that saved is still shown: no view
			// switch since it opened. A user who left it while it saved (another record, the
			// list, another page, a closed view) stays where they went, also in a create form
			// opened again
			const { id } = data as Record<"id", string>;
			const latest = latestView.current;
			if (
				// the CRUD is gone, and the create form with it
				mountedRef.current &&
				latest.id === "new" &&
				latest.switches === formSwitches
			) {
				// the Form stays: no view switch
				const moved: CrudView = { id, switches: formSwitches };
				setSavedRecordSwitches(formSwitches);
				if (disableRouting) {
					latestView.current = moved;
					setId(id);
				} else {
					// the saved record opens where the create form is, e.g. on the same
					// tab: <url>/new/permissions becomes <url>/<id>/permissions
					const subPath = history.location.pathname
						.substring(routeUrl.length)
						.split("/")
						.filter((segment) => segment)
						.slice(1);
					// the Form stays, so this moves the form page rather than leaving it, and
					// its leave guard lets it pass: a control's own dirty state may not have
					// caught up with the saved record yet. The user stays where they are on the
					// page, so the scroll position stays too. Held back by another guard and
					// let go later, it counts as a view switch: the saved record in a fresh Form
					formMove.current = moved;
					try {
						navigate([`${routeUrl}/${id}`, ...subPath].join("/"), {
							replace: true,
							state: FORM_PAGE_MOVE_STATE,
							preventScrollReset: true,
						});
					} finally {
						formMove.current = null;
					}
				}
			}

			refreshGrid();

			if (props.formProps.onSubmit) {
				await props.formProps.onSubmit(data, submit, old);
			}
		},
		[props.formProps, disableRouting, history, navigate, routeUrl, refreshGrid],
	);
	// the onSubmit of the Form shown now, which tells handleSubmit that this Form saved
	const handleFormSubmit = useCallback(
		(data: ModelRecord<M>, submit: ModelRecord<M>, old: ModelRecord<M>) =>
			handleSubmit(viewSwitches, data, submit, old),
		[handleSubmit, viewSwitches],
	);

	const handleImportButton = useCallback(() => showView("import"), [showView]);

	const MyBackendDataGrid = props.gridComponent ?? BackendDataGrid;

	const grid = (globalScrollListener: boolean) => (
		<Suspense fallback={<Loader />}>
			<GridWrapper>
				<MyBackendDataGrid
					ref={gridRef}
					enableDelete={hasPermission(perms, props.deletePermission)}
					disableDeleteHint={props.deletePermissionHint}
					disableExport={!hasPermission(perms, props.exportPermission)}
					{...props.gridProps}
					model={props.model}
					forceRefreshToken={gridRefreshToken.toString()}
					onEdit={
						(hasPermission(perms, props.readPermission) ||
							hasPermission(perms, props.editPermission)) &&
						props.children
							? showEditPage
							: undefined
					}
					editIcon={
						hasPermission(perms, props.editPermission) ? undefined : ViewIcon
					}
					editLabel={
						hasPermission(perms, props.editPermission)
							? undefined
							: t("backend-components.crud.grid.view")
					}
					onAddNew={
						props.gridProps.forceAddNew ??
						(hasPermission(perms, props.newPermission)
							? props.gridProps.onAddNew == null
								? // the default New opens the create form, which needs a record page
									props.children
									? showNewPage
									: undefined
								: typeof props.gridProps.onAddNew === "string"
									? props.gridProps.onAddNew
									: typeof props.gridProps.onAddNew === "function"
										? () =>
												(
													props.gridProps.onAddNew as (
														showNew: () => void,
													) => void
												)(showNewPage)
										: Array.isArray(props.gridProps.onAddNew)
											? props.gridProps.onAddNew.map(
													(btn): IDataGridAddButton => ({
														...btn,
														onClick: btn.onClick
															? () => btn.onClick!(showNewPage)
															: undefined,
													}),
												)
											: throwError("invalid type")
							: props.newPermissionHint)
					}
					onImport={enableUserImport ? handleImportButton : undefined}
					globalScrollListener={globalScrollListener}
				/>
			</GridWrapper>
		</Suspense>
	);

	const importer = (guided: boolean) => {
		// an import view exists only where the app enables it, routed or not: otherwise its
		// id is still reserved (no record page for it), and it is forbidden or empty
		const enabled = guided ? requestEnableUserImport : enableDevImport;
		if (!enabled || (!hasImportPermission && ForbiddenPage)) {
			return ForbiddenPage ? <ForbiddenPage /> : <></>;
		}
		return (
			<ImportUI
				model={props.model}
				importConfig={importConfig}
				updateKey={importUpdateKey}
				updateKeyAdditionalFilters={importUpdateKeyAdditionalFilters}
				howTo={importHowTo}
				validate={importValidate}
				guided={guided}
			/>
		);
	};

	/**
	 * May the user open this view of the record page? "new" needs newPermission, a record
	 * readPermission or editPermission, except the record the create form has just saved
	 * @param id "new" or a record id
	 */
	const mayOpenRecordPage = (id: string) =>
		id === "new"
			? hasPermission(perms, props.newPermission)
			: hasPermission(perms, props.readPermission) ||
				hasPermission(perms, props.editPermission) ||
				// no view switch since the create form moved on to it
				savedRecordSwitches === viewSwitches;

	/**
	 * The record page for a view, or forbiddenPage if the user may not open it
	 * @param id "new" or a record id
	 * @param formComponent The page component of the Form (recordPage)
	 */
	const form = (
		id: string,
		formComponent: NonNullable<typeof props.children>,
	) => {
		if (ForbiddenPage && !mayOpenRecordPage(id)) return <ForbiddenPage />;
		return (
			<DialogContextProvider>
				<Form
					id={id === "new" ? null : id}
					// a fresh Form for every view switch (see viewSwitches)
					key={viewSwitches}
					model={props.model}
					{...props.formProps}
					readOnlyReasons={{
						...props.formProps.readOnlyReasons,
						...(id === "new"
							? !hasPermission(perms, props.newPermission) && {
									permissions: props.newPermissionHint ?? null,
								}
							: !hasPermission(perms, props.editPermission) && {
									permissions: props.editPermissionHint ?? null,
								}),
					}}
					onSubmit={handleFormSubmit}
					disableRouting={disableRouting}
					customProps={
						props.formProps.customProps ?? {
							goBack: showOverview,
							open: openView,
							hasCustomSubmitHandler: props.formProps.onSubmit != null,
						}
					}
				>
					{formComponent}
				</Form>
			</DialogContextProvider>
		);
	};

	const dispatch = useMemo(
		(): CrudDispatch => ({
			refreshGrid,
			openView,
			showOverview,
			getGridQuery,
		}),
		[refreshGrid, openView, showOverview, getGridQuery],
	);

	useImperativeHandle(ref, () => dispatch, [dispatch]);

	// null for the list, else the id of the record page or importer
	const shownView = disableRouting
		? id
		: toRoutedView(location.pathname, routeUrl);
	const showGrid = shownView === null;

	useEffect(() => {
		window.dispatchEvent(new UIEvent("resize", { bubbles: true })); // trigger size recalculations
	}, [showGrid]);

	// Keyboard focus on a view switch. Opening a view hides the list and with it the focused
	// Edit, New or Import; leaving a view removes the focused Back. Where the focus fell to
	// the page or into the hidden list, it moves on: back on the list to the control that had
	// it there last, else (and when a view opens) to the container of what is shown. Focus
	// the new view took itself (autoFocus) or that is outside the CRUD stays where it is.
	const gridWrapperRef = useRef<HTMLDivElement>(null);
	const viewWrapperRef = useRef<HTMLDivElement>(null);
	// the element in the list that had the focus last: the control that opened the view
	const gridFocusRef = useRef<HTMLElement | null>(null);
	const handleGridFocus = useCallback(
		(evt: React.FocusEvent<HTMLDivElement>) => {
			const target = evt.target as Element;
			// a popup of the list is in a portal, outside of it: the control that opened the
			// popup stays the one to return to
			if (target === evt.currentTarget || !evt.currentTarget.contains(target))
				return;
			if (target instanceof HTMLElement) gridFocusRef.current = target;
		},
		[],
	);
	const focusedView = useRef(shownView);
	const focusCheckPending = useRef(false);
	// a layout effect: back on the list, the opener gets the focus before a HistoryRouter
	// moves it to the page heading after the navigation
	useLayoutEffect(() => {
		if (focusedView.current === shownView) return;
		focusedView.current = shownView;
		focusCheckPending.current = true;
		const gridWrapper = gridWrapperRef.current;
		const opener = gridFocusRef.current;
		if (!gridWrapper || !opener || !gridWrapper.contains(opener)) {
			// no opener, or one whose list was unmounted (disableBackgroundGrid)
			gridFocusRef.current = null;
			return;
		}
		if (shownView === null && isFocusLost(gridWrapper, null)) opener.focus();
	}, [shownView]);
	// a passive effect, after the HistoryRouter's layout effect: a page heading it focused
	// keeps the focus. Then the container takes the focus if it still has no place: the
	// opener may be disabled or gone, and a view shows its content once it has loaded.
	useEffect(() => {
		if (!focusCheckPending.current) return;
		focusCheckPending.current = false;
		const gridWrapper = gridWrapperRef.current;
		const target = shownView === null ? gridWrapper : viewWrapperRef.current;
		if (!target) return;
		if (!isFocusLost(target, shownView === null ? null : gridWrapper)) return;
		focusContainer(target);
	}, [shownView]);

	return (
		<CrudDispatchContext.Provider value={dispatch}>
			{disableRouting ? (
				<>
					{(id === null || !disableBackgroundGrid) && (
						<GridVisibilityWrapper
							ref={gridWrapperRef}
							onFocus={handleGridFocus}
							className={!showGrid ? "Mui-hidden" : undefined}
						>
							{grid(id === null)}
						</GridVisibilityWrapper>
					)}
					{id !== null && (
						<ViewWrapper ref={viewWrapperRef}>
							{id === "import" && importer(true)}
							{id === "devimport" && importer(false)}
							{id !== "import" &&
								id !== "devimport" &&
								recordPage &&
								form(id, recordPage)}
						</ViewWrapper>
					)}
				</>
			) : (
				<>
					{(id === null || !disableBackgroundGrid) && (
						<GridVisibilityWrapper
							ref={gridWrapperRef}
							onFocus={handleGridFocus}
							className={!showGrid ? "Mui-hidden" : undefined}
						>
							{grid(showGrid)}
						</GridVisibilityWrapper>
					)}
					{!showGrid && (
						<ViewWrapper ref={viewWrapperRef}>
							{props.children && (
								<Routes>
									<RouteComponent path={`import/*`} element={importer(true)} />
									<RouteComponent
										path={`devimport/*`}
										element={importer(false)}
									/>
									<RouteComponent
										path={`:id/*`}
										element={
											<FormPageWrapper form={form}>
												{recordPage}
											</FormPageWrapper>
										}
									/>
								</Routes>
							)}
						</ViewWrapper>
					)}
				</>
			)}
		</CrudDispatchContext.Provider>
	);
};

export type CrudType = <M extends ModelUnknown>(
	props: CrudProps<M> & React.RefAttributes<CrudDispatch>,
) => React.ReactElement | null;

/**
 * A model's list (BackendDataGrid) with a record page (a Form whose page component is
 * `children`) and an importer, each a view of its own: routed (the default) at the
 * Route's url and below it, with disableRouting in component state.
 *
 * Every view switch gives the record page a fresh Form: to another record, "new", the
 * list or an importer, from code or by a navigation, also several in one go. The one
 * exception is the move of the create form to the record it has just saved, which keeps
 * the Form (see CrudProps.formProps).
 *
 * Leaving a record page with unsaved changes asks "Leave form page?" first, routed and with
 * disableRouting, wherever the switch comes from (see CrudDispatch.openView).
 *
 * The keyboard focus follows a view switch. When a record page (also "new") or the
 * importer opens and the focus was in the list, which is hidden then, or fell to the page,
 * the view's container (theme slot `view`) takes it, so the next Tab goes to the view's
 * first control. Back on the list, the control in it that had the focus last (the Edit,
 * View, New or Import that opened the view) gets it back; if that is gone or disabled, the
 * list's container (theme slot `gridWrapper`) takes it. Neither container is a tab stop.
 * Focus outside the CRUD (e.g. on a button that calls the ref's openView), focus the new
 * view moved itself (`autoFocus`), and the page heading a HistoryRouter focused after the
 * navigation stay where they are, and nothing moves on the first render.
 */
export default React.memo(React.forwardRef(CRUD)) as CrudType;
