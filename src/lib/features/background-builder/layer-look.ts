import type { LayerKind } from '#lib/core/backgrounds/layers.ts';
import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
import { keptPicture } from '#lib/ui/kept-picture.ts';

/** The icon each kind of layer has in the builder. */
export const LAYER_ICONS: Readonly<Record<LayerKind, IconSlot>> = {
	colour: 'layerColour',
	clouds: 'layerClouds',
	glow: 'layerGlow',
	grain: 'layerGrain',
	particles: 'layerParticles',
	lightning: 'layerLightning',
	meteors: 'layerMeteors',
	picture: 'layerPicture',
	shader: 'layerShader'
};

/** Four of these, the most a background has, fit in one Workshop file with room to spare. */
const PICTURE = { sides: [1024, 768, 512, 384], most: 110_000 };

/** A picked picture, shrunk to what a layer holds. */
export const layerPicture = (file: Blob): Promise<string> => keptPicture(file, PICTURE);
