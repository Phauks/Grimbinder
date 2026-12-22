import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { callSettings } from './call-settings.svelte.ts';
import { PushToTalk } from './push-to-talk.svelte.ts';
import TalkChoice from './TalkChoice.svelte';

const reset = () => callSettings.update({ talk: 'open', talkKey: { code: 'KeyV', label: 'V' } });
beforeEach(reset);
afterEach(reset);

describe('the key to hold, where there is a mouse and so a keyboard', () => {
	it('is off with an open microphone, and changed by pressing the new one', async () => {
		const screen = render(TalkChoice, { talk: new PushToTalk(() => undefined) });
		const key = screen.getByTestId('talk-key');
		await expect.element(key).toBeDisabled();
		await screen.getByText('Push to talk').click();
		await expect.element(key).toBeEnabled();
		await key.click();
		await expect.element(key).toHaveTextContent('Press a key');
		// Not one that moves around the page; it goes on asking.
		await userEvent.keyboard('{ArrowUp}');
		await expect.element(key).toHaveTextContent('Press a key');
		await userEvent.keyboard('b');
		await expect.element(key).toHaveTextContent('B');
		expect(callSettings.current.talkKey).toEqual({ code: 'KeyB', label: 'B' });
	});

	it('stays as it was after Escape', async () => {
		callSettings.update({ talk: 'push' });
		const screen = render(TalkChoice, { talk: new PushToTalk(() => undefined) });
		await screen.getByTestId('talk-key').click();
		await userEvent.keyboard('{Escape}');
		await expect.element(screen.getByTestId('talk-key')).toHaveTextContent('V');
	});
});
