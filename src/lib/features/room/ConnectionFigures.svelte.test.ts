import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import ConnectionFigures from './ConnectionFigures.svelte';

afterEach(() => vi.restoreAllMocks());

it('shows None until there is a value, and tests speed only when pressed', async () => {
	const fetched = vi.spyOn(window, 'fetch').mockImplementation(async (_url, init) => {
		const wait = () => new Promise((done) => setTimeout(done, 450));
		if (init?.body) await wait();
		return { ok: true, arrayBuffer: async () => void (await wait()) } as unknown as Response;
	});
	const { getByRole, getByTestId, rerender } = await render(ConnectionFigures, { ping: undefined });
	const figures = getByTestId('connection');
	const values = () =>
		[...figures.element().querySelectorAll('dd')].map((d) => d.textContent.trim());
	expect(values()).toEqual(['None', 'None', 'None', 'None']);

	await rerender({ ping: 24.4 });
	expect(values()).toEqual(['24 ms', 'None', 'None', 'None']);
	expect(fetched).not.toHaveBeenCalled();

	const button = getByRole('button', { name: 'Test speed' });
	await button.click();
	await expect.element(button).toBeDisabled();
	await expect.element(button).toBeEnabled();
	expect(values()[2]).toMatch(/^\d+(\.\d)? Mbps$/);
	expect(values()[3]).toMatch(/^\d+(\.\d)? Mbps$/);
});
