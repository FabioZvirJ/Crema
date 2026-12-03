interface TickRuleProps {
  /** `band` = ticks between two rules (the tea-tin / slide border); `ruler` = ticks only. */
  readonly variant?: 'band' | 'ruler';
  /** `soft` follows the text color at low contrast; `strong` is fully opaque. */
  readonly tone?: 'soft' | 'strong';
  readonly className?: string;
}

/**
 * The fine tick band from the Crema × Catherine slide. Reads both as a tea-tin border and as the
 * graduation of a lab beaker, so it ties the editorial and the Lab sides of the brand together.
 * Pure CSS, decorative only.
 */
export function TickRule({ variant = 'band', tone = 'soft', className = '' }: TickRuleProps) {
  return (
    <div
      aria-hidden="true"
      className={`tick-rule tick-rule--${variant} tick-rule--${tone} ${className}`.trim()}
    />
  );
}
