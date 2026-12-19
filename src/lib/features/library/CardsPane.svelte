<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { builderRuleset } from '#lib/core/data/game-characters.ts';
	import { infoTokenSets } from '#lib/features/info-tokens/info-token-sets.svelte.ts';
	import { keepInfoTokensGame } from '#lib/features/info-tokens/info-tokens-game.ts';
	import SetCards from '#lib/features/info-tokens/SetCards.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { cardSetJson, type CardSetItem } from './card-set-items.ts';
	import FilePane from './FilePane.svelte';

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

	const set = $derived(item.set);
</script>

<FilePane
	bind:open
	{inline}
	file={set}
	itemKey={item.key}
	testid="library-cards"
	authorLabel={t('art.author')}
	text={() => JSON.stringify(cardSetJson(set))}
	publish={{ kind: 'info-tokens', file: cardSetJson(set), game: set.game }}
	remove={item.own
		? undefined
		: {
				label: t('library.deleteCards', { name: set.name }),
				confirm: t('library.deleteCardsConfirm', { name: set.name }),
				onConfirm: () => infoTokenSets.remove(set.id)
			}}
>
	{#snippet actions()}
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
	{/snippet}
	{#snippet facts()}
		<dt>{t('workshop.fact.game')}</dt>
		<dd>{builderRuleset(set.game).name}</dd>
	{/snippet}
	{#snippet controls()}
		{#if !item.own}
			<Toggle
				label={t('library.useInGames')}
				checked={infoTokenSets.isOn(set.id)}
				onChange={(on) => infoTokenSets.setOn(set.id, on)}
			/>
		{/if}
	{/snippet}
	<SetCards cards={set.cards} />
</FilePane>
