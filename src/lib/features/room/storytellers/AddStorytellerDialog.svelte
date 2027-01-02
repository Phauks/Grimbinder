<script lang="ts">
	import type { PlayerName } from '#lib/core/data/index.ts';
	import type { RoomMember } from '#lib/core/sync/room.ts';
	import { formatRoomCode } from '#lib/core/sync/room-code.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import ShareCode from '#lib/ui/share/ShareCode.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import TownChoice from '#lib/features/modes/TownChoice.svelte';
	import { roomHost } from '../host.svelte.ts';
	import PlayerDisc from '../PlayerDisc.svelte';
	import { roomTransfer } from '../room-transfer.svelte.ts';
	import { timeLeft } from '../time-left.svelte.ts';

	/**
	 * Add a Storyteller (plan M237): someone in the room is asked on their own device, those
	 * watching first. Anyone else joins with the room code first (Trevor, 2027-01-02: the transfer
	 * code it had "feels like giving it away and not just costorytelling"). What they will see is
	 * said before anyone is asked. It closes once they are in; closed by hand, the ask goes on.
	 */
	let { open = $bindable() }: { open: boolean } = $props();

	const host = roomHost();
	const people = $derived(
		host.members
			.filter((m) => m.name && host.isHere(m.memberId))
			.sort((a, b) => Number(!!a.seatId) - Number(!!b.seatId))
	);
	const transfer = roomTransfer();
	const time = timeLeft(() => host.transfer?.endsAt);
	/** Until the room stops waiting for their answer. */
	const asked = $derived(time.ms === 0 ? undefined : transfer.asked);

	async function ask({ memberId }: RoomMember) {
		if (!(await transfer.ask(memberId))) toast(t('room.transfer.failed'));
	}

	const count = $derived(host.storytellers.list.length);
	let before: number | undefined;
	$effect(() => {
		if (!open) before = undefined;
		else if (before === undefined) before = count;
		else if (count > before) open = false;
	});
</script>

<Dialog bind:open title={t('co-storytellers.add')}>
	<div class="add" data-testid="add-storyteller-dialog">
		{#if host.gameTowns.several}
			<TownChoice
				label={t('co-storytellers.runsTown')}
				town={transfer.town}
				count={host.gameTowns.games.length}
				onChange={(town) => transfer.setTown(town)}
			/>
		{/if}
		<p>{t('co-storytellers.addText')}</p>
		<section aria-labelledby="add-storyteller-people">
			<h3 id="add-storyteller-people">{t('co-storytellers.people')}</h3>
			{#if people.length}
				<ul>
					{#each people as person (person.memberId)}
						<li data-testid="ask-storyteller">
							<PlayerDisc
								name={person.name as PlayerName}
								phone="here"
								avatar={person.avatar}
								picture={host.memberPicture(person)}
							/>
							<span class="who"><PlayerBadge name={person.name as PlayerName} /></span>
							<Button
								variant={asked === person.memberId ? 'quiet' : 'accent'}
								disabled={asked === person.memberId || host.status !== 'open'}
								onclick={() => void ask(person)}
								>{t(
									asked === person.memberId ? 'co-storytellers.asked' : 'co-storytellers.ask'
								)}</Button
							>
						</li>
					{/each}
				</ul>
			{:else}
				<NoneState icon="players" text={t('none.players')} />
			{/if}
		</section>
		<ShareCode
			label={t('co-storytellers.notHere')}
			hint={t('co-storytellers.joinFirst')}
			value={host.code && formatRoomCode(host.code)}
			testid="add-storyteller-code"
		/>
	</div>
</Dialog>

<style>
	.add {
		display: grid;
		gap: var(--space-4);
	}
	section {
		display: grid;
		gap: var(--space-1);
	}
	p,
	h3 {
		margin: 0;
	}
	h3 {
		font-size: 1.1rem;
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-block-size: calc(var(--tap-target) + var(--space-2));
		border-block-end: 1px solid var(--border);
	}
	.who {
		display: flex;
		flex: 1;
		min-inline-size: 0;
	}
</style>
