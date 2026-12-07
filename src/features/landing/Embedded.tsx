import { Suspense, lazy, useRef, type ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import { AppLink } from '@/app/router';
import { DisplayTitle } from '@/components/brand';
import { COLLABS } from '@/domain/collabs';
import { useNearViewport } from './hooks';

const ContactPage = lazy(() =>
  import('@/features/contact/ContactPage').then((m) => ({ default: m.ContactPage }))
);

interface EmbeddedProps {
  readonly id: string;
  readonly eyebrow: string;
  readonly title: ReadonlyArray<ReactNode>;
  readonly lead?: string;
  readonly className?: string;
  readonly children: ReactNode;
}

/**
 * A heavier part of the site (the collabs, the contact form) kept in the page but
 * only loaded once it is a screen away, behind the same kind of heading as every other section.
 */
function Embedded({ id, eyebrow, title, lead, className = '', children }: EmbeddedProps) {
  const ref = useRef<HTMLElement>(null);
  const near = useNearViewport(ref, '60% 0px');
  return (
    <section ref={ref} id={id} className={`embedded ${className}`.trim()} aria-labelledby={`${id}-title`}>
      <header className="site-container embedded-head">
        <p className="embedded-eyebrow">{eyebrow}</p>
        <DisplayTitle id={`${id}-title`} size="l" reveal="none" lines={title} />
        {lead ? <p className="embedded-lead">{lead}</p> : null}
      </header>
      <div className="embedded-body">
        {near ? (
          <Suspense
            fallback={
              <div className="embedded-loading" role="status">
                Carregando…
              </div>
            }
          >
            {children}
          </Suspense>
        ) : (
          <div className="embedded-placeholder" aria-hidden="true" />
        )}
      </div>
    </section>
  );
}

/**
 * Encontros, in one screen: who the Crema has made something with, and an open door for the next one.
 * (The long collab page, with its own slide, cultures and blend, was folded into these lines.)
 */
export function EncontrosSection() {
  const first = COLLABS[0];
  return (
    <section id="encontros" className="encontros" aria-labelledby="encontros-title">
      <div className="site-container encontros-inner">
        <p className="encontros-eyebrow">Encontros</p>
        <DisplayTitle
          id="encontros-title"
          size="xl"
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
