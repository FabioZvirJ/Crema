# DESIGN.md — crema lab

Guia visual do site da Crema Lab. Vale para quem desenha, quem programa e para qualquer IA que gere telas ou componentes para este projeto. Em caso de dúvida, este arquivo vence o gosto pessoal.

## 1. A ideia

**"O gelato que se constrói."** O site conta a história da Crema enquanto um gelato é montado, camada por camada: a casquinha é a base (a técnica italiana), cada bola é um capítulo (ingredientes reais, alma brasileira, pequenos lotes) e a finalização é o convite para o Lab.

**Uma página só.** O site é uma única rolagem: hero em maquete 3D da Casa do Batel (`HeroJourney`), sobre (a história da chef), "Um gelato, é simples" (palco fixo com as 5 fotos reais da Crema em sequência e chuvisco sutil de pistache no ato final), o mural com os nomes dos 14 sabores (cada nome abre o modal do sabor), a porta do Lab, as casas, encontros e eventos, o contato e o rodapé. Depois da porta do Lab, cada seção cabe em cerca de uma tela no desktop. As rotas (`/sabores`, `/unidades`…) continuam existindo como links: cada uma só rola até a sua seção, e a seção em vista acende o item do menu e atualiza título/SEO.

**Abertura e hero: "A casa em miniatura".** Na primeira visita da sessão, o toldo ocre cobre a tela com o nome da casa e sobe (`Opening`, ~1,5 s, nunca com movimento reduzido). O hero (`HeroJourney.tsx` + `src/features/home3d/`) é uma maquete tátil da Casa do Batel sobre o creme da página: a câmera sobe a calçada (com oliveira em argila, mesinha de café com vapor e sombra real de estúdio via `ShadowMaterial`), cruza o arco da porta sob um feixe diagonal de luz solar e poeirinhas douradas, e entra no salão aquecido pelas luminárias até a vitrine. É um passeio pela arquitetura em quatro atos, sem casquinha nem boneco, que termina num convite. Uma régua minimalista (`01 Calçada · 02 Arco · 03 Vitrine · 04 Convite`) acompanha o progresso da travessia. O `Post` combina `UnrealBloomPass` seletivo, `TiltShiftShader` em espiral áurea e micro-aberração cromática nas bordas acoplada ao plano aberto.

**A porta vira a vitrine.** Clicar em "Entrar no laboratório" faz o arco da porta crescer até virar o palco do Lab (View Transition `lab-portal`). A home pré-carrega o Lab e sua cena 3D quando a porta se aproxima, para não haver tela de carregamento no meio.

**O Lab é uma sala à parte (`/lab`).** Em tela cheia, sem header nem footer do site, só a volta para a casa e a sanefa do toldo restrita ao palco 3D (nunca sobrepondo os botões *Casquinha / Copinho* do painel lateral). É a vitrine da Casa do Batel em 3D (`VitrineScene.ts`, sem boneco infantil): a pessoa escolhe os sabores olhando as 14 cubas (os 5 fora da carta descansam sob tampa de inox) e vê o gelato se formar bola por bola, com chips em medalhões circulares (`FlavorMedallion` usando fotos reais ou creme artesanal no lugar do antigo `MiniScoop`), bruma fria subindo das cubas escolhidas (`set/mist.ts`), comanda numerada (`COMANDA Nº 042`), áudio Web Audio opcional e cartão vertical 1080 × 1920 (`shareCard.ts`).

Três palavras guiam todas as decisões: **artesanal, editorial, viscoso.**

- **Artesanal:** foto real, nada de banco de imagens. Imperfeição é bem-vinda.
- **Editorial:** muito respiro, serifa grande, numeração de capítulo, como uma revista impressa.
- **Viscoso:** o movimento é lento e cremoso. Gelato não quica.

## 2. Elementos da marca

Componentes em `src/components/brand/`, estilos em `src/styles/brand/brand.css`.

| Elemento | Componente | Quando usar |
|---|---|---|
| **Arco** | `ArchFrame` | Moldura padrão de foto real (lojas, pessoas, produto). Contorno fino deslocado opcional (`outlined`). |
| **Faixa de traços** | `TickRule` | Divisor entre capítulos, borda de header, footer e tickets. É a lata de chá **e** a régua da proveta do Lab. |
| **Marca de capítulo** | `ChapterMark` | Antes de todo título de seção: `Nº 01 · A BASE`. |
| **Título display** | `DisplayTitle` | Títulos de abertura de página e de capítulo. Uma linha por item; ênfase com `<em>` (itálico terracota). |
| **Seção tingida** | `TintSection` | Fundo que absorve o sabor do capítulo. Sempre misturado ao creme (padrão 14%). |

**"A casa do Batel".** Os motivos de superfície saem da loja do Batel, com o ocre como cor de destaque: **toldo** (`.awning`, listras ocre com borda recortada), **relevo de losangos** da fachada terracota (`.relief-facade`), **piso de cacos** (`.cacos-band`, `public/assets/patterns/cacos.svg`: cacos irregulares de 4 a 7 lados, nunca triângulos repetidos, na paleta medida do piso real — creme, rosado, terracota, marrom, quase preto e um pouco de ocre —, sempre com um rodapé ocre de 0.3rem em cima) e o **arco** das abóbadas. No máximo dois desses motivos por seção.

Ramos botânicos, selos e ondas (`components/visuals/BotanicalVectors.tsx`) são **acentos**: no máximo um por tela, nunca atrás de texto.

## 3. Tokens

Todos em `src/styles/tokens.css`, cores em `oklch()`.

**Superfícies:** `--bg-cream` (fundo padrão), `--bg-cream-light`, `--bg-cream-card`, `--bg-white-card`, `--bg-sand-strip`, `--bg-terracotta`, `--bg-burgundy`, `--bg-footer`.

**Texto:** `--text-primary`, `--text-secondary`, `--text-muted`, `--text-on-dark`, `--text-on-dark-muted`.

**Acentos:** `--accent-coral` (ação principal), `--accent-terracotta` (ênfase, marcas de capítulo), `--accent-olive`.

**Tintas de sabor:** `--tint-pistachio`, `--tint-caramel`, `--tint-cacao`, `--tint-amarena`, `--tint-lemon`, `--tint-berries`, `--tint-terracotta`, `--tint-burgundy`. Uma por `motif` de sabor (`src/domain/types.ts`). Nunca texto direto sobre a tinta pura: misture com `color-mix(in oklch, ...)` e confira contraste AA.

**Tipografia:**
- Display: Cormorant Garamond (`--font-serif`), `--type-display-xl | l | m`, entrelinha `--leading-display` (0.92).
- Texto e interface: Plus Jakarta Sans (`--font-sans`).
- Manuscrita: Caveat (`--font-script`), só para frases curtas de afeto ("Gelato é pausa, é vida."). Uma por página.
- Marcas e rótulos: `--type-mark` em caixa alta com `--tracking-mark`.
- Fontes hospedadas no próprio site (`@fontsource`), nunca Google Fonts (a CSP não permite).

**Espaço:** escala `--space-1` a `--space-9`; entre seções, `--space-section`.

**Forma:** arco = `--radius-arch`; cards = `--radius-card`.

**Movimento:** `--ease-gelato` (saída longa, sem overshoot), `--ease-melt` (troca de cor/estado), `--dur-1` a `--dur-4`.

## 4. Movimento

1. **Viscoso, nunca elástico.** Nada de bounce, spring com overshoot ou shake.
2. **Nativo primeiro.** Revelações com CSS ligado ao scroll (`animation-timeline: view()`) dentro de `@supports`; palcos fixos (`position: sticky`) guiados pela rolagem em vez de troca de página. JavaScript só quando o CSS não consegue (o palco 3D).
3. **Sem suporte = sem animação**, nunca conteúdo escondido.
4. **`prefers-reduced-motion`:** tudo aparece já no estado final; o gelato aparece montado e parado.
5. **No 3D, todo valor que segue um alvo usa `damp` ou `springTo` (`features/lab/scene/math.ts`).** `damp` é a suavização exponencial que dá o mesmo resultado em 60 Hz ou 144 Hz. `springTo` é uma mola criticamente amortecida: começa macia, sem tranco, e nunca passa do alvo. A câmera do hero usa a mola; a do Lab usa `damp`. Nunca use `lerp(atual, alvo, constante)` por quadro.
6. **O retrato do mural segue o ponteiro.** No letreiro de sabores, `NamePeek` arrasta um retrato em arco com `springTo`, inclinado contra a direção do movimento, e a seção toma o tom do sabor (sempre pálido, para os nomes continuarem legíveis). Só com mouse e sem movimento reduzido.
7. **Resolução adaptativa.** `FrameBudget` baixa o pixel ratio em 0,25 quando a média dos quadros passa de 1/42 s por 1,5 s. É melhor perder nitidez do que travar.
8. **Sem `backdrop-filter` sobre o canvas 3D ou em barras fixas** (header rolado, dock, ações do Lab). Use fundo creme a 96–97%. Sem `transition: all`: liste as propriedades.
9. **Ações fixas no Lab:** "Montar meu gelato" fica fixo no pé do painel em qualquer largura. No celular, ao servir, a página desliza até o palco (`glideToTop`, 750 ms, interrompido se a pessoa tocar ou rolar).
10. Nada de cursor customizado global, parallax pesado, vídeo genérico de fundo ou vidro fosco espalhado (pílulas contextuais pontuais, como *"Arraste"* sobre a galeria, coexistem com o ponteiro nativo). Áudio ambiente e micro-foley em Web Audio são 100% opt-in pelo botão `SoundToggle`.

## 5. Camadas de CSS

`src/styles/index.css` declara: `tokens, base, brand, components, pages`. Camadas posteriores vencem as anteriores independentemente da especificidade. O antigo `legacy.css` foi completamente removido.

## 6. Fotografia

- Só fotos reais da Crema (lojas, equipe, produto, eventos), em `public/assets/images/real/` e `flavors/`, sempre `.webp`, com `width`/`height` e `alt` descritivo em português.
- Formato preferido: vertical 3:4 (cabe no arco).
- **Retrato de sabor** (cards da galeria e modal): todos os sabores usam a mesma moldura em arco do Batel tingida com a cor do sabor. Sabores já fotografados exibem a foto real da Crema; sabores aguardando ensaio exibem uma lâmina botânica e culinária sob medida (`src/components/visuals/FlavorScoop.tsx`), nunca esferas 3D com aspecto artificial na vitrine editorial.
- **Fotos da casa em prioridade:** o site não usa imagens genéricas de banco no ar (`provisorias/` aposentado). Os 5 atos da Montagem e os 5 principais sabores exibem fotos reais da Crema Lab em `public/assets/images/real/` e `flavors/`.
- **Pendência de ensaio (9 sabores):** sabores sem ensaio fotográfico individual (`cocco-mango-cioccolato`, `baunilha`, `doppio-di-latte`, `creme-de-la-crema` e os 5 sazonais fora da carta do dia) usam as lâminas botânicas sob medida (`FlavorScoop.tsx`) na galeria/modal e medalhões cromáticos limpos (`FlavorMedallion`) no `/lab`.
- **Crossfade editorial:** a troca de foto na montagem usa crossfade viscoso com zoom lento (`1.08 → 1.0`), mantendo o último capítulo por `--hold` antes da transição seguinte. Em telas baixas (até 860px de altura) o capítulo aberto mostra só um parágrafo.
- **Cores de fundo das seções:** só creme, ocre, terracota e burgundy. Duas seções vizinhas nunca repetem a cor: hero creme, Sobre areia (ocre a 20%), montagem (creme, ocre, terracota, ocre, burgundy), mural ocre, porta do Lab terracota, casas creme claro (mapa na largura toda, com a lista num cartão apoiado sobre ele), Encontros e eventos burgundy, contato areia (uma comanda de papel, com linha picotada entre canais e formulário), rodapé bordô escuro sem cartão. Os horários trazem o mapa real das três casas (Leaflet + OpenStreetMap, carregado só perto da tela, ruas em sépia sobre creme, pinos terracota com a letra da casa; o nome no card mostra a casa no mapa). Sem o mapa, os cards têm endereço e rota. Encontros é uma faixa de uma tela (a página longa da collab, com "Duas culturas" e "O blend", saiu). Títulos: no máximo três no molde "Frase, / *itálico.*" (hero, Sobre, Montagem); o resto alterna linha única em caixa alta e número gigante. O arco fica na porta da maquete, na janela da montagem, no Sobre, na porta do Lab, nas fotos de Encontros e no retrato do mural; o resto é retângulo de canto 1rem. Contraste conferido por script (corpo 4,5:1, grande 3:1).
- **Composição das seções:** duas seções vizinhas nunca repetem o desenho. O Sobre é uma página de revista: título gigante na largura toda, com a segunda linha recuada, a foto em arco um pouco mais baixa ao lado, o texto em duas colunas e a frase da chef em destaque. A montagem tem texto à esquerda e janela à direita, fixa na tela. A carta é um letreiro corrido de ponta a ponta. A porta do Lab põe o texto de um lado e a porta em pé sobre o piso do outro. As casas são o mapa de ponta a ponta com a lista por cima; os pinos se enquadram fora do cartão. O contato é a única comanda da página; o rodapé não repete o papel. Encontros tem a frase, os três formatos de evento e um único botão de orçamento de um lado, e duas fotos em arco desencontradas do outro. A porta do Lab mostra pelo arco uma imagem da própria vitrine 3D. O Sobre fecha com o bloco terracota da fachada de micélio. Nenhuma seção de uma tela passa de uma tela no desktop: títulos limitados também pela altura (`svh`).
- **Uma só gradação para as fotos da casa:** toda imagem em `real/` e `flavors/` recebe o mesmo filtro (`landing.css`, bloco "One light"), para fotos de autores diferentes conversarem.
- **Fotos:** `docs/lista-de-fotos.md` lista o que fotografar quando a sessão da casa acontecer; a camada `.food-photo` nivela contraste e vinheta de qualquer foto.
- Logos de parceiros só com arquivo oficial enviado pelo parceiro; até lá, nome em texto.

## 7. Voz

Português do Brasil, caloroso e preciso. Frases curtas. Sem jargão de marketing ("experiência única e inesquecível"). Termos italianos com parcimônia (gelato, pozzetti) e sempre explicados pelo contexto. Marca sempre em minúsculas no logotipo: **crema lab**.

O site nunca diz se a casa está aberta agora: mostra só o horário fixo. Status ao vivo erra (feriado, evento, fechamento antecipado) e polui a página. Nenhum formulário diz que enviou o que não enviou: o contato prepara a mensagem e entrega ao WhatsApp, e o rodapé convida para o Instagram em vez de simular uma newsletter.

Intimidade vem de fato, não de piada: a história da chef, um detalhe de bastidor (a temperatura de serviço, os ingredientes na mala), o nome das casas. Nada de gracinha ("abraço gelado", "muito delicioso"), exclamação ou promessa que a loja não garante. Todo fato sobre a casa precisa ter fonte (entrevista, matéria ou a própria Crema).

## 8. Não faça

- Template genérico de IA: hero com gradiente roxo, cards de vidro, ícones 3D de banco.
- Texto sobre foto sem tratamento de contraste.
- Mais de um elemento manuscrito por tela.
- Cor fora dos tokens (sem hex solto em componente novo).
- Animação que esconde conteúdo quando o navegador não suporta.
- `three` e bonecos estilizados no bundle de produção enquanto não houver modelos `.glb` fotorrealistas com PBR reais.
- Fotos de banco genérico, embalagens plásticas genéricas ou miniaturas achatadas (`MiniScoop`) no lugar dos retratos da casa.
- Paleta ou fontes de outros sites: a referência de estrutura é só estrutura; cor e tipografia são as do `tokens.css`.
