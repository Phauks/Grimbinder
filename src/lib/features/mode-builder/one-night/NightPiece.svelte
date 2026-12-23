<script lang="ts">
	import {
		teamUsed,
		withFirst,
		withMost,
		withoutRole,
		withPlayers
	} from '#lib/core/one-night/edit.ts';
	import { newId, withSetting } from '#lib/core/modes/table-edit.ts';
	import { modeLabel } from '#lib/features/modes/labels.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import BuilderRow from '../BuilderRow.svelte';
	import BuilderTable from '../BuilderTable.svelte';
	import type { PieceProps } from '../designer-pieces.ts';
	import DealingPiece from '../dealing/DealingPiece.svelte';
	import EntryList from '../table/EntryList.svelte';
	import { roleChoices, teamChoices } from '../table/table-fields.ts';
	import TeamsPiece from '../table/TeamsPiece.svelte';
	import CardNightPiece from './CardNightPiece.svelte';
	import DiceNightPiece from './DiceNightPiece.svelte';
	import NightWinsPiece from './NightWinsPiece.svelte';

	/** One section of a one night game (`night-sections.ts`), as a card. */
	let { designer, section }: PieceProps = $props();

	/** As many cards of one role as a room plays (`read-night.ts`). */
	const COPIES_MOST = 20;
	/** As many as a room plays, there too. */
	const MOST_PLAYERS = 20;
	const NONE = '';

	const game = $derived(designer.nightParts);
	const { cards, dice } = $derived(game.night);
	const first = $derived(cards?.first ?? {});
	const firstCards = $derived(Object.values(first).reduce((sum, n) => sum + n, 0));

	/** The role an optional one takes the place of, and the fewest players it needs. */
	function setOptional(id: string, change: { instead?: string; from?: number } | undefined) {
		designer.changeNight((g) => ({
			...g,
			types: g.types.map((role) => {
				if (role.id !== id) return role;
				const optional = change && {
					instead: role.optional?.instead ?? NONE,
					from: role.optional?.from ?? g.setup.min,
					...change
				};
				return withSetting(role, 'optional', optional?.instead ? optional : undefined);
			})
		}));
	}
</script>

{#snippet roleMore(id: string, i: number)}
	{@const role = game.types[i]}
	{#if cards}
		<BuilderRow
			label={modeLabel('field', 'most')}
			name="most"
			path="game.types[{i}].most"
			onGuide={() => designer.guideTo('game.types.most')}
		>
			<NumberSelect
				label={modeLabel('field', 'most')}
				hideLabel
				min={1}
				max={COPIES_MOST}
				value={role?.most ?? 1}
				format={(count) => t('night-designer.cards', { count })}
				onchange={(n) => designer.changeNight((g) => withMost(g, id, n))}
			/>
		</BuilderRow>
	{:else}
		<BuilderRow
			label={modeLabel('field', 'optional')}
			name="optional"
			path="game.types[{i}].optional"
			labelId="night-optional-{id}"
			onGuide={() => designer.guideTo('game.types.optional')}
		>
			<div class="optional">
				<Select
					label={modeLabel('field', 'optional')}
					labelledBy="night-optional-{id}"
					value={role?.optional?.instead ?? NONE}
					disabled={id === dice?.taker}
					options={[
						{ value: NONE, label: t('common.none') },
						...roleChoices(game).filter(({ value }) => value !== id && value !== dice?.taker)
					]}
					onChange={(instead) => setOptional(id, instead ? { instead } : undefined)}
				/>
				<NumberSelect
					label={t('night-designer.optionalFrom')}
					hideLabel
					min={game.setup.min}
					max={game.setup.max}
					value={role?.optional?.from ?? game.setup.min}
					disabled={!role?.optional}
					format={(count) => t('table-designer.players', { count })}
					onchange={(from) => setOptional(id, { from })}
				/>
			</div>
		</BuilderRow>
	{/if}
{/snippet}

<BuilderTable path={section.id} testid="night-section">
	{#snippet head()}{section.label}{/snippet}
	{#if section.id === 'game.alignments'}
		<TeamsPiece
			{designer}
			teams={game.alignments}
			used={(id) => teamUsed(game, id)}
			onChange={(change) =>
				designer.changeNight((g) => ({ ...g, alignments: change(g.alignments) }))}
		/>
	{:else if section.id === 'game.types'}
		<EntryList
			{designer}
			path="game.types"
			entries={game.types.map(({ id, one }) => ({
				id,
				label: one || id,
				locked: game.types.length < 2 || id === dice?.taker
			}))}
			fields={['one', 'many', 'alignment', 'ability', 'takesOne']}
			choices={{ alignment: teamChoices(game) }}
			more={roleMore}
			onRemove={(id) => designer.changeNight((g) => withoutRole(g, id))}
			add={{
				label: t('table-designer.newRole'),
				run: (name) =>
					designer.changeNight((g) => ({
						...g,
						types: [
							...g.types,
							{
								id: newId(name, g.types),
								one: name,
								many: name,
								alignment: g.alignments[0]?.id ?? '',
								ability: ''
							}
						]
					}))
			}}
		/>
	{:else if section.id === 'game.setup'}
		<DealingPiece
			{designer}
			setup={game.setup}
			{game}
			least={3}
			most={MOST_PLAYERS}
			fixed={dice?.taker}
			onPlayers={(min, max) => designer.changeNight((g) => withPlayers(g, min, max))}
			onCounts={cards
				? undefined
				: (counts) => designer.changeNight((g) => ({ ...g, setup: { ...g.setup, counts } }))}
		/>
		{#if cards}
			<BuilderRow
				label={modeLabel('field', 'first')}
				name="first"
				path="game.night.cards.first"
				wide
				onGuide={() => designer.guideTo('game.night.cards.first')}
			>
				<div class="first" data-testid="designer-first">
					{#each game.types as role (role.id)}
						<NumberSelect
							label={role.many || role.id}
							max={role.most ?? 1}
							value={first[role.id] ?? 0}
							onchange={(n) => designer.changeNight((g) => withFirst(g, role.id, n))}
						/>
					{/each}
					<span class="total">
						<span>{t('table-designer.dealt')}</span>
						<CountBadge count={firstCards} />
					</span>
				</div>
			</BuilderRow>
		{/if}
	{:else if section.id === 'game.wins'}
		<NightWinsPiece {designer} />
	{:else if cards}
		<CardNightPiece {designer} {cards} />
	{:else if dice}
		<DiceNightPiece {designer} {dice} />
	{/if}
</BuilderTable>

<style>
	.first {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 9rem), 1fr));
		align-items: end;
		gap: var(--space-3);
	}
	.total {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--tap-target);
	}
	.optional {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		gap: var(--space-2);
	}
</style>
