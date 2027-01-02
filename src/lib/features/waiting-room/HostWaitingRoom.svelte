<script lang="ts">
	import { NO_FEATURES } from '#lib/core/data/ruleset/features.ts';
	import { STORYTELLER } from '#lib/core/sync/room-voice.ts';
	import { roomHost } from '#lib/features/room/host.svelte.ts';
	import PeopleList from '#lib/features/room/PeopleList.svelte';
	import { playerName } from '#lib/features/room/room-memory.svelte.ts';
	import TableGameScreen from '#lib/features/table-game/TableGameScreen.svelte';
	import { everyoneElse } from '#lib/features/voice/call-faces.ts';
	import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import WaitingRows from './WaitingRows.svelte';
	import { waitingCount, waitingSeats } from './waiting-seats.ts';

	/**
	 * The waiting room with the Storyteller in it (Trevor, 2026-12-23, picked "A: A place you go
	 * into"): the table turns to the people waiting, to see, hear and write to them, until Back.
	 * It covers the Room or the game it was opened from, which goes on under it, out of reach.
	 */
	const host = roomHost();
	const { waiting } = host;
	const gameCall = gameCallOf();
	/** Everyone in the room meanwhile, by the names its own call has. */
	const inRoom = $derived(
		everyoneElse(gameCall?.main?.names ?? {}, undefined)
			.filter(({ id, name }) => id !== STORYTELLER && name)
			.map(({ id, name }) => ({ id, name, picture: gameCall?.main?.pictures[id] }))
	);
	const before = $derived(!!host.lobby?.open);
	const seats = $derived(
		waitingSeats(
			host.code ?? '',
			waiting.people,
			{ name: playerName.current || t('room.lobby.storyteller') },
			STORYTELLER
		)
	);

	/** Nothing under it takes a tap or the focus. */
	function covers(node: HTMLElement) {
		const under = [...(node.parentElement?.children ?? [])].filter(
			(other): other is HTMLElement =>
				other !== node && other instanceof HTMLElement && !other.inert
		);
		for (const other of under) other.inert = true;
		return () => {
			for (const other of under) other.inert = false;
		};
	}
	// Leaving the screen it covers is leaving the waiting room too.
	$effect(() => () => waiting.enter(false));
</script>

{#snippet centre()}
	<p class="who">{t('room.waiting.title')}</p>
	<p class="lead">{t(before ? 'room.waiting.apart' : 'room.waiting.apartGame')}</p>
{/snippet}
{#snippet turn()}
	<div><WaitingRows /></div>
	<div class="actions">
		<Button icon="players" disabled={!waiting.people.length} onclick={() => waiting.letEveryoneIn()}
			>{t('room.waiting.letAllIn')}</Button
		>
		<Button
			variant="accent"
			icon="back"
			data-way-back
			data-testid="waiting-back"
			onclick={() => waiting.enter(false)}
			>{t(before ? 'room.waiting.back' : 'room.waiting.backGame')}</Button
		>
	</div>
{/snippet}
{#snippet people()}<PeopleList people={inRoom} hosting={false} testid="waiting-inside" />{/snippet}

<div class="cover page-cover" data-testid="waiting-cover" {@attach covers}>
	<div class="scroll" {@attach moreGlow}>
		<TableGameScreen
			features={NO_FEATURES}
			name={t('room.waiting.title')}
			status={waitingCount(waiting.people.length)}
			phase="waiting"
			{seats}
			{centre}
			{turn}
			turnView={{ label: t('room.waiting.view'), icon: 'room' }}
			{people}
			testid="waiting-room"
		/>
	</div>
</div>

<style>
	.cover {
		position: fixed;
		inset: 0;
		inset-inline-start: var(--page-start, 0rem);
		z-index: var(--z-banner);
	}
	.scroll {
		block-size: 100%;
		overflow-y: auto;
	}
	.who,
	.lead {
		text-align: center;
		text-wrap: balance;
	}
</style>
