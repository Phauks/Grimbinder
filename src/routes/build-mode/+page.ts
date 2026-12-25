import { redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';

// The Game designer's address before 2026-12-24; old links land on it.
export function load() {
	redirect(308, resolve('/build-game'));
}
