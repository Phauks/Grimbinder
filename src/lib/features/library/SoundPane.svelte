<script lang="ts">
	import { soundPackText, type SoundPack } from '#lib/core/sound/sound-pack.ts';
	import PackEditorDialog from '#lib/features/sound/PackEditorDialog.svelte';
	import { PackPlayer } from '#lib/features/sound/pack-player.svelte.ts';
	import PackSoundList from '#lib/features/sound/PackSoundList.svelte';
	import { soundPacks } from '#lib/features/sound/sound-packs.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import FilePane from './FilePane.svelte';
	import { entry } from './item-actions.ts';
	import { soundKey } from './library-items.ts';

	/**
	 * A sound pack in the Library's pane (Trevor, 2026-12-18): its author and about, each of its
	 * sounds to play, Use for game moments, and Edit, Download, Publish to the Workshop and
	 * Delete, as Settings > Sound has them.
	 */
	interface Props {
		open?: boolean;
		pack: SoundPack;
		inline: boolean;
	}

	let { open = $bindable(false), pack, inline }: Props = $props();
	let editing = $state(false);
	const player = new PackPlayer();

	$effect(() => player.measure(pack.sounds));
	// Another item opened, or the pane closed: what was playing stops.
	$effect(() => {
		void pack.id;
		return () => player.stop();
	});
</script>

<FilePane
	bind:open
	{inline}
	file={pack}
	itemKey={soundKey(pack.id)}
	testid="library-sound"
	authorLabel={t('library.author')}
	text={() => soundPackText(pack)}
	main={{
		value: 'use',
		label: t('workshop.useForMoments'),
		icon: 'sound',
		disabled: !pack.sounds.some((s) => s.moment ?? s.music),
		onSelect: () => {
			soundPacks.useForMoments(pack);
			toast(t('workshop.usedForMoments'));
		}
	}}
	edit={entry('edit', () => (editing = true))}
	publish={{ kind: 'sound-pack', file: pack }}
	remove={{
		confirm: t('settings.soundPack.deleteTitle', { name: pack.name }),
		body: t('settings.soundPack.deleteBody'),
		onConfirm: () => void soundPacks.remove(pack.id)
	}}
>
	<PackSoundList sounds={pack.sounds} {player} />
</FilePane>

{#if editing}<PackEditorDialog bind:open={editing} {pack} />{/if}
