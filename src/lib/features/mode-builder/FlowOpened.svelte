<script lang="ts">
	import { tick, type Snippet } from 'svelte';
	import FlowPages from './FlowPages.svelte';
	import type { FlowNote } from './flow-notes.ts';
	import type { FlowPage } from './flow-pages.ts';

	/**
	 * How it plays for any kind of game: its chart, or the page of the step opened from it. Back
	 * returns to that step on the chart.
	 */
	interface Props {
		pages: readonly FlowPage[];
		/** The step whose page is open; none, or one this game doesn't have, the chart. */
		open?: string;
		players?: { min: number; max: number; shown: number; onchange: (players: number) => void };
		/** Goes to an editor section (`game.day`, `scripts`). */
		onPick: (path: string) => void;
		/** The editor's sections. */
		places: ReadonlySet<string>;
		/** What the tried modes and rules change, by step. */
		notes?: Readonly<Record<string, FlowNote>>;
		changed?: ReadonlySet<string>;
		failed?: ReadonlySet<string>;
		/** The chart (`FlowChart.svelte`), given what opens a step. */
		chart: Snippet<[(id: string) => void]>;
	}
	let {
		pages,
		open = $bindable(),
		players,
		onPick,
		places,
		notes = {},
		changed,
		failed,
		chart
	}: Props = $props();

	const page = $derived(pages.find((p) => p.id === open));
	let root = $state<HTMLElement>();

	async function show(id: string | undefined) {
		const from = open;
		open = id;
		if (id || !from) return;
		await tick();
		const step = root?.querySelector<HTMLElement>(`[data-step="${CSS.escape(from)}"]`);
		step?.focus({ preventScroll: true });
		step?.scrollIntoView({ block: 'nearest' });
	}
</script>

{#if page}
	<FlowPages
		{pages}
		{page}
		onOpen={show}
		{players}
		{onPick}
		{places}
		note={notes[page.id]}
		{changed}
		{failed}
	/>
{:else}
	<div bind:this={root}>{@render chart(show)}</div>
{/if}
