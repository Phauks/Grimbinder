<script lang="ts">
	import { formatRoomCode } from '#lib/core/sync/room-code.ts';
	import { phaseText } from '#lib/features/reference/phase-text.ts';
	import ScriptName from '#lib/features/scripts/ScriptName.svelte';
	import AppName from '#lib/features/shell/AppName.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { ownApp } from '#lib/ui/own-app.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { move } from './moving.svelte.ts';
	import { comeBack, leave, notNow, yes } from './moving-steps.ts';

	/**
	 * Over the whole page once someone goes on with their game in our app, or back in their
	 * browser (moving.svelte.ts), and when a link asks to bring their game to this page.
	 */
	const app = ownApp();
	const { stage, asked, room } = $derived(move.now);
	const words = $derived.by(() => {
		switch (stage) {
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
	const busy = $derived(stage === 'taking');
	const about = $derived(asked?.about);
	/** The game, so they know it is theirs: where it is up to, who is who, and the room. */
	const lines = $derived.by(() => {
		if (!asked) return [];
		const { game, script, storyteller, seats, seated = 0, now, you, runs } = about ?? {};
		const people = [
			storyteller && t('room.storytellerLine', { name: storyteller }),
			runs ? t('room.moved.runs') : you && t('room.moved.you', { name: you })
		];
		return [
			[now && phaseText(now), seats !== undefined && t('room.tableSize', { seats, seated })],
			people,
			[
				t('room.moved.room', { code: formatRoomCode(asked.code) }),
				script && game !== script && game
			]
		]
			.map((line) => line.filter(Boolean).join(' · '))
			.filter(Boolean);
	});
	/** What saying yes does that they might not expect. */
	const notes = $derived.by(() => {
		const { bringing: { mic, camera } = {}, replaces } = asked ?? {};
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
			{#if stage === 'asks'}
				<!-- As tall before the room answers, so the answer moves nothing. -->
				<div class="game" data-testid="moved-game">
					{#if about !== undefined}
						<ScriptName
							name={about?.script ?? about?.game}
							size="title"
							as="p"
							empty={t(about ? 'room.noGameYet' : 'room.moved.unread')}
						/>
						{#each lines as line, i (i)}<p>{line}</p>{/each}
					{/if}
				</div>
			{/if}
			{#each notes as note (note)}<p>{note}</p>{/each}
		</div>
		<div class="ways">
			{#if stage === 'asks'}
				<Button variant="accent" disabled={about === undefined} onclick={() => void yes()}
					>{t('room.moved.here')}</Button
				>
				<Button variant="quiet" data-way-back onclick={() => notNow()}
					>{t('room.moved.notNow')}</Button
				>
			{:else}
				<Button variant="accent" disabled={busy || !room} onclick={() => void comeBack()}
					>{t(stage === 'closed' ? 'room.moved.anyway' : 'room.moved.back')}</Button
				>
				<Button variant="quiet" icon="home" data-way-back disabled={busy} onclick={leave}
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
		justify-items: center;
		gap: var(--space-3);
		min-block-size: 7rem;
		max-inline-size: 36rem;
		text-wrap: balance;
	}
	.game {
		display: grid;
		align-content: center;
		justify-items: center;
		gap: var(--space-1);
		box-sizing: border-box;
		inline-size: min(100%, calc(30 * var(--u)));
		min-block-size: 10rem;
		padding: var(--space-3) var(--space-4);
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		background: var(--surface-raised);
	}
	.game p:last-child {
		color: var(--on-surface-muted);
		font-size: 1rem;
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
