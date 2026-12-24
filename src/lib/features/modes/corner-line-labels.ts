import { t } from '#lib/i18n/locale.svelte.ts';
import type { CornerLine } from '#lib/core/sync/corner-lines.ts';

/** Each line of the game's info on the board by its name in Game info, for Theme > Board. */
export function cornerLineLabel(line: CornerLine): string {
	switch (line) {
		case 'game':
			return t('modes.info.game');
		case 'author':
			return t('modes.info.author');
		case 'version':
			return t('modes.info.version');
		case 'storyteller':
			return t('modes.info.storyteller');
		case 'players':
			return t('modes.info.players');
		case 'mode':
			return t('modes.label');
		case 'rules':
			return t('modes.info.rules');
		case 'join-code':
			return t('room.joinCode');
		case 'phase':
			return t('modes.info.phase');
		case 'game-time':
			return t('history.gameLength');
		case 'watchers':
			return t('modes.info.watchers');
	}
}
