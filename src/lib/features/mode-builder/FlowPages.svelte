<script lang="ts">
	import { tick } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import Tabs from '#lib/ui/primitives/Tabs.svelte';
	import FlowSteps from './FlowSteps.svelte';
	import type { FlowNote } from './flow-notes.ts';
	import type { FlowPage } from './flow-pages.ts';

	/**
	 * One step of How it plays, opened on its own page (Trevor picked A, 2026-12-23): Back to the
	 * chart, the player count it is worked out for, icons to move between the steps (every one alike, so they stay put), what happens
	 * in this one, and the step after it. It draws any kind of game's pages.
	 */
	interface Props {
		pages: readonly FlowPage[];
		/** The page shown. */
		page: FlowPage;
		/** Moves to another step's page, or back to the chart. */
		onOpen: (id: string | undefined) => void;
		players?: { min: number; max: number; shown: number; onchange: (players: number) => void };
		/** Goes to an editor section. */
		onPick: (path: string) => void;
		/** The editor's sections: a detail set in one it lacks is not a button. */
		places: ReadonlySet<string>;
		/** What the tried modes and rules change in this step. */
		note?: FlowNote;
		changed?: ReadonlySet<string>;
		failed?: ReadonlySet<string>;
	}
	let { pages, page, onOpen, players, onPick, places, note, changed, failed }: Props = $props();

	const next = $derived(pages[pages.findIndex((p) => p.id === page.id) + 1]);
	let root = $state<HTMLElement>();

	/** Opened from the chart or by Next: its top is shown, and read out. */
	const arrive = (el: HTMLElement) => {
		el.focus({ preventScroll: true });
		el.querySelector('header')?.scrollIntoView({ block: 'nearest' });
	};
	async function goOn(id: string) {
		onOpen(id);
		await tick();
		if (root) arrive(root);
	}
</script>

<section
	class="opened"
	aria-labelledby="flow-page-title"
	tabindex="-1"
	data-testid="flow-page"
	data-page={page.id}
	bind:this={root}
	{@attach arrive}
>
	<header>
		<Button
			variant="quiet"
			icon="back"
			data-testid="flow-page-back"
			onclick={() => onOpen(undefined)}
		>
			{t('game-flow.back')}
		</Button>
		{#if players}
			<div class="players">
				<NumberSelect
					label={t('modes.designer.players')}
					hideLabel
					min={players.min}
					max={players.max}
					value={players.shown}
					format={(n) => t('modes.designer.playerCount', { count: n })}
					onchange={players.onchange}
				/>
			</div>
		{/if}
	</header>
	<Tabs
		label={t('game-flow.steps')}
		dense
		bind:value={() => page.id, (id) => onOpen(id)}
		tabs={pages.map((p) => ({
			value: p.id,
			label: p.title,
			icon: p.icon,
			iconOnly: true
		}))}
	/>
	<h2 id="flow-page-title">{page.title}</h2>
	{#if note}
		<p class="note" data-warn={note.warn || undefined} data-testid="flow-page-note">
			<Icon name={note.warn ? 'warning' : 'fabled'} />
			<span>{t('modes.designer.trying')}: <b>{note.text}</b></span>
		</p>
	{/if}
	{#key page.id}
		<FlowSteps {page} {onPick} {places} {changed} {failed} />
	{/key}
	{#if next}
		<button type="button" class="next" data-testid="flow-page-next" onclick={() => goOn(next.id)}>
			<Icon name={next.icon} />
			<span>{t('game-flow.next')} <b>{next.title}</b></span>
			<Icon name="forward" />
		</button>
	{/if}
</section>

<style>
	.opened {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-3);
		align-content: start;
		outline: none;
	}
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		scroll-margin-top: calc(var(--app-top, 0rem) + var(--space-3));
	}
	header :global(button) {
		white-space: nowrap;
	}
	h2 {
		margin: 0;
		font-size: 1.2rem;
	}
	.players {
		min-width: 7.5rem;
	}
	.note {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0;
		overflow-wrap: anywhere;
	}
	.note[data-warn] {
		color: var(--evil-text);
	}
	.next {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--tap-target);
		padding: var(--space-2);
		border: 1px solid var(--accent-edge); /* px-ok: hairline */
		border-radius: var(--radius-sm);
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
</style>
