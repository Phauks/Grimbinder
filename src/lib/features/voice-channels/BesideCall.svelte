<script lang="ts">
	import { itemCallId } from '#lib/core/protocol/messages/messages-protocol.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import { channelCall } from './channel-call.svelte.ts';
	import ChannelFaces from './ChannelFaces.svelte';
	import { whoIsIn } from './who-is-in.svelte.ts';

	/**
	 * The call beside a Workshop item that several people edit (Trevor picked it as mocked,
	 * 2026-12-27): Start a call, or which one this device is in and who else is there. The call is
	 * a group's voice channel, or one for the people on the item.
	 */
	interface Props {
		item: string;
		/** The item's name. */
		name: string;
		/** The usernames of those whose faces show above. */
		editing: readonly string[];
		/** One button, on a phone. */
		small?: boolean;
	}
	let { item, name, editing, small = false }: Props = $props();

	const own = $derived(itemCallId(item));
	$effect(() => whoIsIn.watch(own));
	const place = $derived(channelCall.place);
	const here = $derived(whoIsIn.of(own));

	/** This many are named, then how many more. */
	const NAMED = 2;
	const others = $derived(
		Object.values(channelCall.people)
			.map(({ username }) => username)
			.filter((username) => !editing.includes(username))
	);
	const label = $derived.by(() => {
		if (!place) return t(here.length ? 'beside-call.join' : 'beside-call.start');
		if (!others.length) return t('beside-call.in', { name: place.name });
		const more = others.length - NAMED;
		const names = intl.list([
			...others.slice(0, NAMED),
			...(more > 0 ? [t('beside-call.more', { count: more })] : [])
		]);
		return t('beside-call.others', { names, name: place.name, count: others.length });
	});

	let starting = $state(false);
	let showing = $state(false);
	function press() {
		if (place) showing = true;
		else starting = true;
	}
</script>

{#if small}
	<IconButton outlined icon="sound" {label} data-testid="beside-call" onclick={press} />
{:else}
	<Button variant="field" icon="sound" align="start" data-testid="beside-call" onclick={press}>
		<span class="label">{label}</span>
		{#if !place && here.length}<ChannelFaces people={here} most={3} />{/if}
	</Button>
{/if}
<LazyDialog load={() => import('./StartCall.svelte')} bind:open={starting} {item} {name} />
<LazyDialog load={() => import('./ChannelDialog.svelte')} bind:open={showing} />

<style>
	.label {
		flex: 1;
		min-inline-size: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
