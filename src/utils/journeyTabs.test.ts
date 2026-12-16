import { describe, it, expect } from 'vitest';
import {
  buildJourneyTabs,
  canSaveVisitNote,
  earlierNotesForRender,
  filterNotesForTab,
  EARLIER_NOTES_TAB_ID,
} from './journeyTabs';
import { GetPatientVisitDetailedResponse, PatientVisitDetail } from '@models/patient';
import { JourneyPoint } from '@models/journey';

function makeJourneyPoint(id: number, name: string, position: number, is_owned = true): JourneyPoint {
  return { id, name, position, board_id: 1, is_owned };
}

function makeVisitDetail(id: number, journey_point_id: string, name_mst_journey_point: string): PatientVisitDetail {
  return {
    id,
    journey_point_id,
    name_mst_journey_point,
    id_trx_patient_visit: 1,
    notes: {},
  };
}

function makeDetailedVisit(
  journey_point_id: string,
  journey_point_name: string,
  patient_journeypoints: PatientVisitDetail[],
): GetPatientVisitDetailedResponse {
  return {
    id: 1,
    action: 'active',
    status: 'in_progress',
    notes: '',
    name: 'Test Patient',
    sex: 'male',
    id_mst_institution: 1,
    board_id: 1,
    journey_point_id,
    create_time: '2024-01-01T00:00:00Z',
    update_time: '2024-01-01T00:00:00Z',
    service_point_name: 'Room 1',
    service_point_id: 1,
    column_update_time: 123456,
    patient_journeypoints,
    patient: {
      uuid: 'test-uuid',
      nik: '1234567890123456',
      name: 'Test Patient',
      place_of_birth: 'Jakarta',
      date_of_birth: '1990-01-01',
      address: 'Test Address',
      sex: 'male',
      religion: 'islam',
      phone_number: '081234567890',
      email: 'test@test.com',
      emergency_contact_name: '',
      emergency_contact_phone: '',
      emergency_contact_relationship: '',
      blood_type: '',
      occupation: '',
    },
    journey_point: {
      id: journey_point_id,
      name: journey_point_name,
      position: 1,
      board_id: 1,
      is_owned: true,
    },
    product_cart: [],
  };
}

describe('buildJourneyTabs', () => {
  const earlierNotesLabel = 'Earlier notes';

  describe('when there are no older touchpoints (empty journey_point_id)', () => {
    it('should return unchanged output with no Earlier notes tab', () => {
      const journeyPoints = [
        makeJourneyPoint(1, 'Reception', 1),
        makeJourneyPoint(2, 'Consultation', 2),
      ];
      const detailedVisit = makeDetailedVisit('1', 'Reception', [
        makeVisitDetail(1, '1', 'Reception'),
        makeVisitDetail(2, '2', 'Consultation'),
      ]);

      const result = buildJourneyTabs(detailedVisit, journeyPoints, earlierNotesLabel);

      expect(result.journeyPointTabs).toHaveLength(2);
      expect(result.journeyPointTabs.map((t) => t.id)).toEqual(['1', '2']);
      expect(result.journeyPointTabs.some((t) => t.id === EARLIER_NOTES_TAB_ID)).toBe(false);
      expect(result.activeTab.id).toBe('1');
    });

    it('should not create Earlier notes tab when patient_journeypoints is empty', () => {
      const journeyPoints = [makeJourneyPoint(1, 'Reception', 1)];
      const detailedVisit = makeDetailedVisit('1', 'Reception', []);

      const result = buildJourneyTabs(detailedVisit, journeyPoints, earlierNotesLabel);

      expect(result.journeyPointTabs).toHaveLength(1);
      expect(result.journeyPointTabs[0].id).toBe('1');
      expect(result.activeTab.id).toBe('1');
    });
  });

  describe('when there are several empty-id touchpoints', () => {
    it('should group them into one Earlier notes tab placed last', () => {
      const journeyPoints = [
        makeJourneyPoint(1, 'Reception', 1),
        makeJourneyPoint(2, 'Consultation', 2),
      ];
      const detailedVisit = makeDetailedVisit('1', 'Reception', [
        makeVisitDetail(1, '1', 'Reception'),
        makeVisitDetail(2, '', ''),
        makeVisitDetail(3, '', ''),
        makeVisitDetail(4, '2', 'Consultation'),
      ]);

      const result = buildJourneyTabs(detailedVisit, journeyPoints, earlierNotesLabel);

      expect(result.journeyPointTabs).toHaveLength(3);
      const earlierNotesTab = result.journeyPointTabs.find((t) => t.id === EARLIER_NOTES_TAB_ID);
      expect(earlierNotesTab).toBeDefined();
      expect(earlierNotesTab!.name).toBe('Earlier notes');
      expect(earlierNotesTab!.readOnly).toBe(true);
      expect(earlierNotesTab!.is_owned).toBe(false);

      const sortedTabs = [...result.journeyPointTabs].sort((a, b) => a.position - b.position);
      expect(sortedTabs[sortedTabs.length - 1].id).toBe(EARLIER_NOTES_TAB_ID);
    });

    it('should use the provided i18n label for the tab name', () => {
      const journeyPoints = [makeJourneyPoint(1, 'Reception', 1)];
      const detailedVisit = makeDetailedVisit('1', 'Reception', [
        makeVisitDetail(1, '', ''),
      ]);

      const resultEn = buildJourneyTabs(detailedVisit, journeyPoints, 'Earlier notes');
      const resultId = buildJourneyTabs(detailedVisit, journeyPoints, 'Catatan lama');

      const earlierTabEn = resultEn.journeyPointTabs.find((t) => t.id === EARLIER_NOTES_TAB_ID);
      const earlierTabId = resultId.journeyPointTabs.find((t) => t.id === EARLIER_NOTES_TAB_ID);

      expect(earlierTabEn!.name).toBe('Earlier notes');
      expect(earlierTabId!.name).toBe('Catatan lama');
    });

    it('should set readOnly flag on the Earlier notes tab', () => {
      const journeyPoints = [makeJourneyPoint(1, 'Reception', 1)];
      const detailedVisit = makeDetailedVisit('1', 'Reception', [
        makeVisitDetail(1, '1', 'Reception'),
        makeVisitDetail(2, '', ''),
      ]);

      const result = buildJourneyTabs(detailedVisit, journeyPoints, earlierNotesLabel);
      const earlierNotesTab = result.journeyPointTabs.find((t) => t.id === EARLIER_NOTES_TAB_ID);

      expect(earlierNotesTab!.readOnly).toBe(true);
    });

    it('should not set readOnly flag on regular journey tabs', () => {
      const journeyPoints = [
        makeJourneyPoint(1, 'Reception', 1),
        makeJourneyPoint(2, 'Consultation', 2),
      ];
      const detailedVisit = makeDetailedVisit('1', 'Reception', [
        makeVisitDetail(1, '1', 'Reception'),
        makeVisitDetail(2, '2', 'Consultation'),
      ]);

      const result = buildJourneyTabs(detailedVisit, journeyPoints, earlierNotesLabel);

      result.journeyPointTabs.forEach((tab) => {
        expect(tab.readOnly).toBeUndefined();
      });
    });
  });

  describe('active tab selection', () => {
    it('should never default to Earlier notes tab when other tabs exist', () => {
      const journeyPoints = [makeJourneyPoint(1, 'Reception', 1)];
      const detailedVisit = makeDetailedVisit('1', 'Reception', [
        makeVisitDetail(1, '1', 'Reception'),
        makeVisitDetail(2, '', ''),
        makeVisitDetail(3, '', ''),
      ]);

      const result = buildJourneyTabs(detailedVisit, journeyPoints, earlierNotesLabel);

      expect(result.activeTab.id).not.toBe(EARLIER_NOTES_TAB_ID);
      expect(result.activeTab.id).toBe('1');
    });

    it('should select first non-Earlier notes tab as active', () => {
      const journeyPoints = [
        makeJourneyPoint(1, 'Reception', 1),
        makeJourneyPoint(2, 'Consultation', 2),
      ];
      const detailedVisit = makeDetailedVisit('1', 'Reception', [
        makeVisitDetail(1, '', ''),
        makeVisitDetail(2, '1', 'Reception'),
        makeVisitDetail(3, '2', 'Consultation'),
      ]);

      const result = buildJourneyTabs(detailedVisit, journeyPoints, earlierNotesLabel);

      expect(result.activeTab.id).toBe('1');
    });

    it('should use current journey point as active tab when it has valid id', () => {
      const journeyPoints = [
        makeJourneyPoint(1, 'Reception', 1),
        makeJourneyPoint(2, 'Consultation', 2),
      ];
      const detailedVisit = makeDetailedVisit('2', 'Consultation', [
        makeVisitDetail(1, '1', 'Reception'),
        makeVisitDetail(2, '2', 'Consultation'),
        makeVisitDetail(3, '', ''),
      ]);

      const result = buildJourneyTabs(detailedVisit, journeyPoints, earlierNotesLabel);

      expect(result.activeTab.id).toBe('2');
    });
  });

  describe('defensive null/undefined handling', () => {
    it('should treat null journey_point_id as empty', () => {
      const journeyPoints = [makeJourneyPoint(1, 'Reception', 1)];
      const touchpointWithNull = makeVisitDetail(1, null as unknown as string, '');
      const detailedVisit = makeDetailedVisit('1', 'Reception', [
        makeVisitDetail(2, '1', 'Reception'),
        touchpointWithNull,
      ]);

      const result = buildJourneyTabs(detailedVisit, journeyPoints, earlierNotesLabel);

      const earlierNotesTab = result.journeyPointTabs.find((t) => t.id === EARLIER_NOTES_TAB_ID);
      expect(earlierNotesTab).toBeDefined();
    });

    it('should treat undefined journey_point_id as empty', () => {
      const journeyPoints = [makeJourneyPoint(1, 'Reception', 1)];
      const touchpointWithUndefined = makeVisitDetail(1, undefined as unknown as string, '');
      const detailedVisit = makeDetailedVisit('1', 'Reception', [
        makeVisitDetail(2, '1', 'Reception'),
        touchpointWithUndefined,
      ]);

      const result = buildJourneyTabs(detailedVisit, journeyPoints, earlierNotesLabel);

      const earlierNotesTab = result.journeyPointTabs.find((t) => t.id === EARLIER_NOTES_TAB_ID);
      expect(earlierNotesTab).toBeDefined();
    });
  });

  describe('position sorting', () => {
    it('should place Earlier notes tab after highest position journey tab', () => {
      const journeyPoints = [
        makeJourneyPoint(1, 'Reception', 1),
        makeJourneyPoint(2, 'Consultation', 5),
        makeJourneyPoint(3, 'Pharmacy', 3),
      ];
      const detailedVisit = makeDetailedVisit('1', 'Reception', [
        makeVisitDetail(1, '1', 'Reception'),
        makeVisitDetail(2, '2', 'Consultation'),
        makeVisitDetail(3, '3', 'Pharmacy'),
        makeVisitDetail(4, '', ''),
      ]);

      const result = buildJourneyTabs(detailedVisit, journeyPoints, earlierNotesLabel);
      const earlierNotesTab = result.journeyPointTabs.find((t) => t.id === EARLIER_NOTES_TAB_ID);

      expect(earlierNotesTab!.position).toBe(6);
    });
  });
});

describe('filterNotesForTab', () => {
  it('should filter notes by journey_point_id for regular tabs', () => {
    const visitDetails: PatientVisitDetail[] = [
      makeVisitDetail(1, '1', 'Reception'),
      makeVisitDetail(2, '2', 'Consultation'),
      makeVisitDetail(3, '1', 'Reception'),
    ];

    const result = filterNotesForTab(visitDetails, '1');

    expect(result).toHaveLength(2);
    expect(result.map((r) => r.id)).toEqual([1, 3]);
  });

  it('should return all empty-id touchpoints for Earlier notes tab', () => {
    const visitDetails: PatientVisitDetail[] = [
      makeVisitDetail(1, '1', 'Reception'),
      makeVisitDetail(2, '', ''),
      makeVisitDetail(3, '', ''),
      makeVisitDetail(4, '2', 'Consultation'),
    ];

    const result = filterNotesForTab(visitDetails, EARLIER_NOTES_TAB_ID);

    expect(result).toHaveLength(2);
    expect(result.map((r) => r.id)).toEqual([2, 3]);
  });

  it('should return empty array when no matching touchpoints', () => {
    const visitDetails: PatientVisitDetail[] = [
      makeVisitDetail(1, '1', 'Reception'),
      makeVisitDetail(2, '2', 'Consultation'),
    ];

    const result = filterNotesForTab(visitDetails, '3');

    expect(result).toHaveLength(0);
  });

  it('should handle null/undefined journey_point_id in Earlier notes filter', () => {
    const visitDetails: PatientVisitDetail[] = [
      makeVisitDetail(1, '1', 'Reception'),
      { ...makeVisitDetail(2, '', ''), journey_point_id: null as unknown as string },
      { ...makeVisitDetail(3, '', ''), journey_point_id: undefined as unknown as string },
      makeVisitDetail(4, '', ''),
    ];

    const result = filterNotesForTab(visitDetails, EARLIER_NOTES_TAB_ID);

    expect(result).toHaveLength(3);
  });
});

describe('earlierNotesForRender', () => {
  it('returns every empty-id touchpoint, newest first, for the render list', () => {
    const older = { ...makeVisitDetail(2, '', ''), create_time: '2024-01-01T08:00:00Z' };
    const newer = { ...makeVisitDetail(3, '', ''), create_time: '2024-02-01T09:30:00Z' };
    const visitDetails: PatientVisitDetail[] = [
      makeVisitDetail(1, '1', 'Reception'),
      older,
      newer,
      makeVisitDetail(4, '2', 'Consultation'),
    ];

    const result = earlierNotesForRender(visitDetails);

    expect(result.map((note) => note.id)).toEqual([3, 2]);
    expect(result).toHaveLength(2);
  });

  it('falls back to id order, newest id first, when create_time is missing', () => {
    const visitDetails: PatientVisitDetail[] = [
      makeVisitDetail(2, '', ''),
      makeVisitDetail(5, '', ''),
      makeVisitDetail(3, '', ''),
    ];

    expect(earlierNotesForRender(visitDetails).map((note) => note.id)).toEqual([5, 3, 2]);
  });

  it('places notes with create_time first, notes without create_time last (stable sort)', () => {
    const withTime1 = { ...makeVisitDetail(1, '', ''), create_time: '2024-01-01T08:00:00Z' };
    const withTime2 = { ...makeVisitDetail(2, '', ''), create_time: '2024-02-01T09:30:00Z' };
    const withoutTime1 = makeVisitDetail(5, '', '');
    const withoutTime2 = makeVisitDetail(3, '', '');
    const visitDetails: PatientVisitDetail[] = [
      withoutTime1,
      withTime1,
      withoutTime2,
      withTime2,
    ];

    const result = earlierNotesForRender(visitDetails);

    expect(result.map((note) => note.id)).toEqual([2, 1, 5, 3]);
  });

  it('uses id descending as tie-breaker when create_time is equal', () => {
    const a = { ...makeVisitDetail(1, '', ''), create_time: '2024-01-01T08:00:00Z' };
    const b = { ...makeVisitDetail(5, '', ''), create_time: '2024-01-01T08:00:00Z' };
    const c = { ...makeVisitDetail(3, '', ''), create_time: '2024-01-01T08:00:00Z' };
    const visitDetails: PatientVisitDetail[] = [a, b, c];

    const result = earlierNotesForRender(visitDetails);

    expect(result.map((note) => note.id)).toEqual([5, 3, 1]);
  });
});

describe('canSaveVisitNote', () => {
  it('blocks save on a read-only tab', () => {
    expect(canSaveVisitNote(true)).toBe(false);
  });

  it('allows save when the tab is not read-only', () => {
    expect(canSaveVisitNote(false)).toBe(true);
    expect(canSaveVisitNote(undefined)).toBe(true);
  });
});

describe('buildJourneyTabs - only older notes case', () => {
  const earlierNotesLabel = 'Earlier notes';

  it('defaults to Earlier notes tab when visit has only older touchpoints', () => {
    const journeyPoints: JourneyPoint[] = [];
    const detailedVisit = makeDetailedVisit('', '', [
      { ...makeVisitDetail(1, '', ''), create_time: '2024-01-01T10:00:00Z' },
      { ...makeVisitDetail(2, '', ''), create_time: '2024-01-02T10:00:00Z' },
    ]);

    const result = buildJourneyTabs(detailedVisit, journeyPoints, earlierNotesLabel);

    expect(result.journeyPointTabs).toHaveLength(1);
    expect(result.activeTab.id).toBe(EARLIER_NOTES_TAB_ID);
    expect(result.activeTab.readOnly).toBe(true);
    expect(result.activeTab.name).toBe('Earlier notes');
  });

  it('still prefers regular journey tabs when they exist alongside older notes', () => {
    const journeyPoints = [makeJourneyPoint(1, 'Reception', 1)];
    const detailedVisit = makeDetailedVisit('1', 'Reception', [
      makeVisitDetail(1, '1', 'Reception'),
      { ...makeVisitDetail(2, '', ''), create_time: '2024-01-01T10:00:00Z' },
    ]);

    const result = buildJourneyTabs(detailedVisit, journeyPoints, earlierNotesLabel);

    expect(result.journeyPointTabs).toHaveLength(2);
    expect(result.activeTab.id).toBe('1');
    expect(result.activeTab.id).not.toBe(EARLIER_NOTES_TAB_ID);
  });
});
