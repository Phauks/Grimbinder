/**
 * The signed-in account's groups (plans F6, M119), loaded from `worker/friends/groups.ts` with
 * the Groups pages and the room's Share, and again when the app comes back to the front, so a
 * group's new game, or an approved request, shows without anything being sent.
 */
import { reportError } from '#lib/features/errors/report.svelte.ts';
import { AccountApiError, call } from '#lib/features/account/account-api.ts';
import { account } from '#lib/features/account/account.svelte.ts';
import { friends } from '#lib/features/friends/friends.svelte.ts';
import type { JoinRulesText } from '#lib/core/join-rules/join-rules.ts';
import {
	GROUP_APPROVE_API,
	GROUP_CREATE_API,
	GROUP_DECLINE_API,
	GROUP_DELETE_API,
	GROUP_DISCORD_CHANNELS_API,
	GROUP_DISCORD_CONNECT_API,
	GROUP_DISCORD_DISCONNECT_API,
	GROUP_DISCORD_SET_API,
	GROUP_HAND_BACK_API,
	GROUP_JOIN_API,
	GROUP_LEAVE_API,
	GROUP_LICENSE_API,
	GROUP_MEMBERS_API,
	GROUP_NOTIFY_API,
	GROUP_PREVIEW_API,
	GROUP_RENAME_API,
	GROUP_OWNER_API,
	GROUP_REMOVE_API,
	GROUP_ROOM_API,
	GROUP_SET_RULES_API,
	GROUPS_API,
	type GroupChangeResponse,
	type GroupDiscordChannels,
	type GroupDiscordPage,
	type GroupMembersResponse,
	type GroupPreviewResponse,
	type GroupRoomRequest,
	type GroupRoomResponse,
	type GroupsResponse,
	type GroupSummary
} from '#lib/core/protocol/groups/groups-protocol.ts';

let data = $state.raw<GroupSummary[] | undefined>(undefined);
/** Bumped when the account changes, so an answer for the previous one is dropped. */
let generation = 0;
/** A screen asked for them: loaded again once the account is known or changes. */
let wanted = false;

async function update<T extends GroupsResponse | GroupChangeResponse>(
	load: () => Promise<T>
): Promise<T> {
	const started = generation;
	try {
		const next = await load();
		if (started === generation && 'groups' in next) {
			data = next.groups;
			friends.count({ groupRequests: data.reduce((n, group) => n + (group.requests ?? 0), 0) });
		}
		return next;
	} catch (e) {
		if (!(e instanceof AccountApiError)) reportError(e, { area: 'friends', notify: false });
		throw e;
	}
}

export const groups = {
	/** Undefined until loaded, and while signed out. */
	get data(): GroupSummary[] | undefined {
		return data;
	},
	load(): Promise<void> {
		wanted = true;
		if (account.status !== 'signed-in') return Promise.resolve();
		return update(() => call<GroupsResponse>(GROUPS_API)).then(
			() => {},
			() => {}
		);
	},
	create(name: string): Promise<GroupChangeResponse> {
		return update(() => call<GroupChangeResponse>(GROUP_CREATE_API, 'POST', { name }));
	},
	/** Who is behind a code, to look at before asking to join. */
	preview(code: string): Promise<GroupPreviewResponse> {
		return call<GroupPreviewResponse>(GROUP_PREVIEW_API, 'POST', { code });
	},
	/** Its owner gives the group another name. */
	async rename(code: string, name: string): Promise<void> {
		await update(() => call<GroupsResponse>(GROUP_RENAME_API, 'POST', { code, name }));
	},
	/**
	 * Asks to join by code (plan M119): the group waits for its owner. `rules` is the time of
	 * the rules accepted (core/join-rules); without it, a group with rules answers with them.
	 */
	join(code: string, rules?: number): Promise<GroupChangeResponse> {
		return update(() =>
			call<GroupChangeResponse>(GROUP_JOIN_API, 'POST', { code, ...(rules ? { rules } : {}) })
		);
	},
	/** The owner's rules for the group, or none. */
	async setRules(code: string, rules: JoinRulesText | null): Promise<void> {
		await update(() => call<GroupsResponse>(GROUP_SET_RULES_API, 'POST', { code, rules }));
	},
	/** Leaves the group, or cancels a request to join it; an owner's goes to someone else. */
	async leave(code: string): Promise<void> {
		await update(() => call<GroupsResponse>(GROUP_LEAVE_API, 'POST', { code }));
	},
	/** A member hands back the Pro license they hold. */
	async handBack(code: string): Promise<void> {
		await update(() => call<GroupsResponse>(GROUP_HAND_BACK_API, 'POST', { code }));
	},
	/** Its owner deletes the group for everyone in it. */
	async delete(code: string): Promise<void> {
		await update(() => call<GroupsResponse>(GROUP_DELETE_API, 'POST', { code }));
	},
	/** Its owner makes another member the owner, and stays in it. */
	async handOver(code: string, id: string): Promise<void> {
		await update(() => call<GroupsResponse>(GROUP_OWNER_API, 'POST', { code, id }));
	},
	/** This account's notifications of the group's new games, on or off. */
	async notify(code: string, notify: boolean): Promise<void> {
		await update(() => call<GroupsResponse>(GROUP_NOTIFY_API, 'POST', { code, notify }));
	},
	/** To Discord's own page, where the owner adds the bot to a server; it sends them back. */
	async connectDiscord(code: string): Promise<void> {
		location.assign(
			(await call<GroupDiscordPage>(GROUP_DISCORD_CONNECT_API, 'POST', { code })).url
		);
	},
	/** The channels the bot can post in. */
	async discordChannels(code: string): Promise<GroupDiscordChannels['channels']> {
		return (await call<GroupDiscordChannels>(GROUP_DISCORD_CHANNELS_API, 'POST', { code }))
			.channels;
	},
	async setDiscord(
		code: string,
		change: { channel?: string; open?: boolean; scheduled?: boolean; events?: boolean }
	): Promise<void> {
		await update(() => call<GroupsResponse>(GROUP_DISCORD_SET_API, 'POST', { code, ...change }));
	},
	async disconnectDiscord(code: string): Promise<void> {
		await update(() => call<GroupsResponse>(GROUP_DISCORD_DISCONNECT_API, 'POST', { code }));
	},
	/** The group's members and requests to join, for its owner. */
	members(code: string): Promise<GroupMembersResponse> {
		return call<GroupMembersResponse>(GROUP_MEMBERS_API, 'POST', { code });
	},
	remove(code: string, id: string): Promise<GroupMembersResponse> {
		return call<GroupMembersResponse>(GROUP_REMOVE_API, 'POST', { code, id });
	},
	/** The owner gives a member one of the group's Pro licenses, or takes it back. */
	license(code: string, id: string, on: boolean): Promise<GroupMembersResponse> {
		return call<GroupMembersResponse>(GROUP_LICENSE_API, 'POST', { code, id, on });
	},
	/** The owner answers a request to join. */
	answer(code: string, id: string, approve: boolean): Promise<GroupMembersResponse> {
		return call<GroupMembersResponse>(approve ? GROUP_APPROVE_API : GROUP_DECLINE_API, 'POST', {
			code,
			id
		});
	},
	/** Which of the Storyteller's groups show their room, after an optional change. */
	async room(request: GroupRoomRequest): Promise<string[]> {
		return (await call<GroupRoomResponse>(GROUP_ROOM_API, 'POST', request)).shown;
	}
};

if (typeof document !== 'undefined') {
	document.addEventListener('visibilitychange', () => {
		if (document.visibilityState === 'visible' && wanted) void groups.load();
	});
}

account.onChange((user) => {
	generation++;
	data = undefined;
	if (user && wanted) void groups.load();
});
