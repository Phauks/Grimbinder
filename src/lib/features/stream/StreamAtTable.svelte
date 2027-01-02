<script lang="ts">
	import type { StreamedTable } from '#lib/core/stream/stream-table.ts';
	import type { ShownStream } from '#lib/core/stream/stream-view.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import ChatShare from './ChatShare.svelte';
	import StreamFace from './StreamFace.svelte';
	import StreamTable from './StreamTable.svelte';
	import type { Shown } from './stream-people.ts';

	/**
	 * A game on the open table (plan M227): the table, with everyone's face either side of it, or
	 * with the streamer's "Faces in rows" a larger table and the faces in one column beside it. Under
	 * a name is how many cards that person holds, never which.
	 */
	interface Props {
		view: ShownStream;
		table?: StreamedTable;
		seats: readonly Shown[];
		speaking: readonly string[];
		code: string;
	}
	let { view, table, seats, speaking, code }: Props = $props();

	const beside = $derived(view.layout === 'rows');
	const half = $derived(Math.ceil(seats.length / 2));
	const sides = $derived(beside ? [seats] : [seats.slice(0, half), seats.slice(half)]);
	/** As many as fit with their name under their face; more have it beside a smaller one. */
	const STACKED = 4;
	const most = $derived(Math.max(...sides.map((side) => side.length), 1));
	const stacked = $derived(!beside && most <= STACKED);
	/** What is under the line over the table, in hundredths of the page's width. */
	const ROOM = 46;
	const size = $derived(
		stacked ? Math.min(9, ROOM / most - 5.6) : Math.min(7.6, ROOM / most - 0.8)
	);
	const heard = $derived(new Set(speaking));
</script>

<div class="at-table" class:beside class:stacked style:--size={size} data-testid="stream-at-table">
	<div class="table">
		{#if table}<StreamTable {table} {code} />{/if}
	</div>
	{#each sides as side, i (i)}
		<div class="side">
			{#each side as one (one.key)}
				{@const cards = table?.hands[one.key]}
				<div class="person" data-testid="stream-seat">
					<span
						class="disc"
						data-speaking={(one.speaker !== undefined && heard.has(one.speaker)) || undefined}
						><StreamFace face={one} /></span
					>
					<span class="who">
						<span class="name">{one.name}</span>
						<span class="facts">
							{#if cards}<span
									class="cards"
									aria-label={t('stream.page.cards', { count: cards })}
									data-testid="stream-cards"><Icon name="deck" />{cards}</span
								>{/if}
							<ChatShare chat={view.chat} seatId={one.key} />
						</span>
					</span>
				</div>
			{/each}
		</div>
	{/each}
</div>

<style>
	.at-table {
		position: absolute;
		inset: calc(7.8 * var(--v)) calc(1.6 * var(--v)) calc(1.6 * var(--v));
		display: grid;
		grid-template-columns: calc(13 * var(--v)) minmax(0, 1fr) calc(13 * var(--v));
		gap: calc(1.4 * var(--v));
	}
	.beside {
		grid-template-columns: minmax(0, 1fr) calc(18 * var(--v));
	}
	.table {
		grid-row: 1;
		grid-column: 2;
		min-block-size: 0;
	}
	.beside > .table {
		grid-column: 1;
	}
	.side {
		grid-row: 1;
		display: grid;
		align-content: space-evenly;
		min-block-size: 0;
	}
	.person {
		display: flex;
		align-items: center;
		gap: calc(0.9 * var(--v));
		min-inline-size: 0;
	}
	.stacked .person {
		flex-direction: column;
		gap: calc(0.3 * var(--v));
	}
	.disc {
		flex: none;
		display: block;
		inline-size: calc(var(--size) * var(--v));
		block-size: calc(var(--size) * var(--v));
		border-radius: 50%;
	}
	.disc :global(.plain) {
		font-size: calc(var(--size) * 0.45 * var(--v));
	}
	.disc[data-speaking] {
		box-shadow: 0 0 0 calc(0.42 * var(--v)) var(--call-speaking);
	}
	.who {
		display: grid;
		min-inline-size: 0;
		max-inline-size: 100%;
		line-height: calc(1.3 * var(--line-spacing));
	}
	.stacked .who {
		justify-items: center;
	}
	.name {
		overflow: hidden;
		max-inline-size: 100%;
		font-family: var(--font-player);
		font-weight: 600;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	/* Its room is kept, so a first card or guess moves nobody. */
	.facts {
		display: flex;
		align-items: center;
		gap: calc(0.8 * var(--v));
		min-block-size: calc(2 * var(--v));
		font-size: calc(1.25 * var(--v));
	}
	.cards {
		display: inline-flex;
		align-items: center;
		gap: 0.25em;
		color: var(--on-surface-muted);
		font-variant-numeric: tabular-nums;
	}
</style>
