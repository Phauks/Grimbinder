<script lang="ts">
	import { gameRuleset } from '#lib/features/reference/game-words.svelte.ts';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { standardInfoTokens, type CharacterId } from '#lib/core/data/index.ts';
	import { scriptCharacterIds } from '#lib/core/model/index.ts';
	import type { NightStep } from '#lib/core/rules/night/night-order.ts';
	import { rulesOf } from '#lib/core/data/rules-of.ts';
	import { evilLearns, shownToSeats } from '#lib/core/rules/night/shown-to.ts';
	import { prepValueKey } from '#lib/core/rules/day/day-reminders.ts';
	import { charactersReallyInPlay } from '#lib/features/bluffs/bluffs.ts';
	import type { ShownInfoCard } from '#lib/features/show/shown.ts';
	import Select from '#lib/ui/primitives/Select.svelte';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import ReminderToken from '#lib/features/characters/ReminderToken.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ShowToPlayerButton from '#lib/features/show/ShowToPlayerButton.svelte';
	import SeatBadge from '#lib/features/board/SeatBadge.svelte';
	import type { Grimoire } from '#lib/features/grimoire/grimoire.svelte.ts';

	/**
	 * Who this step wakes to show its character's token (`shownTo` in its rules block): the
	 * player carrying the Widow's Know, or every Minion for the Damsel, on the "This character is
	 * in play" card. Shown with one tap, as the step's other Valid Information is; "None" until
	 * anyone qualifies.
	 *
	 * Also what each evil player learns (`evilLearns`: the Storm Catcher's Stormcaught): "This
	 * player is" with the marked player's character, pointing at them; with no one marked,
	 * "These characters are not in play" with the good character the Storyteller named, saved
	 * with the game as its prep value (`evilLearns.named`), so it is the same one in the pre-day
	 * reminder and after a reload.
	 */
	interface Props {
		grimoire: Grimoire;
		step: NightStep;
		onShowCard: (card: ShownInfoCard) => void;
	}

	let { grimoire, step, onShowCard }: Props = $props();
	const headingId = $props.id();

	const game = $derived(grimoire.game);
	const characters = $derived(grimoire.open.characters);
	const seats = $derived(
		step.character ? shownToSeats(game, step.character.id, characters) : undefined
	);
	const learns = $derived(
		step.character ? evilLearns(game, step.character.id, characters) : undefined
	);
	const text = (id: string) =>
		standardInfoTokens(gameRuleset()).find((token) => token.id === id)?.text ?? '';
	/** With no one marked: the good character named, from the script's not in play. */
	const named = $derived(learns?.named);
	const namedKey = $derived.by(() => {
		const id = step.character?.id;
		const key = id && rulesOf(id, characters)?.evilLearns?.named;
		return id && key ? prepValueKey(id, key) : undefined;
	});
	function setNamed(value: CharacterId | undefined) {
		if (namedKey) grimoire.run({ type: 'SetPrepValue', key: namedKey, value });
	}
	const notInPlay = $derived.by(() => {
		const inPlay = charactersReallyInPlay(game, characters);
		return scriptCharacterIds(game.script).filter((id) => {
			const type = characters.get(id)?.type;
			return (type === 'townsfolk' || type === 'outsider') && !inPlay.has(id);
		});
	});
	/** The step's token on the "This character is in play" card (Trevor, 2026-11-19). */
	function showInPlay() {
		const character = step.character;
		if (character) onShowCard({ title: text('in-play'), characters: [{ character }] });
	}
	const shownId = $derived(learns?.marked ? learns.marked.characterId : named);
	function showLearned() {
		const character = shownId ? characters.get(shownId) : undefined;
		onShowCard({
			title: text(learns?.marked ? 'this-player-is' : 'not-in-play'),
			characters: character ? [{ character }] : []
		});
	}
</script>

{#if step.character && seats}
	<section aria-labelledby={headingId} data-testid="night-shown-to">
		<h3 id={headingId}>{t('show.shownTo.heading')}</h3>
		<p class="row">
			{#each seats as seatId, n (seatId)}{n ? ', ' : ''}<SeatBadge
					{game}
					{seatId}
				/>{:else}<NoneState inline />{/each}
			<span class="see">{t('show.shownTo.sees')}</span>
			<ReminderToken label={text('in-play')} variant="info" title={t('reference.infoToken')} />
			<CharacterPiece
				template="badge"
				characterId={step.character.id}
				character={step.character}
				interactive={false}
			/>
		</p>
		<ShowToPlayerButton what="in-play" to={seats} onclick={showInPlay} />
	</section>
{/if}

{#if step.character && learns}
	<section aria-labelledby="{headingId}-evil" data-testid="night-evil-learns">
		<h3 id="{headingId}-evil">{t('show.shownTo.heading')}</h3>
		<p class="row">
			{#each learns.evil as seatId, n (seatId)}{n ? ', ' : ''}<SeatBadge
					{game}
					{seatId}
				/>{:else}<NoneState inline />{/each}
			<span class="see">{t('show.shownTo.sees')}</span>
			{#if learns.marked}
				{text('this-player-is')}
				{#if learns.marked.characterId}<CharacterPiece
						template="badge"
						characterId={learns.marked.characterId}
						character={characters.get(learns.marked.characterId)}
						interactive={false}
					/>{/if}
				<SeatBadge {game} seatId={learns.marked.seatId} />
			{:else}
				{text('not-in-play')}
				<Select
					label={t('show.evilLearns.named')}
					hideLabel
					placeholder={t('show.evilLearns.named')}
					attention={named === undefined}
					value={named}
					options={notInPlay.map((id) => ({
						value: id,
						// eslint-disable-next-line grim/names-as-badges -- the option's accessible name and typeahead text; it shows as the badge (the item snippet)
						label: characters.get(id)?.name ?? id
					}))}
					onChange={(id) => setNamed(id)}
					onClear={() => setNamed(undefined)}
				>
					{#snippet item(option)}<CharacterPiece
							template="badge"
							characterId={option.value}
							character={characters.get(option.value)}
							interactive={false}
						/>{/snippet}
					{#snippet selected(option)}<CharacterPiece
							template="badge"
							characterId={option.value}
							character={characters.get(option.value)}
							interactive={false}
						/>{/snippet}
				</Select>
			{/if}
		</p>
		<ShowToPlayerButton
			what="learned"
			to={learns.evil}
			points={learns.marked && [learns.marked.seatId]}
			disabled={!shownId}
			onclick={showLearned}
		/>
	</section>
{/if}

<style>
	/* The same heading as the step's other Valid Information (NightSuggested). */
	h3 {
		margin: var(--space-2) 0 var(--space-1);
		font-size: 1rem;
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-2);
		margin: 0 0 var(--space-1);
	}
	.see {
		color: var(--on-surface-muted);
	}
</style>
