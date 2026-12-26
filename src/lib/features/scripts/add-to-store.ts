/**
 * A file read into its own store on this device, for Add (`ImportBox.svelte`): where it opens in
 * the Library, or what is wrong with it.
 */
import { readAchievementSet } from '#lib/core/achievements/index.ts';
import { readInfoTokenSet } from '#lib/core/data/info-token-sets.ts';
import { readLaurelFile } from '#lib/core/frames/index.ts';
import { readDataPack } from '#lib/core/word-games/data-pack.ts';
import { achievementSets } from '#lib/features/achievements/achievement-sets.svelte.ts';
import { infoTokenSets } from '#lib/features/info-tokens/info-token-sets.svelte.ts';
import { libraryLaurels } from '#lib/features/laurels/library-laurels.svelte.ts';
import {
	achievementsKey,
	cardSetKey,
	dataKey,
	laurelKey
} from '#lib/features/library/library-items.ts';
import { dataPacks } from '#lib/features/word-games/data-packs.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

export type Added = { key: string } | { problem: string };

/**
 * An info token set goes into this device's sets, in play for its game (Trevor, 2026-12-18:
 * info tokens become Workshop items).
 */
export function addCards(json: unknown): Added {
	const read = readInfoTokenSet(json);
	if (!read.ok)
		return { problem: t(`info-tokens.problem.${read.problem}`, { where: read.where ?? '' }) };
	infoTokenSets.add(read.set);
	return { key: cardSetKey(read.set.id) };
}

export function addDataPack(json: unknown): Added {
	const read = readDataPack(json);
	if (!read.ok)
		return { problem: t('word-games.packProblem', { where: read.where ?? read.problem }) };
	dataPacks.add(read.pack);
	return { key: dataKey(read.pack.id) };
}

/** An achievements set (2026-12-18). */
export function addAchievements(json: unknown): Added {
	const read = readAchievementSet(json);
	if (!read.ok)
		return { problem: t(`achievements.problem.${read.problem}`, { where: read.where ?? '' }) };
	achievementSets.add(read.set);
	return { key: achievementsKey(read.set.id) };
}

/** A laurel (2026-12-18). */
export function addLaurel(json: unknown): Added {
	const read = readLaurelFile(json);
	if (!read.ok) return { problem: t(`laurels.problem.${read.problem}`) };
	libraryLaurels.add(read.laurel);
	return { key: laurelKey(read.laurel.id) };
}
