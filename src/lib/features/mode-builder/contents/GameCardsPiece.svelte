<script lang="ts">
	import { cardFile, type SetCard } from '#lib/core/data/info-token-cards.ts';
	import { INFO_TOKEN_GROUPS } from '#lib/core/data/info-tokens.ts';
	import { plainText } from '#lib/core/text/rich.ts';
	import CustomTokenEditor from '#lib/features/info-tokens/CustomTokenEditor.svelte';
	import InfoTokenTile from '#lib/features/info-tokens/InfoTokenTile.svelte';
	import { freeId } from '#lib/core/modes/index.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import type { PieceProps } from '../designer-pieces.ts';
	import AddCardsDialog from './AddCardsDialog.svelte';
	import ContentCard from './ContentCard.svelte';

	/**
	 * The info token cards of the game's own, under Questions, Actions and Info (Trevor,
	 * 2026-12-18: "Designating what info tokens could be in play"). A game's Info tokens list them
	 * with the cards every game has.
	 */
	let { designer, section }: PieceProps = $props();

	const groups = $derived(
		INFO_TOKEN_GROUPS.map((group) => ({
			group,
			cards: designer.cards.filter((c) => c.group === group)
		})).filter((g) => g.cards.length > 0)
	);
	const byId = $derived(new Map(designer.cast.map((c) => [c.id, c])));
	const ownersOf = (card: SetCard) => (card.characterIds ?? []).flatMap((id) => byId.get(id) ?? []);

	let editor = $state<ReturnType<typeof CustomTokenEditor>>();
	let adding = $state(false);
	let removing = $state.raw<SetCard>();
	let removeOpen = $state(false);

	const write = (cards: readonly SetCard[]) =>
		designer.setContents('infoTokens', cards.map(cardFile));

	function save(card: Omit<SetCard, 'id'> & { id?: string }) {
		const { cards } = designer;
		const id =
			card.id ??
			freeId(
				plainText(card.text),
				cards.map((c) => c.id)
			);
		const next = { ...card, id };
		write(card.id ? cards.map((c) => (c.id === id ? next : c)) : [...cards, next]);
	}
</script>

<ContentCard
	none={{ icon: 'info', text: t('none.infoTokens') }}
	title={section.label}
	count={designer.cards.length}
	path="infoTokens"
	testid="designer-info-tokens"
>
	{#snippet buttons()}
		<Button
			variant="field"
			icon="library"
			data-testid="cards-library"
			onclick={() => (adding = true)}>{t('modes.contents.library')}</Button
		>
		<Button variant="field" icon="add" data-testid="cards-new" onclick={() => editor?.edit()}
			>{t('modes.contents.new')}</Button
		>
	{/snippet}
	{#each groups as { group, cards } (group)}
		<h4>{t(`info-tokens.group.${group}`)} <CountBadge count={cards.length} /></h4>
		<ul class="cards">
			{#each cards as card (card.id)}
				<InfoTokenTile
					text={card.text}
					aria-label={t('modes.contents.edit', { name: plainText(card.text) })}
					asks={card.asks}
					owners={ownersOf(card)}
					onchoose={() => editor?.edit(card)}
				>
					{#snippet actions()}
						<DeleteButton
							label={t('modes.contents.remove', { name: plainText(card.text) })}
							onclick={() => {
								removing = card;
								removeOpen = true;
							}}
						/>
					{/snippet}
				</InfoTokenTile>
			{/each}
		</ul>
	{/each}
</ContentCard>

<CustomTokenEditor bind:this={editor} characters={designer.cast} game="" onsave={save} />
<AddCardsDialog bind:open={adding} {designer} onWrite={write} />

<ConfirmDialog
	bind:open={removeOpen}
	title={t('modes.contents.removeTitle', { name: removing ? plainText(removing.text) : '' })}
	danger
	onConfirm={() => write(designer.cards.filter((c) => c.id !== removing?.id))}
>
	<p>{t('modes.contents.removeOther')}</p>
</ConfirmDialog>

<style>
	.cards {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 13rem), 1fr));
		gap: var(--space-2);
	}
</style>
