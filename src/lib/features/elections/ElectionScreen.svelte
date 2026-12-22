<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { TableView } from '#lib/core/elections/game.ts';
	import { tracksOf, type ElectionRules } from '#lib/core/elections/rules.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import GameLead from '#lib/features/shell/GameLead.svelte';
	import { besidePlacement, rootRem } from '#lib/ui/layout/beside.ts';
	import { PaneChoice } from '#lib/ui/layout/pane-choice.svelte.ts';
	import PaneScreen from '#lib/ui/layout/PaneScreen.svelte';
	import SubjectPane from '#lib/ui/layout/SubjectPane.svelte';
	import CallBeside from '#lib/features/voice/CallBeside.svelte';
	import CallControls from '#lib/features/voice/CallControls.svelte';
	import CameraViewMenu from '#lib/features/voice/CameraViewMenu.svelte';
	import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
	import ElectionBoard from './ElectionBoard.svelte';
	import ElectionHistory from './ElectionHistory.svelte';
	import { cardName, roundName, sideOfCard } from './election-words.ts';

	/**
	 * An election game's one screen, the game screen every game has (PaneScreen): the board with
	 * its tracks, and a pane of Your turn and History beside it, or along the bottom bar on a
	 * phone. Whoever runs the game (the room, or this device passed round) gives it the table's
	 * view and what goes in Your turn, so a player's phone, a shared device and an online player
	 * see one screen.
	 */
	interface Props {
		rules: ElectionRules;
		table: TableView;
		/** What this device's player does now, or the shared device's gate. */
		turn: Snippet;
		testid?: string;
	}

	let { rules, table, turn, testid = 'election' }: Props = $props();

	const PANE = { game: ['turn', 'history'] } as const;
	const choice = new PaneChoice<'game', 'turn' | 'history'>(PANE);

	// The room's call (Trevor, 2026-12-22: video and audio for all games); none on one device
	// passed round. Your microphone and camera are in the top bar beside the pane, and in the
	// middle of a phone's bottom bar, as on every game screen.
	const gameCall = gameCallOf();
	const call = $derived(gameCall?.call);

	let width = $state(0);
	let height = $state(0);
	const placement = $derived(besidePlacement(width, height, rootRem()));
	$effect(() => {
		choice.beside = placement;
	});
</script>

<svelte:window bind:innerWidth={width} bind:innerHeight={height} />

{#snippet toolbar()}
	<GameLead />
	{#if call}
		<span class="call">
			{#if placement && call.on}<CallControls {call} />{/if}
			<CameraViewMenu />
		</span>
	{/if}
{/snippet}

{#snippet callButtons()}{#if call}<CallControls {call} bar />{/if}{/snippet}

{#snippet corner()}
	<span class="corner-name">{rules.name}</span>
	<span data-testid="{testid}-round">{roundName(rules, table)}</span>
{/snippet}

{#snippet counts()}
	<div class="counts" data-testid="{testid}-counts">
		{#each tracksOf(rules) as track (track.card)}
			<span class="count" data-side={sideOfCard(rules, track.card)}
				>{t('elections.count', {
					name: cardName(rules, track.card),
					filled: table.enacted[track.card] ?? 0,
					length: track.length
				})}</span
			>
		{/each}
		<span class="count"
			>{t('elections.count', {
				name: rules.election.words.failShort,
				filled: table.failed,
				length: rules.election.failLimit
			})}</span
		>
	</div>
{/snippet}

{#snippet pane()}
	<div class="pane" data-phone={!placement || undefined}>
		<SubjectPane
			{choice}
			label={t('elections.pane')}
			subjects={[{ value: 'game', label: t('elections.game'), icon: 'script' }]}
			views={() => [
				{ value: 'turn', label: t('elections.turn'), icon: 'vote' },
				{ value: 'history', label: t('elections.history'), icon: 'history' }
			]}
			viewsLabel={(s) => s}
			head={counts}
			testid="{testid}-pane"
		>
			{#snippet panel(view)}
				<div class="view">
					{#if view === 'turn'}{@render turn()}{:else}<ElectionHistory {rules} {table} />{/if}
				</div>
			{/snippet}
		</SubjectPane>
	</div>
{/snippet}

<div class="screen" data-testid={testid}>
	<PaneScreen
		{placement}
		label={t('elections.pane')}
		room="100dvh"
		tabs={[
			{ value: 'board', label: t('elections.board'), icon: 'grimoire' },
			{ value: 'game', label: t('elections.game'), icon: 'script' }
		]}
		value={choice.tab}
		onChoose={(v) => choice.choose(v)}
		barMiddle={call?.on ? callButtons : undefined}
		scroll
		{pane}
		testid="{testid}-screen"
	>
		<CallBeside>
			<ElectionBoard
				{rules}
				{table}
				phone={!placement}
				under={placement === 'under'}
				{corner}
				{toolbar}
			/>
		</CallBeside>
	</PaneScreen>
</div>

<style>
	.screen {
		min-height: 100dvh;
	}
	.pane {
		box-sizing: border-box;
		height: 100%;
		padding: var(--menu-inset) var(--space-3) 0 0;
	}
	.pane[data-phone] {
		padding-inline: var(--space-2);
	}
	.view {
		padding: var(--space-3);
	}
	.call {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		margin-inline-start: auto;
	}
	.corner-name {
		color: var(--accent);
		font-size: 0.95rem;
	}
	.counts {
		display: flex;
		gap: var(--space-1);
		padding: 0 var(--space-2) var(--space-2);
	}
	.count {
		flex: 1;
		min-height: var(--tap-target);
		display: flex;
		align-items: center;
		justify-content: center;
		border-radius: var(--radius-full);
		background: var(--surface-raised);
		box-shadow: var(--button-ring);
		font-size: 0.9rem;
		white-space: nowrap;
	}
	.count[data-side='good'] {
		background: var(--good);
		color: var(--on-good);
	}
	.count[data-side='evil'] {
		background: var(--evil);
		color: var(--on-evil);
	}
</style>
