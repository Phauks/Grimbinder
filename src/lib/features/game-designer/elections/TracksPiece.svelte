<script lang="ts">
	import { POWERS } from '#lib/core/data/ruleset/election-parts.ts';
	import {
		tableSizes,
		withCard,
		withElectedWin,
		withoutCard,
		withSpacePower,
		withTableSizes,
		withTrackLength,
		withVeto,
		type Policies,
		type SpacePower,
		type TableSize
	} from '#lib/core/elections/edit.ts';
	import { tableShown } from '#lib/core/modes/table-edit.ts';
	import { trackPowers } from '#lib/core/elections/rules.ts';
	import {
		cardName,
		powerName,
		roleName,
		sideOfCard,
		teamName
	} from '#lib/features/elections/election-words.ts';
	import { modeLabel } from '#lib/features/modes/labels.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import BuilderRow from '../BuilderRow.svelte';
	import type { Designer } from '../designer.svelte.ts';
	import { teamChoices } from '../table/table-fields.ts';
	import EntryList from '../table/EntryList.svelte';
	import SlotTrack from '../table/SlotTrack.svelte';
	import SpacePanel from '../table/SpacePanel.svelte';

	/**
	 * The cards a government enacts and the tracks they fill, changed on the tracks as players
	 * see them (Trevor, 2026-12-22: "Edit on the game's own tracks"): pick a table size, tap a
	 * space, and set its power, or that a veto or an elected role's win starts there, under the
	 * tracks. Under them, the cards themselves.
	 */
	let { designer, policies }: { designer: Designer; policies: Policies } = $props();

	const PATH = 'game.election.policies';
	/** Past these no published game goes; a file may hold more, and shows what it has. */
	const DECK_MOST = 40;
	const TRACK_MOST = 12;
	const DRAW_MOST = 8;

	const game = $derived(designer.electionParts);
	const guide = (name: string) => () => designer.guideTo(`${PATH}.${name}`);

	const sizes = $derived(tableSizes(game));
	let sizeTo = $state<number>();
	const size = $derived(sizes.find((s) => s.to >= (sizeTo ?? tableShown(game))) ?? sizes.at(-1)!);
	const sizeText = ({ from, to }: TableSize) =>
		from === to
			? t('election-designer.sizeOne', { from })
			: t('election-designer.size', { from, to });

	let picked = $state<{ card: string; space: number }>();
	/** The space being changed: the one tapped, else the first with a power. */
	const at = $derived.by(() => {
		const track = policies.tracks.find((each) => each.card === picked?.card);
		if (picked && track)
			return { card: track.card, space: Math.min(picked.space, track.length - 1), track };
		for (const each of policies.tracks) {
			const space = trackPowers(game, each.card, size.to).findIndex(Boolean);
			if (space >= 0) return { card: each.card, space, track: each };
		}
		const first = policies.tracks[0];
		return first && { card: first.card, space: 0, track: first };
	});
	/** The last space wins the game, so nothing else happens there. */
	const last = $derived(!at || at.space >= at.track.length - 1);
	const here = (mark: { card: string; from: number } | undefined) =>
		!!mark && mark.card === at?.card && mark.from === at.space + 1;

	const electedRole = $derived(
		policies.electedWin?.role ?? policies.killedWin?.role ?? game.types.at(-1)?.id ?? ''
	);
	const powers = $derived(
		POWERS.map((power): { value: SpacePower; label: string } => ({
			value: power,
			label: power === 'none' ? t('common.none') : powerName(game, power)
		}))
	);
</script>

<BuilderRow
	label={modeLabel('field', 'deck')}
	name="deck"
	path="{PATH}.deck"
	wide
	onGuide={guide('deck')}
>
	<div class="deck">
		{#each policies.cards as card (card.id)}
			<span class="count">
				<span aria-hidden="true">{card.name}</span>
				<NumberSelect
					label={t('election-designer.cardsOf', { card: card.name })}
					hideLabel
					max={DECK_MOST}
					value={policies.deck[card.id] ?? 0}
					onchange={(n) => designer.set([...PATH.split('.'), 'deck', card.id], n)}
				/>
			</span>
		{/each}
		<span class="count" data-path="{PATH}.draw">
			<span aria-hidden="true">{modeLabel('field', 'draw')}</span>
			<NumberSelect
				label={modeLabel('field', 'draw')}
				hideLabel
				min={2}
				max={DRAW_MOST}
				value={policies.draw}
				onchange={(n) => designer.set([...PATH.split('.'), 'draw'], n)}
			/>
		</span>
	</div>
</BuilderRow>
<BuilderRow
	label={modeLabel('field', 'upTo')}
	name="upTo"
	labelId="election-sizes"
	onGuide={() => designer.guideTo(`${PATH}.tracks.powers.upTo`)}
>
	<Select
		label={modeLabel('field', 'upTo')}
		labelledBy="election-sizes"
		multiple
		placeholder={t('common.none')}
		values={sizes.slice(0, -1).map((s) => String(s.to))}
		options={Array.from({ length: Math.max(0, game.setup.max - game.setup.min) }, (_, i) => ({
			value: String(game.setup.min + i),
			label: t('table-designer.players', { count: game.setup.min + i })
		}))}
		onValuesChange={(ends) => designer.changeElection((g) => withTableSizes(g, ends.map(Number)))}
	/>
</BuilderRow>
<BuilderRow
	label={modeLabel('field', 'tracks')}
	name="tracks"
	path="{PATH}.tracks"
	wide
	onGuide={guide('tracks')}
>
	<div class="board">
		<ChoiceGroup
			label={t('election-designer.tableSize')}
			hideLabel
			layout="joined"
			value={String(size.to)}
			options={sizes.map((s) => ({ value: String(s.to), label: sizeText(s) }))}
			onChange={(to) => (sizeTo = Number(to))}
			testid="election-sizes"
		/>
		{#each policies.tracks as track (track.card)}
			{@const spaces = trackPowers(game, track.card, size.to)}
			{@const { veto, electedWin } = policies}
			<SlotTrack
				title={cardName(game, track.card)}
				tone={sideOfCard(game, track.card)}
				count={track.length}
				picked={at?.card === track.card ? at.space : undefined}
				onPick={(space) => (picked = { card: track.card, space })}
				testid="election-track-{track.card}"
			>
				{#snippet head()}
					<NumberSelect
						label={t('election-designer.spacesOf', { card: cardName(game, track.card) })}
						hideLabel
						min={1}
						max={TRACK_MOST}
						value={track.length}
						format={(count) => t('election-designer.spaces', { count })}
						onchange={(n) => designer.changeElection((g) => withTrackLength(g, track.card, n))}
					/>
				{/snippet}
				{#snippet slot(i)}
					{@const power = spaces[i]}
					{#if i === track.length - 1}
						{@const team = policies.cards.find((c) => c.id === track.card)?.alignment ?? ''}
						<b class="tone">{t('elections.wins', { team: teamName(game, team) })}</b>
					{:else}
						<span class="number">{i + 1}</span>
						{#if power}<span>{powerName(game, power)}</span>{/if}
						{#if veto?.card === track.card && veto.from === i + 1}
							<small>{t('elections.vetoOpens')}</small>
						{/if}
						{#if electedWin?.card === track.card && electedWin.from === i + 1}
							<small>
								{t('election-designer.electedFrom', { role: roleName(game, electedWin.role) })}
							</small>
						{/if}
					{/if}
				{/snippet}
			</SlotTrack>
		{/each}
		{#if at}
			<SpacePanel
				title={t('election-designer.space', {
					card: cardName(game, at.card),
					number: at.space + 1
				})}
			>
				<Select
					label={t('election-designer.powerFor', { size: sizeText(size) })}
					value={trackPowers(game, at.card, size.to)[at.space] ?? 'none'}
					options={powers}
					disabled={last}
					onChange={(power) =>
						designer.changeElection((g) => withSpacePower(g, at.card, at.space, size, power))}
					testid="election-power"
				/>
				<Toggle
					label={t('election-designer.vetoHere')}
					checked={here(policies.veto)}
					disabled={last}
					onChange={(on) =>
						designer.changeElection((g) =>
							withVeto(g, on ? { card: at.card, from: at.space + 1 } : undefined)
						)}
				/>
				<Toggle
					label={t('election-designer.electedHere', {
						role: roleName(game, electedRole),
						partner: game.election.words.partner
					})}
					checked={here(policies.electedWin)}
					disabled={last || !electedRole}
					onChange={(on) =>
						designer.changeElection((g) =>
							withElectedWin(
								g,
								on ? { role: electedRole, card: at.card, from: at.space + 1 } : undefined
							)
						)}
				/>
			</SpacePanel>
		{/if}
	</div>
</BuilderRow>
<EntryList
	{designer}
	path="{PATH}.cards"
	entries={policies.cards.map((card) => ({ id: card.id, label: card.name || card.id }))}
	fields={['name', 'alignment']}
	choices={{ alignment: teamChoices(game) }}
	onRemove={(id) => designer.changeElection((g) => withoutCard(g, id))}
	add={{
		label: t('election-designer.newCard'),
		run: (name) => designer.changeElection((g) => withCard(g, name, g.alignments[0]?.id ?? ''))
	}}
/>

<style>
	.deck {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3) var(--space-6);
	}
	.count {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
	}
	.board {
		display: grid;
		gap: var(--space-3);
	}
</style>
