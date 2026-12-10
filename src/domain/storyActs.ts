/**
 * "A Montagem": the Home story. Each act adds one layer to the gelato on the sticky stage and
 * tells one chapter of the Crema Lab story. Scrolling back removes the layers again.
 *
 * Title lines use `*word*` for the italic terracotta emphasis.
 */

/** The four grounds of the house: cream, ochre, terracotta and burgundy. */
export type StoryTint = 'cream' | 'ochre' | 'terracotta' | 'burgundy';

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
  /** Short technical tasting notes rendered discreetly on the macro stage. */
  readonly specs?: readonly [string, string, string];
  readonly photo?: StoryPhoto;
  readonly cta?: { readonly label: string; readonly to: '/lab' | '/sabores' | '/sobre' };
}

const VESSEL: StoryVesselId = 'casquinha-artesanal';

export const STORY_ACTS: ReadonlyArray<StoryAct> = Object.freeze([
  {
    id: 'a-base',
    number: 1,
    mark: 'A base',
    titleLines: ['Tudo começa', 'pela *base*.'],
    body: [
      'A casquinha segura o gelato sem roubar a cena: crocante, leve, sem glúten e sem lactose.',
      'É o mesmo princípio de cada receita da casa: balanceada do zero, sem base pronta, com a precisão que a chef trouxe de Brescia.',
    ],
    tint: 'cream',
    scene: { vesselId: VESSEL, catalystId: 'puro', scoops: [] },
    layer: { label: 'Casquinha artesanal' },
    specs: ['−12 °C', 'Massa crocante', 'Sem glúten e lactose'],
    photo: {
      src: '/assets/images/real/pistacchio-creminio.webp',
      alt: 'Casquinha artesanal da Crema Lab com gelato de pistache e borda crocante de granella',
      width: 801,
      height: 1200,
      position: '50% 58%',
    },
    cta: { label: 'A HISTÓRIA DA CASA', to: '/sobre' },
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
    tint: 'ochre',
    scene: { vesselId: VESSEL, catalystId: 'puro', scoops: ['pistacchio'] },
    layer: { label: "Pistacchio L'Arti", flavorId: 'pistacchio' },
    specs: ['−12 °C', 'Sorbet de pistache', 'Pasta pura'],
    photo: {
      src: '/assets/images/real/gelato-juan.webp',
      alt: 'Copinho kraft da Crema Lab com Pistacchio L’Arti coroado com farofinha dourada de pistache',
      width: 801,
      height: 1200,
      position: '50% 42%',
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
    tint: 'terracotta',
    scene: { vesselId: VESSEL, catalystId: 'puro', scoops: ['pistacchio', 'cuca-doce-de-leite'] },
    layer: { label: 'Cuca de doce de leite', flavorId: 'cuca-doce-de-leite' },
    specs: ['−12 °C', 'Fior di latte & doce de leite', 'Farofa doce da casa'],
    photo: {
      src: '/assets/images/real/novos-sabores-2.webp',
      alt: 'Gelato Cuca de Doce de Leite da Crema Lab com fios de doce de leite e farofa dourada',
      width: 1024,
      height: 683,
      position: '50% 44%',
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
    tint: 'ochre',
    scene: {
      vesselId: VESSEL,
      catalystId: 'puro',
      scoops: ['pistacchio', 'cuca-doce-de-leite', 'creme-de-la-crema'],
    },
    layer: { label: 'Creme de la Crema', flavorId: 'creme-de-la-crema' },
    specs: ['−12 °C', 'Batido no dia', 'Textura acetinada'],
    photo: {
      src: '/assets/images/real/novos-sabores-1.webp',
      alt: 'Colherada macro de gelato artesanal direto da cuba com pedaços tostados de castanha',
      width: 1024,
      height: 683,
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
      'No laboratório, você escolhe os sabores olhando a vitrine e vê o seu gelato ser montado, bola por bola.',
    ],
    tint: 'burgundy',
    scene: {
      vesselId: VESSEL,
      catalystId: 'farofinha-pistache',
      scoops: ['pistacchio', 'cuca-doce-de-leite', 'creme-de-la-crema'],
    },
    specs: ['−12 °C', 'Batel · Curitiba', 'Finalizado na hora'],
    photo: {
      src: '/assets/images/real/sobremesa-juan.webp',
      alt: 'Copa da Crema Lab finalizada na hora: chantilly coberto de farofinha e pistache picado, com uma cereja amarena',
      width: 801,
      height: 1201,
      position: '50% 48%',
    },
    layer: { label: 'Farofinha de pistache' },
    cta: { label: 'ENTRAR NO LABORATÓRIO', to: '/lab' },
  },
]);

/** Splits a title line on `*emphasis*` markers: odd segments are emphasized. */
export function splitEmphasis(line: string): ReadonlyArray<{ readonly text: string; readonly em: boolean }> {
  return line
    .split('*')
    .map((text, index) => ({ text, em: index % 2 === 1 }))
    .filter((segment) => segment.text.length > 0);
}
