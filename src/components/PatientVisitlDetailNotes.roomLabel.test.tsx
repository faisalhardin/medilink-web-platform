/** @vitest-environment happy-dom */
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import type { PatientVisit, PatientVisitDetail } from '@models/patient';
import { EARLIER_NOTES_TAB_ID, type JourneyTab } from '@utils/journeyTabs';
import { PatientVisitlDetailNotes } from './PatientVisitlDetailNotes';

vi.mock('./EditorComponent', () => ({
  EditorComponent: ({ id }: { id: string }) => <div data-testid={id} />,
}));

vi.mock('@utils/toast', () => ({
  showErrorToast: vi.fn(),
  showInfoToast: vi.fn(),
}));

// Real English copy, so the assertions read like the screen does.
vi.mock('i18next', async () => {
  const en = (await import('../i18n/locales/en.json')).default as unknown as Record<string, Record<string, string>>;
  return {
    t: (key: string, vars?: Record<string, string>) => {
      const [group, name] = key.split('.');
      const raw = en[group]?.[name] ?? key;
      return vars ? raw.replace(/{{(\w+)}}/g, (_, token: string) => vars[token] ?? '') : raw;
    },
  };
});

const patientVisit = {
  id: 1,
  journey_point_id: 'treatment',
  service_point_id: 4,
  patient: { uuid: 'p-1' },
} as PatientVisit;

const filled = { blocks: [{ type: 'paragraph', data: { text: 'Catatan' } }] };

const earlierTab: JourneyTab = {
  id: EARLIER_NOTES_TAB_ID,
  name: 'Earlier notes',
  position: 2,
  is_owned: false,
  type: 'journey',
  readOnly: true,
};

const treatmentTab: JourneyTab = {
  id: 'treatment',
  name: 'Treatment',
  position: 1,
  is_owned: true,
  type: 'journey',
};

// Seeded notes: room 4 is the visit's current room, 7 and 9 resolve nowhere.
const earlierNotes: PatientVisitDetail[] = [
  {
    id: 21,
    id_trx_patient_visit: 1,
    journey_point_id: 'registration',
    service_point_id: 7,
    notes: filled,
    create_time: '2024-08-15T02:10:00.000Z',
  },
  {
    id: 22,
    id_trx_patient_visit: 1,
    journey_point_id: 'registration',
    service_point_id: 4,
    notes: filled,
    create_time: '2024-08-15T03:10:00.000Z',
  },
  {
    id: 23,
    id_trx_patient_visit: 1,
    journey_point_id: 'registration',
    service_point_id: 9,
    notes: {},
    create_time: '2024-08-15T04:10:00.000Z',
  },
];

const currentRoomNote: PatientVisitDetail = {
  id: 11,
  id_trx_patient_visit: 1,
  journey_point_id: 'treatment',
  service_point_id: 4,
  notes: filled,
};

const otherRoomNote: PatientVisitDetail = {
  id: 12,
  id_trx_patient_visit: 1,
  journey_point_id: 'treatment',
  service_point_id: 7,
  notes: filled,
};

function tabTitles(container: HTMLElement): string[] {
  return [...container.querySelectorAll('[role="tab"]')].map((tab) => tab.getAttribute('title') ?? '');
}

describe('PatientVisitlDetailNotes room labels while the room list loads', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  function renderEarlier(roomsReady: boolean, notes = earlierNotes) {
    return act(async () => {
      root.render(
        <PatientVisitlDetailNotes
          patientVisit={patientVisit}
          activeTab={earlierTab}
          tabNotes={[]}
          earlierNotes={notes}
          journeyPoints={[{ id: 'treatment', name: 'Treatment', position: 1, board_id: 1, is_owned: true }]}
          upsertVisitDetailFunc={vi.fn()}
          updateVisitFunc={vi.fn()}
          roomNames={{}}
          roomsReady={roomsReady}
          currentRoomName="Poli Umum"
        />,
      );
    });
  }

  function renderCurrentStep(roomsReady: boolean) {
    return act(async () => {
      root.render(
        <PatientVisitlDetailNotes
          patientVisit={patientVisit}
          visitDetail={currentRoomNote}
          activeTab={treatmentTab}
          tabNotes={[currentRoomNote, otherRoomNote]}
          journeyPoints={[{ id: 'treatment', name: 'Treatment', position: 1, board_id: 1, is_owned: true }]}
          upsertVisitDetailFunc={vi.fn()}
          updateVisitFunc={vi.fn()}
          roomNames={{}}
          roomsReady={roomsReady}
          currentRoomName="Poli Umum"
        />,
      );
    });
  }

  it('shows no room label for an unresolved room while the room list is in flight', async () => {
    await renderEarlier(false);

    const text = container.textContent ?? '';
    // Room 4 is the visit's current room, so its name needs no room list.
    expect(text).toContain('Taken in Poli Umum');
    expect(text).not.toContain('Room unknown');
    expect(text).not.toMatch(/Room \d+/);
  });

  it('shows the unnamed-room label once the room list has arrived', async () => {
    await renderEarlier(true);

    const text = container.textContent ?? '';
    expect(text).toContain('Taken in Poli Umum');
    expect(text).toContain('Room unknown');
    expect(text).not.toMatch(/Room \d+/);
  });

  it('uses a note room name straight away, without waiting for the room list', async () => {
    await renderEarlier(false, [{ ...earlierNotes[0], service_point_name: 'Poli Gigi' }]);

    expect(container.textContent).toContain('Taken in Poli Gigi');
    expect(container.textContent).not.toContain('Room unknown');
  });

  it('keeps one tab per room, with no unnamed label until the room list is ready', async () => {
    await renderCurrentStep(false);

    expect(tabTitles(container)).toEqual(['Poli Umum', '…']);

    await renderCurrentStep(true);

    // Same two tabs: only the label of the unresolved room changes.
    expect(tabTitles(container)).toEqual(['Poli Umum', 'Room unknown']);
    expect(container.textContent).not.toMatch(/Room \d+/);
  });
});
