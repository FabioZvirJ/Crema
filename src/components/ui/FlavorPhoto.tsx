import type { FlavorItem } from '@/domain/types';
import { FlavorScoop } from '@/components/visuals/FlavorScoop';

interface FlavorPhotoProps {
  readonly flavor: FlavorItem;
  readonly className: string;
}

/**
 * Renders the flavor portrait inside FlavorModal using the exact same visual language
 * as the Galeria arch niche (real Crema Lab photograph or bespoke atelier plate).
 */
export function FlavorPhoto({ flavor, className }: FlavorPhotoProps) {
  return <FlavorScoop flavor={flavor} className={className} />;
}
