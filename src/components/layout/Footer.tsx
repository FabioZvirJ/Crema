import { ArrowRight } from 'lucide-react';
import { AppLink } from '@/app/router';
import { BRAND_CONFIG } from '@/config/brand';
import { buildSafeWhatsAppUrl } from '@/security/safeUrl';
import { SafeExternalLink } from '@/components/ui/SafeExternalLink';
import { InstagramIcon, TikTokIcon } from '@/components/visuals/BotanicalVectors';
import { CremaWordmark } from '@/components/visuals/BrandLogo';
import { TickRule } from '@/components/brand';
import { CURITIBA_UNITS } from '@/domain/locations';
import { NAV_ITEMS } from './Header';

export function Footer() {
  const whatsappHref = buildSafeWhatsAppUrl('Olá, Crema Lab! Quero saber dos sabores da semana.');

  return (
    <footer className="site-footer">
      <div className="site-container">
        <div className="footer-ticket">
          <TickRule tone="strong" />
          <div className="footer-ticket-head">
            <span>Ficha da casa · −12 °C</span>
            <span>Batel · Curitiba · PR</span>
          </div>

          <div className="footer-grid">
            <div className="footer-col footer-col-brand">
              <AppLink to="/" className="footer-brand" aria-label="Crema Lab — Página Inicial">
                <CremaWordmark className="footer-brand-wordmark" />
              </AppLink>
              <p className="footer-motto">{BRAND_CONFIG.handwrittenMotto}</p>
              <p className="footer-tagline">{BRAND_CONFIG.tagline}</p>
              <div className="footer-socials">
                <SafeExternalLink
                  href={BRAND_CONFIG.instagramUrl}
                  className="footer-social-icon"
                  aria-label="Instagram da Crema Lab"
                >
                  <InstagramIcon size={15} />
                </SafeExternalLink>
                <SafeExternalLink
                  href={BRAND_CONFIG.tiktokUrl}
                  className="footer-social-icon"
                  aria-label="TikTok da Crema Lab"
                >
                  <TikTokIcon size={15} />
                </SafeExternalLink>
              </div>
            </div>

            <div className="footer-col">
              <p className="footer-col-title">Endereços</p>
              <ul className="footer-units">
                {CURITIBA_UNITS.map((unit) => (
                  <li key={unit.id}>
                    <strong>{unit.name}</strong>
                    <span>{unit.hoursPrimary}</span>
                  </li>
                ))}
              </ul>
            </div>

            <nav className="footer-col" aria-label="Links do Rodapé">
              <p className="footer-col-title">Navegar</p>
              <ul className="footer-nav">
                {NAV_ITEMS.map((item) => (
                  <li key={item.to}>
                    <AppLink to={item.to} className="footer-nav-link">
                      {item.label}
                    </AppLink>
                  </li>
                ))}
              </ul>
            </nav>

            {/* an invitation to the channels that exist, not a sign-up form with nowhere to send */}
            <div className="footer-col footer-follow">
              <p className="footer-col-title">Novidades da Crema</p>
              <p className="footer-follow-hint">Sabores sazonais e encontros saem primeiro por aqui.</p>
              <SafeExternalLink href={BRAND_CONFIG.instagramUrl} className="footer-follow-link">
                <span>Seguir {BRAND_CONFIG.instagramHandle}</span>
                <ArrowRight size={14} aria-hidden="true" />
              </SafeExternalLink>
              <SafeExternalLink href={whatsappHref} className="footer-follow-link">
                <span>Chamar no WhatsApp</span>
                <ArrowRight size={14} aria-hidden="true" />
              </SafeExternalLink>
            </div>
          </div>

          <div className="footer-perforation" aria-hidden="true" />

          <div className="footer-bottom">
            <span>{BRAND_CONFIG.city}</span>
            <span>© {BRAND_CONFIG.copyrightYear} Crema Lab. Todos os direitos reservados.</span>
            <span>Feito com calor, em pequenos lotes.</span>
          </div>
        </div>
      </div>

      <p className="footer-giant" aria-hidden="true">
        crema lab
      </p>
    </footer>
  );
}
