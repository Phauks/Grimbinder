<script lang="ts">
	import { parseRoundLength, roundLengthText } from '#lib/core/two-rooms/round-length.ts';
	import { extraCards, planOf, type RoomsRules } from '#lib/core/two-rooms/rules.ts';
	import type { TwoRoomsSetup } from '#lib/core/two-rooms/two-rooms.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';

	/**
	 * The host's choices on the game's own screen, after Create (Trevor, 2026-12-18: New game
	 * only picks the game): how many rounds, each round's length, any length the host likes
	 * (Trevor, 2026-12-18), with the game's own lengths to start from, and the extra
	 * characters.
	 */
	interface Props {
		rules: RoomsRules;
		setup: TwoRoomsSetup;
	}

	let { rules, setup = $bindable() }: Props = $props();

	const extras = $derived(extraCards(rules));
	/** What each length field holds as typed; a length that doesn't read keeps the round's slot invalid. */
	let typed = $state<string[]>(setup.seconds.map(roundLengthText));

	function chooseRounds(value: string) {
		const rounds = Number(value);
		const plan = planOf(rules, rounds);
		if (!plan || rounds === setup.rounds) return;
		const seconds = [...plan.seconds];
		typed = seconds.map(roundLengthText);
		setup = { ...setup, rounds, seconds };
	}

	function typeLength(round: number, text: string) {
		typed[round] = text;
		const seconds = [...setup.seconds];
		seconds[round] = parseRoundLength(text) ?? Number.NaN;
		setup = { ...setup, seconds };
	}

	function toggleExtra(id: string, on: boolean) {
		const extras = setup.extras.filter((e) => e !== id);
		setup = { ...setup, extras: on ? [...extras, id] : extras };
	}
</script>

<PageSection title={t('two-rooms.rounds')} card>
	<Select
		label={t('two-rooms.rounds')}
		hideLabel
		value={String(setup.rounds)}
		options={rules.rooms.plans.map(({ seconds: { length: count } }) => ({
			value: String(count),
			label: count === 1 ? t('two-rooms.oneRound') : t('two-rooms.roundCount', { count })
		}))}
		onChange={chooseRounds}
		testid="two-rooms-rounds"
	/>
	<div class="lengths">
		{#each typed as text, round (`${setup.rounds}-${round}`)}
			<TextField
				label={t('two-rooms.roundLength', { number: round + 1 })}
				value={text}
				inputmode="numeric"
				maxlength={6}
				invalid={!Number.isFinite(setup.seconds[round])}
				oninput={(v) => typeLength(round, v)}
			/>
		{/each}
	</div>
</PageSection>
{#if extras.length}
	<PageSection title={t('two-rooms.characters')} card>
		{#each extras as card (card.id)}
			<Toggle
				label={card.one}
				description={card.ability}
				checked={setup.extras.includes(card.id)}
				onChange={(on) => toggleExtra(card.id, on)}
			/>
		{/each}
	</PageSection>
{/if}

<style>
	.lengths {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(calc(6 * var(--u)), 1fr));
		gap: var(--space-2);
	}
</style>
