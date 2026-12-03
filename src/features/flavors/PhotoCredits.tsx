import { FLAVORS_CATALOG } from '@/domain/flavors';
import { SafeExternalLink } from '@/components/ui/SafeExternalLink';

/** Attribution for the openly licensed scoop photos (CC BY / BY-SA require it). */
export function PhotoCredits() {
  const credited = FLAVORS_CATALOG.filter((flavor) => flavor.scoopCredit);
  if (credited.length === 0) return null;

  return (
    <section className="vitrine-credits" aria-labelledby="vitrine-credits-title">
      <div className="site-container">
        <details>
          <summary id="vitrine-credits-title">Créditos das fotos dos sabores</summary>
          <ul>
            {credited.map((flavor) => {
              const credit = flavor.scoopCredit!;
              return (
                <li key={flavor.id}>
                  <strong>{flavor.name}:</strong>{' '}
                  <SafeExternalLink href={credit.sourceUrl}>“{credit.title}”</SafeExternalLink>, por{' '}
                  {credit.author},{' '}
                  {credit.licenseUrl ? (
                    <SafeExternalLink href={credit.licenseUrl}>{credit.license}</SafeExternalLink>
                  ) : (
                    credit.license
                  )}
                </li>
              );
            })}
          </ul>
        </details>
      </div>
    </section>
  );
}
