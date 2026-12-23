<script lang="ts">
	import { onMount } from 'svelte';
	import { BRAND } from '#lib/core/brand.ts';
	import AppName from '#lib/features/shell/AppName.svelte';
	import { formatBytes } from '#lib/i18n/bytes.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { launchUpdate } from './launch-update.svelte.ts';
	import { updateCheck } from './update-check.svelte.ts';

	interface Props {
		/** The app opened at a game or a room (shell.ts `showsAppShell`). */
		gamePage: boolean;
	}

	let { gamePage }: Props = $props();

	onMount(() => launchUpdate.start(gamePage));
	$effect(() => launchUpdate.follow(updateCheck.result, updateCheck.ready));

	const percent = $derived(launchUpdate.taking ? 100 : (updateCheck.percent ?? 0));
	const bytes = $derived(updateCheck.bytes);
</script>

<!-- Over the whole page while a new build downloads at launch (launch-update.svelte.ts). -->
{#if launchUpdate.showing}
	<div class="screen" data-testid="launch-update">
		<div class="column">
			<img src={BRAND.icons.large} alt="" />
			<p class="name"><AppName /></p>
			<div class="progress">
				<div
					class="bar"
					role="progressbar"
					aria-label={t('shell.updating')}
					aria-valuemin={0}
					aria-valuemax={100}
					aria-valuenow={percent}
				>
					<span style:width="{percent}%"></span>
				</div>
				<p class="line">
					<span role="status">{t('shell.updating')}</span>
					<span
						>{bytes
							? t('shell.updateSize', {
									done: formatBytes(bytes.done),
									total: formatBytes(bytes.total)
								})
							: ''}</span
					>
				</p>
			</div>
			<Button
				variant="quiet"
				data-way-back
				disabled={launchUpdate.taking}
				onclick={() => launchUpdate.open()}>{t('shell.updateOpenNow')}</Button
			>
		</div>
	</div>
{/if}

<style>
	.screen {
		position: fixed;
		inset: 0;
		z-index: var(--z-popover);
		display: grid;
		place-items: center;
		overflow-y: auto;
		padding: max(var(--space-5), env(safe-area-inset-top)) var(--space-5)
			max(var(--space-5), env(safe-area-inset-bottom));
		background: radial-gradient(circle at 50% 40%, var(--surface-raised), var(--surface) 70%);
		color: var(--on-surface);
	}
	.column {
		display: grid;
		justify-items: center;
		gap: var(--space-5);
		width: min(100%, calc(20 * var(--u)));
	}
	img {
		width: calc(7 * var(--u));
	}
	.name {
		margin: 0;
		font-size: 1.7rem;
		line-height: calc(1.2 * var(--line-spacing));
		text-align: center;
	}
	.progress {
		display: grid;
		gap: var(--space-2);
		width: 100%;
	}
	.bar {
		height: calc(0.5 * var(--u));
		overflow: hidden;
		border-radius: var(--radius-md);
		background: var(--border);
	}
	.bar span {
		display: block;
		height: 100%;
		border-radius: inherit;
		background: var(--accent-edge);
	}
	.line {
		display: flex;
		justify-content: space-between;
		margin: 0;
		color: var(--on-surface-muted);
		font-size: 0.95rem;
		font-variant-numeric: tabular-nums;
	}
</style>
