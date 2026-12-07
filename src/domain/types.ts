export type FlavorCategory =
  | 'todos'
  | 'gelatos'
  | 'sorbets'
  | 'especiais'
  | 'cafes';

export type BotanicalMotif =
  | 'pistachio'
  | 'cacao'
  | 'berries'
  | 'lemon'
  | 'caramel'
  | 'amarena';

export interface FlavorItem {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly ingredientsText: string;
  readonly category: Exclude<FlavorCategory, 'todos'>;
  readonly secondaryCategories?: ReadonlyArray<Exclude<FlavorCategory, 'todos'>>;
  readonly image?: string;
  readonly imagePosition?: string;
  /** Studio portrait of one ball (same camera and light for every flavor), on a transparent background. */
  readonly scoopImage?: string;
  readonly placeholderTone?: readonly [string, string];
  readonly motif: BotanicalMotif;
  /** True when the flavor can be ordered right now (false: listed but unavailable). */
  readonly onMenu: boolean;
  readonly featuredOnHome?: boolean;
  readonly dietaryBadges: ReadonlyArray<string>;
  readonly pairingNote: string;
  readonly story: string;
}

export interface UnitFeatureTag {
  readonly icon: 'store' | 'home' | 'paw' | 'bag' | 'gelato' | 'pin' | 'building' | 'coffee';
  readonly label: string;
}

export interface LocationUnit {
  readonly id: 'batel' | 'barigui' | 'mueller';
  readonly headerLabel: string;
  readonly name: string;
  readonly address: string;
  readonly hoursPrimary: string;
  readonly hoursSecondary?: string;
  readonly image?: string;
  readonly imagePosition?: string;
  readonly tags: ReadonlyArray<UnitFeatureTag>;
  readonly mapsUrl: string;
  readonly mapPinCode: 'B' | 'C' | 'M';
  readonly coords: { readonly lat: number; readonly lng: number };
}

export interface InstagramItem {
  readonly id: string;
  readonly image: string;
  readonly alt: string;
  readonly caption: string;
}

export interface EventFaqCard {
  readonly id: string;
  readonly title: string;
  readonly description: string;
}

