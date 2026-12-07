import type { EventFaqCard, InstagramItem } from './types';

export const INSTAGRAM_FEED: ReadonlyArray<InstagramItem> = Object.freeze([
  {
    id: 'ig-1',
    image: '/assets/images/real/carreto-eventos-1.webp',
    alt: 'Carretino Crema Lab e fachada em micélio desenvolvidos com o Furf Design Studio',
    caption: 'Carretino e arquitetura em micélio no Batel: design e gelato artesanal.',
  },
  {
    id: 'ig-2',
    image: '/assets/images/real/salao-juan.webp',
    alt: 'Ambiente interno da Crema Lab em Curitiba com identidade visual na parede',
    caption: 'Gelato é pausa, é encontro, é vida.',
  },
  {
    id: 'ig-3',
    image: '/assets/images/real/cremalab-outubro.webp',
    alt: 'Copinho artesanal Crema Lab com gelato sazonal de Zucca Caramellata',
    caption: 'Edições sazonais em pequenos lotes no nosso laboratório.',
  },
  {
    id: 'ig-4',
    image: '/assets/images/real/interna-mahani.webp',
    alt: 'Ambiente interno e vitrine de pozzetti italianos da Crema Lab em Curitiba',
    caption: 'Três endereços em Curitiba: Batel, Barigui e Mueller.',
  },
  {
    id: 'ig-5',
    image: '/assets/images/real/cafe-juan.webp',
    alt: 'Café especial com arte na espuma servido na Crema Lab em Curitiba',
    caption: 'Gelato artesanal, cafés especiais e experiências no coração de Curitiba.',
  },
]);

export const EVENT_FORMATS: ReadonlyArray<{ readonly name: string; readonly text: string }> = Object.freeze([
  { name: 'Carretino', text: 'O carrinho desenhado pelo Furf Design Studio, com a nossa equipe servindo.' },
  { name: 'Mobile', text: 'Um formato compacto, para espaços menores.' },
  { name: 'Bancone', text: 'Uma estação para os convidados se servirem.' },
]);

export const EVENT_FAQ_CARDS: ReadonlyArray<EventFaqCard> = Object.freeze([
  {
    id: 'carrinho-eventos',
    title: 'Como funciona o carrinho para eventos?',
    description:
      'Orçamento personalizado com nosso Carretino artesanal, atendimento completo no local, casquinhas e copinhos para celebrações em Curitiba.',
  },
  {
    id: 'encomendas-viagem',
    title: 'Encomendas para viagem e potes térmicos',
    description:
      'Potes térmicos selados de 500g e 1kg, além de edições individuais de 100g com tampa identificada para festas e encontros corporativos.',
  },
  {
    id: 'opcoes-sem-lactose',
    title: 'Opções sem lactose / veganas',
    description:
      'Nossos sorbets autorais de frutas frescas e cacau intenso são 100% livres de laticínios, sem conservantes e feitos todos os dias.',
  },
]);

