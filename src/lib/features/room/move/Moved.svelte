<script lang="ts">
	import { formatRoomCode } from '#lib/core/sync/room-code.ts';
	import AppName from '#lib/features/shell/AppName.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { ownApp } from '#lib/ui/own-app.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { moving } from './moving.svelte.ts';

	/**
	 * Over the whole page once someone goes on with their game in our app, or back in their
	 * browser (moving.svelte.ts), and when a link asks to bring their game to this page.
	 */
	const app = ownApp();
	const words = $derived.by(() => {
		switch (moving.stage) {
			case 'asks':
				return t('room.moved.asks');
			case 'expired':
				return t('room.moved.expired');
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
	/** What saying yes does that they might not expect. */
	const notes = $derived.by(() => {
		const { bringing: { mic, camera } = {}, replaces } = moving.asked ?? {};
		const call = mic && camera ? 'micAndCamera' : mic ? 'mic' : camera ? 'camera' : undefined;
		return [
			...(call ? [t(`room.moved.${call}`)] : []),
			...(replaces ? [t('room.moved.replaces', { code: formatRoomCode(replaces) })] : [])
		];
	});
</script>

<main class="screen" aria-labelledby="moved" data-testid="moved">
	<div class="column">
		<AppName />
		<div class="says" aria-live="polite">
			<h1 id="moved">{words}</h1>
			{#each notes as note (note)}<p>{note}</p>{/each}
		</div>
		<div class="ways">
			{#if moving.stage === 'asks'}
				<Button variant="accent" onclick={() => void moving.yes()}>{t('room.moved.here')}</Button>
				<Button variant="quiet" data-way-back onclick={() => moving.notNow()}
					>{t('room.moved.notNow')}</Button
				>
			{:else}
				<Button
					variant="accent"
					disabled={busy || !moving.returns}
					onclick={() => void moving.comeBack()}
					>{t(moving.stage === 'closed' ? 'room.moved.anyway' : 'room.moved.back')}</Button
				>
				<Button variant="quiet" icon="home" data-way-back disabled={busy} onclick={moving.leave}
					>{t('room.moved.home')}</Button
				>
			{/if}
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
	.says {
		/* Room for the longest of them, so nothing under it moves. */
		display: grid;
		align-content: center;
		gap: var(--space-2);
		min-block-size: 7rem;
		max-inline-size: 36rem;
		text-wrap: balance;
	}
	h1,
	p {
		margin: 0;
	}
	h1 {
		font-size: 1.7rem;
	}
	p {
		font-size: 1.1rem;
	}
	.ways {
		display: grid;
		gap: var(--space-3);
		width: min(100%, calc(22 * var(--u)));
	}
</style>
