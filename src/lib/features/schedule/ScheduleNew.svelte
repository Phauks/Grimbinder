<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { ensureSignedIn } from '#lib/features/account/sign-in-page.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';

	/** Schedule a game, from a button that calls `start`: signing in first, then its new page. */
	let { shownIn }: { shownIn?: string } = $props();

	let open = $state(false);

	export async function start() {
		if (await ensureSignedIn(t('schedule.signInBody'))) open = true;
	}
</script>

<LazyDialog
	load={() => import('./ScheduleDialog.svelte')}
	bind:open
	{shownIn}
	onSaved={(id) => void goto(resolve('/scheduled/[id]', { id }))}
/>
