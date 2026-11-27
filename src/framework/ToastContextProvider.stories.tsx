import React, { useCallback, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
// eslint-disable-next-line import/no-unresolved
import { expect, waitFor, within } from "storybook/test";
import {
	Button,
	Dialog,
	DialogActions,
	DialogContent,
	DialogTitle,
	Stack,
} from "@mui/material";
import { createMemoryHistory } from "history";
import ToastContextProvider, { useToastContext } from "./ToastContextProvider";
import ToastOutlet from "./ToastOutlet";
import DialogContextProvider, {
	useDialogContext,
} from "./DialogContextProvider";
import { useCloseThisDialog } from "./PushedDialogCloseContext";
import { setFrameworkHistory } from "./History";

// DialogContextProvider follows the FrameworkHistory, outside a HistoryRouter, to close its
// dialogs on a navigation to another path
setFrameworkHistory(createMemoryHistory());

// The toast renders in a portal, so query from the document body
const body = within(document.body);

const ToastDecorator = (Story: React.ComponentType) => (
	<ToastContextProvider>
		<Story />
	</ToastContextProvider>
);

const meta: Meta = {
	title: "Framework/ToastContext",
	decorators: [ToastDecorator],
	parameters: { layout: "centered" },
};
export default meta;

const ToastDemo = () => {
	const [showToast, closeToast] = useToastContext();
	const showSuccess = useCallback(
		() => showToast({ severity: "success", message: "Saved." }),
		[showToast],
	);
	const showError = useCallback(
		() =>
			showToast({
				severity: "error",
				title: "Not saved",
				message: "The server refused the change.",
			}),
		[showToast],
	);
	return (
		<Stack direction={"row"} spacing={2}>
			<Button variant={"contained"} color={"success"} onClick={showSuccess}>
				Show success
			</Button>
			<Button variant={"contained"} color={"error"} onClick={showError}>
				Show error
			</Button>
			<Button variant={"outlined"} onClick={closeToast}>
				Close toast
			</Button>
		</Stack>
	);
};

export const Default: StoryObj = {
	render: () => <ToastDemo />,
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "Show success" }));
		// the text is written into the toast a frame after the toast is shown
		await waitFor(() =>
			expect(body.getByRole("status")).toHaveTextContent("Saved."),
		);

		// a new toast replaces the one shown
		await userEvent.click(canvas.getByRole("button", { name: "Show error" }));
		await waitFor(() =>
			expect(body.getByRole("alert")).toHaveTextContent(
				"The server refused the change.",
			),
		);
		await waitFor(() => expect(body.queryByRole("status")).toBeNull());

		await userEvent.click(
			within(body.getByRole("alert")).getByRole("button", { name: "Close" }),
		);
		await waitFor(() => expect(body.queryByRole("alert")).toBeNull());
	},
};

export const ClosedByTheApp: StoryObj = {
	render: () => <ToastDemo />,
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "Show success" }));
		await body.findByRole("status");
		await userEvent.click(canvas.getByRole("button", { name: "Close toast" }));
		await waitFor(() => expect(body.queryByRole("status")).toBeNull());
	},
};

const DialogDemo = () => {
	const [showToast] = useToastContext();
	const [open, setOpen] = useState(false);
	const openDialog = useCallback(() => setOpen(true), []);
	const closeDialog = useCallback(() => setOpen(false), []);
	const copy = useCallback(
		() => showToast({ severity: "success", message: "Link copied." }),
		[showToast],
	);
	return (
		<>
			<Button variant={"contained"} onClick={openDialog}>
				Open dialog
			</Button>
			<Dialog open={open} onClose={closeDialog}>
				<DialogContent>The toast shows above this dialog.</DialogContent>
				<DialogActions>
					<Button onClick={copy}>Copy link</Button>
					<Button onClick={closeDialog}>Close dialog</Button>
				</DialogActions>
			</Dialog>
		</>
	);
};

export const FromADialog: StoryObj = {
	render: () => <DialogDemo />,
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "Open dialog" }));
		const dialog = await body.findByRole("dialog");
		await userEvent.click(
			within(dialog).getByRole("button", { name: "Copy link" }),
		);
		// the dialog hides the app from screen readers, the toast stays reachable
		await waitFor(() =>
			expect(body.getByRole("status")).toHaveTextContent("Link copied."),
		);
	},
};

const TOP_CENTER = { vertical: "top", horizontal: "center" } as const;

const PlacedDemo = () => {
	const [showToast] = useToastContext();
	const showAtTop = useCallback(
		() =>
			showToast({
				message: "Label scanned.",
				anchorOrigin: TOP_CENTER,
			}),
		[showToast],
	);
	const showDefault = useCallback(
		() => showToast({ message: "Saved." }),
		[showToast],
	);
	return (
		<Stack direction={"row"} spacing={2}>
			<Button variant={"contained"} onClick={showAtTop}>
				Show at the top
			</Button>
			<Button variant={"outlined"} onClick={showDefault}>
				Show where the theme says
			</Button>
		</Stack>
	);
};

/**
 * A toast can be placed where it doesn't cover the page's controls, e.g. at the
 * top of a screen whose controls sit at the bottom. The next toast without a
 * placement of its own is shown where the theme says again.
 */
export const Placed: StoryObj = {
	render: () => <PlacedDemo />,
	play: async ({ canvas, userEvent }) => {
		const snackbarOf = (element: HTMLElement) =>
			element.closest(".MuiSnackbar-root");

		await userEvent.click(
			canvas.getByRole("button", { name: "Show at the top" }),
		);
		const top = snackbarOf(await body.findByRole("status"));
		await expect(top).toHaveClass("MuiSnackbar-anchorOriginTopCenter");

		await userEvent.click(
			canvas.getByRole("button", { name: "Show where the theme says" }),
		);
		await waitFor(() =>
			expect(body.getByRole("status")).toHaveTextContent("Saved."),
		);
		await expect(snackbarOf(body.getByRole("status"))).toHaveClass(
			"MuiSnackbar-anchorOriginBottomRight",
		);
	},
};

const MOBILE = { viewport: { value: "mobile1", isRotated: false } };

const PlacedOnPhonesDemo = () => {
	const [showToast] = useToastContext();
	const showAtBottom = useCallback(
		() => showToast({ message: "Label scanned.", phoneVertical: "bottom" }),
		[showToast],
	);
	const showDefault = useCallback(
		() => showToast({ message: "Saved." }),
		[showToast],
	);
	return (
		<Stack direction={"row"} spacing={2}>
			<Button variant={"contained"} onClick={showAtBottom}>
				Show at the bottom
			</Button>
			<Button variant={"outlined"} onClick={showDefault}>
				Show where the theme says
			</Button>
		</Stack>
	);
};

/**
 * On a phone a toast can be placed at the bottom with phoneVertical, e.g. on a
 * screen whose controls sit at the top. The next toast without a placement of
 * its own is shown where the theme says again: at the top by default.
 */
export const Issue3470Item14PlacedOnPhones: StoryObj = {
	globals: MOBILE,
	render: () => <PlacedOnPhonesDemo />,
	play: async ({ canvas, userEvent }) => {
		const snackbarOf = (element: HTMLElement) =>
			element.closest(".MuiSnackbar-root");

		await userEvent.click(
			canvas.getByRole("button", { name: "Show at the bottom" }),
		);
		const bottom = snackbarOf(await body.findByRole("status"));
		await expect(bottom).toHaveClass("MuiSnackbar-anchorOriginBottomRight");

		await userEvent.click(
			canvas.getByRole("button", { name: "Show where the theme says" }),
		);
		await waitFor(() =>
			expect(body.getByRole("status")).toHaveTextContent("Saved."),
		);
		await expect(snackbarOf(body.getByRole("status"))).toHaveClass(
			"MuiSnackbar-anchorOriginTopRight",
		);
	},
};

const DeviceDialog = () => {
	const close = useCloseThisDialog();
	return (
		<Dialog open onClose={close}>
			<DialogTitle>Device 1042</DialogTitle>
			<DialogContent>Infusion pump, ward 3</DialogContent>
			<DialogActions>
				<Button onClick={close}>Close</Button>
			</DialogActions>
		</Dialog>
	);
};

const DetailsButton = () => {
	const [pushDialog] = useDialogContext();
	const open = useCallback(() => pushDialog(<DeviceDialog />), [pushDialog]);
	return (
		<Button color={"inherit"} size={"small"} onClick={open}>
			Details
		</Button>
	);
};

const SaveDeviceDemo = () => {
	const [showToast] = useToastContext();
	const save = useCallback(
		() =>
			showToast({
				severity: "success",
				message: (
					<>
						Device saved. <DetailsButton />
					</>
				),
				autoHideDuration: null,
			}),
		[showToast],
	);
	return (
		<Button variant={"contained"} onClick={save}>
			Save device
		</Button>
	);
};

/**
 * With `disableDefaultOutlet`, a `ToastOutlet` among the children renders the
 * toasts, and their content can use the contexts provided around the outlet.
 * The Framework renders its outlet inside its DialogContextProvider like this,
 * so a toast's content can open a dialog.
 */
export const AtAnOutlet: StoryObj = {
	render: () => (
		<ToastContextProvider disableDefaultOutlet>
			<DialogContextProvider>
				<SaveDeviceDemo />
				<ToastOutlet />
			</DialogContextProvider>
		</ToastContextProvider>
	),
	parameters: { a11y: { test: "error" } },
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "Save device" }));
		const toast = await body.findByRole("status");
		await waitFor(() => expect(toast).toHaveTextContent("Device saved."));
		await userEvent.click(
			within(toast).getByRole("button", { name: "Details" }),
		);
		const dialog = await body.findByRole("dialog", { name: "Device 1042" });
		await userEvent.click(
			within(dialog).getByRole("button", { name: "Close" }),
		);
		await waitFor(() => expect(body.queryByRole("dialog")).toBeNull());
		await expect(body.getByRole("status")).toHaveTextContent("Device saved.");
	},
};

/** A React.lazy component whose module loads once load is called */
const lazyLater = () => {
	let resolve: (module: { default: React.ComponentType }) => void = () =>
		undefined;
	const module = new Promise<{ default: React.ComponentType }>((r) => {
		resolve = r;
	});
	return {
		Component: React.lazy(() => module),
		load: (component: React.ComponentType) => resolve({ default: component }),
	};
};

const DeviceName = () => <>Device 1042</>;
const DeviceDetails = () => <>Saved. The next inspection is due in March.</>;

const LoadingContentDemo = () => {
	const [showToast] = useToastContext();
	// per mount, so the story shows the loading toast again after a reload
	const [content] = useState(() => ({
		title: lazyLater(),
		message: lazyLater(),
	}));
	const save = useCallback(
		() =>
			showToast({
				severity: "success",
				title: <content.title.Component />,
				message: <content.message.Component />,
				autoHideDuration: null,
			}),
		[showToast, content],
	);
	const finishLoading = useCallback(() => {
		content.title.load(DeviceName);
		content.message.load(DeviceDetails);
	}, [content]);
	return (
		<Stack direction={"row"} spacing={2}>
			<Button variant={"contained"} onClick={save}>
				Save device
			</Button>
			<Button variant={"outlined"} onClick={finishLoading}>
				Finish loading
			</Button>
		</Stack>
	);
};

/** a computed color, `rgb()`/`rgba()` or `color(srgb …)`, as 0-255 channels */
const parseColor = (color: string) => {
	const [r, g, b, a = 1] = (color.match(/[\d.]+/g) ?? []).map(Number);
	const scale = color.startsWith("color(srgb") ? 255 : 1;
	return {
		r: Math.round(r * scale),
		g: Math.round(g * scale),
		b: Math.round(b * scale),
		a: Math.round(a * 1000) / 1000,
	};
};

/**
 * A toast whose title and message are still loading (e.g. a `React.lazy`
 * component in them) shows right away, with skeleton text lines in the
 * toast's text color in their place, and leaves the page as it is. The text
 * replaces the lines once loaded ("Finish loading"); screen readers announce
 * it then. At phone width the lines fit the toast.
 */
export const Issue3470Item26LoadingContent: StoryObj = {
	render: () => <LoadingContentDemo />,
	globals: { viewport: { value: "mobile1", isRotated: false } },
	parameters: { a11y: { test: "error" } },
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "Save device" }));
		const toast = await body.findByRole("status");
		// written into the toast a frame after the toast is shown
		await waitFor(() =>
			expect(toast.querySelectorAll(".MuiSkeleton-root")).toHaveLength(3),
		);
		const lines = Array.from(
			toast.querySelectorAll<HTMLElement>(".MuiSkeleton-root"),
		);
		// nothing for a screen reader to read yet but the toast's severity
		await expect(toast.textContent).toBe("Success: ");

		// MUI's skeleton tint (11% of the text color), of the toast's text color
		const text = parseColor(getComputedStyle(toast).color);
		for (const line of lines) {
			await expect(parseColor(getComputedStyle(line).backgroundColor)).toEqual({
				...text,
				a: 0.11,
			});
		}

		// the toast and its lines fit the 320 px screen
		const toastBox = toast.getBoundingClientRect();
		await expect(toastBox.left).toBeGreaterThanOrEqual(0);
		await expect(toastBox.right).toBeLessThanOrEqual(window.innerWidth);
		const message = toast.querySelector<HTMLElement>(".MuiAlert-message");
		const messageRight = message?.getBoundingClientRect().right ?? 0;
		for (const line of lines) {
			const box = line.getBoundingClientRect();
			await expect(box.width).toBeGreaterThan(0);
			await expect(box.right).toBeLessThanOrEqual(messageRight);
		}

		await userEvent.click(
			canvas.getByRole("button", { name: "Finish loading" }),
		);
		await waitFor(() =>
			expect(toast).toHaveTextContent(
				"Device 1042Saved. The next inspection is due in March.",
			),
		);
		await expect(toast.querySelectorAll(".MuiSkeleton-root")).toHaveLength(0);
		await expect(body.getByRole("status")).toBe(toast);
	},
};
