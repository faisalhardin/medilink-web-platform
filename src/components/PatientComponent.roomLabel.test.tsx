/** @vitest-environment happy-dom */
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import type { GetPatientVisitDetailedResponse, Patient, PatientVisit } from '@models/patient';
import { GetPatientVisitDetailedByID, ListVisitsByParams } from '@requests/patient';
import { listServicePoints } from '@requests/servicePoint';
import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from '../i18n/locales/en.json';
import id from '../i18n/locales/id.json';
import { PatientVisitsComponent } from './PatientComponent';

// Real copy, without src/i18n/config.ts's localStorage lookup.
const i18n = i18next.createInstance();
void i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, id: { translation: id } },
  lng: 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

vi.mock('@requests/patient', () => ({
  GetPatientVisitDetailedByID: vi.fn(),
  ListPatients: vi.fn().mockResolvedValue([]),
  ListVisitsByParams: vi.fn(),
  RegisterPatientRequest: vi.fn(),
}));

vi.mock('@requests/servicePoint', () => ({
  listServicePoints: vi.fn(),
}));

vi.mock('./EditorComponent', () => ({
  EditorComponent: ({ id }: { id: string }) => <div data-testid={id} />,
}));

const patient = { uuid: 'p-1', name: 'Budi' } as Patient;

const visits = [
  { id: 101, visit_serial_number: 7, create_time: '2024-08-15T02:00:00.000Z' },
  { id: 102, visit_serial_number: 8, create_time: '2024-08-16T02:00:00.000Z' },
] as PatientVisit[];

/** Seeded visit detail: room 4 is the visit's current room, 5 only exists in the room list. */
function visitDetail(
  id: number,
  journeypoints: GetPatientVisitDetailedResponse['patient_journeypoints'],
): GetPatientVisitDetailedResponse {
  return {
    id,
    create_time: '2024-08-15T02:00:00.000Z',
    service_point_id: 4,
    service_point_name: 'Poli Umum',
    patient_journeypoints: journeypoints,
  } as GetPatientVisitDetailedResponse;
}

const firstVisitDetail = visitDetail(101, [
  {
    id: 1,
    id_trx_patient_visit: 101,
    journey_point_id: 'registration',
    name_mst_journey_point: 'Registration',
    service_point_id: 7,
    service_point_name: 'Poli Gigi',
    notes: { blocks: [{ type: 'paragraph', data: { text: 'Keluhan' } }] },
    create_time: '2024-08-15T02:10:00.000Z',
  },
  {
    id: 2,
    id_trx_patient_visit: 101,
    journey_point_id: 'treatment',
    name_mst_journey_point: 'Treatment',
    service_point_id: 4,
    notes: { blocks: [] },
    create_time: '2024-08-15T03:10:00.000Z',
  },
  {
    id: 3,
    id_trx_patient_visit: 101,
    journey_point_id: 'finished',
    name_mst_journey_point: 'Finished',
    service_point_id: 99,
    notes: { blocks: [] },
    create_time: '2024-08-15T04:10:00.000Z',
  },
  {
    id: 4,
    id_trx_patient_visit: 101,
    journey_point_id: 'walkin',
    name_mst_journey_point: 'Walk in',
    notes: { blocks: [] },
    create_time: '2024-08-15T05:10:00.000Z',
  },
]);

const secondVisitDetail = visitDetail(102, [
  {
    id: 5,
    id_trx_patient_visit: 102,
    journey_point_id: 'registration',
    name_mst_journey_point: 'Registration',
    service_point_id: 5,
    notes: { blocks: [] },
    create_time: '2024-08-16T02:10:00.000Z',
  },
]);

const rooms = [
  { id: 4, name: 'Poli Umum' },
  { id: 5, name: 'Kasir' },
];

function renderDrawer(root: Root) {
  return act(async () => {
    root.render(
      <PatientVisitsComponent patient_uuid="p-1" limit={5} offset={0} patient={patient} isInDrawer />,
    );
  });
}

async function clickVisitTab(container: HTMLElement, label: string) {
  const tab = [...container.querySelectorAll('nav > div')].find((el) => el.textContent?.includes(label));
  await act(async () => {
    tab?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
}

describe('PatientVisitsComponent care path room labels', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(async () => {
    await i18n.changeLanguage('en');
    vi.mocked(ListVisitsByParams).mockResolvedValue(visits);
    vi.mocked(GetPatientVisitDetailedByID).mockImplementation(async (id: number) =>
      id === 102 ? secondVisitDetail : firstVisitDetail,
    );
    vi.mocked(listServicePoints).mockResolvedValue(rooms as Awaited<ReturnType<typeof listServicePoints>>);
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    vi.clearAllMocks();
  });

  it('labels each note from its own room name, the visit, or the room list', async () => {
    await renderDrawer(root);

    const text = container.textContent ?? '';
    // Room 7 is not in the room list (archived for a non-admin): the note name carries it.
    expect(text).toContain('Taken in Poli Gigi');
    // Room 4 is the visit's current room.
    expect(text).toContain('Taken in Poli Umum');
    // Room 99 resolves nowhere.
    expect(text).toContain('Room unknown');
    expect(text).toContain('No room recorded');
    expect(text).not.toMatch(/Room \d+/);
  });

  it('requests the room list once across a visit tab switch', async () => {
    await renderDrawer(root);
    expect(listServicePoints).toHaveBeenCalledTimes(1);

    await clickVisitTab(container, 'Visit #8');

    expect(listServicePoints).toHaveBeenCalledTimes(1);
    // Room 5 only has a name in the room list, so the kept list is what renders it.
    expect(container.textContent).toContain('Taken in Kasir');
    expect(container.textContent).not.toMatch(/Room \d+/);
  });

  it('shows no room segment for an unresolved room while the room list is in flight', async () => {
    type RoomList = typeof rooms;
    let release: (list: RoomList) => void = () => {};
    vi.mocked(listServicePoints).mockReturnValue(
      new Promise((resolve) => {
        release = resolve as (list: RoomList) => void;
      }) as ReturnType<typeof listServicePoints>,
    );

    await renderDrawer(root);

    // Names from the visit detail land straight away; the unknown room waits instead of flashing.
    expect(container.textContent).toContain('Taken in Poli Gigi');
    expect(container.textContent).not.toContain('Room unknown');

    await act(async () => {
      release(rooms);
    });

    expect(container.textContent).toContain('Room unknown');
  });

  it('still shows visit-detail names when the room list request fails', async () => {
    vi.mocked(listServicePoints).mockRejectedValue(new Error('forbidden'));

    await renderDrawer(root);

    const text = container.textContent ?? '';
    expect(text).toContain('Taken in Poli Gigi');
    expect(text).toContain('Taken in Poli Umum');
    expect(text).toContain('Room unknown');
    expect(text).not.toMatch(/Room \d+/);
  });

  it('shows no raw room id in Indonesian either', async () => {
    await i18n.changeLanguage('id');

    await renderDrawer(root);

    const text = container.textContent ?? '';
    expect(text).toContain('Diambil di Poli Gigi');
    expect(text).toContain('Ruangan tidak diketahui');
    expect(text).not.toMatch(/Ruangan \d+/);
    expect(text).not.toMatch(/Room \d+/);
  });
});
