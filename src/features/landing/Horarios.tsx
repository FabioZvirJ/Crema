import { useState } from 'react';
import { ArrowUpRight, MapPin, MessageCircle } from 'lucide-react';
import { ArchFrame } from '@/components/brand';
import { SafeExternalLink } from '@/components/ui/SafeExternalLink';
import { CURITIBA_UNITS } from '@/domain/locations';
import { UNIT_HOURS, localTime, networkStatus, openStatus } from '@/domain/hours';
import { buildSafeWhatsAppUrl } from '@/security/safeUrl';
import { HorariosMap, type UnitId } from './HorariosMap';
import { useNow } from './hooks';

/** "Aberto até 22h." as the loudest line of the page, always true for the minute you read it. */
export function Horarios() {
  const now = localTime(useNow());
  const network = networkStatus(now);
  const [active, setActive] = useState<UnitId | null>(null);
  const choose = (id: UnitId | null) => setActive((current) => (id === current ? null : id));

  return (
    <section id="unidades" className="horarios has-scallop" aria-labelledby="horarios-title">
      <div className="site-container">
        <header className="horarios-head">
          <p className="horarios-eyebrow">Três endereços em Curitiba</p>
          <h2 id="horarios-title" className="horarios-status" aria-live="polite">
            {network.open ? (
              <>
                <span className="horarios-pulse" aria-hidden="true" />
                {network.label}.
              </>
            ) : (
              <>{network.label}.</>
            )}
          </h2>
          <p className="horarios-sub">
            <strong>3</strong>
            <span>casas, o mesmo gelato.</span>
          </p>
        </header>

        <HorariosMap active={active} onSelect={choose} />

        <ul className="horarios-grid">
          {CURITIBA_UNITS.map((unit) => {
            const week = UNIT_HOURS[unit.id];
            const status = week ? openStatus(week, now) : null;
            const whatsapp = buildSafeWhatsAppUrl(`Olá! Vou passar na Crema Lab ${unit.name}. Vocês estão abertos?`);
            return (
              <li key={unit.id} className={`horarios-card ${active === unit.id ? 'is-active' : ''}`}>
                {unit.image ? (
                  <ArchFrame
                    src={unit.image}
                    alt={`Crema Lab ${unit.name}`}
                    width={801}
                    height={1200}
                    position={unit.imagePosition}
                    size="md"
                    outlined={false}
                    shape="rect"
                  />
                ) : null}
                <div className="horarios-card-body">
                  {status ? (
                    <p className={`horarios-pill ${status.open ? 'is-open' : ''}`}>
                      <span className="horarios-pill-dot" aria-hidden="true" />
                      {status.label}
                    </p>
                  ) : null}
                  <h3 className="horarios-card-title">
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
                  <p className="horarios-line">
                    <MapPin size={14} aria-hidden="true" />
                    <span>{unit.address}</span>
                  </p>
                  <p className="horarios-hours">
                    {unit.hoursPrimary}
                    {unit.hoursSecondary ? <br /> : null}
                    {unit.hoursSecondary}
                  </p>
                  <div className="horarios-actions">
                    <SafeExternalLink
                      href={unit.mapsUrl}
                      className="horarios-btn"
                      aria-label={`Como chegar à Crema Lab ${unit.name}`}
                    >
                      <span>ROTA</span>
                      <ArrowUpRight size={13} aria-hidden="true" />
                    </SafeExternalLink>
                    <SafeExternalLink
                      href={whatsapp}
                      className="horarios-btn is-ghost"
                      aria-label={`Chamar a Crema Lab ${unit.name} no WhatsApp`}
                    >
                      <MessageCircle size={13} aria-hidden="true" />
                      <span>WHATSAPP</span>
                    </SafeExternalLink>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
