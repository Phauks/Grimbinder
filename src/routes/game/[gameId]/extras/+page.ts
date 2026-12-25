import type { Chrome } from '#lib/features/shell/shell.ts';

// Special rules are a step of setting the game up, or part of the game: no app sidebar, the menu
// button before the title, as on every step (Trevor, 2026-12-24).
export const load = (): { chrome: Chrome } => ({ chrome: 'game' });
