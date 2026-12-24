<script lang="ts">
	import { gameTeamTone } from '#lib/features/reference/game-words.svelte.ts';
	import type { ComponentProps } from 'svelte';
	import { NIGHT_MARKERS, type PlayerName } from '#lib/core/data/index.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import type { RowMarker } from '#lib/features/characters/character-templates.ts';
	import { glossaryDialog } from '#lib/features/glossary/glossary-dialog.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import MarkerToken from '#lib/ui/token/MarkerToken.svelte';
	import { MARKER_ICONS, stepName, type NamedStep } from './night-steps.ts';

	/**
	 * A night step as the character piece draws it, wherever a step heads (the strip under the
	 * board, the opened step): a character's step is that character; Dusk, Dawn, Minion info,
	 * Demon info and the other steps are the same piece with their picture in the ring (Trevor,
	 * 2026-11-03: "a varient of the character info"; 2026-11-05: nowhere the old way).
	 */
	type Props = Omit<
		ComponentProps<typeof CharacterPiece>,
		'character' | 'marker' | 'playerName'
	> & {
		/** A board's night step, or a step of a player's night order. */
		step: NamedStep;
		/** The seat's player, the second half of the step's band. */
		playerName?: PlayerName;
		/**
		 * Dusk's and Dawn's picture holds still, for a step that stays on the screen: a picture this
		 * small, moving, had a phone draw its screen 60 times a second (about 9% of a processor core,
		 * and 2% held still; measured 2026-12-24).
		 */
		still?: boolean;
	};

	let { step, still = false, ...piece }: Props = $props();

	/** Drawn as a marker token: the sheet's markers, and a game's own team info steps. */
	const isMarker = (s: NamedStep): boolean =>
		(NIGHT_MARKERS as readonly string[]).includes(s.id) || s.team !== undefined;
	/** The steps the Glossary has an entry for, with its term id (Trevor, 2026-10-18). */
	const GLOSSARY_STEPS: Readonly<Record<string, string>> = {
		dusk: 'dusk',
		dawn: 'dawn',
		minioninfo: 'minion-info',
		demoninfo: 'demon-info'
	};
	const marker = $derived.by((): RowMarker | undefined => {
		if (step.character) return undefined;
		const name = stepName(step);
		return {
			name,
			team:
				step.id === 'minioninfo' || step.id === 'demoninfo'
					? 'evil'
					: (gameTeamTone(step.team) ?? 'neutral'),
			picture,
			info:
				step.id in GLOSSARY_STEPS ? () => glossaryDialog.show(GLOSSARY_STEPS[step.id]) : undefined,
			infoLabel: `About ${name}`
		};
	});
</script>

{#snippet picture()}
	{#if isMarker(step)}<MarkerToken
			marker={step.id}
			title={step.title}
			{still}
			fill
			label=""
		/>{:else}<span class="marker-icon"><Icon name={MARKER_ICONS[step.id] ?? 'night'} /></span>{/if}
{/snippet}

<CharacterPiece {...piece} character={step.character} {marker} />

<style>
	/* A step's icon in the ring, as a character's icon fills it. */
	.marker-icon {
		display: grid;
		place-items: center;
		--icon-size: 70%;
		color: var(--heading);
	}
</style>
