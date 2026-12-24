<script lang="ts">
	import type { CardNight, NightParts } from '#lib/core/data/ruleset/read-night.ts';
	import {
		canMove,
		centreSeen,
		lookKind,
		LOOKS,
		withAlone,
		withCentre,
		withCentreSeen,
		withCopies,
		withLook,
		withMoved,
		withOwnCard,
		withSees,
		withSwap,
		withSwapSetting,
		withWaking
	} from '#lib/core/one-night/edit.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import { modeLabel } from '#lib/features/modes/labels.ts';
	import { roleCharacter } from '#lib/features/one-night/roles.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import BuilderRow from '../BuilderRow.svelte';
	import type { Designer } from '../designer.svelte.ts';
	import SlotTrack from '../table/SlotTrack.svelte';
	import SpacePanel from '../table/SpacePanel.svelte';
	import { roleChoices } from '../table/table-fields.ts';
	import { roleName, wakeLine } from './night-lines.ts';

	/**
	 * A night of cards (Trevor, 2026-12-22, picked "The night as a row of role cards"): the
	 * roles in the order they wake, each with what it does, and the settings of the one picked
	 * under them. A role that sleeps is picked from the cards below, and woken there. A setting
	 * that doesn't apply to the role stays in its place, switched off.
	 */
	let { designer, cards }: { designer: Designer; cards: CardNight } = $props();

	const PATH = 'game.night.cards';
	/** As many as a room plays (`read-night.ts`). */
	const CENTRE_MOST = 10;
	const NONE = 'none';
	const SWAPS = [NONE, 'player', 'centre', 'two-others'] as const;

	const game = $derived(designer.nightParts);
	const wakes = $derived(cards.wakes);
	const sleeping = $derived(game.types.filter(({ id }) => !wakes.some((w) => w.role === id)));

	let chosen = $state<string>();
	const role = $derived(
		(game.types.find(({ id }) => id === chosen) ? chosen : undefined) ??
			wakes[0]?.role ??
			game.types[0]?.id ??
			''
	);
	const at = $derived(wakes.findIndex((w) => w.role === role));
	const wake = $derived(wakes[at]);
	/** Whether the role takes a turn of its own: it wakes, and is no copy of another. */
	const acts = $derived(!!wake && !wake.copies);
	const othersCopy = $derived(wakes.some((w) => w.copies && w.role !== role));
	const looks = $derived(wake ? lookKind(wake) : 'none');
	const swap = $derived(wake?.swap);
	const change = (how: (game: NightParts) => NightParts) => designer.changeNight(how);
</script>

{#snippet card(id: string, line: string, number?: number)}
	{#if number}<span class="number place">{number}</span>{/if}
	<span class="face">
		{#if game.types.some((type) => type.id === id)}
			<CharacterPiece template="icon" character={roleCharacter(game, id)} />
		{/if}
	</span>
	<b>{roleName(game, id)}</b>
	<small>{line}</small>
{/snippet}

<BuilderRow
	label={modeLabel('field', 'centre')}
	name="centre"
	path="{PATH}.centre"
	onGuide={() => designer.guideTo(`${PATH}.centre`)}
>
	<NumberSelect
		label={modeLabel('field', 'centre')}
		hideLabel
		min={1}
		max={CENTRE_MOST}
		value={cards.centre}
		format={(count) => t('night-designer.cards', { count })}
		onchange={(n) => change((g) => withCentre(g, n))}
	/>
</BuilderRow>
<BuilderRow
	label={modeLabel('field', 'wakes')}
	name="wakes"
	path="{PATH}.wakes"
	wide
	onGuide={() => designer.guideTo(`${PATH}.wakes`)}
>
	<div class="night">
		<SlotTrack
			title={t('night-designer.order')}
			count={wakes.length}
			picked={at < 0 ? undefined : at}
			onPick={(i) => (chosen = wakes[i]?.role)}
			shape="cards"
			testid="night-order"
		>
			{#snippet slot(i)}
				{@const w = wakes[i]}
				{#if w}{@render card(w.role, wakeLine(game, w), i + 1)}{/if}
			{/snippet}
		</SlotTrack>
		<SpacePanel
			title={wake
				? t('night-designer.wakesAt', {
						role: roleName(game, role),
						number: at + 1,
						count: wakes.length
					})
				: t('night-designer.sleeps', { role: roleName(game, role) })}
		>
			<div class="moves">
				<Button
					variant="field"
					icon="back"
					disabled={!canMove(cards, at, -1)}
					onclick={() => change((g) => withMoved(g, at, -1))}
				>
					{t('night-designer.earlier')}
				</Button>
				<Button
					variant="field"
					icon="forward"
					disabled={!canMove(cards, at, 1)}
					onclick={() => change((g) => withMoved(g, at, 1))}
				>
					{t('night-designer.later')}
				</Button>
				<Button
					variant="field"
					icon={wake ? 'night' : 'day'}
					onclick={() => {
						// It stays picked as it moves between the two rows.
						chosen = role;
						change((g) => withWaking(g, role, !wake));
					}}
				>
					{t(wake ? 'night-designer.sleep' : 'night-designer.wake')}
				</Button>
			</div>
			<div class="fields">
				<Select
					label={t('night-designer.sees')}
					multiple
					values={[...(wake?.sees ?? [])]}
					options={roleChoices(game)}
					placeholder={t('common.none')}
					disabled={!acts}
					onValuesChange={(sees) => change((g) => withSees(g, role, sees))}
					testid="night-sees"
				/>
				<Select
					label={t('night-designer.looks')}
					value={looks}
					options={LOOKS.map((kind) => ({
						value: kind,
						label: t(`night-designer.looks.${kind}`)
					}))}
					disabled={!acts}
					onChange={(kind) => change((g) => withLook(g, role, kind))}
					testid="night-looks"
				/>
				<NumberSelect
					label={t('night-designer.centreSeen')}
					min={1}
					max={cards.centre}
					value={(wake && centreSeen(wake)) || 1}
					disabled={!wake || !centreSeen(wake)}
					onchange={(n) => change((g) => withCentreSeen(g, role, n))}
				/>
				<Select
					label={t('night-designer.swaps')}
					value={swap?.with ?? NONE}
					options={SWAPS.map((kind) => ({
						value: kind,
						label: t(`night-designer.swaps.${kind}`)
					}))}
					disabled={!acts}
					onChange={(kind) => change((g) => withSwap(g, role, kind === NONE ? undefined : kind))}
					testid="night-swaps"
				/>
			</div>
			<div class="fields">
				<Toggle
					label={t('night-designer.optional')}
					checked={!!swap?.optional}
					disabled={!swap}
					onChange={(on) => change((g) => withSwapSetting(g, role, 'optional', on))}
				/>
				<Toggle
					label={t('night-designer.seesTaken')}
					checked={!!swap?.sees}
					disabled={!swap || swap.with === 'two-others'}
					onChange={(on) => change((g) => withSwapSetting(g, role, 'sees', on))}
				/>
				<Toggle
					label={t('night-designer.alone')}
					checked={!!wake?.alone}
					disabled={!wake?.sees || looks !== 'none'}
					onChange={(on) => change((g) => withAlone(g, role, on))}
				/>
				<Toggle
					label={t('night-designer.ownCard')}
					checked={!!wake?.ownCard}
					disabled={!acts}
					onChange={(on) => change((g) => withOwnCard(g, role, on))}
				/>
				<Toggle
					label={t('night-designer.copies')}
					checked={!!wake?.copies}
					disabled={!wake || othersCopy}
					onChange={(on) => change((g) => withCopies(g, role, on))}
				/>
			</div>
		</SpacePanel>
		<SlotTrack
			title={t('night-designer.asleep')}
			count={sleeping.length}
			picked={wake ? undefined : sleeping.findIndex(({ id }) => id === role)}
			onPick={(i) => (chosen = sleeping[i]?.id)}
			shape="cards"
			testid="night-asleep"
		>
			{#snippet head()}
				{#if !sleeping.length}<NoneState icon="night" text={t('none.cards')} />{/if}
			{/snippet}
			{#snippet slot(i)}
				{@const type = sleeping[i]}
				{#if type}{@render card(type.id, t('night-designer.asleepAbout'))}{/if}
			{/snippet}
		</SlotTrack>
	</div>
</BuilderRow>

<style>
	.night {
		display: grid;
		gap: var(--space-3);
	}
	.moves {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	.fields {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr));
		align-items: end;
		gap: var(--space-3);
	}
	.face {
		width: 2.4rem;
	}
	.place {
		align-self: start;
	}
</style>
