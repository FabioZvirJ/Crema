import { useEffect } from 'react';
import { X, ArrowRight } from 'lucide-react';
import type { FlavorItem } from '@/domain/types';
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock';
import { FLAVOR_PHOTO_TRANSITION } from '@/app/viewTransition';
import { buildSafeWhatsAppUrl } from '@/security/safeUrl';
import { SafeExternalLink } from './SafeExternalLink';
import { optimizedPhoto } from '@/components/visuals/optimizedPhoto';
import { TUB_PHOTO_IDS } from '@/domain/flavors';

interface FlavorModalProps {
  readonly flavor: FlavorItem | null;
  readonly onClose: () => void;
}

export function FlavorModal({ flavor, onClose }: FlavorModalProps) {
  useBodyScrollLock(Boolean(flavor));

  useEffect(() => {
    if (!flavor) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [flavor, onClose]);

  if (!flavor) {
    return null;
  }

  const hasTub = TUB_PHOTO_IDS.includes(flavor.id);

  const whatsappHref = buildSafeWhatsAppUrl(
    `Olá, Crema Lab! Gostaria de saber a disponibilidade do sabor ${flavor.name} hoje nas unidades de Curitiba.`
  );

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="flavor-modal-title"
      onClick={onClose}
    >
      <div
        className="modal-card flavor-sheet"
        data-motif={flavor.motif}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="modal-close-btn"
          onClick={onClose}
          aria-label="Fechar detalhes do sabor"
        >
          <X size={18} />
        </button>

        {/* the photographed tub when there is one; a newer flavor shows its scoop until then */}
        <figure
          className={`flavor-sheet-photo ${hasTub ? 'is-studio-tub' : 'is-scoop'}`}
          style={{ viewTransitionName: FLAVOR_PHOTO_TRANSITION }}
        >
          <img
            src={hasTub ? optimizedPhoto(`/assets/images/vitrine/cuba-${flavor.id}.png`) : flavor.scoopImage}
            alt={flavor.name}
            className={`flavor-sheet-img ${hasTub ? 'is-studio-tub-img' : 'is-scoop-img'}`}
            width={hasTub ? 1000 : 640}
            height={640}
            decoding="async"
          />
        </figure>

        <div className="flavor-sheet-content">
          {flavor.dietaryBadges.length > 0 && (
            <p className="flavor-sheet-tags">{flavor.dietaryBadges.join(' · ')}</p>
          )}
          <h2 id="flavor-modal-title" className="flavor-sheet-title">
            {flavor.name}
          </h2>
          <p className="flavor-sheet-lead">{flavor.description}</p>

          {!flavor.onMenu && (
            <p className="flavor-sheet-away">
              Fora da vitrine no momento. Vale perguntar pelo WhatsApp quando ele volta.
            </p>
          )}

          <dl className="flavor-sheet-facts">
            <div>
              <dt>Ingredientes</dt>
              <dd>{flavor.ingredientsText.replace(/^Ingredientes:\s*/i, '')}</dd>
            </div>
            <div>
              <dt>Da casa</dt>
              <dd>{flavor.story}</dd>
            </div>
          </dl>

          <SafeExternalLink href={whatsappHref} className="btn-coral flavor-sheet-cta">
            <span>{flavor.onMenu ? 'PEDIR NO WHATSAPP' : 'PERGUNTAR SE VOLTA'}</span>
            <ArrowRight size={15} />
          </SafeExternalLink>
        </div>
      </div>
    </div>
  );
}
