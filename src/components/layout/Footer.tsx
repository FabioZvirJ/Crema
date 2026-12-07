import { useState, type FormEvent } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { AppLink } from '@/app/router';
import { BRAND_CONFIG } from '@/config/brand';
import { RATE_LIMIT_POLICIES, SECURITY_LIMITS } from '@/config/security';
import { sanitizeLiveInput, sanitizePlainText } from '@/security/sanitizer';
import { isValidEmail } from '@/security/validation';
import { rateLimiter } from '@/security/rateLimiter';
import { SafeExternalLink } from '@/components/ui/SafeExternalLink';
import { InstagramIcon, TikTokIcon } from '@/components/visuals/BotanicalVectors';
import { CremaWordmark } from '@/components/visuals/BrandLogo';
import { TickRule } from '@/components/brand';
import { CURITIBA_UNITS } from '@/domain/locations';
import { NAV_ITEMS } from './Header';

export function Footer() {
  const [email, setEmail] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);

  const handleNewsletterSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleaned = sanitizePlainText(email, {
      maxLength: SECURITY_LIMITS.MAX_EMAIL_LENGTH,
    }).toLowerCase();

    if (!isValidEmail(cleaned)) {
      setIsSuccess(false);
      setStatusMessage('Informe um e-mail válido.');
      return;
    }

    const rateCheck = rateLimiter.checkAndRecord(RATE_LIMIT_POLICIES.NEWSLETTER);
    if (!rateCheck.allowed) {
      setIsSuccess(false);
      setStatusMessage('Aguarde alguns segundos antes de tentar novamente.');
      return;
    }

    setIsSuccess(true);
    setEmail('');
    setStatusMessage('Inscrição confirmada com sucesso!');
  };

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

            <form className="footer-col footer-newsletter" onSubmit={handleNewsletterSubmit} noValidate>
              <label htmlFor="footer-newsletter-email" className="footer-col-title">
                Receba novidades da Crema
              </label>
              <p className="footer-newsletter-hint">Sabores sazonais e encontros, sem excesso.</p>
              <div className="footer-newsletter-input-wrap">
                <input
                  id="footer-newsletter-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  placeholder="Seu e-mail"
                  value={email}
                  maxLength={SECURITY_LIMITS.MAX_EMAIL_LENGTH}
                  onChange={(e) => {
                    setEmail(
                      sanitizeLiveInput(e.target.value, {
                        maxLength: SECURITY_LIMITS.MAX_EMAIL_LENGTH,
                      })
                    );
                    if (statusMessage) setStatusMessage(null);
                  }}
                  className="footer-newsletter-input"
                />
                <button
                  type="submit"
                  className="footer-newsletter-btn"
                  aria-label="Inscrever-se na newsletter"
                >
                  {isSuccess ? <Check size={14} /> : <ArrowRight size={14} />}
                </button>
              </div>
              {statusMessage && (
                <p
                  role="status"
                  className={`footer-newsletter-feedback ${isSuccess ? 'is-success' : 'is-error'}`}
                >
                  {statusMessage}
                </p>
              )}
            </form>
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
