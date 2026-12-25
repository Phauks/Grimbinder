/** The source of a script saved from BotC Scripts, as its connector writes it. */
import { BOTC_SCRIPTS } from '#lib/core/connectors/known-sites.ts';

export const botcScriptSource = (number: number, version: string) => ({
	kind: 'connector' as const,
	item: BOTC_SCRIPTS.item,
	name: BOTC_SCRIPTS.name,
	number,
	version,
	page: `https://www.botcscripts.com/script/${number}/${version}`
});
