<script lang="ts">
	import type { ReadGroup } from '#lib/core/open-table/readable.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import CardButton from './CardButton.svelte';
	import PieceFace from './PieceFace.svelte';
	import { ratioOf, tableRoomOf } from './piece-look.ts';
	import { pieceName } from './piece-words.ts';
	import { reportPicture } from './report-picture.ts';

	/**
	 * One card at reading size, with what its maker wrote about it, and the rest this person may
	 * see to go through (Trevor, 2027-01-01: "inspect and learn more about all cards that a player
	 * can have access to"). It closes by itself when that card is turned face down or leaves.
	 */
	interface Props {
		groups: readonly ReadGroup[];
		/** The card's id; none while closed. */
		reading: string | undefined;
	}
	let { groups, reading = $bindable() }: Props = $props();
	const roomCode = tableRoomOf();

	const all = $derived(groups.flatMap(({ name, cards }) => cards.map((card) => ({ name, card }))));
	const at = $derived(all.findIndex(({ card }) => card.id === reading));
	// Of a pile only the card on top is meant.
	const now = $derived(all[at] && { ...all[at], card: { ...all[at].card, count: 1 } });
	// Else it would open again by itself once that card can be seen again.
	$effect(() => {
		if (reading !== undefined && !now) show(undefined);
	});
	/** The words keep their place on a card with none, so going on never moves the picture. */
	const noted = $derived(all.some(({ card }) => card.face.about));
	let turned = $state(false);
	function show(id: string | undefined) {
		reading = id;
		turned = false;
	}
	const go = (by: number) => show(all[(at + by + all.length) % all.length]?.card.id);
	function keydown(event: KeyboardEvent) {
		if (!now || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
		event.preventDefault();
		go(event.key === 'ArrowLeft' ? -1 : 1);
	}
	const ratio = $derived(now ? ratioOf(now.card) : 1);
	const inView = (card: HTMLElement) => card.scrollIntoView({ inline: 'center', block: 'nearest' });
</script>

<svelte:window onkeydown={keydown} />
<Dialog
	bind:open={() => !!now, (open) => !open && show(undefined)}
	title={now ? pieceName(now.card) : ''}
	description={now?.name}
	size="full"
	scroll={false}
>
	{#snippet headActions()}
		<IconButton
			icon="rotateClockwise"
			label={t('open-table.rotate')}
			onclick={() => (turned = !turned)}
		/>
		<IconButton
			icon="report"
			label={t('reports.content')}
			disabled={!now?.card.face.picture}
			onclick={() => now && reportPicture(roomCode(), now.card)}
		/>
	{/snippet}
	{#if now}
		<div class="reader" data-testid="card-reader">
			<div class="middle" class:noted>
				<IconButton
					icon="back"
					label={t('open-table.cardBefore')}
					disabled={all.length < 2}
					onclick={() => go(-1)}
				/>
				<div class="stage">
					<div
						class="big"
						style:--ratio={turned ? 1 / ratio : ratio}
						data-turned={turned || undefined}
					>
						<span style:--piece-width={turned ? '100cqh' : '100cqw'} style:aspect-ratio={ratio}
							><PieceFace piece={now.card} /></span
						>
					</div>
				</div>
				{#if noted}<div class="words" {@attach moreGlow}>
						{#if now.card.face.about}<p class="about">{now.card.face.about}</p>{/if}
					</div>{/if}
				<span class="on"
					><IconButton
						icon="forward"
						label={t('open-table.cardAfter')}
						disabled={all.length < 2}
						onclick={() => go(1)}
					/></span
				>
			</div>
			<div class="strip" {@attach moreGlow}>
				{#each groups.filter(({ cards }) => cards.length) as group, at (at)}
					<section>
						<h3>{group.name} <CountBadge count={group.cards.length} /></h3>
						<div class="row">
							{#each group.cards as card (card.id)}
								<CardButton
									{card}
									chosen={card.id === reading}
									attach={card.id === reading ? inView : undefined}
									onclick={() => show(card.id)}
								/>
							{/each}
						</div>
					</section>
				{/each}
			</div>
		</div>
	{/if}
</Dialog>

<style>
	.reader {
		display: grid;
		grid-template-rows: minmax(0, 1fr) auto;
		gap: var(--space-3);
		height: 100%;
		min-height: 0;
	}
	.middle {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-3);
		min-height: 0;
	}
	.middle.noted {
		grid-template-columns: auto minmax(0, 3fr) minmax(0, 2fr) auto;
		column-gap: var(--space-4);
	}
	.noted .stage {
		justify-items: end;
	}
	.stage {
		container-type: size;
		display: grid;
		place-items: center;
		height: 100%;
		min-height: 0;
	}
	.big {
		container-type: size;
		width: min(100cqw, 100cqh * var(--ratio));
		aspect-ratio: var(--ratio);
		display: grid;
		place-items: center;
	}
	.big > span {
		display: block;
		width: var(--piece-width);
	}
	.big[data-turned] > span {
		rotate: 90deg;
	}
	.words {
		display: grid;
		gap: var(--space-2);
		max-height: 100%;
		overflow-y: auto;
	}
	p,
	h3 {
		margin: 0;
	}
	.about {
		white-space: pre-line;
		font-size: 1.1rem;
		overflow-wrap: anywhere;
	}
	.strip {
		display: flex;
		gap: var(--space-4);
		padding-top: var(--space-3);
		border-top: var(--border-width) solid var(--border);
		overflow-x: auto;
		scrollbar-width: none;
	}
	section {
		flex: none;
		display: grid;
		gap: var(--space-2);
	}
	h3 {
		position: sticky;
		left: 0;
		width: max-content;
		font-size: 0.9rem;
	}
	.row {
		display: flex;
		gap: var(--space-2);
		padding: var(--space-1);
	}
	.row > :global(*) {
		--piece-width: calc(5rem * var(--ratio));
	}
	@media (max-width: 40rem) {
		.middle.noted {
			grid-template-columns: auto minmax(0, 1fr) auto;
			grid-template-rows: minmax(0, 1fr) auto;
			gap: var(--space-2);
		}
		.words {
			grid-area: 2 / 1 / auto / -1;
			max-height: 22dvh;
		}
		.noted .stage {
			justify-items: center;
		}
		.on {
			grid-area: 1 / 3;
		}
	}
</style>
