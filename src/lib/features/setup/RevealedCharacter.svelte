<script lang="ts">
	import type { Character } from '#lib/core/data/index.ts';
	import { splitSetupNote } from '#lib/core/text/setup-note.ts';
	import SetupNote from '#lib/features/characters/SetupNote.svelte';
	import { characterTone, typeLabel } from '#lib/features/reference/game-words.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';

	/**
	 * What a player's own character does, under its token on the draw: its type, which opens the
	 * character's page, and its ability. The token has the name and icon already, so they aren't
	 * written again (Trevor, 2026-12-31, picked with the chips; before, Character selection's row).
	 */
	interface Props {
		character: Character;
	}

	let { character }: Props = $props();
	const ability = $derived(splitSetupNote(character.ability));

	// The character's page, downloaded and made on first use.
	let used = $state(false);
	let open = $state(false);
</script>

<div class="told">
	<button
		type="button"
		class="type"
		data-team={characterTone(character) ?? 'neutral'}
		aria-haspopup="dialog"
		aria-label={t('picker.characterInfo', { name: character.name })}
		onclick={() => {
			used = true;
			open = true;
		}}>{typeLabel(character.type)}</button
	>
	<p class="ability" data-testid="reveal-ability">
		{ability.text}{#if ability.setup}<SetupNote>{ability.setup}</SetupNote>{/if}
	</p>
</div>
{#if used}{#await import('#lib/features/characters/CharacterDialog.svelte') then { default: CharacterDialog }}<CharacterDialog
			bind:open
			{character}
		/>{/await}{/if}

<style>
	.told {
		display: grid;
		justify-items: center;
		gap: var(--space-2);
	}
	.type {
		position: relative;
		min-height: 0;
		padding: 0.25em 1em;
		border: 0;
		border-radius: var(--radius-full);
		background: var(--surface-raised);
		color: var(--on-surface);
		font-family: var(--font-control);
		font-size: 0.95rem;
		font-weight: 700;
		line-height: calc(1.3 * var(--line-spacing));
	}
	/* A pill the height of its word, so its tap area grows past it. */
	.type::after {
		content: '';
		position: absolute;
		inset: 50% 0 auto;
		height: var(--tap-target);
		translate: 0 -50%;
	}
	.type[data-team='good'] {
		forced-color-adjust: none;
		background: var(--good);
		color: var(--on-good);
	}
	.type[data-team='evil'] {
		forced-color-adjust: none;
		background: var(--evil);
		color: var(--on-evil);
	}
	.type[data-team^='team-'] {
		forced-color-adjust: none;
		background: var(--team);
		color: var(--on-team);
	}
	.type[data-team='traveller'] {
		forced-color-adjust: none;
		background: linear-gradient(to right, var(--good) 50%, var(--evil) 50%);
		color: var(--on-good);
	}
	.ability {
		max-width: 26rem;
		margin: 0;
		font-family: var(--font-ability);
		font-size: var(--ability-size, 1.35rem);
		line-height: calc(1.4 * var(--line-spacing));
	}
</style>
