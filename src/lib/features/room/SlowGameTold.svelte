<script lang="ts">
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { slowTerms, type SlowGame } from '#lib/core/sync/slow-game.ts';
	import {
		acceptedRoomRules,
		acceptRoomRules,
		termsToAgree
	} from '#lib/features/join-rules/accepted.svelte.ts';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';

	/**
	 * The Storyteller started a slow game in a room this device was in already (plan M198): what it
	 * keeps is said now, as it is before joining to anyone new (JoinPanel). Cancel leaves the game,
	 * which asks first (LeaveGuard); closed without an answer, it is said again next time.
	 */
	let { code, game }: { code: string; game: { readonly slow?: SlowGame } | undefined } = $props();

	const slow = $derived(slowTerms(game));
	let open = $derived(!!slow.slow && termsToAgree(code, slow));

	function stay(): void {
		// What was agreed to before stays so.
		const { acceptedAt: _at, ...before } = untrack(() => acceptedRoomRules(code)) ?? {
			acceptedAt: 0
		};
		void _at;
		acceptRoomRules(code, { ...before, ...slow });
	}
</script>

<LazyDialog
	load={() => import('#lib/features/join-rules/AcceptRulesSheet.svelte')}
	bind:open
	name=""
	rules={undefined}
	{slow}
	here
	onAccept={stay}
	onCancel={() => void goto(resolve('/'))}
/>
