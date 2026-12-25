<script lang="ts">
	import type { PlayerName } from '#lib/core/data/index.ts';
	import { reportedAs, type CameraReportView } from '#lib/core/sync/room-voice-moderation.ts';
	import type { VoiceCall } from '#lib/features/voice/voice-call.svelte.ts';
	import { showPicture } from '#lib/features/voice/show-picture.svelte.ts';
	import { locale, t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';

	/**
	 * Cameras, and shared screens, players reported, for the Storyteller only (Trevor, 2026-12-17: "Storyteller
	 * only", never the app's Reports page), drawn as the Players inbox drew a reported picture:
	 * a row with when and how many, opened on its own to judge. Opened,
	 * it shows the camera as it is now, and the Storyteller lets it stand or turns it off; either
	 * settles it (core/sync/room-voice-moderation.ts). Never says who reported it.
	 */
	interface Props {
		call: VoiceCall;
		nameOf: (member: string) => string;
		/** Only this person's reports, as in one player's inbox; all of them when left out. */
		member?: string;
	}
	let { call, nameOf, member }: Props = $props();

	const reports = $derived(
		(call.moderation.reports ?? [])
			.filter((r) => member === undefined || r.memberId === member)
			.toSorted((a, b) => b.at - a.at)
	);
	const keyOf = (r: CameraReportView) => reportedAs(r.memberId, r.screen);
	let openId = $state<string>();
	const opened = $derived(reports.find((r) => keyOf(r) === openId));
	let open = $state(false);
	$effect(() => {
		// A camera judged, here or on another of the Storyteller's devices, closes its view.
		if (open && !opened) open = false;
	});
	/** The camera as it arrives here now, when this phone receives it. */
	const live = $derived(
		opened?.screen
			? call.screen.who === opened.memberId
				? call.screen.picture
				: undefined
			: call.remote.find((m) => m.speaker === opened?.memberId && m.kind === 'video')?.stream
	);
	const clock = $derived(new Intl.DateTimeFormat(locale.current, { timeStyle: 'short' }));
</script>

{#snippet meta(report: CameraReportView)}
	<span class="meta">
		<PlayerBadge name={nameOf(report.memberId) as PlayerName} />
		<time class="clock" datetime={new Date(report.at).toISOString()}>{clock.format(report.at)}</time
		>
	</span>
{/snippet}

{#if reports.length === 0}
	<NoneState icon="reportCamera" text={t('none.reports')} />
{:else}
	<ul class="items" data-testid="camera-reports" aria-label={t('voice.report.list')}>
		{#each reports as report (keyOf(report))}
			<li>
				<button
					type="button"
					class="item"
					data-member={report.memberId}
					data-testid="camera-report"
					onclick={() => {
						openId = keyOf(report);
						open = true;
					}}
				>
					{@render meta(report)}
					<span class="preview">{t('voice.report.count', { count: report.count })}</span>
				</button>
			</li>
		{/each}
	</ul>
{/if}

<Dialog bind:open title={t(opened?.screen ? 'voice.screen.title' : 'voice.report.title')}>
	{#if opened}
		<div class="opened" data-testid="camera-report-opened">
			{@render meta(opened)}
			<figure class="camera" class:screen={opened.screen}>
				{#if live}
					<video
						autoplay
						playsinline
						muted
						class:mirror={!opened.screen && call.mirrored.includes(opened.memberId)}
						aria-label={t(opened.screen ? 'voice.screen.now' : 'voice.report.camera', {
							name: nameOf(opened.memberId)
						})}
						{@attach showPicture(live)}
					></video>
				{:else}
					<NoneState
						as="div"
						icon={opened.screen ? 'shareScreen' : 'cameraOff'}
						text={t('none.picture')}
					/>
				{/if}
			</figure>
			<p class="count">{t('voice.report.count', { count: opened.count })}</p>
		</div>
	{/if}
	{#snippet actions()}
		{#if opened}
			{@const { memberId: who, screen } = opened}
			<div class="actions">
				<Button onclick={() => call.allowCamera(who, screen)}>{t('voice.report.allow')}</Button>
				<Button variant="danger" icon="cameraOff" onclick={() => call.moderate(who, 'camera', true)}
					>{t(screen ? 'voice.screen.turnOff' : 'voice.report.turnOff')}</Button
				>
			</div>
		{/if}
	{/snippet}
</Dialog>

<style>
	.items {
		display: grid;
		list-style: none;
		margin: 0;
		padding: 0;
	}
	/* A row with a line under it, as the inbox's are. */
	li {
		display: grid;
		border-bottom: 1px solid var(--border); /* px-ok: a hairline, as a note's */
	}
	.item {
		display: grid;
		width: 100%;
		min-height: var(--tap-target);
		padding: 0 0 var(--space-2);
		border: 0;
		background: none;
		color: var(--on-surface);
		font: inherit;
		text-align: left;
		cursor: pointer;
		touch-action: manipulation;
	}
	.meta {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--tap-target);
		min-width: 0;
		font-family: var(--font-control);
	}
	.clock {
		color: var(--on-surface-muted);
		font-variant-numeric: tabular-nums;
	}
	.preview {
		padding: var(--space-2) var(--space-3);
		border-radius: var(--radius-md);
		background: var(--surface-selected);
	}
	.item:hover .preview {
		box-shadow: inset 0 0 0 2px var(--border); /* px-ok: the well's ring, as the inbox's */
	}
	.opened {
		display: grid;
		gap: var(--space-2);
		color: var(--on-surface);
	}
	.camera {
		display: grid;
		place-items: center;
		margin: 0;
		aspect-ratio: 4 / 3;
		border-radius: var(--radius-md);
		overflow: hidden;
		background: var(--surface-raised);
	}
	video {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	/* All of a screen, as its words may be anywhere on it. */
	.screen video {
		object-fit: contain;
	}
	/* As everyone else sees it: they chose Mirror my camera. */
	video.mirror {
		transform: scaleX(-1);
	}
	.count {
		margin: 0;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: var(--space-2);
	}
</style>
