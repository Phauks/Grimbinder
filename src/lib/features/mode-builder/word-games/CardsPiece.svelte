<script lang="ts">
	import { teamTone } from '#lib/core/data/character-type.ts';
	import {
		canLeaveOut,
		withCount,
		withFlag,
		withHolds,
		withRest,
		type Holds
	} from '#lib/core/word-games/edit.ts';
	import { called, type WordRole } from '#lib/core/word-games/rules.ts';
	import { WORD_LISTS } from '#lib/core/word-games/word-lists.ts';
	import { fieldLabel } from '#lib/features/modes/labels.ts';
	import CardFace from '#lib/features/word-games/CardFace.svelte';
	import WordCard from '#lib/features/word-games/WordCard.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import BuilderRow from '../BuilderRow.svelte';
	import type { Designer } from '../designer.svelte.ts';
	import DealingPiece from '../table/DealingPiece.svelte';
	import SlotTrack from '../table/SlotTrack.svelte';
	import SpacePanel from '../table/SpacePanel.svelte';

	/**
	 * The cards players are dealt (Trevor picked them, 2026-12-23): what each role's card says, as
	 * its player sees it, and the settings of the one picked under them. A setting that doesn't
	 * apply to the role stays in its place, switched off.
	 */
	let { designer }: { designer: Designer } = $props();

	const PATH = 'game.types';
	/** The fewest who can play, and as many of one role as a room plays (`read-word.ts`). */
	const LEAST = 3;
	const ROLES_MOST = 10;
	const HOLDS: readonly Holds[] = ['word', 'near', 'none'];

	const game = $derived(designer.wordParts);
	const once = $derived(game.vote.until === 'once');
	/** Two words of the game's own list, as its cards would show them. */
	const list = $derived(WORD_LISTS.find(({ id }) => id === game.word.list) ?? WORD_LISTS[0]!);

	let chosen = $state<string>();
	const at = $derived.by(() => {
		const own = game.types.findIndex(({ id }) => id === chosen);
		// The role without the word is the one a game is about.
		return own >= 0
			? own
			: Math.max(
					0,
					game.types.findIndex((role) => !role.rest)
				);
	});
	const role = $derived(game.types[at]);

	/** How many players hold the card. */
	function holders({ rest, count }: WordRole): string {
		if (rest) return t('word-designer.everyoneElse');
		if (!count) return t('word-designer.holders', { count: 1 });
		if (count.least === 0) return t('word-designer.upTo', { count: count.most });
		if (count.least === count.most) return t('word-designer.holders', { count: count.most });
		return t('word-designer.fromTo', { least: count.least, most: count.most });
	}
</script>

<DealingPiece
	{designer}
	setup={game.setup}
	roles={game.types}
	least={LEAST}
	onPlayers={(min, max) => designer.changeWord((g) => ({ ...g, setup: { ...g.setup, min, max } }))}
	onCounts={() => {}}
/>
<BuilderRow
	label={t('word-designer.cards')}
	name="types"
	path={PATH}
	wide
	onGuide={() => designer.guideTo(`${PATH}.card`)}
>
	<div class="cards">
		<SlotTrack
			title={t('word-designer.cardsSay')}
			count={game.types.length}
			picked={role ? at : undefined}
			onPick={(i) => (chosen = game.types[i]?.id)}
			shape="faces"
			testid="word-cards"
		>
			{#snippet slot(i)}
				{@const r = game.types[i]}
				{#if r}
					<b class="role" data-team={teamTone(r.alignment, game)}>{r.one || r.id}</b>
					<CardFace>
						<WordCard
							odd={r.card === 'none' ? called(r) || r.id : undefined}
							word={list.words[r.card === 'near' ? 1 : 0]}
							category={list.name}
						/>
					</CardFace>
					<small>{holders(r)}</small>
				{/if}
			{/snippet}
		</SlotTrack>
		{#if role}
			{@const { id, rest, count } = role}
			<SpacePanel title={role.one || id}>
				<Select
					label={fieldLabel('types', 'card')}
					value={role.card}
					options={HOLDS.map((value) => ({ value, label: t(`word-designer.holds.${value}`) }))}
					disabled={!!rest}
					onChange={(card) => designer.changeWord((g) => withHolds(g, id, card))}
					testid="word-holds"
				/>
				<div class="fields">
					<NumberSelect
						label={fieldLabel('count', 'least')}
						min={canLeaveOut(game, id) ? 0 : 1}
						max={ROLES_MOST}
						value={count?.least ?? 1}
						disabled={!!rest || once}
						onchange={(least) => designer.changeWord((g) => withCount(g, id, { least }))}
						testid="word-least"
					/>
					<NumberSelect
						label={fieldLabel('count', 'most')}
						min={1}
						max={ROLES_MOST}
						value={count?.most ?? 1}
						disabled={!!rest || once}
						onchange={(most) => designer.changeWord((g) => withCount(g, id, { most }))}
						testid="word-most"
					/>
					<NumberSelect
						label={fieldLabel('count', 'first')}
						min={count?.least ?? 1}
						max={count?.most ?? 1}
						value={count?.first ?? 1}
						disabled={!count}
						onchange={(first) => designer.changeWord((g) => withCount(g, id, { first }))}
						testid="word-first"
					/>
				</div>
				<div class="fields">
					<Toggle
						label={fieldLabel('types', 'rest')}
						checked={!!rest}
						disabled={!!rest}
						onChange={() => designer.changeWord((g) => withRest(g, id))}
					/>
					{#each ['guess', 'notFirst'] as const as flag (flag)}
						<Toggle
							label={fieldLabel('types', flag)}
							checked={!!role[flag]}
							disabled={!!rest}
							onChange={(on) => designer.changeWord((g) => withFlag(g, id, flag, on))}
						/>
					{/each}
				</div>
			</SpacePanel>
		{/if}
	</div>
</BuilderRow>

<style>
	.cards {
		--card-face: min(8.5rem, 100%);
		--card-face-text: 0.78rem;
		display: grid;
		gap: var(--space-3);
	}
	.fields {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 9.5rem), 1fr));
		align-items: end;
		gap: var(--space-3);
	}
	.role[data-team='good'] {
		color: var(--good-text);
	}
	.role[data-team='evil'] {
		color: var(--evil-text);
	}
</style>
