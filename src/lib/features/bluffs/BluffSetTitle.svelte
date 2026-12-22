<script lang="ts">
	import type { Character } from '#lib/core/data/index.ts';
	import type { BluffsFor } from '#lib/core/rules/setup/bluffs-for.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import Sentence from '#lib/features/characters/Sentence.svelte';
	import { slot } from '#lib/features/characters/slots.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';

	/**
	 * A bluff set's name: who it is shown to, as their badge (Trevor, 2026-12-22: "Bluffs for"
	 * with a badge), or "Bluffs" and why while nobody is shown any. A set the Storyteller added
	 * has its own name.
	 */
	interface Props {
		/** Who the set is for; without it, `name`. */
		who?: BluffsFor;
		/** An added set's name ("Set 2", or the Storyteller's own). */
		name: string;
	}

	let { who, name }: Props = $props();
	const because = $derived(who && !who.shown ? who.because : undefined);
</script>

{#snippet badge(character: Character)}<CharacterPiece
		template="badge"
		{character}
		interactive={false}
	/>{/snippet}

<span class="title"
	>{#if !who}{name}{:else if who.shown && who.character}{@const character = who.character}<Sentence
			text={t('bluffs.for', { character: slot('character') })}
			>{#snippet fill()}{@render badge(character)}{/snippet}</Sentence
		>{:else}{t('bluffs.nobody')}{/if}</span
>{#if because}<span class="why" data-testid="bluffs-none"
		>{#if 'character' in because}{@const character = because.character}<Sentence
				text={t('bluffs.noneWith', { character: slot('character') })}
				>{#snippet fill()}{@render badge(character)}{/snippet}</Sentence
			>{:else}{t('bluffs.noneUnder', { count: because.players })}{/if}</span
	>{/if}

<style>
	.title,
	.why {
		display: inline-flex;
		align-items: center;
		gap: 0.35em;
		min-width: 0;
		white-space: nowrap;
	}
	.title {
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.why {
		margin-inline-start: auto;
		color: var(--on-surface-muted);
		font-family: var(--font-control);
		font-size: 0.9rem;
		font-weight: var(--text-weight);
	}
</style>
