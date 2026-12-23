<script lang="ts">
	import { onDestroy } from 'svelte';
	import { ALL_RULESETS, rulesetById } from '#lib/core/data/ruleset/index.ts';
	import { MediaQuery } from 'svelte/reactivity';
	import { MAX_ROOMS, STORYTELLER, TOWN } from '#lib/core/sync/room-voice.ts';
	import { normaliseRoomCode } from '#lib/core/sync/room-code.ts';
	import { STORAGE_KEY, type StoredRoom } from '#lib/features/room/host-storage.ts';
	import { deviceKey, lastRoom } from '#lib/features/room/player.svelte.ts';
	import { VoiceCall } from '#lib/features/voice/voice-call.svelte.ts';
	import CallHealth from '#lib/features/voice/CallHealth.svelte';
	import ChatPanel from '#lib/features/voice/chat/ChatPanel.svelte';
	import { unreadCount } from '#lib/features/voice/chat/conversations.ts';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import { readStored } from '#lib/ui/stored.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import ModerationBench from './ModerationBench.svelte';

	// Spike for online play (Trevor, 2026-12-17): a bare test bench for the room's voice and
	// video call, its day rooms and the Storyteller's call. The real screens come after
	// mockups. This device joins as the Storyteller when it hosts the room, else as a player.
	const hosted = readStored<StoredRoom>(STORAGE_KEY);
	let code = $state(hosted?.code ?? lastRoom() ?? '');
	let call = $state<VoiceCall>();
	let own = $state(false);
	$effect(() => call?.ownCaptions.listen(call.voice.stream));
	let roomName = $state('');
	/** Names the models should spell right, comma separated (transcription spike). */
	let words = $state('');
	const wordList = () =>
		words
			.split(',')
			.map((word) => word.trim())
			.filter(Boolean);
	/** Seconds from the end of speech to the text arriving. */
	const delayOf = (line: { endedAt: number; heardAt: number }) =>
		((line.heardAt - line.endedAt) / 1000).toFixed(1);
	const isStoryteller = $derived(call !== undefined && hosted?.code === normaliseRoomCode(code));
	const people = $derived(Object.keys(call?.names ?? {}).filter((id) => id !== STORYTELLER));
	const nameOf = (id: string) => call?.names[id] ?? id.slice(0, 6);
	const roomChoices = $derived([
		{ value: TOWN, label: 'Town' },
		...(call?.view?.rooms ?? []).map((room) => ({ value: room.id, label: room.name }))
	]);
	const gameChoices = ALL_RULESETS.map((game) => ({ value: game.id, label: game.name }));
	let gameId = $state(ALL_RULESETS[0].id);
	/** How the chosen game lets people talk: the game decides, not the Storyteller. */
	const rulesOf = (id: string) => rulesetById(id)?.communication;
	/** Chat beside its list where there is room, as on a laptop; a phone's list, then one chat. */
	const wide = new MediaQuery('min-width: 40rem', false);
	const countChoices = Array.from({ length: MAX_ROOMS + 1 }, (_, n) => ({
		value: String(n),
		label: n ? String(n) : 'None'
	}));
	const capChoices = [
		{ value: '', label: 'Anyone' },
		...Array.from({ length: 11 }, (_, i) => ({ value: String(i + 2), label: String(i + 2) }))
	];
	const roomLabel = (name: string) => (name === TOWN ? 'Town' : name);
	const timeOf = (at: number) =>
		new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
	/** Where a player is, from the room's view: Town unless listed in a room. */
	function whereIs(id: string): string {
		const people = call?.view?.people ?? {};
		return Object.keys(people).find((room) => people[room].includes(id)) ?? TOWN;
	}

	function connect(): void {
		const room = normaliseRoomCode(code);
		if (!room) return;
		call?.stop();
		const host = hosted?.code === room;
		call = VoiceCall.standalone(room, host ? hosted.key : deviceKey(), host ? 'host' : 'player');
	}

	function attach(stream: MediaStream) {
		return (el: HTMLMediaElement) => {
			el.srcObject = stream;
		};
	}

	/** Others' sound and pictures, started by the call's keeper (it knows when a tap is needed). */
	function play(stream: MediaStream) {
		return (el: HTMLMediaElement) => call?.keeper.play(el, stream);
	}

	onDestroy(() => call?.stop());
</script>

<main>
	<h1>Voice spike</h1>
	<p class="hint">
		Test bench for online play: the room decides who hears and sees whom. Joins as the Storyteller
		on the device that hosts the room.
	</p>

	<div class="row">
		<TextField label="Room code" bind:value={code} inputmode="numeric" />
		<Button onclick={connect}>Connect</Button>
	</div>

	{#if call}
		<p data-testid="voice-status">
			{isStoryteller ? 'Storyteller' : 'Player'}: {call.status}{call.problem
				? `. ${call.problem}`
				: ''}
		</p>

		{#if isStoryteller}
			<section>
				<h2>Storyteller</h2>
				<Toggle
					label="Voice and video on"
					checked={call.on}
					onChange={(on) => call?.control({ type: 'voice-on', on })}
				/>
				{#if call.view}
					<Toggle
						label="Night"
						checked={call.view.phase === 'night'}
						onChange={(night) => call?.setPhase(night ? 'night' : 'day')}
					/>
					<Toggle
						label="Listen in to rooms"
						checked={false}
						onChange={(on) => call?.control({ type: 'voice-listen', on })}
					/>
					<!-- The game's rules decide how people talk, not the Storyteller. -->
					<Select
						label="Game"
						value={gameId}
						options={gameChoices}
						onChange={(id) => {
							gameId = id;
							const rules = rulesOf(id);
							if (rules) call?.control({ type: 'voice-communication', rules });
						}}
					/>
					<div class="row">
						<TextField label="New room" bind:value={roomName} />
						<Button
							onclick={() => {
								call?.control({ type: 'voice-open-room', name: roomName });
								roomName = '';
							}}>Open</Button
						>
					</div>
					<Select
						label="Rooms besides Town"
						value={String(call.view.rooms.length)}
						options={countChoices}
						onChange={(n) => call?.control({ type: 'voice-rooms', count: Number(n) })}
					/>
					<Toggle
						label="Players move themselves"
						checked={!call.view.movementLocked}
						onChange={(free) => call?.control({ type: 'voice-movement', free })}
					/>
					<Button onclick={() => call?.control({ type: 'voice-all-to-town' })}
						>Everyone to Town</Button
					>
					<h3>Move players</h3>
					{#each people as id (id)}
						<Select
							label={nameOf(id)}
							value={whereIs(id)}
							options={roomChoices}
							onChange={(room) => call?.move(room, id)}
						/>
					{/each}
					<h3>Talk privately with</h3>
					{#each people as id (id)}
						<Toggle
							label={nameOf(id)}
							checked={call.view.call?.includes(id) ?? false}
							onChange={(on) => {
								const now = call?.view?.call ?? [];
								call?.control({
									type: 'voice-call',
									members: on ? [...now, id] : now.filter((m) => m !== id)
								});
							}}
						/>
					{/each}
				{/if}
			</section>
		{/if}

		{#if call.view}
			<section>
				<h2>{call.view.phase === 'night' ? 'Night' : 'Day'}</h2>
				{#if call.view.called}<p>The Storyteller is talking with you.</p>{/if}
				{#if call.view.movementLocked && !isStoryteller}<p>
						The Storyteller moves people between rooms.
					</p>{/if}
				<ul class="rooms">
					<li>
						<strong>Town</strong>
						{#if call.view.here !== TOWN && !isStoryteller && !call.view.movementLocked}
							<Button onclick={() => call?.move(TOWN)}>Go</Button>
						{/if}
					</li>
					{#each call.view.rooms as room (room.id)}
						<li>
							<strong>{room.name}</strong>
							<span>{(call.view.people[room.id] ?? []).map(nameOf).join(', ') || 'None'}</span>
							{#if !isStoryteller && call.view.here !== room.id && !call.view.movementLocked}
								<Button onclick={() => call?.move(room.id)}>Go</Button>
							{/if}
							{#if isStoryteller}
								<Select
									label="Holds"
									value={room.cap ? String(room.cap) : ''}
									options={capChoices}
									onChange={(cap) =>
										call?.control(
											cap
												? { type: 'voice-room-cap', room: room.id, cap: Number(cap) }
												: { type: 'voice-room-cap', room: room.id }
										)}
								/>
								<Button onclick={() => call?.control({ type: 'voice-close-room', room: room.id })}
									>Close</Button
								>
							{/if}
						</li>
					{/each}
				</ul>
			</section>
		{/if}

		{#if isStoryteller}
			<section>
				<h2>Who went where</h2>
				<Button onclick={() => call?.control({ type: 'voice-history' })}>Refresh</Button>
				<ol class="moves" data-testid="voice-moves">
					{#each call.moves as move, i (i)}
						<li>
							{timeOf(move.at)}: {nameOf(move.who)}, {roomLabel(move.from)} to {roomLabel(
								move.to
							)}{move.by === 'storyteller' ? ', moved by the Storyteller' : ''}
						</li>
					{:else}
						<li>None</li>
					{/each}
				</ol>
			</section>
		{/if}

		<section>
			<h2>Call</h2>
			{#if call.status === 'ready'}
				<div class="row">
					<Button onclick={() => call?.join({ mic: true, camera: false })}
						>Join with microphone</Button
					>
					<Button onclick={() => call?.join({ mic: true, camera: true })}>Join with camera</Button>
					<Button onclick={() => call?.join({ mic: false, camera: false })}>Microphone off</Button>
				</div>
			{:else if call.status === 'in'}
				<div class="row">
					<Toggle
						label="Microphone off"
						checked={call.muted.audio}
						onChange={(m) => call?.mute('audio', m)}
					/>
					<Toggle
						label="Camera off"
						checked={call.muted.video}
						onChange={(m) => call?.mute('video', m)}
					/>
					<Button onclick={() => call?.leave()}>Leave</Button>
				</div>
			{/if}
			<CallHealth keeper={call.keeper} />
			<ul class="tiles" data-testid="voice-tiles">
				{#if call.local}
					<li>
						<video
							muted
							autoplay
							playsinline
							class:mirrored={call.keeper.picked.mirror === true}
							data-testid="call-self"
							{@attach attach(call.local)}
						></video>
						<span>You</span>
					</li>
				{/if}
				{#each call.remote as media (media.mid)}
					<li
						data-speaker={media.speaker}
						data-kind={media.kind}
						class:spotlit={media.kind === 'video' && call.spotlit === media.speaker}
					>
						{#if media.kind === 'video'}
							<video
								autoplay
								playsinline
								muted
								class:mirrored={call.mirrored.includes(media.speaker)}
								{@attach play(media.stream)}
							></video>
							<Button
								variant="quiet"
								onclick={() =>
									call?.spotlight(call.spotlit === media.speaker ? undefined : media.speaker)}
							>
								{call.spotlit === media.speaker ? 'Back to small' : 'Spotlight'}
							</Button>
						{:else}
							<audio autoplay {@attach play(media.stream)}></audio>
						{/if}
						<span>{nameOf(media.speaker)} ({media.kind})</span>
					</li>
				{/each}
			</ul>
		</section>

		<ModerationBench {call} {isStoryteller} {people} {nameOf} />

		<section>
			<h2>Transcription</h2>
			{#if isStoryteller}
				<TextField
					label="Names to spell right"
					bind:value={words}
					disabled={!call.captions.state.available}
				/>
				<Button
					disabled={!call.captions.state.available}
					onclick={() => call?.captions.spell(wordList())}>Send names</Button
				>
				<Toggle
					label="Keep transcripts after the game"
					checked={call.captions.state.kept}
					disabled={!call.captions.state.available}
					onChange={(on) => call?.captions.keep(on)}
				/>
			{/if}
			<!-- Said before anyone opts in: whether what they say outlasts the game. -->
			<p class="hint" data-testid="voice-transcript-kept">
				{call.captions.state.kept
					? 'Each device keeps the lines it heard after the game'
					: 'Lines are forgotten when the game ends'}
			</p>
			<Toggle
				label="Show captions"
				checked={call.captions.state.reading}
				disabled={!call.captions.state.available}
				onChange={(on) => call?.captions.read(on)}
			/>
			<Toggle
				label="Caption my voice"
				checked={call.captions.state.me}
				disabled={!call.captions.state.available}
				onChange={(on) => call?.captions.captionMe(on)}
			/>
			<Toggle
				label="My device sends its own captions"
				checked={own}
				disabled={!call.captions.state.available}
				onChange={(on) => {
					own = on;
					call?.control({ type: 'voice-caption-own', on });
				}}
			/>
			<p class="hint" data-testid="voice-own-sent">{call.ownCaptions.report}</p>
			<p class="hint" data-testid="voice-transcribing">
				{call.captions.state.speakers.length
					? `Captions on for ${call.captions.state.speakers.map(nameOf).join(', ')}`
					: 'Captions on for None'}
			</p>
			<ol class="chat" data-testid="voice-transcript">
				{#each call.captions.lines as line (line.id)}
					<li
						data-speaker={line.speaker}
						data-model={line.model}
						data-started={line.startedAt}
						data-ended={line.endedAt}
						data-heard={line.heardAt}
					>
						<strong>{nameOf(line.speaker)}</strong>
						<span class="hint">{line.model}, {timeOf(line.startedAt)}, {delayOf(line)} s</span>
						<p>{line.text}</p>
					</li>
				{:else}
					<li class="hint">None</li>
				{/each}
			</ol>
		</section>

		<section>
			<h2>Chat <CountBadge count={unreadCount(call, call.chatRead)} testid="chat-unread-all" /></h2>
			<div class="chat-box">
				<ChatPanel {call} layout={wide.current ? 'wide' : 'narrow'} />
			</div>
		</section>
	{/if}
</main>

<style>
	main {
		display: grid;
		gap: calc(var(--u) * 2);
		padding: calc(var(--u) * 2);
		max-inline-size: 60rem;
	}
	.hint {
		color: var(--on-surface-muted);
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--u);
		align-items: end;
	}
	.rooms,
	.moves,
	.tiles {
		list-style: none;
		padding: 0;
		display: grid;
		gap: var(--u);
	}
	.rooms li {
		display: flex;
		gap: var(--u);
		align-items: center;
	}
	.chat-box {
		block-size: 70dvh;
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		overflow: hidden;
	}
	.tiles {
		grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr));
	}
	.tiles li {
		display: grid;
		gap: calc(var(--u) / 2);
	}
	.tiles li.spotlit {
		grid-column: 1 / -1;
	}
	/* Mirror my camera: every phone swaps this picture's left and right (voice-call.svelte.ts). */
	video.mirrored {
		transform: scaleX(-1);
	}
	video {
		inline-size: 100%;
		aspect-ratio: 4 / 3;
		background: var(--surface-hover);
		border-radius: var(--radius-sm);
	}
</style>
