<script lang="ts">
	import type { OneNightAction, OneNightSeatView } from '#lib/core/one-night/one-night-party.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import Chip from '#lib/ui/primitives/Chip.svelte';
	import CentreCards from './CentreCards.svelte';
	import { oneNightLines } from './learned-lines.ts';
	import RoleCard from './RoleCard.svelte';
	import { roleName } from './roles.ts';

	/**
	 * One player's turn in One Night's night, and a dead Hunter's choice: the same on one phone
	 * passed round and on each player's own device (Trevor, 2026-12-18: "Design for multiple
	 * options"). It shows only what `view`, their own seat, holds, and makes their moves.
	 */
	interface Props {
		view: OneNightSeatView;
		players: readonly string[];
		/** The centre cards' places. */
		centre: readonly number[];
		act: (action: OneNightAction) => void;
		/** The words on the button that ends the turn. */
		doneLabel: string;
		/** On one phone passed round, a turn with nothing to do waits before passing it on. */
		passed?: boolean;
	}

	let { view, players, centre: centrePlaces, act, doneLabel, passed = false }: Props = $props();

	const name = (seat: number) => players[seat] ?? '';
	const options = (seats: readonly number[]) =>
		seats.map((s) => ({ value: String(s), label: name(s) }));

	// The player's picks, cleared whenever what they are choosing changes.
	let seats = $state<number[]>([]);
	let centre = $state<number[]>([]);
	const step = $derived(
		`${view.seat}:${view.learned ? 'learn' : 'night'}:${view.copied}:${!!view.look}:${!!view.shoot}`
	);
	$effect.pre(() => {
		void step;
		seats = [];
		centre = [];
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
	<ChoiceGroup
		label={t('one-night.hunterTakes')}
		hideLabel
		value={seats.length ? String(seats[0]) : ''}
		options={options(view.shoot)}
		onChange={(v) => (seats = v ? [Number(v)] : [])}
	/>
	<div class="actions">
		<Button
			variant="accent"
			disabled={!seats.length}
			onclick={() => act({ type: 'shoot', seat: seats[0] })}
			data-testid="hunter-shot">{t('one-night.hunterTakes')}</Button
		>
	</div>
{:else}
	<RoleCard game="one-night" role={view.card} lead={t('one-night.yourCard')} />
	{#if view.copy}
		<p class="lead">{t('one-night.task.copy')}</p>
		<ChoiceGroup
			label={t('one-night.copy')}
			hideLabel
			value={seats.length ? String(seats[0]) : ''}
			options={options(view.copy)}
			onChange={(v) => (seats = v ? [Number(v)] : [])}
		/>
		<div class="actions">
			<Button
				variant="accent"
				disabled={!seats.length}
				onclick={() => act({ type: 'copy', seat: seats[0] })}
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
			{@const picked = role === 'drunk' ? centre : seats}
			<p class="lead">{t(`one-night.task.${role}`)}</p>
			{#if role === 'drunk'}
				<CentreCards
					places={moving.places}
					chosen={centre}
					most={1}
					onChange={(c) => (centre = c)}
				/>
			{:else}
				<div class="chips" role="group" aria-label={t('one-night.swap')}>
					{#each moving.places as at (at)}
						<Chip
							pressed={seats.includes(at)}
							onclick={() =>
								(seats = seats.includes(at)
									? seats.filter((s) => s !== at)
									: [...seats, at].slice(-moving.count))}>{name(at)}</Chip
						>
					{/each}
				</div>
			{/if}
			<div class="actions" class:two={moving.optional}>
				{#if moving.optional}
					<Button onclick={() => act({ type: 'move', places: [] })}>{t('one-night.noSwap')}</Button>
				{/if}
				<Button
					variant="accent"
					disabled={picked.length !== moving.count}
					onclick={() => act({ type: 'move', places: picked })}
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
		{#if looking.seats.length}
			<ChoiceGroup
				label={t('one-night.look')}
				hideLabel
				value={seats.length ? String(seats[0]) : ''}
				options={options(looking.seats)}
				onChange={(v) => {
					seats = v ? [Number(v)] : [];
					centre = [];
				}}
			/>
		{/if}
		<CentreCards
			places={centrePlaces}
			chosen={centre}
			most={looking.centre}
			onChange={(c) => {
				centre = c;
				seats = [];
			}}
		/>
		<div class="actions" class:two={!looking.seats.length}>
			{#if !looking.seats.length}
				<Button onclick={() => act({ type: 'look', places: [] })}>{t('one-night.dontLook')}</Button>
			{/if}
			<Button
				variant="accent"
				disabled={!(seats.length === 1 || centre.length === looking.centre)}
				onclick={() => act({ type: 'look', places: seats.length ? seats : centre })}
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
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	.learned {
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: 1.2rem;
	}
</style>
