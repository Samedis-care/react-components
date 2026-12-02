import React, { createRef } from "react";
import fs from "fs";
import path from "path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { createTheme, Theme, ThemeProvider } from "@mui/material";
import {
	KanbanBoard,
	KanbanBoardCardContext,
	KanbanBoardColumnData,
	KanbanBoardProps,
} from "../../src";
import ccI18n from "../../src/i18n";

interface Task {
	id: string;
	name: string;
}

const task = (id: string, name = `Task ${id}`): Task => ({ id, name });

const COLUMNS: KanbanBoardColumnData<Task>[] = [
	{ id: "new", title: "New", cards: [task("a"), task("b")] },
	{ id: "running", title: "Running", color: "primary", cards: [task("c")] },
	{ id: "done", title: "Done", color: "success", cards: [] },
];

const renderTask = (card: Task) => <span>{card.name}</span>;

type Props = Partial<KanbanBoardProps<Task>>;

const board = (props: Props = {}, theme: Theme = createTheme()) => (
	<ThemeProvider theme={theme}>
		<KanbanBoard<Task> columns={COLUMNS} renderCard={renderTask} {...props} />
	</ThemeProvider>
);

const renderBoard = (props: Props = {}, theme?: Theme) => {
	const result = render(board(props, theme));
	return {
		...result,
		rerenderBoard: (next: Props) => result.rerender(board(next, theme)),
	};
};

/** the list of cards of the column with this title */
const listOf = (title: string) => screen.getByRole("list", { name: title });

/** the button or link of the card that shows this text */
const cardAction = (text: string) => {
	const action = screen.getByText(text).closest("button, a");
	if (!(action instanceof HTMLElement)) throw new Error(`${text}: no action`);
	return action;
};

/** the column element of the column with this title: the title's heading's parent */
const columnOf = (title: string) => {
	const column = screen.getByText(title).parentElement?.parentElement;
	if (!column) throw new Error(`${title}: no column`);
	return column;
};

afterEach(() => {
	vi.useRealTimers();
});

describe("KanbanBoard", () => {
	describe("columns", () => {
		it("titles each column with an h2 heading that reads the count", () => {
			renderBoard();
			const headings = screen.getAllByRole("heading", { level: 2 });
			expect(headings.map((heading) => heading.textContent)).toEqual([
				"New2, 2 items",
				"Running1, 1 item",
				"Done0, 0 items",
			]);
			expect(headings[0]).toHaveAccessibleName("New, 2 items");
			expect(headings[1]).toHaveAccessibleName("Running, 1 item");
		});

		it("shows the count as a number, hidden from screen readers, which read the count text", () => {
			renderBoard();
			const visible = screen.getAllByText("2", { exact: true })[0];
			expect(visible).toHaveAttribute("aria-hidden", "true");
			expect(screen.getByText(", 2 items")).toBeInTheDocument();
		});

		it("shows the count of the column instead of the number of its cards, and none for null or NaN", () => {
			renderBoard({
				columns: [
					{ id: "x", title: "Archive", count: 120, cards: [task("a")] },
					{ id: "y", title: "Hidden", count: null, cards: [task("b")] },
					{ id: "z", title: "Broken", count: NaN, cards: [task("c")] },
				],
			});
			expect(
				screen.getByRole("heading", { name: "Archive, 120 items" }),
			).toBeInTheDocument();
			expect(screen.getByRole("heading", { name: "Hidden" })).toHaveTextContent(
				/^Hidden$/,
			);
			expect(screen.getByRole("heading", { name: "Broken" })).toHaveTextContent(
				/^Broken$/,
			);
		});

		it("formats the count in the user's locale and reads it in the language's plural form", async () => {
			try {
				await act(async () => {
					await ccI18n.changeLanguage("de");
				});
				const { rerenderBoard } = renderBoard({
					columns: [{ id: "x", title: "X", count: 1234, cards: [] }],
				});
				const heading = screen.getByRole("heading");
				expect(screen.getByText("1.234")).toHaveAttribute(
					"aria-hidden",
					"true",
				);
				expect(heading).toHaveAccessibleName("X, 1.234 Einträge");
				await act(async () => {
					await ccI18n.changeLanguage("ru");
				});
				const names = [1, 3, 5].map((count) => {
					rerenderBoard({
						columns: [{ id: "x", title: "X", count, cards: [] }],
					});
					return heading.textContent;
				});
				expect(names).toEqual([
					"X1, 1 элемент",
					"X3, 3 элемента",
					"X5, 5 элементов",
				]);
			} finally {
				await act(async () => {
					await ccI18n.changeLanguage("en");
				});
			}
		});

		it("has the count text and the empty text in every locale, the count in each of its plural forms", () => {
			const i18nDir = path.resolve(__dirname, "../../src/assets/i18n");
			const missing = fs
				.readdirSync(i18nDir, { withFileTypes: true })
				.filter((entry) => entry.isDirectory())
				.flatMap((entry) => {
					const translation = JSON.parse(
						fs.readFileSync(
							path.join(i18nDir, entry.name, "translation.json"),
							"utf8",
						),
					) as {
						standalone: {
							"kanban-board"?: Record<string, string | undefined>;
						};
					};
					const texts = translation.standalone["kanban-board"] ?? {};
					const counts = new Intl.PluralRules(entry.name)
						.resolvedOptions()
						.pluralCategories.filter(
							(category) => !texts[`count_${category}`]?.includes("{{COUNT}}"),
						)
						.map((category) => `${entry.name}: count_${category}`);
					return texts.empty ? counts : [...counts, `${entry.name}: empty`];
				});
			expect(missing).toEqual([]);
		});

		it("names each column's list by the column's title, with an item per card", () => {
			renderBoard();
			const list = listOf("New");
			expect(list.tagName).toBe("UL");
			expect(within(list).getAllByRole("listitem")).toHaveLength(2);
			expect(within(listOf("Running")).getByText("Task c")).toBeInTheDocument();
		});

		it("makes the headings of the level columnHeadingComponent sets, or no headings", () => {
			const { rerenderBoard } = renderBoard({ columnHeadingComponent: "h3" });
			expect(screen.getAllByRole("heading", { level: 3 })).toHaveLength(3);
			rerenderBoard({ columnHeadingComponent: "div" });
			expect(screen.queryAllByRole("heading")).toEqual([]);
			// the lists keep their names
			expect(listOf("New")).toBeInTheDocument();
		});

		it("shows 'No items' in a column without cards, the column's emptyText instead, and nothing for null", () => {
			const { rerenderBoard } = renderBoard();
			expect(screen.getByText("No items")).toBeInTheDocument();
			expect(screen.queryByRole("list", { name: "Done" })).toBeNull();
			rerenderBoard({
				columns: [
					{ id: "x", title: "X", emptyText: "Nothing here", cards: [] },
				],
			});
			expect(screen.getByText("Nothing here")).toBeInTheDocument();
			rerenderBoard({
				columns: [{ id: "x", title: "X", emptyText: null, cards: [] }],
			});
			expect(screen.queryByText("No items")).toBeNull();
			const column = columnOf("X");
			expect(column.children).toHaveLength(1);
		});

		it("gives a column the class of its color, none for the default", () => {
			renderBoard();
			expect(columnOf("Running")).toHaveClass("CcKanbanBoard-colorPrimary");
			expect(columnOf("Done")).toHaveClass("CcKanbanBoard-colorSuccess");
			expect(columnOf("New").className).not.toMatch(/CcKanbanBoard-color/);
		});
	});

	describe("cards", () => {
		it("renders each card with renderCard, which gets the card and where it is", () => {
			const renderCard = vi.fn((...[card]: [Task, KanbanBoardCardContext]) =>
				renderTask(card),
			);
			renderBoard({ renderCard });
			expect(
				renderCard.mock.calls.map(([card, context]) => [card.id, context]),
			).toEqual([
				["a", { columnId: "new", index: 0 }],
				["b", { columnId: "new", index: 1 }],
				["c", { columnId: "running", index: 0 }],
			]);
			expect(screen.getByText("Task a")).toBeInTheDocument();
		});

		it("makes the cards buttons named by their content with onCardClick, and calls it with the card, where it is and the click", async () => {
			const onCardClick = vi.fn();
			renderBoard({ onCardClick });
			const button = screen.getByRole("button", { name: "Task b" });
			await userEvent.click(button);
			expect(onCardClick).toHaveBeenCalledTimes(1);
			const [card, context, event] = onCardClick.mock.calls[0] as [
				Task,
				KanbanBoardCardContext,
				React.MouseEvent,
			];
			expect(card).toBe(COLUMNS[0].cards[1]);
			expect(context).toEqual({ columnId: "new", index: 1 });
			expect(event.type).toBe("click");
		});

		it("opens a card with Enter", async () => {
			const onCardClick = vi.fn();
			renderBoard({ onCardClick });
			await userEvent.tab();
			expect(cardAction("Task a")).toHaveFocus();
			await userEvent.keyboard("{Enter}");
			expect(onCardClick).toHaveBeenCalledWith(
				COLUMNS[0].cards[0],
				{ columnId: "new", index: 0 },
				expect.anything(),
			);
		});

		it("calls the onCardClick of the latest render", async () => {
			const first = vi.fn();
			const second = vi.fn();
			const { rerenderBoard } = renderBoard({ onCardClick: first });
			rerenderBoard({ onCardClick: second });
			await userEvent.click(screen.getByRole("button", { name: "Task c" }));
			expect(first).not.toHaveBeenCalled();
			expect(second).toHaveBeenCalledTimes(1);
		});

		it("makes the cards links with getCardHref, buttons where it gives none, and still calls onCardClick", async () => {
			const onCardClick = vi.fn((_card: Task, _ctx, event: React.MouseEvent) =>
				event.preventDefault(),
			);
			const consoleError = vi
				.spyOn(console, "error")
				.mockImplementation(() => undefined);
			try {
				renderBoard({
					onCardClick,
					getCardHref: (card) =>
						card.id === "a" ? "/tasks/a" : card.id === "b" ? "" : undefined,
				});
				// "" and undefined: no link, and no empty href passed to the
				// button, which React warns about
				expect(consoleError).not.toHaveBeenCalled();
			} finally {
				consoleError.mockRestore();
			}
			const link = screen.getByRole("link", { name: "Task a" });
			expect(link).toHaveAttribute("href", "/tasks/a");
			expect(
				screen.getByRole("button", { name: "Task b" }),
			).not.toHaveAttribute("href");
			expect(
				screen.getByRole("button", { name: "Task c" }),
			).toBeInTheDocument();
			await userEvent.click(link);
			expect(onCardClick).toHaveBeenCalledWith(
				COLUMNS[0].cards[0],
				{ columnId: "new", index: 0 },
				expect.anything(),
			);
		});

		it("makes only the cards with an href links without onCardClick, the others static", () => {
			renderBoard({
				getCardHref: (card) => (card.id === "c" ? "/tasks/c" : null),
			});
			expect(screen.getByRole("link", { name: "Task c" })).toBeInTheDocument();
			expect(screen.queryAllByRole("button")).toEqual([]);
			expect(screen.getByText("Task a").closest("a, button")).toBeNull();
			// the column of static cards can be scrolled by keyboard, the
			// column with a link is reached through it
			expect(listOf("New")).toHaveAttribute("tabindex", "0");
			expect(listOf("Running")).not.toHaveAttribute("tabindex");
		});

		it("makes static cards without onCardClick and getCardHref, and their lists focusable", async () => {
			renderBoard();
			expect(screen.queryAllByRole("button")).toEqual([]);
			expect(screen.queryAllByRole("link")).toEqual([]);
			await userEvent.tab();
			expect(listOf("New")).toHaveFocus();
			await userEvent.tab();
			expect(listOf("Running")).toHaveFocus();
		});

		it("does not make the lists focusable when the cards can be opened", () => {
			renderBoard({ onCardClick: vi.fn() });
			expect(listOf("New")).not.toHaveAttribute("tabindex");
		});
	});

	describe("rendering", () => {
		it("renders a card again only when its card object or position changes", () => {
			const renderCard = vi.fn(renderTask);
			const { rerenderBoard } = renderBoard({
				renderCard,
				onCardClick: vi.fn(),
			});
			renderCard.mockClear();
			// new column objects, the same cards but one; a new onCardClick
			const changed = task("c", "Task c, renamed");
			rerenderBoard({
				renderCard,
				onCardClick: vi.fn(),
				columns: [
					{ ...COLUMNS[0] },
					{ ...COLUMNS[1], cards: [changed] },
					{ ...COLUMNS[2] },
				],
			});
			expect(renderCard.mock.calls.map(([card]) => card)).toEqual([changed]);
		});

		it("renders every card again when renderCard changes", () => {
			const { rerenderBoard } = renderBoard();
			const renderCard = vi.fn(renderTask);
			rerenderBoard({ renderCard });
			expect(renderCard).toHaveBeenCalledTimes(3);
		});
	});

	describe("root", () => {
		it("passes a ref, className, sx and other HTML attributes to the root", () => {
			const ref = createRef<HTMLDivElement>();
			const { container } = render(
				<ThemeProvider theme={createTheme()}>
					<KanbanBoard<Task>
						ref={ref}
						columns={COLUMNS}
						renderCard={renderTask}
						className={"my-board"}
						sx={{ height: 321 }}
						id={"board"}
						aria-label={"Projects"}
					/>
				</ThemeProvider>,
			);
			const root = container.firstElementChild;
			expect(ref.current).toBe(root);
			expect(root).toHaveClass("my-board");
			expect(root).toHaveAttribute("id", "board");
			expect(root).toHaveAttribute("aria-label", "Projects");
			expect(getComputedStyle(root as Element).height).toBe("321px");
		});

		it("calls the onFocus and onBlur passed to it", async () => {
			const onFocus = vi.fn();
			const onBlur = vi.fn();
			renderBoard({ onCardClick: vi.fn(), onFocus, onBlur });
			await userEvent.tab();
			expect(onFocus).toHaveBeenCalledTimes(1);
			await userEvent.tab();
			expect(onBlur).toHaveBeenCalledTimes(1);
		});

		it("adds each key of classes to its slot", () => {
			const classes = {
				root: "c-root",
				column: "c-column",
				columnHeader: "c-header",
				columnTitle: "c-title",
				columnCount: "c-count",
				list: "c-list",
				card: "c-card",
				cardContent: "c-content",
				empty: "c-empty",
			};
			const { container } = renderBoard({ classes, onCardClick: vi.fn() });
			for (const [slot, className] of Object.entries(classes)) {
				expect(
					container.getElementsByClassName(className).length,
					`${slot} has ${className}`,
				).toBeGreaterThan(0);
			}
			expect(screen.getByText("New")).toHaveClass("c-title");
			expect(screen.getByText("No items")).toHaveClass("c-empty");
			expect(listOf("New")).toHaveClass("c-list");
			expect(cardAction("Task a")).toHaveClass("c-content");
			expect(cardAction("Task a").parentElement).toHaveClass("c-card");
		});

		it("takes defaultProps and function styleOverrides from the theme", () => {
			const theme = createTheme({
				components: {
					CcKanbanBoard: {
						defaultProps: { columnHeadingComponent: "h4" },
						styleOverrides: {
							column: ({ theme: t }) => ({ padding: t.spacing(3) }),
							columnTitle: { color: "rgb(0, 0, 255)" },
						},
					},
				},
			});
			renderBoard({}, theme);
			expect(screen.getAllByRole("heading", { level: 4 })).toHaveLength(3);
			expect(getComputedStyle(columnOf("New")).paddingTop).toBe("24px");
			expect(getComputedStyle(screen.getByText("New")).color).toBe(
				"rgb(0, 0, 255)",
			);
		});

		it("types the theme's style override functions without an ownerState, and offers no variants", () => {
			const theme = createTheme({
				components: {
					CcKanbanBoard: {
						styleOverrides: {
							// @ts-expect-error no slot of KanbanBoard receives an ownerState
							card: ({ ownerState }) => ({
								color: ownerState ? "red" : "blue",
							}),
						},
						// @ts-expect-error the root gets none of the board's own props
						variants: [{ props: {}, style: {} }],
					},
				},
			});
			expect(theme.components?.CcKanbanBoard?.styleOverrides?.card).toEqual(
				expect.any(Function),
			);
		});
	});

	describe("focus", () => {
		const moved: KanbanBoardColumnData<Task>[] = [
			{ id: "new", title: "New", cards: [task("b")] },
			{ id: "running", title: "Running", cards: [task("c"), task("a")] },
			{ id: "done", title: "Done", cards: [] },
		];

		it("follows the focused card to the column it moved to", async () => {
			const { rerenderBoard } = renderBoard({ onCardClick: vi.fn() });
			await userEvent.tab();
			const before = cardAction("Task a");
			expect(before).toHaveFocus();
			rerenderBoard({ onCardClick: vi.fn(), columns: moved });
			expect(before.isConnected).toBe(false);
			expect(cardAction("Task a")).toHaveFocus();
			expect(within(listOf("Running")).getByText("Task a")).toBeInTheDocument();
		});

		/** a board with a first column, so its first card is none of the column's */
		const withFirst = (cards: Task[]): KanbanBoardColumnData<Task>[] => [
			{ id: "first", title: "First", cards: [task("x")] },
			{ id: "new", title: "New", cards },
		];

		it("moves the focus to the card that took the place of a focused card that left the board", async () => {
			const { rerenderBoard } = renderBoard({
				onCardClick: vi.fn(),
				columns: withFirst([task("a"), task("b"), task("c")]),
			});
			await userEvent.tab();
			await userEvent.tab();
			await userEvent.tab();
			expect(cardAction("Task b")).toHaveFocus();
			rerenderBoard({
				onCardClick: vi.fn(),
				columns: withFirst([task("a"), task("c")]),
			});
			expect(cardAction("Task c")).toHaveFocus();
		});

		it("moves the focus to the column's last card, or the board's first card when the column is empty", async () => {
			const { rerenderBoard } = renderBoard({
				onCardClick: vi.fn(),
				columns: withFirst([task("a"), task("b")]),
			});
			await userEvent.tab();
			await userEvent.tab();
			await userEvent.tab();
			expect(cardAction("Task b")).toHaveFocus();
			rerenderBoard({ onCardClick: vi.fn(), columns: withFirst([task("a")]) });
			expect(cardAction("Task a")).toHaveFocus();
			rerenderBoard({ onCardClick: vi.fn(), columns: withFirst([]) });
			expect(cardAction("Task x")).toHaveFocus();
		});

		it("leaves the focus where the user moved it out of the board", async () => {
			const withOutside = (columns: KanbanBoardColumnData<Task>[]) => (
				<ThemeProvider theme={createTheme()}>
					<button>outside</button>
					<KanbanBoard<Task>
						columns={columns}
						renderCard={renderTask}
						onCardClick={vi.fn()}
					/>
				</ThemeProvider>
			);
			const { rerender } = render(withOutside(COLUMNS));
			const outside = screen.getByRole("button", { name: "outside" });
			await userEvent.tab();
			await userEvent.tab();
			expect(cardAction("Task a")).toHaveFocus();
			await userEvent.tab({ shift: true });
			expect(outside).toHaveFocus();
			// then a click on the page: the board does not take the focus back
			act(() => outside.blur());
			rerender(withOutside(moved));
			expect(document.body).toHaveFocus();
		});

		it("leaves the focus on the page when the user clicked outside before the card left", () => {
			vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
			const { rerenderBoard } = renderBoard({ onCardClick: vi.fn() });
			const card = cardAction("Task a");
			act(() => card.focus());
			// a click on the page: the focus goes nowhere
			act(() => card.blur());
			act(() => {
				vi.runAllTimers();
			});
			rerenderBoard({ onCardClick: vi.fn(), columns: moved });
			expect(document.body).toHaveFocus();
		});

		it("follows the card when its element leaves the page with a blur", () => {
			vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
			const { rerenderBoard } = renderBoard({ onCardClick: vi.fn() });
			const card = cardAction("Task a");
			act(() => card.focus());
			// some browsers blur an element that leaves the page; the render
			// that removes it moves the focus on before the blur's timer runs
			fireEvent.blur(card, { relatedTarget: null });
			rerenderBoard({ onCardClick: vi.fn(), columns: moved });
			act(() => {
				vi.runAllTimers();
			});
			expect(cardAction("Task a")).toHaveFocus();
			expect(vi.getTimerCount()).toBe(0);
		});

		it("does not take the focus from where the app moved it in the render that moved the card", async () => {
			// the render that moves the card also shows a field that takes the
			// focus (e.g. a dialog's), before the board's effect runs
			const withField = (
				columns: KanbanBoardColumnData<Task>[],
				field: boolean,
			) => (
				<ThemeProvider theme={createTheme()}>
					{field && <input aria-label={"field"} autoFocus />}
					<KanbanBoard<Task>
						columns={columns}
						renderCard={renderTask}
						onCardClick={vi.fn()}
					/>
				</ThemeProvider>
			);
			const { rerender } = render(withField(COLUMNS, false));
			await userEvent.tab();
			expect(cardAction("Task a")).toHaveFocus();
			rerender(withField(moved, true));
			expect(screen.getByRole("textbox", { name: "field" })).toHaveFocus();
		});

		it("leaves no timer behind when it unmounts", () => {
			vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
			const { unmount } = renderBoard({ onCardClick: vi.fn() });
			const card = cardAction("Task a");
			act(() => card.focus());
			act(() => card.blur());
			expect(vi.getTimerCount()).toBe(1);
			unmount();
			expect(vi.getTimerCount()).toBe(0);
		});
	});
});
