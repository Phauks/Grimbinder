/** Script sites as their Workshop connectors describe them, and a script saved from one. */
import { NUMBERED_LINKS_ITEM } from '#lib/core/connectors/numbered-links.ts';
import type { OutsideSite } from '#lib/core/workshop/workshop-outside.ts';

export const outsideSites: readonly OutsideSite[] = [
	{
		item: NUMBERED_LINKS_ITEM,
		name: 'BotC Scripts',
		fields: {
			number: 'script_id',
			version: 'version',
			page: 'https://www.botcscripts.com/script/{script_id}/{version}'
		},
		versions: true
	},
	{
		item: 'pe4q4jzg89',
		name: 'BOTC HomeBrew Wiki',
		fields: { id: 'slug', page: 'https://botchomebrew.wiki/s/{slug}' },
		open: 'https://botchomebrew.wiki/api/page-json?type=script&slug={id}'
	},
	{
		item: '2dmkqttemi',
		name: 'Bloodstar Clocktica',
		fields: { id: '0', page: 'https://bloodstar.clocktica.com/p/{0}/almanac.html' },
		open: 'https://bloodstar.clocktica.com/p/{id}/full.json',
		formerly: 'bloodstar.xyz'
	}
];

/** The source of a script saved from a numbered site, as its connector writes it. */
export const botcScriptSource = (number: number, version: string) => ({
	kind: 'connector' as const,
	item: NUMBERED_LINKS_ITEM,
	name: 'BotC Scripts',
	number,
	version,
	page: `https://www.botcscripts.com/script/${number}/${version}`
});
