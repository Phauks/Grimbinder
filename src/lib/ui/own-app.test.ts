import { afterEach, describe, expect, it, vi } from 'vitest';
import { appCan, appSaves, followAppLinks, ownApp, saveInApp, shareInApp } from './own-app.ts';

afterEach(() => vi.unstubAllGlobals());

/** A page inside the app, whose native side answers with `answer`. */
function inApp(answer: (command: string, args?: object) => unknown = () => undefined) {
	const invoke = vi.fn(async (command: string, args?: object) => answer(command, args));
	vi.stubGlobal('window', {
		saloonApp: { system: 'android', version: '0.1.0', can: ['save', 'share'] },
		__TAURI_INTERNALS__: { invoke }
	});
	return invoke;
}

const sent = (invoke: ReturnType<typeof inApp>) => invoke.mock.calls.map(([command]) => command);

describe('our own app', () => {
	it('is not there in a browser', () => {
		vi.stubGlobal('window', {});
		expect(ownApp()).toBeUndefined();
		expect(appCan('save')).toBe(false);
	});

	it('offers only what that copy of the app lists', () => {
		inApp();
		expect(appCan('save')).toBe(true);
		expect(appCan('call')).toBe(false);
	});

	it('saves a long file in pieces that add up to it', async () => {
		const pieces: Buffer[] = [];
		const invoke = inApp((command, args) => {
			if (command.endsWith('save_part'))
				pieces.push(Buffer.from((args as { data: string }).data, 'base64'));
			return { chosen: true };
		});
		const file = Buffer.alloc(2_000_000, 'night');
		expect(await saveInApp('a.txt', new Blob([file], { type: 'text/plain;charset=utf-8' }))).toBe(
			true
		);
		expect(invoke.mock.calls[0]).toEqual([
			'plugin:saloon|save_start',
			{ name: 'a.txt', type: 'text/plain' }
		]);
		expect(pieces.length).toBeGreaterThan(1);
		expect(Buffer.concat(pieces).equals(file)).toBe(true);
		expect(sent(invoke).at(-1)).toBe('plugin:saloon|save_end');
	});

	it('writes nothing when the person closes the question', async () => {
		const invoke = inApp(() => ({ chosen: false }));
		expect(await saveInApp('a.txt', new Blob(['a']))).toBe(false);
		expect(sent(invoke)).toEqual(['plugin:saloon|save_start']);
	});

	it('closes the file and says so when the device is full', async () => {
		const invoke = inApp((command) => {
			if (command.endsWith('save_part')) throw new Error('full');
			return { chosen: true };
		});
		await expect(saveInApp('a.txt', new Blob(['a']))).rejects.toThrow('full');
		expect(sent(invoke).at(-1)).toBe('plugin:saloon|save_end');
	});

	it('saves through the share sheet on an iPhone, and closing it is not a failure', async () => {
		const share = vi.fn(async () => {});
		vi.stubGlobal('window', { saloonApp: { system: 'ios', version: '0.1.0', can: [] } });
		vi.stubGlobal('navigator', { share });
		expect(appSaves()).toBe(true);
		expect(await saveInApp('a.txt', new Blob(['a']))).toBe(true);
		share.mockRejectedValueOnce(new DOMException('closed', 'AbortError'));
		expect(await saveInApp('a.txt', new Blob(['a']))).toBe(false);
		share.mockRejectedValueOnce(new DOMException('no', 'NotAllowedError'));
		await expect(saveInApp('a.txt', new Blob(['a']))).rejects.toThrow('no');
	});

	it('opens the page a link outside the app asks for', () => {
		const page = new EventTarget();
		vi.stubGlobal('window', page);
		const open = vi.fn();
		const stop = followAppLinks(open);
		const link = () =>
			new CustomEvent('saloon-open', {
				detail: { url: 'https://example.com/join/1' },
				cancelable: true
			});
		expect(page.dispatchEvent(link())).toBe(false);
		expect(open).toHaveBeenCalledExactlyOnceWith({ url: 'https://example.com/join/1' });
		stop();
		expect(page.dispatchEvent(link())).toBe(true);
	});

	it('shares a link through the system', async () => {
		const invoke = inApp();
		await shareInApp('Room', 'https://example.com/r');
		expect(invoke).toHaveBeenCalledWith('plugin:saloon|share', {
			title: 'Room',
			text: 'https://example.com/r'
		});
	});
});
