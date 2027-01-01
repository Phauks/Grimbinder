<script lang="ts">
	import type { PlayerName } from '#lib/core/data/index.ts';
	import { CHOICE_SEEN } from '#lib/core/data/ruleset/parts/secretChoices.ts';
	import type { Game } from '#lib/core/model/index.ts';
	import {
		STORYTELLER_CHOOSES,
		type Chooser,
		type SecretChoiceRule
	} from '#lib/core/secret-choice/types.ts';
	import { sidePane } from '#lib/features/room/side-pane.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import { chooserName } from './chooser-name.ts';
	import { offeredChoices } from './offered.ts';
	import { secretChoices } from './secret-choices.svelte.ts';

	/** Starting a secret choice by hand, at any time of a game: which one, who plays, who sees it. */
	let { open = $bindable(), game }: { open: boolean; game: Game } = $props();

	const offered = $derived(offeredChoices(game));
	let picked = $state<string>();
	const rule = $derived(offered.find((c) => c.id === picked) ?? offered[0]);
	const everyone = $derived<Chooser[]>([...game.seating, STORYTELLER_CHOOSES]);
	/** Who plays to start with: everyone it asks, or nobody yet for two or for some. */
	const starts = $derived<Chooser[]>(
		rule.who === 'everyone'
			? game.seating
			: rule.who === 'alive'
				? game.seating.filter((seatId) => !game.seats[seatId]?.dead)
				: []
	);
	/** What was picked here, which stays as the game goes on around it; another choice starts afresh. */
	let chosen = $state<{ choosers?: Chooser[]; seen?: SecretChoiceRule['seen'] }>({});
	const choosers = $derived(chosen.choosers ?? starts);
	const seen = $derived(chosen.seen ?? rule.seen);
	$effect(() => {
		if (!open) return;
		picked = undefined;
		chosen = {};
	});
	const fits = $derived(rule.who === 'two' ? choosers.length === 2 : choosers.length > 0);
	/** In seat order, however they were ticked. */
	const inOrder = $derived(everyone.filter((c) => choosers.includes(c)));
</script>

<ConfirmDialog
	bind:open
	title={t('secret-choice.title')}
	disabled={!fits}
	onConfirm={() => {
		secretChoices.start(game, { ...rule, seen }, inOrder);
		// It plays on the board, which a phone's pane covers.
		if (!sidePane.beside) sidePane.hide();
	}}
>
	<div class="rows" data-testid="secret-choice-start">
		<Select
			label={t('secret-choice.choice')}
			value={rule.id}
			options={offered.map(({ id, name }) => ({ value: id, label: name }))}
			onChange={(value) => {
				picked = value;
				chosen = {};
			}}
		/>
		<Select
			label={t('secret-choice.players')}
			placeholder={t('secret-choice.choose')}
			multiple
			values={choosers}
			onValuesChange={(values) => (chosen.choosers = values)}
			options={everyone.map((c) => ({ value: c, label: chooserName(game, c) }))}
		>
			{#snippet item(option)}<PlayerBadge name={option.label as PlayerName} />{/snippet}
			{#snippet selected(option)}<PlayerBadge name={option.label as PlayerName} />{/snippet}
		</Select>
		<Select
			label={t('secret-choice.seen')}
			value={seen}
			options={CHOICE_SEEN.map((value) => ({ value, label: t(`secret-choice.seen.${value}`) }))}
			onChange={(value) => (chosen.seen = value)}
		/>
	</div>
</ConfirmDialog>

<style>
	.rows {
		display: grid;
		gap: var(--space-3);
		padding-block: var(--space-2);
	}
</style>
