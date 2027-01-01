/**
 * A seat's words on a player's grim, for its button's accessible name: who sits there, then
 * what the table and this player know about them. Split out of PlayerGrim.
 */
import { t } from '#lib/i18n/locale.svelte.ts';
import type { ShownFlags } from '#lib/core/profile/flags.ts';
import type { PlanMark } from '#lib/core/profile/plan-mark.ts';
import { flagLabels } from '#lib/ui/flags/flag-label.ts';
import { planMarkLabel } from '#lib/ui/seating/plan-mark-label.ts';
import type { SeatStat } from '#lib/core/model/player-stats.ts';
import type { PublicSeat } from '#lib/core/sync/public-projection.ts';

export interface SeatLabelParts {
	/** The seat's player's name, or its "no name" words. */
	name: string;
	/** This phone's own seat. */
	mine: boolean;
	/** The Traveller the town was told about, by name. */
	traveller?: string;
	/** A dead player's character, by name, where the game reveals it (Werewolf). */
	revealed?: string;
	/** The player's guesses, by name, front first; none while they are hidden. */
	guesses: readonly string[];
	/** The player's reminders on the seat, in words. */
	reminders: readonly string[];
	note: boolean;
	/** The player's stats, as this device may show them. */
	stats?: readonly SeatStat[];
	/** Their pronouns, where their seat shows them. */
	pronouns?: string;
	/** The flags the player shows, where this phone is sent them. */
	flags?: ShownFlags;
	/** Their Supporter or Pro mark, likewise. */
	mark?: PlanMark;
	/** Their connection is slow in the call. */
	slow?: boolean;
	/** Someone watching follows them. */
	followed?: boolean;
}

export function seatLabel(seat: PublicSeat, parts: SeatLabelParts): string {
	const words = [`${t('common.seat', { number: seat.seatNumber })}: ${parts.name}`];
	if (parts.pronouns) words.push(parts.pronouns);
	if (parts.mine) words.push(t('player.grim.you'));
	if (seat.dead) words.push(t('player.grim.dead'));
	if (seat.notInPlay) words.push(t('common.notInPlay'));
	if (seat.ghostVote === 'unused') words.push(t('player.grim.voteUnused'));
	if (seat.ghostVote === 'used') words.push(t('player.grim.voteUsed'));
	// No ghost vote to spend (the Banshee killed by the Demon), as the board says.
	if (seat.votes !== undefined) words.push(t('player.grim.votes', { count: seat.votes }));
	words.push(...(parts.stats ?? []).map((stat) => `${stat.name} ${stat.value}`));
	if (parts.traveller) words.push(t('player.grim.traveller', { name: parts.traveller }));
	if (parts.revealed) words.push(t('player.grim.revealed', { name: parts.revealed }));
	if (parts.guesses.length) words.push(t('player.grim.guess', { name: parts.guesses.join(', ') }));
	if (parts.reminders.length)
		words.push(t('player.grim.hasReminders', { labels: parts.reminders.join(', ') }));
	if (parts.note) words.push(t('player.grim.hasNote'));
	if (parts.slow) words.push(t('common.slowConnection'));
	if (parts.followed) words.push(t('room.follow.followed'));
	if (parts.mark) words.push(planMarkLabel(parts.mark));
	return [...words, ...flagLabels(parts.flags)].join(', ');
}
