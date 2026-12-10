export type SeoAppRoute =
  | '/'
  | '/sabores'
  | '/lab'
  | '/unidades'
  | '/contato'
  | '/sobre'
  | '/collabs';

export interface RouteSeoMetadata {
  readonly title: string;
  readonly description: string;
  readonly keywords: string;
  readonly ogTitle: string;
  readonly ogDescription: string;
  /** Overrides the default robots directive (e.g. `noindex` for a page still in draft). */
  readonly robots?: string;
}

export const DEFAULT_ROBOTS =
  'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';

/** Encontros still waiting for the partner's official copy stay out of search engines. */
export const DRAFT_ROBOTS = 'noindex, follow';

export const DEFAULT_SITE_URL = 'https://cremalab.com.br';

/**
 * The site is one page plus the Lab: /sobre, /sabores and the other section routes only scroll the
 * home, so they all name the home as the original (two URLs, not seven copies of one page).
 */
export function canonicalPathFor(route: SeoAppRoute): '/' | '/lab' {
  return route === '/lab' ? '/lab' : '/';
}

export const ROUTE_SEO: Readonly<Record<SeoAppRoute, RouteSeoMetadata>> = Object.freeze({
  '/': {
    title: 'crema lab | Gelato Artesanal, Café & Experiências em Curitiba',
    description:
      'Gelateria artesanal em Curitiba com tradição italiana e alma brasileira. Gelatos em pequenos lotes, sorbets e cafés especiais no Batel, ParkShoppingBarigui e Shopping Mueller.',
    keywords:
      'gelato artesanal curitiba, gelateria curitiba, crema lab, sorvete artesanal batel, gelato italiano curitiba, cafe especial curitiba',
    ogTitle: 'crema lab — Gelato Artesanal & Café em Curitiba',
    ogDescription:
      'Tradição italiana com alma brasileira. Conheça nossos gelatos feitos em pequenos lotes no Batel, ParkShoppingBarigui e Shopping Mueller.',
  },
  '/sabores': {
    title: 'Nossos Sabores de Gelato | crema lab Curitiba',
    description:
      'Explore os sabores autorais da Crema Lab em Curitiba: gelatos à base de leite, sorbets veganos de frutas frescas, edições especiais do laboratório e cafés.',
    keywords:
      'sabores de gelato curitiba, pistacchio gelato, sorbet vegano curitiba, cardapio crema lab, gelato de doce de leite',
    ogTitle: 'Nossos Sabores | crema lab Curitiba',
    ogDescription:
      'Gelatos autorais feitos todos os dias em pequenos lotes, sorbets sem laticínios e cafés especiais em Curitiba.',
  },
  '/lab': {
    title: 'Laboratório de Criação de Gelato | crema lab Curitiba',
    description:
      'Monte seu gelato no balcão 3D da Crema Lab: escolha o potinho ou a casquinha, pegue os sabores nas cubas da vitrine e peça pelo WhatsApp.',
    keywords:
      'montar gelato curitiba, laboratorio de gelato, casquinha artesanal curitiba, crema lab experiencia',
    ogTitle: 'Laboratório de Criação | crema lab',
    ogDescription:
      'Escolha o potinho ou a casquinha e os sabores direto das cubas, no balcão 3D da Crema Lab.',
  },
  '/unidades': {
    title: 'Nossas Lojas em Curitiba | Batel, Barigui e Mueller — crema lab',
    description:
      'Visite a Crema Lab em Curitiba: loja de rua pet friendly no Batel, ParkShoppingBarigui (Piso L3) e Shopping Mueller (Piso L2). Veja endereços, horários e mapa.',
    keywords:
      'crema lab batel, crema lab barigui, crema lab shopping mueller, gelateria batel curitiba, horario crema lab',
    ogTitle: 'Unidades em Curitiba | crema lab',
    ogDescription:
      'Encontre a Crema Lab no Batel, ParkShoppingBarigui e Shopping Mueller. Horários de funcionamento e mapa interativo.',
  },
  '/contato': {
    title: 'Eventos, Carrinho de Gelato & Contato | crema lab Curitiba',
    description:
      'Leve o carrinho de gelato artesanal da Crema Lab para casamentos, festas e eventos corporativos em Curitiba, ou envie sua mensagem para nossa equipe.',
    keywords:
      'carrinho de gelato para eventos curitiba, gelato casamento curitiba, eventos corporativos curitiba, contato crema lab',
    ogTitle: 'Eventos & Contato | crema lab Curitiba',
    ogDescription:
      'Carrinho de gelato artesanal e potes de 100g personalizados para casamentos e eventos em Curitiba.',
  },
  '/sobre': {
    title: 'Nossa História & Chef Harlen Brandão | crema lab Curitiba',
    description:
      'Conheça a história da Crema Lab, a jornada italiana da chef gelatière Harlen Brandão e nossa filosofia artesanal com ingredientes naturais e zero conservantes.',
    keywords:
      'harlen brandao crema lab, historia crema lab, gelateria artesanal curitiba, mestre gelatiere curitiba',
    ogTitle: 'Sobre a crema lab — História & Filosofia',
    ogDescription:
      'Da formação em San Marino e Brescia às casas de Curitiba: conheça a filosofia artesanal da Crema Lab.',
  },
  '/collabs': {
    title: 'Encontros: crema lab & Catherine Fine Teas | crema lab Curitiba',
    description:
      'Felicidade Atemporal: o encontro entre a cultura italiana do gelato da Crema Lab e a cultura inglesa do chá da Catherine Fine Teas, em Curitiba.',
    keywords:
      'crema lab catherine fine teas, felicidade atemporal, blend de cha curitiba, gelato e cha, collab crema lab',
    ogTitle: 'crema lab & Catherine — Felicidade Atemporal',
    ogDescription:
      'O gelato italiano encontra o chá inglês: conheça o blend Felicidade Atemporal, criado pela Crema Lab com a Catherine Fine Teas.',
    // Draft until the official copy and photos arrive (see domain/collabs.ts).
    robots: DRAFT_ROBOTS,
  },
});
