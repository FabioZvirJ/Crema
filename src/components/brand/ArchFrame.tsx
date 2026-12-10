import { CremaRippleOverlay } from '@/components/visuals/CremaRippleOverlay';

interface ArchFrameProps {
  readonly src: string;
  readonly alt: string;
  readonly width: number;
  readonly height: number;
  readonly size?: 'sm' | 'md' | 'lg' | 'xl';
  /** CSS object-position for the photo inside the arch. */
  readonly position?: string;
  readonly caption?: string;
  /** Draws the thin offset outline around the arch, as on the collab slide. */
  readonly outlined?: boolean;
  /** The arch is the signature of three places only; everywhere else a photo is a plain rectangle. */
  readonly shape?: 'arch' | 'rect';
  readonly priority?: boolean;
  readonly className?: string;
  /** Shared-element name for View Transitions (e.g. a flavor photo moving into its modal). */
  readonly transitionName?: string;
}

/** A real photograph inside the Crema arch. */
export function ArchFrame({
  src,
  alt,
  width,
  height,
  size = 'md',
  position,
  caption,
  outlined = true,
  shape = 'arch',
  priority = false,
  className = '',
  transitionName,
}: ArchFrameProps) {
  return (
    <figure
      className={`arch-frame arch-frame--${size} ${outlined ? 'arch-frame--outlined' : ''} ${shape === 'rect' ? 'arch-frame--rect' : ''} ${className}`.trim()}
    >
      <div
        className="arch-frame-window"
        style={transitionName ? { viewTransitionName: transitionName } : undefined}
      >
        <img
          src={src}
          alt={alt}
          width={width}
          height={height}
          className="arch-frame-img"
          style={position ? { objectPosition: position } : undefined}
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : undefined}
          decoding="async"
        />
        <CremaRippleOverlay src={src} position={position} />
      </div>
      {caption ? <figcaption className="arch-frame-caption">{caption}</figcaption> : null}
    </figure>
  );
}
