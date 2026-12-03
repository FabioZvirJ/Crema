import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { App } from '@/app/App';
import { FLAVORS_CATALOG } from '@/domain/flavors';

describe('Sabores — A Vitrine', () => {
  it('shows every flavor in one grid and the first one as the large tile', async () => {
    render(<App initialRoute="/sabores" />);
    await screen.findByRole('heading', { level: 1, name: /Nossos Sabores/i });
    const grid = screen.getByRole('tabpanel');
    expect(within(grid).getAllByRole('article')).toHaveLength(FLAVORS_CATALOG.length);
    expect(grid.querySelectorAll('.vitrine-card.is-featured')).toHaveLength(1);
    expect(screen.getByText(`${FLAVORS_CATALOG.length} sabores`)).toBeInTheDocument();
  });

  it('credits every openly licensed scoop photo, on the page and in the modal', async () => {
    render(<App initialRoute="/sabores" />);
    await screen.findByRole('heading', { level: 1, name: /Nossos Sabores/i });

    const credited = FLAVORS_CATALOG.filter((f) => f.scoopCredit);
    const credits = screen.getByText('Créditos das fotos dos sabores').closest('section')!;
    for (const flavor of credited) {
      expect(within(credits).getAllByText(`“${flavor.scoopCredit!.title}”`).length).toBeGreaterThan(0);
    }

    // A flavor shown with its third-party cut-out (no own photo) credits it in the modal too.
    const withoutPhoto = credited.find((f) => !f.image)!;
    fireEvent.click(screen.getByRole('button', { name: `Ver detalhes de ${withoutPhoto.name}` }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/Foto ilustrativa/)).toBeInTheDocument();
    expect(within(dialog).getByText(`“${withoutPhoto.scoopCredit!.title}”`)).toBeInTheDocument();
  });
});
