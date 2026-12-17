<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';

	/**
	 * The table votes aloud and the phone records who it named: one of the players offered, or
	 * no one when the vote tied. The button stays off until a choice is made.
	 */
	interface Props {
		/** Seats that can be voted for, with their names. */
		players: readonly { seat: number; name: string }[];
		revealLabel: string;
		onvote: (seat: number | null) => void;
	}

	let { players, revealLabel, onvote }: Props = $props();
	const NO_ONE = 'no-one';
	let vote = $state('');
	const options = $derived([
		...players.map((p) => ({ value: String(p.seat), label: p.name })),
		{ value: NO_ONE, label: t('word-games.noOne') }
	]);
</script>

<p class="lead">{t('word-games.voteQuestion')}</p>
<ChoiceGroup
	label={t('word-games.voteQuestion')}
	hideLabel
	value={vote}
	{options}
	onChange={(v) => (vote = v)}
/>
<div class="actions">
	<Button
		variant="accent"
		disabled={!vote}
		onclick={() => onvote(vote === NO_ONE ? null : Number(vote))}>{revealLabel}</Button
	>
</div>
