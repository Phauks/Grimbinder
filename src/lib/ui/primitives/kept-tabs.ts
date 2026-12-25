/**
 * The tabs to keep a panel for: every tab there has been, in the order they came, with whether
 * each is there now. On Svelte 5.57, taking out the panel of a tab that has been opened stops
 * every other tab from opening (sveltejs/svelte#19426), so RailTabs and Tabs keep the panel's
 * empty box when its tab goes, and fill it again if the tab comes back.
 */
export function keepTabs<T extends string>(): (now: readonly T[]) => { value: T; here: boolean }[] {
	const known = new Set<T>();
	return (now) => {
		for (const value of now) known.add(value);
		return [...known].map((value) => ({ value, here: now.includes(value) }));
	};
}
