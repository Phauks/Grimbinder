import type { RewardResult, ShownReward } from '#lib/core/promo/rewards.ts';
import { errorMessage } from '#lib/features/errors/app-error.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { toast } from '#lib/ui/primitives/toaster.ts';

/**
 * Puts the Workshop items a code or a survey gave into the Library on this device, as a download
 * does. The Workshop's code loads only when there are some.
 */
export async function addGivenItems(given: {
	rewards: readonly ShownReward[];
	results: readonly (RewardResult | null)[];
}): Promise<void> {
	const items = given.rewards.flatMap((reward, i) =>
		reward.kind === 'items' && given.results[i]?.state === 'done' ? reward.items : []
	);
	if (!items.length) return;
	const [{ fetchItemPage }, { libraryVersion }, { addWithNeeds }] = await Promise.all([
		import('#lib/features/workshop/workshop-api.ts'),
		import('#lib/features/workshop/workshop-library.svelte.ts'),
		import('#lib/features/workshop/workshop-updates.svelte.ts')
	]);
	for (const { id, name } of items) {
		if (libraryVersion(id) !== undefined) continue;
		try {
			const page = await fetchItemPage(id);
			if (page) await addWithNeeds(page.item);
		} catch (e) {
			toast(t('codes.itemsFailed', { name }), errorMessage(e));
		}
	}
}
