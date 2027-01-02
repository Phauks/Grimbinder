<script lang="ts">
	import type { SeatId } from '#lib/core/model/index.ts';
	import type { PlayerName } from '#lib/core/data/index.ts';
	import type { StorytellerEntry } from '#lib/core/sync/room-storytellers.ts';
	import type { OpenGame } from '#lib/features/game/session.svelte.ts';
	import { seatName } from '#lib/features/game/seat-label.ts';
	import { avatarPicture } from '#lib/features/player/avatar-picture.svelte.ts';
	import { playerSettings } from '#lib/features/player/player-settings.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import Menu from '#lib/ui/primitives/Menu.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import { roomHost } from '../host.svelte.ts';
	import PlayerDisc from '../PlayerDisc.svelte';
	import { playerName } from '../room-memory.svelte.ts';
	import { roomTransfer } from '../room-transfer.svelte.ts';
	import { addsStoryteller } from './adds.ts';
	import { storytellerColour } from './storyteller-colour.ts';

	/**
	 * Who runs the game, first in the Storyteller's Players (plan M237, mockup 06): this device's
	 * person, then the others with the seat each has open, and Add a Storyteller. All of them are
	 * equal (Trevor, 2026-11-03), so any may take another off, or go themselves.
	 */
	interface Props {
		game: OpenGame;
	}
	let { game }: Props = $props();

	const host = roomHost();
	const { storytellers } = host;
	/** Alone, the room has no list of them. */
	const list = $derived<readonly StorytellerEntry[]>(
		storytellers.together ? storytellers.list : [{ id: 'me', you: true, here: true }]
	);

	const nameOf = (one: StorytellerEntry): string =>
		(one.you && playerName.current.trim()) || one.name || t('day.storyteller');
	function doing(one: StorytellerEntry): string {
		if (one.you) return t('co-storytellers.you');
		if (!one.here) return t('room.players.away');
		const { here, several } = host.gameTowns;
		if (several && (one.town ?? 0) !== here)
			return t('modes.towns.town', { number: (one.town ?? 0) + 1 });
		const at = game.game.seating.find((seatId) => seatId === one.at);
		// eslint-disable-next-line grim/names-as-badges -- a faint word after their own badge
		return at ? t('co-storytellers.inSeat', { name: seatName(game.game, at as SeatId) }) : '';
	}

	let adding = $state(false);
	function add() {
		const transfer = roomTransfer();
		// Someone asked and not in yet stays asked for the town they were.
		if (!transfer.asked) transfer.setTown(host.gameTowns.here ?? 0);
		adding = true;
	}

	let going = $state.raw<StorytellerEntry>();
	let confirming = $state(false);
	function drop() {
		if (going && !storytellers.drop(going.id)) toast(t('room.transfer.failed'));
	}
</script>

<Collapsible
	title={t('co-storytellers.title')}
	storageKey="players-storytellers"
	pinned={false}
	count={list.length}
>
	<ul aria-label={t('co-storytellers.title')}>
		{#each list as one (one.id)}
			<li
				class="person-colour"
				data-testid="room-storyteller"
				style:--name-colour={storytellerColour(one, list)}
			>
				<span class="disc" class:ringed={list.length > 1}>
					<PlayerDisc
						name={nameOf(one)}
						phone={one.here ? 'here' : 'away'}
						avatar={one.you ? playerSettings.current.avatar : one.avatar}
						picture={one.you ? avatarPicture.url : undefined}
					/>
				</span>
				<span class="who"><PlayerBadge name={nameOf(one) as PlayerName} /></span>
				<span class="doing">{doing(one)}</span>
				{#if list.length > 1}
					<Menu
						label={t('co-storytellers.more', { name: nameOf(one) })}
						items={[
							{
								value: 'drop',
								icon: 'remove',
								label: t(one.you ? 'co-storytellers.leave' : 'co-storytellers.remove'),
								onSelect: () => {
									going = one;
									confirming = true;
								}
							}
						]}
					/>
				{/if}
			</li>
		{/each}
	</ul>
	<div class="add">
		<Button
			icon="add"
			data-testid="add-storyteller"
			disabled={!addsStoryteller(host)}
			onclick={add}>{t('co-storytellers.add')}</Button
		>
	</div>
</Collapsible>

<LazyDialog load={() => import('./AddStorytellerDialog.svelte')} bind:open={adding} />
<ConfirmDialog
	bind:open={confirming}
	title={going?.you
		? t('co-storytellers.leave')
		: t('co-storytellers.removeTitle', { name: going ? nameOf(going) : '' })}
	description={t(going?.you ? 'co-storytellers.leaveText' : 'co-storytellers.removeText')}
	danger
	onConfirm={drop}
/>

<style>
	ul {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	/* As a player's row under it (PlayersPanel), its name in line with theirs. */
	li {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		min-height: calc(var(--tap-target) + var(--space-1));
		border-bottom: 1px solid var(--border);
	}
	.disc {
		display: grid;
		flex: none;
		place-items: center;
		width: var(--tap-target);
	}
	/* The colour of their ring on the board. */
	.ringed > :global(.disc) {
		border-radius: 50%;
		box-shadow: 0 0 0 0.125rem var(--person-colour);
	}
	.who {
		display: flex;
		flex: 1;
		min-width: 0;
	}
	.doing {
		overflow: hidden;
		color: var(--on-surface-muted);
		font-size: 0.9rem;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	/* As Add a Public Town's, in the same tab. */
	.add {
		display: grid;
		padding-block: var(--space-2);
	}
</style>
