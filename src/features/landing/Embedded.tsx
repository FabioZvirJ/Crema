import { useRef, type CSSProperties } from 'react';
import { ArrowRight } from 'lucide-react';
import { AppLink } from '@/app/router';
import { DisplayTitle } from '@/components/brand';
import { CremaRippleOverlay } from '@/components/visuals/CremaRippleOverlay';
import { COLLABS } from '@/domain/collabs';
import { EVENT_FORMATS } from '@/domain/content';
import { ContactPage } from '@/features/contact/ContactPage';
import { useReveal } from './hooks';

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

/**
 * Encontros, in one screen: the first collab, the cart that goes to other people's parties (with
 * its three formats) and the coffee on the counter. One way out: the contact form, which opens on
 * the events tab.
 */
export function EncontrosSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const revealed = useReveal(sectionRef, '-8% 0px');
  const first = COLLABS[0];
  return (
    <section
      ref={sectionRef}
      id="encontros"
      className={`encontros ${revealed ? 'is-revealed' : ''}`.trim()}
      aria-labelledby="encontros-title"
    >
      <div className="site-container encontros-inner">
        <div className="encontros-copy" data-reveal>
          <p className="encontros-eyebrow">Encontros e eventos</p>
          <DisplayTitle
            id="encontros-title"
            size="l"
            reveal="inview"
            lines={['Quando a Crema', <em key="e">encontra alguém.</em>]}
          />
          {first ? (
            <p className="encontros-text">
              O primeiro encontro foi com a {first.partnerName}: o blend{' '}
              <strong>
                {first.titleLead} {first.titleEmphasis}
              </strong>
              . Para festas, o gelato vai até você em três formatos.
            </p>
          ) : null}
          <dl className="encontros-formats">
            {EVENT_FORMATS.map((format) => (
              <div key={format.name}>
                <dt>{format.name}</dt>
                <dd>{format.text}</dd>
              </div>
            ))}
          </dl>
          <AppLink to="/contato" className="encontros-cta">
            <span>PEDIR ORÇAMENTO</span>
            <ArrowRight size={13} aria-hidden="true" />
          </AppLink>
        </div>

        <ul className="encontros-cards">
          {ENCOUNTERS.map((item, index) => (
            <li
              key={item.title}
              className="encontros-card"
              data-reveal
              style={{ '--reveal-d': `${100 + index * 100}ms` } as CSSProperties}
            >
              <div className="encontros-card-media">
                <img
                  src={item.image}
                  alt={item.alt}
                  width={item.width}
                  height={item.height}
                  loading="lazy"
                  decoding="async"
                />
                <CremaRippleOverlay src={item.image} />
              </div>
              <h3>{item.title}</h3>
              <p>{item.text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Contato, in one screen: the channels and the form side by side. */
export function ContatoSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const revealed = useReveal(sectionRef, '-8% 0px');
  return (
    <section
      ref={sectionRef}
      id="contato"
      className={`contato ${revealed ? 'is-revealed' : ''}`.trim()}
      aria-labelledby="contato-title"
    >
      <div className="site-container" data-reveal>
        <ContactPage />
      </div>
    </section>
  );
}
