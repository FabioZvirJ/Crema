import { useRef } from 'react';
import type { FlavorItem } from '@/domain/types';
import { EditorialCursor } from './EditorialCursor';
import { HeroJourney } from './HeroJourney';
import { Horarios } from './Horarios';
import { ContatoSection, EncontrosSection } from './Embedded';
import { usePageProgress } from './hooks';
import { LabDoor } from './LabDoor';
import { Montagem } from './Montagem';
import { NamesWall } from './NamesWall';
import { Sobre } from './Sobre';

/**
 * The whole site as one page. The old routes still exist, but each one is just a place to
 * scroll to (see sectionForRoute): /sabores is the gallery, /lab its own page (the door is here), and so on.
 */
export function LandingPage({ onSelectFlavor }: { readonly onSelectFlavor: (flavor: FlavorItem) => void }) {
  const progressRef = useRef<HTMLDivElement>(null);
  usePageProgress(progressRef);

  return (
    <div className="landing">
      <div ref={progressRef} className="page-progress" aria-hidden="true" />
      <EditorialCursor />
      <HeroJourney />
      <Sobre />
      <Montagem onSelectFlavor={onSelectFlavor} />
      <NamesWall onSelectFlavor={onSelectFlavor} />
      <LabDoor />
      <Horarios />
      <EncontrosSection />
      <ContatoSection />
    </div>
  );
}
