import { useEffect, useRef, type PointerEvent } from 'react';
import { ArrowRight } from 'lucide-react';
import { AppLink } from '@/app/router';
import { DisplayTitle, TintSection, type BrandTint } from '@/components/brand';
import { BrandSeal } from '@/components/visuals/BotanicalVectors';
import { usePrefersReducedMotion } from './hooks';

interface HeroSlide {
  readonly id: string;
  readonly name: string;
  readonly note: string;
  readonly image: string;
  readonly position: string;
  readonly alt: string;
  readonly tint: BrandTint;
}

/**
 * Editorial showcase of real Crema Lab photographs inside the Batel arch window.
 * Zero WebGL on first paint: fast LCP, real appetite appeal, and smooth tint transitions.
 */
const HERO_SLIDES: ReadonlyArray<HeroSlide> = Object.freeze([
  {
    id: 'pistacchio',
    name: "Pistacchio L'Arti",
    note: 'Sorbet de pistache com farofinha artesanal',
    image: '/assets/images/real/gelato-juan.webp',
    position: '50% 56%',
    alt: "Copinho artesanal Crema Lab com Pistacchio L'Arti coberto por farofinha crocante de pistache na mesa amarela do Batel",
    tint: 'pistachio',
  },
]);

/** Painted on the awning, like the lettering on the Batel facade. */
const AWNING_WORDS = [
  'Gelato',
  'Café',
  'Experiências',
  'Felicidade atemporal',
  'Chef Harlen Brandão',
  'Curitiba',
];

function RibbonTrack({ words }: { readonly words: ReadonlyArray<string> }) {
  const run = (
    <>
      {words.map((word) => (
        <span key={word} className="ribbon-item">
          <span>{word}</span>
          <i className="ribbon-star" aria-hidden="true">
            ✱
          </i>
        </span>
      ))}
    </>
  );
  return (
    <div className="ribbon-track">
      <div className="ribbon-run">{run}</div>
      <div className="ribbon-run" aria-hidden="true">
        {run}
      </div>
    </div>
  );
}

export function Hero() {
  const reduced = usePrefersReducedMotion();
  const posterRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const handlePointerMove = (event: PointerEvent<HTMLElement>) => {
    if (reduced || event.pointerType === 'touch') return;
    const el = posterRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const nx = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((event.clientY - rect.top) / rect.height - 0.5) * 2;

    if (rafRef.current !== null) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      el.style.setProperty('--hero-px', nx.toFixed(3));
      el.style.setProperty('--hero-py', ny.toFixed(3));
    });
  };

  const handlePointerLeave = () => {
    const el = posterRef.current;
    if (!el) return;
    el.style.setProperty('--hero-px', '0');
    el.style.setProperty('--hero-py', '0');
  };

  // one photograph, held: a rotating hero dilutes the composition and needs a pause control
  const current = HERO_SLIDES[0]!;

  return (
    <TintSection
      tint={current.tint}
      strength={14}
      id="inicio"
      className="hero"
      aria-labelledby="hero-title"
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      <div ref={posterRef} className="site-container hero-poster">
        <div className="hero-top">
          <p className="hero-eyebrow">Gelato · Café · Experiências — Curitiba</p>

          <div className="hero-showcase-meta">
            <p className="hero-caption">
              <span className="hero-caption-name">{current.name}</span>
              <span className="hero-caption-sep" aria-hidden="true">
                —
              </span>
              <span className="hero-caption-note">{current.note}</span>
            </p>
          </div>
        </div>

        {/* Editorial poster: giant three-line serif interacting in depth with the Batel arch photograph */}
        <div className="hero-composition">
          <DisplayTitle
            as="h1"
            id="hero-title"
            size="xl"
            reveal="load"
            className="hero-title"
            lines={['Gelato é', <em key="pausa">pausa,</em>, 'é vida.']}
          />

          <figure className="hero-arch-stage" aria-hidden="true">
            <div className="hero-arch-frame">
              <div className="hero-arch-window">
                <img
                  src={current.image}
                  alt=""
                  className="hero-arch-photo is-active"
                  style={{ objectPosition: current.position }}
                  loading="eager"
                  fetchPriority="high"
                  decoding="async"
                />
                <div className="hero-arch-vignette" />
                <div className="hero-arch-badge">
                  <span className="hero-arch-badge-temp">−12 °C</span>
                  <span className="hero-arch-badge-dot">·</span>
                  <span>Temperatura de serviço</span>
                </div>
              </div>
            </div>

            <div className="hero-seal-wrap">
              <BrandSeal className="hero-seal" />
            </div>
          </figure>
        </div>

        <div className="hero-foot">
          <p className="hero-lead">
            Gelato artesanal batido todos os dias do zero pela chef Harlen Brandão. A escola vem de
            Brescia, na Itália; o afeto e os ingredientes frescos, da nossa casa em Curitiba.
          </p>
          <div className="hero-actions">
            <AppLink to="/sabores" className="btn-coral">
              <span>CONHEÇA OS SABORES</span>
              <ArrowRight size={13} aria-hidden="true" />
            </AppLink>
            <AppLink to="/lab" className="hero-link">
              Entrar no laboratório
            </AppLink>
          </div>
        </div>
      </div>

      <div className="hero-awning awning" aria-hidden="true">
        <RibbonTrack words={AWNING_WORDS} />
      </div>
    </TintSection>
  );
}
