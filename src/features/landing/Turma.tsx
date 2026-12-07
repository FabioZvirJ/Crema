import { ArrowUpRight } from 'lucide-react';
import { DisplayTitle } from '@/components/brand';
import { SafeExternalLink } from '@/components/ui/SafeExternalLink';
import { BRAND_CONFIG } from '@/config/brand';
import { INSTAGRAM_FEED } from '@/domain/content';

const TILTS = [-2.6, 1.8, -1.2, 2.4, -1.8];

/** Real moments, as snapshots pinned to the wall. */
export function Turma() {
  return (
    <section id="turma" className="turma" aria-labelledby="turma-title">
      <div className="site-container">
        <header className="turma-head">
          <DisplayTitle
            id="turma-title"
            size="m"
            lines={['Quem passa', <em key="a">por aqui.</em>]}
          />
          <SafeExternalLink href={BRAND_CONFIG.instagramUrl} className="turma-link">
            <span>{BRAND_CONFIG.instagramHandle}</span>
            <ArrowUpRight size={14} aria-hidden="true" />
          </SafeExternalLink>
        </header>

        <ul className="turma-wall">
          {INSTAGRAM_FEED.map((post, index) => (
            <li
              key={post.id}
              className="turma-snap"
              style={{ '--tilt': `${TILTS[index % TILTS.length]}deg` } as React.CSSProperties}
            >
              <SafeExternalLink href={BRAND_CONFIG.instagramUrl} aria-label={post.caption}>
                <img src={post.image} alt={post.alt} loading="lazy" decoding="async" />
                <span className="turma-caption">{post.caption}</span>
              </SafeExternalLink>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
