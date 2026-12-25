<script lang="ts">
	import PingBars from '#lib/features/public-games/PingBars.svelte';
	import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { speedTest } from './speed-test.svelte.ts';

	/**
	 * Connection in Game info (Trevor, 2026-12-24: "ability to see ping, latency, and
	 * upload/download speeds as part of game info"): how this device's own connection does. Ping
	 * is the trip to the room and back, latency how late voices are in the call, and the speeds
	 * are measured only when Test speed is pressed. All four keep their place, None or not.
	 */
	interface Props {
		/** The trip to the room and back, in ms; none before it answers or while cut off. */
		ping: number | undefined;
	}
	let { ping }: Props = $props();
	const latency = $derived(gameCallOf()?.call?.watch.latency);

	async function test(): Promise<void> {
		await speedTest.run();
		if (speedTest.failed) toast(t('room.connection.failed'));
	}
</script>

{#snippet figure(name: string, value: number | undefined, unit: string)}
	<div>
		<dt>{name}</dt>
		<dd>
			{#if value === undefined}<NoneState inline />{:else}{value} <small>{unit}</small>{/if}
		</dd>
	</div>
{/snippet}

<section data-testid="connection">
	<div class="line">
		<h3>{t('room.connection')}</h3>
		<Button
			variant="quiet"
			icon="refresh"
			disabled={!!speedTest.running}
			onclick={test}
			data-testid="connection-test">{t('room.connection.test')}</Button
		>
	</div>
	<dl aria-busy={!!speedTest.running}>
		<div>
			<dt>{t('room.connection.ping')}</dt>
			<dd>
				{#if ping === undefined}<NoneState inline />{:else}<PingBars ms={Math.round(ping)} bare />
					{Math.round(ping)} <small>{t('room.connection.ms')}</small>{/if}
			</dd>
		</div>
		{@render figure(t('room.connection.latency'), latency, t('room.connection.ms'))}
		{@render figure(t('room.connection.download'), speedTest.download, t('room.connection.mbps'))}
		{@render figure(t('room.connection.upload'), speedTest.upload, t('room.connection.mbps'))}
	</dl>
</section>

<style>
	/* As the parts of Game info round it (GameInfoSheet). */
	section {
		display: grid;
		gap: var(--space-2);
		padding-top: var(--space-2);
		border-top: var(--card-border);
	}
	.line {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
	h3 {
		margin: 0;
		font-size: 1.05rem;
	}
	/* Equal columns, so a figure that arrives moves none of the others. */
	dl {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: var(--space-2);
		margin: 0;
	}
	dl div {
		display: flex;
		flex-direction: column-reverse;
	}
	dt {
		font-size: 0.8rem;
		color: var(--on-surface-muted);
	}
	dd {
		margin: 0;
		font-size: 1.1rem;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	small {
		font-size: 0.75rem;
		font-weight: var(--text-weight);
		color: var(--on-surface-muted);
	}
</style>
