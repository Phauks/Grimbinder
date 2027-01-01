/**
 * What a report is about, looked up when it comes (reports.ts): the app names it, and only what
 * our own data says of it is kept, so nobody can put someone else's account beside their words.
 * The account that answers for it is kept by id, which a new username doesn't change.
 */
import { isWordAccountId } from '../src/lib/core/protocol/account/account-id.ts';
import { usernameKey } from '../src/lib/core/protocol/account/account-protocol.ts';
import { normaliseGroupCode } from '../src/lib/core/protocol/groups/groups-protocol.ts';
import {
	CHANNEL_NAME_LINE,
	headingOfLine,
	RECORDING_CHAT,
	STREAM_CHAT,
	type MessageRef,
	type ReportTarget
} from '../src/lib/core/protocol/reports/reports-protocol.ts';
import { groupOfChat } from '../src/lib/core/protocol/messages/messages-protocol.ts';
import { reportedPost } from '../src/lib/core/forum/forum.ts';
import { normaliseRoomCode } from '../src/lib/core/sync/room-code.ts';
import { isItemId } from '../src/lib/core/workshop/workshop.ts';
import { nameStub, userStub } from './account/objects.ts';
import { forum } from './forum/api.ts';
import type { ItemDraftEnv } from './drafts/item-draft.ts';
import { parseSchedulePath, schedulePath } from '../src/lib/core/schedule/schedule.ts';
import { shownEvent, type EventsEnv } from './events/routes.ts';
import { scheduledGame } from './schedule-routes.ts';
import { friendGroup } from './friends/groups.ts';
import type { FriendsEnv } from './friends/routes.ts';

import type { StoredAbout } from './report-box.ts';
import { codeOf } from './stream-report.ts';
import { workshop, type WorkshopEnv } from './workshop-api.ts';

export type AboutEnv = FriendsEnv & WorkshopEnv & ItemDraftEnv & EventsEnv;
type Found = Promise<StoredAbout | undefined>;

export async function accountById(env: AboutEnv, id: string): Found {
	const profile = await userStub(env, id).profile();
	return profile && { kind: 'account', id, name: profile.username ?? '', account: id };
}

async function account(env: AboutEnv, named: string): Found {
	const found = isWordAccountId(named) ? await accountById(env, named) : undefined;
	if (found) return found;
	const holder = await nameStub(env, usernameKey(named)).holder();
	return holder ? accountById(env, holder) : undefined;
}

async function game(env: AboutEnv, target: ReportTarget, sender: string | undefined): Found {
	const code = normaliseRoomCode(target.id);
	if (!code) return undefined;
	const room = env.ROOMS.get(env.ROOMS.idFromName(code));
	const found = await room.reported(sender, target.person, target.line);
	if (!found) return undefined;
	if (target.person === undefined) return { kind: 'game', id: code, ...found };
	// About someone in it: them, or the game alone, never its Storyteller in their place.
	return found.account
		? accountById(env, found.account)
		: { kind: 'game', id: code, name: found.name };
}

async function group(env: AboutEnv, named: string): Found {
	const code = normaliseGroupCode(named);
	const info = code ? await friendGroup(env, code).info() : undefined;
	return code && info
		? { kind: 'group', id: code, name: info.name, account: info.owner }
		: undefined;
}

async function item(env: AboutEnv, id: string): Found {
	const page = isItemId(id) ? await workshop(env)?.page(id) : undefined;
	return page && { kind: 'item', id, name: page.item.name };
}

async function event(env: AboutEnv, id: string): Found {
	const found = await shownEvent(env, id);
	return found && { kind: 'event', id, name: found.name };
}

async function scheduled(env: AboutEnv, id: string): Found {
	const parsed = parseSchedulePath(schedulePath(id));
	const record = parsed && (await scheduledGame(env, id)?.get(Date.now()));
	return record && { kind: 'scheduled', id, name: record.draft.name, account: record.poster };
}

/** An item's draft, for someone who works on it; with a copy of it as it is now. */
export async function reportedDraft(
	env: AboutEnv,
	target: ReportTarget | undefined,
	sender: string | undefined
): Promise<{ about: StoredAbout; copy: string } | undefined> {
	if (!target?.draft || !sender || !isItemId(target.id)) return undefined;
	const draft = await env.ITEM_DRAFTS.get(env.ITEM_DRAFTS.idFromName(target.id)).reported(sender);
	return (
		draft && {
			about: { kind: 'item', id: target.id, name: draft.name, draft: true },
			copy: draft.copy
		}
	);
}

/** Whoever streams the game, for someone signed in to it; else the game alone. */
async function streamer(env: AboutEnv, line: string, sender: string | undefined): Found {
	const code = codeOf(line);
	const stream = await env.ROOMS.get(env.ROOMS.idFromName(code)).reportedStream();
	return stream && game(env, { kind: 'game', id: code, person: stream.by }, sender);
}

async function message(
	env: AboutEnv,
	{ chat, line }: MessageRef,
	sender: string | undefined
): Found {
	// Nobody's words alone: everyone in a call is in its recording.
	if (chat === RECORDING_CHAT) return undefined;
	if (chat === STREAM_CHAT) return streamer(env, line, sender);
	const post = reportedPost(chat, line);
	if (post) {
		const found = await forum(env)?.reported(post);
		return found && { kind: 'post', id: String(post.n), name: found.title, account: found.account };
	}
	// A group's owner names its channels and headings.
	const code = groupOfChat(chat);
	if (line === CHANNEL_NAME_LINE || headingOfLine(line) !== undefined)
		return code ? group(env, code) : undefined;
	const author = await env.DATA?.messageAuthor(chat, line);
	return author ? accountById(env, author) : undefined;
}

/**
 * What a report is about; undefined when it names nothing, or nothing that is there. `reported`
 * is a message its sender could read.
 */
export async function reportAbout(
	env: AboutEnv,
	target: ReportTarget | undefined,
	reported: MessageRef | undefined,
	sender: string | undefined
): Found {
	try {
		if (reported) return await message(env, reported, sender);
		if (!target) return undefined;
		if (target.kind === 'account') return await account(env, target.id);
		if (target.kind === 'group') return await group(env, target.id);
		if (target.kind === 'item') return await item(env, target.id);
		if (target.kind === 'event') return await event(env, target.id);
		if (target.kind === 'scheduled') return await scheduled(env, target.id);
		return await game(env, target, sender);
	} catch (error) {
		// The report matters more than the link to what it is about.
		console.error('Report: what it is about was not found', String(error));
		return undefined;
	}
}
