/**
 * Public games as other sites and apps read them (plan M199; Trevor, 2026-12-23, from a Reddit
 * post asking Clocktower apps for one shared list of open games). Each listed game goes out as a
 * schema.org Event, a format calendars, bots and search tools already read, so another app can
 * publish its own games the same way and one site can merge the lists. Joining and playing across
 * apps is not part of it.
 *
 * It carries only what anyone signed out already sees in Join game's Public tab, less: no player's
 * name, no room country, no Workshop items or own files, no join rules. Players' names stay in the
 * app, where a listed game's seats are shown.
 */
import { hasFreeSeat, shownTags, type PublicGame, type ShownTag } from './public-games.ts';

/** The feed's address on the app's own site. */
export const OPEN_GAMES_API = '/api/open-games';
/** How long a copy of the feed is kept before the rooms are asked again. */
export const OPEN_GAMES_KEPT_S = 60;

const SCHEMA = 'https://schema.org';

/** One of a game's own facts that schema.org has no word for. */
export interface FeedProperty {
	'@type': 'PropertyValue';
	propertyID: 'script' | 'talk' | 'spectators' | 'begun';
	value: string | boolean;
}

export interface FeedEvent {
	'@type': 'Event';
	name: string;
	description?: string;
	url: string;
	/** Left out for a game that starts as soon as its seats fill. */
	startDate?: string;
	eventStatus: `${typeof SCHEMA}/EventScheduled`;
	eventAttendanceMode: `${typeof SCHEMA}/OnlineEventAttendanceMode`;
	location: { '@type': 'VirtualLocation'; url: string };
	/** The language the game is played in (a BCP 47 code). */
	inLanguage: string;
	maximumAttendeeCapacity: number;
	/** Open seats; none once the game has begun. */
	remainingAttendeeCapacity: number;
	isAccessibleForFree: true;
	/** The host, by their username and profile page; left out when their account has none. */
	organizer?: { '@type': 'Person'; name: string; url: string };
	/** The game it plays, by name. */
	about: { '@type': 'Game'; name: string };
	/** Its tags, in words. */
	keywords: string[];
	additionalProperty: FeedProperty[];
}

export interface OpenGamesFeed {
	'@context': typeof SCHEMA;
	'@type': 'ItemList';
	name: string;
	/** When the rooms were last asked. */
	dateModified: string;
	numberOfItems: number;
	itemListElement: FeedEvent[];
}

/** The words the feed needs, in the language the feed is written in. */
export interface FeedWords {
	/** The list's own name. */
	title: string;
	tag: (tag: ShownTag) => string;
}

const property = (
	propertyID: FeedProperty['propertyID'],
	value: string | boolean
): FeedProperty => ({
	'@type': 'PropertyValue',
	propertyID,
	value
});

/** One listed game as an Event, none while its room has yet to choose one; `site` is the app's own address, without a trailing slash. */
export function feedEvent(game: PublicGame, site: string, words: FeedWords): FeedEvent | undefined {
	const { listing } = game;
	if (!game.game) return undefined;
	const url = `${site}/public-games/${game.code}`;
	const open = hasFreeSeat(game) ? game.seats.filter((s) => s === null).length : 0;
	return {
		'@type': 'Event',
		name: listing.name,
		...(listing.description ? { description: listing.description } : {}),
		url,
		...(listing.startsAt !== undefined
			? { startDate: new Date(listing.startsAt).toISOString() }
			: {}),
		eventStatus: `${SCHEMA}/EventScheduled`,
		eventAttendanceMode: `${SCHEMA}/OnlineEventAttendanceMode`,
		location: { '@type': 'VirtualLocation', url },
		inLanguage: listing.language,
		maximumAttendeeCapacity: game.seats.length,
		remainingAttendeeCapacity: open,
		isAccessibleForFree: true,
		...(game.host
			? { organizer: { '@type': 'Person', name: game.host, url: `${site}/u/${game.host}` } }
			: {}),
		about: { '@type': 'Game', name: game.game.name },
		keywords: shownTags(game).map(words.tag),
		additionalProperty: [
			...(game.script ? [property('script', game.script)] : []),
			property('talk', listing.talk),
			property('spectators', !game.noSpectators),
			property('begun', game.playing !== undefined)
		]
	};
}

/** Every listed game, in the order the Public tab shows them (sortPublicGames). */
export function openGamesFeed(
	games: readonly PublicGame[],
	site: string,
	now: number,
	words: FeedWords
): OpenGamesFeed {
	const events = games.flatMap((game) => feedEvent(game, site, words) ?? []);
	return {
		'@context': SCHEMA,
		'@type': 'ItemList',
		name: words.title,
		dateModified: new Date(now).toISOString(),
		numberOfItems: events.length,
		itemListElement: events
	};
}
