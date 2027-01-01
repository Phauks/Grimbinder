/**
 * What a chat app shows for a link pasted into it (Trevor, 2026-12-22, from Discord's): a title
 * and a line or two, read from the page's `og:` tags (ogp.me). The app's page carries the app's
 * own (src/app.html); a room's, a scheduled game's, a news post's or an event's link gets these in their place. The app
 * reads a page once and keeps what it said, so a preview never says what changes by the hour,
 * such as how many are going.
 */
import { SITE_URL } from '#lib/core/brand.ts';
import { eventPicturePath, type AppEvent } from '#lib/core/events/events.ts';
import { newsFilePath, paragraphs, type NewsContent } from '#lib/core/news/news.ts';
import type { ScheduleDraft } from '#lib/core/schedule/schedule.ts';
import { countryName } from '#lib/core/profile/country-names.ts';
import { formatRoomCode } from '#lib/core/sync/room-code.ts';

export interface LinkPreview {
	title: string;
	description: string;
	/** Its picture's whole address, in place of the app's icon. */
	image?: string;
}

/** An open room's link; `game` once one is chosen. */
export function roomLinkPreview(code: string, game: string | undefined): LinkPreview {
	return {
		title: game ? `Join a game of ${game}` : 'Join a game',
		description: `Room ${formatRoomCode(code)}`
	};
}

/**
 * A scheduled game's link. Its start is in the poster's time zone, named, since the app can't
 * write it in each reader's own; UTC when the poster's isn't known. In person, the place stays
 * on the page: a chat may have people in it who shouldn't get an address.
 */
export function scheduledLinkPreview(
	draft: Pick<ScheduleDraft, 'name' | 'at' | 'zone' | 'location' | 'seats'>,
	games: readonly string[]
): LinkPreview {
	const start = new Intl.DateTimeFormat('en-US', {
		weekday: 'short',
		month: 'short',
		day: 'numeric',
		hour: 'numeric',
		minute: '2-digit',
		timeZone: draft.zone ?? 'UTC',
		timeZoneName: draft.zone ? 'shortGeneric' : 'short'
	}).format(draft.at);
	const where = draft.location === 'online' ? 'online' : 'in person';
	return {
		title: draft.name,
		description: `${start}\n${[...games, where, `${draft.seats} seats`].join(', ')}`
	};
}

/** A news post's link: its title, first paragraph and picture. */
export function newsLinkPreview({ title, text, picture }: NewsContent): LinkPreview {
	return {
		title,
		description: paragraphs(text)[0] ?? '',
		...(picture && { image: SITE_URL + newsFilePath(picture) })
	};
}

/** An event's link: its name, its days and place, and its first picture, else its logo. */
export function eventLinkPreview({
	id,
	name,
	from,
	to,
	place,
	logo,
	pictures
}: AppEvent): LinkPreview {
	const days = new Intl.DateTimeFormat('en-US', {
		month: 'long',
		day: 'numeric',
		year: 'numeric',
		timeZone: 'UTC'
	});
	const [first, last] = [from, to].map((day) => days.format(new Date(`${day}T00:00:00Z`)));
	const picture = pictures[0] ?? logo;
	return {
		title: name,
		description: [
			from === to ? first : `${first} to ${last}`,
			place
				? [place.venue, place.city, countryName(`country-${place.country}`)].join(', ')
				: 'Online'
		].join('\n'),
		...(picture && { image: SITE_URL + eventPicturePath(id, picture) })
	};
}

const ESCAPES: Record<string, string> = { '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;' };
const escaped = (text: string) => text.replace(/[&"<>]/g, (c) => ESCAPES[c]);

/** The app's page with this preview in place of its own. */
export function withLinkPreview(html: string, preview: LinkPreview): string {
	const set = (page: string, property: string, text: string) =>
		page.replace(
			new RegExp(`(<meta\\s+property="${property}"\\s+content=")[^"]*"`),
			(_, start: string) => `${start}${escaped(text)}"`
		);
	const said = set(set(html, 'og:title', preview.title), 'og:description', preview.description);
	return preview.image ? set(said, 'og:image', preview.image) : said;
}
