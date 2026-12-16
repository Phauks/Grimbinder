<script lang="ts">
	import AppFrame from '#lib/features/shell/AppFrame.svelte';
	import type { Device } from '#lib/features/test-room/devices.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { LabSession } from './lab-session.svelte.ts';

	/**
	 * The lab's Storyteller screen, beside the table or under it: one frame for every load
	 * (AppFrame), each new game opened inside the app already running in it.
	 */
	interface Props {
		session: LabSession;
		device: Device;
		/** The width it may fill. */
		room: number;
	}

	let { session, device, room }: Props = $props();

	// A new object on each load, so the frame opens the new game even at the same address.
	const target = $derived.by(() => {
		void session.loads;
		const gameId = session.setup.gameId;
		return gameId ? { gameId } : undefined;
	});
</script>

<AppFrame {target} {device} {room} title={t('lab.storyteller')} testid="lab-frame" />
