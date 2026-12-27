/** @vitest-environment happy-dom */
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GetPatientVisitDetailedResponse, Patient, PatientVisit } from '@models/patient';
import { GetPatientVisitDetailedByID, ListVisitsByParams } from '@requests/patient';
import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from '../i18n/locales/en.json';
import { PatientVisitsComponent } from './PatientComponent';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

void i18next.createInstance().use(initReactI18next).init({
  resources: { en: { translation: en } },
  lng: 'en',
  interpolation: { escapeValue: false },
});

vi.mock('@requests/patient', () => ({
  GetPatientVisitDetailedByID: vi.fn(),
  ListPatients: vi.fn().mockResolvedValue([]),
  ListVisitsByParams: vi.fn(),
  RegisterPatientRequest: vi.fn(),
}));

vi.mock('@requests/servicePoint', () => ({
  listServicePoints: vi.fn().mockResolvedValue([]),
}));

vi.mock('./EditorComponent', () => ({
  EditorComponent: ({ id }: { id: string }) => <div data-testid={id} />,
}));

const patient = { uuid: 'p-1', name: 'Budi' } as Patient;

// 101 has overview content; 102 is numbered but empty; 103 and 104 have no serial.
const visits = [
  { id: 101, visit_serial_number: 7, create_time: '2024-08-15T02:00:00.000Z' },
  { id: 102, visit_serial_number: 8, create_time: '2024-08-16T02:00:00.000Z' },
  { id: 103, create_time: '2024-08-17T02:00:00.000Z' },
  { id: 104, visit_serial_number: null, create_time: '2024-08-18T02:00:00.000Z' },
] as PatientVisit[];

const details = visits.map((visit) => ({
  ...visit,
  patient_journeypoints: [],
  anamnesa: visit.id === 101 ? { chief_complaint: 'Batuk' } : null,
})) as unknown as GetPatientVisitDetailedResponse[];

describe.each([
  { view: 'drawer', isInDrawer: true },
  { view: 'full view', isInDrawer: false },
])('PatientVisitsComponent visit numbers in the $view', ({ isInDrawer }) => {
  let container: HTMLDivElement;
  let root: Root;

  const tabs = () => [...container.querySelectorAll<HTMLElement>('nav > div')];
  const tabLabels = () => tabs().map((tab) => tab.querySelector('span')?.textContent);
  /** Visit headings outside the tab strip. */
  const headings = () =>
    [...container.querySelectorAll('h3')].map((el) => el.textContent).filter((text) => /^Visit\b/.test(text ?? ''));
  const clickTab = (index: number) =>
    act(async () => {
      tabs()[index].dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

  beforeEach(async () => {
    vi.mocked(ListVisitsByParams).mockResolvedValue(visits);
    vi.mocked(GetPatientVisitDetailedByID).mockImplementation(
      async (id: number) => details.find((detail) => detail.id === id)!,
    );
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root.render(
        <PatientVisitsComponent patient_uuid="p-1" limit={5} offset={0} patient={patient} isInDrawer={isInDrawer} />,
      );
    });
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.mocked(GetPatientVisitDetailedByID).mockReset();
  });

  it('labels tabs by serial, or plain Visit with the date when missing', () => {
    expect(tabLabels()).toEqual(['Visit #7', 'Visit #8', 'Visit', 'Visit']);
    for (const tab of tabs().slice(2)) {
      expect(tab.textContent).toMatch(/2024/);
      expect(tab.textContent).not.toContain('#');
    }
    expect(container.textContent).not.toMatch(/#10\d/);
  });

  it('heads the selected visit with its serial', () => {
    expect(container.textContent).toContain('Batuk');
    expect(headings()).toEqual(['Visit #7']);
  });

  it('fetches by table id and heads a visit with no overview content', async () => {
    await clickTab(1);

    expect(GetPatientVisitDetailedByID).toHaveBeenLastCalledWith(102);
    expect(container.textContent).toContain('This visit has no journey points');
    expect(headings()).toEqual(['Visit #8']);
  });

  it.each([
    { index: 2, id: 103 },
    { index: 3, id: 104 },
  ])('still loads visit $id, which has no serial', async ({ index, id }) => {
    await clickTab(index);

    expect(GetPatientVisitDetailedByID).toHaveBeenLastCalledWith(id);
    expect(container.textContent).toContain('This visit has no journey points');
    expect(headings()).toEqual(isInDrawer ? [] : ['Visit']);
  });
});
