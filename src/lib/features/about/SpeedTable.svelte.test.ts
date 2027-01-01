import { mount, unmount } from 'svelte';
import { afterEach, expect, it } from 'vitest';
import SpeedTable from './SpeedTable.svelte';

let table: ReturnType<typeof mount> | undefined;
afterEach(() => {
	if (table) void unmount(table);
	table = undefined;
});

it('says the speeds to have at each size of video', () => {
	table = mount(SpeedTable, { target: document.body });
	const rows = [...document.querySelectorAll('tr')].map((row) =>
		[...row.children].map((cell) => cell.textContent)
	);
	expect(rows).toEqual([
		['Speeds in Mbps', '480p', '720p', '1080p'],
		['Call with one other person'],
		['Upload', '0.5', '1', '2'],
		['Download', '0.5', '1', '2'],
		['Game with 15 players and a Storyteller'],
		['Upload', '0.5', '1', '2'],
		['Download', '1.5', '2', '2.5'],
		['Running that game’s call on your computer'],
		['Upload', '18', '25', '37'],
		['Download', '6', '13', '25']
	]);
});
