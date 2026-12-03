import { useMemo, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { FLAVOR_CATEGORIES, FLAVORS_CATALOG } from '@/domain/flavors';
import type { FlavorCategory, FlavorItem } from '@/domain/types';
import { buildSafeWhatsAppUrl } from '@/security/safeUrl';
import { FLAVOR_PHOTO_TRANSITION, morphInto } from '@/app/viewTransition';
import { ArchFrame, DisplayTitle, TickRule } from '@/components/brand';
import { SafeExternalLink } from '@/components/ui/SafeExternalLink';
import { FlavorCard } from './FlavorCard';
import { PhotoCredits } from './PhotoCredits';

interface FlavorsPageProps {
  readonly onSelectFlavor: (flavor: FlavorItem) => void;
}

/** The three scoops standing on the counter in the hero. */
const COUNTER_FLAVORS = ['pistacchio', 'frutas-vermelhas', 'cioccolato'] as const;

function inCategory(flavor: FlavorItem, category: FlavorCategory): boolean {
  return (
    category === 'todos' ||
    flavor.category === category ||
    Boolean(flavor.secondaryCategories?.includes(category as Exclude<FlavorCategory, 'todos'>))
  );
}

export function FlavorsPage({ onSelectFlavor }: FlavorsPageProps) {
  const [selectedCategory, setSelectedCategory] = useState<FlavorCategory>('todos');

  // Flavors available now first, then the ones unavailable at the moment.
  const orderedFlavors = useMemo(
    () => [
      ...FLAVORS_CATALOG.filter((flavor) => flavor.onMenu),
      ...FLAVORS_CATALOG.filter((flavor) => !flavor.onMenu),
    ],
    []
  );

  const filteredFlavors = useMemo(
    () => orderedFlavors.filter((flavor) => inCategory(flavor, selectedCategory)),
    [orderedFlavors, selectedCategory]
  );

  const stats = useMemo(
    () => ({
      total: FLAVORS_CATALOG.length,
      onMenu: FLAVORS_CATALOG.filter((f) => f.onMenu).length,
      sorbets: FLAVORS_CATALOG.filter((f) => inCategory(f, 'sorbets')).length,
    }),
    []
  );

  const counter = COUNTER_FLAVORS.map((id) => FLAVORS_CATALOG.find((f) => f.id === id)).filter(
    (flavor): flavor is FlavorItem => Boolean(flavor?.scoopImage)
  );

  const seasonalWhatsappHref = buildSafeWhatsAppUrl(
    'Olá, Crema Lab! Quais são as Criações Sazonais da Semana disponíveis hoje?'
  );

  const openFlavor = (flavor: FlavorItem, scoop: HTMLElement | null) =>
    morphInto(scoop, FLAVOR_PHOTO_TRANSITION, () => onSelectFlavor(flavor));

  return (
    <div className="vitrine-page">
      <section className="vitrine-hero" aria-labelledby="vitrine-title">
        <div className="site-container vitrine-hero-grid">
          <div className="vitrine-hero-copy">
            <p className="vitrine-eyebrow">A vitrine · feita hoje</p>
            <DisplayTitle
              as="h1"
              id="vitrine-title"
              size="l"
              reveal="load"
              lines={['Nossos', <em key="sabores">Sabores</em>]}
            />
            <p className="vitrine-lead">
              Gelato artesanal, fresco e autoral feito todos os dias em pequenos lotes.
            </p>
            <dl className="vitrine-stats">
              <div>
                <dt>sabores na casa</dt>
                <dd>{stats.total}</dd>
              </div>
              <div>
                <dt>na vitrine hoje</dt>
                <dd>{stats.onMenu}</dd>
              </div>
              <div>
                <dt>sorbets sem laticínios</dt>
                <dd>{stats.sorbets}</dd>
              </div>
            </dl>
          </div>

          <div className="vitrine-counter" aria-hidden="true">
            <div className="vitrine-counter-scoops">
              {counter.map((flavor, index) => (
                <img
                  key={flavor.id}
                  src={flavor.scoopImage}
                  alt=""
                  className="vitrine-counter-scoop"
                  style={{ '--i': index } as React.CSSProperties}
                  decoding="async"
                />
              ))}
            </div>
            <TickRule tone="strong" className="vitrine-counter-rule" />
          </div>
        </div>
      </section>

      <section id="sabores-catalogo" className="vitrine-catalog" aria-label="Catálogo de Sabores">
        <div className="site-container">
          <div className="vitrine-toolbar">
            <div className="vitrine-filters" role="tablist" aria-label="Filtrar sabores por categoria">
              {FLAVOR_CATEGORIES.map((cat) => {
                const isActive = selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    id={`vitrine-tab-${cat.id}`}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-controls="vitrine-grid"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`vitrine-chip ${isActive ? 'is-active' : ''}`}
                  >
                    <span>{cat.label}</span>
                    {cat.sublabel && <span className="vitrine-chip-sub">{cat.sublabel}</span>}
                  </button>
                );
              })}
            </div>
            <p className="vitrine-count" aria-live="polite">
              {filteredFlavors.length} {filteredFlavors.length === 1 ? 'sabor' : 'sabores'}
            </p>
          </div>

          <div
            id="vitrine-grid"
            className="vitrine-grid"
            role="tabpanel"
            aria-labelledby={`vitrine-tab-${selectedCategory}`}
          >
            {filteredFlavors.map((flavor, index) => (
              <FlavorCard
                key={flavor.id}
                flavor={flavor}
                featured={index === 0}
                onSelect={openFlavor}
              />
            ))}
          </div>
        </div>
      </section>

      <section className="vitrine-seasonal" aria-labelledby="seasonal-heading">
        <TickRule tone="strong" />
        <div className="site-container vitrine-seasonal-grid">
          <ArchFrame
            src="/assets/images/real/cremalab-outubro.webp"
            alt="Copinho artesanal Crema Lab com gelato sazonal de Zucca Caramellata"
            width={1024}
            height={1536}
            size="sm"
            position="50% 45%"
          />
          <div className="vitrine-seasonal-copy">
            <p className="vitrine-eyebrow">Edição limitada</p>
            <h2 id="seasonal-heading" className="vitrine-seasonal-title">
              Criações <em>sazonais</em> da semana
            </h2>
            <p>
              Feitas em pequenos lotes no nosso laboratório, enquanto dura a fruta. Pergunte o que
              está na vitrine hoje.
            </p>
            <SafeExternalLink href={seasonalWhatsappHref} className="btn-coral">
              <span>PEDIR PELO WHATSAPP</span>
              <ArrowRight size={14} aria-hidden="true" />
            </SafeExternalLink>
          </div>
        </div>
        <TickRule tone="strong" />
      </section>

      <PhotoCredits />
    </div>
  );
}
