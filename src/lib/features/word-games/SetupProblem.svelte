<script lang="ts">
	import { page } from '$app/state';
	import { tableStart } from '#lib/features/modes/new-game-draft.ts';
	import { isAtTable } from '#lib/features/table-game/at-table.ts';
	import SetupNav from '#lib/features/setup/SetupNav.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';

	/**
	 * The bar under the setup of a game on its own screen: Back to where it was chosen, and its
	 * Create game, with why that is off on a line kept in place, so nothing moves when it clears.
	 * At the game's own table (PartyTable) the game is there already, so it says Start, and stays
	 * at the foot of the choices as they scroll.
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
	const atTable = isAtTable();
</script>

{#snippet foot()}
	<p class="problem" data-testid="word-game-problem">{problem ?? ''}</p>
	<SetupNav
		beside={atTable}
		onBack={start.open}
		backLabel={start.inRoom ? t('room.lobby.title') : t('setup.newGame')}
	>
		{#snippet next()}
			<Button variant="accent" icon="grimoire" disabled={!!problem} onclick={onstart}
				>{atTable ? t('word-games.start') : (label ?? t('modes.start'))}</Button
			>
		{/snippet}
	</SetupNav>
{/snippet}

<!-- `.actions` holds it over a phone's tabs (TableGameScreen). -->
{#if atTable}<div class="actions held">{@render foot()}</div>{:else}{@render foot()}{/if}

<style>
	.held {
		position: sticky;
		/* Over the pane's own inset too, so what scrolls under it never shows below it. */
		bottom: calc(-1 * var(--space-3));
		z-index: var(--z-raised);
		margin-bottom: calc(-1 * var(--space-3)); /* overlap-ok: over the pane's empty inset */
		padding-block: var(--space-2) var(--space-3);
		background: var(--pin-background, var(--surface));
	}
	.problem {
		margin: 0;
		min-height: 1lh;
		color: var(--on-surface-muted);
		font-size: 0.9em;
	}
</style>
