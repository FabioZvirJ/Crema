import type { CSSProperties, ReactNode, Ref } from 'react';

export type BrandTint =
  | 'cream'
  | 'pistachio'
  | 'caramel'
  | 'cacao'
  | 'amarena'
  | 'lemon'
  | 'berries'
  | 'terracotta'
  | 'ochre'
  | 'burgundy';

/** CSS value for a tint token (`cream` means no wash). */
export function tintVar(tint: BrandTint): string {
  return tint === 'cream' ? 'var(--bg-cream)' : `var(--tint-${tint})`;
}

interface TintSectionProps extends React.HTMLAttributes<HTMLElement> {
  readonly tint: BrandTint;
  /** How much of the tint is mixed into the cream background, in percent. */
  readonly strength?: number;
  readonly children: ReactNode;
  /** React 19 passes `ref` as a plain prop. */
  readonly ref?: Ref<HTMLElement>;
}

/**
 * A section washed with a flavor tint. The tint is a registered custom property, so changing it
 * (e.g. when the next gelato layer arrives) cross-fades the background.
 */
export function TintSection({ tint, strength = 14, className = '', style, children, ...rest }: TintSectionProps) {
  const vars = {
    '--section-tint': tintVar(tint),
    '--tint-strength': `${strength}%`,
    ...style,
  } as CSSProperties;
  return (
    <section {...rest} className={`tint-section ${className}`.trim()} style={vars}>
      {children}
    </section>
  );
}
