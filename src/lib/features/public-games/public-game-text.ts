import {
	PUBLIC_LANGUAGES,
	PUBLIC_PLAYERS,
	seatedCount,
	type PublicGame,
	type ShownTag
} from '#lib/core/sync/public-games.ts';
import { phaseText } from '#lib/features/reference/phase-text.ts';
import { languageChoices } from '#lib/i18n/language-name.ts';
import { locale, t } from '#lib/i18n/locale.svelte.ts';

/** Words for a game's tags, the same on every listing. */
export const tagText = (tag: ShownTag) => t(`public-games.tag.${tag}`);

/** Who a game is for, in words, for the listing's drop-down. */
export const playersOptions = () =>
	PUBLIC_PLAYERS.map((p) => ({
		value: p,
		label: p === 'everyone' ? t('public-games.playersEveryone') : tagText(p)
	}));

/** Every listing language, by its own name in alphabetical order, for a drop-down. */
export const languageOptions = () => languageChoices(PUBLIC_LANGUAGES);

/** The country a room was opened from, in the app's language. */
export function regionName(country: string): string {
	try {
		return new Intl.DisplayNames([locale.current], { type: 'region' }).of(country) ?? country;
	} catch {
		return country;
	}
}

/** The game a room plays, by name, or that nobody has chosen it yet. */
export const gameText = (game: PublicGame) => game.game?.name ?? t('room.noGameYet');

/** Its script, when it has one, and its game. */
export const playsText = (game: PublicGame) =>
	[game.script, gameText(game)].filter(Boolean).join(' · ');

/** How many seats are taken; open, before the room has any. */
export const seatsText = (game: PublicGame) =>
	game.seats.length
		? t('public-games.seatsOf', { seated: seatedCount(game), seats: game.seats.length })
		: t('public-games.open');

/** Now, in so many minutes or hours, or the time (and day, if not today). */
export function startText(startsAt: number | undefined, now: number): string {
	const minutes = Math.round(((startsAt ?? now) - now) / 60_000);
	if (minutes <= 0) return t('public-games.now');
	if (minutes < 60) return t('public-games.inMinutes', { count: minutes });
	if (minutes % 60 === 0 && minutes <= 180)
		return t('public-games.inHours', { count: minutes / 60 });
	const at = new Date(startsAt!);
	const today = new Date(now).toDateString() === at.toDateString();
	// Not timeStyle: Intl throws when it meets weekday.
	return new Intl.DateTimeFormat(locale.current, {
		...(today ? {} : { weekday: 'short' }),
		hour: 'numeric',
		minute: '2-digit'
	}).format(at);
}

/** When it starts, or that it has begun and where it is up to. */
export const startsText = (game: PublicGame, now: number) =>
	game.playing
		? t('public-games.playingPhase', { phase: phaseText(game.playing) })
		: startText(game.listing.startsAt, now);

/** How people talk; a slow game has no call, whatever its listing says. */
export function talkText(game: PublicGame): string {
	if (game.slow) return t('public-games.talkText');
	return t(game.listing.talk === 'video' ? 'public-games.talkVideo' : 'public-games.talkVoice');
}

/** Whether people may watch without a seat, short for the list's column. */
export const spectatorsText = (game: PublicGame) =>
	t(game.noSpectators ? 'public-games.spectatorsNo' : 'public-games.spectatorsAllowed');

/** The same, in full for the game's page. */
export const spectatorsAllowedText = (game: PublicGame) =>
	t(game.noSpectators ? 'public-games.spectatorsNotAllowed' : 'public-games.spectatorsAllowed');

export function dataText(game: PublicGame): string {
	if (game.slow) return t('public-games.dataText');
	return t(game.listing.talk === 'video' ? 'public-games.dataVideo' : 'public-games.dataVoice');
}

/** Signal bars for a round trip: three under 80 ms, two under 150 ms, else one. */
export const pingBars = (ms: number) => (ms < 80 ? 3 : ms < 150 ? 2 : 1);
