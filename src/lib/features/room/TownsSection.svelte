<script lang="ts">
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { formatRoomCode } from '#lib/core/sync/room-code.ts';
	import type { TownEntry } from '#lib/core/sync/room.ts';
	import { TOWN_NAME_MAX } from '#lib/core/sync/room-towns.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Menu from '#lib/ui/primitives/Menu.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import SharePanel from '#lib/ui/share/SharePanel.svelte';
	import { roomHost } from './host.svelte.ts';
	import { townPreview } from './town-preview.svelte.ts';

	/**
	 * Public Town in the Storyteller's Players (Trevor, 2026-12-18): the room's displays, each by
	 * its number or the name given it, whether it is connected and how it draws the board; See as
	 * Town on each, Rename and Remove under its ⋯, and Add Public Town, the room's /town link to
	 * open on the screen for the table.
	 */
	const host = roomHost();
	const towns = $derived(host.towns);

	let adding = $state(false);
	let renaming = $state<TownEntry>();
	let renameText = $state('');
	let removing = $state<TownEntry>();
	let removeOpen = $state(false);

	const link = $derived(
		host.code ? `${location.origin}${resolve('/town/[code]', { code: host.code })}` : undefined
	);

	function nameOf(town: TownEntry): string {
		return town.name ?? t('room.town.numbered', { n: town.n });
	}

	function lineOf(town: TownEntry): string {
		if (!town.here) return t('room.town.away');
		return `${t('room.town.here')} · ${t(town.shape ? 'room.town.drawsShape' : 'room.town.drawsFill')}`;
	}

	function rename(): void {
		if (renaming) host.send({ type: 'rename-town', id: renaming.id, name: renameText });
		renaming = undefined;
	}
</script>

<Collapsible
	title={t('room.town.title')}
	storageKey="players-towns"
	pinned={false}
	count={towns.length}
>
	<div data-testid="room-towns">
		{#if towns.length === 0}
			<NoneState icon="publicTown" text={t('none.towns')} />
		{:else}
			<ul class="list" aria-label={t('room.town.title')}>
				{#each towns as town (town.id)}
					<li class="row" data-testid="room-town">
						<span class="disc" class:away={!town.here}><Icon name="publicTown" /></span>
						<span class="who">
							<span class="name">{nameOf(town)}</span>
							<span class="muted">{lineOf(town)}</span>
						</span>
						<IconButton
							icon="show"
							label={t('room.town.see')}
							outlined
							aria-pressed={townPreview.on}
							onclick={() => townPreview.toggle()}
						/>
						<Menu
							label={t('room.town.options', { name: nameOf(town) })}
							items={[
								{
									value: 'rename',
									label: t('room.town.rename'),
									icon: 'edit',
									onSelect: () => {
										renameText = town.name ?? '';
										renaming = town;
									}
								},
								{
									value: 'remove',
									label: t('room.town.remove'),
									icon: 'remove',
									onSelect: () => {
										removing = town;
										removeOpen = true;
									}
								}
							]}
						/>
					</li>
				{/each}
			</ul>
		{/if}
		<div class="add">
			<Button icon="add" data-testid="add-town" onclick={() => (adding = true)}
				>{t('room.town.add')}</Button
			>
		</div>
	</div>
</Collapsible>

<!-- The app's one share screen, with the town's link (laptop: centred; phone: a sheet). -->
<BottomSheet bind:open={adding} title={t('room.town.add')}>
	<SharePanel
		url={link}
		title={t('room.town.add')}
		qrLabel={t('room.town.qr')}
		pending=""
		code={{ label: t('room.joinCode'), value: host.code && formatRoomCode(host.code) }}
		text={host.code ? t('room.town.shareText', { code: host.code }) : undefined}
	/>
</BottomSheet>

<Dialog
	bind:open={() => !!renaming, (open) => !open && (renaming = undefined)}
	title={t('room.town.rename')}
>
	<TextField
		label={t('room.town.name')}
		bind:value={renameText}
		maxlength={TOWN_NAME_MAX}
		oncommit={() => {
			rename();
			return false;
		}}
	/>
	{#snippet actions()}
		<ModalActions onCancel={() => (renaming = undefined)} onConfirm={rename} />
	{/snippet}
</Dialog>

<ConfirmDialog
	bind:open={removeOpen}
	title={removing ? t('room.town.removeTitle', { name: nameOf(removing) }) : ''}
	description={t('room.town.removeBody')}
	danger
	onConfirm={() => removing && host.send({ type: 'remove-town', id: removing.id })}
/>

<style>
	.list {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	/* Rows with dividers, not cards, as Players' own (Trevor). */
	.row {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		padding-block: calc(0.25 * var(--u));
		border-bottom: var(--border-width) solid var(--border);
	}
	.disc {
		display: inline-grid;
		place-items: center;
		flex: none;
		width: calc(2.75 * var(--u));
		height: calc(2.75 * var(--u));
		border-radius: 50%;
		background: var(--surface-raised);
		border: var(--border-width) solid var(--border);
		color: var(--heading);
		font-size: 1.25rem;
	}
	.disc.away {
		color: var(--on-surface-muted);
	}
	.who {
		display: grid;
		flex: 1;
		min-width: 0;
		line-height: calc(1.2 * var(--line-spacing));
	}
	.name {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-family: var(--font-control);
		font-weight: var(--font-control-weight);
	}
	.muted {
		color: var(--on-surface-muted);
		font-size: 0.95rem;
		white-space: nowrap;
	}
	.add {
		display: grid;
		padding-block: var(--space-2);
	}
</style>
