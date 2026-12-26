<script lang="ts">
	import { untrack } from 'svelte';
	import { savedPlayerName } from '#lib/features/room/room-memory.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import Menu from '#lib/ui/primitives/Menu.svelte';
	import AvatarFace from '#lib/ui/seating/AvatarFace.svelte';
	import SettingRow from '#lib/ui/settings/SettingRow.svelte';
	import { avatarCheck } from './avatar-check.svelte.ts';
	import { avatarPicture } from './avatar-picture.svelte.ts';
	import AvatarCropDialog from './AvatarCropDialog.svelte';
	import type { AvatarCrop } from '#lib/core/avatars/crop.ts';

	/**
	 * The player's own picture for their seat (Trevor, 2026-10-27: "allow setting users
	 * profile/icon in the player settings"), in the Profile and the player screen's own
	 * settings. The token shows what the table will see; without a picture, the initials. A
	 * pencil on the token is its only control (Trevor, 2026-11-16): a menu to choose a photo or
	 * a ready-made picture (2026-12-22), move or zoom it, or remove it, the last two disabled without one so nothing moves.
	 */
	interface Props {
		/** The name the initials come from; else the one this phone last gave a room. */
		name?: string;
	}

	let { name }: Props = $props();
	let input = $state<HTMLInputElement>();
	let error = $state('');
	/** The ready-made pictures are open. */
	let ready = $state(false);

	/** The picture just picked, on the crop screen (Trevor, 2026-10-27) until it is saved. */
	let picking = $state<Blob>();
	let start = $state<AvatarCrop>();
	let cropping = $state(false);
	/** A tap on the picture opens its crop screen again, on the whole picture (2026-10-27). */
	async function edit() {
		const editable = await avatarPicture.editable();
		if (!editable) return;
		error = '';
		picking = editable.file;
		start = editable.crop;
		cropping = true;
	}
	function picked(event: Event) {
		const file = (event.currentTarget as HTMLInputElement).files?.[0];
		if (input) input.value = '';
		if (!file) return;
		error = '';
		picking = file;
		start = undefined;
		cropping = true;
	}
	// One chosen before, or that an admin was asked about, may have an answer by now.
	$effect(() => void untrack(() => avatarCheck.check()));

	async function keep(svg: string) {
		error = (await avatarPicture.chooseDrawn(svg)) ? '' : t('player.pictureError');
	}
	async function save(file: Blob, crop: AvatarCrop) {
		error = (await avatarPicture.choose(file, crop)) ? '' : t('player.pictureError');
		void avatarCheck.check();
	}
</script>

<SettingRow label={t('player.picture')}>
	{#snippet control(labelId)}
		<div class="control" role="group" aria-labelledby={labelId} data-testid="avatar-picture">
			<Menu
				label={t('player.pictureEdit')}
				items={[
					{
						value: 'choose',
						label: t('player.pictureChoose'),
						icon: 'add',
						onSelect: () => input?.click()
					},
					{
						value: 'ready',
						label: t('player.pictureReady'),
						icon: 'account',
						onSelect: () => (ready = true)
					},
					{
						value: 'crop',
						label: t('player.pictureCropAction'),
						disabled: !avatarPicture.url,
						onSelect: edit
					},
					{
						value: 'remove',
						label: t('player.pictureRemove'),
						disabled: !avatarPicture.url,
						onSelect: () => avatarPicture.clear()
					}
				]}
				triggerAttrs={{ 'data-testid': 'avatar-picture-edit' }}
			>
				{#snippet trigger()}<span class="token"
						><AvatarFace
							avatar="initials"
							name={name || savedPlayerName()}
							picture={avatarPicture.url}
						/><span class="pencil"><Icon name="edit" /></span></span
					>{/snippet}
			</Menu>
			<input
				bind:this={input}
				class="file"
				type="file"
				accept="image/*"
				aria-label={t('player.pictureFile')}
				onchange={picked}
			/>
		</div>
		<!-- Left of the picture, in the row's own height, so neither the picture nor a row moves. -->
		<p class="error" class:waiting={avatarCheck.waiting} role="status">
			{avatarCheck.waiting ? t('pictures.waiting') : error}
		</p>
	{/snippet}
</SettingRow>

<LazyDialog load={() => import('./ReadyMadePictures.svelte')} bind:open={ready} onPick={keep} />
<AvatarCropDialog bind:open={cropping} file={picking} initial={start} onSave={save} />

<style>
	.control {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: var(--space-2);
	}
	.token {
		position: relative;
		display: block;
		width: var(--tap-target);
		height: var(--tap-target);
	}
	/* A small pencil on the token's lower right, so the token reads as something to edit. */
	.pencil {
		position: absolute;
		inset: auto -4% -4% auto;
		display: grid;
		place-items: center;
		width: 50%;
		height: 50%;
		border: var(--control-border);
		border-radius: 50%;
		background: var(--surface-raised);
		color: var(--on-surface);
		--icon-size: 70%;
	}
	.error {
		order: -1;
		align-self: center;
		margin: 0 var(--space-3) 0 0;
		color: var(--accent);
		font-size: 0.85rem;
		text-align: end;
	}
	.error.waiting {
		color: var(--on-surface-muted);
	}
	.file {
		display: none;
	}
</style>
