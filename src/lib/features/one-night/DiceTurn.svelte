<script lang="ts">
	import { untrack } from 'svelte';
	import type { DiceAction, DiceSeatView } from '#lib/core/one-night/dice-party.ts';
	import { diceOf, type NightRules } from '#lib/core/one-night/rules.ts';
	import type { SeatPicks } from '#lib/features/table-game/seat-picks.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import { diceLines } from './learned-lines.ts';
	import RoleCard from './RoleCard.svelte';

	/**
	 * One player's turn in the night of a game of dice (The Pie Thief): the same on one
	 * phone passed round and on each player's own device (Trevor, 2026-12-18: "Design for multiple options"). The first round
	 * shows their role and dice and takes their choice (the hour to wake with two dice, the
	 * taker's followers, a peek by one awake alone, both tapped round the table with `picks`); the
	 * second shows what they saw.
	 */
	interface Props {
		rules: NightRules;
		view: DiceSeatView;
		players: readonly string[];
		picks: SeatPicks;
		act: (action: DiceAction) => void;
		doneLabel: string;
	}

	let { rules, view, players, picks, act, doneLabel }: Props = $props();
	const night = $derived(diceOf(rules));
	const hourText = (h: number) => t('one-night.hour', { hour: h });

	let hour = $state('');
	const step = $derived(`${view.seat}:${view.learned ? 'learn' : 'night'}`);
	$effect.pre(() => {
		void step;
		hour = '';
		return untrack(() => {
			if (view.learned) return;
			if (view.followers) return picks.offer(view.followers.seats, view.followers.count);
			if (view.peek) return picks.offer(view.peek);
		});
	});

	const ready = $derived(
		view.chooseHour ? !!hour : !view.followers || picks.chosen.length === view.followers.count
	);
	function finishNight() {
		const action: DiceAction = { type: 'night' };
		if (view.chooseHour) action.hour = Number(hour);
		if (view.followers) action.followers = [...picks.chosen];
		else if (view.peek && picks.chosen.length) action.peek = picks.chosen[0];
		act(action);
	}
</script>

<RoleCard {rules} role={view.role} />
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
	{:else if view.taker}
		<p class="lead">
			{t('one-night.takerHours', {
				hours: view.hours.map(hourText).join(', '),
				takes: night.takes
			})}
		</p>
		{#if view.followers}
			{@const picking = view.followers}
			<p class="lead">
				{t(picking.watchers ? 'one-night.chooseWatchers' : 'one-night.chooseFollowers', {
					count: picking.count,
					followers: (picking.count === 1 ? night.followers?.one : night.followers?.many) ?? ''
				})}
			</p>
		{/if}
	{:else if view.peek}
		<p class="lead">{t('one-night.peekTask', { hour: hourText(view.dice[0]) })}</p>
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
		{#each view.learned.flatMap((l) => diceLines(rules, players, l)) as line, i (i)}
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
