<script lang="ts">
	import type { KeptRecording } from '#lib/core/record/kept.ts';
	import type { RecordingListing } from '#lib/core/record/recording.ts';
	import type { VoiceCall } from '#lib/features/voice/voice-call.svelte.ts';
	import {
		deleteMyVoice,
		keptRecordings,
		lineAudio,
		listRecording
	} from '#lib/features/voice/recordings.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';

	// Test bench for recording a game's call (hidden, test builds only; Trevor picked "A. Server
	// records voices" on 2026-12-18): the Storyteller's switch, each person's agreement, the mark
	// everyone sees, and playing back only the lines this device heard live.
	interface Props {
		call: VoiceCall;
		isStoryteller: boolean;
		nameOf: (id: string) => string;
		timeOf: (at: number) => string;
	}
	let { call, isStoryteller, nameOf, timeOf }: Props = $props();

	const rec = $derived(call.recording);
	/** The recordings this device can play back; read again when the call gives it a new one. */
	const kept = $derived.by(() => {
		void rec.recording;
		return keptRecordings();
	});
	let open = $state<{ kept: KeptRecording; listing?: RecordingListing; deleted?: number }>();
	let playing = $state<string>();

	async function show(recording: KeptRecording) {
		open = { kept: recording, listing: await listRecording(recording) };
	}

	async function play(lineIds: string[]) {
		if (!open) return;
		for (const lineId of lineIds) {
			const url = await lineAudio(open.kept, lineId);
			if (!url) continue;
			playing = lineId;
			const audio = new Audio(url);
			await new Promise<void>((done) => {
				audio.onended = audio.onerror = () => done();
				void audio.play().catch(() => done());
			});
			URL.revokeObjectURL(url);
		}
		playing = undefined;
	}

	async function forgetMe() {
		if (!open) return;
		const deleted = await deleteMyVoice(open.kept);
		open = { kept: open.kept, listing: await listRecording(open.kept), deleted };
	}
</script>

<section>
	<h2>Recording</h2>
	{#if rec.on}
		<p class="mark" data-testid="recording-mark">Recording</p>
	{/if}
	{#if isStoryteller}
		<Toggle
			label="Recording on"
			checked={rec.on}
			disabled={!rec.available}
			onChange={(on) => call.control({ type: 'voice-record', on })}
		/>
	{/if}
	<!-- The test bench says yes to 18 or over with the switch; the game's own dialog asks it. -->
	<Toggle
		label="Record my voice"
		checked={rec.me}
		disabled={!rec.on}
		onChange={(on) =>
			call.control({ type: 'voice-record-me', voice: on, camera: rec.camera, adult: true })}
	/>
	<p class="hint" data-testid="voice-recording">
		{rec.speakers.length ? `Recording ${rec.speakers.map(nameOf).join(', ')}` : 'Recording None'}
	</p>
	<h3>Recordings on this device</h3>
	<ul class="list" data-testid="recordings">
		{#each kept as recording (recording.id)}
			<li>
				<span>{timeOf(recording.at)}</span>
				<Button variant="quiet" data-testid="recording-open" onclick={() => show(recording)}>
					Open
				</Button>
			</li>
		{:else}
			<li class="hint">None</li>
		{/each}
	</ul>
	{#if open}
		{@const listing = open.listing}
		{#if !listing}
			<p class="hint" data-testid="recording-gone">Recording gone</p>
		{:else}
			<div class="row">
				<Button
					disabled={!listing.lines.length || playing !== undefined}
					data-testid="recording-play-all"
					onclick={() => play(listing.lines.map((line) => line.id))}
				>
					Play all
				</Button>
				<Button variant="danger" data-testid="recording-delete-mine" onclick={forgetMe}>
					Delete my voice
				</Button>
			</div>
			{#if open.deleted !== undefined}
				<p class="hint" data-testid="recording-deleted">Lines deleted: {open.deleted}</p>
			{/if}
			{#if listing.timeline !== undefined}
				<p class="hint" data-testid="recording-timeline">
					Game timeline: {listing.timeline ? 'Added' : 'None'}
				</p>
			{/if}
			<ol class="list" data-testid="recording-lines">
				{#each listing.lines as line (line.id)}
					<li
						data-speaker={line.speaker}
						data-started={line.startedAt}
						data-ended={line.endedAt}
						class:playing={playing === line.id}
					>
						<strong>{listing.names[line.speaker] ?? nameOf(line.speaker)}</strong>
						<span class="hint">
							{timeOf(line.startedAt)}, {((line.endedAt - line.startedAt) / 1000).toFixed(1)} s
						</span>
						<Button
							variant="quiet"
							disabled={playing !== undefined}
							onclick={() => play([line.id])}
						>
							Play
						</Button>
					</li>
				{:else}
					<li class="hint">None</li>
				{/each}
			</ol>
		{/if}
	{/if}
</section>

<style>
	.hint {
		color: var(--on-surface-muted);
	}
	.mark {
		color: var(--evil-text);
		font-weight: 700;
	}
	.row,
	.list li {
		display: flex;
		flex-wrap: wrap;
		gap: var(--u);
		align-items: center;
	}
	.list {
		list-style: none;
		padding: 0;
		display: grid;
		gap: var(--u);
	}
	.playing {
		background: var(--surface-hover);
	}
</style>
