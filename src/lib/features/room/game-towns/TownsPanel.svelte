<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { PlayerName } from '#lib/core/data/index.ts';
	import { alignmentOf, seatsInOrder, trueCharacter, type GameId } from '#lib/core/model/index.ts';
	import type { StorytellerEntry } from '#lib/core/sync/room-storytellers.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import { seatName } from '#lib/features/game/seat-label.ts';
	import type { OpenGame } from '#lib/features/game/session.svelte.ts';
	import { townsMode } from '#lib/features/modes/game-towns.ts';
	import { movePlayers } from '#lib/features/modes/move-players.ts';
	import { avatarPicture } from '#lib/features/player/avatar-picture.svelte.ts';
	import { playerSettings } from '#lib/features/player/player-settings.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import { roomHost } from '../host.svelte.ts';
	import PlayerDisc from '../PlayerDisc.svelte';
	import { playerName } from '../room-memory.svelte.ts';
	import { roomTransfer } from '../room-transfer.svelte.ts';
	import { addsStoryteller } from '../storytellers/adds.ts';

	/**
	 * The towns of a game with several (plan M246; Trevor, 2027-01-01: "Open from B"): who runs
	 * each, how far it is and its players. Any Storyteller may open any of them.
	 */
	interface Props {
		game: OpenGame;
		/** Each town's game, in order. */
		games: readonly GameId[];
	}
	let { game, games }: Props = $props();

	const host = roomHost();
	const { gameTowns, storytellers } = host;

	$effect(() => {
		const away = games.filter((id) => !gameTowns.shows(id));
		void gameTowns.load().then((others) => others.load(away));
	});

	const towns = $derived(
		games.map((id, town) => {
			const here = id === game.game.gameId;
			return {
				id,
				here,
				open: here ? game : gameTowns.others?.of(id),
				stage: here ? t('co-storytellers.you') : gameTowns.others?.stage(id),
				runs: storytellers.together
					? storytellers.list.filter((one) => one.here && (one.town ?? 0) === town)
					: here
						? [{ id: 'me', you: true } as StorytellerEntry]
						: []
			};
		})
	);

	const nameOf = (one: StorytellerEntry) =>
		((one.you && playerName.current.trim()) || one.name || t('day.storyteller')) as PlayerName;

	let moving = $state(false);
	const mode = $derived(townsMode(game.game.gameId));
	const open = $derived(towns.flatMap((town) => town.open ?? []));
	/** Every town's game is here and goes on, and its room, if it has one, can hear of it. */
	const mayMove = $derived(
		open.length === games.length &&
			open.every((town) => !town.viewOnly) &&
			(!host.code || host.status === 'open')
	);

	let adding = $state(false);
	async function add(town: number) {
		if (await roomTransfer().start(true, town)) adding = true;
		else toast(t('room.transfer.failed'));
	}
</script>

<div class="towns" data-testid="towns-panel">
	{#if !mode?.setup.towns?.samePlayers}
		<Button icon="swap" variant="accent" disabled={!mayMove} onclick={() => (moving = true)}
			>{t('modes.towns.move')}</Button
		>
	{/if}
	{#each towns as town, i (town.id)}
		<Collapsible
			title={t('modes.towns.town', { number: i + 1 })}
			storageKey="towns-{i}"
			pinned={false}
			count={town.open?.game.seating.length}
		>
			<div class="top" data-testid="town-{i + 1}">
				<ul class="runs" aria-label={t('co-storytellers.title')}>
					{#each town.runs as one (one.id)}
						<li>
							<PlayerDisc
								name={nameOf(one)}
								phone="here"
								avatar={one.you ? playerSettings.current.avatar : one.avatar}
								picture={one.you ? avatarPicture.url : undefined}
							/>
							<PlayerBadge name={nameOf(one)} />
						</li>
					{:else}
						<NoneState as="li" inline />
					{/each}
				</ul>
				<span class="stage">{town.stage ?? ''}</span>
				<IconButton
					outlined
					icon="add"
					label={t('co-storytellers.addTo', { number: i + 1 })}
					disabled={!addsStoryteller(host)}
					onclick={() => void add(i)}
				/>
				{#if town.here}
					<span class="here"><Icon name="check" />{t('modes.towns.here')}</span>
				{:else}
					<Button
						variant="accent"
						aria-label={t('modes.towns.open', { number: i + 1 })}
						disabled={!town.open}
						onclick={() => void goto(resolve('/game/[gameId]', { gameId: town.id }))}
						>{t('modes.towns.openShort')}</Button
					>
				{/if}
			</div>
			<ul class="people">
				{#each town.open ? seatsInOrder(town.open.game) : [] as seat (seat.seatId)}
					{@const { game, characters } = town.open!}
					{@const character = trueCharacter(game, seat.seatId, characters)}
					<li class:dead={seat.dead}>
						{#if character}
							<CharacterPiece
								template="badge"
								characterId={character}
								character={characters.get(character)}
								alignment={alignmentOf(game, seat.seatId)}
								playerName={seat.playerName}
								interactive={false}
							/>
						{:else}
							<PlayerBadge name={seatName(game, seat.seatId)} />
						{/if}
					</li>
				{/each}
			</ul>
		</Collapsible>
	{/each}
</div>

<LazyDialog
	load={() => import('#lib/features/modes/MovePlayersDialog.svelte')}
	bind:open={moving}
	towns={open}
	{mode}
	from={games.indexOf(game.game.gameId)}
	onmove={(moves) =>
		movePlayers(open, moves, (moves) => host.send({ type: 'move-between-towns', moves }))}
/>
<LazyDialog load={() => import('../storytellers/AddStorytellerDialog.svelte')} bind:open={adding} />

<style>
	.towns {
		display: grid;
		align-content: start;
		gap: var(--space-2);
		padding-block-start: var(--space-1);
	}
	.top {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-block-size: calc(var(--tap-target) + var(--space-1));
		border-block-end: 1px solid var(--border);
	}
	ul {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.runs {
		flex: 1;
		min-inline-size: 0;
	}
	.runs > :global(li) {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-inline-size: 0;
	}
	.stage {
		color: var(--on-surface-muted);
	}
	/* As wide as Open, so the rows line up. */
	.here {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.3em;
		min-inline-size: calc(4.6 * var(--u));
		font-weight: 700;
	}
	.people {
		padding-block: var(--space-2);
	}
	.dead {
		opacity: 0.5;
	}
</style>
