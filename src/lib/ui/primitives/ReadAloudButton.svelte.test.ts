import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { preferences } from '#lib/ui/preferences.svelte.ts';
import ReadAloudButton from './ReadAloudButton.svelte';

const local = { name: 'Here', lang: 'en-US', localService: true, default: false };
const online = { name: 'Server', lang: 'en-US', localService: false, default: true };

describe('ReadAloudButton', () => {
	let said: SpeechSynthesisUtterance[];
	let voices: unknown[];
	const cancel = vi.fn();
	const real = Object.getOwnPropertyDescriptor(window, 'speechSynthesis');

	beforeEach(() => {
		said = [];
		voices = [local, online];
		Object.defineProperty(window, 'speechSynthesis', {
			configurable: true,
			value: {
				getVoices: () => voices,
				speak: (line: SpeechSynthesisUtterance) => said.push(line),
				cancel
			}
		});
		// A real utterance only takes a real voice.
		vi.stubGlobal(
			'SpeechSynthesisUtterance',
			class {
				voice?: unknown;
				rate = 1;
				constructor(readonly text: string) {}
			}
		);
		preferences.update({ readAloud: true, readingSpeed: 1.5 });
	});
	afterEach(() => {
		vi.unstubAllGlobals();
		if (real) Object.defineProperty(window, 'speechSynthesis', real);
		else Reflect.deleteProperty(window, 'speechSynthesis');
		preferences.update({ readAloud: false, readingSpeed: 1 });
		document.body.replaceChildren();
		cancel.mockClear();
	});

	function show(secret: boolean) {
		const target = document.createElement('div');
		target.innerHTML = '<p>You are safe.</p><p>Sleep.</p>';
		document.body.append(target);
		const app = mount(ReadAloudButton, {
			target: document.body,
			props: { target, subject: 'card', secret }
		});
		flushSync();
		return { app, button: document.querySelector('button') };
	}
	const press = (button: HTMLButtonElement | null) => {
		button!.click();
		flushSync();
	};

	it('is not there until Read aloud is on', () => {
		preferences.update({ readAloud: false });
		expect(show(false).button).toBeNull();
	});

	it('reads a phrase at a time at the chosen speed, and stops when pressed again', async () => {
		const { button } = show(false);
		press(button);
		expect(said.map((line) => line.text)).toEqual(['You are safe.']);
		expect(said[0]!.rate).toBe(1.5);
		expect(CSS.highlights.has('read-aloud')).toBe(true);
		said[0]!.onend?.({} as SpeechSynthesisEvent);
		await vi.waitFor(() => expect(said.at(-1)!.text).toBe('Sleep.'));
		expect(button!.getAttribute('aria-label')).toBe('Stop reading');
		press(button);
		expect(cancel).toHaveBeenCalled();
		expect(CSS.highlights.has('read-aloud')).toBe(false);
		expect(button!.getAttribute('aria-label')).toBe('Read aloud');
	});

	it('stops when its card closes', async () => {
		const { app, button } = show(false);
		press(button);
		await unmount(app);
		expect(cancel).toHaveBeenCalled();
	});

	it("reads a secret card in the device's own voice only", () => {
		press(show(true).button);
		expect(said[0]!.voice).toBe(local);
	});

	it('is disabled on a secret card when every voice is online', () => {
		voices = [online];
		expect(show(true).button!.disabled).toBe(true);
	});
});
