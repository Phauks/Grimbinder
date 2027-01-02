<script lang="ts">
	import type { TakeTo } from '#lib/core/open-table/acts.ts';
	import { PILE_PLACES } from '#lib/core/open-table/pile-use.ts';
	import { deckFor } from '#lib/core/open-table/piles.ts';
	import { canHold, type OwnPiece, type ShownPiece } from '#lib/core/open-table/pieces.ts';
	import { canRead } from '#lib/core/open-table/readable.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import MoveTo from './MoveTo.svelte';
	import PieceFace from './PieceFace.svelte';
	import { cornersOf, ratioOf } from './piece-look.ts';
	import { pieceName } from './piece-words.ts';
	import type { Looking } from './table-link.svelte.ts';

	/**
	 * Everything in a pile or a bag, for the one person who looks through it (plan M257; Trevor,
	 * 2027-01-01, picked "B: in the sidebar"): a pile's cards in their order, or sorted while that
	 * is hidden, and where the chosen one can go. It fills the room it is given.
	 */
	interface Props {
		piece: ShownPiece;
		looking: Looking;
		pieces: readonly ShownPiece[];
		/** Who looks, by member id. */
		me: string | undefined;
		disabled: boolean;
		onlook: (asked: boolean) => void;
		onpick: (at: number, to: TakeTo) => void;
		/** Opens one up close. */
		onread: (id: string) => void;
	}
	let { piece, looking, pieces, me, disabled, onlook, onpick, onread }: Props = $props();

	const PLACES: readonly TakeTo[] = ['hand', 'table', ...PILE_PLACES];
	const seen = $derived(looking.seen);
	const bag = $derived(piece.shape === 'bag');
	/** Cards came into a pile that was empty, or what was seen isn't all there now. */
	const stale = $derived(!!looking.stale);
	/** The order can be asked for, as it is hidden otherwise. */
	const hidden = $derived(!bag && (looking.asked || seen?.order === false));

	let chosen = $state.raw<{ id: string; of: Looking['seen'] }>();
	// What is left has moved up once one is taken, so the next one is chosen anew.
	const card = $derived(
		chosen?.of === seen ? seen?.pieces.find(({ id }) => id === chosen?.id) : undefined
	);

	const label = (one: OwnPiece, at: number): string => {
		const name = pieceName(one);
		if (one.alike) return t('open-table.alike', { name, count: one.alike });
		return !bag && seen?.order ? t('open-table.cardAt', { name, at: at + 1 }) : name;
	};
	function can(to: TakeTo): boolean {
		if (!card || disabled || stale) return false;
		if (to === 'table') return bag || !!piece.use || piece.count > 1;
		if (!canHold(card.shape)) return false;
		if (to === 'hand') return (card.count ?? 1) === 1;
		if (to === piece.use?.as) return false;
		if (to === 'discard' || to === 'removed') return true;
		return !!deckFor({ shape: card.shape, member: me, from: piece }, pieces);
	}
	const how = $derived.by(() => {
		if (stale) return { icon: 'refresh' as const, text: t('open-table.changed') };
		if (bag) return { icon: 'show' as const, text: t('open-table.onlyYouSee') };
		return seen?.order === false
			? { icon: 'hide' as const, text: t('open-table.orderHidden') }
			: { icon: 'sort' as const, text: t('open-table.topFirst') };
	});
</script>

<div class="look" data-testid="open-table-look">
	<div class="how">
		<Icon name={how.icon} />
		<span>{how.text}</span>
		{#if stale}<Button variant="quiet" {disabled} onclick={() => onlook(looking.asked)}
				>{t('open-table.lookAgain')}</Button
			>
		{:else if hidden}<Button variant="quiet" {disabled} onclick={() => onlook(!looking.asked)}
				>{t(looking.asked ? 'open-table.hideOrder' : 'open-table.showOrder')}</Button
			>{/if}
	</div>
	{#if seen}
		<ul {@attach moreGlow}>
			{#each seen.pieces as one, at (one.id)}
				<li>
					<button
						type="button"
						data-shape={cornersOf(one)}
						style:aspect-ratio={ratioOf(one)}
						aria-pressed={card?.id === one.id}
						aria-label={label(one, at)}
						onclick={() => (chosen = { id: one.id, of: seen })}
						><PieceFace piece={one} />
						{#if one.alike}<span class="mark"><CountBadge count={one.alike} times /></span>
						{:else if !bag && seen.order}<span class="mark"><CountBadge count={at + 1} /></span
							>{/if}
					</button>
				</li>
			{/each}
		</ul>
	{:else}<div class="none">
			{#if !piece.count}<NoneState icon="deal" text={t('open-table.pileEmpty')} fill />{/if}
		</div>{/if}
	<MoveTo places={PLACES} {can} onmove={(to) => card && onpick(Number(card.id), to)}
		>{#snippet end()}<IconButton
				icon="search"
				label={t('open-table.readIt')}
				disabled={!card || !canRead(card)}
				onclick={() => card && onread(card.id)}
			/>{/snippet}</MoveTo
	>
</div>

<style>
	.look {
		display: flex;
		flex-direction: column;
		flex: 1;
		gap: var(--space-3);
		min-height: 0;
	}
	.how {
		display: flex;
		flex: none;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--tap-target);
		color: var(--on-surface-muted);
	}
	.how span {
		flex: 1;
	}
	ul,
	.none {
		flex: 1;
		/* A row of cards, however short the screen. */
		min-height: 10rem;
	}
	.none {
		display: grid;
	}
	ul {
		display: grid;
		/* Two across in the sidebar, three in a phone's sheet. */
		grid-template-columns: repeat(auto-fill, minmax(6.4rem, 1fr));
		align-content: start;
		align-items: center;
		gap: var(--space-3);
		margin: 0;
		/* Room for the ring round the chosen one. */
		padding: var(--space-1);
		overflow-y: auto;
		list-style: none;
	}
	li {
		container-type: inline-size;
	}
	button {
		--piece-width: 100cqw;
		position: relative;
		display: block;
		width: 100%;
		min-height: 0;
		padding: 0;
		border: 0;
		border-radius: calc(var(--piece-width) * 0.08);
		background: none;
		font: inherit;
	}
	button[data-shape='token'] {
		border-radius: 50%;
	}
	button[aria-pressed='true'] {
		outline: calc(0.3 * var(--u)) solid var(--accent);
	}
	.mark {
		position: absolute;
		right: -0.2rem;
		bottom: -0.2rem;
	}
</style>
