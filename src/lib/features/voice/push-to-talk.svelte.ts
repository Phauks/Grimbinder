/**
 * Push to talk (Trevor, 2026-12-22): this device's microphone is heard only while a key, or a
 * Talk button, is held. On a phone the button is in the bar along the bottom, on every tab (his
 * pick "In the bottom bar"); on a computer it is a key, V unless changed. The microphone button
 * on your own face is held too, for a tablet, which has neither.
 *
 * The microphone stays in the call and sends silence while nothing is held (VoiceCall.hush), as
 * taking it out and back makes the call server wait for it each time.
 */
import { callSettings, type TalkKey } from './call-settings.svelte.ts';
import type { VoiceCall } from './voice-call.svelte.ts';

/** What push to talk needs of the call. */
export type TalkCall = Pick<
	VoiceCall,
	'on' | 'status' | 'camera' | 'canTalk' | 'moderation' | 'muted' | 'mute' | 'hush'
>;

/** Keys that move around the page or press what is focused, so never the one to hold. */
const TAKEN = ['Tab', 'Escape', 'Enter', 'Space', 'NumpadEnter'];

/** The key `event` pressed, to hold from now on; none for one that can't be. */
export function talkKeyOf(
	event: Pick<KeyboardEvent, 'code' | 'key' | 'ctrlKey' | 'metaKey' | 'altKey'>
): TalkKey | undefined {
	const { code, key } = event;
	if (!code || TAKEN.includes(code) || event.ctrlKey || event.metaKey || event.altKey) return;
	// A letter, digit or sign, or F1 to F24: not arrows, Shift or a phone keyboard's keys.
	if ([...key].length === 1) return { code, label: key.toUpperCase() };
	return /^F\d+$/.test(key) ? { code, label: key } : undefined;
}

/** Whether what is typed on `target` goes into a field. */
function typing(target: EventTarget | null): boolean {
	return (
		target instanceof HTMLElement &&
		(target.isContentEditable ||
			!!target.closest('textarea, select, [role="textbox"], input:not([type="range"])'))
	);
}

export class PushToTalk {
	/** The key or a button is held now. */
	#pressed = $state(false);
	readonly #call: () => TalkCall | undefined;
	readonly on = $derived(callSettings.current.talk === 'push');
	/** The Talk button shows in a phone's bottom bar: a call is on and this device uses it. */
	readonly inBar = $derived.by(() => this.on && !!this.#call()?.on);
	/** There is a microphone in the call that the game and the Storyteller let through. */
	readonly ready = $derived.by(() => {
		const call = this.#call();
		return (
			!!call?.on &&
			call.status === 'in' &&
			call.camera &&
			call.canTalk &&
			!call.moderation.muted &&
			!call.moderation.removed
		);
	});
	/** This device is heard now. */
	readonly talking = $derived(this.on && this.#pressed && this.ready);

	constructor(call: () => TalkCall | undefined) {
		this.#call = call;
	}

	/** Holds the button or key, or lets go of it. */
	hold(on: boolean): void {
		this.#pressed = on && this.on && this.ready;
		const call = this.#call();
		// Turned off by the Storyteller and let on again, it stays off until the person talks.
		if (this.#pressed && call?.muted.audio) call.mute('audio', false);
		this.follow();
	}

	/** Lets the microphone through, or not, as things are now. */
	follow(): void {
		this.#call()?.hush(this.on && !this.talking);
	}

	/** Open microphone or Push to talk, now and for the next game. */
	choose(talk: 'open' | 'push'): void {
		if (talk === callSettings.current.talk) return;
		const call = this.#call();
		this.#pressed = false;
		if (talk === 'push') {
			// Silent before it is on, so a microphone that was off never lets a word through.
			call?.hush(true);
			callSettings.update({ talk });
			if (this.ready) call?.mute('audio', false);
		} else {
			// Open again as it was last left: off stays off.
			if (this.ready) call?.mute('audio', !callSettings.current.mic);
			callSettings.update({ talk });
			call?.hush(false);
		}
	}

	/** Follows the key while the page is in front; returns what stops it. */
	listen(): () => void {
		const down = (event: KeyboardEvent) => {
			if (!this.on || event.defaultPrevented || event.repeat || typing(event.target)) return;
			if (event.ctrlKey || event.metaKey || event.altKey) return;
			if (event.code === callSettings.current.talkKey.code) this.hold(true);
		};
		const up = (event: KeyboardEvent) => {
			if (event.code === callSettings.current.talkKey.code) this.hold(false);
		};
		// The page gets no key up once another window is in front.
		const away = () => this.hold(false);
		addEventListener('keydown', down);
		addEventListener('keyup', up);
		addEventListener('blur', away);
		document.addEventListener('visibilitychange', away);
		return () => {
			removeEventListener('keydown', down);
			removeEventListener('keyup', up);
			removeEventListener('blur', away);
			document.removeEventListener('visibilitychange', away);
			this.hold(false);
		};
	}
}
