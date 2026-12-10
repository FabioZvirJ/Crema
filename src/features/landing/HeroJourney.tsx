import { holdOpening, isWarming } from '@/app/warmup';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { ArrowRight } from 'lucide-react';
import { AppLink, useRouter } from '@/app/router';
import { morphInto } from '@/app/viewTransition';
import { DisplayTitle } from '@/components/brand';
import { FLAVORS_CATALOG, VITRINE_FLAVORS } from '@/domain/flavors';
import { BEATS, actAt, beatOpacity, copySideAt, smooth, splitScroll } from '@/features/home3d/journey';
import { springTo } from '@/features/lab/scene/math';
import { preloadLab } from '@/features/lab/experience/loadLab';
import { supportsWebGL } from '@/features/lab/scene/useGelatoScene';
import type { BatelScene } from '@/features/home3d/BatelScene';
import { usePrefersReducedMotion, useScrollProgress } from './hooks';

/** Shared by this stage and the Lab's: walking in, one becomes the other. */
const PORTAL = 'lab-portal';

/** What the sighted see in the canvas, for everyone else. */
const SCENE_DESCRIPTION =
  'Maquete animada da casa da Crema Lab no Batel, em Curitiba: a fachada terracota com toldos ocre, a porta em arco, a vitrine com os gelatos e, ao fundo, o arco iluminado do laboratório.';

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
 * you scroll, the camera takes four acts in one take: the facade, the arch of the door, a travelling
 * along the vitrine and the invitation at the arch of the lab. The 3D is lazy (the poster is the LCP) and everything that matters is
 * real HTML on top: the title, the line about the school, the count of flavors and the way in.
 *
 * Reduced motion, low-end devices and missing WebGL get the poster and the same copy, stacked.
 */
/** The chalkboard on the sidewalk names the house; it never states an hour that could be wrong. */
const BOARD = ['gelato', 'feito na casa', 'café · lab'] as const;

/** Wide screens, where the scene sits in a frame beside the copy (keep in step with hero-journey.css). */
const FRAMED_QUERY = '(min-width: 821px) and (min-aspect-ratio: 6/5)';

/**
 * Between two chapters the photo slides across the screen. Meanwhile the number of the chapter to
 * come stands large where its text will appear, so the cream half is never just empty.
 */
const INTERLUDES = [
  { prev: 'fachada', next: 'escola', num: '02', label: 'O arco', side: 'right' },
  { prev: 'escola', next: 'vitrine', num: '03', label: 'A vitrine', side: 'left' },
  { prev: 'vitrine', next: 'entrar', num: '04', label: 'O convite', side: 'right' },
] as const;

interface ScrollParts {
  readonly beats: Map<string, HTMLElement>;
  readonly actions: Map<string, HTMLElement>;
  readonly interludes: Map<string, HTMLElement>;
  readonly caption: HTMLElement | null;
}

function findScrollParts(section: HTMLElement): ScrollParts {
  const beats = new Map<string, HTMLElement>();
  const actions = new Map<string, HTMLElement>();
  for (const beat of BEATS) {
    const el = section.querySelector<HTMLElement>(`[data-beat="${beat.id}"]`);
    if (!el) continue;
    beats.set(beat.id, el);
    const a = el.querySelector<HTMLElement>('[data-actions]');
    if (a) actions.set(beat.id, a);
  }
  const interludes = new Map<string, HTMLElement>();
  for (const gap of INTERLUDES) {
    const el = section.querySelector<HTMLElement>(`[data-interlude="${gap.num}"]`);
    if (el) interludes.set(gap.num, el);
  }
  return { beats, actions, interludes, caption: section.querySelector<HTMLElement>('[data-finale]') };
}

/** Touches the DOM only when the value really changes (it runs on every frame of the scroll). */
function setInert(el: HTMLElement, inert: boolean): void {
  if (el.inert !== inert) el.inert = inert;
}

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
  const finaleRef = useRef(0);
  const sideRef = useRef(0);
  const [live, setLive] = useState(false);


  // everything the scroll moves (camera, lines, frame, sides) follows one eased value, so a wheel
  // notch glides instead of jumping, and the copy never runs ahead of the camera
  // what the scroll touches, looked up once per section instead of on every frame
  const partsRef = useRef<{ section: HTMLElement; still: boolean; parts: ScrollParts } | null>(null);
  const framedQuery = useRef<MediaQueryList | null>(null);

  const applyScroll = (scrolled: number) => {
    const section = sectionRef.current;
    // wide screens get the finale: the vitrine opens to the whole screen at the end
    framedQuery.current ??= window.matchMedia(FRAMED_QUERY);
    const framed = framedQuery.current.matches;
    const { walk: p, finale } = splitScroll(scrolled, framed);
    // and the chapters alternate sides, the scene sliding across to make room
    const side = framed ? copySideAt(p) : 0;
    progressRef.current = p;
    finaleRef.current = finale;
    sideRef.current = side;
    // already eased here, so the scene takes it as it is (one smoothing for camera and copy)
    sceneRef.current?.setProgress(p, true);
    sceneRef.current?.setFinale(finale);
    sceneRef.current?.setCopySide(side);
    if (!section) return;
    // (the chapters are remounted when `still` flips, so it is part of the key)
    const cached = partsRef.current;
    if (cached?.section !== section || cached.still !== still) {
      partsRef.current = { section, still, parts: findScrollParts(section) };
    }
    const parts = partsRef.current!.parts;
    // the veil behind the copy is there only while a chapter is on screen
    let veil = 0;
    for (const beat of BEATS) {
      const el = parts.beats.get(beat.id);
      if (!el) continue;
      const opacity = beatOpacity(p, beat.id);
      el.style.setProperty('--beat', opacity.toFixed(3));
      if (beat.id !== 'title') veil = Math.max(veil, opacity);
      // a line comes in from below and leaves upwards, with the scroll
      const leaving = p > beat.hold;
      el.style.setProperty('--beat-y', `${((leaving ? -1 : 1) * (1 - opacity) * 1.6).toFixed(3)}rem`);
      // the links of a line that is not on screen must not take the focus
      const actions = parts.actions.get(beat.id);
      if (actions) setInert(actions, opacity < 0.5 || finale > 0.5);
    }
    // once the walk is under way the column stays covered between chapters too: a veil that came
    // and went with each line showed the scene through it as a ghost behind the steps
    veil = Math.max(veil, smooth(0.12, 0.16, p));
    for (const gap of INTERLUDES) {
      const el = parts.interludes.get(gap.num);
      if (!el) continue;
      const from = BEATS.find((b) => b.id === gap.prev)!.hold;
      const to = BEATS.find((b) => b.id === gap.next)!.fadeIn;
      const inGap = p > from && p < to;
      // shown while neither chapter is, and (on wide screens) only as the cream opens on its side
      const open = !framed ? 1 : gap.side === 'right' ? side : 1 - side;
      const shown = inGap
        ? (1 - Math.max(beatOpacity(p, gap.prev), beatOpacity(p, gap.next))) * open * (1 - finale)
        : 0;
      el.style.setProperty('--gap', shown.toFixed(3));
      // and drifts up a little through the gap, slower than the scroll
      const t = inGap ? (p - from) / (to - from) : 0;
      el.style.setProperty('--gap-y', `${((0.5 - t) * 3).toFixed(3)}rem`);
    }
    section.style.setProperty('--veil', veil.toFixed(3));
    section.style.setProperty('--finale', finale.toFixed(3));
    section.style.setProperty('--side', side.toFixed(3));
    if (parts.caption) setInert(parts.caption, finale < 0.5);
    section.style.setProperty('--journey-p', p.toFixed(4));
    section.dataset.step = String(actAt(p));
  };
  const applyRef = useRef(applyScroll);
  applyRef.current = applyScroll;
  const easing = useRef({ spring: { x: 0, v: 0 }, target: 0, frame: 0, last: 0, started: false });

  useScrollProgress(
    sectionRef,
    (scrolled) => {
      const e = easing.current;
      e.target = scrolled;
      if (!e.started) {
        // the first reading lands at once: a page opened halfway down must not glide from the top
        e.started = true;
        e.spring.x = scrolled;
        applyRef.current(scrolled);
        return;
      }
      if (e.frame) return;
      e.last = performance.now();
      const step = (now: number) => {
        // a slow device still gets there: up to a tenth of a second per frame
        const dt = Math.min(0.1, (now - e.last) / 1000);
        e.last = now;
        // a soft critically damped spring: about a third of a second behind, so a wheel notch
        // glides; a little quicker when the scroll jumps far (a link to a section), so it never drags
        const gap = Math.abs(e.target - e.spring.x);
        springTo(e.spring, e.target, gap > 0.15 ? 7 : gap > 0.05 ? 4.4 : 3.3, dt);
        const settled = Math.abs(e.target - e.spring.x) < 0.00015 && Math.abs(e.spring.v) < 0.0004;
        if (settled) {
          e.spring.x = e.target;
          e.spring.v = 0;
        }
        applyRef.current(e.spring.x);
        e.frame = settled ? 0 : requestAnimationFrame(step);
      };
      e.frame = requestAnimationFrame(step);
    },
    !still
  );

  useEffect(() => {
    const e = easing.current;
    return () => {
      if (e.frame) cancelAnimationFrame(e.frame);
    };
  }, []);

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

    // behind the opening awning the house is built at once and holds the awning until it is fully
    // prepared; otherwise (a later visit to the home within the page) it waits for an idle moment
    const warming = isWarming();
    let settle: () => void = () => undefined;
    let startLater = 0;
    holdOpening(new Promise<void>((resolve) => (settle = resolve)));

    const boot = () => {
      import('@/features/home3d/BatelScene')
        .then(({ BatelScene: Scene }) => {
          if (cancelled) return;
          try {
            const phone = isPhone();
            scene = new Scene(canvas, {
              flavorIds: VITRINE_FLAVORS.map((f) => f.id),
              reducedMotion: false,
              lowPower: phone,
            });
          } catch {
            settle();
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
          scene.setOpen(true, BOARD);
          scene.setProgress(progressRef.current, true);
          scene.setFinale(finaleRef.current);
          scene.setCopySide(sideRef.current);
          setLive(true);
          // under the awning nobody sees the loop: the GPU goes to compiling and uploading first, and
          // the walk starts once everything is ready (or when the awning gives up waiting)
          const begin = () => {
            if (!cancelled) scene?.start();
          };
          if (warming) {
            startLater = window.setTimeout(begin, 10000);
          } else {
            begin();
          }
          void scene.whenReady().then(
            () => {
              begin();
              settle();
            },
            () => {
              begin();
              settle();
            },
          );
        })
        .catch(settle);
    };

    let handle = 0;
    const useIdle = !warming && 'requestIdleCallback' in window;
    if (useIdle) handle = window.requestIdleCallback(boot, { timeout: 2000 });
    else handle = window.setTimeout(boot, warming ? 0 : 600);

    return () => {
      cancelled = true;
      settle();
      window.clearTimeout(startLater);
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
      {/* for whoever came for the address: the houses and their hours, one click away */}
      <p className="hero-visit">
        <AppLink to="/unidades">
          <span>Batel · Barigui · Mueller</span>
          <span className="hero-visit-cta">horários e endereços</span>
          <ArrowRight size={12} aria-hidden="true" />
        </AppLink>
      </p>
    </div>
  );

  const chapter = (
    id: string,
    side: 'left' | 'right',
    number: string,
    label: string,
    line: React.ReactNode,
    actions?: React.ReactNode
  ) => (
    <div className="journey-beat journey-chapter" data-beat={id} data-side={side}>
      <p className="journey-mark">
        <span className="journey-mark-num">{number}</span>
        <span className="journey-mark-rule" aria-hidden="true" />
        <span>{label}</span>
      </p>
      <p className="journey-line">{line}</p>
      {actions}
    </div>
  );

  const facade = chapter(
    'fachada',
    'left',
    '01',
    'A calçada',
    <>
      Uma fachada de <em>micélio,</em> com textura de casquinha.
    </>
  );

  const school = chapter(
    'escola',
    'right',
    '02',
    'O arco',
    <>
      Uma casa em Curitiba, <em>uma escola</em> de Brescia.
    </>
  );

  const vitrine = chapter(
    'vitrine',
    'left',
    '03',
    'A vitrine',
    <>
      {flavorCount} receitas na carta, <em>feitas aqui</em> do zero.
    </>
  );

  const enter = chapter(
    'entrar',
    'right',
    '04',
    'O convite',
    <>
      Agora é a sua vez <em>de montar o gelato.</em>
    </>,
    <div className="hero-actions" data-actions>
      <a href="/lab" className="btn-coral" onClick={enterLab}>
        <span>ENTRAR NO LABORATÓRIO</span>
        <ArrowRight size={13} aria-hidden="true" />
      </a>
      {still ? null : (
        <span className="journey-scroll" aria-hidden="true">
          ou continue descendo
        </span>
      )}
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
              {facade}
              {school}
              {vitrine}
              {enter}
              {INTERLUDES.map((gap) => (
                <div
                  key={gap.num}
                  className="journey-interlude"
                  data-interlude={gap.num}
                  data-side={gap.side}
                  aria-hidden="true"
                >
                  <span className="journey-interlude-num">{gap.num}</span>
                  <span className="journey-interlude-label">{gap.label}</span>
                </div>
              ))}
              {/* the finale: the invitation again, as a caption under the whole-screen vitrine */}
              <div className="journey-finale" data-finale inert>
                <p className="journey-finale-line">
                  Agora é a sua vez <em>de montar o gelato.</em>
                </p>
                <a href="/lab" className="btn-coral" onClick={enterLab}>
                  <span>ENTRAR NO LABORATÓRIO</span>
                  <ArrowRight size={13} aria-hidden="true" />
                </a>
              </div>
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
              <li data-idx="2">03 Vitrine</li>
              <li data-idx="3">04 Convite</li>
            </ol>
            <span className="journey-rail-temp">−12 °C</span>
          </div>
        )}
      </div>

      {still ? (
        <div className="site-container journey-stack">
          {facade}
          {school}
          {vitrine}
          {enter}
        </div>
      ) : null}
    </section>
  );
}
