import type { Chrome } from '#lib/features/shell/shell.ts';

// The towns' draw is a step of setting their games up: no app sidebar, the menu
// button before the title, as on every step (Trevor, 2026-12-24).
export const load = (): { chrome: Chrome } => ({ chrome: 'game' });
