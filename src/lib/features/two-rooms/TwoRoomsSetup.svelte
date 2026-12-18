<script lang="ts">
	import { parseRoundLength, roundLengthText } from '#lib/core/two-rooms/round-length.ts';
	import {
		defaultSeconds,
		EXTRA_CARDS,
		type TwoRoomsSetup
	} from '#lib/core/two-rooms/two-rooms.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { cardGoal, cardName } from './two-rooms-text.ts';

	/**
	 * The host's choices on the game's own screen, after Create (Trevor, 2026-12-18: New game
	 * only picks the game): how many rounds, each round's length, any length the host likes
	 * (Trevor, 2026-12-18), with the rulebook's 3, 2 and 1 minutes to start from, and the extra
	 * characters.
	 */
	interface Props {
		setup: TwoRoomsSetup;
	}

	let { setup = $bindable() }: Props = $props();

	/** What each length field holds as typed; a length that doesn't read keeps the round's slot invalid. */
	let typed = $state<string[]>(setup.seconds.map(roundLengthText));

	function chooseRounds(value: string) {
		const rounds = value === '5' ? 5 : 3;
		if (rounds === setup.rounds) return;
		const seconds = defaultSeconds(rounds);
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
		options={[3, 5].map((count) => ({
			value: String(count),
			label: t('two-rooms.roundCount', { count })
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
<PageSection title={t('two-rooms.characters')} card>
	{#each EXTRA_CARDS as card (card.id)}
		<Toggle
			label={cardName(card.id)}
			description={cardGoal(card.id)}
			checked={setup.extras.includes(card.id)}
			onChange={(on) => toggleExtra(card.id, on)}
		/>
	{/each}
</PageSection>

<style>
	.lengths {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(calc(6 * var(--u)), 1fr));
		gap: var(--space-2);
	}
</style>
