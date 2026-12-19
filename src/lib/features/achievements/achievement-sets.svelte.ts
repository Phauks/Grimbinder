/**
 * The achievements sets on this device (Trevor, 2026-12-18: achievements are their own Workshop
 * item kind), downloaded from the Workshop or added as a file, and which earned achievements this
 * player shows on their profile (Trevor: "let you display that achievement on your profile if you
 * wanted to"). A set in another format reads as none: stored data is never migrated.
 */
import {
	achievementSetFile,
	readAchievementSet,
	type AchievementSet
} from '#lib/core/achievements/index.ts';
import type { ShownAchievement } from '#lib/core/profile/index.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';

const SETS_KEY = 'grim-games:achievement-sets:v1';
const SHOWN_KEY = 'grim-games:achievements-shown:v1';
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

function readShown(): ShownId[] {
	const raw = readStored(SHOWN_KEY);
	if (!Array.isArray(raw)) return [];
	return raw.filter((id): id is ShownId => typeof id === 'string' && id.includes('/'));
}

const byName = (a: AchievementSet, b: AchievementSet) => a.name.localeCompare(b.name);

class AchievementSets {
	list = $state.raw<AchievementSet[]>(readSets().sort(byName));
	shown = $state.raw<ShownId[]>(readShown());

	get(id: string): AchievementSet | undefined {
		return this.list.find((set) => set.id === id);
	}

	/** Adds a set, or replaces the one with its id; what it showed stays shown if still there. */
	add(set: AchievementSet): void {
		this.#write([...this.list.filter((s) => s.id !== set.id), set].sort(byName));
	}

	remove(id: string): void {
		this.#write(this.list.filter((set) => set.id !== id));
	}

	isShown(setId: string, achievementId: string): boolean {
		return this.shown.includes(shownId(setId, achievementId));
	}

	/** Shows or hides an earned achievement on this player's profile. */
	setShown(setId: string, achievementId: string, on: boolean): void {
		const id = shownId(setId, achievementId);
		const rest = this.shown.filter((s) => s !== id);
		const next = on ? [...rest, id].slice(-MAX_SHOWN) : rest;
		this.shown = next;
		writeStored(SHOWN_KEY, next.length ? next : undefined);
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
					game: set.game,
					...(achievement.character ? { character: achievement.character } : {})
				}
			];
		});
	}

	#write(next: AchievementSet[]): void {
		this.list = next;
		// Storage blocked: the sets stay for this visit only.
		writeStored(SETS_KEY, next.length ? next.map(achievementSetFile) : undefined);
		const ids = new Set(next.flatMap((set) => set.achievements.map((a) => shownId(set.id, a.id))));
		if (this.shown.some((id) => !ids.has(id))) {
			this.shown = this.shown.filter((id) => ids.has(id));
			writeStored(SHOWN_KEY, this.shown.length ? this.shown : undefined);
		}
	}
}

export const achievementSets = new AchievementSets();
