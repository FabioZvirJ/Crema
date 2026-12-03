# DESIGN.md — crema lab

Guia visual do site da Crema Lab. Vale para quem desenha, quem programa e para qualquer IA que gere telas ou componentes para este projeto. Em caso de dúvida, este arquivo vence o gosto pessoal.

## 1. A ideia

**"O gelato que se constrói."** O site conta a história da Crema enquanto um gelato é montado, camada por camada: a casquinha é a base (a técnica italiana), cada bola é um capítulo (ingredientes reais, alma brasileira, pequenos lotes) e a finalização é o convite para o Lab.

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
2. **Nativo primeiro.** Revelações com CSS ligado ao scroll (`animation-timeline: view()`) dentro de `@supports`; troca de página e foto compartilhada com View Transitions. JavaScript só quando o CSS não consegue (o palco 3D).
3. **Sem suporte = sem animação**, nunca conteúdo escondido.
4. **`prefers-reduced-motion`:** tudo aparece já no estado final; o gelato aparece montado e parado.
5. Nada de cursor customizado, parallax pesado, vídeo genérico de fundo ou vidro fosco espalhado.

## 5. Camadas de CSS

`src/styles/index.css` declara: `vendor, tokens, legacy, base, brand, components, pages, utilities`. Camadas posteriores vencem as anteriores independentemente da especificidade. `legacy` é o CSS de antes do redesign e encolhe a cada página refeita; código novo **nunca** vai para `legacy.css`.

## 6. Fotografia

- Só fotos reais da Crema (lojas, equipe, produto, eventos), em `public/assets/images/real/` e `flavors/`, sempre `.webp`, com `width`/`height` e `alt` descritivo em português.
- Formato preferido: vertical 3:4 (cabe no arco).
- Fotos de terceiros só com licença aberta e crédito visível (`scoopCredit`).
- Logos de parceiros só com arquivo oficial enviado pelo parceiro; até lá, nome em texto.

## 7. Voz

Português do Brasil, caloroso e preciso. Frases curtas. Sem jargão de marketing ("experiência única e inesquecível"). Termos italianos com parcimônia (gelato, pozzetti) e sempre explicados pelo contexto. Marca sempre em minúsculas no logotipo: **crema lab**.

## 8. Não faça

- Template genérico de IA: hero com gradiente roxo, cards de vidro, ícones 3D de banco.
- Texto sobre foto sem tratamento de contraste.
- Mais de um elemento manuscrito por tela.
- Cor fora dos tokens (sem hex solto em componente novo).
- Animação que esconde conteúdo quando o navegador não suporta.
- three.js no carregamento inicial de qualquer página.
