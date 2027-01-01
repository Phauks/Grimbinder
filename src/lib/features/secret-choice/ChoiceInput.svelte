<script lang="ts">
	import type { PlayerName } from '#lib/core/data/index.ts';
	import type { SecretChoiceRule } from '#lib/core/secret-choice/types.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import PickFace from './PickFace.svelte';

	/** What a player chooses from, and Confirm: nothing is sent until then. */
	interface Props {
		rule: SecretChoiceRule;
		/** The players to choose from, when it is a player that is chosen. */
		seats: readonly { seatId: string; name: PlayerName }[];
		onPick: (pick: string) => void;
	}

	let { rule, seats, onPick }: Props = $props();

	let held = $state('');
	/** A number starts at 0, which is a choice as much as any other. */
	const pick = $derived(held || (rule.from === 'number' ? '0' : ''));
	const players = $derived(seats.map(({ seatId, name }) => ({ value: seatId, label: name })));
</script>

<div class="input">
	{#if rule.from === 'list'}
		<ChoiceGroup
			label={rule.name}
			hideLabel
			layout="tiles"
			value={pick}
			options={(rule.options ?? []).map(({ id, name }) => ({ value: id, label: name }))}
			onChange={(value) => (held = value)}
		>
			{#snippet item(option)}<span class="tile"
					><PickFace {rule} pick={option.value} plain />{option.label}</span
				>{/snippet}
		</ChoiceGroup>
	{:else if rule.from === 'number'}
		<NumberSelect
			label={t('secret-choice.number')}
			max={rule.most ?? 0}
			value={Number(pick)}
			onchange={(n) => (held = String(n))}
		/>
	{:else}
		<Select
			label={t('secret-choice.player')}
			value={pick || undefined}
			options={players}
			onChange={(value) => (held = value)}
		>
			{#snippet item(option)}<PlayerBadge name={option.label} />{/snippet}
			{#snippet selected(option)}<PlayerBadge name={option.label} />{/snippet}
		</Select>
	{/if}
	<Button variant="accent" disabled={!pick} onclick={() => onPick(pick)}
		>{t('common.confirm')}</Button
	>
</div>

<style>
	.input {
		display: grid;
		justify-items: center;
		gap: var(--space-3);
		width: 100%;
		--pick-size: var(--choice-size, 3.4rem);
	}
	.input > :global(:first-child) {
		width: 100%;
	}
	.tile {
		display: grid;
		justify-items: center;
		gap: var(--space-1);
		/* On a phone a name such as Scissors needs the tile's own edges to stay in one piece. */
		margin-inline: var(--choice-tuck, 0);
		font-size: var(--choice-text, 1rem);
	}
</style>
