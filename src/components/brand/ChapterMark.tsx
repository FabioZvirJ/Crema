interface ChapterMarkProps {
  /** Chapter number, rendered as "Nº 01". */
  readonly number: number;
  readonly label: string;
  readonly className?: string;
}

/** Magazine-style chapter numbering: "Nº 01 · A BASE". */
export function ChapterMark({ number, label, className = '' }: ChapterMarkProps) {
  return (
    <p className={`chapter-mark ${className}`.trim()}>
      <span className="chapter-mark-num">Nº {String(number).padStart(2, '0')}</span>
      <span className="chapter-mark-sep" aria-hidden="true" />
      <span className="chapter-mark-label">{label}</span>
    </p>
  );
}
