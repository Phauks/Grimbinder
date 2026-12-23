import { redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';

// The Support page and its Ko-fi link are gone (Trevor, 2026-12-23); old links land on About.
export function load() {
	redirect(308, resolve('/about'));
}
