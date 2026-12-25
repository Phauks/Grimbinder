/**
 * Words both one night games (Before Sunup, The Pie Thief) put on their screens, on one phone
 * passed round and on each player's own device alike.
 */
import { t } from '#lib/i18n/locale.svelte.ts';

/**
 * The line under the game's name: its phase, and on one phone passed round whose turn it is
 * (`turn`: the seat holding the phone and how many seats there are).
 */
export function phaseLine(phase: string, turn?: { seat?: number; count: number }): string {
	const night =
		phase === 'night'
			? t('one-night.night')
			: phase === 'learn'
				? t('one-night.secondRound')
				: undefined;
	if (night === undefined) return phase === 'done' ? t('one-night.gameOver') : t('one-night.day');
	if (!turn) return night;
	return `${night} · ${t('one-night.turn', { turn: (turn.seat ?? 0) + 1, count: turn.count })}`;
}

/** Done on one phone passed round: the round's last seat ends the night, or the second round. */
export function passedDoneLabel(game: { phase: string; done: readonly boolean[] }): string {
	if (game.done.filter((d) => !d).length !== 1) return t('one-night.done');
	return game.phase === 'night' ? t('one-night.doneNight') : t('one-night.doneLearn');
}
