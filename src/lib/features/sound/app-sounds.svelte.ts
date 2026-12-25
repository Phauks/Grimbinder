import { page } from '$app/state';
import {
	boardSound,
	boardSoundUrl,
	isMadeSound,
	type AppMoment
} from '#lib/core/sound/soundboard.ts';
import { APP_NOTIFIED } from '#lib/core/sync/invite-push.ts';
import { friends } from '#lib/features/friends/friends.svelte.ts';
import { roomHost } from '#lib/features/room/host.svelte.ts';
import { showsAppShell } from '#lib/features/shell/shell.ts';
import { preferences } from '#lib/ui/preferences.svelte.ts';
import { momentSound } from './moment-sounds.svelte.ts';
import { recording } from './recording.ts';
import { audio, playSound, unlockSound } from './sound.ts';
import { soundPacks } from './sound-packs.svelte.ts';

/**
 * The app's own sounds, outside a game (a sound designer's list, 2026-12-22): a button, a friend
 * request, a notification. None until chosen in Settings > Sound. Loaded by the root layout only
 * once one is chosen, so nobody else's visit fetches it.
 *
 * Never in a game, nor while anyone is in the room this device runs: a sound there would say
 * where the Storyteller sits (Trevor, 2026-10-30).
 */

/** What a tap counts as a button on. */
const TAPPED =
	'button, a[href], summary, [role="button"], [role="tab"], [role="menuitem"], [role="option"], [role="switch"], [role="radio"], input[type="checkbox"], input[type="radio"]';

function outsideGame(): boolean {
	return showsAppShell(page.data) && !roomHost().present?.length;
}

/**
 * Plays an app moment over whatever else plays, as one short sound of its own. It doesn't ask
 * for the speaker as a game's sounds do, which would pause this device's music at every tap.
 */
async function play(moment: AppMoment): Promise<void> {
	const id = momentSound(moment);
	const volume = preferences.current.soundVolume;
	if (!id || volume <= 0 || !outsideGame() || soundPacks.skipped(id)) return;
	if (isMadeSound(id)) return playSound(id, volume, { claim: false });
	const built = boardSound(id);
	const url = soundPacks.sound(id)?.sound.audio ?? (built && boardSoundUrl(built));
	const ctx = audio();
	if (!url || !ctx) return;
	unlockSound();
	const buffer = await recording(ctx, url);
	if (!buffer) return;
	const source = new AudioBufferSourceNode(ctx, { buffer });
	source.connect(new GainNode(ctx, { gain: volume })).connect(ctx.destination);
	source.start();
}

function tapped(event: MouseEvent): void {
	const target = event.target instanceof Element ? event.target.closest(TAPPED) : null;
	if (target && !target.matches(':disabled, [aria-disabled="true"], [data-disabled]'))
		void play('button');
}

function told(event: MessageEvent): void {
	if ((event.data as { type?: unknown } | null)?.type === APP_NOTIFIED) void play('notification');
}

/** Plays the app's own sounds until the returned function runs. */
export function startAppSounds(): () => void {
	document.addEventListener('click', tapped, true);
	navigator.serviceWorker?.addEventListener('message', told);
	const stopFriends = $effect.root(() => {
		/** The requests already heard, or already there when this started. */
		let heard: string[] | undefined;
		$effect(() => {
			const incoming = friends.data?.incoming.map((friend) => friend.id);
			if (!incoming) return;
			if (heard && incoming.some((id) => !heard?.includes(id))) void play('friendRequest');
			heard = incoming;
		});
	});
	return () => {
		document.removeEventListener('click', tapped, true);
		navigator.serviceWorker?.removeEventListener('message', told);
		stopFriends();
	};
}
