<script lang="ts">
	import { wholeDeck } from '#lib/core/data/ruleset/read-trick.ts';
	import type { PowerEffect } from '#lib/core/data/ruleset/trick-parts.ts';
	import {
		trickDraft,
		withNewPower,
		withNewTwist,
		withoutPower,
		withoutTwist
	} from '#lib/core/trick-games/edit.ts';
	import { cardName } from '#lib/features/trick-games/trick-words.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import BuilderRow from '../BuilderRow.svelte';
	import type { Designer } from '../designer.svelte.ts';
	import SlotTrack from '../table/SlotTrack.svelte';
	import SpacePanel from '../table/SpacePanel.svelte';
	import { PLAY_SETTINGS, POWER_KINDS } from './trick-settings.ts';
	import { changeTrick } from './round-games.ts';
	import TrickSetting from './TrickSetting.svelte';

	/**
	 * The round cards or the powers of a trick-taking game by name, as a game of two rooms shows
	 * its cards (RoomsCards): choose one for what it says and does.
	 */
	let { designer, of }: { designer: Designer; of: 'twists' | 'powers' } = $props();

	const NAME_MOST = 60;
	const ABOUT_MOST = 200;
	const MOST_RANK = 30;

	const game = $derived(trickDraft(designer.gameParts));
	const change = (to: Parameters<typeof changeTrick>[1]) => changeTrick(designer, to);
	const powers = $derived(of === 'powers');
	const cards = $derived(powers ? game.powers.cards : game.twists);
	const path = $derived(powers ? 'game.powers.cards' : 'game.twists');
	let chosen = $state(0);
	const at = $derived(Math.max(0, Math.min(chosen, cards.length - 1)));
	const card = $derived(cards[at]);
	const keys = $derived([...path.split('.'), at]);
	const deck = $derived(wholeDeck(game).map((id) => ({ value: id, label: cardName(game, id) })));
	const does = $derived(game.powers.cards[at]?.does);

	function setKind(kind: PowerEffect['kind']) {
		// Each with what it can't do without.
		const next: PowerEffect =
			kind === 'above'
				? { kind, rank: 5 }
				: kind === 'zero'
					? { kind, most: 7 }
					: kind === 'lead-suit'
						? { kind, suit: game.deck.suits[0]?.id ?? '' }
						: { kind };
		designer.set([...keys, 'does'], next);
	}

	let name = $state('');
	function add() {
		if (!name.trim()) return;
		chosen = cards.length;
		change((g) => (powers ? withNewPower : withNewTwist)(g, name.trim()));
		name = '';
	}
</script>

<BuilderRow label={t(powers ? 'trick-designer.powers' : 'trick-designer.roundCards')} {path} wide>
	<div class="cards">
		{#if powers}
			<NumberSelect
				label={t('trick-designer.offer')}
				min={1}
				max={4}
				value={game.powers.offer}
				onchange={(offer) => change((g) => ({ ...g, powers: { ...g.powers, offer } }))}
				testid="trick-offer"
			/>
		{/if}
		{#if cards.length}
			<SlotTrack
				title={t(powers ? 'trick-designer.powerCount' : 'trick-designer.cardCount', {
					count: cards.length
				})}
				count={cards.length}
				picked={at}
				onPick={(i) => (chosen = i)}
				shape="names"
				testid="trick-{of}"
			>
				{#snippet slot(i)}{cards[i]?.name}{/snippet}
			</SlotTrack>
		{/if}
		{#if card}
			<SpacePanel title={card.name}>
				<div class="fields" data-path="{path}[{at}]">
					<TextField
						label={t('trick-designer.name')}
						value={card.name}
						maxlength={NAME_MOST}
						oninput={(text) => designer.set([...keys, 'name'], text)}
						testid="trick-card-name"
					/>
					<div class="wide">
						<TextField
							label={t('trick-designer.about')}
							value={card.about}
							maxlength={ABOUT_MOST}
							oninput={(text) => designer.set([...keys, 'about'], text)}
							testid="trick-card-about"
						/>
					</div>
					{#if powers && does}
						<Select
							label={t('trick-designer.does')}
							value={does.kind}
							options={POWER_KINDS.map((kind) => ({
								value: kind,
								label: t(`trick-designer.does.${kind}`)
							}))}
							onChange={(kind) => setKind(kind as PowerEffect['kind'])}
							testid="trick-power-does"
						/>
						<!-- In place for every kind, so choosing another moves nothing. -->
						<NumberSelect
							label={t(
								does.kind === 'zero' ? 'trick-designer.zeroMost' : 'trick-designer.aboveRank'
							)}
							max={MOST_RANK}
							value={does.kind === 'above' ? does.rank : does.kind === 'zero' ? does.most : 0}
							disabled={does.kind !== 'above' && does.kind !== 'zero'}
							onchange={(n) =>
								designer.set([...keys, 'does', does.kind === 'zero' ? 'most' : 'rank'], n)}
							testid="trick-power-rank"
						/>
						<Select
							label={t('trick-designer.suit')}
							value={does.kind === 'lead-suit' ? does.suit : ''}
							placeholder={t('common.none')}
							options={game.deck.suits.map(({ id, many }) => ({ value: id, label: many || id }))}
							disabled={does.kind !== 'lead-suit'}
							onChange={(suit) => designer.set([...keys, 'does', 'suit'], suit)}
							testid="trick-power-suit"
						/>
						<Select
							label={t('trick-designer.exceptFor')}
							multiple
							values={does.kind === 'swap' || does.kind === 'redeal' ? [...(does.not ?? [])] : []}
							options={deck}
							disabled={does.kind !== 'swap' && does.kind !== 'redeal'}
							onValuesChange={(not) =>
								designer.set([...keys, 'does', 'not'], not.length ? not : undefined)}
							testid="trick-power-not"
						/>
					{:else}
						<TrickSetting {designer} of="game.twists" at={keys} name="final" />
						<TrickSetting {designer} of="game.twists" at={keys} name="pass" />
						{#each PLAY_SETTINGS as setting (setting)}
							<TrickSetting
								{designer}
								of="game.twists.play"
								at={[...keys, 'play']}
								name={setting}
							/>
						{/each}
						{#each ['suits', 'cards', 'trick', 'none', 'double', 'pairs', 'noAll'] as setting (setting)}
							<TrickSetting
								{designer}
								of="game.twists.points"
								at={[...keys, 'points']}
								name={setting}
							/>
						{/each}
					{/if}
					<DeleteButton
						label={t('table-designer.remove', { name: card.name })}
						onclick={() => change((g) => (powers ? withoutPower : withoutTwist)(g, card.id))}
					/>
				</div>
			</SpacePanel>
		{/if}
		<div class="add">
			<TextField
				label={t(powers ? 'trick-designer.newPower' : 'trick-designer.newCard')}
				bind:value={name}
				maxlength={NAME_MOST}
				oncommit={add}
				testid="trick-new-{of}"
			/>
			<Button
				icon="add"
				disabled={!name.trim()}
				aria-label={t('table-designer.addTo', {
					list: t(powers ? 'trick-designer.newPower' : 'trick-designer.newCard')
				})}
				onclick={add}>{t('table-designer.add')}</Button
			>
		</div>
	</div>
</BuilderRow>

<style>
	.cards {
		display: grid;
		gap: var(--space-3);
	}
	.fields {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 14rem), 1fr));
		align-items: end;
		gap: var(--space-3);
	}
	.wide {
		grid-column: 1 / -1;
	}
	.add {
		display: grid;
		grid-template-columns: minmax(0, 24rem) auto;
		justify-content: start;
		align-items: end;
		gap: var(--space-2);
	}
</style>
