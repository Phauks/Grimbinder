/**
 * A group's free Pro licenses (core/payments/given-plan.ts): an admin says how many a group has,
 * and its owner which members hold them. The group holds who has one, so never more than it was
 * given; each holder's account holds that it has one, so whether it has Pro is asked of it alone.
 */
import type { GroupLicenses } from '../../src/lib/core/payments/given-plan.ts';
import type { NewNotice } from '../../src/lib/core/protocol/account/notices.ts';
import { userStub } from '../account/objects.ts';
import type { Moderation } from '../account/objects/moderation.ts';
import { friendGroup } from './groups.ts';
import type { FriendsEnv } from './routes.ts';

const change = (env: FriendsEnv, ids: readonly string[], ...changes: Moderation[]) =>
	Promise.all(
		ids.map(async (id) => {
			for (const each of changes) await userStub(env, id).moderate(each);
		})
	);

const ended = (group: string): NewNotice => ({ at: Date.now(), action: 'take-pro', group });

/** Gives a group its licenses, or changes them; those held go on with the new end. */
export async function giveLicenses(
	env: FriendsEnv,
	code: string,
	given: GroupLicenses
): Promise<'missing' | 'held' | 'given'> {
	const group = friendGroup(env, code);
	const info = await group.info();
	if (!info) return 'missing';
	const holders = await group.setLicenses(given);
	if (!holders) return 'held';
	const { until, reason, at } = given;
	await change(env, holders, { license: { code, group: info.name, until, reason, at } });
	return 'given';
}

/** Takes back all a group's licenses, and tells those who held one. */
export async function takeLicenses(env: FriendsEnv, code: string): Promise<boolean> {
	const group = friendGroup(env, code);
	const info = await group.info();
	if (!info) return false;
	const holders = (await group.licenses(Date.now()))?.holders ?? [];
	// The accounts first: cut off half way, the group still names whoever is left to undo.
	await change(env, holders, { unlicense: code }, { tell: ended(info.name) });
	await group.setLicenses(undefined);
	return true;
}

/** The group's owner gives a member a license or takes it from them, or they hand it back. */
export async function holdLicense(
	env: FriendsEnv,
	code: string,
	id: string,
	on: boolean,
	by: 'owner' | 'holder' = 'owner'
): Promise<'full' | boolean> {
	const group = friendGroup(env, code);
	const info = await group.info();
	const given = await group.licenses(Date.now());
	if (!info || !given) return false;
	if (given.holders.includes(id) === on) return true;
	if (!on) {
		const told: Moderation[] = by === 'owner' ? [{ tell: ended(info.name) }] : [];
		await change(env, [id], { unlicense: code }, ...told);
		return group.holdLicense(id, false);
	}
	const held = await group.holdLicense(id, true);
	if (held !== true) return held;
	const { until, reason, at } = given;
	await change(
		env,
		[id],
		{ license: { code, group: info.name, until, reason, at } },
		{ tell: { at: Date.now(), action: 'give-pro', reason, until, group: info.name } }
	);
	return true;
}

/** Someone left the group, or it is gone: their license stays with it. */
export async function dropLicenses(
	env: FriendsEnv,
	code: string,
	ids: readonly string[]
): Promise<void> {
	const held = (await friendGroup(env, code).licenses(Date.now()))?.holders ?? [];
	await change(
		env,
		ids.filter((id) => held.includes(id)),
		{ unlicense: code }
	);
}
