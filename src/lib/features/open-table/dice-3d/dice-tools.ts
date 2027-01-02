/** All that solid dice take, in one piece that is only fetched once a table has a die. */
export { endOf, lieOf, tableDice } from '#lib/core/open-table/dice-3d/table-throw.ts';
export { bigPlaces } from '#lib/core/open-table/dice-3d/big-roll.ts';
export { dicePhotos, facePicture, loadedPicture } from './dice-photos.ts';
export { throwAside } from './throw-aside.ts';
export { DiceStage } from './dice-stage.ts';
export type DiceTools = typeof import('./dice-tools.ts');
