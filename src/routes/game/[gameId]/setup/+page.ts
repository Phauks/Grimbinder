import type { Chrome } from '#lib/features/shell/shell.ts';

// Character setup is part of the game: like the board, no app sidebar or header (Trevor,
// 2026-10-23), and the menu button before the title (Trevor, 2026-12-24).
export const load = (): { chrome: Chrome } => ({ chrome: 'game' });
