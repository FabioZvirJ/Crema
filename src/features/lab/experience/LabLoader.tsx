/**
 * Editorial loading curtain shown while entering `/lab` and booting the 3D Batel counter.
 * Mirrors the brand's arch geometry, warm cream ground, ochre scalloped valance and −12 °C craft note.
 */
export function LabLoader({
  leaving = false,
  status = 'Preparando a vitrine de 14 cubas…',
}: {
  readonly leaving?: boolean;
  readonly status?: string;
}) {
  return (
    <div
      className={`lab-loader ${leaving ? 'is-leaving' : ''}`.trim()}
      role="status"
      aria-live="polite"
      aria-label="Carregando o laboratório da Crema Lab"
    >
      <div className="lab-loader-valance" aria-hidden="true" />
      <div className="lab-loader-arch">
        <p className="lab-loader-eyebrow">Casa do Batel · −12 °C</p>
        <p className="lab-loader-word">
          crema <em>lab</em>
        </p>
        <div className="lab-loader-meter" aria-hidden="true">
          <span className="lab-loader-bar" />
        </div>
        <p className="lab-loader-status">{status}</p>
      </div>
    </div>
  );
}
