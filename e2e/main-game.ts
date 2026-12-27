import { readdirSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import type { Page, Route } from '@playwright/test';
import lastOrders from '../src/lib/core/data/games/last-orders.game.json' with { type: 'json' };

interface FileCharacter {
	id: string;
	name: string;
	team: string;
	ability: string;
	image?: string;
	jinxes?: { id: string; reason: string }[];
}
const characters = lastOrders.characters as FileCharacter[];

/** First Round's characters as its file has them, without its Strangers. */
export const FIRST_ROUND = lastOrders.scripts[0].characters
	.map((id) => characters.find((c) => c.id === id)!)
	.filter((c) => c.team !== 'traveller');

/** A link that opens one of its scripts on /play, the whole script in it, under another `title`. */
export function playLink(id: string, title?: string): string {
	const { name: own, author, characters: ids } = lastOrders.scripts.find((s) => s.id === id)!;
	const name = title ?? own;
	const json = JSON.stringify([{ id: '_meta', name, author }, ...ids]);
	return `/play#s=1.${deflateRawSync(json).toString('base64url')}`;
}
export const PLAY_FIRST_ROUND = playLink('first-round');
export const PLAY_BAD_BLOOD = playLink('bad-blood');

/** Every icon First Round shows, its Strangers' too. */
export const FIRST_ROUND_ICONS = lastOrders.scripts[0].characters.map(
	(id) => characters.find((c) => c.id === id)!.image!
);

/** The game's text for the clash between `a` and `b` (listed under `a`), its names as badges. */
export function clashText(a: string, b: string): RegExp {
	const reason = characters.find((c) => c.id === a)?.jinxes?.find((j) => j.id === b)?.reason;
	if (!reason) throw new Error(`No ${a} and ${b} clash in the game's file`);
	// A badge adds space around its name.
	const words = reason
		.split(/\s+|(?=['’.,:])/)
		.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
	return new RegExp(words.join('\\s*'));
}

/** Where a build has the main game's file, named by its content. */
export function mainGamePath(): string {
	const at = '/_app/immutable/assets/';
	const files = readdirSync(new URL(`../build${at}`, import.meta.url));
	const name = files.find((file) => file.startsWith('last-orders.game.'));
	if (!name) throw new Error("The build has no main game's file");
	return at + name;
}

/** Answers each ask for the main game's file with `answer`. */
export async function onMainGame(page: Page, answer: (route: Route) => Promise<void>) {
	await page.route(`**${mainGamePath()}`, answer);
}
