/**
 * The achievements sets added on this device, as Library items (Trevor, 2026-12-18: achievements
 * are their own Workshop item kind). They stay in their own store (features/achievements), which
 * the Profile reads; the Library lists them with folders and tags kept under `achievements:<id>`.
 */
import { achievementSetFile, type AchievementSet } from '#lib/core/achievements/index.ts';
import { foldForSearch } from '#lib/core/text/fold.ts';
import { achievementSets } from '#lib/features/achievements/achievement-sets.svelte.ts';
import { knownGameName } from '#lib/features/modes/game-names.ts';
import { gameHere } from '#lib/features/workshop/game-item.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { achievementsKey, type LibraryItem } from './library-items.ts';

export interface AchievementsItem extends LibraryItem {
	kind: 'achievements';
	/** One muted line under the name: its game and how many achievements it has. */
	sub: string;
	set: AchievementSet;
}

const PREFIX = 'achievements:';

/** Every set added on this device. */
export function achievementsItems(): AchievementsItem[] {
	return achievementSets.list.map((set) => {
		const game = knownGameName(gameHere(set.game)) ?? set.game;
		return {
			key: achievementsKey(set.id),
			kind: 'achievements',
			name: set.name,
			haystack: foldForSearch([set.name, game, set.author ?? '', set.about ?? ''].join(' ')),
			sub: t('achievements.count', { game, count: set.achievements.length }),
			set
		};
	});
}

/** The set behind a Library key, while it is still on this device. */
export function achievementsAt(key: string | undefined): AchievementSet | undefined {
	return key?.startsWith(PREFIX) ? achievementSets.get(key.slice(PREFIX.length)) : undefined;
}

/** The file Download saves: the set as Add takes it back. */
export const achievementsJson = (set: AchievementSet): unknown => achievementSetFile(set);
