import { describe, expect, it } from 'vitest';
import { SHARE_CARD_FILE, drawShareCard, shareCardText } from '@/features/lab/experience/shareCard';

describe('share card', () => {
  it('says what was built, in plain Portuguese', () => {
    expect(
      shareCardText({
        vesselName: 'Casquinha artesanal',
        flavors: [
          { id: 'pistacchio', name: "Pistacchio L'Arti" },
          { id: 'rosso', name: 'Rosso Frapone' },
        ],
      }),
    ).toBe("Montei o meu gelato no laboratório da crema lab: casquinha artesanal com pistacchio l'arti e rosso frapone.");
    expect(shareCardText({ vesselName: 'Copinho', flavors: [{ id: 'a', name: 'Baunilha' }] })).toBe(
      'Montei o meu gelato no laboratório da crema lab: copinho com baunilha.',
    );
  });

  it('names the file for a phone gallery and never throws without a 2D canvas', async () => {
    expect(SHARE_CARD_FILE).toMatch(/^[a-z0-9-]+\.png$/);
    const card = await drawShareCard({
      photo: null,
      ticketNo: 7,
      vesselName: 'Copinho',
      flavors: [{ id: 'a', name: 'Baunilha' }],
      site: 'crema lab',
    }).catch(() => 'threw');
    expect(card).not.toBe('threw');
  });
});
