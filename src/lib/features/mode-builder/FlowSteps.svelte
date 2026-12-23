<script lang="ts">
	import { nightTextSegmentsFor } from '#lib/core/rules/night/night-text.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import NightTextPiece from '#lib/features/reference/NightTextPiece.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Tabs from '#lib/ui/primitives/Tabs.svelte';
	import type { FlowPage, SubStep } from './flow-pages.ts';

	/**
	 * What happens in one step of How it plays: a card for each thing, joined by arrows when they
	 * follow each other, with the way back from a question to the card it returns to; or a night's
	 * order, first and later nights apart. Tapping a card goes to where it is set.
	 */
	interface Props {
		page: FlowPage;
		onPick: (path: string) => void;
		places: ReadonlySet<string>;
		changed?: ReadonlySet<string>;
		failed?: ReadonlySet<string>;
	}
	let { page, onPick, places, changed, failed }: Props = $props();

	let chosen = $state<'first' | 'other'>('first');
	const steps = $derived(page.nights?.find((n) => n.id === chosen)?.steps ?? page.steps);
	const ask = $derived(steps.findIndex((s) => s.ask));
	const back = $derived(ask < 0 ? -1 : steps.findIndex((s) => s.id === steps[ask].ask?.back));
	/** The steps before the ones a question goes back over, those, and the steps after. */
	const runs = $derived(
		back < 0
			? [{ loop: false, steps }]
			: [
					{ loop: false, steps: steps.slice(0, back) },
					{ loop: true, steps: steps.slice(back, ask + 1) },
					{ loop: false, steps: steps.slice(ask + 1) }
				].filter((run) => run.steps.length)
	);
	/** The game part a card is set in, as How it plays marks them. */
	const partOf = (step: SubStep) => step.path.replace(/^game\./, '');
	const answer = (yes: boolean) => (yes ? t('modes.yes') : t('modes.no'));
</script>

{#snippet card(step: SubStep)}
	{@const goes = places.has(step.path)}
	{#if step.ask}
		<button
			type="button"
			class="decision"
			disabled={!goes}
			data-testid="flow-step-{step.id}"
			onclick={() => onPick(step.path)}>{step.title}</button
		>
	{:else}
		<div
			class="node"
			class:goes
			data-testid="flow-step-{step.id}"
			data-changed={changed?.has(partOf(step)) || undefined}
			data-failed={failed?.has(partOf(step)) || undefined}
		>
			<span class="mark">
				{#if step.character}<CharacterPiece template="icon" character={step.character} />
				{:else if step.icon}<Icon name={step.icon} />{/if}
			</span>
			{#if goes}
				<button type="button" class="title" onclick={() => onPick(step.path)}>{step.title}</button>
			{:else}<span class="title">{step.title}</span>{/if}
			{#if step.line}<span class="line">{step.line}</span>{/if}
			{#if step.night}
				<span class="line night"
					>{#each nightTextSegmentsFor(step.character, step.night.text, step.night.which) as s, i (i)}{#if s.kind === 'text'}{s.text}{:else}<NightTextPiece
								segment={s}
								character={step.character}
							/>{/if}{/each}</span
				>
			{/if}
			{#if step.rows}
				<dl class="rows">
					{#each step.rows as row (row.label)}
						<div class="row">
							<dt>{row.label}</dt>
							<dd>{row.value}</dd>
						</div>
					{/each}
				</dl>
			{/if}
			{#if step.faces}
				<span class="faces">
					{#if step.faces.label}<span class="label">{step.faces.label}</span>{/if}
					<span class="cast">
						{#each step.faces.cast as character (character.id)}
							<span class="face"><CharacterPiece template="icon" {character} /></span>
						{/each}
					</span>
				</span>
			{/if}
		</div>
	{/if}
{/snippet}

{#if page.nights}
	<Tabs
		segmented
		label={t('game-flow.nights')}
		bind:value={chosen}
		tabs={page.nights.map((n) => ({ value: n.id, label: n.label }))}
	/>
{/if}
<div class="flow {page.layout}" class:looped={back >= 0}>
	{#each runs as run, r (r)}
		<div class="run">
			{#each run.steps as step, i (step.id)}
				{#if page.layout === 'steps' && r + i > 0}
					<span class="down" aria-hidden="true"
						>{#if i === 0 && runs[r - 1]?.loop}<span>{answer(steps[ask].ask?.loop === 'no')}</span
							>{/if}</span
					>
				{/if}
				{@render card(step)}
			{/each}
			{#if run.loop}
				<span class="back" class:first={r === 0} aria-hidden="true"
					><span>{answer(steps[ask].ask?.loop === 'yes')}</span></span
				>
			{/if}
		</div>
	{/each}
</div>

<style>
	.flow,
	.run {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
	}
	.run {
		position: relative;
	}
	.list .run {
		gap: var(--space-2);
	}
	/* Room for the way back, on the left. */
	.looped {
		padding-inline-start: 1.6rem;
	}
	.order .run {
		overflow: hidden;
		border: 1px solid var(--border); /* px-ok: hairline */
		border-radius: var(--radius-sm);
	}
	.order .node {
		border-width: 0 0 1px; /* px-ok: hairline */
		border-radius: 0;
	}
	.order .node:last-child {
		border-bottom: 0;
	}
	.node {
		position: relative;
		display: grid;
		grid-template-columns: 1.8rem minmax(0, 1fr);
		align-items: center;
		column-gap: var(--space-2);
		row-gap: var(--space-1);
		min-height: var(--tap-target);
		padding: var(--space-2);
		border: 1px solid var(--border); /* px-ok: hairline */
		border-radius: var(--radius-sm);
		background: var(--surface-raised);
	}
	.node[data-changed] {
		border-color: var(--accent);
	}
	.node[data-failed] {
		border-color: var(--danger-edge);
		box-shadow: inset 0 0 0 0.15rem var(--danger-edge);
	}
	.mark,
	.face {
		display: inline-grid;
		place-items: center;
		width: 1.8rem;
		height: 1.8rem;
		font-size: 1.6rem;
	}
	.mark > :global(svg) {
		font-size: 1.4rem;
	}
	.title {
		/* The card is its tap target (::after). */
		min-height: 0;
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		font-weight: 700;
		text-align: start;
	}
	button.title {
		cursor: pointer;
	}
	/* The whole card is its title's button; a character named in its text keeps its own tap. */
	button.title::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: var(--radius-sm);
	}
	button.title:focus-visible {
		outline: none;
	}
	button.title:focus-visible::after {
		outline: 0.15rem solid var(--accent);
		outline-offset: -0.15rem;
	}
	.line,
	.rows,
	.faces {
		grid-column: 2;
		margin: 0;
		font-size: 0.85rem;
	}
	.line,
	.label,
	dt {
		color: var(--on-surface-muted);
	}
	.night {
		font-family: var(--font-ability);
	}
	.night :global(button) {
		position: relative;
		z-index: var(--z-above);
	}
	.rows {
		display: grid;
		gap: 0.2rem;
	}
	.row {
		display: flex;
		justify-content: space-between;
		gap: var(--space-2);
	}
	dd {
		margin: 0;
		font-weight: 600;
		text-align: end;
	}
	.faces {
		display: grid;
		gap: 0.15rem;
	}
	.cast {
		display: flex;
		flex-wrap: wrap;
		gap: 0.15rem;
	}
	/* An arrow down to the next card. */
	.down {
		position: relative;
		justify-self: center;
		width: 0;
		height: var(--space-3);
		border-inline-start: 0.12rem solid var(--on-surface-muted);
	}
	.down:has(span) {
		height: calc(var(--space-3) * 2);
	}
	.down span {
		position: absolute;
		top: 50%;
		inset-inline-start: var(--space-1);
		transform: translateY(-50%);
		color: var(--on-surface-muted);
		font-size: 0.8rem;
	}
	.down::after {
		content: '';
		position: absolute;
		inset-inline-start: -0.4rem;
		bottom: 0;
		border: 0.35rem solid transparent;
		border-top: 0.45rem solid var(--on-surface-muted);
		border-bottom: 0;
	}
	.decision {
		display: grid;
		place-items: center;
		width: 100%;
		height: 4.6rem;
		padding: 0 var(--space-6);
		border: 0;
		clip-path: polygon(50% 0, 100% 50%, 50% 100%, 0 50%);
		background: var(--accent);
		color: var(--on-accent);
		font: inherit;
		font-size: 0.85rem;
		font-weight: 700;
		cursor: pointer;
	}
	.decision:disabled {
		cursor: default;
	}
	/* From the question's left point, half its height above the end, up to the card it goes back to. */
	.back {
		position: absolute;
		inset-inline-start: -1.2rem;
		top: calc(var(--space-3) + 1.6rem);
		bottom: 2.25rem;
		width: 1.2rem;
		border: 0.12rem solid var(--on-surface-muted);
		border-inline-end: 0;
		border-radius: var(--radius-sm) 0 0 var(--radius-sm);
	}
	.back.first {
		top: 1.6rem;
	}
	.back::after {
		content: '';
		position: absolute;
		inset-inline-end: -0.1rem;
		top: -0.4rem;
		border: 0.35rem solid transparent;
		border-inline-start: 0.45rem solid var(--on-surface-muted);
		border-inline-end: 0;
	}
	.back span {
		position: absolute;
		top: 50%;
		inset-inline-start: 0;
		transform: translate(-50%, -50%) rotate(-90deg);
		padding: 0 var(--space-1);
		background: var(--surface);
		color: var(--on-surface-muted);
		font-size: 0.8rem;
	}
</style>
