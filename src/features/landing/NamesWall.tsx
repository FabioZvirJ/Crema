import { DisplayTitle } from '@/components/brand';
import { FLAVORS_CATALOG } from '@/domain/flavors';
import type { FlavorItem } from '@/domain/types';

/** Flavor names, as real text: a button each, so screen readers and search engines get them. */
function NameRow({
  flavors,
  onSelect,
  reverse,
}: {
  readonly flavors: ReadonlyArray<FlavorItem>;
  readonly onSelect: (flavor: FlavorItem) => void;
  readonly reverse?: boolean;
}) {
  const names = (interactive: boolean) =>
    flavors.map((flavor) => (
      <li key={flavor.id} className="names-item">
        {interactive ? (
          <button
            type="button"
            className="names-name"
            aria-label={`Ver detalhes de ${flavor.name}`}
            onClick={() => onSelect(flavor)}
          >
            {flavor.name.toLowerCase()}
          </button>
        ) : (
          <span className="names-name" aria-hidden="true">
            {flavor.name.toLowerCase()}
          </span>
        )}
        <i className="names-dot" aria-hidden="true">
          ✱
        </i>
      </li>
    ));
  return (
    <div className={`names-row ${reverse ? 'is-reverse' : ''}`}>
      <ul className="names-run">{names(true)}</ul>
      <ul className="names-run" aria-hidden="true">
        {names(false)}
      </ul>
    </div>
  );
}

/** "Sem cardápio na parede": every name at once, moving. A tap opens the flavor. */
export function NamesWall({ onSelectFlavor }: { readonly onSelectFlavor: (flavor: FlavorItem) => void }) {
  const half = Math.ceil(FLAVORS_CATALOG.length / 2);
  const top = FLAVORS_CATALOG.slice(0, half);
  const bottom = FLAVORS_CATALOG.slice(half);

  return (
    <section id="sabores" className="names has-scallop" aria-labelledby="names-title">
      <div className="site-container names-head">
        <p className="names-eyebrow">A carta completa</p>
        <DisplayTitle
          id="names-title"
          size="m"
          reveal="none"
          lines={[`${FLAVORS_CATALOG.length} sabores,`, <em key="c">nenhuma pressa.</em>]}
        />
      </div>

      <div className="names-wall">
        <NameRow flavors={top} onSelect={onSelectFlavor} />
        <NameRow flavors={bottom} onSelect={onSelectFlavor} reverse />
      </div>

      <div className="site-container names-foot">
        <p className="names-advice">Escolher faz parte da pausa.</p>
        <p className="names-note">Toque num nome para ver ingredientes e notas da chef.</p>
      </div>
    </section>
  );
}
