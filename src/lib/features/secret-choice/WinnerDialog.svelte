<script lang="ts">
	import type { PlayerName } from '#lib/core/data/index.ts';
	import type { Chooser } from '#lib/core/secret-choice/types.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';

	/** Who won, said by the Storyteller, as when they played it with their hands. */
	interface Props {
		open: boolean;
		choosers: readonly Chooser[];
		nameOf: (chooser: Chooser) => PlayerName;
		onConfirm: (winners: Chooser[]) => void;
	}

	let { open = $bindable(), choosers, nameOf, onConfirm }: Props = $props();

	const DRAW = 'draw';
	let winner = $state<string>();
	$effect(() => {
		if (open) winner = undefined;
	});
	const options = $derived([
		...choosers.map((c) => ({ value: c as string, label: nameOf(c) as string })),
		{ value: DRAW, label: t('secret-choice.draw') }
	]);
</script>

{#snippet who(option: { value: string; label: string })}
	{#if option.value === DRAW}{option.label}{:else}<PlayerBadge
			name={option.label as PlayerName}
		/>{/if}
{/snippet}

<ConfirmDialog
	bind:open
	title={t('secret-choice.setWinner')}
	disabled={!winner}
	onConfirm={() => onConfirm(winner === DRAW || !winner ? [] : [winner as Chooser])}
>
	<Select
		label={t('secret-choice.winner')}
		placeholder={t('secret-choice.choose')}
		value={winner}
		{options}
		onChange={(value) => (winner = value)}
		item={who}
		selected={who}
	/>
</ConfirmDialog>
