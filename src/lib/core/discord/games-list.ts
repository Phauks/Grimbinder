import { COLOURS, plainWords, time, type OpenGamePost, type ScheduledGamePost } from './posts.ts';

/**
 * What the `/games` command answers in a channel that groups post their games in (plan M179):
 * the open games and the ones coming up, shown only to whoever typed it.
 */
export interface GamesAnswer {
	embeds: [{ description: string; color: number }];
	/** 64: only the person who asked sees it (docs.discord.com, "Message Flags"). */
	flags: 64;
	allowed_mentions: { parse: [] };
}

const MOST_LISTED = 10;
const MAX_WORDS = 80;

const answer = (description: string): GamesAnswer => ({
	embeds: [{ description, color: COLOURS.scheduled }],
	flags: 64,
	allowed_mentions: { parse: [] }
});

const line = (title: string, link: string, rest: string) =>
	`[${plainWords(title, MAX_WORDS) || 'Game'}](${link}) ${rest}`;

function list(name: string, lines: string[]): string {
	const more = lines.length - MOST_LISTED;
	return [
		`**${name}**`,
		...(lines.length ? lines.slice(0, MOST_LISTED) : ['None']),
		...(more > 0 ? [`and ${more} more`] : [])
	].join('\n');
}

export function gamesAnswer(
	open: readonly OpenGamePost[],
	coming: readonly ScheduledGamePost[]
): GamesAnswer {
	return answer(
		[
			list(
				'Open now',
				open.map(({ title, link, host }) =>
					line(title, link, plainWords(host ?? 'No username', MAX_WORDS))
				)
			),
			list(
				'Coming up',
				[...coming]
					.sort((a, b) => a.at - b.at)
					.map(({ title, link, at }) => line(title, link, time(at, 'R')))
			)
		].join('\n\n')
	);
}

/**
 * The answer in any other channel: only where to look. Someone who can't open that channel isn't
 * told what is in it; Discord doesn't show them its name either.
 */
export function elsewhereAnswer(channels: readonly string[]): GamesAnswer {
	const places = [...new Set(channels)].slice(0, MOST_LISTED).map((id) => `<#${id}>`);
	return answer(
		places.length
			? `Type this in ${places.join(' or ')} to see the games.`
			: 'No group posts its games on this server yet.'
	);
}
