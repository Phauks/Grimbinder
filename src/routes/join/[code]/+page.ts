import type { Chrome } from '#lib/features/shell/shell.ts';

// A room's link opens the player view, a game's own screen like /play's (Trevor, 2026-12-16):
// no sidebar, the hamburger in its title row. Join game's code form (/join) keeps the sidebar.
// Leaving a loaded script still asks first (PlayerView's LeaveGuard).
export const load = (): { chrome: Chrome } => ({ chrome: 'game' });
