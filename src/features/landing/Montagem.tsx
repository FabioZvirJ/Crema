import { isWarming } from '@/app/warmup';
import { useRef, useState } from 'react';
import { CremaShaderCanvas, type CremaPhoto } from './CremaShaderCanvas';
import { ArrowRight, Plus } from 'lucide-react';
import { AppLink } from '@/app/router';
import { ChapterMark, DisplayTitle, TintSection } from '@/components/brand';
import { FLAVORS_CATALOG } from '@/domain/flavors';
import { STORY_ACTS, splitEmphasis } from '@/domain/storyActs';
import type { FlavorItem } from '@/domain/types';
import { useNearViewport, useScrollProgress } from './hooks';

function Emphasis({ line }: { readonly line: string }) {
  return (
    <>
      {splitEmphasis(line).map((segment, index) =>
        segment.em ? <em key={index}>{segment.text}</em> : <span key={index}>{segment.text}</span>
      )}
    </>
  );
}

const CRUMB_SPECS = [
  { x: '18%', delay: '0s', dur: '3.8s', size: '6px', hue: 'pistachio' },
  { x: '31%', delay: '0.6s', dur: '3.2s', size: '5px', hue: 'gold' },
  { x: '46%', delay: '0.2s', dur: '4.1s', size: '7px', hue: 'pistachio' },
  { x: '59%', delay: '0.9s', dur: '3.4s', size: '4.5px', hue: 'gold' },
  { x: '72%', delay: '0.4s', dur: '3.9s', size: '6px', hue: 'pistachio' },
  { x: '84%', delay: '1.1s', dur: '3.5s', size: '5px', hue: 'gold' },
  { x: '24%', delay: '1.5s', dur: '3.6s', size: '4px', hue: 'gold' },
  { x: '54%', delay: '1.8s', dur: '3.3s', size: '5.5px', hue: 'pistachio' },
  { x: '67%', delay: '1.3s', dur: '4.0s', size: '4.5px', hue: 'pistachio' },
] as const;

/** The photographs the shader melts into one another, in chapter order. */
const SHADER_PHOTOS: ReadonlyArray<CremaPhoto> = STORY_ACTS.flatMap((item) =>
  item.photo ? [{ src: item.photo.src, position: item.photo.position }] : []
);

/** Extra scroll, in chapters, that the last chapter is held before the stage lets go (see .montagem). */
const HOLD = 0.4;

/**
 * "Um gelato, é simples": a pinned arch window where one authentic photograph per chapter melts into
 * the next (a WebGL shader over the <img> stack) while the five chapters go by.
 */
export function Montagem({ onSelectFlavor }: { readonly onSelectFlavor: (flavor: FlavorItem) => void }) {
  const sectionRef = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);
  const count = STORY_ACTS.length;
  const inView = useNearViewport(sectionRef, '-14% 0px');
  const near = useNearViewport(sectionRef, '60% 0px');
  // during the opening's warm-up the shader is prepared right away, not on the way down
  const [early] = useState(isWarming);

  useScrollProgress(sectionRef, (p) => {
    // the scroll runs HOLD chapters longer than the story: the last chapter is held on screen
    const through = Math.min(1, (p * (count + HOLD)) / count);
    sectionRef.current?.style.setProperty('--progress', through.toFixed(4));
    setActive(Math.min(count - 1, Math.floor(through * count)));
  });

  const jumpToAct = (index: number) => {
    const el = sectionRef.current;
    if (!el) {
      setActive(index);
      return;
    }
    const span = el.offsetHeight - window.innerHeight;
    if (span <= 0) {
      setActive(index);
      return;
    }
    const sectionTop = el.getBoundingClientRect().top + window.scrollY;
    const targetThrough = (index + 0.32) / count;
    const targetP = Math.min(1, Math.max(0, (targetThrough * count) / (count + HOLD)));
    window.scrollTo({ top: sectionTop + targetP * span, behavior: 'smooth' });
  };

  const act = STORY_ACTS[active] ?? STORY_ACTS[0]!;
  const isFinalAct = active === count - 1;
  const flavor = act.layer.flavorId
    ? FLAVORS_CATALOG.find((item) => item.id === act.layer.flavorId)
    : undefined;

  return (
    <TintSection
      ref={sectionRef}
      id="historia"
      tint={act.tint}
      strength={act.tint === 'burgundy' ? 92 : 30}
      className={`montagem ${act.tint === 'burgundy' ? 'is-dark' : ''} ${inView ? 'is-inview' : ''}`.trim()}
      style={{ '--acts': count, '--hold': HOLD } as React.CSSProperties}
      aria-labelledby="montagem-title"
    >
      <div className="montagem-sticky">
        <div className="site-container montagem-grid">
          <div className="montagem-copy">
            <p className="montagem-eyebrow">Camada por camada</p>
            <DisplayTitle
              id="montagem-title"
              size="m"
              reveal="inview"
              lines={['Um gelato,', <em key="s">é simples.</em>]}
            />

            <ol className="montagem-list">
              {STORY_ACTS.map((item, index) => (
                <li
                  key={item.id}
                  className={`montagem-item ${index === active ? 'is-active' : ''} ${index < active ? 'is-done' : ''}`}
                >
                  <button
                    type="button"
                    className="montagem-item-trigger"
                    aria-expanded={index === active}
                    onClick={() => jumpToAct(index)}
                  >
                    <span className="montagem-num">{String(index + 1).padStart(2, '0')}</span>
                    <span className="montagem-item-title">
                      <ChapterMark number={item.number} label={item.mark} className="sr-only" />
                      <span aria-hidden="true">{item.layer.label}</span>
                    </span>
                  </button>
                  <div className="montagem-item-body">
                    <div className="montagem-item-text">
                      <div className="montagem-item-text-inner">
                        <p className="montagem-item-headline">
                          {item.titleLines.map((line) => (
                            <span key={line}>
                              <Emphasis line={line} />{' '}
                            </span>
                          ))}
                        </p>
                        {item.body.map((paragraph) => (
                          <p key={paragraph}>{paragraph}</p>
                        ))}
                        {item.specs ? (
                          <ul className="montagem-specs-inline" aria-label="Ficha técnica da camada">
                            {item.specs.map((spec) => (
                              <li key={spec}>{spec}</li>
                            ))}
                          </ul>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ol>

            <div className="montagem-actions">
              {flavor ? (
                <button type="button" className="montagem-chip" onClick={() => onSelectFlavor(flavor)}>
                  <Plus size={12} strokeWidth={2} aria-hidden="true" />
                  <span>
                    Camada {String(act.number).padStart(2, '0')}: <strong>{act.layer.label}</strong>
                  </span>
                </button>
              ) : null}
              {act.cta ? (
                <AppLink to={act.cta.to} className="montagem-cta">
                  <span>{act.cta.label}</span>
                  <ArrowRight size={13} aria-hidden="true" />
                </AppLink>
              ) : null}
            </div>

            <div className="montagem-progress" aria-hidden="true">
              <span className="montagem-progress-bar" />
            </div>
          </div>

          <figure className="montagem-stage">
            <div className="montagem-window">
              {STORY_ACTS.map((item, index) =>
                item.photo ? (
                  <img
                    key={item.id}
                    src={item.photo.src}
                    alt={item.photo.alt}
                    width={item.photo.width}
                    height={item.photo.height}
                    className={`montagem-photo ${index === active ? 'is-active' : ''} ${index < active ? 'is-past' : ''}`}
                    style={item.photo.position ? { objectPosition: item.photo.position } : undefined}
                    aria-hidden={index !== active}
                    loading={index === 0 ? 'eager' : 'lazy'}
                    decoding="async"
                  />
                ) : null
              )}
              {(near || early) && SHADER_PHOTOS.length === count ? (
                <CremaShaderCanvas photos={SHADER_PHOTOS} active={active} />
              ) : null}
              {isFinalAct ? (
                <div className="montagem-crumbs" aria-hidden="true">
                  {CRUMB_SPECS.map((crumb, idx) => (
                    <span
                      key={idx}
                      className={`montagem-crumb is-${crumb.hue}`}
                      style={
                        {
                          '--crumb-x': crumb.x,
                          '--crumb-delay': crumb.delay,
                          '--crumb-dur': crumb.dur,
                          '--crumb-size': crumb.size,
                        } as React.CSSProperties
                      }
                    />
                  ))}
                </div>
              ) : null}
            </div>
            <figcaption className="montagem-ticket">
              <span className="montagem-ticket-count">
                {String(act.number).padStart(2, '0')}
                <small>/{String(count).padStart(2, '0')}</small>
              </span>
              <span className="montagem-ticket-label">{act.layer.label}</span>
            </figcaption>
          </figure>
        </div>
      </div>
    </TintSection>
  );
}
