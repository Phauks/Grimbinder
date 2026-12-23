<script lang="ts">
	import type { SetCard } from '#lib/core/data/info-token-cards.ts';
	import { plainText } from '#lib/core/text/rich.ts';
	import { customInfoTokens } from '#lib/features/info-tokens/custom-tokens.svelte.ts';
	import { infoTokenSets } from '#lib/features/info-tokens/info-token-sets.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import type { Designer } from '../designer.svelte.ts';

	/** Info token cards from the Library's sets, or this device's own cards, switched into a game. */
	interface Props {
		open: boolean;
		designer: Designer;
		onWrite: (cards: readonly SetCard[]) => void;
	}
	let { open = $bindable(), designer, onWrite }: Props = $props();

	const YOURS = 'yours';
	let picked = $state<string>();
	const options = $derived([
		...infoTokenSets.list.map((set) => ({ value: `set:${set.id}`, label: set.name })),
		{ value: YOURS, label: t('modes.contents.yourCards') }
	]);
	const from = $derived(options.some((o) => o.value === picked) ? picked : options[0].value);
	/** Each card under an id that says where it came from, so it is known again in the game. */
	const offered = $derived.by((): SetCard[] => {
		if (from === YOURS)
			return customInfoTokens.list.map((card) => ({
				...card,
				id: `yours-${card.id}`,
				group: card.group ?? 'info'
			}));
		const set = infoTokenSets.list.find((s) => `set:${s.id}` === from);
		return (set?.cards ?? []).map((card) => ({ ...card, id: `${set?.id}-${card.id}` }));
	});

	function toggle(card: SetCard, on: boolean) {
		// A card for characters this game doesn't have is anyone's.
		const { characterIds = [], ...rest } = card;
		const owners = characterIds.filter((id) => designer.cast.some((c) => c.id === id));
		const others = designer.cards.filter((c) => c.id !== card.id);
		onWrite(
			on ? [...others, { ...rest, ...(owners.length ? { characterIds: owners } : {}) }] : others
		);
	}
</script>

<Dialog bind:open title={t('modes.contents.addCards')} size="full">
	<div class="add" data-testid="add-cards">
		<Select
			label={t('modes.contents.from')}
			value={from}
			{options}
			onChange={(value) => (picked = value)}
			testid="cards-from"
		/>
		{#each offered as card (card.id)}
			<Toggle
				label={plainText(card.text)}
				checked={designer.cards.some((c) => c.id === card.id)}
				onChange={(on) => toggle(card, on)}
			/>
		{:else}
			<NoneState icon="info" text={t('none.infoTokens')} />
		{/each}
	</div>
</Dialog>

<style>
	.add {
		display: grid;
		gap: var(--space-2);
	}
</style>
