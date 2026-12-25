import type { Chrome } from '#lib/features/shell/shell.ts';

// Dealing characters is a step of setting the game up: no app sidebar, the menu
// button before the title, as on every step (Trevor, 2026-12-24).
export const load = (): { chrome: Chrome } => ({ chrome: 'game' });
