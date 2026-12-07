import type { ReactNode } from 'react';

type HeadingTag = 'h1' | 'h2' | 'h3';

interface DisplayTitleProps {
  /** One entry per visual line; each line is revealed on its own. Wrap emphasis in <em>. */
  readonly lines: ReadonlyArray<ReactNode>;
  readonly as?: HeadingTag;
  readonly size?: 'xl' | 'l' | 'm';
  /**
   * `load` plays once on mount, `scroll` follows the scroll position,
   * `inview` plays once when `.is-inview` is toggled on an ancestor/self (ideal for sticky stages),
   * `none` is static.
   */
  readonly reveal?: 'load' | 'scroll' | 'inview' | 'none';
  readonly id?: string;
  readonly className?: string;
}

/** Oversized serif title revealed line by line, rising out of a mask. */
export function DisplayTitle({
  lines,
  as: Tag = 'h2',
  size = 'l',
  reveal = 'scroll',
  id,
  className = '',
}: DisplayTitleProps) {
  return (
    <Tag
      id={id}
      className={`display-title display-title--${size} display-title--reveal-${reveal} ${className}`.trim()}
    >
      {lines.map((line, index) => (
        <span key={index} className="display-line" style={{ '--line-index': index } as React.CSSProperties}>
          <span className="display-line-inner">{line}</span>
          {index < lines.length - 1 ? ' ' : null}
        </span>
      ))}
    </Tag>
  );
}
