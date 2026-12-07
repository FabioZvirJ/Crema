import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { ArrowRight } from 'lucide-react';
import { AppLink, useRouter } from '@/app/router';
import { morphInto } from '@/app/viewTransition';
import { DisplayTitle } from '@/components/brand';
import { localTime, networkStatus } from '@/domain/hours';
import { FLAVORS_CATALOG } from '@/domain/flavors';
import { BEATS, beatOpacity, splitProgress } from '@/features/home3d/journey';
import { preloadLab } from '@/features/lab/experience/loadLab';
import { supportsWebGL } from '@/features/lab/scene/useGelatoScene';
import type { BatelScene } from '@/features/home3d/BatelScene';
import { useNow, usePrefersReducedMotion, useScrollProgress } from './hooks';

/** Shared by this stage and the Lab's: walking in, one becomes the other. */
const PORTAL = 'lab-portal';

/** What the sighted see in the canvas, for everyone else. */
const SCENE_DESCRIPTION =
  'Maquete animada da casa da Crema Lab no Batel, em Curitiba: a fachada terracota com toldos ocre, a porta em arco, a vitrine com os gelatos e a gelatiere servindo uma casquinha.';

/** Low-memory devices and data-saver users get the picture instead of the 3D house. */
function prefersLightweight(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return (nav.deviceMemory !== undefined && nav.deviceMemory < 4) || nav.connection?.saveData === true;
}

function isPhone(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse) and (max-width: 900px)').matches;
}

/**
 * The first screen: "A casa em miniatura". A model of the Batel house on the page's own cream; as
 * you scroll, the camera walks up the street, through the arch and to the counter, where the
 * gelatiere serves a cone. The 3D is lazy (the poster is the LCP) and everything that matters is
 * real HTML on top: the title, the line about the school, the count of flavors and the way in.
 *
 * Reduced motion, low-end devices and missing WebGL get the poster and the same copy, stacked.
 */
export function HeroJourney() {
  const reduced = usePrefersReducedMotion();
  const [lightweight] = useState(prefersLightweight);
  const [webgl] = useState(supportsWebGL);
  const still = reduced || lightweight || !webgl;
  const { navigate } = useRouter();

  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<BatelScene | null>(null);
  const progressRef = useRef(0);
  const [live, setLive] = useState(false);

  const now = useNow();
  const status = networkStatus(localTime(now));
  const board = useMemo(
    () =>
      status.open
        ? ['hoje', status.label.toLowerCase(), 'gelato · café']
        : ['fechado', status.label.replace(/^Fechado,\s*/, ''), 'gelato · café'],
    [status.open, status.label]
  );
  const openRef = useRef({ open: status.open, board });
  openRef.current = { open: status.open, board };
  useEffect(() => {
    sceneRef.current?.setOpen(status.open, board);
  }, [status.open, board]);

  // the scroll drives the camera and the four lines of copy
  useScrollProgress(
    sectionRef,
    (scrolled) => {
      progressRef.current = scrolled;
      // the walk to the counter, then the serve: both on the scroll, so the section never lets go
      // before the cone is done
      const { walk: p, serve } = splitProgress(scrolled);
      sceneRef.current?.setProgress(p);
      sceneRef.current?.setServe(serve);
      const section = sectionRef.current;
      if (!section) return;
      // the veil behind the copy is there only while a chapter is on screen
      let veil = 0;
      for (const beat of BEATS) {
        const el = section.querySelector<HTMLElement>(`[data-beat="${beat.id}"]`);
        if (!el) continue;
        const opacity = beatOpacity(p, beat.id);
        el.style.setProperty('--beat', opacity.toFixed(3));
        if (beat.id !== 'title') veil = Math.max(veil, opacity);
        // a line comes in from below and leaves upwards, with the scroll
        const leaving = p > beat.hold;
        el.style.setProperty('--beat-y', `${((leaving ? -1 : 1) * (1 - opacity) * 1.6).toFixed(3)}rem`);
        // the links of a line that is not on screen must not take the focus
        const actions = el.querySelector<HTMLElement>('[data-actions]');
        if (actions) actions.inert = opacity < 0.5;
      }
      section.style.setProperty('--veil', veil.toFixed(3));
      section.style.setProperty('--journey-p', p.toFixed(4));
      const step = p < 0.24 ? 0 : p < 0.5 ? 1 : p < 0.78 ? 2 : 3;
      section.dataset.step = String(step);
    },
    !still
  );

  // boots three.js after the first paint, never before
  useEffect(() => {
    if (still) return;
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;
    let cancelled = false;
    let scene: BatelScene | null = null;
    let resize: ResizeObserver | null = null;
    let visible: IntersectionObserver | null = null;
    let onLost: (() => void) | null = null;

    const boot = () => {
      import('@/features/home3d/BatelScene')
        .then(({ BatelScene: Scene }) => {
          if (cancelled) return;
          try {
            const phone = isPhone();
            scene = new Scene(canvas, {
              flavorIds: FLAVORS_CATALOG.map((f) => f.id),
              serveIds: ['frutas-vermelhas', 'cuca-doce-de-leite'],
              reducedMotion: false,
              lowPower: phone,
            });
          } catch {
            return; // the poster stays
          }
          sceneRef.current = scene;
          const rect = stage.getBoundingClientRect();
          scene.resize(rect.width, rect.height);
          resize = new ResizeObserver((entries) => {
            const r = entries[0]?.contentRect;
            if (r) scene?.resize(r.width, r.height);
          });
          resize.observe(stage);
          visible = new IntersectionObserver((entries) => {
            scene?.setVisible(entries.some((e) => e.isIntersecting));
          });
          visible.observe(stage);
          onLost = () => {
            scene?.stop();
            setLive(false);
          };
          canvas.addEventListener('webglcontextlost', onLost);
          scene.setOpen(openRef.current.open, openRef.current.board);
          const at = splitProgress(progressRef.current);
          scene.setProgress(at.walk, true);
          scene.setServe(at.serve, true);
          scene.start();
          setLive(true);
        })
        .catch(() => undefined);
    };

    let handle = 0;
    const useIdle = 'requestIdleCallback' in window;
    if (useIdle) handle = window.requestIdleCallback(boot, { timeout: 2000 });
    else handle = window.setTimeout(boot, 600);

    return () => {
      cancelled = true;
      if (useIdle) window.cancelIdleCallback(handle);
      else window.clearTimeout(handle);
      resize?.disconnect();
      visible?.disconnect();
      if (onLost) canvas.removeEventListener('webglcontextlost', onLost);
      scene?.dispose();
      sceneRef.current = null;
      setLive(false);
    };
  }, [still]);

  const handlePointerMove = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType === 'touch') return;
    const rect = event.currentTarget.getBoundingClientRect();
    sceneRef.current?.setPointer(
      ((event.clientX - rect.left) / rect.width - 0.5) * 2,
      ((event.clientY - rect.top) / rect.height - 0.5) * 2
    );
  };

  const enterLab = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const go = () => morphInto(stageRef.current, PORTAL, () => navigate('/lab'));
    preloadLab().then(go, go);
  };

  // the Lab loads while the camera is still in the street
  useEffect(() => {
    if (!live) return;
    const id = window.setTimeout(() => void preloadLab().catch(() => undefined), 4000);
    return () => window.clearTimeout(id);
  }, [live]);

  const flavorCount = FLAVORS_CATALOG.length;

  const title = (
    <div className="journey-beat journey-beat--title" data-beat="title">
      <p className="hero-eyebrow">Gelato · Café · Experiências — Curitiba</p>
      <DisplayTitle
        as="h1"
        id="hero-title"
        size="xl"
        reveal="load"
        className="journey-title"
        lines={['Gelato é', <em key="pausa">pausa,</em>, 'é vida.']}
      />
      <p className="hero-lead">
        Gelato artesanal batido todos os dias do zero pela chef Harlen Brandão. A escola vem de
        Brescia, na Itália; o afeto e os ingredientes frescos, da nossa casa em Curitiba.
      </p>
      <div className="hero-actions" data-actions>
        <AppLink to="/sabores" className="btn-coral">
          <span>CONHEÇA OS SABORES</span>
          <ArrowRight size={13} aria-hidden="true" />
        </AppLink>
        {still ? null : (
          <span className="journey-scroll" aria-hidden="true">
            role para entrar
          </span>
        )}
      </div>
    </div>
  );

  const chapter = (id: string, number: string, label: string, line: React.ReactNode, actions?: React.ReactNode) => (
    <div className="journey-beat journey-chapter" data-beat={id}>
      <p className="journey-mark">
        <span className="journey-mark-num">{number}</span>
        <span className="journey-mark-rule" aria-hidden="true" />
        <span>{label}</span>
      </p>
      <p className="journey-line">{line}</p>
      {actions}
    </div>
  );

  const school = chapter(
    'escola',
    '01',
    'A casa',
    <>
      Uma casa em Curitiba, <em>uma escola</em> de Brescia.
    </>
  );

  const vitrine = chapter(
    'vitrine',
    '02',
    'A vitrine',
    <>
      {flavorCount} sabores na vitrine, <em>feitos aqui</em> todos os dias.
    </>
  );

  const enter = chapter(
    'entrar',
    '03',
    'O balcão',
    <>
      Agora é a sua vez <em>de montar o gelato.</em>
    </>,
    <div className="hero-actions" data-actions>
      <a href="/lab" className="btn-coral" onClick={enterLab}>
        <span>ENTRAR NO LABORATÓRIO</span>
        <ArrowRight size={13} aria-hidden="true" />
      </a>
    </div>
  );

  return (
    <section
      ref={sectionRef}
      id="inicio"
      className={`journey ${still ? 'is-still' : 'is-pinned'} ${live ? 'is-live' : ''}`.trim()}
      aria-labelledby="hero-title"
      onPointerMove={still ? undefined : handlePointerMove}
    >
      <div className="journey-sticky">
        <div ref={stageRef} className="journey-stage" aria-hidden="true">
          <picture>
            <source media="(min-aspect-ratio: 6/5)" srcSet="/assets/images/home3d/poster-wide.webp" />
            <img
              className="journey-poster"
              src="/assets/images/home3d/poster-tall.webp"
              alt=""
              width={800}
              height={1000}
              fetchPriority="high"
              decoding="async"
            />
          </picture>
          {still ? null : <canvas ref={canvasRef} className="journey-canvas" />}
        </div>
        <p className="sr-only">{SCENE_DESCRIPTION}</p>

        <div className="journey-copy">
          {title}
          {still ? null : (
            <>
              {school}
              {vitrine}
              {enter}
            </>
          )}
        </div>

        {still ? null : (
          <div className="journey-rail" aria-hidden="true">
            <span className="journey-rail-track">
              <span className="journey-rail-fill" />
            </span>
            <ol className="journey-rail-steps">
              <li data-idx="0">01 Calçada</li>
              <li data-idx="1">02 Arco</li>
              <li data-idx="2">03 Salão</li>
              <li data-idx="3">04 Vitrine</li>
            </ol>
            <span className="journey-rail-temp">−12 °C</span>
          </div>
        )}
      </div>

      {still ? (
        <div className="site-container journey-stack">
          {school}
          {vitrine}
          {enter}
        </div>
      ) : null}
    </section>
  );
}
