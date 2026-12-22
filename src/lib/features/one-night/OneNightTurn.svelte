<script lang="ts">
	import { untrack } from 'svelte';
	import type { OneNightAction, OneNightSeatView } from '#lib/core/one-night/one-night-party.ts';
	import type { SeatPicks } from '#lib/features/table-game/seat-picks.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { oneNightLines } from './learned-lines.ts';
	import RoleCard from './RoleCard.svelte';
	import { roleName } from './roles.ts';

	/**
	 * One player's turn in One Night's night, and a dead Hunter's choice: the same on one phone
	 * passed round and on each player's own device (Trevor, 2026-12-18: "Design for multiple
	 * options"). It shows only what `view`, their own seat, holds, and makes their moves; the
	 * players and centre cards it asks for are tapped round the table (`seats`, `middle`).
	 */
	interface Props {
		view: OneNightSeatView;
		players: readonly string[];
		/** The centre cards' places. */
		centre: readonly number[];
		/** The seats and the centre cards tapped for it. */
		seats: SeatPicks;
		middle: SeatPicks;
		act: (action: OneNightAction) => void;
		/** The words on the button that ends the turn. */
		doneLabel: string;
		/** On one phone passed round, a turn with nothing to do waits before passing it on. */
		passed?: boolean;
	}

	let { view, players, centre, seats, middle, act, doneLabel, passed = false }: Props = $props();

	const name = (seat: number) => players[seat] ?? '';

	const step = $derived(
		`${view.seat}:${view.learned ? 'learn' : 'night'}:${view.copied}:${!!view.look}:${!!view.shoot}`
	);
	/** What each step asks to be tapped; the picks start afresh with it. */
	function offer(): (() => void)[] {
		const { shoot, copy, move, look, learned, role } = view;
		if (shoot) return [seats.offer(shoot)];
		if (copy) return [seats.offer(copy)];
		if (!learned && move)
			return [(role === 'drunk' ? middle : seats).offer(move.places, move.count)];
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

	const lines = $derived(view.learned?.flatMap((l) => oneNightLines(players, view.role, l)) ?? []);
	const known = $derived(
		view.learned
			?.filter((l) => l.kind !== 'nothing')
			.flatMap((l) => oneNightLines(players, view.role, l)) ?? []
	);
</script>

{#if view.shoot}
	<p class="lead">
		{passed ? t('one-night.hunter', { name: name(view.seat) }) : t('one-night.hunterYou')}
	</p>
	<div class="actions">
		<Button
			variant="accent"
			disabled={!seats.chosen.length}
			onclick={() => act({ type: 'shoot', seat: seats.chosen[0] })}
			data-testid="hunter-shot">{t('one-night.hunterTakes')}</Button
		>
	</div>
{:else}
	<RoleCard game="one-night" role={view.card} />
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
				{t('one-night.task.copied', { name: name(view.copied), role: roleName(view.role) })}
			</p>
		{/if}
		{#if view.move}
			{@const moving = view.move}
			{@const role = view.role as 'robber' | 'troublemaker' | 'drunk'}
			{@const picked = role === 'drunk' ? middle.chosen : seats.chosen}
			<p class="lead">{t(`one-night.task.${role}`)}</p>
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
				{['werewolf', 'minion', 'mason', 'seer', 'insomniac'].includes(view.role)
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
		<p class="lead">
			{looking.seats.length ? t('one-night.look.seer') : t('one-night.look.wolf')}
		</p>
		<div class="actions" class:two={!looking.seats.length}>
			{#if !looking.seats.length}
				<Button onclick={() => act({ type: 'look', places: [] })}>{t('one-night.dontLook')}</Button>
			{/if}
			<Button
				variant="accent"
				disabled={!(seats.chosen.length === 1 || middle.chosen.length === looking.centre)}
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
