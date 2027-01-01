<script lang="ts">
	import { untrack } from 'svelte';
	import { MAX_ROOM_NAME, type VoiceRoom } from '#lib/core/sync/room-voice.ts';
	import { roomBackgroundText } from '#lib/core/sync/room-background.ts';
	import BackgroundTiles from '#lib/features/board/BackgroundTiles.svelte';
	import type { BackgroundChoice } from '#lib/features/board/backgrounds.ts';
	import { heldPicture } from '#lib/features/pictures/held-picture.svelte.ts';
	import { hostRoom } from '#lib/features/room/host-storage.ts';
	import { PictureRefused, uploadPlaceLook } from '#lib/features/room/room-images.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import type { VoiceCall } from '../voice-call.svelte.ts';
	import { placeLayers } from './place-looks.svelte.ts';

	/**
	 * A place's name, how many people it holds and its background: a new one's, or `room`'s, which
	 * can be closed.
	 */
	interface Props {
		open?: boolean;
		call: VoiceCall;
		room?: VoiceRoom;
	}
	let { open = $bindable(false), call, room }: Props = $props();
	/** The limits offered; a limit set elsewhere is listed too. */
	const LIMITS = [2, 3, 4, 5, 6, 8, 10];
	const ANYONE = '0';
	let name = $state('');
	let holds = $state(ANYONE);
	/** The background picked here; none until one is. */
	let picked = $state.raw<BackgroundChoice>();
	let saving = $state(false);
	const uid = $props.id();
	/** Only the device that opened the room can put a file in it; a demo has no room. */
	const roomKey = $derived.by(() => {
		const stored = open ? hostRoom.read() : undefined;
		return call.code && stored?.code === call.code ? stored.key : undefined;
	});
	const kept = $derived(placeLayers(call.code, room?.look));
	const look = $derived<BackgroundChoice>(
		picked ?? (kept ? { kind: 'layers', name: '', layers: kept } : { kind: 'none' })
	);
	$effect.pre(() => {
		if (!open) return;
		untrack(() => {
			name = room?.name ?? '';
			holds = String(room?.cap ?? ANYONE);
			picked = undefined;
		});
	});
	const options = $derived([
		{ value: ANYONE, label: t('voice.place.anyone') },
		...[...new Set([...LIMITS, ...(room?.cap ? [room.cap] : [])])]
			.sort((a, b) => a - b)
			.map((count) => ({ value: String(count), label: t('voice.place.people', { count }) }))
	]);
	const written = $derived(name.trim());

	/** What the place's background is called in the room, once it is there; none for a plain place. */
	async function lookHash(): Promise<string | undefined> {
		if (!picked) return room?.look;
		if (picked.kind !== 'layers' || !call.code || !roomKey) return undefined;
		const text = roomBackgroundText(picked.layers);
		return uploadPlaceLook(call.code, roomKey, new Blob([text], { type: 'application/json' }));
	}

	async function save(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		if (!written || saving) return;
		saving = true;
		try {
			send(await lookHash());
		} catch (error) {
			if (error instanceof PictureRefused && error.picture)
				void heldPicture.settle(error.picture, error.state);
			else toast(t('voice.place.lookFailed'));
		} finally {
			saving = false;
		}
	}

	function send(hash: string | undefined): void {
		const cap = Number(holds) || undefined;
		const look = hash ? { look: hash } : {};
		if (!room)
			call.control({ type: 'voice-open-room', name: written, ...(cap && { cap }), ...look });
		else {
			if (written !== room.name)
				call.control({ type: 'voice-room-name', room: room.id, name: written });
			if (cap !== room.cap)
				call.control({ type: 'voice-room-cap', room: room.id, ...(cap && { cap }) });
			if (hash !== room.look) call.control({ type: 'voice-room-look', room: room.id, ...look });
		}
		open = false;
	}
	/** Everyone in it goes back to Town. */
	function close(): void {
		if (room) call.control({ type: 'voice-close-room', room: room.id });
		open = false;
	}
</script>

<Dialog bind:open title={t(room ? 'voice.place.edit' : 'voice.place.add')}>
	<form onsubmit={save} data-testid="place-form">
		<TextField label={t('voice.place.name')} bind:value={name} maxlength={MAX_ROOM_NAME} />
		<Select
			label={t('voice.place.holds')}
			value={holds}
			{options}
			onChange={(value) => (holds = value)}
		/>
		{#if roomKey}
			<div class="look">
				<span class="label" id="{uid}-look">{t('voice.place.look')}</span>
				<BackgroundTiles
					current={look}
					offersGame={false}
					labelledBy="{uid}-look"
					onChoose={(choice) => (picked = choice)}
				/>
			</div>
		{/if}
		<ModalActions
			submit
			disabled={!written || saving}
			confirmLabel={t('common.save')}
			onCancel={() => (open = false)}
			start={room ? closing : undefined}
		/>
	</form>
</Dialog>

{#snippet closing()}<Button variant="danger" onclick={close}>{t('voice.place.close')}</Button
	>{/snippet}

<style>
	form {
		display: grid;
		gap: var(--space-4);
	}
	.look {
		display: grid;
		gap: var(--space-2);
	}
	.label {
		font-weight: 600;
	}
</style>
