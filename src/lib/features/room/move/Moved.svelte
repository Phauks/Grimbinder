<script lang="ts">
	import AppName from '#lib/features/shell/AppName.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { ownApp } from '#lib/ui/own-app.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { moving } from './moving.svelte.ts';

	/**
	 * Over the whole page once someone goes on with their game in our app, or back in their
	 * browser (moving.svelte.ts), and while this page takes their place.
	 */
	const app = ownApp();
	const words = $derived.by(() => {
		switch (moving.stage) {
			case 'taking':
				return t('room.moved.taking');
			case 'closed':
				return t(app ? 'room.moved.browserClosed' : 'room.moved.appClosed');
			case 'failed':
				return t('room.moved.failed');
		}
		return t(app ? 'room.moved.browser' : 'room.moved.app');
	});
	const busy = $derived(moving.stage === 'taking');
</script>

<main class="screen" aria-labelledby="moved" data-testid="moved">
	<div class="column">
		<AppName />
		<h1 id="moved" aria-live="polite">{words}</h1>
		<div class="ways">
			<Button
				variant="accent"
				disabled={busy || !moving.returns}
				onclick={() => void moving.comeBack()}
				>{t(moving.stage === 'closed' ? 'room.moved.anyway' : 'room.moved.back')}</Button
			>
			<Button variant="quiet" icon="home" data-way-back disabled={busy} onclick={moving.leave}
				>{t('room.moved.home')}</Button
			>
		</div>
	</div>
</main>

<style>
	.screen {
		position: fixed;
		inset: 0;
		z-index: var(--z-popover);
		display: grid;
		place-content: center;
		padding: var(--space-5);
		background: radial-gradient(circle at 50% 35%, var(--surface-raised), var(--surface) 70%);
		color: var(--on-surface);
	}
	.column {
		display: grid;
		justify-items: center;
		gap: var(--space-6);
		--logo-height: calc(6 * var(--u));
		text-align: center;
	}
	h1 {
		/* Room for the longest of them, so nothing under it moves. */
		display: grid;
		align-content: center;
		min-block-size: 3lh;
		max-inline-size: 22em;
		margin: 0;
		font-size: 1.7rem;
		text-wrap: balance;
	}
	.ways {
		display: grid;
		gap: var(--space-3);
		width: min(100%, calc(22 * var(--u)));
	}
</style>
