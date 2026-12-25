<script lang="ts">
	import { onDestroy } from 'svelte';
	import type { KeptKeys } from '#lib/core/record/kept.ts';
	import { clipAt, lengthOf, sinceStart } from '#lib/core/record/playback.ts';
	import type { RecordingListing } from '#lib/core/record/recording.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ItemRow from '#lib/ui/layout/ItemRow.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { reportDialog } from '#lib/features/reports/report-dialog.svelte.ts';
	import { RECORDING_CHAT } from '#lib/core/protocol/reports/reports-protocol.ts';
	import {
		clipPath,
		keptKeys,
		linePath,
		listRecording,
		recordedFile,
		SIGNED_IN
	} from '../recordings.ts';

	/**
	 * One recording played back (mockup play-*.png in online-play/recording/pro-mockups): the
	 * lines this person may hear, one after another, with the talker's camera above when it was
	 * filmed. A moment's row plays from there. The picture keeps its place when there is no clip,
	 * so nothing moves as people take turns.
	 */
	let { id }: { id: string } = $props();

	/** This device's keys, or with none, the sign-in of the Pro member who owns it. */
	const kept: KeptKeys = $derived(
		keptKeys().find((r) => r.id === id) ?? { id, keys: [SIGNED_IN], at: Date.now() }
	);
	/** Undefined while loading; 'gone' when the server says so (no key, and not the owner). */
	let answer = $state<RecordingListing | 'gone' | null | undefined>();
	$effect(() => {
		void listRecording(kept).then((l) => (answer = l ?? null));
	});
	const listing = $derived(typeof answer === 'object' && answer ? answer : undefined);

	let at = $state(-1);
	let playing = $state(false);
	let audio = $state<HTMLAudioElement>();
	let video = $state<HTMLVideoElement>();
	let filmed = $state(false);

	/** Files fetched once and freed on leaving: the key travels in a header, not the address. */
	// Not state: nothing on screen reads it.
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	const files = new Map<string, Promise<string | undefined>>();
	const file = (path: string) => {
		if (!files.has(path)) files.set(path, recordedFile(kept, path));
		return files.get(path)!;
	};
	onDestroy(() => {
		for (const url of files.values()) void url.then((u) => u && URL.revokeObjectURL(u));
	});

	async function play(index: number): Promise<void> {
		const lines = listing?.lines ?? [];
		const line = lines[index];
		if (!line || !audio) return stop();
		at = index;
		playing = true;
		const next = lines[index + 1];
		if (next) void file(linePath(next.id));
		const found = clipAt(listing?.clips ?? [], line.speaker, line.startedAt);
		filmed = !!found;
		if (found && video) {
			const src = await file(clipPath(found.clip.speaker, found.clip.startedAt));
			if (src && video.src !== src) video.src = src;
			if (src) {
				video.currentTime = found.offset / 1000;
				void video.play().catch(() => {});
			} else filmed = false;
		}
		const src = await file(linePath(line.id));
		if (at !== index || !playing) return;
		if (!src) return void play(index + 1);
		audio.src = src;
		await audio.play().catch(stop);
	}

	function stop(): void {
		playing = false;
		audio?.pause();
		video?.pause();
	}

	/** Something in it that shouldn't be kept: an admin can delete the whole recording. */
	function report(): void {
		stop();
		reportDialog.show({
			kind: 'removal',
			title: t('reports.about.recording'),
			message: { chat: RECORDING_CHAT, line: id }
		});
	}

	const current = $derived(listing?.lines[at]);
	const now = $derived(current && listing ? current.startedAt - listing.startedAt : 0);
</script>

<Page title={t('voice.recordings.title')}>
	{#snippet subtitle()}
		{listing?.all ? t('voice.recordings.all') : t('voice.recordings.heard')}
	{/snippet}
	<figure class="screen" data-testid="recording-screen">
		<!-- The moments below are what was said; the clip has no sound of its own. -->
		<video bind:this={video} muted playsinline class:shown={filmed}></video>
		{#if !filmed}
			<figcaption>
				{current ? listing?.names[current.speaker] : t('voice.recordings.noCamera')}
			</figcaption>
		{/if}
	</figure>
	<div class="bar">
		<IconButton
			icon={playing ? 'recordingPause' : 'recordingPlay'}
			label={playing ? t('voice.recordings.pause') : t('voice.recordings.play')}
			disabled={!listing?.lines.length}
			onclick={() => (playing ? stop() : play(Math.max(0, at)))}
		/>
		<span data-testid="recording-at">
			{t('voice.recordings.at', {
				at: sinceStart(now),
				length: sinceStart(listing ? lengthOf(listing) : 0)
			})}
		</span>
		<span class="end">
			<IconButton
				icon="report"
				label={t('voice.recordings.report')}
				disabled={!listing}
				onclick={report}
			/>
		</span>
	</div>
	<audio bind:this={audio} onended={() => play(at + 1)}></audio>
	<ul class="rows" data-testid="recording-moments">
		{#if !listing}
			<li class="loading">
				{t(
					answer === undefined
						? 'voice.recordings.loading'
						: answer === 'gone'
							? 'voice.recordings.gone'
							: 'voice.recordings.failed'
				)}
			</li>
		{:else}
			{#each listing?.lines ?? [] as line, index (line.id)}
				<ItemRow
					icon="sound"
					name={listing?.names[line.speaker] ?? line.speaker}
					line={sinceStart(line.startedAt - (listing?.startedAt ?? 0))}
					onclick={() => play(index)}
					have={index === at}
				>
					{#snippet state()}
						{#if index === at}{t('voice.recordings.playing')}{/if}
					{/snippet}
				</ItemRow>
			{:else}
				<NoneState as="li" icon="sound" text={t('none.lines')} />
			{/each}
		{/if}
	</ul>
</Page>

<style>
	.screen {
		margin: 0;
		aspect-ratio: 4 / 3;
		max-block-size: 45vh;
		display: grid;
		place-items: center;
		border-radius: var(--radius-md);
		background: var(--surface-raised);
		overflow: hidden;
	}
	.screen > * {
		grid-area: 1 / 1;
	}
	video {
		inline-size: 100%;
		block-size: 100%;
		object-fit: contain;
		visibility: hidden;
	}
	video.shown {
		visibility: visible;
	}
	figcaption {
		color: var(--on-surface-muted);
		font-family: var(--font-heading);
		font-size: 1.25rem;
	}
	.bar {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin-block: var(--space-2);
		font-variant-numeric: tabular-nums;
	}
	.end {
		margin-inline-start: auto;
	}
	.rows {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
	}
	.loading {
		color: var(--on-surface-muted);
	}
</style>
