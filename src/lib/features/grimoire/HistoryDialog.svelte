<script lang="ts">
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Select from '#lib/ui/primitives/Select.svelte';
	import SeatBadge from '#lib/features/board/SeatBadge.svelte';
	import type { PlayerName } from '#lib/core/data/index.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import type { Grimoire } from './grimoire.svelte.ts';
	import { historyItems, historyStage, itemSeats, type HistoryItem } from './history.ts';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import AlignmentPill from '#lib/features/board/AlignmentPill.svelte';
	import type { EndedGame } from '#lib/features/board/device-notes.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import { endReasonLabel } from '#lib/features/game/end-reason-label.ts';
	import { winnerText } from '#lib/features/reference/game-words.svelte.ts';
	import { endReasonCharacter } from '#lib/core/rules/game-end/end-reason.ts';
	import { phaseText } from '#lib/features/reference/phase-text.ts';
	import HistoryLine from './HistoryLine.svelte';
	import type { SeatId } from '#lib/core/model/index.ts';

	interface Props {
		open?: boolean;
		grimoire: Grimoire;
		/**
		 * In the Storyteller's pane, beside the board, rather than over it (Trevor, 2026-11-18:
		 * "make it populate in the right sidebar, so that you can see both at the same time").
		 */
		inline?: boolean;
		/** How the game ended, once it is over: History's newest line (Trevor, 2026-12-23). */
		ended?: EndedGame;
	}

	let { open = $bindable(false), grimoire, inline = false, ended }: Props = $props();
	/** Shown: in the pane, whenever the view is; otherwise while the dialog is open. */
	const visible = $derived(inline || open);

	const characters = $derived(grimoire.open.characters);
	const cursor = $derived(grimoire.open.session.log.cursor);
	const viewOnly = $derived(grimoire.open.viewOnly);
	const savedCursor = $derived(grimoire.open.savedCursor);
	// Only built while open: it replays the whole log.
	const items = $derived(
		visible ? historyItems(grimoire.open.session.log.entries, cursor, characters, savedCursor) : []
	);
	// ── Filter by player (Trevor, 2026-10-19; by character before, 2026-10-16): any of those
	// chosen, from one drop-down. A seat stays one player when its character changes, and two
	// seats with the same character stay two. ──
	let chosenSeats = $state<SeatId[]>([]);
	$effect(() => {
		if (!visible) chosenSeats = [];
	});
	/** Every seat History names: in seating order, then seats since removed. */
	const named = $derived.by(() => {
		const all = new Set(items.flatMap(itemSeats));
		const seated = grimoire.game.seating.filter((id) => all.has(id));
		return [...seated, ...[...all].filter((id) => !seated.includes(id))];
	});
	/** A seat's name now, or the newest name History has for a removed seat. */
	function seatLabel(seatId: SeatId): PlayerName {
		const game = grimoire.game;
		const number = game.seating.indexOf(seatId) + 1;
		if (number > 0) return game.seats[seatId]?.playerName ?? t('common.seat', { number });
		for (const item of items)
			for (const part of item.parts)
				if (part.kind === 'seat' && part.seatId === seatId) return part.name;
		return 'A seat';
	}
	const shown = $derived(
		chosenSeats.length === 0
			? items
			: items.filter((item) => itemSeats(item).some((id) => chosenSeats.includes(id)))
	);
	/** The shown lines by the stage they were made in, newest stage first (historyStage). */
	const stages = $derived.by(() => {
		const { starts } = grimoire;
		const out: { key: string; title: string; setup: boolean; items: HistoryItem[] }[] = [];
		for (const item of shown) {
			const stage = historyStage(item, starts);
			const title = phaseText(stage);
			const last = out.at(-1);
			if (last?.title === title) last.items.push(item);
			else
				out.push({
					key: `${out.length}:${title}`,
					title,
					setup: stage.kind === 'setup',
					items: [item]
				});
		}
		return out;
	});
	const time = new Intl.DateTimeFormat(undefined, { timeStyle: 'short' });

	/** The entry the Storyteller tapped, and where the game would go. */
	let chosen = $state<{ item: HistoryItem; to: number } | undefined>();
	let confirmOpen = $state(false);
	/** History's lines between here and there: a line can hold two changes the log kept apart. */
	const changes = $derived.by(() => {
		if (!chosen) return 0;
		const [low, high] = [Math.min(cursor, chosen.to), Math.max(cursor, chosen.to)];
		return items.filter((item) => item.from >= low && item.cursor <= high).length;
	});

	function choose(item: HistoryItem) {
		// An applied entry rolls back to just before it; an undone one restores up to it.
		// An ended game only shows the board just after that entry: nothing to confirm.
		if (viewOnly) return grimoire.open.goTo(item.cursor);
		chosen = { item, to: item.undone ? item.cursor : item.from };
		confirmOpen = true;
	}

	function confirm() {
		confirmOpen = false;
		if (chosen) grimoire.open.goTo(chosen.to);
		chosen = undefined;
	}
</script>

{#snippet body()}
	<!-- One drop-down, each player their character and name (Trevor, 2026-11-20: picked A). -->
	<div class="filter">
		<Select
			label="Show changes for"
			hideLabel
			multiple
			values={chosenSeats}
			onValuesChange={(v) => (chosenSeats = v)}
			placeholder="All players"
			options={named.map((id) => ({ value: id, label: seatLabel(id) }))}
			>{#snippet item(option)}{#if grimoire.game.seating.includes(option.value)}<SeatBadge
						game={grimoire.game}
						{characters}
						seatId={option.value}
						interactive={false}
					/>{:else}{option.label}{/if}{/snippet}</Select
		>
	</div>
	<!-- By stage, newest first, each a gold band as the Day's sections (Trevor, 2026-11-19). -->
	<div class="history" {@attach moreGlow}>
		{#if ended}
			{@const by = ended.reason && endReasonCharacter(ended.reason)}
			<p class="ended" data-testid="history-ended">
				<AlignmentPill alignment={ended.winner} text={winnerText(ended.winner)} />
				{#if by}<CharacterPiece
						template="badge"
						characterId={by}
						character={characters.get(by)}
					/>{:else if ended.reason}{endReasonLabel(ended.reason, characters)}{/if}
			</p>
		{/if}
		{#each stages as stage (stage.key)}
			<!-- Setup starts closed once the game is on: it is long and already done (2026-12-23). -->
			<Collapsible
				title={stage.title}
				count={stage.items.length}
				defaultOpen={!stage.setup || stages.length === 1}
			>
				<ol class="lines">
					{#each stage.items as item (item.cursor)}{@render line(item)}{/each}
				</ol>
			</Collapsible>
		{:else}
			<NoneState icon="history" text={t('none.changes')} fill />
		{/each}
	</div>
{/snippet}

{#snippet line(item: HistoryItem)}
	<li class:undone={item.undone} class:now={item.cursor === cursor}>
		<span class="number"><CountBadge count={item.number} testid="history-number" /></span>
		<span class="text"><HistoryLine parts={item.parts} {characters} /></span>
		<span class="when">
			{item.cursor === cursor
				? viewOnly
					? 'Shown · '
					: 'Now · '
				: item.cursor > savedCursor
					? 'Undone · '
					: item.undone
						? 'Later · '
						: ''}{time.format(item.at)}
		</span>
		{#if viewOnly}
			<Button
				variant="quiet"
				disabled={item.cursor === cursor || item.cursor > savedCursor}
				onclick={() => choose(item)}>Show</Button
			>
		{:else if item.cursor > 1}
			<!-- The restore-history symbol, not the word (Trevor, 2026-11-19). -->
			<IconButton icon="restore" label="Restore" onclick={() => choose(item)} />
		{/if}
	</li>
{/snippet}

{#if inline}<div class="inline" data-testid="history">{@render body()}</div>{:else}<Dialog
		bind:open
		title="History"
		size="full">{@render body()}</Dialog
	>{/if}

<ConfirmDialog bind:open={confirmOpen} title="Restore?" onConfirm={confirm}>
	{#if chosen}
		<p>
			{chosen.item.undone ? 'Restore' : 'Undo'}
			{changes}
			{changes === 1 ? 'change' : 'changes'}, {chosen.item.undone
				? 'up to and including'
				: 'back to just before'}:
		</p>
		<p class="target"><HistoryLine parts={chosen.item.parts} {characters} /></p>
		<p class="note">
			{chosen.item.undone
				? 'Restored changes are applied again.'
				: 'Undone changes stay in History, greyed out, until you make a new change.'}
		</p>
	{/if}
</ConfirmDialog>

<style>
	/* In the pane: the filter row stays, the list scrolls in its own part. The gutter is
	   inside the scroll box, so the stages' bands reach into it uncut (Trevor, 2026-11-19). */
	.inline {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-height: 0;
	}
	.inline .filter {
		margin-inline: var(--pane-gutter, 0rem);
	}
	.inline .history {
		padding-inline: var(--pane-gutter, 0rem);
	}
	/* One fixed row, so filtering never moves the list (Trevor). */
	.filter {
		flex: none;
		display: flex;
		align-items: center;
		height: calc(var(--tap-target) + var(--space-2));
		border-bottom: 1px solid var(--border);
	}
	.filter > :global(*) {
		flex: 1;
		min-width: 0;
	}
	.history {
		display: grid;
		align-content: start;
		gap: var(--space-2);
		flex: 1;
		min-height: 0;
		padding-block: var(--space-2);
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	.lines {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: grid;
		/* A fixed number column, so three-digit numbers don't shift the text (Trevor: no reflow). */
		grid-template-columns: 2em 1fr auto;
		grid-template-areas: 'number text action' 'number when action';
		align-items: center;
		column-gap: var(--space-2);
		padding: var(--space-1) 0;
		border-bottom: 1px solid var(--border);
	}
	.number {
		grid-area: number;
		font-size: 0.8rem;
	}
	li.undone .number {
		opacity: 0.5;
	}
	.text {
		grid-area: text;
		line-height: 1.9;
	}
	.when {
		grid-area: when;
		font-size: 0.8rem;
		color: var(--on-surface-muted);
	}
	li :global(button) {
		grid-area: action;
	}
	li.now .when {
		color: var(--accent);
	}
	li.undone .text {
		opacity: 0.5;
		text-decoration: line-through;
	}
	.ended {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--tap-target);
		margin: 0;
		color: var(--on-surface-muted);
	}
	p {
		margin: 0 0 var(--space-2);
	}
	.target {
		line-height: 1.9;
	}
	.note {
		font-size: 0.9rem;
		color: var(--on-surface-muted);
	}
</style>
