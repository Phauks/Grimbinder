<script lang="ts">
	import { onMount } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { pushBlockedNote } from '#lib/features/push/blocked-note.ts';
	import SettingToggle from '#lib/ui/settings/SettingToggle.svelte';
	import { switchInvitePush } from '#lib/features/push/switch.ts';
	import { invitePush } from './invite-push.svelte.ts';

	let busy = $state(false);

	onMount(() => void invitePush.refresh());

	async function change(on: boolean) {
		busy = true;
		await switchInvitePush(on);
		busy = false;
	}
</script>

<!-- Game invites pushed to this device with the app closed (plan F8): off until turned on, and
     off and disabled where the browser can't (iOS outside the Home Screen app), saying why beside
     the switch, so the row is the same height everywhere. -->
<SettingToggle
	label={t('friends.invitePush')}
	checked={invitePush.on}
	disabled={!!invitePush.blocked || busy}
	note={pushBlockedNote(invitePush.blocked)}
	onChange={change}
/>
