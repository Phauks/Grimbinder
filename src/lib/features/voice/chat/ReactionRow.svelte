<script lang="ts">
	import { REACTIONS, type Reaction } from '#lib/core/sync/room-chat.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';

	/** The reactions a line can get, one tap each; yours marked (a tap takes it back). */
	interface Props {
		mine: readonly Reaction[];
		onPick: (emoji: Reaction, on: boolean) => void;
	}
	let { mine, onPick }: Props = $props();
</script>

<div class="row" data-testid="chat-reactions">
	{#each REACTIONS as emoji (emoji)}
		{@const on = mine.includes(emoji)}
		<button
			class="emoji"
			class:on
			type="button"
			aria-pressed={on}
			aria-label={t('voice.chat.reactWith', { emoji })}
			onclick={() => onPick(emoji, !on)}>{emoji}</button
		>
	{/each}
</div>

<style>
	.row {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		row-gap: var(--space-1);
	}
	.emoji {
		all: unset;
		cursor: pointer;
		display: grid;
		place-items: center;
		inline-size: var(--tap-target);
		block-size: var(--tap-target);
		border-radius: 50%;
		font-size: 1.5em;
		background: var(--chat-bubble);
	}
	.emoji.on {
		box-shadow: inset 0 0 0 0.12rem var(--heading);
	}
	.emoji:focus-visible {
		box-shadow: var(--focus-glow);
	}
</style>
