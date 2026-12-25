/**
 * Keeps one Pro plan and the friends who share it in step (core/payments/shared-plan.ts). Whoever
 * pays holds who is on it, so never more than it is for; each friend's account holds until when it
 * has Pro from it, so whether it has Pro is asked of it alone, as with a group's license.
 */
import { sharedNow, type PlanPerson } from '../../src/lib/core/payments/shared-plan.ts';
import { paysUntil, type KeptSubscription } from '../../src/lib/core/payments/subscriptions.ts';
import { userStub, type AccountEnv } from '../account/objects.ts';

const share = (env: AccountEnv, payer: string, id: string, paying: KeptSubscription, at: number) =>
	userStub(env, id).moderate({ share: { payer, until: paysUntil(paying), at } });

/** Takes one person off a plan. They are told, unless they left it themselves. */
async function stop(env: AccountEnv, payer: string, id: string, tell: boolean): Promise<void> {
	const person = userStub(env, id);
	// The person first: cut off half way, the plan still names whoever is left to undo.
	await person.moderate({ unshare: payer });
	if (tell) {
		await person.moderate({
			tell: { at: Date.now(), action: 'take-pro', from: payer, shared: true }
		});
	}
	await userStub(env, payer).planPeople({ drop: id });
}

/**
 * Makes everyone on the plan `payer` pays for follow it: Pro goes on with each renewal, and ends
 * for them with the plan. Returns who is on it now.
 */
export async function followShared(
	env: AccountEnv,
	payer: string,
	subscriptions: readonly KeptSubscription[],
	now: number
): Promise<PlanPerson[]> {
	const { people } = await userStub(env, payer).planPeople();
	if (!people.length) return [];
	const paying = sharedNow(subscriptions, now);
	const on = people.filter(({ subscription }) => subscription === paying?.id);
	await Promise.all(
		people.map((person) =>
			paying && on.includes(person)
				? share(env, payer, person.id, paying, person.at)
				: stop(env, payer, person.id, true)
		)
	);
	return on;
}

/** Puts a friend on the plan `payer` pays for, and tells them. */
export async function addToPlan(
	env: AccountEnv,
	payer: string,
	id: string,
	paying: KeptSubscription,
	now: number
): Promise<'full' | 'often' | undefined> {
	const mine = userStub(env, payer);
	const before = (await mine.planPeople()).people;
	if (before.some((each) => each.id === id && each.subscription === paying.id)) return undefined;
	const { refused } = await mine.planPeople({ add: id, to: paying, now });
	if (refused) return refused;
	await share(env, payer, id, paying, now);
	await userStub(env, id).moderate({
		tell: { at: now, action: 'give-pro', from: payer, shared: true }
	});
	return undefined;
}

/** Whoever pays takes someone off their plan. */
export const takeOffPlan = (env: AccountEnv, payer: string, id: string) =>
	stop(env, payer, id, true);

/** Someone leaves every plan a friend put them on. */
export async function leavePlans(env: AccountEnv, id: string): Promise<void> {
	const { payers } = await userStub(env, id).planPeople();
	await Promise.all(payers.map((payer) => stop(env, payer, id, false)));
}

/** Two people are friends no more, so neither is on the other's plan. */
export async function endSharing(env: AccountEnv, me: string, other: string): Promise<void> {
	const { people, payers } = await userStub(env, me).planPeople();
	if (people.some(({ id }) => id === other)) await stop(env, me, other, true);
	if (payers.includes(other)) await stop(env, other, me, true);
}

/** An account is about to be deleted: it leaves the plans it is on, and its own ends for others. */
export async function forgetShared(env: AccountEnv, id: string): Promise<void> {
	await leavePlans(env, id);
	const { people } = await userStub(env, id).planPeople();
	await Promise.all(people.map((person) => stop(env, id, person.id, true)));
}
