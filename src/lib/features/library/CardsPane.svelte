<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { builderRuleset } from '#lib/core/data/game-characters.ts';
	import { infoTokenSets } from '#lib/features/info-tokens/info-token-sets.svelte.ts';
	import { keepInfoTokensGame } from '#lib/features/info-tokens/info-tokens-game.ts';
	import SetCards from '#lib/features/info-tokens/SetCards.svelte';
	import PublishDialog from '#lib/features/workshop/PublishDialog.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { downloadFile, fileNameFor } from '#lib/ui/download.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { cardSetJson, type CardSetItem } from './card-set-items.ts';
	import ItemPane from './ItemPane.svelte';
	import LabelRows from './LabelRows.svelte';

	/**
	 * An info token set in the Library's pane (Trevor, 2026-12-18: info tokens become Workshop
	 * items): its game, author and cards, a switch that puts it in play, and Download, Publish and
	 * Delete. The Storyteller's own cards open on the Info tokens page to edit instead.
	 */
	interface Props {
		open?: boolean;
		item: CardSetItem;
		inline: boolean;
	}

	let { open = $bindable(false), item, inline }: Props = $props();
	let deleting = $state(false);
	let publishing = $state(false);

	const set = $derived(item.set);
</script>

<ItemPane bind:open title={set.name} {inline}>
	{#snippet headActions()}
		{#if item.own}
			<IconButton
				icon="edit"
				label={t('library.editCards')}
				onclick={() => {
					keepInfoTokensGame(set.game);
					void goto(resolve('/info-tokens'));
				}}
			/>
		{/if}
		<IconButton
			icon="download"
			label={t('library.download')}
			onclick={() => downloadFile(fileNameFor(set.name, set.id), JSON.stringify(cardSetJson(set)))}
		/>
		<IconButton
			icon="publish"
			label={t('workshop.publish.button')}
			onclick={() => (publishing = true)}
		/>
		{#if !item.own}
			<DeleteButton
				label={t('library.deleteCards', { name: set.name })}
				onclick={() => (deleting = true)}
			/>
		{/if}
	{/snippet}
	<div class="cards" data-testid="library-cards">
		<dl>
			<dt>{t('workshop.fact.game')}</dt>
			<dd>{builderRuleset(set.game).name}</dd>
			{#if set.author}
				<dt>{t('art.author')}</dt>
				<dd>{set.author}</dd>
			{/if}
			<LabelRows itemKey={item.key} />
		</dl>
		{#if !item.own}
			<Toggle
				label={t('library.useInGames')}
				checked={infoTokenSets.isOn(set.id)}
				onChange={(on) => infoTokenSets.setOn(set.id, on)}
			/>
		{/if}
		{#if set.about}<p class="about">{set.about}</p>{/if}
		<SetCards cards={set.cards} />
	</div>
</ItemPane>

{#if publishing}
	<PublishDialog
		bind:open={publishing}
		kind="info-tokens"
		itemKey={item.key}
		file={cardSetJson(set)}
		name={set.name}
		about={set.about}
		game={set.game}
	/>
{/if}

<ConfirmDialog
	bind:open={deleting}
	title={t('library.deleteCardsConfirm', { name: set.name })}
	danger
	onConfirm={() => {
		infoTokenSets.remove(set.id);
		open = false;
	}}
/>

<style>
	.cards {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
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
