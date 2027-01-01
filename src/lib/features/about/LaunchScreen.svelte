<script lang="ts">
	import { onMount } from 'svelte';
	import { formatBytes } from '#lib/i18n/bytes.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { launchUpdate } from './launch-update.svelte.ts';
	import { startItems } from './start-items.svelte.ts';
	import { updateCheck } from './update-check.svelte.ts';
	import UpdateChanges from './UpdateChanges.svelte';
	import SettingToggle from '#lib/ui/settings/SettingToggle.svelte';

	interface Props {
		/** A game or a room is on screen (shell.ts `showsAppShell`). */
		gamePage: boolean;
		/** The sign-in page is up. */
		signingIn: boolean;
	}

	let { gamePage, signingIn }: Props = $props();

	onMount(() => launchUpdate.start({ gamePage: () => gamePage, signingIn: () => signingIn }));
	$effect(() => launchUpdate.follow(updateCheck.result, updateCheck.ready));

	// The loading screen's town and logo (src/app.html) stay behind the panel, so nothing jumps
	// between loading and updating.
	$effect.pre(() => {
		if (!launchUpdate.showing) return;
		const town = document.getElementById('boot-loading');
		town?.setAttribute('data-launch', '');
		town?.setAttribute('aria-hidden', 'true');
		return () => {
			town?.removeAttribute('data-launch');
			town?.removeAttribute('aria-hidden');
		};
	});

	const only = $derived(launchUpdate.only);
	const items = $derived(launchUpdate.withItems ? startItems.items : []);
	const percent = $derived(
		launchUpdate.taking || launchUpdate.held || updateCheck.ready ? 100 : (updateCheck.percent ?? 0)
	);
	const bytes = $derived(updateCheck.bytes);
	const news = $derived(launchUpdate.news);
	// The list comes whole, so no row is pushed down by one that arrives later.
	const listed = $derived(
		(only || news !== undefined) && (!launchUpdate.withItems || startItems.checked)
	);
	// No build is downloading where the items are alone, so `news` and `bytes` are empty.
	const count = $derived(
		only || news?.complete ? items.length + (news?.commits.length ?? 0) : undefined
	);
</script>

<!-- Over the whole page while the app asks about, then downloads, a new build at launch
     (launch-update.svelte.ts). -->
{#if launchUpdate.showing}
	<!-- `data-holds-update`: coming back to the app doesn't reload it either (auto-update). -->
	<div
		class="screen"
		data-testid="launch-update"
		data-checking={launchUpdate.checking ? '' : undefined}
		data-holds-update={launchUpdate.held ? '' : undefined}
	>
		<div class="column">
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
					<span role="status"
						>{launchUpdate.checking
							? t('shell.updateChecking')
							: launchUpdate.held
								? only
									? t('shell.updateDone')
									: t('shell.updateReady')
								: t('shell.updating')}</span
					>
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
			<!-- Always its full height, so nothing moves when the list arrives. -->
			<section class="news" aria-labelledby="launch-news">
				<h2 id="launch-news">
					{t('shell.updateNews')}
					{#if count !== undefined}<CountBadge {count} />{/if}
				</h2>
				<div class="scroll">
					<div class="list" {@attach moreGlow}>
						{#if listed}
							{#if items.length > 0 && startItems.List}
								<startItems.List {items} app={!only} />
							{/if}
							{#if news}
								<UpdateChanges changes={news} />
							{:else if !only}
								<NoneState icon="changes" text={t('shell.updateNewsFailed')} />
							{/if}
						{/if}
					</div>
				</div>
			</section>
			<div class="auto">
				<SettingToggle
					label={t('shell.updateOpenWhenReady')}
					checked={preferences.current.openWhenReady}
					disabled={launchUpdate.taking}
					onChange={(on) => launchUpdate.openWhenReady(on)}
				/>
			</div>
			{#if launchUpdate.held}
				<Button variant="accent" data-way-back onclick={() => launchUpdate.update()}
					>{t(only ? 'shell.updateOpenEarly' : 'shell.updateNow')}</Button
				>
			{:else}
				<Button
					variant="quiet"
					data-way-back
					disabled={launchUpdate.taking}
					onclick={() => launchUpdate.open()}
					>{t(only ? 'shell.updateOpenEarly' : 'shell.updateOpenNow')}</Button
				>
			{/if}
		</div>
	</div>
{/if}

<style>
	.screen {
		position: fixed;
		inset: 0;
		z-index: var(--z-popover);
		display: grid;
		justify-items: center;
		overflow-y: auto;
		padding: env(safe-area-inset-top) var(--space-3)
			max(var(--space-3), 2.5vh, env(safe-area-inset-bottom));
		color: var(--on-surface);
	}
	.column {
		display: grid;
		justify-items: center;
		gap: var(--space-3);
		width: min(100%, calc(34 * var(--u)));
		/* At the bottom, under the logo; from the top once it is taller than the screen. */
		margin-top: auto;
		padding: var(--space-4);
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		background: var(--surface);
	}
	/* A phone on its side: beside the logo, which src/app.html moves to the left. */
	@media (max-height: 34rem) and (orientation: landscape) {
		.screen {
			justify-items: end;
		}
		.column {
			width: 50%;
			margin-block: auto;
		}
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
	.news {
		width: 100%;
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		background: var(--surface-raised);
	}
	h2 {
		display: flex;
		align-items: center;
		justify-content: space-between;
		/* Room for the count, so the heading doesn't grow when it arrives. */
		min-height: calc(2 * var(--u));
		margin: 0;
		padding: var(--space-1) var(--space-3);
		border-bottom: 1px solid var(--border);
		font-size: 1rem;
	}
	.scroll {
		position: relative;
	}
	.list {
		/* As much as leaves the logo clear on a short screen. */
		height: clamp(3 * var(--u), 54dvh - 17 * var(--u), 9 * var(--u));
		overflow-y: auto;
		padding-inline: var(--space-3);
		font-size: 0.95rem;
	}
	@media (max-height: 34rem) and (orientation: landscape) {
		.list {
			height: 22dvh;
		}
	}
	/* While it asks: the town and logo alone, then "Checking…" if the answer is slow. All keep
	   their place, so nothing moves when a build is found. */
	.screen[data-checking] .news,
	.screen[data-checking] .auto,
	.screen[data-checking] .column > :global(button) {
		visibility: hidden;
	}
	.screen[data-checking] .column {
		animation: shown 0s 0.6s both;
	}
	@keyframes shown {
		from {
			visibility: hidden;
		}
	}
	.auto {
		width: 100%;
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
