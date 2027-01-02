const TABS = ['about', 'settings', 'script', 'rules'] as const;

/** The tabs of a game's page on New game (GamePage.svelte). */
export type GameTab = (typeof TABS)[number];

/**
 * The tab New game's address asks for, as in `/new-game#script`; `#public`, which turns a public
 * game on (NewGamePublic), opens the settings it is in.
 */
export const tabIn = (hash: string): GameTab | undefined =>
	hash === '#public' ? 'settings' : TABS.find((tab) => hash === `#${tab}`);
