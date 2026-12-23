<script lang="ts">
	import { nightOrderLabel } from '#lib/features/reference/game-words.svelte.ts';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { MARKER_TEXT, isNightMarker } from '#lib/core/rules/night/night-order.ts';
	import NightText from '#lib/features/reference/NightText.svelte';
	import StepPiece from '#lib/features/grimoire/night/StepPiece.svelte';
	import SectionStack from '#lib/ui/layout/SectionStack.svelte';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import type { PlayerNight } from './player-script.ts';

	interface Props {
		nights: readonly PlayerNight[];
		/** Plain headings, for print; on screen each night closes from its header. */
		flat?: boolean;
		/** Where each night's open or closed state is kept on the device. */
		storageKey?: string;
		/** The names alone, without their night text. */
		names?: boolean;
	}

	let { nights, flat = false, storageKey = 'play:night', names = false }: Props = $props();
</script>

<!-- Who wakes, in order, with TPI's night text (Trevor, 2026-10-15). On screen the nights stack
     as the Script tab's sections do, one line between them (Trevor, 2026-10-27). -->
{#snippet nightList()}
	{#each nights as n (n.night)}
		{@const title = nightOrderLabel(n.night)}
		{#snippet list()}
			<ol>
				{#each n.entries as entry, i (i)}
					{#snippet why()}<span class="why">{entry.out}</span>{/snippet}
					<!-- Each step as the character row, its night text where the ability goes, and
					     Dusk, Dawn and the info steps the same row with their picture; no numbers
					     (Trevor, 2026-11-05: "just don't include numbers"). -->
					<li
						data-step={entry.kind === 'marker' ? entry.id : entry.character.id}
						data-place="{n.night}:{entry.kind === 'marker' ? entry.id : entry.character.id}"
						class:out={entry.out}
					>
						{#if entry.kind === 'marker'}
							{@const said =
								entry.text ??
								(isNightMarker(entry.id) ? MARKER_TEXT[entry.id][n.night] : undefined)}
							<StepPiece
								step={{ id: entry.id, kind: 'marker', title: entry.title, team: entry.team }}
								template={said && !names ? 'row' : 'name'}
								tags={entry.out ? why : undefined}
								info
							>
								{#snippet abilityText()}{said}{/snippet}
							</StepPiece>
						{:else}
							{@const c = entry.character}
							<StepPiece
								step={{ id: c.id, kind: 'character', character: c }}
								template={names ? 'name' : 'row'}
								info
								tags={entry.out ? why : undefined}
							>
								{#snippet abilityText()}{#if entry.text}<NightText
											text={entry.text}
											character={c}
											night={n.night}
										/>{:else}<NoneState inline />{/if}{/snippet}
							</StepPiece>
						{/if}
					</li>
				{/each}
			</ol>
		{/snippet}
		<!-- Each night closes from its header on screen, remembered here (Trevor, 2026-10-19), a
		     filled band like the Script sheet's Players (Trevor, 2026-11-16). -->
		<section data-night={n.night}>
			{#if flat}
				<h2>{title}</h2>
				{@render list()}
			{:else}
				<Collapsible
					{title}
					storageKey="{storageKey}-{n.night}"
					count={n.entries.filter((e) => e.kind === 'character' && !e.out).length}
					>{@render list()}</Collapsible
				>
			{/if}
		</section>
	{/each}
{/snippet}
{#if flat}<div class="nights">{@render nightList()}</div>{:else}<SectionStack
		>{@render nightList()}</SectionStack
	>{/if}

<style>
	.nights {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, calc(16 * var(--u))), 1fr));
		gap: var(--space-4);
		align-items: start;
	}
	h2 {
		margin: 0 0 var(--space-2);
		font-size: 1.1rem;
		color: var(--heading);
		border-bottom: 1px solid var(--border);
		padding-bottom: var(--space-1);
	}
	ol {
		display: grid;
		gap: calc(0.125 * var(--u));
		margin: 0;
		padding: 0;
		list-style: none;
	}
	ol {
		gap: 0;
	}
	.out {
		opacity: 0.55;
	}
	.why {
		font-size: 0.8em;
		font-weight: var(--text-weight);
		font-style: italic;
	}
	/* A clear line between steps (Trevor, 2026-10-19), with room above and below it. */
	li {
		padding-block: var(--space-2);
	}
	li + li {
		border-top: 1px solid var(--border);
	}
</style>
