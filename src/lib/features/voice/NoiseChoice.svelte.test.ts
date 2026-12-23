import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { callSettings } from './call-settings.svelte.ts';
import NoiseChoice from './NoiseChoice.svelte';

// A device too slow for the speech model.
vi.mock('./voice-cleaner.ts', () => ({ strongHere: async () => false }));
afterEach(() => callSettings.update({ noise: 'standard' }));

it("goes back to the browser's own where Strong can't run, and says why", async () => {
	const onChange = vi.fn();
	const screen = render(NoiseChoice, { onChange });
	const noise = screen.getByTestId('call-noise');
	await noise.click();
	await screen.getByRole('option', { name: /^Strong/ }).click();
	await vi.waitFor(() => expect(onChange).toHaveBeenCalledOnce());
	expect(callSettings.current.noise).toBe('standard');
	await expect.element(noise).toHaveTextContent('Standard');
	await noise.click();
	const strong = screen.getByRole('option', { name: /^Strong/ });
	await expect.element(strong).toHaveAttribute('data-disabled');
	await expect.element(strong).toHaveTextContent('too slow or too old');
});
