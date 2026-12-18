<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Chip from '#lib/ui/primitives/Chip.svelte';

	/**
	 * The table's vote, recorded on the phone: everyone points at once, then whoever holds it
	 * marks who got the most votes, everyone tied. With `noOne`, a last chip says no one got two
	 * (One Night: then no one dies).
	 */
	interface Props {
		players: readonly string[];
		question: string;
		noOne?: boolean;
		submitLabel: string;
		onvote: (seats: number[]) => void;
	}

	let { players, question, noOne = false, submitLabel, onvote }: Props = $props();
	let chosen = $state<number[]>([]);
	let none = $state(false);

	function toggle(seat: number) {
		none = false;
		chosen = chosen.includes(seat) ? chosen.filter((s) => s !== seat) : [...chosen, seat];
	}
</script>

<p class="lead">{question}</p>
<div class="chips" role="group" aria-label={question} data-testid="most-votes">
	{#each players as player, seat (seat)}
		<Chip pressed={chosen.includes(seat)} onclick={() => toggle(seat)}>{player}</Chip>
	{/each}
	{#if noOne}
		<Chip
			pressed={none}
			onclick={() => {
				none = !none;
				chosen = [];
			}}>{t('one-night.noOneTwo')}</Chip
		>
	{/if}
</div>
<div class="actions">
	<Button
		variant="accent"
		disabled={!chosen.length && !none}
		onclick={() => onvote(none ? [] : [...chosen].sort((a, b) => a - b))}
		data-testid="vote-done">{submitLabel}</Button
	>
</div>

<style>
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
</style>
