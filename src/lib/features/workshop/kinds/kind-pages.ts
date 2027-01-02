/**
 * Each kind's extras on its Workshop page (`kind-view.ts`), one entry per kind: a new kind
 * with a preview or a button of its own is one entry here and its components, never another
 * branch in WorkshopItemPage.
 */
import type { WorkshopKind } from '#lib/core/workshop/workshop.ts';
import AchievementsSection from './AchievementsSection.svelte';
import CardsSection from './CardsSection.svelte';
import ConnectorSection from './ConnectorSection.svelte';
import ConverterSection from './ConverterSection.svelte';
import DataSection from './DataSection.svelte';
import BackgroundSection from './BackgroundSection.svelte';
import { ConnectorView } from './connector-view.svelte.ts';
import { BackgroundView } from './background-view.svelte.ts';
import { bundleFacts } from './bundle-facts.ts';
import BundleSection from './BundleSection.svelte';
import ClockSection from './ClockSection.svelte';
import DiceSection from './DiceSection.svelte';
import { ClockView } from './clock-view.svelte.ts';
import { DiceView } from './dice-view.svelte.ts';
import type { KindPage } from './kind-view.ts';
import LaurelSection from './LaurelSection.svelte';
import { LaurelView } from './laurel-view.svelte.ts';
import RuleSection from './RuleSection.svelte';
import ThemeSection from './ThemeSection.svelte';
import { MotionView } from './motion-view.svelte.ts';
import MotionSection from './MotionSection.svelte';
import { ThemeView } from './theme-view.svelte.ts';
import { SoundView } from './sound-view.svelte.ts';
import SoundsSection from './SoundsSection.svelte';

export const KIND_PAGES: Readonly<Record<WorkshopKind, KindPage>> = {
	game: { playable: true },
	'game-mode': { playable: true },
	'special-rule': { playable: true, below: RuleSection },
	script: { playable: true },
	character: {},
	collection: {},
	bundle: { subscribes: true, facts: bundleFacts, below: BundleSection },
	'art-pack': {},
	background: { view: () => new BackgroundView(), preview: BackgroundSection },
	'sound-pack': { view: () => new SoundView(), above: SoundsSection },
	'data-pack': { below: DataSection },
	achievements: { below: AchievementsSection },
	laurel: { view: () => new LaurelView(), preview: LaurelSection },
	'laurel-motion': { view: () => new MotionView(), preview: MotionSection },
	'info-tokens': { below: CardsSection },
	theme: { view: () => new ThemeView(), preview: ThemeSection },
	'nomination-clock': { view: () => new ClockView(), preview: ClockSection },
	'dice-set': { view: () => new DiceView(), preview: DiceSection },
	connector: { view: () => new ConnectorView(), end: ConnectorSection },
	converter: { below: ConverterSection }
};
