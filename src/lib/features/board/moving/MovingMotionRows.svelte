<script lang="ts">
	import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
	import SettingToggle from '#lib/ui/settings/SettingToggle.svelte';
	import { movingMotion } from './motion.svelte.ts';

	/**
	 * How an animated background is drawn on this device (M43), under the background it
	 * changes: held in place and disabled while the background isn't an animated one,
	 * animations are off or a video call holds it still (MovingBackdrop), so the preview beside it always shows what it does.
	 */
	let { enabled }: { enabled: boolean } = $props();
	const gameCall = gameCallOf();
</script>

<SettingToggle
	label="Animated background at 30 frames a second"
	checked={movingMotion.current.fps === '30'}
	disabled={!enabled || !!gameCall?.showsCameras}
	onChange={(on) => movingMotion.update({ fps: on ? '30' : 'screen' })}
/>
