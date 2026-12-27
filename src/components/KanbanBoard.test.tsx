/** @vitest-environment happy-dom */
import { describe, expect, it, vi } from 'vitest';
import type { PatientVisit } from '@models/patient';
import { mapPatientVisitsToTasks } from './KanbanBoard';

vi.mock('@requests/patient', () => ({ ArchiveVisit: vi.fn(), ListVisitsByParams: vi.fn() }));
vi.mock('./VisitForm', () => ({ default: () => null }));
vi.mock('./ColumnContainer', () => ({ default: () => null }));
vi.mock('./TaskCard', () => ({ default: () => null }));

describe('mapPatientVisitsToTasks', () => {
  it('passes the serial through and keeps the table id', () => {
    const [numbered, unnumbered] = mapPatientVisitsToTasks([
      { id: 101, visit_serial_number: 7, column_update_time: 1 },
      { id: 102, column_update_time: 2 },
    ] as PatientVisit[]);

    expect(numbered).toMatchObject({ id: 101, visit_serial_number: 7 });
    expect(unnumbered.id).toBe(102);
    expect(unnumbered.visit_serial_number).toBeUndefined();
  });
});
