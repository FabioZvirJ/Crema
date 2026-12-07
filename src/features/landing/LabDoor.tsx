import { useRef, type MouseEvent } from 'react';
import { ArrowRight } from 'lucide-react';
import { useRouter } from '@/app/router';
import { morphInto } from '@/app/viewTransition';
import { DisplayTitle } from '@/components/brand';
import { preloadLab } from '@/features/lab/experience/loadLab';

/** Shared by the door's arch and the Lab's stage: walking in, one becomes the other. */
const PORTAL = 'lab-portal';

/**
 * The door to the Lab. The Lab is a page of its own (a full-screen 3D vitrine), so the home
 * only shows its entrance: an arch under the awning, the salon inside, the cacos floor.
 * Walking through it, the arch grows into the vitrine.
 * Words on one side, the door standing on the floor on the other, all within one screen.
 */
export function LabDoor() {
  const { navigate } = useRouter();
  const frameRef = useRef<HTMLSpanElement>(null);

  const warm = () => {
    void preloadLab().catch(() => undefined);
  };

  const enter = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const go = () => morphInto(frameRef.current, PORTAL, () => navigate('/lab'), 'is-entering-lab');
    preloadLab().then(go, go);
  };

  return (
    <section id="lab" className="lab-door relief-facade" aria-labelledby="lab-door-title">
      <div className="lab-door-awning awning" aria-hidden="true" />
      <div className="site-container lab-door-grid">
        <div className="lab-door-copy">
          <p className="lab-door-eyebrow">O laboratório</p>
          <DisplayTitle
            id="lab-door-title"
            size="l"
            lines={['Entre e monte', <em key="o">o seu gelato.</em>]}
          />
          <p className="lab-door-text">
            A vitrine da Casa do Batel em 3D. Você escolhe olhando as cubas abertas, como no balcão,
            e vê o seu gelato se formar, bola por bola.
          </p>
          <ul className="lab-door-specs">
            <li>14 cubas</li>
            <li>Casquinha ou copinho</li>
            <li>Até 3 bolas</li>
          </ul>
          <a href="/lab" className="lab-door-cta" onMouseEnter={warm} onFocus={warm} onClick={enter}>
            Entrar no laboratório
            <ArrowRight size={18} aria-hidden="true" />
          </a>
        </div>

        <a href="/lab" className="lab-door-arch" aria-hidden="true" tabIndex={-1} onMouseEnter={warm} onClick={enter}>
          <span ref={frameRef} className="lab-door-frame">
            {/* a still of the Lab itself: the door shows what is behind it */}
            <img
              src="/assets/images/home3d/lab-vitrine.webp"
              alt=""
              width={640}
              height={896}
              loading="lazy"
              decoding="async"
            />
          </span>
        </a>
      </div>
      <div className="lab-door-floor cacos-band" aria-hidden="true" />
    </section>
  );
}
