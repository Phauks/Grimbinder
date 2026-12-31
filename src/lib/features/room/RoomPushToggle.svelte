<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import SettingToggle from '#lib/ui/settings/SettingToggle.svelte';
	import { switchRoomPush } from '#lib/features/push/switch.ts';
	import type { RoomPush } from './call-town-push.svelte.ts';

	/**
	 * Turns one kind of a room's notifications on for this device: Back to town (plan U12) or a
	 * slow game's news (plan M198). Shown off and disabled, with why, where the browser can't, so it
	 * looks the same everywhere (as Vibrate).
	 */
	interface Props {
		push: RoomPush;
		label: string;
	}

	let { push, label }: Props = $props();

	const blocked = $derived(push.blocked);
	let busy = $state(false);

	async function change(on: boolean) {
		busy = true;
		await switchRoomPush(push, on);
		busy = false;
	}
</script>

<SettingToggle
	{label}
	description={blocked ? t(`settings.callTownPush.${blocked}`) : undefined}
	checked={push.on}
	disabled={!!blocked || busy}
	onChange={change}
/>
