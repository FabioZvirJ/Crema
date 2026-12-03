import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { RouterProvider } from '@/app/router';
import { HomePage } from '@/features/home/HomePage';
import { FLAVORS_CATALOG } from '@/domain/flavors';
import { STORY_ACTS, splitEmphasis } from '@/domain/storyActs';

describe('A Montagem — story data', () => {
  it('numbers the acts in order and only ever adds layers', () => {
    STORY_ACTS.forEach((act, index) => {
      expect(act.number).toBe(index + 1);
      const previous = STORY_ACTS[index - 1];
      if (!previous) return;
      // The stack of the previous act is the start of this one: scrolling down never swaps balls.
      expect(act.scene.scoops.slice(0, previous.scene.scoops.length)).toEqual(previous.scene.scoops);
      expect(act.scene.vesselId).toBe(previous.scene.vesselId);
    });
  });

  it('uses only flavors that exist in the catalog, and names the ball each act adds', () => {
    const ids = new Set(FLAVORS_CATALOG.map((f) => f.id));
    for (const act of STORY_ACTS) {
      for (const scoop of act.scene.scoops) expect(ids.has(scoop)).toBe(true);
      if (act.layer.flavorId) {
        expect(act.scene.scoops.at(-1)).toBe(act.layer.flavorId);
      }
    }
  });

  it('splits *emphasis* markers in title lines', () => {
    expect(splitEmphasis('sem *atalhos*.')).toEqual([
      { text: 'sem ', em: false },
      { text: 'atalhos', em: true },
      { text: '.', em: false },
    ]);
  });
});

/** IntersectionObserver stand-in that lets a test decide what is on the reading line. */
class FakeObserver {
  static instances: FakeObserver[] = [];
  readonly targets: Element[] = [];
  constructor(
    readonly callback: IntersectionObserverCallback,
    readonly options: IntersectionObserverInit = {}
  ) {
    FakeObserver.instances.push(this);
  }
  observe(el: Element) {
    this.targets.push(el);
  }
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
  fire(target: Element) {
    this.callback(
      [{ target, isIntersecting: true } as unknown as IntersectionObserverEntry],
      this as unknown as IntersectionObserver
    );
  }
}

function renderHome() {
  return render(
    <RouterProvider initialRoute="/">
      <HomePage onSelectFlavor={vi.fn()} />
    </RouterProvider>
  );
}

describe('A Montagem — Home', () => {
  beforeEach(() => {
    FakeObserver.instances = [];
    vi.stubGlobal('IntersectionObserver', FakeObserver);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('without WebGL shows the flat gelato and every chapter as real headings', () => {
    renderHome();
    expect(screen.getByRole('heading', { level: 1, name: /Gelato é pausa, é vida/i })).toBeInTheDocument();
    const headings = screen.getAllByRole('heading').map((h) => h.textContent);
    for (const act of STORY_ACTS) {
      expect(headings).toContain(act.titleLines.join(' ').replaceAll('*', ''));
    }
    expect(screen.getByRole('heading', { name: /Três endereços, uma pausa/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Felicidade Atemporal/i })).toBeInTheDocument();
    expect(document.querySelector('.story-flat')).not.toBeNull();
    expect(document.querySelector('canvas')).toBeNull();
  });

  it('adds a ball per act while scrolling down and takes them off scrolling back up', () => {
    const { container } = renderHome();
    const reader = FakeObserver.instances.find((o) => String(o.options.rootMargin).startsWith('-'));
    expect(reader).toBeDefined();
    const slots = container.querySelectorAll('.story-act-slot');
    expect(slots).toHaveLength(STORY_ACTS.length);

    const ticket = container.querySelector('.assembly-ticket') as HTMLElement;
    const scoops = () => container.querySelectorAll('.story-flat-scoop').length;

    expect(within(ticket).getByText('01/05')).toBeInTheDocument();
    expect(scoops()).toBe(0);

    act(() => reader!.fire(slots[3]!));
    expect(within(ticket).getByText('04/05')).toBeInTheDocument();
    expect(scoops()).toBe(3);
    expect(container.querySelectorAll('.assembly-ticket-row.is-done')).toHaveLength(4);

    act(() => reader!.fire(slots[1]!));
    expect(within(ticket).getByText('02/05')).toBeInTheDocument();
    expect(scoops()).toBe(1);

    act(() => reader!.fire(slots[0]!));
    expect(scoops()).toBe(0);
  });
});
