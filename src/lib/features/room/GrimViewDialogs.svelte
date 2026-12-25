<script lang="ts">
	import type { ShareChoices } from '#lib/core/engine/index.ts';
	import type { PlayerName } from '#lib/core/data/index.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import type { MenuEntry } from '#lib/ui/primitives/Menu.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import { roomHost } from './host.svelte.ts';
	import ShareChoicesFields from './ShareChoicesFields.svelte';

	/**
	 * Grim view for one person (Trevor, 2026-11-16, option A: "share grim from Players like Give
	 * a seat"), from the end of their ⋯ since it is rarely given (Trevor, 2026-12-24: "way too
	 * easy"): on, after asking what else goes with the grimoire, the whole grimoire reaches their
	 * device, live; off, it stops. What's shared changes what goes, at once, for everyone with
	 * Grim view (2026-11-16, option B: "allow for letting more or less").
	 */
	const host = roomHost();
	let asking = $state(false);
	let changing = $state(false);
	let viewer = $state.raw<{ memberId: string; name: PlayerName }>();
	let choices = $state.raw<ShareChoices>(host.grimoire.choices);

	/** Their ⋯ entries: Grim view, or what is shared and the way to stop it. */
	export function entries(memberId: string, name: PlayerName): MenuEntry[] {
		if (!host.grimoire.viewers.includes(memberId))
			return [
				{
					value: 'grim-view',
					icon: 'show',
					label: t('room.watch.title'),
					onSelect: () => {
						viewer = { memberId, name };
						choices = host.grimoire.choices;
						asking = true;
					}
				}
			];
		return [
			{
				value: 'whats-shared',
				icon: 'show',
				label: t('room.watch.whatsShared'),
				onSelect: () => (changing = true)
			},
			{
				value: 'stop-grim-view',
				icon: 'hide',
				label: t('room.watch.stop'),
				onSelect: () => host.grimoire.setViewer(memberId, false)
			}
		];
	}
</script>

<Dialog bind:open={changing} title={t('room.watch.liveTitle')}>
	<p class="dialog-text">
		{host.grimoire.tooLarge ? t('room.watch.tooLarge') : t('room.watch.liveBody')}
	</p>
	<ShareChoicesFields
		bind:choices={() => host.grimoire.choices, (next) => host.grimoire.setChoices(next)}
	/>
</Dialog>

<ConfirmDialog
	bind:open={asking}
	title={t('room.watch.askTitle')}
	onConfirm={() => viewer && host.grimoire.setViewer(viewer.memberId, true, choices)}
>
	{#if viewer}<PlayerBadge name={viewer.name} />{/if}
	<p class="dialog-text">{t('room.watch.askBody')}</p>
	<ShareChoicesFields bind:choices />
</ConfirmDialog>

<style>
	.dialog-text {
		margin: 0;
	}
</style>
