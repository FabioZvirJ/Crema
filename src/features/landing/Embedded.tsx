import type { ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import { AppLink } from '@/app/router';
import { DisplayTitle } from '@/components/brand';
import { COLLABS } from '@/domain/collabs';
import { ContactPage } from '@/features/contact/ContactPage';

const ENCOUNTERS = [
  {
    title: 'Na sua festa',
    text: 'O Carretino leva o gelato para casamentos, lançamentos e encontros em Curitiba.',
    image: '/assets/images/real/carreto-eventos-1.webp',
    alt: 'Carretino da Crema Lab, um carrinho de gelato com toldo redondo, diante da casa do Batel',
    width: 1536,
    height: 1024,
  },
  {
    title: 'Na xícara',
    text: 'Café especial da Lucca vira o Caffè della Casa, um sherbet com pouca lactose.',
    image: '/assets/images/real/cafe-juan.webp',
    alt: 'Café com desenho na espuma, visto de cima, servido na Crema Lab',
    width: 800,
    height: 1200,
  },
] as const;

interface EmbeddedProps {
  readonly id: string;
  readonly eyebrow: string;
  readonly title: ReadonlyArray<ReactNode>;
  readonly lead?: string;
  readonly className?: string;
  readonly children: ReactNode;
}

/**
 * Full-width landing section wrapper rendered eagerly so the document height stays 100% stable
 * during fast scrolling (no lazy placeholder jump).
 */
function Embedded({ id, eyebrow, title, lead, className = '', children }: EmbeddedProps) {
  return (
    <section id={id} className={`embedded ${className}`.trim()} aria-labelledby={`${id}-title`}>
      <header className="site-container embedded-head">
        <p className="embedded-eyebrow">{eyebrow}</p>
        <DisplayTitle id={`${id}-title`} size="l" reveal="none" lines={title} />
        {lead ? <p className="embedded-lead">{lead}</p> : null}
      </header>
      <div className="embedded-body">{children}</div>
    </section>
  );
}

/**
 * Encontros, in one screen: who the Crema has made something with, the cart that goes to other
 * people's parties and the coffee on the counter, with an open door for the next one.
 */
export function EncontrosSection() {
  const first = COLLABS[0];
  return (
    <section id="encontros" className="encontros" aria-labelledby="encontros-title">
      <div className="site-container encontros-inner">
        <div className="encontros-copy">
          <p className="encontros-eyebrow">Encontros</p>
          <DisplayTitle
            id="encontros-title"
            size="l"
            reveal="none"
            lines={['Quando a Crema', <em key="e">encontra alguém.</em>]}
          />
          {first ? (
            <p className="encontros-text">
              O primeiro foi com a {first.partnerName}: o blend{' '}
              <strong>
                {first.titleLead} {first.titleEmphasis}
              </strong>
              , que leva para a xícara a pausa de um gelato. O próximo está sendo preparado.
            </p>
          ) : null}
          <AppLink to="/contato" className="encontros-cta">
            <span>PROPOR UM ENCONTRO</span>
            <ArrowRight size={13} aria-hidden="true" />
          </AppLink>
        </div>

        <ul className="encontros-cards">
          {ENCOUNTERS.map((item) => (
            <li key={item.title} className="encontros-card">
              <img
                src={item.image}
                alt={item.alt}
                width={item.width}
                height={item.height}
                loading="lazy"
                decoding="async"
              />
              <h3>{item.title}</h3>
              <p>{item.text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function ContatoSection() {
  return (
    <Embedded
      id="contato"
      eyebrow="Contato"
      title={['Vamos conversar?']}
      lead="Dúvidas, sugestões ou o carrinho da Crema Lab no seu evento."
      className="embedded--contact"
    >
      <ContactPage embedded />
    </Embedded>
  );
}
