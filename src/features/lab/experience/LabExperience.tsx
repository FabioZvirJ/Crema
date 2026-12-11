import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { optimizedPhoto } from '@/components/visuals/optimizedPhoto';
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
import { VITRINE_FLAVORS } from '@/domain/flavors';
import type { FlavorItem } from '@/domain/types';
import { buildSafeWhatsAppUrl } from '@/security/safeUrl';
import { usePrefersReducedMotion } from '@/features/landing/hooks';
import { getFlavorLook } from '../scene/flavorLook';
import { supportsWebGL } from '../scene/useGelatoScene';
import type { LabStep, ServeVessel, TubPoint, VesselPoint, VitrineScene } from './VitrineScene';
import { LabLoader } from './LabLoader';
import { drawShareCard, shareCardText, shareOrSave } from './shareCard';

interface VesselOption {
  readonly id: ServeVessel;
  readonly name: string;
  readonly maxScoops: number;
  /** The photographed vessel (the same cutout that stands on the ledge). */
  readonly photo: string;
  /** What the gelatiere would say about it, in the balloon above it. */
  readonly tip: string;
}

/** In the order they stand on the ledge, left to right. */
const VESSELS: ReadonlyArray<VesselOption> = [
  {
    id: 'cup',
    name: 'Copinho',
    maxScoops: 3,
    photo: '/assets/images/vitrine/copinho.webp',
    tip: 'O potinho kraft da casa, com colher. Cabe mais sabores e vai com calma.',
  },
  {
    id: 'cone',
    name: 'Casquinha',
    maxScoops: 2,
    photo: '/assets/images/vitrine/casquinha.webp',
    tip: 'Crocante e leve, feita aqui. A clássica, para ir comendo pelo caminho.',
  },
  {
    id: 'cone-pistacchio',
    name: 'Casquinha de pistache',
    maxScoops: 2,
    photo: '/assets/images/vitrine/casquinha-pistache.webp',
    tip: 'A mesma casquinha, com a borda no creme e na farofinha de pistache.',
  },
];

const STEPS: ReadonlyArray<{ readonly id: LabStep; readonly label: string }> = [
  { id: 'vessel', label: 'Recipiente' },
  { id: 'flavors', label: 'Sabores' },
  { id: 'done', label: 'Pronto' },
];

/**
 * The vitrine holds 14 tubs, in two rows of 7, all of them open, as at the end of the home's walk:
 * the Lab is for playing with the whole vitrine (the order form is the one that keeps to today's).
 */
const VITRINE: ReadonlyArray<FlavorItem> = VITRINE_FLAVORS;
const byId = (id: string) => VITRINE.find((f) => f.id === id);
const TUB_ORDER: ReadonlyArray<string> = VITRINE.map((f) => f.id);

const ORDINALS = ['1ª bola', '2ª bola', '3ª bola'] as const;

/** The room each balloon has: the distance between two neighbouring vessels on screen. */
function balloonRoom(points: ReadonlyArray<VesselPoint>): number {
  const xs = points.filter((p) => p.visible).map((p) => p.x).sort((a, b) => a - b);
  let room = Infinity;
  for (let i = 1; i < xs.length; i++) room = Math.min(room, xs[i]! - xs[i - 1]!);
  return Number.isFinite(room) ? Math.round(room) : 320;
}

/** Boots the 3D Batel vitrine once its chunk arrives. `null` while loading or without WebGL. */
function useVitrine(
  canvasRef: React.RefObject<HTMLCanvasElement | null>,
  enabled: boolean,
  handlers: {
    readonly onLayout: (points: ReadonlyArray<TubPoint>) => void;
    readonly onVesselHover: (id: ServeVessel | null) => void;
    readonly onVesselPick: (id: ServeVessel) => void;
    readonly onVesselLayout: (points: ReadonlyArray<VesselPoint>) => void;
    readonly onTubHover: (id: string | null) => void;
    readonly onTubPick: (id: string) => void;
    readonly onServeStep: (step: 'dip' | 'place', scoopIndex: number) => void;
    readonly onServeEnd: () => void;
    readonly onSpin: () => void;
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
    let bootRaf = 0;
    const lowPower =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse), (max-width: 900px)').matches;

    const onContextLost = (event: Event) => {
      event.preventDefault();
      instance?.stop();
      if (!disposed) setFailed(true);
    };
    canvas.addEventListener('webglcontextlost', onContextLost);

    const startBoot = () => {
      import('./VitrineScene')
        .then(({ VitrineScene: Scene }) => {
          if (disposed) return;
          instance = new Scene(canvas, {
            flavorIds: TUB_ORDER,
            reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
            lowPower,
            onLayout: (points) => latest.current.onLayout(points),
            onVesselHover: (id) => latest.current.onVesselHover(id),
            onVesselPick: (id) => latest.current.onVesselPick(id),
            onVesselLayout: (points) => latest.current.onVesselLayout(points),
            onTubHover: (id) => latest.current.onTubHover(id),
            onTubPick: (id) => latest.current.onTubPick(id),
            onServeStep: (step, idx) => latest.current.onServeStep(step, idx),
            onServeEnd: () => latest.current.onServeEnd(),
            onSpin: () => latest.current.onSpin(),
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
    };

    // On phones, wait one frame so the Home 3D WebGL context finishes releasing GPU memory first
    if (lowPower && typeof window.requestAnimationFrame === 'function') {
      bootRaf = window.requestAnimationFrame(startBoot);
    } else {
      startBoot();
    }

    return () => {
      disposed = true;
      if (bootRaf) window.cancelAnimationFrame(bootRaf);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      observer?.disconnect();
      instance?.dispose();
      setScene(null);
    };
  }, [canvasRef, enabled]);

  return { scene, failed };
}

/**
 * A small explanation next to whatever is pointed at (a vessel, a flavor), placed in the viewport
 * so the panel's scroll never clips it.
 */
function useTip() {
  const targets = useRef(new Map<string, HTMLElement>());
  const [tip, setTip] = useState<{
    readonly key: string;
    readonly text: string;
  } | null>(null);
  const [pos, setPos] = useState<{
    readonly x: number;
    readonly y: number;
    readonly below: boolean;
  } | null>(null);

  useLayoutEffect(() => {
    const el = tip ? targets.current.get(tip.key) : undefined;
    if (!el || typeof window === 'undefined') {
      setPos(null);
      return;
    }
    const r = el.getBoundingClientRect();
    const below = r.top < 150;
    const half = Math.min(150, window.innerWidth / 2 - 8);
    setPos({
      x: Math.min(Math.max(r.left + r.width / 2, half + 8), window.innerWidth - half - 8),
      y: below ? r.bottom + 10 : r.top - 10,
      below,
    });
  }, [tip]);

  const register = (key: string) => (el: HTMLElement | null) => {
    if (el) targets.current.set(key, el);
    else targets.current.delete(key);
  };
  const show = (key: string, text: string) => setTip({ key, text });
  const hide = (key?: string) => setTip((cur) => (!key || cur?.key === key ? null : cur));
  return { tip, pos, register, show, hide };
}

/**
 * The Lab (`/lab`), served like at the counter of the Batel house: first how you want it (cup,
 * cone or pistachio cone, the three waiting on the left of the ledge), then the flavors, then the
 * gelatiere makes it in front of you. The camera takes its place for each step.
 */
export function LabExperience() {
  const reducedMotion = usePrefersReducedMotion();
  const webgl = useMemo(() => supportsWebGL(), []);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const tipId = useId();

  const [vessel, setVessel] = useState<ServeVessel | null>(null);
  const [step, setStep] = useState<LabStep>('vessel');
  const [selection, setSelection] = useState<ReadonlyArray<string>>([]);
  const [hovered, setHovered] = useState<string | null>(null);
  const [hoverVessel, setHoverVessel] = useState<ServeVessel | null>(null);
  const [tags, setTags] = useState<ReadonlyArray<TubPoint>>([]);
  const [vesselPoints, setVesselPoints] = useState<ReadonlyArray<VesselPoint>>([]);
  const [progress, setProgress] = useState<{ now: number; placed: number }>({
    now: 0,
    placed: 0,
  });
  const [ticketNo, setTicketNo] = useState<number>(() => 42);
  const [spun, setSpun] = useState(false);
  const [loaderPhase, setLoaderPhase] = useState<'show' | 'leaving' | 'gone'>(() =>
    webgl && !reducedMotion ? 'show' : 'gone',
  );
  const tips = useTip();

  const option = VESSELS.find((v) => v.id === vessel) ?? VESSELS.find((v) => v.id === 'cone')!;
  const full = selection.length >= option.maxScoops;

  const toggleFlavor = useCallback(
    (id: string) => {
      if (step !== 'flavors') return;
      if (!byId(id)) return;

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
    [option.maxScoops, step],
  );

  /** The guest chooses (or swaps directly on the counter) a vessel: it glides to the station. */
  const chooseVessel = useCallback((next: ServeVessel) => {
    playPickFlavorSound(0, false);
    setCard('idle');
    setVessel(next);
    // a new vessel starts empty: nothing carried over from the one before
    setSelection([]);
    setHoverVessel(null);
    tips.hide();
    setStep('flavors');
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tips.hide is stable in effect
  }, []);

  const pointVessel = useCallback((id: ServeVessel | null) => {
    setHoverVessel(id);
    if (id) playHoverTubSound();
  }, []);

  const pointTub = useCallback((id: string | null) => {
    setHovered(id);
    if (id) playHoverTubSound();
  }, []);

  const finishServe = useCallback(() => {
    setStep('done');
    playTicketReadySound();
  }, []);

  const handleServeStep = useCallback((kind: 'dip' | 'place', scoopIndex: number) => {
    if (kind === 'dip') {
      setProgress((cur) => ({ now: scoopIndex, placed: cur.placed }));
      playScoopDipSound();
    } else {
      setProgress({ now: scoopIndex + 1, placed: scoopIndex + 1 });
      playScoopPlaceSound(scoopIndex);
    }
  }, []);

  const { scene, failed } = useVitrine(canvasRef, webgl, {
    onLayout: setTags,
    onVesselHover: pointVessel,
    onVesselPick: chooseVessel,
    onVesselLayout: setVesselPoints,
    onTubHover: pointTub,
    onTubPick: toggleFlavor,
    onServeStep: handleServeStep,
    onServeEnd: finishServe,
    onSpin: () => setSpun(true),
  });

  const flat = !webgl || failed;
  // the flavors are chosen on the vitrine itself: no panel, the counter takes the whole screen
  // (without WebGL the list in the panel is the way to choose, so it stays)
  const immersive = !flat && step === 'flavors';

  // Hold the branded loading screen briefly while the 3D counter & textures settle, then lift cleanly
  useEffect(() => {
    if (flat || reducedMotion) {
      setLoaderPhase('gone');
      return;
    }
    if (!scene) return;
    let goneTimer = 0;
    const leaveTimer = window.setTimeout(() => {
      setLoaderPhase('leaving');
      goneTimer = window.setTimeout(() => setLoaderPhase('gone'), 480);
    }, 680);
    return () => {
      window.clearTimeout(leaveTimer);
      window.clearTimeout(goneTimer);
    };
  }, [scene, flat, reducedMotion]);

  useEffect(() => {
    scene?.setVessel(vessel);
  }, [scene, vessel]);
  useEffect(() => {
    scene?.setStep(step);
  }, [scene, step]);
  useEffect(() => {
    scene?.setSelection(selection);
  }, [scene, selection]);
  useEffect(() => {
    scene?.setHover(hovered);
  }, [scene, hovered]);
  useEffect(() => {
    scene?.setHoverVessel(hoverVessel);
  }, [scene, hoverVessel]);

  useLayoutEffect(() => {
    try {
      window.scrollTo({ top: 0, behavior: 'auto' });
    } catch {
      // jsdom
    }
  }, []);

  const serve = () => {
    if (selection.length === 0 || step !== 'flavors') return;
    tips.hide();
    setHovered(null);
    if (flat || !scene) {
      finishServe();
      return;
    }
    if (reducedMotion) {
      finishServe();
    } else {
      setProgress({ now: 0, placed: 0 });
      setStep('serving');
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
      vesselName: vessel === 'cup' ? option.name : `${option.name} artesanal`,
      flavors: chosen.map((f) => ({ id: f.id, name: f.name })),
      site: window.location.host || 'crema lab',
    };
    const canvas = await drawShareCard(data);
    const result = canvas ? await shareOrSave(canvas, shareCardText(data)) : 'failed';
    setCard(result === 'failed' ? 'idle' : result);
  };

  const goToStep = useCallback(
    (target: 'vessel' | 'flavors') => {
      setCard('idle');
      setSpun(false);
      tips.hide();
      setHovered(null);
      setHoverVessel(null);
      scene?.reset();
      // returning to either vessels or flavors starts with a clean slate (no preselected scoops)
      setSelection([]);
      if (target === 'vessel') {
        setVessel(null);
      }
      setStep(target);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tips.hide is stable
    [scene],
  );

  const startOver = () => {
    setCard('idle');
    scene?.reset();
    setSelection([]);
    setVessel(null);
    setTicketNo((n) => n + 1);
    setStep('vessel');
  };

  const chosen = useMemo(() => selection.map(byId).filter((f): f is FlavorItem => Boolean(f)), [selection]);
  const whatsappHref = buildSafeWhatsAppUrl(
    [
      'Olá, crema lab! Montei este gelato no laboratório do site:',
      `• ${option.name} com ${chosen.length} ${chosen.length === 1 ? 'bola' : 'bolas'}`,
      `• Sabores: ${chosen.map((f) => f.name).join(' + ')}`,
      'Posso pedir assim?',
    ].join('\n'),
  );

  const openCount = VITRINE.length;
  const stepIndex = step === 'vessel' ? 0 : step === 'flavors' ? 1 : 2;

  const title =
    step === 'vessel' ? (
      <>
        Olá! Vai em <em>casquinha</em> ou no copinho?
      </>
    ) : step === 'flavors' ? (
      <>
        Agora, os <em>sabores.</em>
      </>
    ) : step === 'serving' ? (
      <>
        Montando o seu <em>gelato.</em>
      </>
    ) : (
      <>
        Pronto. <em>Bom gelato.</em>
      </>
    );
  const coarse = typeof window !== 'undefined' && window.matchMedia?.('(hover: none)').matches;
  const lead =
    step === 'vessel'
      ? `Os três estão aqui no balcão. ${coarse ? 'Toque no balão' : 'Clique no balão'} do seu jeito preferido.`
      : step === 'flavors'
        ? immersive
          ? `${coarse ? 'Toque' : 'Clique'} nas cubas. ${option.name}: até ${option.maxScoops} bolas, a primeira vai embaixo.`
          : `${option.name}: até ${option.maxScoops} bolas. A primeira que você escolher vai embaixo.`
        : step === 'serving'
          ? 'Cada bola sai da cuba direto para o seu gelato.'
          : `${option.name} com ${chosen.map((f) => f.name.toLowerCase()).join(', ')}.`;

  return (
    <div className={['lab-xp', flat ? 'is-flat' : '', immersive ? 'is-immersive' : ''].filter(Boolean).join(' ')} data-step={step}>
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
                : vessel
                  ? `${option.name} · escolha os sabores ao lado`
                  : 'Escolha o recipiente ao lado'}
            </p>
          </div>
        ) : (
          <>
            <canvas
              ref={canvasRef}
              className="lab-xp-canvas"
              aria-label="Balcão 3D da Crema Lab: o copinho e as casquinhas no balcão, as 14 cubas de gelato na vitrine"
            />
            {/* the names of the tubs: only the one pointed at in the panel and the chosen ones */}
            <div className="lab-xp-tags" aria-hidden="true">
              {step === 'flavors'
                ? tags.map((pt) => {
                    if (!pt.visible) return null;
                    const flavor = byId(pt.id);
                    if (!flavor) return null;
                    const isHovered = hovered === pt.id;
                    const isPicked = selection.includes(pt.id);
                    if (!isHovered && !isPicked) return null;
                    return (
                      <span
                        key={pt.id}
                        className={['lab-xp-tag', isHovered ? 'is-hovered' : '', isPicked ? 'is-picked' : '']
                          .filter(Boolean)
                          .join(' ')}
                        style={{ left: `${pt.x}px`, top: `${pt.y}px` }}
                      >
                        {flavor.name}
                      </span>
                    );
                  })
                : null}
            </div>
            {loaderPhase !== 'gone' ? (
              <LabLoader
                leaving={loaderPhase === 'leaving'}
                status={scene ? 'Resfriando o balcão a −12 °C…' : 'Preparando a vitrine de 14 cubas…'}
              />
            ) : null}
            {step === 'done' && !reducedMotion ? (
              <p className={`lab-xp-hint ${spun ? 'is-gone' : ''}`.trim()} aria-hidden="true">
                Arraste para girar o gelato
              </p>
            ) : null}
          </>
        )}

        {step === 'vessel' ? (
          <>
            <div className="lab-xp-greet" key={`greet-${ticketNo}`}>
              <p className="lab-xp-eyebrow">Balcão Batel · atendimento</p>
              <h1 id="lab-xp-title" className="lab-xp-title">
                {title}
              </h1>
              <p className="lab-xp-lead">{lead}</p>
            </div>
            {flat || vesselPoints.length > 0 ? (
              <div
                className={`lab-xp-balloons ${flat ? 'is-static' : ''}`.trim()}
                style={{ '--spacing': `${balloonRoom(vesselPoints)}px` } as React.CSSProperties}
                role="radiogroup"
                aria-label="Como vai querer"
              >
                {VESSELS.map((v, i) => {
                  const pt = flat ? undefined : vesselPoints.find((p) => p.id === v.id);
                  if (!flat && !pt?.visible) return null;
                  const style = {
                    '--i': i,
                    ...(pt ? { left: `${pt.x}px`, top: `${pt.top}px` } : null),
                  } as React.CSSProperties;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      role="radio"
                      aria-checked={vessel === v.id}
                      aria-label={`${v.name}, até ${v.maxScoops} bolas`}
                      aria-describedby={`${tipId}-${v.id}`}
                      className={`lab-xp-balloon is-${v.id} ${hoverVessel === v.id ? 'is-pointed' : ''}`.trim()}
                      style={style}
                      onMouseEnter={() => pointVessel(v.id)}
                      onMouseLeave={() => pointVessel(null)}
                      onFocus={() => pointVessel(v.id)}
                      onBlur={() => pointVessel(null)}
                      onClick={() => chooseVessel(v.id)}
                    >
                      <span className="lab-xp-balloon-stem" aria-hidden="true" />
                      <span className="lab-xp-balloon-float">
                        <span className="lab-xp-balloon-body">
                          {flat ? <img className="lab-xp-balloon-photo" src={optimizedPhoto(v.photo)} alt="" /> : null}
                          <span className="lab-xp-balloon-name">{v.name}</span>
                          <span id={`${tipId}-${v.id}`} className="lab-xp-balloon-text">
                            {v.tip}
                          </span>
                          <span className="lab-xp-balloon-foot">
                            <span className="lab-xp-balloon-chip">até {v.maxScoops} bolas</span>
                            <span className="lab-xp-balloon-go" aria-hidden="true">
                              escolher →
                            </span>
                          </span>
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : null}
          </>
        ) : null}

        {immersive ? (
          <>
            <div className="lab-xp-greet" key={`greet-flavors-${ticketNo}`}>
              <p className="lab-xp-eyebrow">Balcão Batel · atendimento</p>
              <h1 id="lab-xp-title" className="lab-xp-title">
                {title}
              </h1>
              <p className="lab-xp-lead">{lead}</p>
            </div>
            {/* the tubs for the keyboard: one key per tub, over it, seen only when it has the focus */}
            <div className="lab-xp-tubkeys" role="group" aria-label="Sabores na vitrine">
              {tags.map((pt) => {
                const flavor = byId(pt.id);
                if (!flavor || !pt.visible) return null;
                const picked = selection.includes(flavor.id);
                return (
                  <button
                    key={pt.id}
                    type="button"
                    className="lab-xp-tubkey"
                    style={{ left: `${pt.x}px`, top: `${pt.y}px` }}
                    aria-pressed={picked}
                    disabled={full && !picked}
                    onFocus={() => setHovered(flavor.id)}
                    onBlur={() => setHovered((cur) => (cur === flavor.id ? null : cur))}
                    onClick={() => toggleFlavor(flavor.id)}
                  >
                    {flavor.name}
                  </button>
                );
              })}
            </div>
            <div className="lab-xp-dock" aria-label={`${option.name}: as bolas escolhidas`} role="region">
              <div className="lab-xp-dock-vessel">
                <span className="lab-xp-dock-name">{option.name}</span>
                <span className="lab-xp-dock-count">
                  {selection.length}/{option.maxScoops}
                </span>
                <button type="button" className="lab-xp-change" onClick={() => goToStep('vessel')}>
                  trocar
                </button>
              </div>
              <ol className="lab-xp-dock-slots">
                {Array.from({ length: option.maxScoops }, (_, i) => {
                  const flavor = chosen[i];
                  return (
                    <li key={i} className={`lab-xp-dock-slot ${flavor ? 'is-filled' : ''}`.trim()}>
                      {flavor ? (
                        <>
                          <FlavorMedallion flavor={flavor} size="sm" />
                          <span className="lab-xp-dock-slot-name">{flavor.name}</span>
                          <button
                            type="button"
                            className="lab-xp-slot-remove"
                            onClick={() => toggleFlavor(flavor.id)}
                            aria-label={`Remover ${flavor.name}`}
                          >
                            <X size={13} aria-hidden="true" />
                          </button>
                        </>
                      ) : (
                        <span className="lab-xp-slot-empty">{ORDINALS[i]}</span>
                      )}
                    </li>
                  );
                })}
              </ol>
              <button type="button" className="lab-xp-primary" disabled={selection.length === 0} onClick={serve}>
                Montar meu gelato
              </button>
            </div>
          </>
        ) : null}
      </div>

      {step !== 'vessel' && !immersive ? (
        <aside className="lab-xp-panel" aria-labelledby="lab-xp-title">
          <ol className="lab-xp-steps" aria-label="Etapas">
            {STEPS.map((s, i) => {
              const isPast = i < stepIndex;
              const isNow = i === stepIndex;
              return (
                <li
                  key={s.id}
                  className={isPast ? 'is-past' : isNow ? 'is-now' : ''}
                  aria-current={isNow ? 'step' : undefined}
                >
                  {isPast && (s.id === 'vessel' || s.id === 'flavors') ? (
                    <button
                      type="button"
                      className="lab-xp-step-btn"
                      onClick={() => goToStep(s.id as 'vessel' | 'flavors')}
                      aria-label={`Voltar para ${s.label}`}
                    >
                      <span className="lab-xp-step-num">{i + 1}</span>
                      <span>{s.label}</span>
                    </button>
                  ) : (
                    <>
                      <span className="lab-xp-step-num">{i + 1}</span>
                      <span>{s.label}</span>
                    </>
                  )}
                </li>
              );
            })}
          </ol>

          <div className="lab-xp-head" key={step}>
            <p className="lab-xp-eyebrow">Balcão Batel · atendimento</p>
            <h1 id="lab-xp-title" className="lab-xp-title">
              {title}
            </h1>
            <p className="lab-xp-lead">{lead}</p>
          </div>

          <>
            <section className="lab-xp-choice" aria-labelledby="lab-xp-choice-title">
              <h2 id="lab-xp-choice-title" className="lab-xp-label">
                <span>
                  {option.name}
                  {step === 'flavors' || step === 'done' ? (
                    <button type="button" className="lab-xp-change" onClick={() => goToStep('vessel')}>
                      trocar
                    </button>
                  ) : null}
                </span>
                <span>
                  {selection.length}/{option.maxScoops}
                </span>
              </h2>
              <ol className="lab-xp-slots">
                {Array.from({ length: option.maxScoops }, (_, i) => {
                  const flavor = chosen[i];
                  const state =
                    step === 'serving'
                      ? i < progress.placed
                        ? 'is-done'
                        : i === progress.now
                          ? 'is-now'
                          : 'is-waiting'
                      : step === 'done'
                        ? 'is-done'
                        : '';
                  return (
                    <li key={i} className={`lab-xp-slot ${flavor ? 'is-filled' : ''} ${state}`.trim()}>
                      {flavor ? (
                        <>
                          <FlavorMedallion flavor={flavor} size="sm" />
                          <span className="lab-xp-slot-name">{flavor.name}</span>
                          {step === 'flavors' ? (
                            <button
                              type="button"
                              className="lab-xp-slot-remove"
                              onClick={() => toggleFlavor(flavor.id)}
                              aria-label={`Remover ${flavor.name}`}
                            >
                              <X size={14} aria-hidden="true" />
                            </button>
                          ) : step === 'done' || i < progress.placed ? (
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
          </>

          {step === 'flavors' ? (
            <section className="lab-xp-flavors" aria-labelledby="lab-xp-flavors-title">
              <h2 id="lab-xp-flavors-title" className="lab-xp-label">
                <span>Sabores de hoje</span>
                <span>{openCount} na vitrine</span>
              </h2>
              <ul className="lab-xp-chips">
                {VITRINE.map((flavor) => {
                  const picked = selection.includes(flavor.id);
                  const disabled = full && !picked;
                  const key = `flavor:${flavor.id}`;
                  const point = () => {
                    if (!disabled) playHoverTubSound();
                    setHovered(flavor.id);
                    tips.show(key, flavor.description);
                  };
                  const leave = () => {
                    setHovered((cur) => (cur === flavor.id ? null : cur));
                    tips.hide(key);
                  };
                  return (
                    <li key={flavor.id} ref={tips.register(key)}>
                      <button
                        type="button"
                        className={`lab-xp-chip ${picked ? 'is-picked' : ''}`}
                        disabled={disabled}
                        aria-pressed={picked}
                        aria-describedby={tips.tip?.key === key ? tipId : undefined}
                        onMouseEnter={point}
                        onMouseLeave={leave}
                        onFocus={point}
                        onBlur={leave}
                        onClick={() => toggleFlavor(flavor.id)}
                      >
                        <FlavorMedallion flavor={flavor} size="sm" />
                        <span className="lab-xp-chip-text">
                          <span className="lab-xp-chip-name">{flavor.name}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              <p className="lab-xp-note" aria-live="polite">
                {full ? `${option.name} completo · pronto para montar.` : 'Escolha até preencher o seu gelato.'}
              </p>
            </section>
          ) : null}

          <div className="lab-xp-actions">
            {step === 'flavors' ? (
              <button type="button" className="lab-xp-primary" disabled={selection.length === 0} onClick={serve}>
                Montar meu gelato
              </button>
            ) : step === 'serving' ? (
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
                  <p className="lab-xp-done-title">{option.name}</p>
                  <ul className="lab-ticket-list">
                    {chosen.map((f, i) => (
                      <li key={f.id}>
                        <span>{ORDINALS[i]}</span>
                        <strong>{f.name}</strong>
                      </li>
                    ))}
                  </ul>
                </div>
                <p className="lab-xp-done-text">Quer pedir na hora ou salvar a comanda?</p>
                <a href={whatsappHref} className="lab-xp-primary" target="_blank" rel="noopener noreferrer">
                  <MessageCircle size={17} aria-hidden="true" />
                  <span>Pedir pelo WhatsApp</span>
                </a>
                <button type="button" className="lab-xp-secondary" disabled={card === 'busy'} onClick={shareCard}>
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
                <div className="lab-xp-done-row">
                  <button type="button" className="lab-xp-secondary" onClick={() => goToStep('flavors')}>
                    <ArrowLeft size={15} aria-hidden="true" />
                    <span>Alterar sabores</span>
                  </button>
                  <button type="button" className="lab-xp-secondary" onClick={startOver}>
                    <RotateCcw size={15} aria-hidden="true" />
                    <span>Montar outro</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </aside>
      ) : null}

      {tips.tip && tips.pos ? (
        <div
          id={tipId}
          role="tooltip"
          className={`lab-xp-tip ${tips.pos.below ? 'is-below' : ''}`.trim()}
          style={{ left: `${tips.pos.x}px`, top: `${tips.pos.y}px` }}
        >
          {tips.tip.text}
        </div>
      ) : null}
    </div>
  );
}

/** Circular medallion: real Crema/studio macro photograph when available, tailored artisanal crema swatch otherwise. */
function FlavorMedallion({ flavor, size }: { readonly flavor: FlavorItem; readonly size: 'sm' | 'tray' }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [broken, setBroken] = useState(false);
  const photo = flavor.scoopImage ?? flavor.image;
  const look = getFlavorLook(flavor.id);
  const [toneA, toneB] = flavor.placeholderTone ?? [look.light, look.dark];
  const speckleColor = look.bits?.[0]?.color;

  if (photo && !broken) {
    return (
      <span className={`lab-medallion is-${size} is-photo`}>
        <img
          src={optimizedPhoto(photo)}
          alt=""
          width={640}
          height={640}
          loading="eager"
          decoding="async"
          onError={() => setBroken(true)}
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
