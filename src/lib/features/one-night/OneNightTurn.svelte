<script lang="ts">
	import { untrack } from 'svelte';
	import type { Look } from '#lib/core/one-night/cards.ts';
	import type { CardAction, CardSeatView } from '#lib/core/one-night/cards-party.ts';
	import type { NightRules } from '#lib/core/one-night/rules.ts';
	import type { SeatPicks } from '#lib/features/table-game/seat-picks.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { cardLines, placeName } from './learned-lines.ts';
	import RoleCard from './RoleCard.svelte';
	import { roleName } from './roles.ts';

	/**
	 * One player's turn in the night of a game of cards (Before Sunup): the same on one phone
	 * passed round and on each player's own device (Trevor, 2026-12-18: "Design for multiple
	 * options"). It shows only what `view`, their own seat, holds, and makes their moves; the
	 * players and centre cards it asks for are tapped round the table (`seats`, `middle`).
	 */
	interface Props {
		rules: NightRules;
		view: CardSeatView;
		players: readonly string[];
		/** The centre cards' places. */
		centre: readonly number[];
		/** The seats and the centre cards tapped for it. */
		seats: SeatPicks;
		middle: SeatPicks;
		act: (action: CardAction) => void;
		/** The words on the button that ends the turn. */
		doneLabel: string;
		/** On one phone passed round, a turn with nothing to do waits before passing it on. */
		passed?: boolean;
	}

	let {
		rules,
		view,
		players,
		centre,
		seats,
		middle,
		act,
		doneLabel,
		passed = false
	}: Props = $props();

	const name = (seat: number) => placeName(players, seat);

	const step = $derived(
		`${view.seat}:${view.learned ? 'learn' : 'night'}:${view.copied}:${!!view.look}`
	);
	/** What each step asks to be tapped; the picks start afresh with it. */
	function offer(): (() => void)[] {
		const { copy, move, look, learned } = view;
		if (copy) return [seats.offer(copy)];
		if (!learned && move)
			return [(move.with === 'centre' ? middle : seats).offer(move.places, move.count)];
		if (learned && look) return [seats.offer(look.seats), middle.offer(centre, look.centre)];
		return [];
	}
	$effect.pre(() => {
		void step;
		const takeBack = untrack(offer);
		return () => {
			for (const back of takeBack) back();
		};
	});

	const lines = $derived(
		view.learned?.flatMap((l) => cardLines(rules, players, view.role, l)) ?? []
	);
	/** What a look asks for: a player, some centre cards, or either. */
	function lookTask({ seats, centre: count, optional }: Look): string {
		if (!seats.length && optional)
			return t(count === 1 ? 'one-night.look.optionalOne' : 'one-night.look.optional', { count });
		if (!count) return t('one-night.look.player');
		return t(seats.length ? 'one-night.look.both' : 'one-night.look.centre', { count });
	}
	const fullCentre = (look: Look) => look.centre > 0 && middle.chosen.length === look.centre;

	const known = $derived(
		view.learned
			?.filter((l) => l.kind !== 'nothing')
			.flatMap((l) => cardLines(rules, players, view.role, l)) ?? []
	);
</script>

<RoleCard {rules} role={view.card} />
{#if view.copy}
	<p class="lead">{t('one-night.task.copy')}</p>
	<div class="actions">
		<Button
			variant="accent"
			disabled={!seats.chosen.length}
			onclick={() => act({ type: 'copy', seat: seats.chosen[0] })}
			data-testid="copy">{t('one-night.copy')}</Button
		>
	</div>
{:else if !view.learned}
	{#if view.copied !== undefined}
		<p class="lead">
			{t('one-night.task.copied', { name: name(view.copied), role: roleName(rules, view.role) })}
		</p>
	{/if}
	{#if view.move}
		{@const moving = view.move}
		{@const picked = moving.with === 'centre' ? middle.chosen : seats.chosen}
		<p class="lead">{t(`one-night.task.${moving.with}`)}</p>
		<div class="actions" class:two={moving.optional}>
			{#if moving.optional}
				<Button onclick={() => act({ type: 'move', places: [] })}>{t('one-night.noSwap')}</Button>
			{/if}
			<Button
				variant="accent"
				disabled={picked.length !== moving.count}
				onclick={() => act({ type: 'move', places: [...picked] })}
				data-testid="swap">{t('one-night.swap')}</Button
			>
		</div>
	{:else}
		<p class="lead">
			{view.later
				? t('one-night.task.later')
				: passed
					? t('one-night.task.none')
					: t('one-night.task.nothing')}
		</p>
		<div class="actions">
			<Button variant="accent" onclick={() => act({ type: 'done' })} data-testid="turn-done"
				>{doneLabel}</Button
			>
		</div>
	{/if}
{:else if view.look}
	{@const looking = view.look}
	{#if known.length}
		<ul class="learned" data-testid="learned">
			{#each known as line, i (i)}<li>{line}</li>{/each}
		</ul>
	{/if}
	<p class="lead">{lookTask(looking)}</p>
	<div class="actions" class:two={looking.optional}>
		{#if looking.optional}
			<Button onclick={() => act({ type: 'look', places: [] })}>{t('one-night.dontLook')}</Button>
		{/if}
		<Button
			variant="accent"
			disabled={!(seats.chosen.length === 1 || fullCentre(looking))}
			onclick={() =>
				act({ type: 'look', places: [...(seats.chosen.length ? seats.chosen : middle.chosen)] })}
			data-testid="look">{t('one-night.look')}</Button
		>
	</div>
{:else}
	<ul class="learned" data-testid="learned">
		{#each lines as line, i (i)}<li>{line}</li>{/each}
	</ul>
	<div class="actions">
		<Button variant="accent" onclick={() => act({ type: 'done' })} data-testid="turn-done"
			>{doneLabel}</Button
		>
	</div>
{/if}

<style>
	.learned {
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: 1.2rem;
	}
</style>
