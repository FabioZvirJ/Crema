/** The shared layout and palette of the Batel house, in world units (1 ≈ one scoop radius). */
// ---------------------------------------------------------------- layout (world units)
export const PER_ROW = 7;
export const TUB_STEP = 1.14;
export const COUNTER_W = PER_ROW * TUB_STEP + 0.7;
export const BASE_H = 1.05;
export const GLASS_TOP = 2.0;
export const LEDGE_Z = -0.62;
export const CHEF_Z = -1.5;
export const STATION_X = 0;
/** Where the gelatiere stands to serve: beside the cone, so the right hand reaches it. */
export const CHEF_STATION_X = -0.85;
/**
 * The served gelato is a small copy of the 3D gelato of the home page, at the size of a real one
 * next to the tubs: a cone about half as tall as a tub is long, a cup a little wider than a cone's mouth.
 */
export const SERVE_SCALE = 0.15;

export const PALETTE = {
  terracotta: '#b4553c',
  terracottaDark: '#8d3d2b',
  ochre: '#d09a36',
  ochreLight: '#e9c56b',
  burgundy: '#6e2a30',
  cream: '#f1e6d4',
  creamDeep: '#e4d3b8',
  steel: '#c9c4bd',
  skin: '#f1c7a1',
  hair: '#5a3424',
  jacket: '#fbf6ee',
  cheek: '#ec8f7f',
  ink: '#2b1a14',
};

