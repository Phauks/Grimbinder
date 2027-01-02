<script lang="ts">
	import type { PlayerName } from '#lib/core/data/index.ts';
	import type { RoomMember } from '#lib/core/sync/room.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import TownChoice from '#lib/features/modes/TownChoice.svelte';
	import { roomHost } from '../host.svelte.ts';
	import PlayerDisc from '../PlayerDisc.svelte';
	import { roomTransfer } from '../room-transfer.svelte.ts';
	import TransferCodes from '../TransferCodes.svelte';

	/**
	 * Add a Storyteller (plan M237): someone in the room is asked on their own device, those
	 * watching first, or another device types the codes. What they will see is said before anyone
	 * is asked. It closes once they are in.
	 */
	let { open = $bindable() }: { open: boolean } = $props();

	const host = roomHost();
	const people = $derived(
		host.members
			.filter((m) => m.name && host.isHere(m.memberId))
			.sort((a, b) => Number(!!a.seatId) - Number(!!b.seatId))
	);
	/** The last one asked; a transfer is offered to one at a time. */
	let asked = $state<string>();

	function ask({ memberId }: RoomMember) {
		if (roomTransfer().ask(memberId)) asked = memberId;
		else toast(t('room.transfer.failed'));
	}

	const count = $derived(host.storytellers.list.length);
	let before: number | undefined;
	$effect(() => {
		if (!open) before = asked = undefined;
		else if (before === undefined) before = count;
		else if (count > before) open = false;
	});
</script>

<Dialog bind:open title={t('co-storytellers.add')}>
	<div class="add" data-testid="add-storyteller-dialog">
		{#if host.gameTowns.several}
			<TownChoice
				label={t('co-storytellers.runsTown')}
				town={roomTransfer().town}
				count={host.gameTowns.games.length}
				onChange={(town) => roomTransfer().setTown(town)}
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
								disabled={asked === person.memberId || !host.transfer}
								onclick={() => ask(person)}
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
		<p class="how">{t('co-storytellers.addCode')}</p>
		<TransferCodes />
	</div>
</Dialog>

<style>
	.add {
		display: grid;
		gap: var(--space-2);
	}
	p,
	h3 {
		margin: 0;
	}
	h3 {
		font-size: 1rem;
	}
	.how {
		color: var(--on-surface-muted);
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
