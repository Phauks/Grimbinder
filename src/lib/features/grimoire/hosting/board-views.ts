import { LazyView, soon } from '#lib/ui/lazy-view.svelte.ts';

/** The board's views that download just after it: three of the pane's, and Devices. */
export const boardViews = {
	night: new LazyView(() => import('./NightPane.svelte')),
	seats: new LazyView(() => import('./PaneSeats.svelte')),
	session: new LazyView(() => import('./PaneSession.svelte')),
	room: new LazyView(() => import('#lib/features/room/RoomPanel.svelte'))
};

/** Downloads them once the board is up and idle; for `onMount`. */
export const boardViewsSoon = () => soon(...Object.values(boardViews));
