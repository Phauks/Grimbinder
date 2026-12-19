<script lang="ts">
	import {
		achievementSetFile,
		achievementSetText,
		type AchievementSet
	} from '#lib/core/achievements/index.ts';
	import { rulesetById } from '#lib/core/data/ruleset/index.ts';
	import AchievementList from '#lib/features/achievements/AchievementList.svelte';
	import { achievementSets } from '#lib/features/achievements/achievement-sets.svelte.ts';
	import PublishDialog from '#lib/features/workshop/PublishDialog.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { downloadFile, fileNameFor } from '#lib/ui/download.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import ItemPane from './ItemPane.svelte';
	import LabelRows from './LabelRows.svelte';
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
	let deleting = $state(false);
	let publishing = $state(false);
	const game = $derived(rulesetById(set.game)?.name ?? set.game);
</script>

<ItemPane bind:open title={set.name} {inline}>
	{#snippet headActions()}
		<IconButton
			icon="download"
			label={t('library.download')}
			onclick={() => downloadFile(fileNameFor(set.name, set.id), achievementSetText(set))}
		/>
		<IconButton
			icon="publish"
			label={t('workshop.publish.button')}
			onclick={() => (publishing = true)}
		/>
		<DeleteButton
			label={t('achievements.delete', { name: set.name })}
			onclick={() => (deleting = true)}
		/>
	{/snippet}
	<div class="set" data-testid="library-achievements">
		<dl>
			<dt>{t('achievements.game')}</dt>
			<dd>{game}</dd>
			{#if set.author}
				<dt>{t('achievements.author')}</dt>
				<dd>{set.author}</dd>
			{/if}
			<LabelRows itemKey={achievementsKey(set.id)} />
		</dl>
		{#if set.about}<p class="about">{set.about}</p>{/if}
		<section aria-label={t('achievements.list')}>
			<AchievementList {set} />
		</section>
	</div>
</ItemPane>

{#if publishing}
	<PublishDialog
		bind:open={publishing}
		kind="achievements"
		itemKey={achievementsKey(set.id)}
		file={achievementSetFile(set)}
		name={set.name}
		about={set.about}
		game={set.game}
	/>
{/if}

<ConfirmDialog
	bind:open={deleting}
	title={t('achievements.deleteConfirm', { name: set.name })}
	danger
	onConfirm={() => {
		achievementSets.remove(set.id);
		open = false;
	}}
/>

<style>
	.set {
		display: grid;
		gap: var(--space-4);
	}
	.about {
		margin: 0;
		white-space: pre-line;
	}
	dl {
		margin: 0;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: var(--space-2) var(--space-3);
		align-items: center;
	}
	dd {
		margin: 0;
	}
</style>
