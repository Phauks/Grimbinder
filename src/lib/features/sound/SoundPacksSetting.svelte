<script lang="ts">
	import { soundPackText, type SoundPack } from '#lib/core/sound/sound-pack.ts';
	import PublishDialog from '#lib/features/workshop/PublishDialog.svelte';
	import { openSearch } from '#lib/features/workshop/search-kind.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { downloadFile, fileNameFor } from '#lib/ui/download.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import SettingHeading from '#lib/ui/settings/SettingHeading.svelte';
	import AddSoundPackDialog from './AddSoundPackDialog.svelte';
	import PackEditorDialog from './PackEditorDialog.svelte';
	import { soundPacks } from './sound-packs.svelte.ts';

	/**
	 * The sound packs on this device, in Settings > Sound (Trevor, 2026-12-18: "Make sounds its
	 * own workshop item"): each with Use for game moments (Trevor picked A), Edit, Download, Publish to
	 * the Workshop and Delete, and Add, which takes a pack's file or recordings. A pack's sounds
	 * are also in every moment's drop-down above.
	 */
	let adding = $state(false);
	/** The pack Edit, Publish or Delete is for, while its dialog is open. */
	let chosen = $state<SoundPack>();
	let publishing = $state(false);
	let deleting = $state(false);
	let editing = $state(false);

	$effect(() => {
		void soundPacks.load();
	});
</script>

<SettingHeading title={t('settings.soundPacks')} />
<div class="packs" data-setting data-testid="sound-packs">
	{#if soundPacks.packs.length === 0}
		<NoneState icon="sound" text={t('none.packs')} />
	{:else}
		<ul class="rows">
			{#each soundPacks.packs as pack (pack.id)}
				<li class="row">
					<span class="what">
						<span class="name">{pack.name}</span>
						<span class="muted">{t('settings.soundPack.count', { count: pack.sounds.length })}</span
						>
					</span>
					<IconButton
						icon="sound"
						label={t('settings.soundPack.use', { name: pack.name })}
						disabled={!pack.sounds.some((s) => s.moment ?? s.music)}
						onclick={() => soundPacks.useForMoments(pack)}
					/>
					<IconButton
						icon="edit"
						label={t('settings.soundPack.edit', { name: pack.name })}
						onclick={() => {
							chosen = pack;
							editing = true;
						}}
					/>
					<IconButton
						icon="download"
						label={t('settings.soundPack.download', { name: pack.name })}
						onclick={() => downloadFile(fileNameFor(pack.name, pack.id), soundPackText(pack))}
					/>
					<IconButton
						icon="publish"
						label={t('settings.soundPack.publish', { name: pack.name })}
						onclick={() => {
							chosen = pack;
							publishing = true;
						}}
					/>
					<DeleteButton
						label={t('settings.soundPack.delete', { name: pack.name })}
						onclick={() => {
							chosen = pack;
							deleting = true;
						}}
					/>
				</li>
			{/each}
		</ul>
	{/if}
	<div class="more">
		<Button icon="add" onclick={() => (adding = true)}>{t('settings.soundPack.add')}</Button>
		<Button icon="search" onclick={() => openSearch('sound-pack')}>
			{t('settings.soundPack.find')}
		</Button>
	</div>
</div>

<AddSoundPackDialog bind:open={adding} />
{#if chosen}<PackEditorDialog bind:open={editing} pack={chosen} />{/if}

{#if publishing && chosen}
	{@const pack = chosen}
	<PublishDialog
		bind:open={publishing}
		kind="sound-pack"
		itemKey={`sound:${pack.id}`}
		file={pack}
		name={pack.name}
		about={pack.about}
	/>
{/if}

<ConfirmDialog
	bind:open={deleting}
	title={t('settings.soundPack.deleteTitle', { name: chosen?.name ?? '' })}
	danger
	onConfirm={() => chosen && void soundPacks.remove(chosen.id)}
>
	<p>{t('settings.soundPack.deleteBody')}</p>
</ConfirmDialog>

<style>
	.packs {
		display: grid;
		gap: var(--space-2);
		justify-items: start;
		padding-block: var(--space-2);
	}
	.more {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	.rows {
		display: grid;
		justify-self: stretch;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.row {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		min-height: var(--tap-target);
	}
	.what {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-width: 0;
	}
	.name {
		overflow-wrap: anywhere;
	}
	.muted {
		color: var(--on-surface-muted);
		font-size: 0.9em;
	}
</style>
