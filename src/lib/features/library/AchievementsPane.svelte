<script lang="ts">
	import {
		achievementSetFile,
		achievementSetText,
		type AchievementSet
	} from '#lib/core/achievements/index.ts';
	import { rulesetById } from '#lib/core/data/ruleset/index.ts';
	import AchievementList from '#lib/features/achievements/AchievementList.svelte';
	import { achievementSets } from '#lib/features/achievements/achievement-sets.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import FilePane from './FilePane.svelte';
	import { achievementsKey } from './library-items.ts';

	/**
	 * An achievements set in the Library's pane (Trevor, 2026-12-18): its game, author and about,
	 * each achievement with how it is earned, and Download, Publish to the Workshop and Delete.
	 * The Profile shows which ones this player has earned.
	 */
	interface Props {
		open?: boolean;
		set: AchievementSet;
		inline: boolean;
	}

	let { open = $bindable(false), set, inline }: Props = $props();
	const game = $derived(rulesetById(set.game)?.name ?? set.game);
</script>

<FilePane
	bind:open
	{inline}
	file={set}
	itemKey={achievementsKey(set.id)}
	testid="library-achievements"
	authorLabel={t('achievements.author')}
	text={() => achievementSetText(set)}
	publish={{ kind: 'achievements', file: achievementSetFile(set), game: set.game }}
	remove={{
		label: t('achievements.delete', { name: set.name }),
		confirm: t('achievements.deleteConfirm', { name: set.name }),
		onConfirm: () => achievementSets.remove(set.id)
	}}
>
	{#snippet facts()}
		<dt>{t('achievements.game')}</dt>
		<dd>{game}</dd>
	{/snippet}
	<section aria-label={t('achievements.list')}>
		<AchievementList {set} />
	</section>
</FilePane>
