/**
 * "Encontros": collaborations between Crema Lab and other Curitiba makers.
 *
 * `rascunho` = the page is live but kept out of search engines and the sitemap (see
 * config/routeSeoData.ts) until the partner's official copy and photos are in.
 * The Catherine copy below paraphrases the presentation shown at the launch; replace it with
 * the official text when it arrives, then switch the status to `publicado`.
 */

export type CollabStatus = 'rascunho' | 'publicado';

export interface CollabCulture {
  readonly origin: string;
  readonly craft: string;
  readonly text: string;
}

export interface Collab {
  readonly id: string;
  readonly number: number;
  readonly status: CollabStatus;
  readonly partnerName: string;
  /** How the partner's name is set in the lockup (their logo is used only once we have the file). */
  readonly partnerWordmark: string;
  readonly partnerDescriptor: string;
  readonly kind: string;
  readonly titleLead: string;
  readonly titleEmphasis: string;
  readonly summary: string;
  readonly cultures: readonly [CollabCulture, CollabCulture];
  readonly blendText: ReadonlyArray<string>;
  readonly values: ReadonlyArray<string>;
}

export const COLLABS: ReadonlyArray<Collab> = Object.freeze([
  {
    id: 'catherine-felicidade-atemporal',
    number: 1,
    status: 'rascunho',
    partnerName: 'Catherine Fine Teas',
    partnerWordmark: 'Catherine',
    partnerDescriptor: 'Fine Teas',
    kind: 'Blend de chá',
    titleLead: 'Felicidade',
    titleEmphasis: 'Atemporal',
    summary:
      'A cultura italiana do gelato encontra a cultura inglesa do chá. Com a Catherine Fine Teas, criamos um blend que traduz em infusão a felicidade que a Crema desperta com seu gelato.',
    cultures: [
      {
        origin: 'Itália',
        craft: 'O gelato',
        text: 'A tradição purista do gelato italiano, que inspira a Crema desde a formação da chef Harlen em Brescia: receita do zero, ingrediente de verdade.',
      },
      {
        origin: 'Inglaterra',
        craft: 'O chá',
        text: 'A cultura inglesa do chá, que faz parte da essência da Catherine: o ritual da pausa, a escolha cuidadosa de cada folha e cada blend.',
      },
    ],
    blendText: [
      'As duas casas se encontram pelo cuidado com a origem e com o artesanal.',
      'O blend Felicidade Atemporal leva para a xícara a mesma sensação de uma pausa com gelato: um momento pequeno, feito com atenção, que fica na memória.',
    ],
    values: ['Conhecimento', 'Ingredientes', 'Hospitalidade'],
  },
]);
