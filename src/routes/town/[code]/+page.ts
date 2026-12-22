import type { Chrome } from '#lib/features/shell/shell.ts';

// A game's screen, full screen with no sidebar, as /play is (Trevor, 2026-12-22).
export const load = (): { chrome: Chrome } => ({ chrome: 'game' });
