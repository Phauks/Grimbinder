<script lang="ts">
	import { typeJoins } from '#lib/core/model/selectors.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import type { CharacterId, SeatedType } from '#lib/core/data/index.ts';
	import type { GivenInstead } from '#lib/core/data/jinx-rules.ts';
	import { rulesOf } from '#lib/core/data/rules-of.ts';
	import { alignmentOf, trueCharacter, typeOf, type SeatId } from '#lib/core/model/index.ts';
	import { abilityState } from '#lib/core/rules/abilities/ability.ts';
	import { demonGoodNeighbours, replacingReminder } from '#lib/core/rules/abilities/becomes.ts';
	import { givenInstead } from '#lib/core/rules/jinxes/jinxes.ts';
	import { type NightStep } from '#lib/core/rules/night/night-order.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import {
		typeLabel,
		typePlural,
		typeText,
		typeWithArticle
	} from '#lib/features/reference/game-words.svelte.ts';
	import { seatName } from '#lib/features/game/seat-label.ts';
	import ShowToPlayerButton from '#lib/features/show/ShowToPlayerButton.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import CharacterPicker from '#lib/features/grimoire/seats/CharacterPicker.svelte';
	import type { Grimoire } from '#lib/features/grimoire/grimoire.svelte.ts';
	import SeatChooser from '#lib/features/grimoire/seats/SeatChooser.svelte';

	/**
	 * A step whose character gives the Storyteller an ability (`givesAbility` to the
	 * Storyteller): once the Plague Doctor has died, the Storyteller picks the Minion ability
	 * they gain, which then sits on the board with the Fabled and Loric
	 * (https://wiki.bloodontheclocktower.com/Plague_Doctor; Trevor, 2026-10-30). If the Plague
	 * Doctor was drunk or poisoned when it died nothing is gained: a warning, never a lock.
	 *
	 * A jinx may send the picked ability elsewhere (`givenInstead`, the Plague Doctor's Related
	 * Jinxes): a Minion holds it and is shown it (`a-minion`, as a held ability via the Plague
	 * Doctor), a player becomes it (`becomes`, then asked whether they turn evil), one of the
	 * Demon's good neighbours becomes it under the token they were shown (`becomes` with
	 * `where`, its Is The reminder, which asks the same), or up to `upTo` players become a
	 * character of a type (`becomes` with `type`: the Baron's two Outsiders). The step then
	 * offers that instead.
	 */
	interface Props {
		grimoire: Grimoire;
		step: NightStep;
		/** Show a character to its player (a Minion learns the ability it gains). */
		onShow?: (characterId: CharacterId) => void;
	}

	let { grimoire, step, onShow }: Props = $props();

	const game = $derived(grimoire.game);
	const characters = $derived(grimoire.open.characters);
	const via = $derived(step.character?.id);
	const rule = $derived(via ? rulesOf(via, characters)?.givesAbility : undefined);
	const held = $derived(game.storytellerAbilities?.find((a) => a.via === via)?.characterId);
	// The giver's players: whether any died with a working ability.
	const givers = $derived(
		via ? game.seating.filter((s) => trueCharacter(game, s, characters) === via) : []
	);
	const dead = $derived(givers.filter((s) => game.seats[s].dead));
	const impaired = $derived(
		dead.length > 0 && dead.every((s) => abilityState(game, s, characters).impairments.length > 0)
	);
	let pickerOpen = $state(false);

	// ── A jinx's follow-up ──
	// The ability picked whose jinx sends it elsewhere, and what happens instead.
	let picked = $state<{ characterId: CharacterId; rule: GivenInstead }>();
	// The changes made for it on this step (a player who became the character, or an Outsider).
	let made = $state<{ seatId: SeatId; characterId: CharacterId }[]>([]);
	$effect.pre(() => {
		void step.id;
		picked = undefined;
		made = [];
	});
	let seatOpen = $state(false);
	let typeOpen = $state(false);
	let chosen = $state<SeatId>();

	// The Minions who hold an ability this giver sent them (`a-minion`).
	const minionHolders = $derived(
		via
			? game.seating.flatMap((seatId) =>
					(game.seats[seatId].abilities ?? [])
						.filter((a) => a.via === via)
						.map((a) => ({ seatId, characterId: a.characterId }))
				)
			: []
	);
	// What was picked on this step, else the ability a Minion already holds from this giver.
	const instead = $derived.by((): { characterId: CharacterId; rule: GivenInstead } | undefined => {
		if (picked) return picked;
		const first = minionHolders[0];
		return first ? { characterId: first.characterId, rule: { instead: 'a-minion' } } : undefined;
	});
	// What happens instead: a Minion holds it, players become a type, or a player becomes it.
	const kind = $derived(
		instead?.rule.instead === 'a-minion' ? 'a-minion' : instead?.rule.type ? 'type' : 'partner'
	);
	const neighbourOnly = $derived(instead?.rule.where === 'demon-good-neighbour');
	const upTo = $derived(instead?.rule.upTo ?? 1);
	const madeType = $derived(instead?.rule.type);
	const NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six'];
	const upToWords = $derived(NUMBER_WORDS[upTo] ?? String(upTo));
	// Takes back what a Minion was given, when the Storyteller picks again.
	function takeBack() {
		if (!via) return;
		for (const { seatId } of minionHolders) grimoire.run({ type: 'SetHeldAbility', seatId, via });
	}
	const shown = $derived(kind === 'a-minion' ? minionHolders : made);
	const neighbours = $derived(new Set(demonGoodNeighbours(game, characters)));
	const offered = $derived.by((): ((seatId: SeatId) => boolean) => {
		if (kind === 'a-minion')
			return (id) => typeOf(game, id, characters) === 'minion' && !game.seats[id].dead;
		if (neighbourOnly) return (id) => neighbours.has(id);
		return (id) => game.seats[id].characterId !== undefined;
	});
	const more = $derived(
		instead !== undefined && (kind === 'a-minion' ? shown.length === 0 : made.length < upTo)
	);
	const madeTypes = $derived<readonly SeatedType[]>(
		madeType && !typeJoins(game, madeType) ? [madeType as SeatedType] : []
	);
	const inPlay = $derived(game.seating.flatMap((id) => trueCharacter(game, id, characters) ?? []));

	function pick(characterId: CharacterId | undefined) {
		pickerOpen = false;
		if (!via) return;
		const rule = characterId ? givenInstead(via, characterId, game.script, characters) : undefined;
		if (characterId !== undefined && characterId === instead?.characterId) {
			seatOpen = more;
			return;
		}
		takeBack();
		if (characterId && rule) {
			picked = { characterId, rule };
			made = [];
			if (held) grimoire.run({ type: 'SetStorytellerAbility', via });
			seatOpen = true;
			return;
		}
		picked = undefined;
		made = [];
		if (held !== characterId) grimoire.run({ type: 'SetStorytellerAbility', via, characterId });
	}

	function chooseSeat(seatId: SeatId) {
		seatOpen = false;
		const now = instead;
		if (!via || !now) return;
		const { characterId } = now;
		if (kind === 'a-minion') {
			grimoire.run({ type: 'SetHeldAbility', seatId, via, characterId });
			return;
		}
		if (kind === 'type') {
			chosen = seatId;
			typeOpen = true;
			return;
		}
		const reminder = neighbourOnly ? replacingReminder(characterId, characters) : undefined;
		// Placing the reminder asks whether they turn evil, as at setup.
		const ok = reminder
			? grimoire.run({ type: 'AddReminder', seatId, reminder })
			: grimoire.run({ type: 'AssignCharacter', seatId, characterId, by: via });
		if (!ok) return;
		made = [{ seatId, characterId }];
		if (!reminder && alignmentOf(grimoire.game, seatId) !== 'evil')
			grimoire.alignmentAsk = { seatId, characterId, alignment: 'evil' };
	}

	function chooseOfType(characterId: CharacterId) {
		typeOpen = false;
		const seatId = chosen;
		chosen = undefined;
		if (!seatId || !via) return;
		if (grimoire.run({ type: 'AssignCharacter', seatId, characterId, by: via }))
			made = [...made.filter((m) => m.seatId !== seatId), { seatId, characterId }];
	}

	// The chooser's plain title; its heading shows the character as a badge.
	const oneOfType = $derived(madeType ? typeWithArticle(madeType) : '');
	const insteadTitle = $derived(
		kind === 'a-minion'
			? 'Gains the ability'
			: kind === 'type'
				? `Becomes ${oneOfType}`
				: 'Becomes the character'
	);
</script>

{#snippet badge(characterId: CharacterId)}<CharacterPiece
		template="badge"
		{characterId}
		character={characters.get(characterId)}
		interactive={false}
	/>{/snippet}

{#if rule?.to === 'storyteller' && (dead.length > 0 || held || instead)}
	<h3>{t('day.hostAbility')}</h3>
	<div class="row" data-testid="storyteller-ability">
		{#if held}
			<CharacterPiece template="badge" characterId={held} character={characters.get(held)} />
		{:else if instead}
			<CharacterPiece
				template="badge"
				characterId={instead.characterId}
				character={characters.get(instead.characterId)}
			/>
		{:else}
			<NoneState inline />
		{/if}
		<Button variant="quiet" onclick={() => (pickerOpen = true)}>
			{held || instead ? 'Change' : 'Choose'}
		</Button>
	</div>
	{#if impaired && !held && !instead}
		<p class="warn" role="note">
			Drunk or poisoned when it died: the Storyteller gains no ability.
		</p>
	{/if}
	{#if instead}
		<p class="warn" role="note" data-testid="given-instead-note">
			{#if kind === 'a-minion'}{typeText('{minion_A}')} gains the {@render badge(
					instead.characterId
				)} ability instead, and learns this.{:else if kind === 'type' && upTo > 1}Up to {upToWords} players
				become
				{madeType ? typePlural(madeType) : ''} instead.{:else if kind === 'type'}A player becomes {oneOfType}
				instead.{:else if neighbourOnly}One of the {typeLabel('demon')}'s good neighbours becomes
				the {@render badge(instead.characterId)} instead.{:else}A player becomes the {@render badge(
					instead.characterId
				)} instead.{/if}
		</p>
		<div class="row" data-testid="given-instead">
			{#each shown as change (change.seatId)}
				<CharacterPiece
					template="badge"
					characterId={change.characterId}
					character={characters.get(change.characterId)}
					alignment={alignmentOf(game, change.seatId)}
					playerName={seatName(game, change.seatId)}
				/>
				{#if onShow && !neighbourOnly}
					<ShowToPlayerButton
						what="instead:{change.seatId}"
						to={[change.seatId]}
						onclick={() => onShow?.(change.characterId)}
					/>
				{/if}
			{:else}
				<NoneState inline />
			{/each}
			{#if more}
				<Button variant="quiet" onclick={() => (seatOpen = true)}>Choose</Button>
			{/if}
		</div>
		<SeatChooser
			bind:open={seatOpen}
			title={insteadTitle}
			{game}
			{characters}
			offer={offered}
			onChoose={chooseSeat}
		>
			{#snippet heading()}
				{#if kind === 'a-minion' && instead}Gains the {@render badge(instead.characterId)} ability{:else if kind === 'type'}{insteadTitle}{:else if instead}Becomes
					the {@render badge(instead.characterId)}{/if}
			{/snippet}
		</SeatChooser>
		<CharacterPicker
			bind:open={typeOpen}
			title={`Choose ${oneOfType}`}
			{characters}
			script={game.script}
			types={madeTypes}
			exclude={inPlay}
			onPick={chooseOfType}
		/>
	{/if}
	<CharacterPicker
		bind:open={pickerOpen}
		title={t('day.hostAbility')}
		{characters}
		script={game.script}
		types={rule.types}
		current={held ?? instead?.characterId}
		onPick={pick}
		onNone={held || instead ? () => pick(undefined) : undefined}
	/>
{/if}

<style>
	h3 {
		margin: var(--space-2) 0 var(--space-1);
		font-size: 1rem;
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		margin-bottom: var(--space-2);
	}
	.warn {
		margin: 0 0 var(--space-2);
		color: var(--on-surface-muted);
	}
</style>
