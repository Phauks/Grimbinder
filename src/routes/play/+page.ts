import type { Chrome } from '#lib/features/shell/shell.ts';

// The player view is a game's own screen, as the Storyteller's board is (Trevor, 2026-12-16:
// "as opposed to being its own screen like when you play a real game"): no sidebar, and its
// title row's hamburger opens the drawer. Leaving a loaded script still asks first
// (PlayerView's LeaveGuard).
export const load = (): { chrome: Chrome } => ({ chrome: 'game' });
