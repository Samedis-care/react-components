import React, { useContext } from "react";
export const KanbanBoardConfigContext = React.createContext(undefined);
/**
 * The config of the board a column or card is rendered in
 * @returns The config
 */
export const useKanbanBoardConfig = () => {
    const ctx = useContext(KanbanBoardConfigContext);
    if (!ctx)
        throw new Error("KanbanBoard config context not set");
    // The context cannot be generic: the board puts its own config in, and its
    // columns and cards read it back with the Card type it was rendered for,
    // which type-checks on its own, the callbacks taking the card as a parameter
    return ctx;
};
