import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Mail,
  MessageCircle,
  AlertCircle,
} from 'lucide-react';
import { BRAND_CONFIG } from '@/config/brand';
import { RATE_LIMIT_POLICIES, SECURITY_LIMITS } from '@/config/security';
import { sanitizeLiveInput } from '@/security/sanitizer';
import {
  validateContactForm,
  type ContactFormPayload,
  type InquiryCategory,
} from '@/security/validation';
import { rateLimiter } from '@/security/rateLimiter';
import { buildSafeWhatsAppUrl } from '@/security/safeUrl';
import { SafeExternalLink } from '@/components/ui/SafeExternalLink';
import { InstagramIcon } from '@/components/visuals/SocialIcons';

const INQUIRY_TABS: ReadonlyArray<{
  readonly id: InquiryCategory;
  readonly label: string;
}> = Object.freeze([
  { id: 'eventos-casamentos', label: 'Eventos & Casamentos' },
  { id: 'corporativo', label: 'Corporativo' },
  { id: 'fale-com-o-lab', label: 'Fale com o Lab' },
]);

/** The message the form writes, ready in WhatsApp: the subject by its name, empty fields left out. */
function buildOrderMessageUrl(payload: ContactFormPayload): string {
  const subject = INQUIRY_TABS.find((tab) => tab.id === payload.category)?.label ?? payload.category;
  return buildSafeWhatsAppUrl(
    [
      `Olá, Crema Lab! Vim pelo site. Assunto: ${subject}.`,
      `• Nome: ${payload.name}`,
      payload.email ? `• E-mail: ${payload.email}` : '',
      payload.phone ? `• Telefone: ${payload.phone}` : '',
      payload.eventDetails ? `• Evento: ${payload.eventDetails}` : '',
      `• Mensagem: ${payload.message}`,
    ]
      .filter(Boolean)
      .join('\n')
  );
}

/** The contact block: the channels on one side, the form that writes a WhatsApp message on the other. */
export function ContactPage() {
  const [category, setCategory] = useState<InquiryCategory>('eventos-casamentos');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [eventDetails, setEventDetails] = useState('');
  const [message, setMessage] = useState('');
  const [websiteHoneypot, setWebsiteHoneypot] = useState('');

  const [errors, setErrors] = useState<
    Partial<Record<keyof ContactFormPayload | 'form', string>>
  >({});
  const [submittedPayload, setSubmittedPayload] =
    useState<ContactFormPayload | null>(null);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmittedPayload(null);

    const validation = validateContactForm({
      category,
      name,
      email,
      phone,
      eventDetails,
      message,
      websiteHoneypot,
    });

    if (!validation.valid || !validation.sanitizedData) {
      setErrors(validation.errors);
      return;
    }

    const rateCheck = rateLimiter.checkAndRecord(RATE_LIMIT_POLICIES.CONTACT_FORM);
    if (!rateCheck.allowed) {
      const waitSeconds = Math.ceil(rateCheck.retryAfterMs / 1000);
      setErrors({
        form: `Muitas tentativas recentes. Por favor, aguarde ${waitSeconds}s antes de enviar novamente.`,
      });
      return;
    }

    setErrors({});
    setSubmittedPayload(validation.sanitizedData);
    // one step: the message opens in WhatsApp right away (the banner keeps a link in case a
    // pop-up blocker stops it; with noopener, window.open cannot tell us)
    window.open(buildOrderMessageUrl(validation.sanitizedData), '_blank', 'noopener,noreferrer');
    setName('');
    setEmail('');
    setPhone('');
    setEventDetails('');
    setMessage('');
  };

  const whatsappDirectHref = buildSafeWhatsAppUrl(
    'Olá, Crema Lab! Gostaria de conversar sobre eventos e encomendas em Curitiba.'
  );

  const submittedWhatsappHref = submittedPayload
    ? buildOrderMessageUrl(submittedPayload)
    : whatsappDirectHref;

  return (
    <div className="contact-ticket">
      <div className="contact-ticket-head" aria-hidden="true">
        <span>Comanda · contato</span>
        <span>Curitiba · PR</span>
      </div>
      <div className="contact-intro">
        <h2 id="contato-title" className="contact-title">
          Vamos <em>conversar?</em>
        </h2>
        <p className="contact-lead">Dúvidas, encontros ou o Carretino no seu evento.</p>

        <ul className="contact-channels">
          <li>
            <SafeExternalLink href={whatsappDirectHref} className="contact-channel">
              <MessageCircle size={18} strokeWidth={1.6} aria-hidden="true" />
              <span className="contact-channel-name">WhatsApp</span>
              <span className="contact-channel-value">{BRAND_CONFIG.whatsappDisplay}</span>
            </SafeExternalLink>
          </li>
          <li>
            <SafeExternalLink href={BRAND_CONFIG.instagramUrl} className="contact-channel">
              <InstagramIcon size={18} />
              <span className="contact-channel-name">Instagram</span>
              <span className="contact-channel-value">{BRAND_CONFIG.instagramHandle}</span>
            </SafeExternalLink>
          </li>
          <li>
            <SafeExternalLink href={`mailto:${BRAND_CONFIG.email}`} className="contact-channel">
              <Mail size={18} strokeWidth={1.6} aria-hidden="true" />
              <span className="contact-channel-name">E-mail</span>
              <span className="contact-channel-value">{BRAND_CONFIG.emailDisplay}</span>
            </SafeExternalLink>
          </li>
        </ul>
      </div>

      <div className="contact-perforation" aria-hidden="true" />

      <div id="contato-formulario" className="contact-form-card">
        <div
          className="contact-category-tabs"
          role="tablist"
          aria-label="Tipo de atendimento"
        >
          {INQUIRY_TABS.map((tab) => {
            const isSelected = category === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => {
                  setCategory(tab.id);
                  setErrors({});
                }}
                className={`contact-tab-pill ${isSelected ? 'active' : ''}`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <form onSubmit={handleSubmit} noValidate className="contact-form">
          {/* Honeypot anti-bot field (hidden from screen readers and visual users) */}
          <div className="sr-only" aria-hidden="true">
            <label htmlFor="contact-website-hp">Não preencha este campo</label>
            <input
              id="contact-website-hp"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={websiteHoneypot}
              onChange={(e) => setWebsiteHoneypot(e.target.value)}
            />
          </div>

          <div className="contact-row-two">
            <div className="contact-field-group">
              <label htmlFor="contact-name" className="contact-label">
                Nome
              </label>
              <input
                id="contact-name"
                name="name"
                type="text"
                autoComplete="name"
                required
                maxLength={SECURITY_LIMITS.MAX_NAME_LENGTH}
                value={name}
                onChange={(e) =>
                  setName(
                    sanitizeLiveInput(e.target.value, {
                      maxLength: SECURITY_LIMITS.MAX_NAME_LENGTH,
                    })
                  )
                }
                aria-invalid={Boolean(errors.name)}
                aria-describedby={errors.name ? 'err-name' : undefined}
                className="contact-input"
              />
              {errors.name && (
                <span id="err-name" className="contact-field-error" role="alert">
                  {errors.name}
                </span>
              )}
            </div>

            <div className="contact-field-group">
              <label htmlFor="contact-email" className="contact-label">
                E-mail <span className="contact-label-optional">(opcional)</span>
              </label>
              <input
                id="contact-email"
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                maxLength={SECURITY_LIMITS.MAX_EMAIL_LENGTH}
                value={email}
                onChange={(e) =>
                  setEmail(
                    sanitizeLiveInput(e.target.value, {
                      maxLength: SECURITY_LIMITS.MAX_EMAIL_LENGTH,
                    })
                  )
                }
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? 'err-email' : undefined}
                className="contact-input"
              />
              {errors.email && (
                <span id="err-email" className="contact-field-error" role="alert">
                  {errors.email}
                </span>
              )}
            </div>
          </div>

          <div className="contact-row-two">
            <div className="contact-field-group">
              <label htmlFor="contact-phone" className="contact-label">
                Telefone <span className="contact-label-optional">(opcional)</span>
              </label>
              <input
                id="contact-phone"
                name="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                maxLength={SECURITY_LIMITS.MAX_PHONE_LENGTH}
                value={phone}
                onChange={(e) =>
                  setPhone(
                    sanitizeLiveInput(e.target.value, {
                      maxLength: SECURITY_LIMITS.MAX_PHONE_LENGTH,
                    })
                  )
                }
                aria-invalid={Boolean(errors.phone)}
                aria-describedby={errors.phone ? 'err-phone' : undefined}
                className="contact-input"
              />
              {errors.phone && (
                <span id="err-phone" className="contact-field-error" role="alert">
                  {errors.phone}
                </span>
              )}
            </div>

            <div className="contact-field-group">
              <label htmlFor="contact-event" className="contact-label">
                Seu Evento
              </label>
              <input
                id="contact-event"
                name="eventDetails"
                type="text"
                placeholder="Data, local, convidados"
                maxLength={SECURITY_LIMITS.MAX_EVENT_DETAILS_LENGTH}
                value={eventDetails}
                onChange={(e) =>
                  setEventDetails(
                    sanitizeLiveInput(e.target.value, {
                      maxLength: SECURITY_LIMITS.MAX_EVENT_DETAILS_LENGTH,
                    })
                  )
                }
                aria-invalid={Boolean(errors.eventDetails)}
                aria-describedby={errors.eventDetails ? 'err-event' : undefined}
                className="contact-input"
              />
              {errors.eventDetails && (
                <span id="err-event" className="contact-field-error" role="alert">
                  {errors.eventDetails}
                </span>
              )}
            </div>
          </div>

          <div className="contact-field-group">
            <label htmlFor="contact-message" className="contact-label">
              Mensagem
            </label>
            <textarea
              id="contact-message"
              name="message"
              rows={2}
              required
              maxLength={SECURITY_LIMITS.MAX_MESSAGE_LENGTH}
              value={message}
              onChange={(e) =>
                setMessage(
                  sanitizeLiveInput(e.target.value, {
                    maxLength: SECURITY_LIMITS.MAX_MESSAGE_LENGTH,
                    preserveNewlines: true,
                  })
                )
              }
              aria-invalid={Boolean(errors.message)}
              aria-describedby={errors.message ? 'err-message' : undefined}
              className="contact-textarea"
            />
            {errors.message && (
              <span id="err-message" className="contact-field-error" role="alert">
                {errors.message}
              </span>
            )}
          </div>

          {errors.form && (
            <div className="contact-banner-error" role="alert">
              <AlertCircle size={15} />
              <span>{errors.form}</span>
            </div>
          )}

          {submittedPayload && (
            <div className="contact-banner-success" role="status">
              <div className="contact-banner-head">
                <CheckCircle2 size={16} />
                <span>Abrimos o WhatsApp com a sua mensagem.</span>
              </div>
              <p>É só tocar em enviar por lá. Se ele não abriu:</p>
              <SafeExternalLink
                href={submittedWhatsappHref}
                className="contact-banner-link"
              >
                <span>Abrir o WhatsApp</span>
                <ArrowRight size={12} />
              </SafeExternalLink>
            </div>
          )}

          <div className="contact-submit-row">
            <button type="submit" className="btn-coral btn-contact-submit">
              ENVIAR PELO WHATSAPP
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
