import type { FilterValue } from '#lib/ui/table/column-filter.ts';
import { phaseText } from '#lib/features/reference/phase-text.ts';
import { clockText, dayText } from '#lib/features/schedule/schedule-text.ts';
import { languageName } from '#lib/i18n/language-name.ts';
import { locale, t } from '#lib/i18n/locale.svelte.ts';
import { seatsOf, type FindRow } from './find-rows.ts';
import { gameText, playsText, seatsText, startText } from './public-game-text.ts';

const DAY_MS = 24 * 60 * 60_000;

/** Today, Tomorrow, or the date. */
function dayOf(at: number, now: number): string {
	const midnight = (time: number) => new Date(time).setHours(0, 0, 0, 0);
	// Rounded, as a day is an hour short or long when the clocks change.
	const days = Math.round((midnight(at) - midnight(now)) / DAY_MS);
	return dayText(new Date(at), days);
}

/**
 * What a row of Find a game says, in the reader's language, for its columns, filters and search.
 * `gameNames` names a scheduled game's games.
 */
export function findRowText(now: number, gameNames: (ids: readonly string[]) => string) {
	const name = (row: FindRow): string => {
		if (row.kind === 'later') return row.game.name;
		return row.listed?.listing.name ?? (row.group?.title || row.room?.name || t('room.noGameYet'));
	};
	/** The script and the game it plays; a group's own game only has its name. */
	const plays = (row: FindRow): string => {
		if (row.kind === 'later') return gameNames(row.game.games);
		return row.listed ? playsText(row.listed) : '';
	};
	const games = (row: FindRow): FilterValue =>
		row.kind === 'later'
			? row.game.games.map((id) => gameNames([id]))
			: row.listed
				? gameText(row.listed)
				: '';
	const username = (row: FindRow): string | undefined => {
		const host = row.kind === 'later' ? row.game.host?.username : row.group?.storyteller.username;
		return (row.kind === 'open' && row.listed?.host) || (host ?? undefined);
	};
	const host = (row: FindRow): string => {
		if (row.kind === 'later' && !row.game.host) return t('schedule.needed');
		return username(row) ?? (row.kind === 'open' ? (row.room?.storyteller ?? '') : '');
	};
	/** Your groups it shows in, and Public; for one in neither, that its link is the way to it. */
	const places = (row: FindRow): string[] => {
		const all = [...row.groups, ...(row.public ? [t('public-games.public')] : [])];
		return all.length ? all : [t('schedule.linkOnly')];
	};
	const from = (row: FindRow) => places(row).join(', ');
	const language = (row: FindRow): string =>
		row.kind === 'open' && row.listed ? languageName(row.listed.listing.language) : '';
	const taken = (row: FindRow) => seatsOf(row)?.taken;

	const seats = (row: FindRow): { words: string; meter?: { have: number; of: number } } => {
		if (row.kind === 'later' && row.game.cancelled) return { words: t('schedule.cancelled') };
		const count = seatsOf(row);
		// A Room has no seats until its game is chosen: it is open to anyone.
		if (!count?.of)
			return { words: row.kind === 'open' && row.listed ? seatsText(row.listed) : '' };
		return {
			words: t('public-games.seatsOf', { seated: count.taken, seats: count.of }),
			meter: { have: count.taken, of: count.of }
		};
	};
	/** When it starts, and a line under it: the time of a day, or how far a game has got. */
	const starts = (row: FindRow): [string, string?] => {
		if (row.kind === 'later') return [dayOf(row.game.at, now), clockText(row.game.at)];
		const { listed } = row;
		if (!listed) return [t('public-games.now')];
		return listed.playing
			? [t('public-games.playing'), phaseText(listed.playing)]
			: [startText(listed.listing.startsAt, now)];
	};
	/** The same by the day, for the column's filter. */
	const day = (row: FindRow): string => {
		if (row.kind === 'later') return dayOf(row.game.at, now);
		const at = row.listed?.listing.startsAt ?? now;
		return row.listed?.playing || at <= now ? starts(row)[0] : dayOf(at, now);
	};
	const friends = (row: FindRow): string =>
		row.kind === 'later' && row.game.friends
			? t('schedule.friendsGoing', { count: row.game.friends })
			: '';
	/** After the start, on a phone, where nothing has a column: a language only when it isn't theirs. */
	const facts = (row: FindRow): string[] => {
		const theirs =
			row.kind === 'open' && row.listed?.listing.language === locale.current.split('-')[0];
		return [seats(row).words, from(row), friends(row), theirs ? '' : language(row)].filter(Boolean);
	};

	return {
		name,
		plays,
		games,
		username,
		host,
		places,
		from,
		language,
		taken,
		seats,
		starts,
		day,
		friends,
		facts
	};
}
