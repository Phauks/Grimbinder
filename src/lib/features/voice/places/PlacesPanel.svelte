<script lang="ts">
	import { SEEN_OUTSIDE, type SeenOutside } from '#lib/core/data/ruleset/parts/communication.ts';
	import { hasTalks } from '#lib/core/sync/room-voice-talks.ts';
	import { MAX_ROOMS, TOWN, type VoiceRoom } from '#lib/core/sync/room-voice.ts';
	import LayerThumbs from '#lib/features/board/moving/LayerThumbs.svelte';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import TalksSection from '../talks/TalksSection.svelte';
	import type { Outside } from '../night-talk.ts';
	import { talkName } from '../talks/talk-names.ts';
	import type { VoiceCall } from '../voice-call.svelte.ts';
	import { placeLayers } from './place-looks.svelte.ts';
	import PlaceRow from './PlaceRow.svelte';

	/**
	 * Places to talk apart by day (plan M231; Trevor's pick, 2026-12-31: "A: List"): Town and each
	 * place the Storyteller added, who is there and Go, then the private talks. The same list for
	 * everyone; the Storyteller's adds, locks and edits places, moves people, calls everyone back
	 * and has who went where. The Storyteller joins a place seen by those in it, never unseen.
	 */
	interface Props {
		call: VoiceCall;
		/** The Storyteller's own panel. */
		runs?: boolean;
		/** What people outside see, for the Storyteller to choose. */
		outside?: Outside;
	}
	let { call, runs = false, outside }: Props = $props();
	const view = $derived(call.view);
	const rooms = $derived(view?.rooms ?? []);
	/** The places' own backgrounds, for their small pictures. */
	const looks = $derived(
		rooms.map((room) => placeLayers(call.code, room.look)).filter((layers) => !!layers)
	);
	let editing = $state(false);
	let edited = $state.raw<VoiceRoom>();
	let calling = $state(false);
	function edit(room?: VoiceRoom): void {
		edited = room;
		editing = true;
	}
	const nameOf = (place: string) => (place === TOWN ? t('voice.call.town') : place);
	const clock = (at: number) => intl.date(at, { hour: 'numeric', minute: '2-digit' });
</script>

<div class="places" data-testid="places">
	{#if runs}
		<div class="top">
			<Button icon="callTown" onclick={() => (calling = true)}>{t('room.callTown')}</Button>
			<Button icon="add" disabled={rooms.length >= MAX_ROOMS} onclick={() => edit()}
				>{t('voice.place.add')}</Button
			>
		</div>
	{/if}
	<ul>
		<PlaceRow {call} {runs} />
		{#each rooms as room (room.id)}<PlaceRow
				{call}
				{room}
				{runs}
				onedit={() => edit(room)}
			/>{/each}
	</ul>
	<LayerThumbs all={looks} />
	{#if hasTalks(view?.communication)}<TalksSection {call} {runs} />{/if}
	{#if runs}
		<Collapsible title={t('voice.place.rules')} storageKey="places-rules" pinned={false}>
			<Toggle
				label={t('voice.place.free')}
				checked={!view?.movementLocked}
				fromRoom
				onChange={(free) => call.control({ type: 'voice-movement', free })}
			/>
			{#if outside}
				<div class="outside">
					{#each ['places', 'talks'] as const as what (what)}
						{#if outside.seen[what]}<Select
								label={t(`voice.place.outside.${what}`)}
								value={outside.seen[what]}
								options={SEEN_OUTSIDE.map((seen) => ({
									value: seen,
									label: t(`voice.place.seen.${seen}`)
								}))}
								onChange={(seen) => outside.change({ [what]: seen as SeenOutside })}
							/>{/if}
					{/each}
				</div>
			{/if}
		</Collapsible>
		<Collapsible
			title={t('voice.place.moves')}
			storageKey="places-moves"
			pinned={false}
			count={call.moves.length}
		>
			<ul data-testid="place-moves">
				{#each [...call.moves].reverse() as move, i (call.moves.length - i)}
					<li>
						<span
							>{t('voice.place.went', {
								name: talkName(call, move.who),
								place: nameOf(move.to)
							})}</span
						>
						<time>{clock(move.at)}</time>
					</li>
				{:else}<NoneState as="li" icon="places" text={t('none.moves')} />{/each}
			</ul>
		</Collapsible>
	{/if}
</div>

{#if runs}
	<LazyDialog
		load={() => import('./PlaceDialog.svelte')}
		bind:open={editing}
		{call}
		room={edited}
	/>
	<LazyDialog
		load={() => import('#lib/features/room/CallTownConfirm.svelte')}
		bind:open={calling}
	/>
{/if}

<style>
	.outside {
		display: grid;
		gap: var(--space-2);
		padding-block: var(--space-2);
	}
	.places {
		display: grid;
		align-content: start;
		gap: var(--space-2);
	}
	.top {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-2);
		padding-block-start: var(--space-1);
	}
	ul {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	ul[data-testid='place-moves'] > li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		min-block-size: calc(2.5 * var(--u));
		border-bottom: 1px solid var(--border);
	}
	time {
		color: var(--on-surface-muted);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
</style>
