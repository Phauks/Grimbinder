<script lang="ts">
	import type { GameId } from '#lib/core/model/index.ts';
	import WithSavedGame from '#lib/features/game/WithSavedGame.svelte';
	import type { OpenGame } from '#lib/features/game/session.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import Spinner from '#lib/ui/primitives/Spinner.svelte';
	import NarratorScreen from './NarratorScreen.svelte';

	/** A game the app runs (Host: The app), opened from this device: its narrator. */
	interface Props {
		gameId: GameId;
	}

	let { gameId }: Props = $props();
</script>

<WithSavedGame {gameId} area="narrator" prepare={(open: OpenGame) => open}>
	{#snippet children(open)}<NarratorScreen {open} />{/snippet}
	{#snippet fallback({ kind, message })}
		<Page title={t('narrator.title')} gameMenu>
			<p aria-busy={kind === 'loading'} role={kind === 'error' ? 'alert' : undefined}>
				{#if kind === 'loading'}<Spinner />{/if}
				{message}
			</p>
		</Page>
	{/snippet}
</WithSavedGame>
