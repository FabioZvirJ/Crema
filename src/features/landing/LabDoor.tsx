import { useEffect, useRef, type MouseEvent } from 'react';
import { ArrowRight } from 'lucide-react';
import { useRouter } from '@/app/router';
import { morphInto } from '@/app/viewTransition';
import { DisplayTitle } from '@/components/brand';
import { preloadLab } from '@/features/lab/experience/loadLab';
import { useNearViewport } from './hooks';

/** Shared by the door's arch and the Lab's stage: walking in, one becomes the other. */
const PORTAL = 'lab-portal';

/**
 * The door to the Lab. The Lab is a page of its own (a full-screen 3D vitrine), so the home
 * only shows its entrance: an arch under the awning, the salon inside, the cacos floor.
 * Walking through it, the arch grows into the vitrine. Laid out like the storefront seen from the
 * pavement: everything centred, the words above, the door standing on the floor.
 */
export function LabDoor() {
  const { navigate } = useRouter();
  const sectionRef = useRef<HTMLElement>(null);
  const frameRef = useRef<HTMLSpanElement>(null);
  const near = useNearViewport(sectionRef, '100% 0px');

  useEffect(() => {
    if (near) void preloadLab().catch(() => undefined);
  }, [near]);

  const enter = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const go = () => morphInto(frameRef.current, PORTAL, () => navigate('/lab'), 'is-entering-lab');
    preloadLab().then(go, go);
  };

  return (
    <section ref={sectionRef} id="lab" className="lab-door relief-facade" aria-labelledby="lab-door-title">
      <div className="lab-door-awning awning" aria-hidden="true" />
      <div className="site-container lab-door-grid">
        <div className="lab-door-copy">
          <p className="lab-door-eyebrow">O laboratório</p>
          <DisplayTitle
            id="lab-door-title"
            size="xl"
            lines={['Entre e monte', <em key="o">o seu gelato.</em>]}
          />
          <p className="lab-door-text">
            A vitrine da Casa do Batel em 3D. Você escolhe olhando as cubas abertas, como no balcão,
            e vê o seu gelato se formar, bola por bola.
          </p>
          <a href="/lab" className="lab-door-cta" onClick={enter}>
            Entrar no laboratório
            <ArrowRight size={18} aria-hidden="true" />
          </a>
        </div>

        <a href="/lab" className="lab-door-arch" aria-hidden="true" tabIndex={-1} onClick={enter}>
          <span ref={frameRef} className="lab-door-frame">
            <img
              src="/assets/images/real/interna-mahani.webp"
              alt=""
              width={801}
              height={1200}
              loading="lazy"
              decoding="async"
            />
          </span>
          <span className="lab-door-sign" aria-hidden="true">
            lab
          </span>
        </a>
      </div>
      <div className="lab-door-floor cacos-band" aria-hidden="true" />
    </section>
  );
}
