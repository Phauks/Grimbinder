/**
 * What the Discord bot posts about a group's games (plan M179; Trevor, 2026-12-24: "not to run
 * the game, but as general status to push the game information"): one post for each game, edited
 * as the game changes. Pure: the Worker sends what this writes (worker/discord/).
 *
 * Everyone in the channel reads a post, so it holds the host's username and how many are going,
 * never who they are, and never where a game in person is.
 */

/** A game someone in the group has open now. */
export interface OpenGamePost {
	kind: 'open';
	title: string;
	host: string | null;
	group: string;
	/** When it was opened, and when it ended once it is over (ms since the epoch). */
	at: number;
	ended?: number;
	/** The address that joins it. */
	link: string;
}

/** A game scheduled ahead. */
export interface ScheduledGamePost {
	kind: 'scheduled';
	title: string;
	/** None yet: the game still needs one. */
	host: string | null;
	group: string;
	at: number;
	going: number;
	seats: number;
	/** The games that may be played, by name. */
	games: string[];
	inPerson: boolean;
	state: 'coming' | 'open' | 'over' | 'cancelled';
	/** The game's own page. */
	link: string;
}

export type GamePost = OpenGamePost | ScheduledGamePost;

interface Embed {
	title: string;
	description: string;
	color: number;
	fields: { name: string; value: string; inline: true }[];
}

/** A message as Discord's API takes it (docs.discord.com/developers/resources/message). */
export interface DiscordMessage {
	embeds: [Embed];
	components: { type: 1; components: { type: 2; style: 5; label: string; url: string }[] }[];
	/** Nobody is ever mentioned, whatever a title or a name says. */
	allowed_mentions: { parse: [] };
}

export const COLOURS = { open: 0x3ba55d, scheduled: 0xe8c56b, done: 0x4e5058 };

/** Discord's longest embed title and field. */
const MAX_TITLE = 256;
const MAX_FIELD = 1024;

/** Discord writes the time in each reader's own time zone. */
export const time = (at: number, style: 'F' | 'R' | 't') => `<t:${Math.floor(at / 1000)}:${style}>`;

/** What Discord reads as formatting, a mention or a link; the last three only where they start one. */
const FORMATTING = /[\\*_~`|[\]<@]|^[#>-]|:(?=\/\/)/g;

/**
 * What a person typed, as plain words: no formatting, links or mentions. A backslash goes before
 * every character Discord would read as one, and is never what a cut leaves at the end.
 */
export function plainWords(text: string, max: number): string {
	const words = text
		.replace(/\s+/g, ' ')
		.trim()
		.replace(FORMATTING, (char) => `\\${char}`);
	if (words.length <= max) return words;
	return `${words.slice(0, max - 1).replace(/(?<!\\)\\(\\\\)*$/, (end) => end.slice(1))}…`;
}

const field = (name: string, value: string) =>
	({ name, value: value || 'None', inline: true }) as const;
const words = (name: string, value: string) => field(name, plainWords(value, MAX_FIELD));

function message(
	title: string,
	description: string,
	color: number,
	fields: Embed['fields'],
	button?: { label: string; url: string }
): DiscordMessage {
	return {
		embeds: [{ title: plainWords(title, MAX_TITLE) || 'Game', description, color, fields }],
		components: button ? [{ type: 1, components: [{ type: 2, style: 5, ...button }] }] : [],
		allowed_mentions: { parse: [] }
	};
}

function openPost(post: OpenGamePost): DiscordMessage {
	const host = words('Host', post.host ?? 'No username');
	if (post.ended !== undefined) {
		return message(post.title, '**Over**', COLOURS.done, [
			host,
			field('Opened', time(post.at, 't')),
			field('Ended', time(post.ended, 't'))
		]);
	}
	return message(
		post.title,
		'**Open now**',
		COLOURS.open,
		[host, field('Opened', time(post.at, 'R')), words('Group', post.group)],
		{ label: 'Join', url: post.link }
	);
}

function scheduledPost(post: ScheduledGamePost): DiscordMessage {
	const when = time(post.at, 'F');
	const fields = [
		words('Host', post.host ?? 'Needed'),
		field('Going', `${post.going} of ${post.seats}`),
		words(post.games.length === 1 ? 'Game' : 'Games', post.games.join(', '))
	];
	if (post.state === 'cancelled') {
		return message(post.title, `**Cancelled**\n${when}`, COLOURS.done, []);
	}
	if (post.state === 'over') return message(post.title, `**Over**\n${when}`, COLOURS.done, fields);
	return message(
		post.title,
		(post.state === 'open' ? `**Started**\n${when}` : `**Scheduled for ${when}**`) +
			(post.inPerson ? '\nIn person' : ''),
		post.state === 'open' ? COLOURS.open : COLOURS.scheduled,
		fields,
		{ label: 'See who’s going', url: post.link }
	);
}

/** The message for a game as it is now; the same game always reads the same. */
export function gamePostMessage(post: GamePost): DiscordMessage {
	return post.kind === 'open' ? openPost(post) : scheduledPost(post);
}
