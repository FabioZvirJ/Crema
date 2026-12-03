import { useRef, type CSSProperties } from 'react';
import { Plus } from 'lucide-react';
import type { FlavorCategory, FlavorItem } from '@/domain/types';
import { FlavorScoop } from '@/components/visuals/FlavorScoop';

const CATEGORY_LABEL: Readonly<Record<Exclude<FlavorCategory, 'todos'>, string>> = Object.freeze({
  gelatos: 'Gelato',
  sorbets: 'Sorbet',
  especiais: 'Especial do Lab',
  cafes: 'Café',
});

interface FlavorCardProps {
  readonly flavor: FlavorItem;
  /** The first card of the grid is the large "vitrine" tile. */
  readonly featured?: boolean;
  /** `scoop` is the card's picture, used as the source of the morph into the modal. */
  readonly onSelect: (flavor: FlavorItem, scoop: HTMLElement | null) => void;
}

export function FlavorCard({ flavor, featured = false, onSelect }: FlavorCardProps) {
  const scoopRef = useRef<HTMLDivElement>(null);
  const style = { '--card-tint': `var(--tint-${flavor.motif})` } as CSSProperties;

  return (
    <article
      className={`vitrine-card ${featured ? 'is-featured' : ''} ${flavor.onMenu ? '' : 'is-off'}`}
      data-motif={flavor.motif}
      style={style}
    >
      <div ref={scoopRef} className="vitrine-card-scoop">
        <FlavorScoop flavor={flavor} className="vitrine-card-scoop-img" />
      </div>

      <div className="vitrine-card-body">
        <p className="vitrine-card-cat">{CATEGORY_LABEL[flavor.category]}</p>
        <h2 className="vitrine-card-title">{flavor.name}</h2>
        <p className="vitrine-card-desc">{flavor.description}</p>
        <p className="vitrine-card-ingredients">{flavor.ingredientsText}</p>
        {featured ? <p className="vitrine-card-story">{flavor.story}</p> : null}
        {!flavor.onMenu && <p className="vitrine-card-off">Indisponível no momento</p>}
      </div>

      {/* Its ::after covers the whole card, so the card is one big, accessible target. */}
      <button
        type="button"
        onClick={() => onSelect(flavor, scoopRef.current)}
        className="vitrine-card-open"
        aria-label={`Ver detalhes de ${flavor.name}`}
      >
        <span className="vitrine-card-open-icon" aria-hidden="true">
          <Plus size={14} strokeWidth={2.2} />
        </span>
      </button>
    </article>
  );
}
