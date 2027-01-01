<script lang="ts">
	import { wholeDeck, type TrickParts } from '#lib/core/data/ruleset/read-trick.ts';
	import { trickDraft } from '#lib/core/trick-games/edit.ts';
	import { fieldLabel, modeLabel } from '#lib/features/modes/labels.ts';
	import { cardName, rankName } from '#lib/features/trick-games/trick-words.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import BuilderField from '../BuilderField.svelte';
	import BuilderRow from '../BuilderRow.svelte';
	import type { Designer } from '../designer.svelte.ts';
	import { fieldAt } from '../table/table-fields.ts';
	import SendsField from './SendsField.svelte';

	/**
	 * One setting of a trick-taking game, wherever it is in the file: the game's own, or what a
	 * round card changes. Suits and cards are chosen by name, and what the format guide's
	 * own control (`BuilderField`) can't offer has one here.
	 */
	interface Props {
		designer: Designer;
		/** The object it is in, as the format guide names it (`game.twists.play`). */
		of: string;
		/** Where that object is in this file (`['game', 'twists', 0, 'play']`). */
		at: readonly (string | number)[];
		name: string;
	}
	let { designer, of, at, name }: Props = $props();

	type Sends = TrickParts['pass'][number];
	const WINS = ['highest', 'lowest', 'second', 'furthest', 'off-suit'] as const;
	const TO = ['left', 'right', 'across'] as const;
	const MOST = 30;
	/** Cards of a hand. */
	const COUNT_MOST = 20;
	/** Points that end a game. */
	const ENDS = [0, 5, 10, 15, 20, 25, 30, 40, 50, 75, 100, 150, 200, 250, 300, 500];

	const game = $derived(trickDraft(designer.gameParts));
	const parent = $derived(of.split('.').at(-1) ?? '');
	const keys = $derived([...at, name]);
	const value = $derived(
		keys.reduce<unknown>(
			(from, key) => (from as Record<string | number, unknown> | undefined)?.[key],
			designer.file
		)
	);
	const path = $derived(
		keys.reduce<string>(
			(so, key) => (typeof key === 'number' ? `${so}[${key}]` : so ? `${so}.${key}` : key),
			''
		)
	);
	const set = (next: unknown, ...more: (string | number)[]) =>
		designer.set([...keys, ...more], next);
	const label = $derived(fieldLabel(parent, name));
	const object = $derived((value ?? {}) as Record<string, number | undefined>);

	const suits = $derived(game.deck.suits.map(({ id, many }) => ({ value: id, label: many || id })));
	const cards = $derived(
		wholeDeck(game).map((card) => ({ value: card, label: cardName(game, card) }))
	);
	const choices = $derived(
		['trump', 'wild', 'closed', 'double'].includes(name)
			? suits
			: name === 'card' || name === 'cards' || name === 'not'
				? cards
				: undefined
	);
	/** An object of numbers by suit or card, left out of the file once it has none. */
	function setBy(id: string, points: number | undefined) {
		const next = { ...object, [id]: points };
		if (points === undefined) delete next[id];
		set(Object.keys(next).length ? next : undefined);
	}
	const points = $derived(parent === 'points');
	const ranks = $derived(
		Array.from(
			{ length: Math.max(0, game.deck.high - game.deck.low + 1) },
			(_, i) => game.deck.low + i
		)
	);
	const rounds = $derived((name === 'pass' && of === 'game' ? game.pass : []) as Sends[]);
	const testid = $derived(`trick-${parent}-${name}`);
</script>

{#if name === 'pass' && of === 'game'}
	<BuilderRow {label} {path} wide>
		<div class="rows">
			{#each rounds as sends, i (i)}
				<div class="line">
					<span class="round">{t('trick-designer.roundAt', { number: i + 1 })}</span>
					<SendsField {sends} onChange={(next) => set(next, i)} testid="{testid}-{i}" />
					<DeleteButton
						label={t('trick-designer.removeRound', { number: i + 1 })}
						onclick={() => set(rounds.toSpliced(i, 1))}
					/>
				</div>
			{/each}
			<Button icon="add" onclick={() => set([...rounds, [{ count: 1, to: 'left' }]])}
				>{t('trick-designer.addRound')}</Button
			>
		</div>
	</BuilderRow>
{:else if name === 'pass'}
	<BuilderRow {label} {path} wide>
		<SendsField
			sends={(value ?? []) as Sends}
			onChange={(next) => set(next.length ? next : undefined)}
			{testid}
		/>
	</BuilderRow>
{:else if of === 'game.play' && name === 'wins'}
	<!-- Left out, the highest card wins: a game always has one of these. -->
	<BuilderRow {label} {path}>
		<Select
			{label}
			hideLabel
			value={game.play.wins ?? 'highest'}
			options={WINS.map((wins) => ({ value: wins, label: modeLabel('value', wins) }))}
			onChange={(wins) => set(wins === 'highest' ? undefined : wins)}
			{testid}
		/>
	</BuilderRow>
{:else if points && name === 'suits'}
	<BuilderRow {label} {path} wide>
		<div class="some">
			{#each suits as suit (suit.value)}
				<NumberSelect
					label={suit.label}
					min={-MOST}
					max={MOST}
					value={object[suit.value] ?? 0}
					onchange={(n) => setBy(suit.value, n || undefined)}
					testid="{testid}-{suit.value}"
				/>
			{/each}
		</div>
	</BuilderRow>
{:else if points && name === 'cards'}
	<BuilderRow {label} {path} wide>
		<div class="rows">
			{#each Object.entries(object) as [card, n] (card)}
				<div class="line">
					<NumberSelect
						label={cardName(game, card)}
						min={-MOST}
						max={MOST}
						value={n ?? 0}
						onchange={(next) => setBy(card, next)}
						testid="{testid}-{card}"
					/>
					<DeleteButton
						label={t('table-designer.remove', { name: cardName(game, card) })}
						onclick={() => setBy(card, undefined)}
					/>
				</div>
			{/each}
			<Select
				label={t('trick-designer.addCard')}
				value=""
				placeholder={t('common.none')}
				options={cards.filter((card) => !(card.value in object))}
				onChange={(card) => setBy(card, 1)}
				testid="{testid}-add"
			/>
		</div>
	</BuilderRow>
{:else if name === 'aside'}
	<BuilderRow {label} {path} wide>
		<div class="some">
			<Toggle
				{label}
				hideLabel
				checked={value !== undefined}
				onChange={(on) => set(on ? {} : undefined)}
			/>
			<NumberSelect
				label={t('trick-designer.asideCount')}
				max={COUNT_MOST}
				value={object.count ?? 0}
				format={(n) => (n ? String(n) : t('trick-designer.half'))}
				disabled={value === undefined}
				onchange={(n) => set(n || undefined, 'count')}
				testid="{testid}-count"
			/>
			<Select
				label={t('trick-designer.asideTo')}
				value={String(object.to ?? '')}
				options={[
					{ value: '', label: t('trick-designer.asideOwn') },
					...TO.map((to) => ({ value: to, label: t(`trick-designer.to.${to}`) }))
				]}
				disabled={value === undefined}
				onChange={(to) => set(to || undefined, 'to')}
				testid="{testid}-to"
			/>
		</div>
	</BuilderRow>
{:else if points && name === 'pairs'}
	<BuilderRow {label} {path} wide>
		<div class="some">
			<Toggle
				{label}
				hideLabel
				checked={value !== undefined}
				disabled={suits.length < 2}
				onChange={(on) =>
					set(on ? { suit: suits[0].value, with: suits[1].value, same: 0, other: 0 } : undefined)}
			/>
			{#each ['suit', 'with'] as const as key (key)}
				<Select
					label={t(`trick-designer.pair.${key}`)}
					value={String(object[key] ?? '')}
					placeholder={t('common.none')}
					options={suits}
					disabled={value === undefined}
					onChange={(suit) => set(suit, key)}
					testid="{testid}-{key}"
				/>
			{/each}
			{#each ['same', 'other'] as const as key (key)}
				<NumberSelect
					label={t(`trick-designer.pair.${key}`)}
					min={-MOST}
					max={MOST}
					value={object[key] ?? 0}
					disabled={value === undefined}
					onchange={(n) => set(n, key)}
					testid="{testid}-{key}"
				/>
			{/each}
		</div>
	</BuilderRow>
{:else if points && (name === 'trick' || name === 'none')}
	<BuilderRow {label} {path}>
		<NumberSelect
			{label}
			hideLabel
			min={-MOST}
			max={MOST}
			value={typeof value === 'number' ? value : 0}
			onchange={(n) => set(n || undefined)}
			{testid}
		/>
	</BuilderRow>
{:else if points && name === 'all'}
	<BuilderRow {label} {path} wide>
		<div class="some">
			<Toggle
				label={t('trick-designer.all')}
				checked={value !== undefined}
				onChange={(on) => set(on ? { winner: 0 } : undefined)}
			/>
			{#each ['winner', 'others'] as const as whose (whose)}
				<NumberSelect
					label={t(`trick-designer.all.${whose}`)}
					min={-MOST}
					max={MOST}
					value={object[whose] ?? 0}
					disabled={value === undefined}
					onchange={(n) => set(n || whose === 'winner' ? n : undefined, whose)}
					testid="{testid}-{whose}"
				/>
			{/each}
		</div>
	</BuilderRow>
{:else if parent === 'end' && name === 'points'}
	<BuilderRow {label} {path}>
		<NumberSelect
			{label}
			hideLabel
			max={ENDS.at(-1)!}
			values={ENDS}
			format={(n) => (n ? String(n) : t('common.none'))}
			value={typeof value === 'number' ? value : 0}
			onchange={(n) => set(n || undefined)}
			{testid}
		/>
	</BuilderRow>
{:else if name === 'names'}
	<BuilderRow {label} {path} wide>
		<div class="some names">
			{#each ranks as rank (rank)}
				<TextField
					label={String(rank)}
					value={game.deck.names?.[rank] ?? ''}
					placeholder={rankName({ deck: { ...game.deck, names: undefined } }, rank)}
					maxlength={3}
					oninput={(text) => {
						const next: Record<string, string> = { ...game.deck.names, [rank]: text };
						if (!text) delete next[rank];
						set(Object.keys(next).length ? next : undefined);
					}}
				/>
			{/each}
		</div>
	</BuilderRow>
{:else}
	<BuilderField
		field={fieldAt(designer.tableKind?.guide ?? [], of, name)}
		{parent}
		{path}
		{value}
		{choices}
		onChange={(next) => set(next)}
	/>
{/if}

<style>
	.rows {
		display: grid;
		justify-items: start;
		gap: var(--space-2);
	}
	.line,
	.some {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: var(--space-2);
	}
	.round {
		align-self: center;
		min-width: 6rem;
	}
	.names > :global(*) {
		width: 4.5rem;
	}
</style>
