import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Select from './Select.svelte';

/** A drop-down in a box that scrolls, with room to grow above it. */
let mounted: ReturnType<typeof mount> | undefined;
let box: HTMLElement;

async function openInBox() {
	box = document.createElement('div');
	box.style.cssText = 'height: 200px; overflow-y: auto';
	const above = document.createElement('div');
	above.style.height = '300px';
	const host = document.createElement('div');
	host.style.height = '400px';
	box.append(above, host);
	document.body.append(box);
	mounted = mount(Select, {
		target: host,
		props: {
			label: 'Collection',
			options: [
				{ value: 'a', label: 'Last Orders' },
				{ value: 'b', label: 'Cup' }
			],
			value: 'a'
		}
	});
	flushSync();
	box.scrollTop = 280;
	await new Promise((done) => setTimeout(done, 100));
	box.querySelector<HTMLButtonElement>('[data-part="trigger"]')!.click();
	await vi.waitFor(() => expect(list()).not.toBeNull());
	// The list listens for scrolling once it is up.
	await new Promise((done) => setTimeout(done, 100));
	return above;
}

const list = () => document.querySelector('[data-scope="select"][data-part="content"]');

afterEach(async () => {
	if (mounted) await unmount(mounted);
	mounted = undefined;
	box.remove();
});

describe('an open drop-down over a box that scrolls', () => {
	it('closes when the box is scrolled', async () => {
		await openInBox();
		box.scrollTop = 200;
		await vi.waitFor(() => expect(list()).toBeNull());
	});

	it('stays open when the box fills in and the browser moves it to match', async () => {
		const above = await openInBox();
		const scrolled = new Promise((done) => box.addEventListener('scroll', done, { once: true }));
		above.style.height = '600px';
		box.scrollTop = 580;
		await scrolled;
		await new Promise((done) => setTimeout(done, 100));
		expect(list()).not.toBeNull();
		// Scrolling it afterwards closes the list as ever.
		box.scrollTop = 400;
		await vi.waitFor(() => expect(list()).toBeNull());
	});
});
