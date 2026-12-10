import { useId } from 'react';
import type { BotanicalMotif, FlavorItem } from '@/domain/types';
import { optimizedPhoto } from './optimizedPhoto';

/** Default culinary palette when a flavor does not specify `placeholderTone`. */
const MOTIF_TONES: Readonly<Record<BotanicalMotif, readonly [string, string]>> = Object.freeze({
  pistachio: ['#d7dfb0', '#8d9b58'],
  cacao: ['#86523d', '#3e2015'],
  berries: ['#cf627d', '#7d1e3b'],
  lemon: ['#f8eba8', '#d7b445'],
  caramel: ['#e2aa6c', '#9e6229'],
  amarena: ['#b23d53', '#5c1226'],
});

interface FlavorScoopProps {
  readonly flavor: FlavorItem;
  readonly className?: string;
}

function FlavorInclusions({ flavorId }: { readonly flavorId: string }) {
  switch (flavorId) {
    case 'baunilha':
      // Fine Madagascar vanilla bean specks across the cream folds
      return (
        <g fill="#3a2416" opacity="0.58">
          <circle cx="82" cy="134" r="1.15" />
          <circle cx="108" cy="126" r="0.95" />
          <circle cx="124" cy="145" r="1.2" />
          <circle cx="93" cy="156" r="0.9" />
          <circle cx="72" cy="152" r="1.05" />
          <circle cx="115" cy="162" r="1.1" />
          <circle cx="99" cy="140" r="0.85" />
          <circle cx="131" cy="132" r="0.9" />
        </g>
      );
    case 'cocco-mango-cioccolato':
      // Ripe mango gold + dark chocolate marbling ribbons
      return (
        <g fill="none" strokeLinecap="round">
          <path
            d="M66 150C84 134 108 136 134 148"
            stroke="#e5941e"
            strokeWidth="5.5"
            opacity="0.72"
          />
          <path
            d="M74 166C95 154 116 156 136 165"
            stroke="#4a2518"
            strokeWidth="3.2"
            opacity="0.78"
          />
          <path
            d="M84 128C98 121 114 123 125 132"
            stroke="#4a2518"
            strokeWidth="2.2"
            opacity="0.65"
          />
        </g>
      );
    case 'doppio-di-latte':
      // Rich copper-kettle dulce de leche ribbons
      return (
        <g fill="none" stroke="#6f3611" strokeLinecap="round" opacity="0.62">
          <path d="M65 148C86 133 112 135 136 150" strokeWidth="4.8" />
          <path d="M76 165C96 155 115 156 131 166" strokeWidth="3.4" />
        </g>
      );
    case 'stracciatella':
      // Hand-shaved dark chocolate shards folded into fior di latte
      return (
        <g fill="#361b12" opacity="0.82">
          <rect x="76" y="132" width="9" height="2.6" rx="1.2" transform="rotate(-22 76 132)" />
          <rect x="108" y="127" width="11" height="2.8" rx="1.2" transform="rotate(18 108 127)" />
          <rect x="92" y="148" width="12" height="2.6" rx="1.2" transform="rotate(-11 92 148)" />
          <rect x="119" y="150" width="8.5" height="2.5" rx="1.1" transform="rotate(29 119 150)" />
          <rect x="72" y="156" width="10" height="2.4" rx="1.1" transform="rotate(14 72 156)" />
          <rect x="103" y="164" width="9" height="2.4" rx="1.1" transform="rotate(-19 103 164)" />
        </g>
      );
    case 'fior-di-canella':
      // Warm Ceylon cinnamon swirl & spice dust
      return (
        <g>
          <path
            d="M70 152C90 138 112 140 132 154"
            fill="none"
            stroke="#8c4c24"
            strokeWidth="3.8"
            strokeLinecap="round"
            opacity="0.6"
          />
          <g fill="#7d411d" opacity="0.48">
            <circle cx="88" cy="132" r="1.1" />
            <circle cx="114" cy="135" r="1.2" />
            <circle cx="102" cy="160" r="1" />
          </g>
        </g>
      );
    case 'brigadeiro-limao-siciliano':
    case 'pina-colada':
    case 'milho-doro':
      // Delicate citrus zest / golden botanical flecks
      return (
        <g fill="none" stroke="#b69324" strokeWidth="1.7" strokeLinecap="round" opacity="0.65">
          <path d="M80 135Q85 131 89 135" />
          <path d="M114 131Q119 128 122 133" />
          <path d="M96 154Q102 150 106 155" />
          <path d="M122 154Q126 151 129 156" />
        </g>
      );
    default:
      return null;
  }
}

function VaultBotanicalCrest({ motif }: { readonly motif: BotanicalMotif }) {
  switch (motif) {
    case 'lemon':
      return (
        <g stroke="currentColor" strokeWidth="1.05" fill="none" strokeLinecap="round" opacity="0.46">
          <circle cx="100" cy="56" r="13" />
          <circle cx="100" cy="56" r="9.5" strokeDasharray="1.5 2.2" />
          <path d="M100 46V66M90 56H110M93 49L107 63M107 49L93 63" opacity="0.65" />
          <path d="M74 62C66 56 64 47 70 42C77 45 80 53 74 62Z" />
          <path d="M126 62C134 56 136 47 130 42C123 45 120 53 126 62Z" />
        </g>
      );
    case 'cacao':
      return (
        <g stroke="currentColor" strokeWidth="1.05" fill="none" strokeLinecap="round" opacity="0.46">
          <ellipse cx="100" cy="55" rx="9" ry="14" />
          <path d="M100 41V69M93 49Q100 52 107 49M92 58Q100 61 108 58" opacity="0.7" />
          <path d="M78 62C70 55 70 46 77 41C83 46 83 55 78 62Z" />
          <path d="M122 62C130 55 130 46 123 41C117 46 117 55 122 62Z" />
        </g>
      );
    case 'berries':
    case 'amarena':
      return (
        <g stroke="currentColor" strokeWidth="1.05" fill="none" strokeLinecap="round" opacity="0.46">
          <circle cx="93" cy="60" r="6.5" />
          <circle cx="108" cy="61" r="6" />
          <path d="M93 53C95 43 100 38 106 35C105 43 106 49 108 55" />
          <path d="M106 35C113 35 118 40 116 46C110 46 106 41 106 35Z" />
        </g>
      );
    case 'pistachio':
    case 'caramel':
    default:
      return (
        <g stroke="currentColor" strokeWidth="1.05" fill="none" strokeLinecap="round" opacity="0.46">
          <path d="M100 72V38" />
          <path d="M100 62C88 57 83 48 88 40C96 43 100 52 100 62Z" />
          <path d="M100 62C112 57 117 48 112 40C104 43 100 52 100 62Z" />
          <circle cx="100" cy="34" r="2.2" fill="currentColor" stroke="none" />
        </g>
      );
  }
}

/**
 * Unified Batel Arch portrait for both Galeria cards and FlavorModal.
 * - Real studio/macro photographs fill the vaulted arch edge-to-edge.
 * - Flavors awaiting photography render a tailored Italian apothecary & spatula plate
 *   in the exact same arch geometry so cards and modals never clash in style.
 */
export function FlavorScoop({ flavor, className = '' }: FlavorScoopProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');

  if (flavor.image) {
    return (
      <img
        src={optimizedPhoto(flavor.image)}
        alt={flavor.name}
        className={`${className} is-photo`.trim()}
        style={flavor.imagePosition ? { objectPosition: flavor.imagePosition } : undefined}
        loading="lazy"
        decoding="async"
      />
    );
  }

  const [light, dark] = flavor.placeholderTone ?? MOTIF_TONES[flavor.motif];
  const id = (name: string) => `${name}-${uid}`;

  return (
    <svg
      viewBox="0 0 200 240"
      role="img"
      aria-label={flavor.name}
      className={`${className} is-atelier`.trim()}
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <linearGradient id={id('paper')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fbf6ee" stopOpacity="0.92" />
          <stop offset="62%" stopColor={light} stopOpacity="0.38" />
          <stop offset="100%" stopColor={dark} stopOpacity="0.28" />
        </linearGradient>
        <radialGradient id={id('dome')} cx="38%" cy="30%" r="68%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="28%" stopColor={light} />
          <stop offset="100%" stopColor={dark} />
        </radialGradient>
        <linearGradient id={id('fold')} x1="0.15" y1="0.1" x2="0.85" y2="0.95">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.55" />
          <stop offset="50%" stopColor={light} stopOpacity="0.2" />
          <stop offset="100%" stopColor="#2c140c" stopOpacity="0.24" />
        </linearGradient>
        <radialGradient id={id('shadow')} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#2c140c" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#2c140c" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Warm paper wash inside the Batel arch */}
      <rect width="200" height="240" fill={`url(#${id('paper')})`} />

      {/* Inner apothecary arch rule */}
      <path
        d="M14 226V96A86 86 0 0 1 186 96V226Z"
        fill="none"
        stroke="#7a5440"
        strokeOpacity="0.26"
        strokeWidth="1"
      />

      {/* Botanical crest in the upper vault */}
      <g style={{ color: '#6e4736' }}>
        <VaultBotanicalCrest motif={flavor.motif} />
      </g>

      {/* Soft contact shadow under the ceramic coupe */}
      <ellipse cx="100" cy="197" rx="52" ry="9" fill={`url(#${id('shadow')})`} />

      {/* Sculpted artisanal spatula gelato dome */}
      <g>
        <path
          d="M52 168C50 132 71 106 101 106C130 106 150 131 148 168Z"
          fill={`url(#${id('dome')})`}
        />
        {/* Spatula crest fold */}
        <path
          d="M60 164C66 138 88 120 116 118C101 132 96 148 104 166Z"
          fill={`url(#${id('fold')})`}
        />
        {/* Highlight crest */}
        <path
          d="M72 134C83 119 101 114 117 118"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2.6"
          strokeLinecap="round"
          opacity="0.55"
        />
        <FlavorInclusions flavorId={flavor.id} />
      </g>

      {/* Minimalist Italian ceramic coupe rim & pedestal */}
      <g>
        <path
          d="M44 166H156C152 184 132 194 100 194C68 194 48 184 44 166Z"
          fill="#f6eee2"
          stroke="#8a624c"
          strokeOpacity="0.45"
          strokeWidth="1.1"
        />
        <ellipse
          cx="100"
          cy="166"
          rx="56"
          ry="5.5"
          fill="#fdf9f3"
          stroke="#8a624c"
          strokeOpacity="0.5"
          strokeWidth="1.1"
        />
        <path
          d="M84 193L78 204H122L116 193"
          fill="#efe3d2"
          stroke="#8a624c"
          strokeOpacity="0.42"
          strokeWidth="1"
          strokeLinejoin="round"
        />
      </g>

      {/* Micro atelier caption */}
      <text
        x="100"
        y="220"
        textAnchor="middle"
        fontSize="6.5"
        fontWeight="600"
        letterSpacing="2.1"
        fill="#6e4736"
        opacity="0.62"
        fontFamily="var(--font-sans)"
      >
        RECEITA DO LAB
      </text>
    </svg>
  );
}
