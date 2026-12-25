<script lang="ts">
	import { onMount } from 'svelte';
	import { withRoomHost } from '#lib/features/room/host-later.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { groups } from './groups.svelte.ts';
	import { discordNote } from './discord-note.ts';
	import { readShowIn, writeShowIn } from './show-in.ts';

	/**
	 * "Show in (group)" on New game's Visibility card (plan M119, Trevor 2026-12-18): one switch
	 * for each group the Storyteller is in, as the room's Share has, remembered from the last
	 * game. Showing a game is what lets the group's members join it from the group, and tells
	 * the members who turned on notifications. Off, kept in place and saying why (`off`),
	 * where the game has no room to show.
	 */
	let { off }: { off?: string } = $props();
	const disabled = $derived(!!off);

	let chosen = $state<string[]>(readShowIn());
	const joined = $derived((groups.data ?? []).filter((group) => !group.pending));

	onMount(() => void groups.load());

	function set(code: string, show: boolean): void {
		chosen = show ? [...chosen.filter((c) => c !== code), code] : chosen.filter((c) => c !== code);
		writeShowIn(chosen);
	}

	/** Called as the game starts: shows it in the chosen groups once its room is open. */
	export function start(): void {
		const codes = joined.map((group) => group.code).filter((code) => chosen.includes(code));
		if (disabled || !codes.length) return;
		void withRoomHost((host) => {
			host.onceLinked((room, title) => {
				for (const group of codes) {
					groups.room({ room, group, show: true, title }).catch((e: unknown) => {
						toast(t('friends.failed'), e instanceof Error ? e.message : String(e));
					});
				}
			});
			host.prepare();
		});
	}
</script>

{#each joined as group (group.code)}
	<Toggle
		label={t('groups.show', { name: group.name })}
		checked={chosen.includes(group.code) && !disabled}
		{disabled}
		note={off ?? discordNote(group)}
		onChange={(show) => set(group.code, show)}
	/>
{/each}
