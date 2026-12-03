import { ArrowRight, Plus } from 'lucide-react';
import { AppLink } from '@/app/router';
import { ArchFrame, ChapterMark, DisplayTitle, TickRule, TintSection } from '@/components/brand';
import { FLAVORS_CATALOG } from '@/domain/flavors';
import { STORY_ACTS, splitEmphasis, type StoryAct } from '@/domain/storyActs';
import type { FlavorItem } from '@/domain/types';
import { StoryStage } from './StoryStage';
import { useActiveAct } from './useActiveAct';

function TitleLine({ line }: { readonly line: string }) {
  return (
    <>
      {splitEmphasis(line).map((segment, index) =>
        segment.em ? <em key={index}>{segment.text}</em> : <span key={index}>{segment.text}</span>
      )}
    </>
  );
}

/** Plain-language description of the gelato on the stage, for screen readers. */
function describeAssembly(activeIndex: number): string {
  const layers = STORY_ACTS.slice(0, activeIndex + 1).map((act) => act.layer.label.toLowerCase());
  return `Ilustração: um gelato sendo montado. Camadas até agora: ${layers.join(', ')}.`;
}

function AssemblyTicket({ activeIndex }: { readonly activeIndex: number }) {
  return (
    <div className="assembly-ticket">
      <div className="assembly-ticket-head">
        <span>Ficha da montagem</span>
        <span className="assembly-ticket-count">
          {String(activeIndex + 1).padStart(2, '0')}/{String(STORY_ACTS.length).padStart(2, '0')}
        </span>
      </div>
      <TickRule variant="ruler" />
      <ol className="assembly-ticket-list">
        {STORY_ACTS.map((act, index) => (
          <li
            key={act.id}
            className={`assembly-ticket-row ${index <= activeIndex ? 'is-done' : ''} ${
              index === activeIndex ? 'is-current' : ''
            }`}
          >
            <span className="assembly-ticket-num">{String(index + 1).padStart(2, '0')}</span>
            <span className="assembly-ticket-label">{act.layer.label}</span>
            <span className="assembly-ticket-dot" aria-hidden="true" />
          </li>
        ))}
      </ol>
    </div>
  );
}

function ActPanel({
  act,
  isActive,
  onSelectFlavor,
}: {
  readonly act: StoryAct;
  readonly isActive: boolean;
  readonly onSelectFlavor: (flavor: FlavorItem) => void;
}) {
  const flavor = act.layer.flavorId
    ? FLAVORS_CATALOG.find((item) => item.id === act.layer.flavorId)
    : undefined;
  const headingId = `story-act-${act.id}`;

  return (
    <article className={`story-act ${isActive ? 'is-active' : ''}`} aria-labelledby={headingId}>
      <ChapterMark number={act.number} label={act.mark} />
      <DisplayTitle
        id={headingId}
        size="m"
        lines={act.titleLines.map((line) => (
          <TitleLine key={line} line={line} />
        ))}
      />
      <div className="story-act-body">
        {act.body.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </div>

      <div className="story-act-footer">
        {flavor ? (
          <button type="button" className="story-layer-chip" onClick={() => onSelectFlavor(flavor)}>
            <Plus size={12} strokeWidth={2} aria-hidden="true" />
            <span>
              Camada {String(act.number).padStart(2, '0')}: <strong>{act.layer.label}</strong>
            </span>
          </button>
        ) : (
          <span className="story-layer-chip is-static">
            Camada {String(act.number).padStart(2, '0')}: <strong>{act.layer.label}</strong>
          </span>
        )}
        {act.cta ? (
          <AppLink to={act.cta.to} className="story-act-cta">
            <span>{act.cta.label}</span>
            <ArrowRight size={13} aria-hidden="true" />
          </AppLink>
        ) : null}
      </div>

      {act.photo ? (
        <ArchFrame
          src={act.photo.src}
          alt={act.photo.alt}
          width={act.photo.width}
          height={act.photo.height}
          position={act.photo.position}
          size="sm"
          className="story-act-photo"
        />
      ) : null}
    </article>
  );
}

/**
 * "A Montagem": a sticky stage builds the gelato layer by layer while the acts scroll past.
 * Scrolling back takes the layers off again.
 */
export function GelatoStory({ onSelectFlavor }: { readonly onSelectFlavor: (flavor: FlavorItem) => void }) {
  const { activeIndex, register } = useActiveAct(STORY_ACTS.length);
  const active = STORY_ACTS[activeIndex] ?? STORY_ACTS[0]!;

  return (
    <TintSection
      tint={active.tint}
      strength={active.tint === 'burgundy' ? 10 : 16}
      className="story"
      aria-label="A montagem do gelato e a história da Crema Lab"
    >
      <div className="site-container story-grid">
        <div className="story-stage-col">
          <div className="story-stage-sticky">
            <StoryStage scene={active.scene} description={describeAssembly(activeIndex)} />
            <AssemblyTicket activeIndex={activeIndex} />
          </div>
        </div>

        <div className="story-acts">
          {STORY_ACTS.map((act, index) => (
            <div key={act.id} ref={register(index)} className="story-act-slot">
              <ActPanel act={act} isActive={index === activeIndex} onSelectFlavor={onSelectFlavor} />
            </div>
          ))}
        </div>
      </div>
    </TintSection>
  );
}
