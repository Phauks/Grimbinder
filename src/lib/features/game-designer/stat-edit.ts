/** Adding and changing a game's player stats in the Game designer (StatsPart.svelte). */
import type { PlayerStat } from '#lib/core/model/player-stats.ts';
import type { PlainMessageKey } from '#lib/i18n/catalog.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

/** The icons offered; a file may hold any other emoji. */
export const STAT_ICONS: readonly string[] = [
	...['❤️', '🪙', '🔮', '⭐', '⚡', '🛡️', '🗡️', '💎', '🔥', '💧', '🌿', '🍞'],
	...['🧪', '🔑', '📜', '🎲', '🏆', '👑', '🕯️', '🎯', '🧠', '💣', '🥀', '🐾']
];

/** What the first stats added start as; more start as the last. */
const STARTS: readonly (Omit<PlayerStat, 'name'> & { name: PlainMessageKey })[] = [
	{
		id: 'lives',
		name: 'modes.stats.lives',
		icon: '❤️',
		start: 3,
		most: 5,
		seen: 'everyone',
		atZero: 'die'
	},
	{
		id: 'money',
		name: 'modes.stats.money',
		icon: '🪙',
		start: 5,
		most: 20,
		seen: 'player',
		atZero: 'nothing'
	},
	{
		id: 'mana',
		name: 'modes.stats.mana',
		icon: '🔮',
		start: 0,
		most: 10,
		seen: 'player',
		atZero: 'nothing'
	},
	{
		id: 'points',
		name: 'modes.stats.points',
		icon: '⭐',
		start: 0,
		most: 20,
		seen: 'everyone',
		atZero: 'nothing'
	}
];

/** A stat to add beside `have`, with an id none of them has. */
export function newStat(have: readonly { id?: string }[]): PlayerStat {
	const taken = new Set(have.map((s) => s.id));
	const start = STARTS.find((s) => !taken.has(s.id));
	if (start) return { ...start, name: t(start.name) };
	let n = 2;
	while (taken.has(`points-${n}`)) n++;
	const last = STARTS[STARTS.length - 1];
	return { ...last, id: `points-${n}`, name: t(last.name) };
}

/** The stat with `change`, starting and going up no higher than its most. */
export function changedStat(stat: Partial<PlayerStat>, change: Partial<PlayerStat>): PlayerStat {
	const next = { ...stat, ...change } as PlayerStat;
	if (next.start > next.most) next.start = next.most;
	for (const when of ['eachDay', 'eachNight'] as const) {
		const gain = next[when];
		if (!gain) delete next[when];
		else if (gain > next.most) next[when] = next.most;
	}
	return next;
}
