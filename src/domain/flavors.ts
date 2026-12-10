import type { FlavorCategory, FlavorItem } from './types';

export interface FlavorCategoryOption {
  readonly id: FlavorCategory;
  readonly label: string;
  readonly sublabel?: string;
}

export const FLAVOR_CATEGORIES: ReadonlyArray<FlavorCategoryOption> = Object.freeze([
  { id: 'todos', label: 'TODOS' },
  { id: 'gelatos', label: 'GELATOS', sublabel: '(Básicos de Leite)' },
  { id: 'sorbets', label: 'SORBETS', sublabel: '(Sem Laticínios)' },
  { id: 'especiais', label: 'ESPECIAIS DO LAB' },
]);

/**
 * Flavors from the Crema Lab menu as published in local press (Curitiba Honesta,
 * Curitidoce, Topview, Sabores de Curitiba, CBN Curitiba, Curitiba em Destaque),
 * matched to the flavors on the 99Food delivery menu (checked 15/11/2026).
 * `onMenu` is false for the ones the app lists as unavailable right now.
 */
export const FLAVORS_CATALOG: ReadonlyArray<FlavorItem> = Object.freeze([
  {
    id: 'pistacchio',
    onMenu: true,
    name: "PISTACCHIO L'ARTI",
    description: 'Sorbet de pistache servido com farofinha de pistache.',
    ingredientsText: 'Ingredientes: pistache, farofinha de pistache',
    category: 'sorbets',
    secondaryCategories: ['especiais'],
    image: '/assets/images/real/pistacchio-creminio.webp',
    imagePosition: '50% 34%',
    scoopImage: '/assets/images/flavors/pistacchio.webp',
    motif: 'pistachio',
    featuredOnHome: true,
    dietaryBadges: ['Clássico Fixo', 'Com Farofinha'],
    pairingNote: 'Combina com um espresso ou com a casquinha artesanal.',
    story:
      'Um dos clássicos fixos da vitrine. No Batel é um sorbet de pistache com farofinha de pistache; no ParkShoppingBarigui ganha uma versão exclusiva com chocolate branco e laranja.',
  },
  {
    id: 'cioccolato',
    onMenu: true,
    name: 'CIOCCOLATUDO',
    description: 'Gelato de cacau de origem, intenso e cremoso.',
    ingredientsText: 'Ingredientes: chocolate',
    category: 'gelatos',
    secondaryCategories: ['sorbets'],
    image: '/assets/images/vitrine/cuba-cioccolato.webp',
    imagePosition: '50% 50%',
    scoopImage: '/assets/images/flavors/cioccolato.webp',
    motif: 'cacao',
    featuredOnHome: false,
    dietaryBadges: ['Clássico Fixo'],
    pairingNote: 'Ótimo com Nocciolotto ou com Frutas Vermelhas.',
    story:
      'Um dos três clássicos fixos da vitrine, ao lado do pistache e das frutas vermelhas. Também vira frappè, com calda de chocolate.',
  },
  {
    id: 'frutas-vermelhas',
    onMenu: true,
    name: 'ROSSO FRAPONE',
    description: 'Sorbet de morango e framboesa.',
    ingredientsText: 'Ingredientes: morango, framboesa',
    category: 'sorbets',
    image: '/assets/images/vitrine/cuba-frutas-vermelhas.webp',
    scoopImage: '/assets/images/flavors/frutas-vermelhas.webp',
    motif: 'berries',
    featuredOnHome: false,
    dietaryBadges: ['Clássico Fixo', 'Sorbet'],
    pairingNote: 'Contraste clássico com Fior di Latte ou Cioccolato.',
    story:
      'Um dos clássicos fixos da vitrine. Também pode ser pedido em frappè (Rosso), com calda de cereja silvestre.',
  },
  {
    id: 'nocciolotto',
    onMenu: true,
    name: 'NOCCIOLOTTO',
    description: 'Gelato de avelã com pasta artesanal e pedaços crocantes.',
    ingredientsText: 'Ingredientes: pasta de avelã, creme de avelã, pedaços de avelã',
    category: 'gelatos',
    secondaryCategories: ['especiais'],
    image: '/assets/images/real/novos-sabores-1.webp',
    imagePosition: '50% 44%',
    scoopImage: '/assets/images/flavors/nocciolotto.webp',
    motif: 'cacao',
    featuredOnHome: true,
    dietaryBadges: ['Sazonal', 'Clássico da Casa'],
    pairingNote: 'Combina com Cioccolato ou com um café especial.',
    story:
      'Um clássico da casa que volta a cada temporada: pasta artesanal de avelã, creme de avelã e pedaços crocantes da castanha.',
  },
  {
    id: 'cuca-doce-de-leite',
    onMenu: true,
    name: 'CUCA DE DOCE DE LEITE',
    description: 'Base de fior di latte com fios de doce de leite mineiro e farofa doce.',
    ingredientsText: 'Ingredientes: fior di latte, doce de leite mineiro, farofa doce artesanal',
    category: 'especiais',
    secondaryCategories: ['gelatos'],
    image: '/assets/images/real/novos-sabores-2.webp',
    imagePosition: '50% 42%',
    scoopImage: '/assets/images/flavors/cuca-doce-de-leite.webp',
    motif: 'caramel',
    featuredOnHome: true,
    dietaryBadges: ['Inovação', 'Receita Autoral'],
    pairingNote: 'Vai bem com um café coado.',
    story:
      'Inspirado na cuca: fior di latte com generosos fios de doce de leite no estilo mineiro e farofa doce artesanal, lançado na seleção de inverno.',
  },
  {
    id: 'cocco-mango-cioccolato',
    onMenu: true,
    name: 'COCCO, MANGO I CIOCCOLATO',
    description: 'Gelato de coco mesclado com manga e chocolate.',
    ingredientsText: 'Ingredientes: coco, manga, chocolate',
    category: 'gelatos',
    secondaryCategories: ['especiais'],
    image: '/assets/images/vitrine/cuba-cocco-mango-cioccolato.webp',
    placeholderTone: ['#fbf5e8', '#e6a532'],
    motif: 'lemon',
    featuredOnHome: false,
    dietaryBadges: ['Gelato', 'Mesclado'],
    pairingNote: 'Peça no pote de 700 ml (2 sabores) ou de 1 litro (3 sabores).',
    story: 'Combinação tropical batida no laboratório: base cremosa de coco fresco atravessada por redução de manga madura e fios de chocolate intenso.',
  },
  {
    id: 'baunilha',
    onMenu: true,
    name: 'BAUNILHA',
    description: 'Gelato de baunilha pura.',
    ingredientsText: 'Ingredientes: baunilha',
    category: 'gelatos',
    image: '/assets/images/vitrine/cuba-baunilha.webp',
    placeholderTone: ['#faf1dc', '#dcc190'],
    motif: 'caramel',
    featuredOnHome: false,
    dietaryBadges: ['Gelato', 'Clássico'],
    pairingNote: 'Peça no pote de 700 ml (2 sabores) ou de 1 litro (3 sabores).',
    story: 'Receita clássica de leite fresco e creme infundidos com baunilha pura, textura aveludada e final limpo.',
  },
  {
    id: 'doppio-di-latte',
    onMenu: true,
    name: 'DOPPIO DI LATTE 2.0',
    description: 'Gelato de doce de leite mineiro.',
    ingredientsText: 'Ingredientes: doce de leite mineiro',
    category: 'gelatos',
    image: '/assets/images/vitrine/cuba-doppio-di-latte.webp',
    placeholderTone: ['#de9f61', '#9a5622'],
    motif: 'caramel',
    featuredOnHome: false,
    dietaryBadges: ['Gelato'],
    pairingNote: 'Peça no pote de 700 ml (2 sabores) ou de 1 litro (3 sabores).',
    story: 'Dupla presença de doce de leite mineiro cozido lentamente, equilibrando dulçor caramelizado e baixa temperatura de serviço.',
  },
  {
    id: 'creme-de-la-crema',
    onMenu: true,
    name: 'CREME DE LA CREMA',
    description: 'Receita genuína italiana de crema.',
    ingredientsText: 'Ingredientes: receita italiana de crema',
    category: 'gelatos',
    secondaryCategories: ['especiais'],
    image: '/assets/images/vitrine/cuba-creme-de-la-crema.webp',
    placeholderTone: ['#fae7b4', '#d8ab56'],
    motif: 'caramel',
    featuredOnHome: false,
    dietaryBadges: ['Gelato', 'Receita Italiana'],
    pairingNote: 'Peça no pote de 700 ml (2 sabores) ou de 1 litro (3 sabores).',
    story: 'Homenagem à crema pasticcera das gelaterias tradicionais do norte da Itália: gemas selecionadas, leite integral e notas sutis de casca cítrica.',
  },
  {
    id: 'milho-doro',
    onMenu: false,
    name: "MILHO D'ORO",
    description: 'Gelato de milho.',
    ingredientsText: 'Ingredientes: milho',
    category: 'gelatos',
    secondaryCategories: ['especiais'],
    image: '/assets/images/vitrine/cuba-milho-doro.webp',
    placeholderTone: ['#f7df8a', '#cfa43b'],
    motif: 'lemon',
    featuredOnHome: false,
    dietaryBadges: ['Gelato'],
    pairingNote: 'Peça no pote de 700 ml (2 sabores) ou de 1 litro (3 sabores).',
    story: 'Memória de cozinha brasileira feita com técnica italiana: milho verde fresco cozido até virar creme aveludado.',
  },
  {
    id: 'brigadeiro-limao-siciliano',
    onMenu: false,
    name: 'BRIGADEIRO DE LIMÃO SICILIANO',
    description: 'Brigadeiro refrescante e cítrico de limão siciliano.',
    ingredientsText: 'Ingredientes: limão siciliano',
    category: 'especiais',
    secondaryCategories: ['gelatos'],
    image: '/assets/images/vitrine/cuba-brigadeiro-limao-siciliano.webp',
    placeholderTone: ['#f5f0bd', '#c7c259'],
    motif: 'lemon',
    featuredOnHome: false,
    dietaryBadges: ['Especial'],
    pairingNote: 'Peça no pote de 700 ml (2 sabores) ou de 1 litro (3 sabores).',
    story: 'Encontro entre a cremosidade densa do brigadeiro branco artesanal e a acidez perfumada das raspas de limão siciliano.',
  },
  {
    id: 'fior-di-canella',
    onMenu: false,
    name: 'FIOR DI CANELLA',
    description: 'Gelato fior di latte (à base de leite) com canela.',
    ingredientsText: 'Ingredientes: fior di latte, canela',
    category: 'gelatos',
    image: '/assets/images/vitrine/cuba-fior-di-canella.webp',
    placeholderTone: ['#f3e5cf', '#b98252'],
    motif: 'caramel',
    featuredOnHome: false,
    dietaryBadges: ['Gelato'],
    pairingNote: 'Peça no pote de 700 ml (2 sabores) ou de 1 litro (3 sabores).',
    story: 'Base pura de fior di latte batida com infusão quente de canela em rama, pensada para os dias frios de Curitiba.',
  },
  {
    id: 'pina-colada',
    onMenu: false,
    name: 'PIÑA COLADA',
    description: 'Sorbet de abacaxi e leite de coco.',
    ingredientsText: 'Ingredientes: abacaxi, leite de coco',
    category: 'sorbets',
    image: '/assets/images/vitrine/cuba-pina-colada.webp',
    placeholderTone: ['#fbf3c9', '#dfc468'],
    motif: 'lemon',
    featuredOnHome: false,
    dietaryBadges: ['Sorbet'],
    pairingNote: 'Peça no pote de 700 ml (2 sabores) ou de 1 litro (3 sabores).',
    story: 'Sorbet sem laticínios que une a acidez suculenta do abacaxi maduro à maciez natural do leite de coco.',
  },
  {
    id: 'stracciatella',
    onMenu: false,
    name: 'STRACCIATELLA',
    description: 'Gelato fior di latte com pedaços de chocolate.',
    ingredientsText: 'Ingredientes: fior di latte, chocolate',
    category: 'gelatos',
    image: '/assets/images/vitrine/cuba-stracciatella.webp',
    placeholderTone: ['#fbf7ef', '#d8cbb7'],
    motif: 'cacao',
    featuredOnHome: false,
    dietaryBadges: ['Gelato', 'Clássico'],
    pairingNote: 'Peça no pote de 700 ml (2 sabores) ou de 1 litro (3 sabores).',
    story: 'Clássico nascido na Lombardia: fios de chocolate amargo derretido que se quebram em lascas finas ao tocar o fior di latte gelado.',
  },
  // launched with the Shopping Mueller house (Oct 2026: Curitiba em Destaque, eDairy News)
  {
    id: 'acerola-lemongrass',
    onMenu: true,
    name: 'ACEROLA AL LEMONGRASS',
    description: 'Sorbet de acerola com capim-limão, sem lactose e sem açúcar refinado.',
    ingredientsText: 'Ingredientes: acerola, capim-limão',
    category: 'sorbets',
    secondaryCategories: ['especiais'],
    scoopImage: '/assets/images/flavors/acerola-lemongrass.webp',
    placeholderTone: ['#f6dcd8', '#b8323f'],
    motif: 'berries',
    featuredOnHome: false,
    dietaryBadges: ['Primavera', 'Sem Lactose'],
    pairingNote: 'Refrescante sozinho ou ao lado de um gelato de leite.',
    story:
      'Um dos sabores de primavera que chegaram com a casa do Shopping Mueller: sorbet fresco e perfumado, sem lactose e sem açúcar refinado.',
  },
  {
    id: 'caffe-della-casa',
    onMenu: true,
    name: 'CAFFÈ DELLA CASA',
    description: 'Sherbet de café especial, de baixa lactose.',
    ingredientsText: 'Ingredientes: café especial da Lucca Cafés Especiais',
    category: 'cafes',
    secondaryCategories: ['especiais'],
    scoopImage: '/assets/images/flavors/caffe-della-casa.webp',
    placeholderTone: ['#efe2cf', '#8a5a36'],
    motif: 'caramel',
    featuredOnHome: false,
    dietaryBadges: ['Novo', 'Baixa Lactose'],
    pairingNote: 'Para quem toma o gelato como quem toma um espresso.',
    story:
      'O café da Lucca Cafés Especiais vira sherbet, com pouca lactose: lançado junto com a casa do Shopping Mueller.',
  },
]);

/**
 * The flavors with a photographed tub (`public/assets/images/vitrine/cuba-<id>`), in their order on
 * the counter: two rows of 7, back row first. Pale and coloured tubs alternate along each row and
 * between the rows, so no two creams sit side by side.
 */
export const TUB_PHOTO_IDS: ReadonlyArray<string> = Object.freeze([
  // back row
  'pistacchio',
  'baunilha',
  'cioccolato',
  'milho-doro',
  'frutas-vermelhas',
  'stracciatella',
  'nocciolotto',
  // front row
  'creme-de-la-crema',
  'cuca-doce-de-leite',
  'brigadeiro-limao-siciliano',
  'doppio-di-latte',
  'pina-colada',
  'fior-di-canella',
  'cocco-mango-cioccolato',
]);

/**
 * The 14 tubs of the vitrine, as the 3D counters of the home and the Lab show them (the layout holds
 * exactly two rows of 7). The carta can be longer: newer flavors wait for their tub photograph.
 */
export const VITRINE_FLAVORS: ReadonlyArray<FlavorItem> = Object.freeze(
  TUB_PHOTO_IDS.map((id) => FLAVORS_CATALOG.find((flavor) => flavor.id === id)).filter(
    (flavor): flavor is FlavorItem => Boolean(flavor)
  )
);

/** Flavors that can be ordered right now (the order form never lists unavailable ones). */
export const ORDERABLE_FLAVORS: ReadonlyArray<FlavorItem> = Object.freeze(
  FLAVORS_CATALOG.filter((flavor) => flavor.onMenu)
);
