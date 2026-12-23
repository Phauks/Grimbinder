<script lang="ts">
	import { page } from '$app/state';
	import { tableStart } from '#lib/features/modes/new-game-draft.ts';
	import SetupNav from '#lib/features/setup/SetupNav.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';

	/**
	 * The bar under the setup of a game on its own screen: Back to where it was chosen, and its
	 * Create game, with why that is off on a line kept in place, so nothing moves when it clears.
	 */
	interface Props {
		/** The reason, in words, or none. */
		problem: string | undefined;
		onstart: () => void;
		/** The button's words, when it does more than create the game (Before Sunup deals the cards). */
		label?: string;
	}

	let { problem, onstart, label }: Props = $props();
	const start = $derived(tableStart(page.url.pathname));
</script>

<p class="problem" data-testid="word-game-problem">{problem ?? ''}</p>
<SetupNav
	callOnPage
	onBack={start.open}
	backLabel={start.inRoom ? t('room.lobby.title') : t('setup.newGame')}
>
	{#snippet next()}
		<Button variant="accent" icon="grimoire" disabled={!!problem} onclick={onstart}
			>{label ?? t('modes.start')}</Button
		>
	{/snippet}
</SetupNav>

<style>
	.problem {
		margin: 0;
		min-height: 1lh;
		color: var(--on-surface-muted);
		font-size: 0.9em;
	}
</style>
