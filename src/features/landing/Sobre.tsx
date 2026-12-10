import { ArchFrame, DisplayTitle } from '@/components/brand';
import { FLAVORS_CATALOG } from '@/domain/flavors';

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
  return (
    <section id="sobre" className="sobre" aria-labelledby="sobre-title">
      {/* an editorial spread: the title across the page, a tall photo beside a short story,
          and the chef's line pulled out large under it */}
      <div className="site-container sobre-grid">
        <div className="sobre-head">
          <p className="sobre-eyebrow">Sobre a casa</p>
          <DisplayTitle
            id="sobre-title"
            size="l"
            lines={['Começou numa', <em key="c">cozinha de família.</em>]}
          />
        </div>

        <figure className="sobre-figure">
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

        <div className="sobre-text">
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

        <blockquote className="sobre-quote">
          <p>“Crio gelatos da forma pura, como é feito na Itália.”</p>
          <footer>Harlen Brandão, chef gelatiere</footer>
        </blockquote>
      </div>

      <div className="site-container">
        {/* the house itself is part of the story: what the terracotta panels are made of */}
        <article className="micelio" aria-labelledby="micelio-title">
          <img
            className="micelio-photo"
            src="/assets/images/real/carretino-eventos-3.webp"
            alt="Painéis de micélio da fachada em relevo de casquinha, atrás do letreiro Crema Lab"
            width={801}
            height={1200}
            loading="lazy"
            decoding="async"
          />
          <div className="micelio-copy">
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

        <dl className="sobre-facts">
          {FACTS.map((fact) => (
            <div key={fact.value} className="sobre-fact">
              <dt>{fact.value}</dt>
              <dd>{fact.label}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
