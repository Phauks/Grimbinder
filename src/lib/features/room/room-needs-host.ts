/**
 * The Storyteller's side of a room's Workshop needs (core/sync/room-needs.ts): which items this
 * device's game uses from the Workshop, at the versions it has, named the way the Workshop
 * names them. Only what came from the Workshop is named; the game's own and built-in parts need
 * nothing.
 */
import { FIRST_GAME } from '#lib/core/data/games/first-game.ts';
import type { Script } from '#lib/core/data/index.ts';
import type { Game } from '#lib/core/model/index.ts';
import { gameScripts } from '#lib/core/modes/index.ts';
import type { RoomNeed } from '#lib/core/sync/room-needs.ts';
import type { WorkshopPage } from '#lib/core/workshop/workshop.ts';
import { characterArt } from '#lib/features/art/art-packs.svelte.ts';
import { customGames } from '#lib/features/modes/custom-games.svelte.ts';
import { picksOf } from '#lib/features/modes/game-mode.ts';
import { readGameMode } from '#lib/features/modes/game-mode-store.ts';
import { currentScript, recentScripts } from '#lib/features/scripts/current-script.svelte.ts';
import { fetchItemPage } from '#lib/features/workshop/workshop-api.ts';
import { roomSoundPacks } from '#lib/features/sound/room-offer.svelte.ts';
import { libraryVersion, workshopItemOf } from '#lib/features/workshop/workshop-library.svelte.ts';

/** A Workshop item the game uses, at the version this device has. */
export interface UsedItem {
	id: string;
	version: number;
}

/**
 * The Workshop items game `gameId` uses: its script, when the script it plays came from the
 * Workshop (a saved script of its name), or the game that script comes with; its game mode and special rules; the art pack this device offers the room; and the sound
 * packs its moments play.
 * Reads reactive state, so an effect that calls it runs again when any of them changes.
 */
export function usedItems(game: Pick<Game, 'gameId' | 'rules'>, script: Script): UsedItem[] {
	const used: UsedItem[] = [];
	// The game keeps its script whole, not where it came from: the saved script of that name.
	const saved = [currentScript.saved, ...recentScripts.list].find(
		(s) => s?.source.kind === 'workshop' && s.name === script.meta?.name
	);
	if (saved?.source.kind === 'workshop') {
		used.push({ id: saved.source.id, version: saved.source.workshopVersion });
	}
	const from = gameItem(script);
	if (from) used.push(from);
	const record = readGameMode(game.gameId);
	const mode = record && workshopItemOf('game-mode', record.modeId);
	if (mode) used.push(mode);
	for (const rule of picksOf(game)) {
		const item = workshopItemOf('special-rule', rule.id);
		if (item) used.push(item);
	}
	const art = characterArt.active;
	const pack = art && workshopItemOf('art-pack', art.id);
	if (pack) used.push(pack);
	for (const sounds of roomSoundPacks()) {
		const item = workshopItemOf('sound-pack', sounds.id);
		if (item) used.push(item);
	}
	return used.filter((u, i) => used.findIndex((v) => v.id === u.id) === i);
}

/**
 * The Workshop game whose own script `script` is, so nobody is asked to trust what they can get
 * there; none for a script with characters someone added to it, which is the Storyteller's own.
 */
function gameItem(script: Script): UsedItem | undefined {
	const file = customGames.playable.find((g) => g.id === script.meta?.game?.id);
	const ids = script.entries.map((e) => (e.kind === 'official' ? e.id : e.character.id));
	const same = (listed: readonly string[]) =>
		listed.length === ids.length && listed.every((id) => ids.includes(id));
	return file && gameScripts(file).some((s) => same(s.characters))
		? (workshopItemOf('game', file.id) ?? includedItem(file.id))
		: undefined;
}

/** The Workshop item of the game that comes with the app, at the version it brings. */
const includedItem = (id: string): UsedItem | undefined =>
	id === FIRST_GAME.id ? { id: FIRST_GAME.item, version: FIRST_GAME.version } : undefined;

/** Item pages read once per session: a room asks again only for items it hasn't named yet. */
const pages = new Map<string, Promise<WorkshopPage | undefined>>();

function pageOf(id: string): Promise<WorkshopPage | undefined> {
	let page = pages.get(id);
	if (!page) {
		page = fetchItemPage(id).catch(() => {
			pages.delete(id);
			return undefined;
		});
		pages.set(id, page);
	}
	return page;
}

/** Whether anybody in the room can download `version`: the room names no private item or beta. */
const open = ({ item, versions }: WorkshopPage, version: number): boolean =>
	item.access !== 'people' && !versions.some((v) => v.version === version && v.beta);

/**
 * The items `used` as the room names them, each after what it needs (the order they are added
 * in), at the version this device has, else the Workshop's newest. An item the Workshop no
 * longer has, or can't be reached for, is left out: the game plays on without it. So is one
 * only some people may get.
 */
export async function roomNeedsOf(used: readonly UsedItem[]): Promise<RoomNeed[]> {
	const named: RoomNeed[] = [];
	const add = (need: RoomNeed) => {
		if (!named.some((n) => n.id === need.id)) named.push(need);
	};
	for (const { id, version } of used) {
		// Every device has this one, so it is named with no need to reach the Workshop.
		if (id === FIRST_GAME.item && version === FIRST_GAME.version) {
			add({ id, kind: 'game', name: FIRST_GAME.name, author: FIRST_GAME.author, version });
			continue;
		}
		const page = await pageOf(id);
		if (!page || !open(page, version)) continue;
		for (const need of page.needs) {
			const { kind, name, author, access } = need;
			if (access === 'people') continue;
			add({ id: need.id, kind, name, author, version: libraryVersion(need.id) ?? need.version });
		}
		const { kind, name, author } = page.item;
		add({ id, kind, name, author, version });
	}
	return named;
}
