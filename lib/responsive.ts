import { Dimensions, PixelRatio } from 'react-native';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

// Design reference: iPhone Pro Max (Large screen)
// width: 430, height: 932
const DESIGN_WIDTH = 430;
const DESIGN_HEIGHT = 932;

const scaleWidth = SCREEN_WIDTH / DESIGN_WIDTH;
const scaleHeight = SCREEN_HEIGHT / DESIGN_HEIGHT;

// Balanced scale (min of width/height ratio) to ensure no overflow
const baseScale = Math.min(scaleWidth, scaleHeight);

/**
 * Escala un valor numérico basándose en el tamaño de la pantalla.
 * Ideal para dimensiones de componentes, paddings y márgenes.
 */
export const scale = (size: number) => Math.round(size * baseScale);

/**
 * Escala vertical específica (basada en altura).
 */
export const vScale = (size: number) => Math.round(size * scaleHeight);

/**
 * Escala horizontal específica (basada en ancho).
 */
export const hScale = (size: number) => Math.round(size * scaleWidth);

/**
 * Escala de fuentes (redondeada al píxel más cercano).
 */
export const fScale = (size: number) => {
    const newSize = size * baseScale;
    return Math.round(PixelRatio.roundToNearestPixel(newSize));
};

export const IS_SMALL_SCREEN = SCREEN_HEIGHT < 800;
export const SCREEN_H = SCREEN_HEIGHT;
export const SCREEN_W = SCREEN_WIDTH;
