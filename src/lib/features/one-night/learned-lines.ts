/**
 * What a seat learned in the night, as lines to read: the same on one phone passed round and on
 * each player's own device.
 */
import type { CheeseLearned } from '#lib/core/one-night/cheese-thief.ts';
import type { Learned, OneNightRole } from '#lib/core/one-night/one-night.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { roleName } from './roles.ts';

const list = (players: readonly string[], seats: readonly number[]) =>
	seats.map((s) => players[s] ?? '').join(', ');

/** A place's name: a player's, or a centre card's numbered after them. */
export const placeName = (players: readonly string[], at: number): string =>
	at < players.length
		? (players[at] ?? '')
		: t('one-night.centre', { number: at - players.length + 1 });

/** One Night: `role` is what the seat woke as (a Werewolf hears of the others, a Minion of them all). */
export function oneNightLines(
	players: readonly string[],
	role: OneNightRole,
	l: Learned
): string[] {
	switch (l.kind) {
		case 'nothing':
			return [t('one-night.learned.nothing')];
		case 'copied':
			return [t('one-night.learned.copied', { name: players[l.seat], role: roleName(l.role) })];
		case 'werewolves':
			if (role === 'werewolf')
				return [
					l.seats.length
						? t('one-night.learned.otherWerewolves', { names: list(players, l.seats) })
						: t('one-night.learned.onlyWerewolf')
				];
			return [
				l.seats.length
					? t('one-night.learned.werewolves', { names: list(players, l.seats) })
					: t('one-night.learned.noWerewolves')
			];
		case 'masons':
			return [
				l.seats.length
					? t('one-night.learned.masons', { names: list(players, l.seats) })
					: t('one-night.learned.onlyMason')
			];
		case 'took':
			return [t('one-night.learned.took', { name: players[l.seat], role: roleName(l.role) })];
		case 'kept':
			return [t('one-night.learned.kept')];
		case 'own':
			return [t('one-night.learned.own', { role: roleName(l.role) })];
		case 'looked':
			return l.cards.map((c) =>
				t('one-night.learned.looked', {
					place: placeName(players, c.place),
					role: roleName(c.role)
				})
			);
	}
}

/** Cheese Thief. */
export function cheeseLines(players: readonly string[], l: CheeseLearned): string[] {
	const hour = (h: number) => t('one-night.hour', { hour: h });
	switch (l.kind) {
		case 'awake':
			return [
				l.with.length
					? t('one-night.sawWith', { hour: hour(l.hour), names: list(players, l.with) })
					: t('one-night.sawAlone', { hour: hour(l.hour) }),
				...(l.thief === undefined ? [] : [t('one-night.sawThief', { name: players[l.thief] })])
			];
		case 'peeked':
			return [t('one-night.peeked', { name: players[l.seat], dice: l.dice.join(', ') })];
		case 'follower':
			return [
				t('one-night.follower'),
				t('one-night.followerKnows', { names: list(players, l.knows) })
			];
		case 'followers':
			return [t('one-night.yourFollowers', { names: list(players, l.seats) })];
	}
}
