/**
 * Which of a server's channels the bot can post in, worked out as Discord does
 * (docs.discord.com/developers/topics/permissions, "Permission Overwrites"), so a group's owner
 * only chooses from channels that work.
 */
const bit = (n: number) => 1n << BigInt(n);
const ADMINISTRATOR = bit(3);

/** What a post takes: View Channel, Send Messages and Embed Links. */
export const POST_PERMISSIONS = bit(10) | bit(11) | bit(14);

/** All the bot asks for: those, and Create Events for the server's Events list. */
export const BOT_PERMISSIONS = POST_PERMISSIONS | bit(44);

/** Ordinary text channels, and announcement ones. */
const TEXT_KINDS = [0, 5];

/** A channel as Discord's API gives it. */
export interface ServerChannel {
	id: string;
	name: string;
	type: number;
	position?: number;
	permission_overwrites?: { id: string; allow: string; deny: string }[];
}

/** The bot in one server: its id there, its roles and its server-wide permissions. */
export interface BotMember {
	id: string;
	server: string;
	roles: readonly string[];
	permissions: string;
}

function mayPost(channel: ServerChannel, bot: BotMember): boolean {
	let may = BigInt(bot.permissions);
	if (may & ADMINISTRATOR) return true;
	const overwrites = new Map((channel.permission_overwrites ?? []).map((o) => [o.id, o]));
	const apply = (ids: readonly string[]) => {
		const found = ids.flatMap((id) => overwrites.get(id) ?? []);
		may &= ~found.reduce((all, o) => all | BigInt(o.deny), 0n);
		may |= found.reduce((all, o) => all | BigInt(o.allow), 0n);
	};
	// Everyone's (its role has the server's id), then all the bot's roles together, then its own.
	apply([bot.server]);
	apply(bot.roles);
	apply([bot.id]);
	return (may & POST_PERMISSIONS) === POST_PERMISSIONS;
}

/** The channels the bot can post in, in the server's own order. */
export function channelsToPostIn(
	channels: readonly ServerChannel[],
	bot: BotMember
): { id: string; name: string }[] {
	return channels
		.filter((channel) => TEXT_KINDS.includes(channel.type) && mayPost(channel, bot))
		.sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
		.map(({ id, name }) => ({ id, name }));
}
