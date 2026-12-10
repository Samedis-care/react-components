import type { IMenuItemDefinition } from "./index";

/**
 * The menu item ids of sibling entries, as MenuBase and RoutedMenu build them:
 * each entry's `id`, or its `title` without one, after the menu item id of
 * the group above it and `@` ("Settings@Profile"). An entry whose id an
 * earlier sibling already has gets `#` and the lowest number from 2 that is
 * no sibling's own id appended ("Same", "Same#2"), so that every entry has an
 * id of its own.
 * @param definitions The definitions of the sibling entries, hidden ones
 * included, so that showing or hiding an entry changes no other entry's id
 * @param parent The menu item id of the group above them, null on the top
 * level
 * @return The menu item ids, in the order of `definitions`
 */
const getMenuItemIds = (
	definitions: readonly Pick<IMenuItemDefinition, "id" | "title">[],
	parent: string | null,
): string[] => {
	const own = definitions.map(
		(definition) => definition.id ?? definition.title,
	);
	const taken = new Set(own);
	const used = new Set<string>();
	return own.map((key) => {
		let unique = key;
		for (
			let n = 2;
			used.has(unique) || (unique !== key && taken.has(unique));
			n++
		)
			unique = `${key}#${n}`;
		used.add(unique);
		return parent ? `${parent}@${unique}` : unique;
	});
};

export default getMenuItemIds;
