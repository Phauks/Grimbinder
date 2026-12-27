<script lang="ts">
	import { onMount } from 'svelte';
	import { BRAND } from '#lib/core/brand.ts';
	import AppName from '#lib/features/shell/AppName.svelte';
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

	const only = $derived(launchUpdate.only);
	const items = $derived(launchUpdate.withItems ? startItems.items : []);
	const percent = $derived.by(() => {
		if (launchUpdate.taking || launchUpdate.held) return 100;
		if (only) {
			const done = items.filter((item) => item.state !== 'waiting').length;
			return Math.round((100 * done) / Math.max(items.length, 1));
		}
		return updateCheck.ready ? 100 : (updateCheck.percent ?? 0);
	});
	const bytes = $derived(only ? undefined : updateCheck.bytes);
	const news = $derived(launchUpdate.news);
	// The list comes whole, so no row is pushed down by one that arrives later.
	const listed = $derived(
		(only || news !== undefined) && (!launchUpdate.withItems || startItems.checked)
	);
	const count = $derived(
		only || news?.complete ? items.length + (only ? 0 : (news?.commits.length ?? 0)) : undefined
	);
	$effect(() => {
		if (launchUpdate.showing && !launchUpdate.checking && listed && items.length > 0)
			startItems.list();
	});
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
								<h3>{t('shell.navSectionWorkshop')}</h3>
								<startItems.List {items} />
								{#if !only}<h3>{t('shell.updateGroupApp')}</h3>{/if}
							{/if}
							{#if only}
								<!-- No newer build: the items are the whole list. -->
							{:else if news}
								<UpdateChanges changes={news} />
							{:else}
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
					>{only ? t('shell.updateOpen') : t('shell.updateNow')}</Button
				>
			{:else}
				<Button
					variant="quiet"
					data-way-back
					disabled={launchUpdate.taking}
					onclick={() => launchUpdate.open()}
					>{only ? t('shell.updateOpenEarly') : t('shell.updateOpenNow')}</Button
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
		gap: var(--space-4);
		width: min(100%, calc(34 * var(--u)));
	}
	/* Its height too, so the list below doesn't move when the picture arrives. */
	img {
		width: calc(4.5 * var(--u));
		height: calc(4.5 * var(--u));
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
		height: min(30dvh, calc(22 * var(--u)));
		overflow-y: auto;
		padding-inline: var(--space-3);
		font-size: 0.95rem;
	}
	/* While it asks: the logo alone, then "Checking…" if the answer is slow. All keep their
	   place, so nothing moves when a build is found. */
	.screen[data-checking] .news,
	.screen[data-checking] .auto,
	.screen[data-checking] .column > :global(button) {
		visibility: hidden;
	}
	.screen[data-checking] .progress {
		animation: shown 0s 0.6s both;
	}
	@keyframes shown {
		from {
			visibility: hidden;
		}
	}
	h3 {
		margin: 0;
		padding-block: var(--space-2) var(--space-1);
		color: var(--on-surface-muted);
		font-size: 0.85rem;
		letter-spacing: 0.04em;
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
