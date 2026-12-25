/**
 * The achievements sets in the Library (Trevor, 2026-12-18: achievements are their own Workshop
 * item kind), downloaded from the Workshop or added as a file, and which earned achievements this
 * player shows on their profile (Trevor: "let you display that achievement on your profile if you
 * wanted to"). A set in another format reads as none: stored data is never migrated.
 */
import {
	achievementSetFile,
	readAchievementSet,
	type Achievement,
	type AchievementSet
} from '#lib/core/achievements/index.ts';
import type { ShownAchievement } from '#lib/core/profile/index.ts';
import { gameHere } from '#lib/features/workshop/game-item.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';

export const SETS_KEY = 'grim-games:achievement-sets:v1';
export const SHOWN_KEY = 'grim-games:achievements-shown:v1';
export const REVEALED_KEY = 'grim-games:achievements-revealed:v1';
/** The most achievements one profile shows. */
export const MAX_SHOWN = 6;

/** An achievement as a profile names it: its set's id and its own. */
export type ShownId = `${string}/${string}`;
export const shownId = (setId: string, achievementId: string): ShownId =>
	`${setId}/${achievementId}`;

function readSets(): AchievementSet[] {
	const raw = readStored(SETS_KEY);
	if (!Array.isArray(raw)) return [];
	return raw.flatMap((file) => {
		const read = readAchievementSet(file);
		return read.ok ? [read.set] : [];
	});
}

/** What was stored, or synced, as shown on the profile, or as revealed. */
export function parseShown(raw: unknown): ShownId[] {
	if (!Array.isArray(raw)) return [];
	return raw.filter((id): id is ShownId => typeof id === 'string' && id.includes('/'));
}

const byName = (a: AchievementSet, b: AchievementSet) => a.name.localeCompare(b.name);

class AchievementSets {
	list = $state.raw<AchievementSet[]>(readSets().sort(byName));
	shown = $state.raw<ShownId[]>(parseShown(readStored(SHOWN_KEY)));
	/** Hidden achievements this player chose to see before earning them (Trevor, 2026-12-24). */
	revealed = $state.raw<ShownId[]>(parseShown(readStored(REVEALED_KEY)));

	/**
	 * The sets as a person's games count towards them: each names its game as the Library does,
	 * where its file may name a Workshop game by its item.
	 */
	get counted(): AchievementSet[] {
		return this.list.map((set) => ({ ...set, game: gameHere(set.game) }));
	}

	get(id: string): AchievementSet | undefined {
		return this.list.find((set) => set.id === id);
	}

	/** Adds a set, or replaces the one with its id; what it showed stays shown if still there. */
	add(set: AchievementSet): void {
		this.#write([...this.list.filter((s) => s.id !== set.id), set]);
		this.#hideGone(set.id);
	}

	remove(id: string): void {
		this.#write(this.list.filter((set) => set.id !== id));
		this.#hideGone(id);
	}

	/** Shows the account's sets (library-items-sync.svelte.ts). */
	show(sets: AchievementSet[]): void {
		this.#write(sets);
	}

	isShown(setId: string, achievementId: string): boolean {
		return this.shown.includes(shownId(setId, achievementId));
	}

	/** Shows or hides an earned achievement on this player's profile. */
	setShown(setId: string, achievementId: string, on: boolean): void {
		const id = shownId(setId, achievementId);
		const rest = this.shown.filter((s) => s !== id);
		const next = on ? [...rest, id].slice(-MAX_SHOWN) : rest;
		this.showOnProfile(next);
	}

	/** Whether an achievement keeps its secret from this player: hidden, not earned nor revealed. */
	isSecret(setId: string, achievement: Achievement, earned: boolean): boolean {
		return (
			achievement.hidden === true &&
			!earned &&
			!this.revealed.includes(shownId(setId, achievement.id))
		);
	}

	/** Shows a hidden achievement to this player from now on. */
	reveal(setId: string, achievementId: string): void {
		this.showRevealed([...new Set([...this.revealed, shownId(setId, achievementId)])]);
	}

	/** Exactly these hidden achievements are revealed. */
	showRevealed(ids: ShownId[]): void {
		this.revealed = ids;
		writeStored(REVEALED_KEY, ids.length ? ids : undefined);
	}

	/** Shows exactly these on this player's profile. */
	showOnProfile(ids: ShownId[]): void {
		this.shown = ids;
		writeStored(SHOWN_KEY, ids.length ? ids : undefined);
	}

	/**
	 * What this player shows on their profile, as the room sends it with their look: each
	 * achievement's name, its set's name and game, and the character it pictures.
	 */
	get profile(): ShownAchievement[] {
		return this.shown.flatMap((id) => {
			const [setId, achievementId] = id.split('/');
			const set = this.get(setId);
			const achievement = set?.achievements.find((a) => a.id === achievementId);
			if (!set || !achievement) return [];
			return [
				{
					name: achievement.name,
					set: set.name,
					game: gameHere(set.game),
					...(achievement.character ? { character: achievement.character } : {})
				}
			];
		});
	}

	#write(next: AchievementSet[]): void {
		this.list = [...next].sort(byName);
		// Storage blocked: the sets stay for this visit only.
		writeStored(SETS_KEY, next.length ? this.list.map(achievementSetFile) : undefined);
	}

	/** Takes the achievements set `setId` no longer has off the profile. */
	#hideGone(setId: string): void {
		const has = (id: string) =>
			this.get(setId)?.achievements.some((a) => shownId(setId, a.id) === id) === true;
		const kept = this.shown.filter((id) => !id.startsWith(`${setId}/`) || has(id));
		if (kept.length < this.shown.length) this.showOnProfile(kept);
	}
}

export const achievementSets = new AchievementSets();
