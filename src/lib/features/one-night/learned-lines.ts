/**
 * What a seat learned in the night, and who won, as lines to read: the same on one phone passed
 * round and on each player's own device. Role and side names are the game file's.
 */
import type { Learned } from '#lib/core/one-night/cards.ts';
import type { DiceLearned } from '#lib/core/one-night/dice.ts';
import type { NightResult } from '#lib/core/one-night/night.ts';
import { diceOf, roleOf, type NightRules } from '#lib/core/one-night/rules.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { roleName } from './roles.ts';

export const seatList = (players: readonly string[], seats: readonly number[]): string =>
	seats.map((s) => players[s] ?? '').join(', ');

/** A role's name for `count` of it. */
export function roleNames(rules: NightRules, role: string, count: number): string {
	const { one, many } = roleOf(rules, role);
	return count === 1 ? one : many;
}

/** A place's name: a player's, or a centre card's numbered after them. */
export const placeName = (players: readonly string[], at: number): string =>
	at < players.length
		? (players[at] ?? '')
		: t('one-night.centre', { number: at - players.length + 1 });

/** A game of cards: `role` is what the seat woke as (a Werewolf hears of the others). */
export function cardLines(
	rules: NightRules,
	players: readonly string[],
	role: string,
	l: Learned
): string[] {
	const place = (at: number) => placeName(players, at);
	switch (l.kind) {
		case 'nothing':
			return [t('one-night.learned.nothing')];
		case 'copied':
			return [
				t('one-night.learned.copied', { name: place(l.seat), role: roleName(rules, l.role) })
			];
		case 'group': {
			const { one, many } = roleOf(rules, l.role);
			const own = l.role === role;
			if (!l.seats.length)
				return [
					own ? t('one-night.learned.only', { role: one }) : t('one-night.learned.noOne', { many })
				];
			const words = {
				role: roleNames(rules, l.role, l.seats.length),
				names: seatList(players, l.seats)
			};
			return [own ? t('one-night.learned.others', words) : t('one-night.learned.all', words)];
		}
		case 'took':
			return [t('one-night.learned.took', { name: place(l.place), role: roleName(rules, l.role) })];
		case 'kept':
			return [t('one-night.learned.kept')];
		case 'own':
			return [t('one-night.learned.own', { role: roleName(rules, l.role) })];
		case 'looked':
			return l.cards.map((c) =>
				t('one-night.learned.looked', { place: place(c.place), role: roleName(rules, c.role) })
			);
	}
}

/** A game of dice. */
export function diceLines(rules: NightRules, players: readonly string[], l: DiceLearned): string[] {
	const hour = (h: number) => t('one-night.hour', { hour: h });
	const { followers, taker, takes } = diceOf(rules);
	switch (l.kind) {
		case 'awake':
			return [
				l.with.length
					? t('one-night.sawWith', { hour: hour(l.hour), names: seatList(players, l.with) })
					: t('one-night.sawAlone', { hour: hour(l.hour) }),
				...(l.taker === undefined
					? []
					: [t('one-night.sawTaker', { name: players[l.taker], takes })])
			];
		case 'peeked':
			return [t('one-night.peeked', { name: players[l.seat], dice: l.dice.join(', ') })];
		case 'follower':
			return [
				t('one-night.follower', { follower: followers?.one ?? '', taker: roleName(rules, taker) }),
				...(l.knows.length
					? [t('one-night.followerKnows', { names: seatList(players, l.knows) })]
					: [])
			];
		case 'followers':
			return [
				t('one-night.yourFollowers', {
					followers: (l.seats.length === 1 ? followers?.one : followers?.many) ?? '',
					names: seatList(players, l.seats)
				})
			];
	}
}

/** Who won, a line each: the sides, then the roles that won while their side didn't. */
export function winLines(rules: NightRules, result: NightResult): string[] {
	const lines = [
		...rules.alignments.flatMap((side) =>
			result.sides.includes(side.id) && side.winLine ? [side.winLine] : []
		),
		...result.roles.map((role) => t('one-night.roleWins', { role: roleName(rules, role) }))
	];
	return lines.length ? lines : [t('one-night.nobodyWins')];
}
