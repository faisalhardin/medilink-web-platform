import { GetPatientVisitDetailedResponse, PatientVisitDetail } from '@models/patient';
import { JourneyPoint, Id } from '@models/journey';

export type TabType = 'journey' | 'anamnesa' | 'diagnosis' | 'procedure';

export const EARLIER_NOTES_TAB_ID = '__earlier_notes__' as const;

export interface JourneyTab {
  id: Id;
  name: string;
  position: number;
  servicePointID?: number;
  is_owned: boolean;
  type: TabType;
  readOnly?: boolean;
}

export interface BuildJourneyTabsResult {
  activeTab: JourneyTab;
  journeyPointTabs: JourneyTab[];
}

function isEmptyJourneyPointId(id: string | null | undefined): boolean {
  return id === '' || id == null;
}

function findJourneyPoint(journeyPoints: JourneyPoint[], id: Id): JourneyPoint | undefined {
  return journeyPoints.find(jp => String(jp.id) === String(id));
}

export function buildJourneyTabs(
  detailedVisit: GetPatientVisitDetailedResponse,
  journeyPoints: JourneyPoint[],
  earlierNotesLabel: string,
): BuildJourneyTabsResult {
  const setOfJourneyPointID = new Set<string>();
  const journeyPointTabs: JourneyTab[] = [];
  const earlierNotesTouchpoints: PatientVisitDetail[] = [];

  const currentJourneyPointId = detailedVisit.journey_point_id;
  const hasValidCurrentJourneyPoint = !isEmptyJourneyPointId(currentJourneyPointId);

  if (hasValidCurrentJourneyPoint) {
    setOfJourneyPointID.add(String(currentJourneyPointId));
    const jp = findJourneyPoint(journeyPoints, detailedVisit.journey_point.id);
    journeyPointTabs.push({
      id: currentJourneyPointId,
      name: detailedVisit.journey_point.name,
      position: jp?.position ?? 0,
      servicePointID: detailedVisit.service_point_id,
      is_owned: jp?.is_owned ?? false,
      type: 'journey',
    });
  }

  for (const touchpoint of detailedVisit.patient_journeypoints) {
    const jpId = touchpoint.journey_point_id;

    if (isEmptyJourneyPointId(jpId)) {
      earlierNotesTouchpoints.push(touchpoint);
      continue;
    }

    if (!setOfJourneyPointID.has(String(jpId))) {
      setOfJourneyPointID.add(String(jpId));
      const jp = findJourneyPoint(journeyPoints, jpId);
      journeyPointTabs.push({
        id: jpId,
        name: touchpoint.name_mst_journey_point ?? '',
        position: jp?.position ?? 0,
        is_owned: jp?.is_owned ?? false,
        type: 'journey',
      });
    }
  }

  if (earlierNotesTouchpoints.length > 0) {
    const maxPosition = journeyPointTabs.reduce(
      (max, tab) => Math.max(max, tab.position),
      0,
    );
    journeyPointTabs.push({
      id: EARLIER_NOTES_TAB_ID,
      name: earlierNotesLabel,
      position: maxPosition + 1,
      is_owned: false,
      type: 'journey',
      readOnly: true,
    });
  }

  let activeTab: JourneyTab;
  if (journeyPointTabs.length > 0) {
    const nonEarlierNotesTabs = journeyPointTabs.filter(
      (tab) => tab.id !== EARLIER_NOTES_TAB_ID,
    );
    if (nonEarlierNotesTabs.length > 0) {
      activeTab = nonEarlierNotesTabs[0];
    } else {
      activeTab = journeyPointTabs[0];
    }
  } else {
    activeTab = {
      id: currentJourneyPointId,
      name: detailedVisit.journey_point?.name ?? '',
      position: 0,
      servicePointID: detailedVisit.service_point_id,
      is_owned: false,
      type: 'journey',
    };
    journeyPointTabs.push(activeTab);
  }

  return { activeTab, journeyPointTabs };
}

export function filterNotesForTab(
  visitDetails: PatientVisitDetail[],
  tabId: Id,
): PatientVisitDetail[] {
  if (tabId === EARLIER_NOTES_TAB_ID) {
    return visitDetails.filter((p) => isEmptyJourneyPointId(p.journey_point_id));
  }
  return visitDetails.filter((p) => p.journey_point_id === tabId);
}

/** Notes shown on the Earlier notes tab: every empty-id touchpoint, newest first.
 * Notes with create_time come first (sorted by time descending),
 * notes without create_time come last (sorted by id descending).
 */
export function earlierNotesForRender(visitDetails: PatientVisitDetail[]): PatientVisitDetail[] {
  return filterNotesForTab(visitDetails, EARLIER_NOTES_TAB_ID).slice().sort((a, b) => {
    const ta = a.create_time ? Date.parse(a.create_time) : NaN;
    const tb = b.create_time ? Date.parse(b.create_time) : NaN;
    const aHas = Number.isFinite(ta);
    const bHas = Number.isFinite(tb);
    
    if (aHas && bHas) {
      if (ta !== tb) return tb - ta;
      return (b.id ?? 0) - (a.id ?? 0);
    }
    if (aHas && !bHas) return -1;
    if (!aHas && bHas) return 1;
    
    return (b.id ?? 0) - (a.id ?? 0);
  });
}

export function canSaveVisitNote(readOnly?: boolean): boolean {
  return readOnly !== true;
}
