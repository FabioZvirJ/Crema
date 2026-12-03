/**
 * "A Montagem": the Home story. Each act adds one layer to the gelato on the sticky stage and
 * tells one chapter of the Crema Lab story. Scrolling back removes the layers again.
 *
 * Title lines use `*word*` for the italic terracotta emphasis.
 */

export type StoryTint = 'cream' | 'pistachio' | 'caramel' | 'terracotta' | 'burgundy';

export type StoryVesselId = 'casquinha-artesanal' | 'casquinha-premium' | 'copinho-lab' | 'pote-termico';
export type StoryToppingId = 'puro' | 'farofinha-pistache';

export interface StoryScene {
  readonly vesselId: StoryVesselId;
  readonly catalystId: StoryToppingId;
  /** Flavor ids from FLAVORS_CATALOG, bottom to top. */
  readonly scoops: ReadonlyArray<string>;
}

export interface StoryPhoto {
  readonly src: string;
  readonly alt: string;
  readonly width: number;
  readonly height: number;
  readonly position?: string;
}

export interface StoryAct {
  readonly id: string;
  readonly number: number;
  readonly mark: string;
  readonly titleLines: ReadonlyArray<string>;
  readonly body: ReadonlyArray<string>;
  readonly tint: StoryTint;
  readonly scene: StoryScene;
  /** The layer this act adds, as listed on the assembly ticket. */
  readonly layer: { readonly label: string; readonly flavorId?: string };
  readonly photo?: StoryPhoto;
  readonly cta?: { readonly label: string; readonly to: '/lab' | '/sabores' | '/sobre' };
}

const VESSEL: StoryVesselId = 'casquinha-artesanal';

export const STORY_ACTS: ReadonlyArray<StoryAct> = Object.freeze([
  {
    id: 'a-base',
    number: 1,
    mark: 'A base',
    titleLines: ['Da economia', 'ao *laboratório*.'],
    body: [
      'Toda montagem começa pela base. A da Crema é uma escolha: a economista Harlen Brandão trocou os números pela alquimia dos sabores e foi aprender o gelato purista em Brescia, no norte da Itália.',
      'De lá trouxe o rigor de formular cada receita do zero, sem bases prontas, e a casquinha artesanal que segura tudo o que vem a seguir.',
    ],
    tint: 'cream',
    scene: { vesselId: VESSEL, catalystId: 'puro', scoops: [] },
    layer: { label: 'Casquinha artesanal' },
    photo: {
      src: '/assets/images/real/interna-mahani.webp',
      alt: 'Interior da Crema Lab, com o arco de vidro e a vitrine de gelatos',
      width: 801,
      height: 1200,
      position: '50% 60%',
    },
    cta: { label: 'NOSSA TRAJETÓRIA', to: '/sobre' },
  },
  {
    id: 'ingredientes-reais',
    number: 2,
    mark: 'Ingredientes reais',
    titleLines: ['Pistache de verdade,', 'sem *atalhos*.'],
    body: [
      'Nada de gorduras hidrogenadas ou aromatizantes sintéticos: cada sabor nasce da matéria-prima viva.',
      "A primeira bola é o Pistacchio L'Arti, sorbet de pistache com farofinha de pistache, um dos clássicos fixos da vitrine.",
    ],
    tint: 'pistachio',
    scene: { vesselId: VESSEL, catalystId: 'puro', scoops: ['pistacchio'] },
    layer: { label: "Pistacchio L'Arti", flavorId: 'pistacchio' },
    photo: {
      src: '/assets/images/real/gelato-juan.webp',
      alt: 'Copinho de gelato de Pistacchio com crocante de pistache',
      width: 801,
      height: 1200,
      position: '50% 58%',
    },
  },
  {
    id: 'alma-brasileira',
    number: 3,
    mark: 'Alma brasileira',
    titleLines: ['Técnica italiana,', 'sotaque *curitibano*.'],
    body: [
      'A cuca, clássica das padarias de Curitiba, virou gelato: fior di latte com fios de doce de leite mineiro e farofa doce artesanal.',
      'É assim que a casa cria: a escola italiana na técnica, os afetos brasileiros no sabor.',
    ],
    tint: 'caramel',
    scene: { vesselId: VESSEL, catalystId: 'puro', scoops: ['pistacchio', 'cuca-doce-de-leite'] },
    layer: { label: 'Cuca de doce de leite', flavorId: 'cuca-doce-de-leite' },
    photo: {
      src: '/assets/images/real/novos-sabores-2.webp',
      alt: 'Copinho de gelato cremoso com farofinha crocante',
      width: 1024,
      height: 683,
      position: '50% 50%',
    },
  },
  {
    id: 'pequenos-lotes',
    number: 4,
    mark: 'Pequenos lotes',
    titleLines: ['Feito todo dia,', 'em *pequenos* lotes.'],
    body: [
      'Nos três endereços, a produção é diária: gelatos autorais, sorbets veganos e edições sazonais que duram enquanto dura a fruta.',
      'A terceira bola é o Creme de la Crema, a receita genuína italiana de crema que dá nome à casa.',
    ],
    tint: 'terracotta',
    scene: {
      vesselId: VESSEL,
      catalystId: 'puro',
      scoops: ['pistacchio', 'cuca-doce-de-leite', 'creme-de-la-crema'],
    },
    layer: { label: 'Creme de la Crema', flavorId: 'creme-de-la-crema' },
    photo: {
      src: '/assets/images/real/cremalab-outubro.webp',
      alt: 'Copinho artesanal Crema Lab com gelato sazonal de Zucca Caramellata',
      width: 1024,
      height: 1536,
      position: '50% 45%',
    },
  },
  {
    id: 'o-toque-final',
    number: 5,
    mark: 'O toque final',
    titleLines: ['Agora é a', '*sua* vez.'],
    body: [
      'Uma chuva de farofinha de pistache fecha a receita.',
      'No Lab 3D você escolhe a casquinha, combina até três sabores e leva a ficha técnica da sua criação para o balcão.',
    ],
    tint: 'burgundy',
    scene: {
      vesselId: VESSEL,
      catalystId: 'farofinha-pistache',
      scoops: ['pistacchio', 'cuca-doce-de-leite', 'creme-de-la-crema'],
    },
    layer: { label: 'Farofinha de pistache' },
    cta: { label: 'MONTAR O MEU NO LAB 3D', to: '/lab' },
  },
]);

/** Splits a title line on `*emphasis*` markers: odd segments are emphasized. */
export function splitEmphasis(line: string): ReadonlyArray<{ readonly text: string; readonly em: boolean }> {
  return line
    .split('*')
    .map((text, index) => ({ text, em: index % 2 === 1 }))
    .filter((segment) => segment.text.length > 0);
}
