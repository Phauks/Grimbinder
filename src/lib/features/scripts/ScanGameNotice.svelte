<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';

	/**
	 * What a scan's review shows when no game on the device fits the sheet (Trevor, 2026-12-26,
	 * picked "Build it, app finds the game"): the Workshop game whose characters these are, with
	 * a button to get it; else that no game has them, or that the Workshop couldn't be asked.
	 */
	interface Props {
		/** The Workshop's game that fits, and how many of the sheet's names are its characters. */
		found?: { name: string; names: number };
		/** The Workshop couldn't be asked. */
		failed?: boolean;
		/** The game is on its way to the Library. */
		busy?: boolean;
		onget: () => void;
		onretry: () => void;
	}

	let { found, failed = false, busy = false, onget, onretry }: Props = $props();
</script>

<div class="notice" data-testid="scan-game-notice">
	{#if found}
		<p class="title">{t('scripts.photo.theirs', { game: found.name })}</p>
		<p>
			{t('scripts.photo.theirsAbout', { count: found.names, game: found.name })}
		</p>
		<Button icon="download" disabled={busy} onclick={onget}>
			{t('scripts.photo.get', { game: found.name })}
		</Button>
	{:else}
		<NoneState
			icon="yourCharacter"
			text={failed ? t('scripts.photo.unchecked') : t('scripts.photo.nowhere')}
		/>
		{#if failed}
			<Button onclick={onretry}>{t('errors.tryAgain')}</Button>
		{/if}
	{/if}
</div>

<style>
	.notice {
		display: grid;
		gap: var(--space-2);
		justify-items: center;
		text-align: center;
		margin-top: var(--space-3);
		padding: var(--space-4) var(--space-3);
		border-radius: var(--radius-md);
		background: var(--surface-raised);
	}
	p {
		margin: 0;
	}
	.title {
		font-weight: 700;
	}
</style>
