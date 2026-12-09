import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, MessageCircle, RotateCcw, Share2, X } from 'lucide-react';
import { AppLink } from '@/app/router';
import {
  playHoverTubSound,
  playPickFlavorSound,
  playScoopDipSound,
  playScoopPlaceSound,
  playTicketReadySound,
} from '@/audio/soundscape';
import { SoundToggle } from '@/components/ui/SoundToggle';
import { FLAVORS_CATALOG } from '@/domain/flavors';
import type { FlavorItem } from '@/domain/types';
import { buildSafeWhatsAppUrl } from '@/security/safeUrl';
import { usePrefersReducedMotion } from '@/features/landing/hooks';
import { getFlavorLook } from '../scene/flavorLook';
import { supportsWebGL } from '../scene/useGelatoScene';
import type { ServeVessel, TubPoint, VitrineScene } from './VitrineScene';
import { drawShareCard, shareCardText, shareOrSave } from './shareCard';

type Phase = 'choosing' | 'serving' | 'done';

interface VesselOption {
  readonly id: ServeVessel;
  readonly name: string;
  readonly maxScoops: number;
}

const VESSELS: ReadonlyArray<VesselOption> = [
  { id: 'cone', name: 'Casquinha', maxScoops: 2 },
  { id: 'cone-pistacchio', name: 'Casquinha Pistache', maxScoops: 2 },
  { id: 'cup', name: 'Copinho', maxScoops: 3 },
];

/** The vitrine holds 14 tubs, in two rows of 7. */
const VITRINE: ReadonlyArray<FlavorItem> = FLAVORS_CATALOG.slice(0, 14);
const UNAVAILABLE_IDS = VITRINE.filter((f) => !f.onMenu).map((f) => f.id);
const byId = (id: string) => VITRINE.find((f) => f.id === id);

/** Interleaves closed seasonal lids cleanly along the 14 tubs. */
const TUB_ORDER: ReadonlyArray<string> = (() => {
  const open = VITRINE.filter((f) => f.onMenu).map((f) => f.id);
  const closed = [...UNAVAILABLE_IDS];
  const slots = new Set(
    closed.map((_, k) => Math.round(((k + 0.5) * VITRINE.length) / closed.length - 0.5)),
  );
  return VITRINE.map(
    (_, i) => (slots.has(i) ? closed.shift() : open.shift()) ?? closed.shift() ?? open.shift()!,
  );
})();

const ORDINALS = ['1ª bola', '2ª bola', '3ª bola'] as const;

/** Boots the 3D Batel vitrine once its chunk arrives. `null` while loading or without WebGL. */
function useVitrine(
  canvasRef: React.RefObject<HTMLCanvasElement | null>,
  enabled: boolean,
  handlers: {
    readonly onLayout: (points: ReadonlyArray<TubPoint>) => void;
    readonly onHover: (id: string | null) => void;
    readonly onPick: (id: string) => void;
    readonly onServeStep: (step: 'dip' | 'place', scoopIndex: number) => void;
    readonly onServeEnd: () => void;
  },
) {
  const [scene, setScene] = useState<VitrineScene | null>(null);
  const [failed, setFailed] = useState(false);
  const latest = useRef(handlers);
  latest.current = handlers;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!enabled || !canvas) return;
    let disposed = false;
    let instance: VitrineScene | null = null;
    let observer: ResizeObserver | null = null;

    import('./VitrineScene')
      .then(({ VitrineScene: Scene }) => {
        if (disposed) return;
        instance = new Scene(canvas, {
          flavorIds: TUB_ORDER,
          unavailableIds: UNAVAILABLE_IDS,
          reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
          onLayout: (points) => latest.current.onLayout(points),
          onHover: (id) => latest.current.onHover(id),
          onPick: (id) => latest.current.onPick(id),
          onServeStep: (step, idx) => latest.current.onServeStep(step, idx),
          onServeEnd: () => latest.current.onServeEnd(),
        });
        const fit = () => {
          const rect = canvas.parentElement?.getBoundingClientRect();
          if (rect && rect.width > 0 && rect.height > 0) instance?.resize(rect.width, rect.height);
        };
        fit();
        if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
          observer = new ResizeObserver(fit);
          observer.observe(canvas.parentElement);
        }
        instance.start();
        setScene(instance);
      })
      .catch(() => {
        if (!disposed) setFailed(true);
      });

    return () => {
      disposed = true;
      observer?.disconnect();
      instance?.dispose();
      setScene(null);
    };
  }, [canvasRef, enabled]);

  return { scene, failed };
}

/**
 * Full-screen 3D Batel Vitrine (`/lab`):
 * - Architectural salon with cacos floor, warm pendant lamps, curved-glass vitrine & 14 tubs (no cartoon puppet).
 * - Unobstructed side panel with real macro flavor medallions (zero MiniScoop) and numbered Batel comanda.
 */
export function LabExperience() {
  const reducedMotion = usePrefersReducedMotion();
  const webgl = useMemo(() => supportsWebGL(), []);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  const [vessel, setVessel] = useState<ServeVessel>('cone');
  const [selection, setSelection] = useState<ReadonlyArray<string>>([]);
  const [phase, setPhase] = useState<Phase>('choosing');
  const [hovered, setHovered] = useState<string | null>(null);
  const [tags, setTags] = useState<ReadonlyArray<TubPoint>>([]);
  const [progress, setProgress] = useState<{ now: number; placed: number }>({ now: 0, placed: 0 });
  const [ticketNo, setTicketNo] = useState<number>(() => 42);

  const option = VESSELS.find((v) => v.id === vessel) ?? VESSELS[0]!;
  const full = selection.length >= option.maxScoops;

  const toggleFlavor = useCallback(
    (id: string) => {
      if (phase !== 'choosing') return;
      const item = byId(id);
      if (!item?.onMenu) return;

      setSelection((current) => {
        const idx = current.indexOf(id);
        if (idx !== -1) {
          playPickFlavorSound(idx, true);
          return current.filter((x) => x !== id);
        }
        if (current.length >= option.maxScoops) return current;
        playPickFlavorSound(current.length, false);
        return [...current, id];
      });
    },
    [option.maxScoops, phase],
  );

  const finishServe = useCallback(() => {
    setPhase('done');
    playTicketReadySound();
  }, []);

  const handleServeStep = useCallback((step: 'dip' | 'place', scoopIndex: number) => {
    if (step === 'dip') {
      setProgress((cur) => ({ now: scoopIndex, placed: cur.placed }));
      playScoopDipSound();
    } else {
      setProgress({ now: scoopIndex + 1, placed: scoopIndex + 1 });
      playScoopPlaceSound(scoopIndex);
    }
  }, []);

  const { scene, failed } = useVitrine(canvasRef, webgl, {
    onLayout: setTags,
    onHover: (id) => {
      if (id && id !== hovered) playHoverTubSound();
      setHovered(id);
    },
    onPick: toggleFlavor,
    onServeStep: handleServeStep,
    onServeEnd: finishServe,
  });

  const flat = !webgl || failed;

  useEffect(() => {
    scene?.setVessel(vessel);
  }, [scene, vessel]);
  useEffect(() => {
    scene?.setSelection(selection);
  }, [scene, selection]);
  useEffect(() => {
    scene?.setHover(hovered);
  }, [scene, hovered]);

  useLayoutEffect(() => {
    try {
      window.scrollTo({ top: 0, behavior: 'auto' });
    } catch {
      // jsdom
    }
  }, []);

  const changeVessel = (next: VesselOption) => {
    if (phase !== 'choosing') return;
    setVessel(next.id);
    setSelection((current) => current.slice(0, next.maxScoops));
  };

  const serve = () => {
    if (selection.length === 0) return;
    if (flat || !scene) {
      finishServe();
      return;
    }
    if (reducedMotion) {
      finishServe();
    } else {
      setProgress({ now: 0, placed: 0 });
      setPhase('serving');
    }
    scene.serve();
  };

  const [card, setCard] = useState<'idle' | 'busy' | 'saved' | 'shared'>('idle');
  const shareCard = async () => {
    if (card === 'busy') return;
    setCard('busy');
    const photo = flat ? null : (scene?.snapshot() ?? null);
    const data = {
      photo,
      photoSize: photo ? { width: photo.width, height: photo.height } : undefined,
      ticketNo,
      vesselName: `${option.name} artesanal`,
      flavors: chosen.map((f) => ({ id: f.id, name: f.name })),
      site: window.location.host || 'crema lab',
    };
    const canvas = await drawShareCard(data);
    const result = canvas ? await shareOrSave(canvas, shareCardText(data)) : 'failed';
    setCard(result === 'failed' ? 'idle' : result);
  };

  const startOver = () => {
    setCard('idle');
    scene?.reset();
    setSelection([]);
    setTicketNo((n) => n + 1);
    setPhase('choosing');
  };

  const chosen = useMemo(
    () => selection.map(byId).filter((f): f is FlavorItem => Boolean(f)),
    [selection],
  );
  const whatsappHref = buildSafeWhatsAppUrl(
    [
      'Olá, crema lab! Montei este gelato no laboratório do site:',
      `• ${option.name} com ${chosen.length} ${chosen.length === 1 ? 'bola' : 'bolas'}`,
      `• Sabores: ${chosen.map((f) => f.name).join(' + ')}`,
      'Posso pedir assim?',
    ].join('\n'),
  );

  const focus = hovered ? byId(hovered) : chosen[chosen.length - 1];
  const openCount = VITRINE.filter((f) => f.onMenu).length;

  return (
    <div className={`lab-xp ${flat ? 'is-flat' : ''}`.trim()}>
      <header className="lab-xp-bar">
        <AppLink to="/" className="lab-xp-back">
          <ArrowLeft size={18} aria-hidden="true" />
          <span>Voltar para a casa</span>
        </AppLink>
        <div className="lab-xp-bar-right">
          <span className="lab-xp-brand">crema lab · Batel</span>
          <SoundToggle className="lab-xp-sound" />
        </div>
      </header>

      <div ref={stageRef} className="lab-xp-stage" style={{ viewTransitionName: 'lab-portal' }}>
        {flat ? (
          <div className="lab-xp-flat" aria-hidden="true">
            <div className="lab-xp-flat-scoops">
              {chosen.map((flavor) => (
                <FlavorMedallion key={flavor.id} flavor={flavor} size="tray" />
              ))}
            </div>
            <p className="lab-xp-flat-label">
              {chosen.length > 0
                ? `${option.name} · ${chosen.map((f) => f.name).join(' + ')}`
                : 'Escolha seus sabores na vitrine ao lado'}
            </p>
          </div>
        ) : (
          <>
            <canvas
              ref={canvasRef}
              className="lab-xp-canvas"
              aria-label="Vitrine 3D da Crema Lab com as 14 cubas de gelato"
            />
            <p className={`lab-xp-hint ${selection.length > 0 || phase !== 'choosing' ? 'is-gone' : ''}`}>
              Toque nas cubas abertas da vitrine para montar o seu gelato
            </p>
            <div className="lab-xp-tags" aria-hidden="true">
              {tags.map((pt) => {
                if (!pt.visible) return null;
                const flavor = byId(pt.id);
                if (!flavor) return null;
                const isHovered = hovered === pt.id;
                const isPicked = selection.includes(pt.id);
                return (
                  <span
                    key={pt.id}
                    className={[
                      'lab-xp-tag',
                      isHovered ? 'is-hovered' : '',
                      isPicked ? 'is-picked' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    style={{ left: `${pt.x}px`, top: `${pt.y}px` }}
                  >
                    {flavor.name}
                  </span>
                );
              })}
            </div>
            {!scene ? (
              <div className="lab-xp-loading" role="status">
                Abrindo a vitrine do Batel…
              </div>
            ) : null}
          </>
        )}
      </div>

      <aside className="lab-xp-panel" aria-labelledby="lab-xp-title">
        <div className="lab-xp-head">
          <p className="lab-xp-eyebrow">Balcão Batel</p>
          <h1 id="lab-xp-title" className="lab-xp-title">
            Escolha pela <em>vitrine.</em>
          </h1>
          <p className="lab-xp-lead">
            Toque nas cubas da vitrine 3D ou escolha aqui para montar o seu gelato.
          </p>
        </div>

        <fieldset className="lab-xp-vessels" disabled={phase !== 'choosing'}>
          <legend>Onde servir</legend>
          <div className="lab-xp-vessel-grid" role="radiogroup" aria-label="Onde servir">
            {VESSELS.map((v) => {
              const checked = vessel === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  role="radio"
                  aria-checked={checked}
                  disabled={phase !== 'choosing'}
                  className={`lab-xp-vessel ${checked ? 'is-on' : ''}`}
                  onClick={() => changeVessel(v)}
                >
                  <span className="lab-xp-vessel-name">{v.name}</span>
                  <span className="lab-xp-vessel-note">até {v.maxScoops} bolas</span>
                </button>
              );
            })}
          </div>
        </fieldset>

        <section className="lab-xp-choice" aria-labelledby="lab-xp-choice-title">
          <h2 id="lab-xp-choice-title" className="lab-xp-label">
            <span>Sua escolha</span>
            <span>
              {selection.length}/{option.maxScoops}
            </span>
          </h2>
          <ol className="lab-xp-slots">
            {Array.from({ length: option.maxScoops }, (_, i) => {
              const flavor = chosen[i];
              const state =
                phase === 'serving'
                  ? i < progress.placed
                    ? 'is-done'
                    : i === progress.now
                      ? 'is-now'
                      : 'is-waiting'
                  : phase === 'done'
                    ? 'is-done'
                    : '';
              return (
                <li key={i} className={`lab-xp-slot ${flavor ? 'is-filled' : ''} ${state}`.trim()}>
                  {flavor ? (
                    <>
                      <FlavorMedallion flavor={flavor} size="sm" />
                      <span className="lab-xp-slot-name">{flavor.name}</span>
                      {phase === 'choosing' ? (
                        <button
                          type="button"
                          className="lab-xp-slot-remove"
                          onClick={() => toggleFlavor(flavor.id)}
                          aria-label={`Remover ${flavor.name}`}
                        >
                          <X size={14} aria-hidden="true" />
                        </button>
                      ) : phase === 'done' || i < progress.placed ? (
                        <Check size={16} className="lab-xp-slot-check" aria-hidden="true" />
                      ) : null}
                    </>
                  ) : (
                    <span className="lab-xp-slot-empty">{ORDINALS[i]}</span>
                  )}
                </li>
              );
            })}
          </ol>
        </section>

        {phase === 'choosing' ? (
          <section className="lab-xp-flavors" aria-labelledby="lab-xp-flavors-title">
            <h2 id="lab-xp-flavors-title" className="lab-xp-label">
              <span>Na vitrine hoje</span>
              <span>{openCount} ativos</span>
            </h2>
            <ul className="lab-xp-chips">
              {VITRINE.map((flavor) => {
                const picked = selection.includes(flavor.id);
                const disabled = !flavor.onMenu || (full && !picked);
                return (
                  <li key={flavor.id}>
                    <button
                      type="button"
                      className={`lab-xp-chip ${picked ? 'is-picked' : ''}`}
                      disabled={disabled}
                      aria-pressed={flavor.onMenu ? picked : undefined}
                      onMouseEnter={() => {
                        if (!disabled) playHoverTubSound();
                        setHovered(flavor.id);
                      }}
                      onMouseLeave={() => setHovered((cur) => (cur === flavor.id ? null : cur))}
                      onClick={() => toggleFlavor(flavor.id)}
                    >
                      <FlavorMedallion flavor={flavor} size="sm" />
                      <span className="lab-xp-chip-text">
                        <span className="lab-xp-chip-name">{flavor.name}</span>
                        {!flavor.onMenu ? <small>volta logo</small> : null}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="lab-xp-note" aria-live="polite">
              {full
                ? `${option.name} completo · pronto para servir.`
                : focus
                  ? focus.description
                  : 'Escolha até preencher o seu gelato.'}
            </p>
          </section>
        ) : null}

        <div className="lab-xp-actions">
          {phase === 'choosing' ? (
            <button
              type="button"
              className="lab-xp-primary"
              disabled={selection.length === 0}
              onClick={serve}
            >
              Montar meu gelato
            </button>
          ) : phase === 'serving' ? (
            <div className="lab-xp-done">
              <p className="lab-xp-status" role="status">
                Montando {ORDINALS[Math.min(progress.now, chosen.length - 1)]}…
              </p>
              <button type="button" className="lab-xp-secondary" onClick={() => scene?.skip()}>
                Pular montagem
              </button>
            </div>
          ) : (
            <div className="lab-xp-done" role="status">
              <div className="lab-ticket">
                <p className="lab-ticket-head">
                  <span>COMANDA Nº {String(ticketNo).padStart(3, '0')}</span>
                  <span>BATEL · −12 °C</span>
                </p>
                <p className="lab-xp-done-title">Pronto. Bom gelato.</p>
                <ul className="lab-ticket-list">
                  {chosen.map((f, i) => (
                    <li key={f.id}>
                      <span>{ORDINALS[i]}</span>
                      <strong>{f.name}</strong>
                    </li>
                  ))}
                </ul>
              </div>
              <p className="lab-xp-done-text">
                {option.name} com {chosen.map((f) => f.name.toLowerCase()).join(', ')}. Quer pedir na
                hora ou salvar a comanda?
              </p>
              <a
                href={whatsappHref}
                className="lab-xp-primary"
                target="_blank"
                rel="noopener noreferrer"
              >
                <MessageCircle size={17} aria-hidden="true" />
                <span>Pedir pelo WhatsApp</span>
              </a>
              <button
                type="button"
                className="lab-xp-secondary"
                disabled={card === 'busy'}
                onClick={shareCard}
              >
                <Share2 size={15} aria-hidden="true" />
                <span>
                  {card === 'busy'
                    ? 'Gerando imagem…'
                    : card === 'saved'
                      ? 'Comanda salva!'
                      : card === 'shared'
                        ? 'Compartilhado!'
                        : 'Compartilhar comanda'}
                </span>
              </button>
              <button type="button" className="lab-xp-secondary" onClick={startOver}>
                <RotateCcw size={15} aria-hidden="true" />
                <span>Montar outro</span>
              </button>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}

/** Circular medallion: real Crema/studio macro photograph when available, tailored artisanal crema swatch otherwise. */
function FlavorMedallion({
  flavor,
  size,
}: {
  readonly flavor: FlavorItem;
  readonly size: 'sm' | 'tray';
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const photo = flavor.scoopImage ?? flavor.image;
  const look = getFlavorLook(flavor.id);
  const [toneA, toneB] = flavor.placeholderTone ?? [look.light, look.dark];
  const speckleColor = look.bits?.[0]?.color;

  if (photo) {
    return (
      <span className={`lab-medallion is-${size} is-photo`}>
        <img
          src={photo}
          alt=""
          width={640}
          height={640}
          loading="lazy"
          decoding="async"
          style={flavor.imagePosition ? { objectPosition: flavor.imagePosition } : undefined}
        />
      </span>
    );
  }

  return (
    <span className={`lab-medallion is-${size} is-crema`} aria-hidden="true">
      <svg viewBox="0 0 64 64" focusable="false">
        <defs>
          <radialGradient id={`m-g-${uid}`} cx="36%" cy="32%" r="70%">
            <stop offset="0%" stopColor="#fffaf0" />
            <stop offset="30%" stopColor={toneA} />
            <stop offset="100%" stopColor={toneB} />
          </radialGradient>
        </defs>
        <circle cx="32" cy="32" r="31" fill={`url(#m-g-${uid})`} />
        <path
          d="M12 36C22 25 38 25 52 34"
          fill="none"
          stroke={look.swirl ?? toneB}
          strokeWidth="4.2"
          strokeLinecap="round"
          opacity="0.58"
        />
        <path
          d="M17 47C27 38 41 38 50 45"
          fill="none"
          stroke="#fff7e8"
          strokeWidth="2"
          strokeLinecap="round"
          opacity="0.45"
        />
        {speckleColor ? (
          <g fill={speckleColor} opacity="0.72">
            <circle cx="24" cy="24" r="1.7" />
            <circle cx="40" cy="23" r="1.4" />
            <circle cx="33" cy="39" r="1.8" />
            <circle cx="44" cy="37" r="1.3" />
          </g>
        ) : null}
      </svg>
    </span>
  );
}
