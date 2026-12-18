<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';

	/**
	 * A secret word game's Create game, with why it is off on a line kept in place, so nothing
	 * moves when it clears.
	 */
	interface Props {
		/** The reason, in words, or none. */
		problem: string | undefined;
		onstart: () => void;
		/** The button's words, when it does more than create the game (One Night deals the cards). */
		label?: string;
	}

	let { problem, onstart, label }: Props = $props();
</script>

<p class="problem" data-testid="word-game-problem">{problem ?? ''}</p>
<Button variant="accent" icon="grimoire" disabled={!!problem} onclick={onstart}
	>{label ?? t('modes.start')}</Button
>

<style>
	.problem {
		margin: 0;
		min-height: 1lh;
		color: var(--on-surface-muted);
		font-size: 0.9em;
	}
</style>
