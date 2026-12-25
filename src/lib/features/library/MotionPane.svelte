<script lang="ts">
	import { motionFile, motionText, type MotionFile } from '#lib/core/frames/index.ts';
	import { libraryMotions } from '#lib/features/laurels/library-motions.svelte.ts';
	import { motionFrame } from '#lib/features/laurels/motion-frame.ts';
	import SeatPreview from '#lib/features/laurels/SeatPreview.svelte';
	import { playerSettings } from '#lib/features/player/player-settings.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import FilePane from './FilePane.svelte';
	import { motionKey } from './library-items.ts';

	/**
	 * A laurel motion in the Library's pane (Trevor, 2026-12-24): the player's own laurel moving
	 * with it, and Use, Download, Publish to the Workshop and Delete, as a laurel's pane has.
	 */
	interface Props {
		open?: boolean;
		motion: MotionFile;
		inline: boolean;
	}

	let { open = $bindable(false), motion, inline }: Props = $props();
	const frame = $derived(motionFrame(motion, playerSettings.current.frame));
</script>

<FilePane
	bind:open
	{inline}
	file={motion}
	itemKey={motionKey(motion.id)}
	testid="library-motion"
	authorLabel={t('laurels.author')}
	text={() => motionText(motion)}
	main={{
		value: 'use',
		label: t('workshop.useAsMotion'),
		icon: 'motion',
		onSelect: () => {
			playerSettings.update({ frame: frame?.id });
			toast(t('workshop.usedAsMotion'));
		}
	}}
	publish={{ kind: 'laurel-motion', file: motionFile(motion) }}
	remove={{
		confirm: t('laurels.deleteConfirm', { name: motion.name }),
		onConfirm: () => libraryMotions.remove(motion.id)
	}}
>
	<SeatPreview {frame} />
</FilePane>
