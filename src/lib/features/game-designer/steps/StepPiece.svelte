<script lang="ts">
	import { tick, type Snippet } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import NarratorPart from '../NarratorPart.svelte';
	import ChoicesPart from '../ChoicesPart.svelte';
	import StatsPart from '../StatsPart.svelte';
	import BuilderPart from '../BuilderPart.svelte';
	import BoardDealing from '../dealing/BoardDealing.svelte';
	import type { PieceProps } from '../designer-pieces.ts';
	import { CHOICES, addCard, cardAbout, cardLabel, isShown, STATS, stepAt, WINS } from './steps.ts';
	import WinsCard from './WinsCard.svelte';

	/**
	 * One step of the game (Trevor picked A, 2026-12-24: "only what the game uses"): what it is
	 * about, a card for each of its rules in use, and the rest in a list to add from. In a mode or
	 * rule a step with none plays as its game does, and says so.
	 */
	let { designer, section, onJump }: PieceProps = $props();

	const step = $derived(stepAt(section.id)!);
	const cards = $derived<readonly string[]>(step.cards);
	const shown = $derived(cards.filter((card) => isShown(designer, card)));
	const rest = $derived(cards.filter((card) => !isShown(designer, card)));
	const own = $derived(designer.kind === 'game');
	const name = $derived(t(`modes.step.${step.id}`));
	const game = $derived(designer.baseGame?.name);
	const line = $derived(
		own || shown.length || !game
			? t(`modes.stepAbout.${step.id}`)
			: t('modes.designer.sameAs', { game })
	);

	/** The parts drawn by hand, in place of the fields the format guide gives. */
	const DRAWN: Record<string, Snippet<[unknown]> | undefined> = {
		'game.setup': dealing,
		[STATS]: stats,
		[CHOICES]: choices
	};

	/** None left is left out of the file, but for a game that has some of its own to take away. */
	function setList(part: 'playerStats' | 'secretChoices', next: readonly unknown[]) {
		const own = designer.baseGame?.parts[part] as readonly unknown[] | undefined;
		designer.setGamePart(part, next.length || own?.length ? next : undefined);
	}

	let open = $state(false);
	async function add(card: string) {
		open = false;
		addCard(designer, card);
		await tick();
		onJump(card);
	}
</script>

{#snippet dealing(value: unknown)}
	<BoardDealing {designer} {value} onChange={(v) => designer.setGamePart('setup', v)} />
{/snippet}

{#snippet stats(value: unknown)}
	<StatsPart {value} onChange={(next) => setList('playerStats', next)} />
{/snippet}

{#snippet choices(value: unknown)}
	<ChoicesPart {value} onChange={(next) => setList('secretChoices', next)} />
{/snippet}

<header class="step" data-testid="designer-step">
	<span class="icon"><Icon name={step.icon} /></span>
	<div class="words">
		<h2>{name}</h2>
		<p>{line}</p>
	</div>
	<Button
		variant="field"
		icon={own ? 'add' : 'edit'}
		disabled={rest.length === 0}
		aria-label={t(own ? 'modes.designer.addTo' : 'modes.designer.changeIn', { step: name })}
		onclick={() => (open = true)}
	>
		{t(own ? 'modes.designer.add' : 'modes.designer.change')}
	</Button>
</header>
{#each shown as card (card)}
	{#if card === WINS}
		<WinsCard {designer} />
	{:else if card === 'game.narrator'}
		<NarratorPart {designer} />
	{:else}
		<BuilderPart {designer} {card} settings={DRAWN[card]} />
	{/if}
{/each}

<Dialog
	bind:open
	title={t(own ? 'modes.designer.addTo' : 'modes.designer.changeIn', { step: name })}
>
	<ul class="rest" data-testid="step-cards">
		{#each rest as card (card)}
			<li>
				<button type="button" onclick={() => add(card)}>
					<Icon name={own ? 'add' : 'edit'} />
					<span>
						<strong>{cardLabel(card)}</strong>
						<span class="about">
							{cardAbout(card)}
						</span>
					</span>
				</button>
			</li>
		{/each}
	</ul>
</Dialog>

<style>
	.step {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-4) var(--space-3) var(--space-3);
		border-bottom: var(--card-border);
	}
	.icon {
		display: grid;
		flex: none;
		color: var(--accent);
		font-size: 1.6rem;
	}
	.words {
		flex: 1;
		min-width: 0;
	}
	h2 {
		margin: 0;
		font-size: 1.25rem;
	}
	p {
		margin: 0;
		color: var(--on-surface-muted);
	}
	.rest {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.rest li + li {
		border-top: var(--card-border);
	}
	.rest button {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		width: 100%;
		min-height: var(--tap-target);
		padding: var(--space-2) var(--space-1);
		border: 0;
		border-radius: var(--radius-sm);
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	.rest button:hover {
		background: var(--surface-hover);
	}
	.rest button > :global(svg) {
		flex: none;
		color: var(--accent);
	}
	.rest button > span {
		display: grid;
		min-width: 0;
	}
	.about {
		color: var(--on-surface-muted);
	}
</style>
