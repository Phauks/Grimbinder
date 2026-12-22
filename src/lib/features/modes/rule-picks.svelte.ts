/**
 * New game's special rules: the ones the Storyteller turned on, and the ones the chosen script
 * brings (script-rules.ts), which are on until they are switched off (Trevor picked "On with the
 * script", 2026-12-22). What is on is worked out from both, never copied from one to the other,
 * so another script, a room vote or Back can't leave a script's rule behind.
 */
import { setScriptText } from '#lib/core/data/script-rules.ts';
import type { LoadedScript } from '#lib/core/data/index.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import type { SpecialRule } from '#lib/core/modes/index.ts';
import { findRule } from './custom-rules.svelte.ts';
import { switched, type SwitchChoices } from './rule-switches.ts';
import {
	broughtOn,
	rulesFromScripts,
	rulesKey,
	SCRIPT_TEXT,
	scriptSwitches,
	type RulesOff
} from './script-rules.ts';

interface Chosen {
	/** The chosen script, or one per town. */
	scripts: readonly LoadedScript[];
	ruleset: Ruleset;
	/** The rules turned on by hand, in the order chosen. */
	ruleIds: readonly string[];
	setRuleIds: (ids: string[]) => void;
}

export class RulePicks {
	#chosen: () => Chosen;
	/** The script's rules that were switched off. */
	off = $state.raw<RulesOff>();
	/** The Storyteller's choices for rules' own switches (rule-switches.ts). */
	switches = $state.raw<SwitchChoices>({});

	constructor(chosen: () => Chosen) {
		this.#chosen = chosen;
	}

	#metas = $derived.by(() => this.#chosen().scripts.map((s) => s.meta));
	/** The rules the script brings: From this script in the dialog. */
	brought = $derived.by(() => rulesFromScripts(this.#metas, this.#chosen().ruleset));
	#key = $derived.by(() =>
		rulesKey(
			this.#chosen().scripts.map((s) => s.name),
			this.brought
		)
	);
	#broughtSwitches = $derived.by(() => scriptSwitches(this.#metas));
	/** The script's switches for the rules it brings, under the Storyteller's own. */
	choices = $derived.by((): SwitchChoices => ({ ...this.#broughtSwitches, ...this.switches }));

	/** Every rule on, the script's own first. */
	ids = $derived.by(() => [
		...broughtOn(this.brought, this.#key, this.off),
		...this.#chosen().ruleIds.filter((id) => !this.#isBrought(id) && findRule(id))
	]);
	/** The rules on, switched as chosen, with the script's own lines among them. */
	on = $derived.by((): SpecialRule[] =>
		this.ids
			.flatMap((id) => this.brought.find((r) => r.id === id) ?? findRule(id) ?? [])
			.map((r) => switched(r, this.choices))
	);
	/** The rules the game keeps: the script's own lines are the script's. */
	kept = $derived.by(() => this.on.filter((r) => r.id !== SCRIPT_TEXT));
	#textOff = $derived.by(() => this.#isBrought(SCRIPT_TEXT) && !this.ids.includes(SCRIPT_TEXT));

	#isBrought(id: string): boolean {
		return this.brought.some((r) => r.id === id);
	}

	/** The dialog's switches: a rule from the script is remembered as off, any other as on. */
	pick = (ids: readonly string[]): void => {
		const { ruleIds, setRuleIds } = this.#chosen();
		this.off = {
			key: this.#key,
			ids: this.brought.map((r) => r.id).filter((id) => !ids.includes(id))
		};
		setRuleIds(ids.filter((id) => !this.#isBrought(id) || ruleIds.includes(id)));
	};

	/** Turns on a rule just imported, last. */
	add(id: string): void {
		this.pick([...this.ids.filter((x) => x !== id), id]);
	}

	/** A script as it is played: its own lines out while they are switched off. */
	played = (script: LoadedScript): LoadedScript =>
		this.#textOff ? { ...script, meta: setScriptText(script.meta, false) } : script;
}
