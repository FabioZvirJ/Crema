import { ArrowDown, ArrowRight, ArrowUpRight, Clock, MapPin } from 'lucide-react';
import { AppLink } from '@/app/router';
import { ArchFrame, ChapterMark, DisplayTitle, TickRule } from '@/components/brand';
import { SafeExternalLink } from '@/components/ui/SafeExternalLink';
import { BRAND_CONFIG } from '@/config/brand';
import { INSTAGRAM_FEED } from '@/domain/content';
import { CURITIBA_UNITS } from '@/domain/locations';
import { STORY_ACTS } from '@/domain/storyActs';
import type { FlavorItem } from '@/domain/types';
import { GelatoStory } from './story/GelatoStory';

interface HomePageProps {
  readonly onSelectFlavor: (flavor: FlavorItem) => void;
}

const WHERE_ID = 'onde-provar';

function scrollToWhere() {
  document.getElementById(WHERE_ID)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/** Act 0: the overture. Text and one real photo only, so it paints fast (no three.js here). */
function Overture() {
  return (
    <section className="overture" aria-labelledby="overture-title">
      <div className="site-container overture-grid">
        <div className="overture-copy">
          <p className="overture-eyebrow">Gelato · Café · Experiências — Curitiba</p>
          <DisplayTitle
            as="h1"
            id="overture-title"
            size="xl"
            reveal="load"
            lines={['Gelato é', <em key="pausa">pausa,</em>, 'é vida.']}
          />
          <p className="overture-lead">
            Tradição italiana com alma brasileira. Role a página e veja um gelato ser montado, camada
            por camada, enquanto contamos a história de quem faz cada uma delas.
          </p>
          <div className="overture-actions">
            <AppLink to="/sabores" className="btn-coral">
              <span>CONHEÇA OS SABORES</span>
              <ArrowRight size={13} aria-hidden="true" />
            </AppLink>
            <button type="button" className="overture-skip" onClick={scrollToWhere}>
              Pular a montagem e ver as lojas
            </button>
          </div>
        </div>

        <div className="overture-visual">
          <ArchFrame
            src="/assets/images/real/pistacchio-creminio.webp"
            alt="Casquinha artesanal Crema Lab de Pistacchio segurada na mão"
            width={801}
            height={1200}
            size="lg"
            position="50% 38%"
            priority
            caption="Pistacchio na casquinha artesanal"
          />
          <p className="overture-script" aria-hidden="true">
            role para montar
          </p>
        </div>
      </div>

      <div className="overture-cue" aria-hidden="true">
        <span className="overture-cue-line" />
        <ArrowDown size={14} />
      </div>
    </section>
  );
}

/** Act 6: the gelato is ready, now pick a store. */
function WhereToTaste() {
  return (
    <section id={WHERE_ID} className="where" aria-labelledby="where-title">
      <div className="site-container">
        <header className="where-head">
          <ChapterMark number={STORY_ACTS.length + 1} label="Onde provar" />
          <DisplayTitle
            id="where-title"
            size="l"
            lines={[
              'Três endereços,',
              <span key="pausa">
                uma <em>pausa</em>.
              </span>,
            ]}
          />
          <p className="where-lead">
            Gelato pronto. Agora é só escolher onde sentar: na loja de rua do Batel ou nos shoppings
            Barigui e Mueller.
          </p>
        </header>

        <ul className="where-grid">
          {CURITIBA_UNITS.map((unit) => (
            <li key={unit.id} className="where-card">
              {unit.image ? (
                <ArchFrame
                  src={unit.image}
                  alt={`Crema Lab ${unit.name}`}
                  width={801}
                  height={1200}
                  position={unit.imagePosition}
                  size="md"
                />
              ) : null}
              <h3 className="where-card-title">{unit.name}</h3>
              <p className="where-card-line">
                <MapPin size={14} aria-hidden="true" />
                <span>{unit.address}</span>
              </p>
              <p className="where-card-line">
                <Clock size={14} aria-hidden="true" />
                <span>
                  {unit.hoursPrimary}
                  {unit.hoursSecondary ? ` · ${unit.hoursSecondary}` : ''}
                </span>
              </p>
              <SafeExternalLink
                href={unit.mapsUrl}
                className="where-card-link"
                aria-label={`Como chegar à Crema Lab ${unit.name}`}
              >
                <span>COMO CHEGAR</span>
                <ArrowUpRight size={13} aria-hidden="true" />
              </SafeExternalLink>
            </li>
          ))}
        </ul>

        <div className="where-more">
          <AppLink to="/unidades" className="btn-outline-terracotta">
            <span>VER TODAS AS UNIDADES</span>
            <ArrowRight size={12} aria-hidden="true" />
          </AppLink>
        </div>
      </div>
    </section>
  );
}

/** The first "Encontro": Crema Lab × Catherine Fine Teas. Full page arrives with /collabs. */
function CollabTeaser() {
  return (
    <section className="collab-teaser" aria-labelledby="collab-teaser-title">
      <TickRule tone="strong" />
      <div className="site-container collab-teaser-inner">
        <p className="collab-teaser-mark">Encontros · Nº 01</p>
        <p className="collab-teaser-names" aria-label="Crema Lab e Catherine Fine Teas">
          <span className="collab-teaser-crema">crema lab</span>
          <span className="collab-teaser-amp" aria-hidden="true">
            &amp;
          </span>
          <span className="collab-teaser-partner">Catherine</span>
        </p>
        <h2 id="collab-teaser-title" className="collab-teaser-title">
          Felicidade <em>Atemporal</em>
        </h2>
        <p className="collab-teaser-text">
          A cultura italiana do gelato encontra a cultura inglesa do chá. Com a Catherine Fine Teas,
          criamos um blend que traduz em infusão a felicidade que a Crema desperta com seu gelato.
        </p>
      </div>
      <TickRule tone="strong" />
    </section>
  );
}

function InstagramStrip() {
  return (
    <section className="ig-strip" aria-labelledby="ig-strip-title">
      <div className="site-container">
        <div className="ig-strip-head">
          <h2 id="ig-strip-title" className="ig-strip-title">
            {BRAND_CONFIG.instagramHandle}
          </h2>
          <SafeExternalLink href={BRAND_CONFIG.instagramUrl} className="ig-strip-link">
            <span>SEGUIR NO INSTAGRAM</span>
            <ArrowUpRight size={13} aria-hidden="true" />
          </SafeExternalLink>
        </div>
        <ul className="ig-strip-grid">
          {INSTAGRAM_FEED.map((post) => (
            <li key={post.id}>
              <SafeExternalLink
                href={BRAND_CONFIG.instagramUrl}
                className="ig-strip-card"
                aria-label={post.caption}
              >
                <img src={post.image} alt={post.alt} loading="lazy" decoding="async" />
              </SafeExternalLink>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function HomePage({ onSelectFlavor }: HomePageProps) {
  return (
    <div className="home-montagem">
      <Overture />
      <GelatoStory onSelectFlavor={onSelectFlavor} />
      <WhereToTaste />
      <CollabTeaser />
      <InstagramStrip />
    </div>
  );
}
