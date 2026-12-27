/** @vitest-environment happy-dom */
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from '../i18n/locales/en.json';
import id from '../i18n/locales/id.json';
import { MobileNavHeader } from './MobileNavHeader';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('hooks/useJourneyBoards', () => ({ getJourneyBoardsCached: vi.fn().mockResolvedValue([]) }));

void i18next.use(initReactI18next).init({
  resources: { en: { translation: en }, id: { translation: id } },
  lng: 'en',
  interpolation: { escapeValue: false },
});

describe('MobileNavHeader on visit pages', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it.each([
    { path: '/visits/7', lng: 'en', label: 'Visit' },
    { path: '/visits/7/diagnosis', lng: 'en', label: 'Visit' },
    { path: '/visits/7', lng: 'id', label: 'Kunjungan' },
    { path: '/visits/7/diagnosis', lng: 'id', label: 'Kunjungan' },
  ])('shows "$label" on $path in $lng', async ({ path, lng, label }) => {
    await act(async () => {
      await i18next.changeLanguage(lng);
      root.render(
        <MemoryRouter initialEntries={[path]}>
          <MobileNavHeader isMobileNavOpen={false} setIsMobileNavOpen={vi.fn()} />
        </MemoryRouter>,
      );
    });

    expect(container.textContent).toBe(label);
  });
});
