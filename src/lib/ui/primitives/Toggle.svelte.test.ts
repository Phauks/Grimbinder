import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import Toggle from './Toggle.svelte';

/** Whether the switch shows on, as people and screen readers see it. */
const shownOn = (target: HTMLElement) =>
	target.querySelector('[data-part="root"]')?.getAttribute('data-state') === 'checked';

const settle = async () => {
	await Promise.resolve();
	await Promise.resolve();
	flushSync();
};

describe('Toggle', () => {
	let target: HTMLElement;
	let toggle: ReturnType<typeof mount> | undefined;

	afterEach(() => {
		if (toggle) unmount(toggle);
		target.remove();
	});

	const show = (props: {
		checked: boolean;
		onChange: (value: boolean) => unknown;
		fromRoom?: boolean;
	}) => {
		target = document.body.appendChild(document.createElement('div'));
		toggle = mount(Toggle, { target, props: { label: 'Public', ...props } });
		flushSync();
	};

	it('stays off when the page turns down the change, such as a sign-in backed out of', async () => {
		const asked: boolean[] = [];
		show({ checked: false, onChange: (value) => asked.push(value) });
		target.querySelector<HTMLElement>('[data-part="control"]')!.click();
		await settle();
		expect(asked).toEqual([true]);
		expect(shownOn(target)).toBe(false);
		expect(target.querySelector('input')!.checked).toBe(false);
	});

	it('comes on when the page takes the change', async () => {
		const state = $state({ on: false });
		target = document.body.appendChild(document.createElement('div'));
		toggle = mount(Toggle, {
			target,
			props: {
				label: 'Public',
				get checked() {
					return state.on;
				},
				onChange: (value: boolean) => (state.on = value)
			}
		});
		flushSync();
		target.querySelector<HTMLElement>('[data-part="control"]')!.click();
		await settle();
		expect(shownOn(target)).toBe(true);
	});

	const press = async () => {
		target.querySelector<HTMLElement>('[data-part="control"]')!.click();
		await settle();
	};

	it('stays as pressed while the page saves, then shows what the page holds', async () => {
		let saved = () => {};
		show({ checked: false, onChange: () => new Promise<void>((done) => (saved = done)) });
		await press();
		expect(shownOn(target)).toBe(true);

		saved();
		await settle();
		expect(shownOn(target)).toBe(false);
	});

	it('keeps the press when the answer comes from the room, a moment later', async () => {
		show({ checked: false, onChange: () => {}, fromRoom: true });
		await press();
		expect(shownOn(target)).toBe(true);
	});
});
