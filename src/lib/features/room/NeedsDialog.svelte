<script lang="ts">
	import type { OwnFile } from '#lib/core/sync/own-files.ts';
	import type { RoomNeed } from '#lib/core/sync/room-needs.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { reportDialog } from '#lib/features/reports/report-dialog.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import NeedsList from './NeedsList.svelte';
	import OwnFileInspect from './OwnFileInspect.svelte';
	import OwnFileRows from './OwnFileRows.svelte';
	import { addForSession, addToLibrary } from './room-needs.svelte.ts';

	/**
	 * Asks a player about what a game uses that they lack, on joining it or when the Storyteller
	 * adds something (Trevor, 2026-12-18): "Add to Library" or "Add for this Session". The
	 * Storyteller's own files, not on the Workshop, get their own section, an eye to inspect each,
	 * Report, and "I trust these files", which both buttons wait for. `onDone` runs after either;
	 * Cancel only closes.
	 */
	let {
		open = $bindable(false),
		code,
		title = t('room.needs.ask'),
		needs,
		own = [],
		onDone
	}: {
		open?: boolean;
		code: string;
		title?: string;
		needs: readonly RoomNeed[];
		own?: readonly OwnFile[];
		onDone?: () => void;
	} = $props();

	let busy = $state(false);
	let trust = $state(false);
	let inspecting = $state<OwnFile>();
	const blocked = $derived(busy || (own.length > 0 && !trust));
	/** Nothing here may be kept: the Storyteller bought all of it. */
	const allBought = $derived(own.length > 0 && !needs.length && own.every((f) => f.own.paid));

	$effect(() => {
		if (!open) trust = false;
	});

	function session() {
		addForSession(code, needs, own);
		open = false;
		onDone?.();
	}

	async function library() {
		busy = true;
		try {
			await addToLibrary(code, needs, own);
			toast(t('room.needs.added'));
		} catch (e) {
			toast(t('room.needs.addFailed'), errorMessage(e));
		} finally {
			busy = false;
			open = false;
			onDone?.();
		}
	}

	function report() {
		reportDialog.show({
			kind: 'workshop',
			title: `${t('room.own.report')}: `,
			details: own.map((f) => `${f.name} ${f.hash}`).join('\n')
		});
	}
</script>

<BottomSheet bind:open {title} wide>
	{#snippet actions()}
		{#if own.length}
			<IconButton icon="report" label={t('room.own.report')} onclick={report} />
		{/if}
	{/snippet}
	{#if own.length}
		{#if needs.length}
			<h3 class="head">{t('room.own.listed')}</h3>
			<NeedsList {needs} />
		{/if}
		<h3 class="head">
			{own.some((f) => f.own.paid) ? t('room.own.fromHostHead') : t('room.own.unlisted')}
		</h3>
		<OwnFileRows files={own} showState={false} inspect={(f) => (inspecting = f)} />
		<div class="trust" data-testid="own-files-trust">
			<Toggle label={t('room.own.trust')} checked={trust} onChange={(on) => (trust = on)} />
		</div>
	{:else}
		<NeedsList {needs} />
	{/if}
	<div class="foot">
		<ModalActions
			onCancel={() => (open = false)}
			onConfirm={() => void library()}
			disabled={blocked || allBought}
			confirmIcon="download"
			confirmLabel={t('room.needs.addLibrary')}
		>
			{#snippet alternative()}
				<Button disabled={blocked} onclick={session} data-testid="room-needs-session"
					>{t('room.needs.addSession')}</Button
				>
			{/snippet}
		</ModalActions>
	</div>
</BottomSheet>
<OwnFileInspect {code} bind:file={inspecting} />

<style>
	.head {
		margin: var(--space-3) 0 var(--space-1);
		font-size: 0.85rem;
		font-weight: 600;
		color: var(--on-surface-muted);
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}
	.head:first-child {
		margin-top: 0;
	}
	.trust {
		margin-top: var(--space-4);
	}
	.foot {
		margin-top: var(--space-4);
	}
</style>
