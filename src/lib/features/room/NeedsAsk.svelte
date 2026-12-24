<script lang="ts">
	import type { OwnFile } from '#lib/core/sync/own-files.ts';
	import type { RoomArt } from '#lib/core/sync/room-art.ts';
	import type { RoomNeed } from '#lib/core/sync/room-needs.ts';
	import { characterArt } from '#lib/features/art/art-packs.svelte.ts';
	import NeedsDialog from './NeedsDialog.svelte';
	import { mayLoad, untrusted } from './room-answers.svelte.ts';
	import { unanswered } from './room-needs.svelte.ts';

	/**
	 * On a phone in room `code`: asks about what its game uses that this player lacks and hasn't
	 * answered for yet, as soon as the room names it, so what the Storyteller adds mid-game is
	 * asked about too (Trevor, 2026-12-18). The Storyteller's own files (`files`) wait for
	 * trust: their pack loads, and their script shows its pictures, only once trusted.
	 */
	let {
		code,
		needs,
		files,
		art
	}: {
		code: string;
		needs: readonly RoomNeed[] | undefined;
		files: readonly OwnFile[] | undefined;
		art?: RoomArt;
	} = $props();

	const asking = $derived(unanswered(code, needs));
	const own = $derived(untrusted(code, files));
	/** Closed with Cancel: asked again only when the room names something new. */
	let dismissed = $state('');
	const key = $derived([...asking.map((n) => n.id), ...own.map((f) => f.hash)].join(' '));
	let open = $derived(key !== '' && key !== dismissed);
</script>

<NeedsDialog
	bind:open={
		() => open,
		(on) => {
			if (!on) dismissed = key;
		}
	}
	{code}
	needs={asking}
	{own}
	onDone={() => {
		if (mayLoad(code, art)) characterArt.offer(code, art);
	}}
/>
