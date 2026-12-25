/**
 * One Pro plan that several people share (Trevor, 2026-12-24: "bundling, like a family plan? So
 * multiple ppl can be at the same time and share?", then "$14 for 4 people, $140 a year"). One
 * person pays and chooses which friends are on it. Each has all of Pro for themselves, also in
 * different games, for as long as it is paid for and they are kept on it.
 */
import { paysUntil, type KeptSubscription } from './subscriptions.ts';

/** Whoever pays included. */
const SHARED_PEOPLE = 4;
/** Ends the name of a plan this many share, as `monthly-4`. */
const SHARED_NAME = `-${SHARED_PEOPLE}`;

/** How many people have Pro from a plan, whoever pays included. */
export const peopleOn = (plan: string): number => (plan.endsWith(SHARED_NAME) ? SHARED_PEOPLE : 1);

/**
 * How many times a place can go to someone in 30 days: all three, and changing them twice. Files
 * stay when Pro ends, so without a limit one plan could fill many accounts' larger storage.
 */
export const MAX_PLACES_GIVEN = 9;
export const PLACES_GIVEN_MS = 30 * 24 * 60 * 60 * 1000;

/** A friend on the plan, as kept with whoever pays. */
export interface PlanPerson {
	id: string;
	/** The subscription they were put on: another one starts with nobody. */
	subscription: string;
	at: number;
}

/** The shared plan among the account's subscriptions that pays now. */
export const sharedNow = (
	subscriptions: readonly KeptSubscription[],
	now: number
): KeptSubscription | undefined =>
	subscriptions.find((each) => peopleOn(each.plan) > 1 && now < paysUntil(each));
