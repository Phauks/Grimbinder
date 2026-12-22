<script lang="ts">
	import { alignmentLabel, typeLabel } from '#lib/features/reference/game-words.svelte.ts';
	import SeatBadge from '#lib/features/board/SeatBadge.svelte';
	import type { CharacterId } from '#lib/core/data/index.ts';
	import { trueCharacter, type SeatId } from '#lib/core/model/index.ts';
	import type { AnswerValue, Why } from '#lib/core/rules/night/info/reliability.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import type { Grimoire } from '#lib/features/grimoire/grimoire.svelte.ts';
	import { answerValueText } from './night-steps.ts';
	import CharacterSet from '#lib/features/grimoire/seats/CharacterSet.svelte';

	/**
	 * The logic behind a night suggestion (Trevor, 2026-10-17: "show the logic"): the players
	 * it is worked out from and what it becomes if one registers otherwise. Beside the
	 * information in the opened step; its reliability is already in the flags above it.
	 */
	interface Props {
		grimoire: Grimoire;
		why: Why;
	}

	let { grimoire, why }: Props = $props();

	const game = $derived(grimoire.game);
	const characters = $derived(grimoire.open.characters);
</script>

<!-- A player as the badge with its player: their true character and name (Trevor, 2026-10-17;
     one piece, 2026-11-02). -->
{#snippet player(
	seatId: SeatId,
	characterId: CharacterId | undefined = trueCharacter(game, seatId, characters)
)}<span class="player"><SeatBadge {game} {characters} {seatId} {characterId} /></span>{/snippet}

{#snippet value(v: AnswerValue)}{#if v.kind === 'character'}<CharacterPiece
			template="badge"
			characterId={v.value}
			character={characters.get(v.value)}
		/>{:else if v.kind === 'yes-no'}{v.value
			? 'Yes'
			: 'No'}{:else if v.kind === 'number'}{v.value}{:else if v.kind === 'characters'}<CharacterSet
			value={v}
			{characters}
		/>{:else}{answerValueText(v)}{/if}{/snippet}

<div class="why-block" data-testid="why">
	{#if why.facts.length > 0}
		<span class="why-head">From</span>
		<ul class="why" data-testid="why-facts">
			<!-- By position: the Juggler's facts name a player once per guess. -->
			{#each why.facts as f, i (i)}
				<li>
					{@render player(f.seatId, f.characterId)}
					{#if f.type}<span class="fact">{typeLabel(f.type)}</span>{/if}
					{#if f.alignment}<span class="fact">{alignmentLabel(f.alignment)}</span>{/if}
					{#if f.dead}<span class="fact">Dead</span>{/if}
					{#if f.redHerring}<span class="fact">Red herring</span>{/if}
					{#if f.guess}<span class="fact"
							>Guess: <CharacterPiece
								template="badge"
								characterId={f.guess.characterId}
								character={characters.get(f.guess.characterId)}
							/>
							{f.guess.correct ? 'Right' : 'Wrong'}</span
						>{/if}
				</li>
			{/each}
		</ul>
	{/if}
	{#if why.alternatives.length > 0}
		<span class="why-head">If someone registers otherwise</span>
		<ul class="why" data-testid="why-alternatives">
			{#each why.alternatives as alt (alt.seatId)}
				{#each alt.as as way, n (n)}
					<li>
						{@render player(alt.seatId, alt.source)}
						<span class="fact"
							>as {[way.alignment && alignmentLabel(way.alignment), way.type && typeLabel(way.type)]
								.filter(Boolean)
								.join(' ')}</span
						>
						{#if way.value}<span aria-hidden="true">→</span>
							<strong>{@render value(way.value)}</strong>{/if}
					</li>
				{/each}
			{/each}
		</ul>
	{/if}
</div>

<style>
	.why-block {
		display: grid;
		gap: var(--space-1);
		width: 100%;
		font-size: 0.85rem;
	}
	.why {
		display: grid;
		gap: var(--space-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.why > li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-2);
	}
	.why-head {
		color: var(--on-surface-muted);
		font-weight: 600;
	}
	.player {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1);
	}
	.fact {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		color: var(--on-surface-muted);
	}
</style>
