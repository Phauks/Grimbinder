<script lang="ts">
	import { drawnLaurel } from '#lib/core/frames/index.ts';
	import type { PublicSeat } from '#lib/core/sync/public-projection.ts';
	import type { RoomPlayer } from '#lib/features/room/player.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Menu from '#lib/ui/primitives/Menu.svelte';

	/**
	 * The ⋯ on a seat's sheet in the player's Grim (Trevor, 2026-10-27: "clicking on a character
	 * in the game, and under ..., put report image"): reports the picture on that seat to the
	 * Storyteller, who lets it stand or takes it away for the game. Always there, so the header
	 * never moves; shown but not usable on a seat with no picture, this phone's own seat, or a
	 * picture it already reported, which the item then says (no success popup). A laurel with a
	 * shape someone drew is reported the same way (plan M245). On this phone's
	 * own seat, Leave this seat gives it up (Trevor, 2026-12-03: "Once picked a seat, cannot
	 * leave a seat?"): the Storyteller's board makes it open, and the phone stays in the room.
	 */
	interface Props {
		room: RoomPlayer;
		seat: PublicSeat;
	}

	let { room, seat }: Props = $props();

	const hash = $derived(room.view?.pictures?.[seat.seatId]);
	const reported = $derived(!!hash && room.reported.includes(hash));
	const laurel = $derived(drawnLaurel(seat.frame));
	const laurelReported = $derived(!!laurel && room.reported.includes(laurel));
	const own = $derived(room.view?.me.seatId === seat.seatId);
</script>

<Menu
	label={t('player.grim.seatMore')}
	items={[
		{
			value: 'report-picture',
			label: reported ? t('player.grim.pictureReported') : t('player.grim.reportPicture'),
			disabled: !hash || own || reported,
			onSelect: () => room.reportPicture(seat.seatId)
		},
		{
			value: 'report-laurel',
			label: laurelReported ? t('player.grim.laurelReported') : t('player.grim.reportLaurel'),
			disabled: !laurel || own || laurelReported,
			onSelect: () => laurel && room.reportLaurel(seat.seatId, laurel)
		},
		{
			value: 'leave-seat',
			label: t('player.grim.leaveSeat'),
			disabled: !own || room.status !== 'open',
			onSelect: () => room.leaveSeat()
		}
	]}
/>
