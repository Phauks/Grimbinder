import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ChoiceGroup from './ChoiceGroup.svelte';
import Combobox from './Combobox.svelte';
import Select from './Select.svelte';

/**
 * A page may turn a pick down: it asks to sign in or to confirm first, and the person backs out.
 * The control must go on showing what the page holds, and must ask again on the next press.
 */
const options = [
	{ value: 'a', label: 'Apple' },
	{ value: 'b', label: 'Banana' }
];

const later = () => new Promise((done) => setTimeout(done, 50));
const mounted: Record<string, unknown>[] = [];

function show<P extends Record<string, unknown>>(component: unknown, props: P): void {
	const target = document.createElement('div');
	document.body.append(target);
	mounted.push(mount(component as never, { target, props }));
	flushSync();
}

const find = (selector: string, text: string) =>
	[...document.querySelectorAll<HTMLElement>(selector)].find((el) =>
		el.textContent?.includes(text)
	);

async function press(element: HTMLElement | undefined): Promise<void> {
	expect(element).toBeDefined();
	element!.click();
	await later();
	flushSync();
}

afterEach(() => {
	for (const app of mounted.splice(0)) void unmount(app);
	document.body.replaceChildren();
});

describe('a pick the page turns down', () => {
	it('leaves a choice group as it was, and asks again', async () => {
		const onChange = vi.fn();
		show(ChoiceGroup, { label: 'Fruit', value: 'a', options, onChange });
		const item = (text: string) => find('[data-scope="radio-group"][data-part="item"]', text);

		await press(item('Banana'));
		expect(item('Apple')?.dataset.state).toBe('checked');
		expect(item('Banana')?.dataset.state).toBe('unchecked');

		await press(item('Banana'));
		expect(onChange).toHaveBeenCalledTimes(2);
	});

	it('leaves a drop-down as it was, and asks again', async () => {
		const onChange = vi.fn();
		show(Select, { label: 'Fruit', value: 'a', options, onChange });
		const trigger = () => document.querySelector<HTMLElement>('[data-part="trigger"]')!;
		const item = (text: string) => find('[data-scope="select"][data-part="item"]', text);

		await press(trigger());
		await press(item('Banana'));
		await press(trigger());
		expect(item('Apple')?.dataset.state).toBe('checked');

		await press(item('Banana'));
		expect(onChange).toHaveBeenCalledTimes(2);
	});

	it('leaves a typable drop-down as it was, and asks again', async () => {
		const onChange = vi.fn();
		show(Combobox, { label: 'Fruit', value: 'a', options, onChange });
		const trigger = () => document.querySelector<HTMLElement>('[data-part="trigger"]')!;
		const input = () => document.querySelector<HTMLInputElement>('input')!;
		const item = (text: string) => find('[data-scope="combobox"][data-part="item"]', text);

		await press(trigger());
		await press(item('Banana'));
		expect(input().value).toBe('Apple');
		await press(trigger());

		await press(item('Banana'));
		expect(onChange).toHaveBeenCalledTimes(2);
	});

	it('shows a pick the page takes, at once or after asking', async () => {
		for (const wait of [false, true]) {
			const props = $state({
				label: 'Fruit',
				value: 'a',
				options,
				onChange: (value: string) => {
					if (wait) setTimeout(() => (props.value = value), 10);
					else props.value = value;
				}
			});
			show(ChoiceGroup, props);
			const item = (text: string) => find('[data-scope="radio-group"][data-part="item"]', text);

			await press(item('Banana'));
			expect(item('Banana')?.dataset.state).toBe('checked');
			document.body.replaceChildren();
		}
	});

	it('keeps a typable drop-down empty while its text is being cleared to search', async () => {
		show(Combobox, { label: 'Fruit', value: 'a', options, onChange: vi.fn() });
		const input = document.querySelector<HTMLInputElement>('[data-scope="combobox"] input')!;
		const type = async (text: string) => {
			input.focus();
			input.value = text;
			input.dispatchEvent(new InputEvent('input', { bubbles: true }));
			await later();
			flushSync();
		};

		await type('');
		expect(input.value).toBe('');
		await type('Ban');
		expect(input.value).toBe('Ban');
	});
});
