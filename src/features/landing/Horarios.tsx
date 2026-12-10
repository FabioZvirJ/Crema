import { useRef, useState, type CSSProperties } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { SafeExternalLink } from '@/components/ui/SafeExternalLink';
import { CremaRippleOverlay } from '@/components/visuals/CremaRippleOverlay';
import { CURITIBA_UNITS } from '@/domain/locations';
import { buildSafeWhatsAppUrl } from '@/security/safeUrl';
import { useReveal } from './hooks';
import { HorariosMap, type UnitId } from './HorariosMap';

/**
 * The three houses in one screen: the list on one side, the real map on the other. Choosing a
 * house in the list shows it on the map, and the other way round.
 */
export function Horarios() {
  const sectionRef = useRef<HTMLElement>(null);
  const revealed = useReveal(sectionRef, '-8% 0px');
  const [active, setActive] = useState<UnitId | null>(null);
  const choose = (id: UnitId | null) => setActive((current) => (id === current ? null : id));

  return (
    <section
      ref={sectionRef}
      id="unidades"
      className={`horarios ${revealed ? 'is-revealed' : ''}`.trim()}
      aria-labelledby="horarios-title"
    >
      <div className="site-container horarios-layout">
        <div className="horarios-side">
          <header className="horarios-head" data-reveal>
            <p className="horarios-eyebrow">Três endereços em Curitiba</p>
            <h2 id="horarios-title" className="horarios-title">
              <strong>3</strong>
              <span>casas, o mesmo gelato.</span>
            </h2>
          </header>

          <ul className="horarios-list">
            {CURITIBA_UNITS.map((unit, index) => (
              <li
                key={unit.id}
                className={`horarios-house ${active === unit.id ? 'is-active' : ''}`.trim()}
                data-reveal
                style={{ '--reveal-d': `${80 + index * 75}ms` } as CSSProperties}
              >
                {unit.image ? (
                  <div className="horarios-thumb-wrap">
                    <img
                      className="horarios-thumb"
                      src={unit.image}
                      alt=""
                      width={801}
                      height={1200}
                      loading="lazy"
                      decoding="async"
                      style={unit.imagePosition ? { objectPosition: unit.imagePosition } : undefined}
                    />
                    <CremaRippleOverlay src={unit.image} position={unit.imagePosition} />
                  </div>
                ) : null}
                <div className="horarios-house-body">
                  <h3 className="horarios-house-name">
                    <button
                      type="button"
                      className="horarios-card-locate"
                      aria-pressed={active === unit.id}
                      aria-label={`${unit.name}: mostrar no mapa`}
                      onClick={() => choose(unit.id)}
                    >
                      <span className="horarios-card-pin" aria-hidden="true">
                        {unit.mapPinCode}
                      </span>
                      {unit.name}
                    </button>
                  </h3>
                  <p className="horarios-address">{unit.address.replace(/,\s*Curitiba\s*-\s*PR$/, '')}</p>
                  <p className="horarios-hours">
                    {unit.hoursPrimary}
                    {unit.hoursSecondary ? ` · ${unit.hoursSecondary}` : null}
                  </p>
                  <p className="horarios-links">
                    <SafeExternalLink href={unit.mapsUrl} aria-label={`Como chegar à Crema Lab ${unit.name}`}>
                      Rota
                      <ArrowUpRight size={13} aria-hidden="true" />
                    </SafeExternalLink>
                    <SafeExternalLink
                      href={buildSafeWhatsAppUrl(`Olá! Tenho uma dúvida sobre a Crema Lab ${unit.name}.`)}
                      aria-label={`Chamar a Crema Lab ${unit.name} no WhatsApp`}
                    >
                      WhatsApp
                      <ArrowUpRight size={13} aria-hidden="true" />
                    </SafeExternalLink>
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="horarios-map-wrap" data-reveal style={{ '--reveal-d': '160ms' } as CSSProperties}>
          <HorariosMap active={active} onSelect={choose} />
        </div>
      </div>
    </section>
  );
}
