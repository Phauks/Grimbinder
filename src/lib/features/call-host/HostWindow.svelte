<script lang="ts">
	import { BRAND } from '#lib/core/brand.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import { barHeight, mbps, runsLow, type HostState } from './host-state.ts';

	/**
	 * The app's whole window for a call it carries (Trevor, 2026-12-25, picked as pictured): what
	 * runs here, how much upload it takes, who is in it, and the way to stop.
	 */
	interface Props {
		host: HostState;
		/** Keep the computer awake during a call. */
		awake: boolean;
		onAwake: (on: boolean) => void;
		onMove: () => void;
	}
	let { host, awake, onAwake, onMove }: Props = $props();

	const on = $derived(host.status === 'hosting');
	const low = $derived(runsLow(host));
	const title = $derived(
		low ? t('call-host.low') : t(`call-host.now.${host.status}`, { app: BRAND.shortName })
	);
	const what = $derived.by(() => {
		if (low) return t('call-host.low.what');
		const code = host.code.replace(/^(\d{3})(\d{3})$/, '$1 $2');
		switch (host.status) {
			case 'hosting':
			case 'connecting':
				return host.game
					? t('call-host.hosting.game', { game: host.game, code })
					: t('call-host.hosting.what', { code });
			case 'connected':
				return t('call-host.connected.what');
			case 'ended':
				return t('call-host.ended.what');
			case 'outdated':
				return t('call-host.outdated.what');
			default:
				return t('call-host.idle.what');
		}
	});
</script>

<svelte:head><title>{t('call-host.name', { app: BRAND.shortName })}</title></svelte:head>

<main>
	<div class="status" role="status" data-state={low ? 'low' : host.status}>
		<span class="dot"></span>
		<div>
			<h1>{title}</h1>
			<p>{what}</p>
		</div>
	</div>
	<dl class="figures">
		<div>
			<dd>{host.people.length}</dd>
			<dt>{t('call-host.people')}</dt>
		</div>
		<div>
			<dd>{mbps(host.up)}</dd>
			<dt>{t('call-host.up')}</dt>
		</div>
		<div>
			<dd>{host.have ? mbps(host.have) : '?'}</dd>
			<dt>{t('call-host.have')}</dt>
		</div>
	</dl>
	<div class="chart" role="img" aria-label={t('call-host.chart')}>
		{#each host.bars as bar, i (i)}<i style:block-size="{barHeight(host, bar) * 100}%"></i>{/each}
	</div>
	<div class="people" {@attach moreGlow}>
		{#if host.people.length}
			<ul>
				{#each host.people as { name, relay }, i (i)}
					{@const shown = name || t('call-host.someone')}
					<li>
						<b aria-hidden="true">{[...shown][0]}</b><span class="name">{shown}</span>
						{#if relay}<em>{t('call-host.relay')}</em>{/if}
					</li>
				{/each}
			</ul>
		{:else}
			<NoneState fill icon="players" text={t('call-host.nobody')} />
		{/if}
	</div>
	<Toggle
		label={t('call-host.awake')}
		description={t('call-host.awake.lid')}
		checked={awake}
		onChange={onAwake}
	/>
	<div class="foot">
		<Button variant="solid" icon="soundStop" disabled={!on} onclick={onMove}
			>{t('call-host.move', { app: BRAND.shortName })}</Button
		>
	</div>
</main>

<style>
	main {
		display: grid;
		grid-template-rows: auto auto auto minmax(0, 1fr) auto auto;
		gap: var(--space-4);
		padding: var(--space-4);
		block-size: 100dvh;
		background: var(--surface);
		color: var(--on-surface);
	}
	.status {
		display: flex;
		align-items: center;
		gap: var(--space-3);
	}
	.dot {
		flex: none;
		inline-size: 0.9rem;
		block-size: 0.9rem;
		border-radius: 50%;
		background: var(--on-surface-muted);
	}
	/* A soft ring round the dot while a call runs. */
	.dot::after {
		content: '';
		display: block;
		block-size: 100%;
		border-radius: inherit;
		background: inherit;
		opacity: 0.2;
	}
	[data-state='hosting'] .dot {
		background: var(--call-speaking);
	}
	[data-state='low'] .dot {
		background: var(--call-slow);
	}
	:is([data-state='hosting'], [data-state='low']) .dot::after {
		transform: scale(1.7);
	}
	h1 {
		margin: 0;
		font-size: 1.35rem;
		color: var(--heading);
	}
	p {
		margin: 0;
		color: var(--on-surface-muted);
	}
	.figures {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: var(--space-3);
		margin: 0;
	}
	.figures div {
		display: grid;
		padding: var(--space-2) var(--space-3);
		border-radius: var(--radius-md);
		background: var(--surface-raised);
	}
	dd {
		margin: 0;
		font-size: 1.6rem;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}
	dt {
		color: var(--on-surface-muted);
		font-size: 0.85rem;
	}
	.chart {
		display: flex;
		align-items: end;
		gap: 0.2rem;
		block-size: 3.6rem;
		border-block-end: 0.0625rem solid var(--border);
	}
	.chart i {
		flex: 1;
		min-block-size: 0.1rem;
		border-radius: 0.15rem 0.15rem 0 0;
		background: var(--accent);
		opacity: 0.75;
	}
	.people {
		display: grid;
		overflow: auto;
	}
	ul {
		display: grid;
		grid-template-columns: 1fr 1fr;
		align-content: start;
		gap: var(--space-2) var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-inline-size: 0;
	}
	b {
		flex: none;
		display: grid;
		place-items: center;
		inline-size: 1.7rem;
		block-size: 1.7rem;
		border-radius: 50%;
		background: var(--surface-raised);
		font-size: 0.85rem;
	}
	.name {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	em {
		margin-inline-start: auto;
		font-size: 0.75rem;
		font-style: normal;
		color: var(--on-surface-muted);
	}
	.foot {
		display: flex;
		justify-content: flex-end;
	}
</style>
