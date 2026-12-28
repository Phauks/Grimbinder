<script lang="ts">
	import { resolve } from '$app/paths';
	import { freshPlaces, placeTableView } from '#lib/core/word-games/place-party.ts';
	import {
		accusationVote,
		accuse,
		answered,
		backToQuestions,
		canAccuse,
		canAsk,
		finalAccusation,
		guessPlace,
		nextPlace,
		nextToSee,
		placeCard,
		seen,
		startClock,
		stopClock,
		stopToName,
		timeUp,
		type PlaceGame
	} from '#lib/core/word-games/place.ts';
	import { outsideRole, type PlaceRules } from '#lib/core/word-games/place-rules.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import PassTurn from './PassTurn.svelte';
	import SecretCard from './SecretCard.svelte';
	import type { PlaceStore } from './place-games.svelte.ts';
	import { calledOutside } from './place-text.ts';
	import PlaceCard from './PlaceCard.svelte';
	import PlaceGuess from './PlaceGuess.svelte';
	import PlaceList from './PlaceList.svelte';
	import PlaceTable from './PlaceTable.svelte';
	import YesNoTurn from './YesNoTurn.svelte';

	/**
	 * A secret word game of places on one phone passed round the table: each player holds to see
	 * the place and their role, or that they don't know it; then the phone lies in the middle with the clock, who is
	 * asking, and every place. Anyone may stop it to accuse, or the one who doesn't know the place
	 * to name it, and once time is up each player in turn may accuse. A tap on a seat says who answered, who accuses
	 * and whom.
	 */
	interface Props {
		rules: PlaceRules;
		store: PlaceStore;
	}

	let { rules, store }: Props = $props();
	const role = $derived(calledOutside(rules));
	const game = $derived(store.game);
	const round = $derived(game?.round);
	const name = (seat: number) => game?.players[seat] ?? '';
	/** The seats tapped for an accusation: who makes it, then whom they accuse. */
	let accuser = $state<number>();
	let accused = $state<number>();

	const seeing = $derived(game ? nextToSee(game) : undefined);
	const secret = $derived(game && seeing !== undefined ? placeCard(game, seeing) : undefined);
	const picking = $derived(round?.phase === 'accuse' || round?.phase === 'final');
	/** Who makes the accusation: whoever stopped the clock, or whose turn it is once time is up. */
	const accusing = $derived(round?.phase === 'final' ? round.finalTurn : accuser);
	const acting = $derived(
		seeing ?? (round?.phase === 'ask' ? round.asking : picking ? accusing : undefined)
	);

	/** Whether a tap on this seat answers what the turn asks. */
	function canTap(seat: number): boolean {
		if (!game || !round) return false;
		if (round.phase === 'ask') return canAsk(game).includes(seat);
		if (round.phase === 'accuse' && accuser === undefined) return canAccuse(game).includes(seat);
		return round.phase !== 'final' || seat !== round.finalTurn;
	}
	function tap(seat: number) {
		if (!game || !round) return;
		if (round.phase === 'ask') store.set(answered(game, seat));
		else if (round.phase === 'accuse' && accuser === undefined) accuser = seat;
		// Tapped again, the accuser is chosen afresh.
		else if (seat === accuser) clear();
		else accused = seat;
	}
	function clear() {
		accuser = undefined;
		accused = undefined;
	}
	function set(next: PlaceGame) {
		clear();
		store.set(next);
	}
</script>

{#if game && round}
	<PlaceTable
		{rules}
		table={placeTableView(freshPlaces(game), Date.now())}
		clock={round.clock}
		waiting={acting === undefined ? [] : [acting]}
		accuser={picking ? accusing : undefined}
		onseat={round.phase === 'ask' || picking ? tap : undefined}
		can={canTap}
		picked={accused}
		{picking}
		ontimeup={() => store.set(timeUp(game))}
		onrun={(run) => store.set(run ? startClock(game, Date.now()) : stopClock(game, Date.now()))}
	>
		{#snippet card()}
			{#if seeing !== undefined && secret}
				<SecretCard name={name(seeing)}><PlaceCard {rules} card={secret} /></SecretCard>
			{/if}
		{/snippet}

		{#snippet turn(wide)}
			{#if round.phase === 'deal' && seeing !== undefined}
				<PassTurn
					name={name(seeing)}
					last={seeing === game.players.length - 1}
					lastLabel={t('word-games.seenQuestions')}
					onseen={() => store.set(seen(game))}
				/>
			{:else if round.phase === 'ask'}
				<p class="lead">
					<span data-testid="{rules.id}-asking"><PlayerBadge name={name(round.asking)} /></span>
					{t('word-games.whoAnswered')}
				</p>
				<div class="actions two">
					<Button onclick={() => set(stopToName(game, Date.now()))}
						>{t('word-games.guessOf', { role: outsideRole(rules).one })}</Button
					>
					<Button
						variant="accent"
						disabled={!canAccuse(game).length}
						onclick={() => set(accuse(game, Date.now()))}>{t('word-games.accuse')}</Button
					>
				</div>
				<!-- After the buttons, which stay in reach above it: they never lie over the places. -->
				{#if !wide}<PlaceList {rules} columns={3} />{/if}
			{:else if round.phase === 'accuse'}
				<p class="lead">
					{accuser === undefined
						? t('word-games.accuser')
						: t('word-games.accused', { name: name(accuser) })}
				</p>
				<p class="lead">{t('word-games.tableAgrees')}</p>
				<YesNoTurn
					disabled={accused === undefined}
					onvote={(yes) => {
						if (accuser !== undefined && accused !== undefined)
							set(accusationVote(game, accuser, accused, yes));
					}}
				/>
				<Button variant="quiet" onclick={() => set(backToQuestions(game))}
					>{t('word-games.cancel')}</Button
				>
			{:else if round.phase === 'guess'}
				<PlaceGuess
					{rules}
					label={t('word-games.placeNamed', { role })}
					onguess={(place) => set(guessPlace(game, place))}
				/>
				<Button variant="quiet" onclick={() => set(backToQuestions(game))}
					>{t('word-games.cancel')}</Button
				>
			{:else if round.phase === 'final' && round.finalTurn !== undefined}
				<p class="lead">{t('word-games.finalAccuse', { name: name(round.finalTurn) })}</p>
				<p class="lead">{t('word-games.tableAgrees')}</p>
				<YesNoTurn
					disabled={accused === undefined}
					onvote={(yes) => {
						if (accused !== undefined) set(finalAccusation(game, accused, yes));
					}}
				/>
				<Button variant="quiet" onclick={() => set(finalAccusation(game, null, false))}
					>{t('word-games.pass')}</Button
				>
			{:else if round.phase === 'done'}
				<p class="lead">{t('word-games.placeWas', { place: round.place })}</p>
				<div class="actions two">
					<Button icon="add" href={resolve('/new-game')}>{t('word-games.newGame')}</Button>
					<Button variant="accent" onclick={() => set(nextPlace(game))}
						>{t('word-games.nextRound')}</Button
					>
				</div>
			{/if}
		{/snippet}
	</PlaceTable>
{/if}
