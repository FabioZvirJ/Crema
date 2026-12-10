import { useRef, type CSSProperties, type MouseEvent, type PointerEvent } from 'react';
import { ArrowRight } from 'lucide-react';
import { useRouter } from '@/app/router';
import { morphInto } from '@/app/viewTransition';
import { DisplayTitle } from '@/components/brand';
import { CremaRippleOverlay } from '@/components/visuals/CremaRippleOverlay';
import { FLAVORS_CATALOG } from '@/domain/flavors';
import { preloadLab } from '@/features/lab/experience/loadLab';
import { useReveal } from './hooks';

/** Shared by the door's arch and the Lab's stage: walking in, one becomes the other. */
const PORTAL = 'lab-portal';

/** The flavors that can be served today. */
const ON_MENU = FLAVORS_CATALOG.slice(0, 14).filter((flavor) => flavor.onMenu);

/**
 * The door to the Lab. The Lab is a page of its own (a full-screen 3D vitrine), so the home
 * shows its entrance: the terracotta facade with its diamond relief, an arch with a real Crema
 * vitrine inside, the cacos floor. Walking through, the arch grows into the vitrine.
 */
export function LabDoor() {
  const { navigate } = useRouter();
  const sectionRef = useRef<HTMLElement>(null);
  const frameRef = useRef<HTMLSpanElement>(null);
  const revealed = useReveal(sectionRef, '-8% 0px');

  const warm = () => {
    void preloadLab().catch(() => undefined);
  };

  const trackLight = (event: PointerEvent<HTMLAnchorElement>) => {
    if (event.pointerType === 'touch') return;
    const frame = frameRef.current;
    if (!frame) return;
    const rect = frame.getBoundingClientRect();
    const mx = ((event.clientX - rect.left) / rect.width) * 100;
    const my = ((event.clientY - rect.top) / rect.height) * 100;
    frame.style.setProperty('--mx', `${mx.toFixed(1)}%`);
    frame.style.setProperty('--my', `${my.toFixed(1)}%`);
  };

  const enter = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const go = () => morphInto(frameRef.current, PORTAL, () => navigate('/lab'), 'is-entering-lab');
    preloadLab().then(go, go);
  };

  return (
    <section
      ref={sectionRef}
      id="lab"
      className={`lab-door relief-facade ${revealed ? 'is-revealed' : ''}`.trim()}
      aria-labelledby="lab-door-title"
    >
      <div className="site-container lab-door-grid">
        <div className="lab-door-copy" data-reveal>
          <p className="lab-door-eyebrow">O laboratório</p>
          <DisplayTitle
            id="lab-door-title"
            size="l"
            lines={['Comece pelo sabor', <em key="o">que te chamou.</em>]}
          />
          <p className="lab-door-text">
            A vitrine da Casa do Batel em 3D: você escolhe olhando as cubas abertas, como no balcão,
            e vê o seu gelato se formar, bola por bola.
          </p>
          <ul className="lab-door-specs">
            <li>{ON_MENU.length} na vitrine hoje</li>
            <li>Casquinha ou copinho</li>
            <li>Até 3 bolas</li>
          </ul>
          <a href="/lab" className="lab-door-cta" onMouseEnter={warm} onFocus={warm} onClick={enter}>
            Entrar no laboratório
            <ArrowRight size={18} aria-hidden="true" />
          </a>
        </div>

        <a
          href="/lab"
          className="lab-door-arch"
          aria-hidden="true"
          tabIndex={-1}
          data-reveal
          style={{ '--reveal-d': '120ms' } as CSSProperties}
          onMouseEnter={warm}
          onPointerMove={trackLight}
          onClick={enter}
        >
          <span ref={frameRef} className="lab-door-frame">
            {/* a real photo of a Crema vitrine: the gelato under an arch, on the cacos floor */}
            <img
              src="/assets/images/real/interna-mahani.webp"
              alt=""
              width={801}
              height={1200}
              loading="lazy"
              decoding="async"
            />
            <CremaRippleOverlay src="/assets/images/real/interna-mahani.webp" position="50% 62%" />
          </span>
        </a>
      </div>

      {/* the cacos floor of the house */}
      <div className="lab-door-floor cacos-band" aria-hidden="true" />
    </section>
  );
}
