import { SCHEDULE_OVER_AFTER_MS } from '#lib/core/schedule/schedule.ts';
import { plainWords, type ScheduledGamePost } from './posts.ts';

/**
 * A scheduled game in a Discord server's own Events list (plan M179), as Discord's API takes it
 * (docs.discord.com/developers/resources/guild-scheduled-event). Discord starts and ends it by its
 * times. Everyone on the server can read it, so it says no more than a post does: its place is
 * the game's page, never where people meet.
 */
export interface DiscordEvent {
	name: string;
	description: string;
	scheduled_start_time: string;
	scheduled_end_time: string;
	/** Only for the server's members; the one level Discord has. */
	privacy_level: 2;
	/** Somewhere outside Discord, which `location` names. */
	entity_type: 3;
	entity_metadata: { location: string };
}

const MAX_NAME = 100;
const MAX_DESCRIPTION = 1000;

export function gameEvent(post: ScheduledGamePost): DiscordEvent {
	const facts = [
		...post.games,
		post.inPerson ? 'in person' : 'online',
		`${post.seats} ${post.seats === 1 ? 'seat' : 'seats'}`
	].join(', ');
	return {
		// Discord shows a name as it is typed, with no formatting to take out.
		name: post.title.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME) || 'Game',
		description: plainWords(
			`${post.host ? `Host: ${post.host}` : 'Needs a host'}. ${facts}.`,
			MAX_DESCRIPTION
		),
		scheduled_start_time: new Date(post.at).toISOString(),
		scheduled_end_time: new Date(post.at + SCHEDULE_OVER_AFTER_MS).toISOString(),
		privacy_level: 2,
		entity_type: 3,
		entity_metadata: { location: post.link }
	};
}
