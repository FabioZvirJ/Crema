import { ArrowRight, ArrowUp } from 'lucide-react';
import { AppLink, type AppRoute } from '@/app/router';
import { DisplayTitle } from '@/components/brand';
import { preloadLab } from '@/features/lab/experience/loadLab';

interface BaseCard {
  readonly num: string;
  readonly label: string;
  readonly title: string;
  readonly note: string;
  readonly tone: 'cream' | 'ochre' | 'terracotta' | 'burgundy';
  readonly to: AppRoute;
}

/** The four grounds of the house, echoing HeroJourney & Montagem to close the scroll cycle. */
const FINAL_BASES: ReadonlyArray<BaseCard> = Object.freeze([
  {
    num: '01',
    label: 'A base',
    title: 'Receita do zero',
    note: 'Sem base pronta: a escola de Brescia em cada equilíbrio.',
    tone: 'cream',
    to: '/sobre',
  },
  {
    num: '02',
    label: 'O ingrediente',
    title: 'Matéria-prima viva',
    note: 'Pastas artesanais, frutas da estação e pequenos lotes diários.',
    tone: 'ochre',
    to: '/sabores',
  },
  {
    num: '03',
    label: 'A casa',
    title: 'Três endereços',
    note: 'Batel, ParkShoppingBarigui e Mueller com o mesmo gelato.',
    tone: 'terracotta',
    to: '/unidades',
  },
  {
    num: '04',
    label: 'O toque final',
    title: 'Sua montagem',
    note: 'Olhe a vitrine em 3D e monte o seu gelato bola por bola.',
    tone: 'burgundy',
    to: '/lab',
  },
]);

/**
 * Closing band correlating the end of the page back to the Home (HeroJourney) and the four
 * chromatic bases of the house before stepping onto the cacos threshold of the Footer.
 */
export function DeVoltaABase() {
  return (
    <section className="fechamento" aria-labelledby="fechamento-title">
      <div className="site-container fechamento-inner">
        <header className="fechamento-head">
          <p className="fechamento-eyebrow">De volta à base · −12 °C</p>
          <DisplayTitle
            id="fechamento-title"
            size="l"
            reveal="none"
            lines={['Tudo começa na casa,', <em key="b">tudo volta para a base.</em>]}
          />
          <p className="fechamento-lead">
            Da calçada de micélio no Batel até a última colherada: quatro fundamentos que guiam
            cada dia no nosso laboratório.
          </p>
        </header>

        <ol className="fechamento-bases">
          {FINAL_BASES.map((base) => (
            <li key={base.num} className={`fechamento-base is-${base.tone}`}>
              <AppLink
                to={base.to}
                className="fechamento-base-link"
                onMouseEnter={base.to === '/lab' ? () => void preloadLab().catch(() => undefined) : undefined}
              >
                <span className="fechamento-base-top">
                  <span className="fechamento-base-num">{base.num}</span>
                  <span className="fechamento-base-label">{base.label}</span>
                </span>
                <strong className="fechamento-base-title">{base.title}</strong>
                <span className="fechamento-base-note">{base.note}</span>
              </AppLink>
            </li>
          ))}
        </ol>

        <div className="fechamento-actions">
          <AppLink
            to="/lab"
            className="fechamento-cta-primary"
            onMouseEnter={() => void preloadLab().catch(() => undefined)}
          >
            <span>ENTRAR NO LABORATÓRIO</span>
            <ArrowRight size={14} aria-hidden="true" />
          </AppLink>
          <AppLink to="/" className="fechamento-cta-back">
            <ArrowUp size={14} aria-hidden="true" />
            <span>VOLTAR À CALÇADA</span>
          </AppLink>
        </div>
      </div>
    </section>
  );
}
