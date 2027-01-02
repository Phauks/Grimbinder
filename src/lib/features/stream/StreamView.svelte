<script lang="ts">
	import * as dayTimers from '#lib/core/rules/day/day-timer.ts';
	import { parsePlayersPhase } from '#lib/core/rules/game-phase.ts';
	import type { StreamedTable } from '#lib/core/stream/stream-table.ts';
	import type { ShownStream } from '#lib/core/stream/stream-view.ts';
	import { parsePublicLook } from '#lib/core/sync/public-projection.ts';
	import { roomImagePath } from '#lib/core/sync/room-images.ts';
	import BoardBackdrop from '#lib/features/board/BoardBackdrop.svelte';
	import { roomBackground } from '#lib/features/board/room-background.svelte.ts';
	import { drawnLook } from '#lib/features/board/shared-look.ts';
	import PlayersDayStatus from '#lib/features/day/PlayersDayStatus.svelte';
	import { gameName } from '#lib/features/room/choice-name.ts';
	import AppName from '#lib/features/shell/AppName.svelte';
	import type { RemoteMedia } from '#lib/features/voice/voice-call.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import StreamAtTable from './StreamAtTable.svelte';
	import StreamFace from './StreamFace.svelte';
	import StreamRing from './StreamRing.svelte';
	import StreamRows from './StreamRows.svelte';
	import StreamSound from './StreamSound.svelte';
	import { seatedFaces, storytellerFace } from './stream-people.ts';

	/**
	 * What viewers of a streamed game see: the table, the day and its timer, the game's name, and
	 * who is alive. All sizes follow the page's own (`--v`, a hundredth of a 16 to 9 screen), so
	 * it looks the same at any size OBS gives it.
	 */
	interface Props {
		view: ShownStream;
		/** What lies on the open table, when that is what is streamed. */
		table?: StreamedTable;
		code: string;
		media: readonly RemoteMedia[];
		/** The browser's counts of the page's connection, while there is one. */
		stats: () => Promise<RTCStatsReport> | undefined;
	}
	let { view, table, code, media, stats }: Props = $props();

	let speaking = $state<readonly string[]>([]);
	const seats = $derived(seatedFaces(view, code, media));
	const storyteller = $derived(storytellerFace(view, code, media));
	const phase = $derived(parsePlayersPhase(view.board?.now));
	const timer = $derived(dayTimers.parsePublicTimer(view.board?.timer));
	const look = $derived(drawnLook(parsePublicLook(view.board?.look)));

	const title = $derived(
		view.table
			? (view.table.name ?? t('open-table.title'))
			: view.party
				? (view.party.file?.name ?? gameName(view.party.kind))
				: view.script
	);
	const alive = $derived(view.seats.filter((s) => !s.dead).length);
	const ghosts = $derived(view.seats.filter((s) => s.dead && s.ghostVote !== 'used').length);
	const standing = $derived(
		view.party || view.table || !view.seats.length
			? t('stream.page.players', { count: view.seats.length })
			: ghosts
				? t(ghosts === 1 ? 'stream.page.aliveGhost' : 'stream.page.aliveGhosts', {
						alive,
						ghosts
					})
				: t('stream.page.alive', { alive })
	);
</script>

<main
	class="stream"
	data-layout={view.table ? 'open-table' : view.layout}
	data-testid="stream-view"
>
	<BoardBackdrop
		contained
		url={look.image ? roomImagePath(code, look.image) : undefined}
		layers={roomBackground.of(code, look.layers)}
		vignette={look.vignette}
		night={phase?.kind === 'night'}
	/>
	{#if view.table}<StreamAtTable {view} {table} {seats} {speaking} {code} />
	{:else if view.layout === 'rows'}<StreamRows {view} {seats} {storyteller} {speaking} />
	{:else}<StreamRing {view} {seats} {storyteller} {speaking} />{/if}
	{#if phase}<div class="corner day"><PlayersDayStatus {phase} {timer} /></div>{/if}
	{#if view.chat}<div class="corner chat" data-testid="stream-chat">
			<strong>{view.chat.title}</strong>
			<span>{t('twitch.page.how')}</span>
			<span class="sub">{t('twitch.page.voters', { count: view.chat.voters })}</span>
		</div>{/if}
	<div class="corner app"><AppName /></div>
	<div class="corner game">
		{#if title}<span class="title" data-testid="stream-title">{title}</span>{/if}
		<span class="sub">{standing}</span>
	</div>
	{#if storyteller && view.layout !== 'rows'}<div
			class="corner teller"
			data-testid="stream-storyteller"
		>
			<span
				class="disc"
				data-speaking={(storyteller.speaker && speaking.includes(storyteller.speaker)) || undefined}
				><StreamFace face={storyteller} /></span
			>
			<span class="name">{storyteller.name}</span>
			{#if storyteller.speaker}<span class="sub">{t('voice.call.storyteller')}</span>{/if}
		</div>{/if}
	<StreamSound {media} bind:speaking {stats} />
</main>

<style>
	/* Everything the app sizes in rem follows the page's size too, and nothing scrolls. */
	:global(html:has(> body main.stream)) {
		font-size: calc(1.1 * min(1vw, 1.7778vh));
		scrollbar-gutter: auto;
	}
	.stream {
		--v: min(1vw, 1.7778vh);
		position: fixed;
		inset: 0;
		overflow: hidden;
		isolation: isolate;
		background: var(--surface);
		color: var(--on-surface);
		font-size: calc(1.5 * var(--v));
	}
	.corner {
		position: absolute;
		display: grid;
		line-height: calc(1.3 * var(--line-spacing));
	}
	.day {
		inset: calc(2.2 * var(--v)) auto auto calc(2.4 * var(--v));
		font-size: calc(1.9 * var(--v));
	}
	/* Under the day, clear of the seats. */
	.chat {
		inset: calc(8 * var(--v)) auto auto calc(2.4 * var(--v));
		max-inline-size: calc(17 * var(--v));
	}
	.chat strong {
		color: var(--heading);
		font-size: calc(1.7 * var(--v));
	}
	.app {
		inset: calc(2.2 * var(--v)) calc(2.4 * var(--v)) auto auto;
		--logo-height: calc(5 * var(--v));
	}
	.game {
		inset: auto auto calc(2.2 * var(--v)) calc(2.4 * var(--v));
		max-inline-size: calc(24 * var(--v));
	}
	/* In rows, everything about the game is one line over the faces. */
	[data-layout='rows'] > .day {
		inset-block-start: calc(1.6 * var(--v));
	}
	[data-layout='rows'] > .chat {
		inset: calc(2.4 * var(--v)) auto auto calc(15 * var(--v));
		max-inline-size: none;
		font-size: calc(1.2 * var(--v));
	}
	[data-layout='rows'] > .chat > :is(strong, .sub) {
		display: none;
	}
	[data-layout='rows'] > .app {
		inset-block-start: calc(1 * var(--v));
	}
	[data-layout='rows'] > .game {
		inset: calc(1.2 * var(--v)) auto auto 50%;
		translate: -50% 0;
		justify-items: center;
	}
	/* Everything about a game on the open table is one line over it. */
	[data-layout='open-table'] > .app {
		inset-block-start: calc(1.4 * var(--v));
	}
	[data-layout='open-table'] > .game {
		inset: calc(1.6 * var(--v)) auto auto calc(2.4 * var(--v));
		max-inline-size: calc(32 * var(--v));
	}
	[data-layout='open-table'] .title {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	[data-layout='open-table'] > .chat {
		inset: calc(1.6 * var(--v)) auto auto calc(38 * var(--v));
		max-inline-size: calc(36 * var(--v));
	}
	[data-layout='open-table'] > .chat > .sub {
		display: none;
	}
	.title {
		color: var(--heading);
		font-family: var(--font-heading);
		font-size: calc(1.9 * var(--v));
		font-weight: 700;
	}
	.sub {
		color: var(--on-surface-muted);
		font-size: calc(1.25 * var(--v));
	}
	.teller {
		inset: auto calc(2.4 * var(--v)) calc(1.8 * var(--v)) auto;
		justify-items: center;
	}
	.disc {
		display: block;
		inline-size: calc(8.4 * var(--v));
		block-size: calc(8.4 * var(--v));
		border-radius: 50%;
	}
	.disc[data-speaking] {
		box-shadow: 0 0 0 calc(0.42 * var(--v)) var(--call-speaking);
	}
	.teller .name {
		font-family: var(--font-player);
		font-weight: 600;
	}
</style>
