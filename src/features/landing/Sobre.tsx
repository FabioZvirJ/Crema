import { useRef } from 'react';
import { ArchFrame, DisplayTitle } from '@/components/brand';
import { CremaRippleOverlay } from '@/components/visuals/CremaRippleOverlay';
import { FLAVORS_CATALOG } from '@/domain/flavors';
import { useParallax, useReveal } from './hooks';

/** Numbers that say something about how the gelato is made, not vanity metrics. */
const FACTS: ReadonlyArray<{ readonly value: string; readonly label: string }> = [
  { value: 'Brescia', label: 'onde a chef aprendeu o gelato purista' },
  { value: String(FLAVORS_CATALOG.length), label: 'receitas na carta, revezando na vitrine' },
  { value: '−12 °C', label: 'temperatura de serviço: mais cremoso, menos frio' },
  { value: '3', label: 'casas em Curitiba: Batel, Barigui e Mueller' },
];

/**
 * Sobre: the story of the house, told through the person who makes the gelato.
 * Facts come from interviews and press coverage of the chef; nothing here is invented.
 */
export function Sobre() {
  const gridRef = useRef<HTMLDivElement>(null);
  const figureRef = useRef<HTMLElement>(null);
  const micelioRef = useRef<HTMLElement>(null);
  const factsRef = useRef<HTMLDListElement>(null);

  const revealed = useReveal(gridRef, '-8% 0px');
  const micelioRevealed = useReveal(micelioRef, '-8% 0px');
  const factsRevealed = useReveal(factsRef, '-6% 0px');
  useParallax(figureRef, 16);

  return (
    <section id="sobre" className="sobre" aria-labelledby="sobre-title">
      {/* an editorial spread: the title across the page, a tall photo beside a short story,
          and the chef's line pulled out large under it */}
      <div ref={gridRef} className={`site-container sobre-grid ${revealed ? 'is-revealed' : ''}`.trim()}>
        <div className="sobre-head" data-reveal>
          <p className="sobre-eyebrow">Sobre a casa</p>
          <DisplayTitle
            id="sobre-title"
            size="l"
            lines={['Começou numa', <em key="c">cozinha de família.</em>]}
          />
        </div>

        <figure ref={figureRef} className="sobre-figure" data-reveal style={{ '--reveal-d': '80ms' } as React.CSSProperties}>
          <ArchFrame
            src="/assets/images/real/fachada-batel-juan.webp"
            alt="Fachada da Crema Lab no Batel, com painéis terracota em relevo de casquinha e toldos amarelos"
            width={801}
            height={1200}
            size="xl"
            position="50% 46%"
          />
          <figcaption className="sobre-caption">
            Batel, Curitiba. A fachada de micélio lembra a textura de uma casquinha.
          </figcaption>
        </figure>

        <div className="sobre-text" data-reveal style={{ '--reveal-d': '150ms' } as React.CSSProperties}>
          <p className="sobre-lead">
            Harlen Brandão cresceu numa família italiana, cozinhando com a mãe e a avó. A carreira,
            porém, foi de executiva.
          </p>
          <p>
            Um dia ela voltou para as panelas: formou-se chef, provou um gelato que mudou tudo e foi
            estudar em San Marino e Brescia. Na prova final, recriou o banoffee com sorbet de banana
            e cachaça.
          </p>
          <p>
            Em 2021 nasceu a Crema Lab: <em>crema</em>, o gelato; <em>lab</em>, onde a chef
            trabalha. Cada receita é balanceada do zero, sem base pronta.
          </p>
        </div>

        <blockquote className="sobre-quote" data-reveal style={{ '--reveal-d': '220ms' } as React.CSSProperties}>
          <p>“Crio gelatos da forma pura, como é feito na Itália.”</p>
          <footer>Harlen Brandão, chef gelatiere</footer>
        </blockquote>
      </div>

      <div className="site-container">
        {/* the house itself is part of the story: what the terracotta panels are made of */}
        <article
          ref={micelioRef}
          className={`micelio ${micelioRevealed ? 'is-revealed' : ''}`.trim()}
          aria-labelledby="micelio-title"
        >
          <div className="micelio-media" data-reveal>
            <img
              className="micelio-photo"
              src="/assets/images/real/carretino-eventos-3.webp"
              alt="Painéis de micélio da fachada em relevo de casquinha, atrás do letreiro Crema Lab"
              width={801}
              height={1200}
              loading="lazy"
              decoding="async"
            />
            <CremaRippleOverlay src="/assets/images/real/carretino-eventos-3.webp" position="50% 8%" />
          </div>
          <div className="micelio-copy" data-reveal style={{ '--reveal-d': '110ms' } as React.CSSProperties}>
            <p className="micelio-eyebrow">A fachada</p>
            <h3 id="micelio-title" className="micelio-title">
              Uma casquinha do tamanho da casa
            </h3>
            <p>
              Os painéis terracota são de micélio, a rede de filamentos dos cogumelos, cultivado
              sobre resíduos agrícolas. O Furf Design Studio desenhou a fachada com a startup
              brasileira Mush e a apresenta como a primeira fachada comercial do mundo feita com
              esse material.
            </p>
            <ul className="micelio-tags">
              <li>Biodegradável</li>
              <li>Feita de resíduo agrícola</li>
              <li>Prêmio Bom Gourmet 2024 · Ambientação Haus</li>
            </ul>
          </div>
        </article>

        <dl ref={factsRef} className={`sobre-facts ${factsRevealed ? 'is-revealed' : ''}`.trim()}>
          {FACTS.map((fact, index) => (
            <div
              key={fact.value}
              className="sobre-fact"
              data-reveal
              style={{ '--reveal-d': `${index * 75}ms` } as React.CSSProperties}
            >
              <dt>{fact.value}</dt>
              <dd>{fact.label}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
