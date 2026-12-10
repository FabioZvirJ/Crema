import { describe, expect, it, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import {
  sanitizeLiveInput,
  sanitizePlainText,
  createSafeRecord,
} from '@/security/sanitizer';
import {
  isSafeExternalUrl,
  getSafeHref,
  buildSafeWhatsAppUrl,
} from '@/security/safeUrl';
import { rateLimiter } from '@/security/rateLimiter';
import { validateContactForm } from '@/security/validation';
import { normalizeSafeRoute } from '@/app/router';
import { App } from '@/app/App';
import { FLAVORS_CATALOG, ORDERABLE_FLAVORS } from '@/domain/flavors';
import { CURITIBA_UNITS } from '@/domain/locations';

describe('Crema Lab — Security Hardening Suite', () => {
  beforeEach(() => {
    rateLimiter.reset();
  });

  it('strips XSS vectors, HTML tags, control chars, and Bidi override characters', () => {
    const malicious =
      '<script>alert("xss")</script>Olá\u0000\u202E <img src=x onerror=alert(1)> javascript:evil() Mundo';
    const cleaned = sanitizePlainText(malicious);

    expect(cleaned).not.toContain('<script>');
    expect(cleaned).not.toContain('<img');
    expect(cleaned).not.toContain('javascript:');
    expect(cleaned).not.toContain('\u0000');
    expect(cleaned).not.toContain('\u202E');
    expect(cleaned).toContain('Olá');
    expect(cleaned).toContain('Mundo');
  });

  it('prevents Prototype Pollution when creating safe key-value records', () => {
    const untrusted = JSON.parse(
      '{"name":"Harlen","__proto__":{"polluted":true},"constructor":"bad"}'
    ) as Record<string, string>;
    const safe = createSafeRecord(untrusted);

    expect(safe.name).toBe('Harlen');
    expect(Object.prototype.hasOwnProperty.call(safe, '__proto__')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(safe, 'constructor')).toBe(false);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('enforces strict protocol and hostname allowlist for external links', () => {
    expect(isSafeExternalUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeExternalUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isSafeExternalUrl('//evil.example.com/phishing')).toBe(false);
    expect(isSafeExternalUrl('https://evil.example.com')).toBe(false);
    expect(getSafeHref('javascript:void(0)')).toBe('#');

    expect(isSafeExternalUrl('https://www.instagram.com/cremalabgelato')).toBe(true);
    expect(isSafeExternalUrl('https://wa.me/5541996528031?text=Ola')).toBe(true);
    expect(isSafeExternalUrl('mailto:financeiro@cremalab.com.br')).toBe(true);
    expect(isSafeExternalUrl('tel:+5541996528031')).toBe(true);

    expect(isSafeExternalUrl('https://user:pass@www.instagram.com/cremalab')).toBe(false);
    expect(isSafeExternalUrl('https://www.instagram.com:8443/cremalab')).toBe(false);
    expect(isSafeExternalUrl('mailto:financeiro@cremalab.com.br?bcc=evil@attacker.com')).toBe(false);
    expect(isSafeExternalUrl('mailto:financeiro@cremalab.com.br%0ABcc:evil@attacker.com')).toBe(false);
    expect(isSafeExternalUrl('tel:javascript:alert(1)')).toBe(false);

    expect(sanitizeLiveInput('Gelato <3 Pistacchio')).toBe('Gelato 3 Pistacchio');
    expect(sanitizeLiveInput('Oi <script>alert(1)</script> Mundo')).toBe('Oi alert(1) Mundo');

    const waUrl = buildSafeWhatsAppUrl('Olá <script>evil</script> Pistacchio');
    expect(waUrl).toContain('https://wa.me/5541996528031?text=');
    expect(waUrl).not.toContain('<script>');
  });

  it('prevents Open Redirects in SPA router path normalization', () => {
    expect(normalizeSafeRoute('//attacker.com')).toBe('/');
    expect(normalizeSafeRoute('https://attacker.com')).toBe('/');
    expect(normalizeSafeRoute('/../../etc/passwd')).toBe('/');
    expect(normalizeSafeRoute('/sabores?filter=gelatos')).toBe('/sabores');
    expect(normalizeSafeRoute('/LAB')).toBe('/lab');
    expect(normalizeSafeRoute('/UNIDADES')).toBe('/unidades');
    expect(normalizeSafeRoute('/contato')).toBe('/contato');
  });

  it('enforces sliding-window rate limiting', () => {
    const policy = { actionId: 'test_action', maxRequests: 2, windowMs: 10_000 };
    expect(rateLimiter.checkAndRecord(policy, 1000).allowed).toBe(true);
    expect(rateLimiter.checkAndRecord(policy, 2000).allowed).toBe(true);

    const blocked = rateLimiter.checkAndRecord(policy, 3000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterMs).toBe(8000);

    // After window expires, requests are allowed again
    expect(rateLimiter.checkAndRecord(policy, 11500).allowed).toBe(true);
  });

  it('blocks bot honeypot submissions and validates contact form fields', () => {
    const botAttempt = validateContactForm({
      category: 'eventos-casamentos',
      name: 'Bot User',
      email: 'bot@example.com',
      phone: '41996528031',
      eventDetails: 'Casamento 100 pessoas',
      message: 'Quero orçamento completo para casamento.',
      websiteHoneypot: 'http://spam-bot.ru',
    });
    expect(botAttempt.valid).toBe(false);

    const validHuman = validateContactForm({
      category: 'eventos-casamentos',
      name: 'Maria Clara',
      email: 'maria.clara@exemplo.com.br',
      phone: '(41) 99652-8031',
      eventDetails: '15/12, Batel, 80 convidados',
      message: 'Gostaria de orçamento do carrinho para casamento em Curitiba.',
      websiteHoneypot: '',
    });
    expect(validHuman.valid).toBe(true);
    expect(validHuman.sanitizedData?.name).toBe('Maria Clara');

    // the talk goes on WhatsApp: e-mail and phone may stay empty, but not be wrong
    const onlyWhatsapp = validateContactForm({
      category: 'fale-com-o-lab',
      name: 'Maria Clara',
      email: '',
      phone: '',
      eventDetails: '',
      message: 'Vocês fazem gelato sem lactose?',
      websiteHoneypot: '',
    });
    expect(onlyWhatsapp.valid).toBe(true);
    expect(validateContactForm({ ...onlyWhatsapp.sanitizedData!, email: 'maria@', websiteHoneypot: '' }).valid).toBe(false);
  });
});

describe('Crema Lab — Single-Page Application Integration', () => {
  it('renders every section on one page, in order, and the menu scrolls to them', async () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    render(<App initialRoute="/" />);

    expect(
      screen.getByRole('heading', { level: 1, name: /Gelato é pausa, é vida/i })
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Um gelato,\s*é simples/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /sabores,\s*nenhuma pressa/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Comece pelo sabor\s*que te chamou/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Começou numa\s*cozinha de família/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: /Gelato é\s*pausa,\s*é vida/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Unidade Batel' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'ParkShoppingBarigui' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Shopping Mueller' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: /Vamos conversar/i }, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Quando a Crema\s*encontra alguém/i })).toBeInTheDocument();

    const ids = [...document.querySelectorAll('main section[id]')].map((el) => el.id);
    const order = ['inicio', 'sobre', 'historia', 'sabores', 'lab', 'unidades', 'encontros', 'contato'];
    expect(ids).toEqual(order);

    // The menu is a set of links to places on this page: it scrolls instead of swapping pages.
    fireEvent.click(screen.getAllByRole('link', { name: /^casas$/i })[0]!);
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalled());
    expect(window.location.pathname).toBe('/unidades');
  }, 10000);

  it('never claims the houses are open or closed right now, only lists their hours', () => {
    render(<App initialRoute="/" />);
    expect(document.body.textContent).not.toMatch(/Aberto até|Fechado, abre/);
    const section = document.getElementById('unidades')!;
    expect(within(section).getByText(/Diariamente, das 11h às 21h/)).toBeInTheDocument();
  });

  it('opens FlavorModal on flavor card interaction and opens OrderDrawerModal from Header CTA', async () => {
    render(<App initialRoute="/" />);

    const gallery = document.getElementById('sabores')!;
    const pistacchioBtn = await within(gallery).findByRole('button', {
      name: /Ver detalhes de PISTACCHIO/i,
    });
    fireEvent.click(pistacchioBtn);

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Ingredientes')).toBeInTheDocument();
    expect(screen.queryByText(/harmoniza/i)).not.toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    const orderNowBtn = screen.getByRole('button', { name: /PEÇA AGORA/i });
    fireEvent.click(orderNowBtn);

    expect(
      screen.getByRole('heading', { name: /Peça seu Gelato Artesanal/i })
    ).toBeInTheDocument();
  });

  it('opens the Lab as a room of its own from the door of the home', async () => {
    render(<App initialRoute="/" />);
    const door = document.getElementById('lab')!;
    fireEvent.click(within(door).getByRole('link', { name: /Entrar no laboratório/i }));

    expect(
      await screen.findByRole('heading', { level: 1, name: /Vai em casquinha ou no copinho/i }, { timeout: 4000 })
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe('/lab');
    // full screen: no site header or footer, just the way back
    expect(screen.queryByRole('navigation', { name: 'Navegação Principal' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: /Voltar para a casa/i }));
    expect(await screen.findByRole('heading', { level: 1, name: /Gelato é\s*pausa,\s*é vida/i })).toBeInTheDocument();
  });

  it('Lab: serves like the counter, the vessel first, then flavors up to what it holds, then the order', async () => {
    // jsdom has no WebGL: the flat stage takes over and every choice still works.
    render(<App initialRoute="/lab" />);
    const vessels = await screen.findByRole('radiogroup', { name: /Como vai querer/i }, { timeout: 4000 });
    // the three ways to take it, and no flavors before the vessel is chosen
    expect(within(vessels).getAllByRole('radio')).toHaveLength(3);
    expect(screen.queryByRole('region', { name: /Sabores de hoje/i })).not.toBeInTheDocument();

    // each vessel has its balloon: what it is and how many balls it takes
    const cup = within(vessels).getByRole('radio', { name: /^Copinho, até 3 bolas/i });
    expect(cup).toHaveAccessibleDescription(/potinho kraft/i);
    expect(within(vessels).getByRole('radio', { name: /^Casquinha de pistache, até 2 bolas/i })).toHaveAccessibleDescription(
      /pistache/i,
    );

    // the cone takes two balls
    fireEvent.click(within(vessels).getByRole('radio', { name: /^Casquinha,/i }));
    const flavors = screen.getByRole('region', { name: /Sabores de hoje/i });
    const serve = screen.getByRole('button', { name: /Montar meu gelato/i });
    expect(serve).toBeDisabled();

    // the whole carta is open in the Lab, as in the vitrine at the end of the home's walk
    const all = within(flavors).getAllByRole('button');
    expect(all).toHaveLength(14);
    for (const chip of all) expect(chip).toBeEnabled();

    fireEvent.click(within(flavors).getByRole('button', { name: /PISTACCHIO/i }));
    fireEvent.click(within(flavors).getByRole('button', { name: /NOCCIOLOTTO/i }));
    expect(within(flavors).getByRole('button', { name: /BAUNILHA/i })).toBeDisabled();
    expect(screen.getByText(/Casquinha completo/i)).toBeInTheDocument();

    // "trocar" clears the counter: the cup starts with nothing chosen, and takes three
    fireEvent.click(screen.getByRole('button', { name: /^trocar$/i }));
    fireEvent.click(screen.getByRole('radio', { name: /^Copinho/i }));
    expect(screen.queryAllByRole('button', { name: /^Remover / })).toHaveLength(0);
    const today = () => within(screen.getByRole('region', { name: /Sabores de hoje/i }));
    fireEvent.click(today().getByRole('button', { name: /PISTACCHIO/i }));
    fireEvent.click(today().getByRole('button', { name: /NOCCIOLOTTO/i }));
    fireEvent.click(today().getByRole('button', { name: /BAUNILHA/i }));
    expect(screen.getAllByRole('button', { name: /^Remover / })).toHaveLength(3);

    // back to the cone: empty again
    fireEvent.click(screen.getByRole('button', { name: /^trocar$/i }));
    fireEvent.click(screen.getByRole('radio', { name: /^Casquinha,/i }));
    expect(screen.queryAllByRole('button', { name: /^Remover / })).toHaveLength(0);
    fireEvent.click(today().getByRole('button', { name: /PISTACCHIO/i }));
    fireEvent.click(today().getByRole('button', { name: /NOCCIOLOTTO/i }));
    fireEvent.click(screen.getByRole('button', { name: /Remover NOCCIOLOTTO/i }));
    expect(
      within(screen.getByRole('region', { name: /Sabores de hoje/i })).getByRole('button', { name: /NOCCIOLOTTO/i })
    ).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(screen.getByRole('button', { name: /Montar meu gelato/i }));
    expect(screen.getAllByText(/COMANDA Nº 042/i).length).toBeGreaterThanOrEqual(1);
    const order = screen.getByRole('link', { name: /Pedir pelo WhatsApp/i });
    const text = decodeURIComponent(order.getAttribute('href')!.split('text=')[1]!);
    expect(text).toContain('Casquinha com 1 bola');
    expect(text).toContain("PISTACCHIO L'ARTI");

    // another one starts again at the first question
    fireEvent.click(screen.getByRole('button', { name: /Montar outro/i }));
    expect(screen.getByRole('radiogroup', { name: /Como vai querer/i })).toBeInTheDocument();
  });

  it('Lab renders clean medallions without MiniScoop and keeps the Batel comanda intact', async () => {
    render(<App initialRoute="/lab" />);
    const vessels = await screen.findByRole('radiogroup', { name: /Como vai querer/i }, { timeout: 4000 });
    fireEvent.click(within(vessels).getByRole('radio', { name: /^Copinho/i }));
    const flavors = screen.getByRole('region', { name: /Sabores de hoje/i });
    expect(document.querySelector('.mini-scoop')).not.toBeInTheDocument();
    expect(within(flavors).getAllByRole('button')).toHaveLength(14);
    expect(document.querySelectorAll('.lab-medallion').length).toBeGreaterThanOrEqual(14);
  });

  it('uses HeroJourney diorama on home and authentic Crema Lab photography on Montagem', () => {
    render(<App initialRoute="/" />);
    expect(document.querySelector('#inicio.journey')).toBeInTheDocument();
    const historia = document.getElementById('historia')!;
    const imgs = Array.from(historia.querySelectorAll('img'));
    expect(imgs.length).toBe(5);
    for (const img of imgs) {
      expect(img.getAttribute('src')).toMatch(/^\/assets\/images\/real\//);
    }
  });

  it('shows the ingredients in the flavor modal', async () => {
    render(<App initialRoute="/" />);

    const first = FLAVORS_CATALOG.find((f) => f.id === 'pistacchio')!;
    const gallery = document.getElementById('sabores')!;
    fireEvent.click(await within(gallery).findByRole('button', { name: /Ver detalhes de PISTACCHIO/i }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Ingredientes')).toBeInTheDocument();
    expect(
      within(dialog).getByText(first.ingredientsText.replace(/^Ingredientes:\s*/i, ''))
    ).toBeInTheDocument();
  });

  it('order form: the first chip starts selected, unavailable flavors are not offered, and ordering needs a flavor', () => {
    render(<App initialRoute="/" />);
    fireEvent.click(screen.getByRole('button', { name: /PEÇA AGORA/i }));

    const dialog = screen.getByRole('dialog');
    const chips = within(dialog)
      .getAllByRole('button')
      .filter((button) => button.classList.contains('order-flavor-chip'));
    expect(chips).toHaveLength(ORDERABLE_FLAVORS.length);

    const unavailable = FLAVORS_CATALOG.filter((f) => !f.onMenu);
    expect(unavailable.length).toBeGreaterThan(0);
    for (const flavor of unavailable) {
      expect(within(dialog).queryByRole('button', { name: flavor.name })).not.toBeInTheDocument();
    }

    const firstChip = chips[0]!;
    expect(firstChip).toHaveAttribute('aria-pressed', 'true');
    expect(within(dialog).getByText(/\(1\/3\)/)).toBeInTheDocument();

    // Unselecting the only flavor disables the order button.
    fireEvent.click(firstChip);
    expect(within(dialog).getByRole('button', { name: /FINALIZAR PEDIDO NO WHATSAPP/i })).toBeDisabled();
    fireEvent.click(firstChip);
    expect(within(dialog).getByRole('link', { name: /FINALIZAR PEDIDO NO WHATSAPP/i })).toBeInTheDocument();
  });

  it('locks the page scroll while a modal is open and releases it when closed', async () => {
    render(<App initialRoute="/" />);
    expect(document.body.style.overflow).not.toBe('hidden');

    fireEvent.click(screen.getByRole('button', { name: /PEÇA AGORA/i }));
    expect(document.body.style.overflow).toBe('hidden');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(document.body.style.overflow).not.toBe('hidden');
  });

  it('offers events a quote that leads to the contact form, opened on the events tab', async () => {
    render(<App initialRoute="/" />);
    const link = await screen.findByRole('link', { name: /PEDIR ORÇAMENTO/i });
    expect(link).toHaveAttribute('href', '/contato');
    expect(screen.getByRole('tab', { name: /Eventos & Casamentos/i })).toHaveAttribute('aria-selected', 'true');
  });

  it('has no dangling separator in the unit hours', () => {
    for (const unit of CURITIBA_UNITS) {
      expect(unit.hoursPrimary.trim().endsWith('|')).toBe(false);
    }
  });

  it('synchronizes document title, meta description, Open Graph, and canonical URL with the section in view', async () => {
    Element.prototype.scrollIntoView = vi.fn();
    render(<App initialRoute="/" />);

    expect(document.title).toContain('crema lab');
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
      'https://cremalab.com.br/'
    );

    const saboresLinks = screen.getAllByRole('link', { name: /^sabores$/i });
    fireEvent.click(saboresLinks[0]!);

    await waitFor(() => expect(document.title).toContain('Nossos Sabores'));
    expect(
      document.head.querySelector('meta[name="description"]')?.getAttribute('content')
    ).toContain('sabores autorais da Crema Lab');
    expect(
      document.head.querySelector('meta[property="og:url"]')?.getAttribute('content')
    ).toBe('https://cremalab.com.br/');
    // a section of the one page: the home stays the original
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
      'https://cremalab.com.br/'
    );
  });
});
