<script lang="ts">
	import { groupPush } from '#lib/features/friends/invite-push.svelte.ts';
	import PushToggle from '#lib/features/friends/PushToggle.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { GroupSummary } from '#lib/core/protocol/groups/groups-protocol.ts';
	import { groups } from './groups.svelte.ts';

	/**
	 * "Notify me of new games" on a group's page (plan M119; Trevor, 2026-12-18: members "can get
	 * notifications about games being hosted"): each member's own, per group.
	 */
	let { group }: { group: GroupSummary } = $props();
</script>

<PushToggle
	label={t('groups.notify')}
	push={groupPush}
	chosen={!!group.notify}
	save={(on) => groups.notify(group.code, on)}
	wanted={() => !!groups.data?.some((other) => other.notify)}
/>
