<script lang="ts">
	import { readAchievementSet, type AchievementSet } from '#lib/core/achievements/index.ts';
	import AchievementList from '#lib/features/achievements/AchievementList.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { fetchItemFile } from '../workshop-api.ts';
	import type { KindSectionProps } from './kind-view.ts';

	/**
	 * An achievements set's own achievements on its Workshop page, read from its file uncounted
	 * (Trevor, 2026-12-18), each with how it is earned as the app words it.
	 */
	let { id, item }: KindSectionProps = $props();
	const count = $derived(item.count);

	let set = $state.raw<AchievementSet | undefined>();
	$effect(() => {
		const itemId = id;
		set = undefined;
		void (async () => {
			try {
				const read = readAchievementSet((await fetchItemFile(itemId)).file);
				if (read.ok && itemId === id) set = read.set;
			} catch {
				// The page still shows; the list stays empty.
			}
		})();
	});
</script>

<PageSection title={t('achievements.title')} {count}>
	{#if set}
		<AchievementList {set} />
	{:else}
		<NoneState icon="achievement" text={t('none.achievements')} />
	{/if}
</PageSection>
