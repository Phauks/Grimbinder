<script lang="ts">
	import type { CheeseAction, CheeseSeatView } from '#lib/core/one-night/cheese-party.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import Chip from '#lib/ui/primitives/Chip.svelte';
	import { cheeseLines } from './learned-lines.ts';
	import RoleCard from './RoleCard.svelte';

	/**
	 * One player's turn in Cheese Thief's night: the same on one phone passed round and on each
	 * player's own device (Trevor, 2026-12-18: "Design for multiple options"). The first round
	 * shows their role and dice and takes their choice (the hour to wake with two dice, the
	 * Thief's Followers, a lone Sleepyhead's peek); the second shows what they saw.
	 */
	interface Props {
		view: CheeseSeatView;
		players: readonly string[];
		act: (action: CheeseAction) => void;
		doneLabel: string;
	}

	let { view, players, act, doneLabel }: Props = $props();
	const name = (seat: number) => players[seat] ?? '';
	const hourText = (h: number) => t('one-night.hour', { hour: h });

	let seats = $state<number[]>([]);
	let hour = $state('');
	const step = $derived(`${view.seat}:${view.learned ? 'learn' : 'night'}`);
	$effect.pre(() => {
		void step;
		seats = [];
		hour = '';
	});

	const ready = $derived(
		view.chooseHour ? !!hour : !view.followers || seats.length === view.followers.count
	);
	function finishNight() {
		const action: CheeseAction = { type: 'night' };
		if (view.chooseHour) action.hour = Number(hour);
		if (view.followers) action.followers = seats;
		else if (view.peek && seats.length) action.peek = seats[0];
		act(action);
	}
</script>

<RoleCard game="cheese-thief" role={view.role} lead={t('one-night.yourCard')} />
<p class="dice" data-testid="dice">
	<span class="kind">{view.dice.length > 1 ? t('one-night.yourDice') : t('one-night.yourDie')}</span
	>
	{#each view.dice as value, i (i)}<strong>{value}</strong>{/each}
</p>
{#if !view.learned}
	{#if view.chooseHour}
		<p class="lead">{t('one-night.chooseHour')}</p>
		<ChoiceGroup
			label={t('one-night.chooseHour')}
			hideLabel
			value={hour}
			options={view.chooseHour.map((h) => ({ value: String(h), label: hourText(h) }))}
			onChange={(v) => (hour = v)}
		/>
	{:else if view.role === 'thief'}
		<p class="lead">
			{t('one-night.thiefHours', { hours: view.hours.map(hourText).join(', ') })}
		</p>
		{#if view.followers}
			{@const picking = view.followers}
			<p class="lead">
				{players.length === 5
					? t('one-night.chooseWatcher')
					: picking.count === 2
						? t('one-night.chooseFollowers')
						: t('one-night.chooseFollower')}
			</p>
			<div class="chips" role="group" aria-label={t('one-night.followerTag')}>
				{#each picking.seats as at (at)}
					<Chip
						pressed={seats.includes(at)}
						onclick={() =>
							(seats = seats.includes(at)
								? seats.filter((s) => s !== at)
								: [...seats, at].slice(-picking.count))}>{name(at)}</Chip
					>
				{/each}
			</div>
		{/if}
	{:else if view.peek}
		<p class="lead">{t('one-night.peekTask', { hour: hourText(view.dice[0]) })}</p>
		<ChoiceGroup
			label={t('one-night.peek')}
			hideLabel
			value={seats.length ? String(seats[0]) : ''}
			options={view.peek.map((s) => ({ value: String(s), label: name(s) }))}
			onChange={(v) => (seats = v ? [Number(v)] : [])}
		/>
	{:else}
		<p class="lead">{t('one-night.wakeAt', { hour: hourText(view.dice[0]) })}</p>
	{/if}
	<div class="actions">
		<Button variant="accent" disabled={!ready} onclick={finishNight} data-testid="turn-done"
			>{doneLabel}</Button
		>
	</div>
{:else}
	<ul class="learned" data-testid="learned">
		{#each view.learned.flatMap((l) => cheeseLines(players, l)) as line, i (i)}
			<li>{line}</li>
		{/each}
	</ul>
	<div class="actions">
		<Button variant="accent" onclick={() => act({ type: 'done' })} data-testid="turn-done"
			>{doneLabel}</Button
		>
	</div>
{/if}

<style>
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	.dice {
		display: flex;
		align-items: baseline;
		gap: var(--space-2);
		margin: 0;
	}
	.dice strong {
		font-size: 2rem;
		line-height: 1;
	}
	.dice .kind {
		color: var(--on-surface-muted);
		font-size: 0.9rem;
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
