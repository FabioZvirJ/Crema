/**
 * Visual identity of every scoop and topping in the Lab, in one place, so the 3D scene,
 * the mini scoops on the reagent cards and the flat fallback all share the same palette
 * (one illustrated style instead of mixing photos with vector art).
 *
 * This file is data-only (no three.js) so it can be imported eagerly without pulling the
 * 3D chunk into the main bundle.
 */

type BitShape = 'dot' | 'chunk';

export interface FlavorBit {
  readonly color: string;
  /** Rough number of inclusions painted over the 512×256 scoop texture. */
  readonly count: number;
  /** Min / max size in texture pixels. */
  readonly size: readonly [number, number];
  readonly shape: BitShape;
}

export interface FlavorLook {
  readonly base: string;
  /** Lighter tone used for scooper streaks and the highlight of the mini scoop. */
  readonly light: string;
  /** Darker tone used for streaks and the shadow side of the mini scoop. */
  readonly dark: string;
  readonly bits?: ReadonlyArray<FlavorBit>;
  /** Optional ribbon (caramel, coffee cream, amarena syrup…) swirled through the scoop. */
  readonly swirl?: string;
}

const DEFAULT_LOOK: FlavorLook = {
  base: '#e9d7b8',
  light: '#f4e8d0',
  dark: '#cdb88f',
};

const FLAVOR_LOOKS: Readonly<Record<string, FlavorLook>> = Object.freeze({
  pistacchio: {
    // real roasted pistachio gelato: warm olive-cream with richer roasted pistachio ribbons
    base: '#9eac6c',
    light: '#c1cf8e',
    dark: '#768646',
    swirl: '#6d7f38',
    bits: [
      { color: '#6b7d35', count: 80, size: [1.2, 2.8], shape: 'dot' },
      { color: '#cab778', count: 22, size: [2, 3.8], shape: 'chunk' },
      { color: '#4d5d25', count: 30, size: [1.2, 2.4], shape: 'dot' },
    ],
  },
  cioccolato: {
    base: '#61341e',
    light: '#7e492c',
    dark: '#3e1e10',
    swirl: '#2e1409',
    bits: [
      { color: '#2b1309', count: 75, size: [1.5, 3.4], shape: 'dot' },
      { color: '#8f5938', count: 42, size: [1.5, 3], shape: 'dot' },
    ],
  },
  'frutas-vermelhas': {
    base: '#9c2d49',
    light: '#bd506c',
    dark: '#6e1830',
    swirl: '#650f27',
    bits: [
      { color: '#4d0e23', count: 110, size: [1, 2.1], shape: 'dot' },
      { color: '#d8708a', count: 28, size: [2.2, 3.8], shape: 'chunk' },
    ],
  },
  nocciolotto: {
    base: '#bc8d5e',
    light: '#d4a97a',
    dark: '#966940',
    swirl: '#6f4220',
    bits: [
      { color: '#e8cfa6', count: 64, size: [2.5, 4.6], shape: 'chunk' },
      { color: '#6f4321', count: 64, size: [1.5, 3], shape: 'dot' },
    ],
  },
  'cuca-doce-de-leite': {
    // doce de leite is caramel-beige, with a darker ribbon and crumbs of cuca
    base: '#dcb27c',
    light: '#ead0a4',
    dark: '#c08f58',
    swirl: '#9c5a26',
    bits: [{ color: '#eed6a2', count: 30, size: [2.5, 4.5], shape: 'chunk' }],
  },
  'cocco-mango-cioccolato': {
    base: '#f3ece0',
    light: '#fbf6ee',
    dark: '#ddd2c0',
    swirl: '#f2a93b',
    bits: [{ color: '#3a1d10', count: 45, size: [2, 4], shape: 'chunk' }],
  },
  baunilha: {
    base: '#f1e3c2',
    light: '#f8eed8',
    dark: '#d9c69c',
    bits: [{ color: '#3b2a1e', count: 70, size: [0.8, 1.6], shape: 'dot' }],
  },
  'doppio-di-latte': {
    base: '#d9a56a',
    light: '#e6bd8a',
    dark: '#bd8650',
    swirl: '#a8692e',
  },
  'creme-de-la-crema': {
    base: '#f4df9e',
    light: '#fcf2ce',
    dark: '#d6ba70',
    swirl: '#d1973c',
  },
  'milho-doro': {
    base: '#f2d675',
    light: '#f8e59e',
    dark: '#d9b94f',
    bits: [{ color: '#e8bf3a', count: 30, size: [1.5, 3], shape: 'dot' }],
  },
  'brigadeiro-limao-siciliano': {
    base: '#f4f1dc',
    light: '#fbf9ee',
    dark: '#dcd7b5',
    bits: [{ color: '#e8c63a', count: 55, size: [1, 2.5], shape: 'dot' }],
  },
  'fior-di-canella': {
    base: '#e3c9a4',
    light: '#eedbbd',
    dark: '#c7a77d',
    bits: [{ color: '#8a5a35', count: 70, size: [1, 2.4], shape: 'dot' }],
  },
  'pina-colada': {
    base: '#f6e7a8',
    light: '#fbf1c8',
    dark: '#e0cc7c',
    bits: [
      { color: '#e9b93a', count: 25, size: [2.5, 4.5], shape: 'chunk' },
      { color: '#fffaf0', count: 30, size: [1.5, 3], shape: 'chunk' },
    ],
  },
  stracciatella: {
    base: '#f5efe3',
    light: '#fbf8f0',
    dark: '#e0d6c4',
    bits: [{ color: '#2e180d', count: 60, size: [2, 4.5], shape: 'chunk' }],
  },
});

export function getFlavorLook(flavorId: string): FlavorLook {
  return FLAVOR_LOOKS[flavorId] ?? DEFAULT_LOOK;
}

type ToppingKind = 'none' | 'crumbs' | 'sauce' | 'flakes';

interface CatalystLook {
  readonly kind: ToppingKind;
  /** Palette: crumbs/flakes pick randomly from it, sauce uses the first colour. */
  readonly colors: ReadonlyArray<string>;
  /** Amarena gets a cherry on top. */
  readonly cherry?: boolean;
}

const CATALYST_LOOKS: Readonly<Record<string, CatalystLook>> = Object.freeze({
  'farofinha-pistache': { kind: 'crumbs', colors: ['#7f9c3f', '#5e7a2c', '#a9b862', '#94ad55', '#c9b37a', '#8a6a52'] },
  'gianduia-quente': { kind: 'sauce', colors: ['#3a1b10'] },
  'reducao-amarena': { kind: 'sauce', colors: ['#7a1228'], cherry: true },
  'crumble-speculoos': { kind: 'crumbs', colors: ['#b8733e', '#9a5a2a', '#cf9158', '#7d4521'] },
  'flor-de-sal': { kind: 'flakes', colors: ['#fffaf0', '#ece4d6', '#ffffff'] },
  puro: { kind: 'none', colors: [] },
});

export function getCatalystLook(catalystId: string): CatalystLook {
  return CATALYST_LOOKS[catalystId] ?? { kind: 'none', colors: [] };
}
