/** @vitest-environment happy-dom */
import type { ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { MemoryRouter, useLocation, useNavigate, type NavigateFunction } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import { ModalProvider } from 'context/ModalContext';
import { Modal } from '@components/Modal';
import TaskCard from '@components/TaskCard';
import type { GetPatientVisitDetailedResponse } from '@models/patient';
import { GetPatientVisitDetailedByID, LookUpVisitByID, LookUpVisitBySerial } from '@requests/patient';
import { ListOrderedProduct, OrderProduct } from '@requests/products';
import en from '../i18n/locales/en.json';
import id from '../i18n/locales/id.json';
import DefaultLayout from './DefaultLayout';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface ChildProps {
  visitId: number;
  patientVisit: { id: number };
  updateVisitFunc: (visit: { id: number; product_cart: [] }) => Promise<void>;
  reloadNoteById: (noteId: number) => Promise<unknown>;
  onMoved: () => void;
}

/** Props of every mounted visit-scoped child, by component name. */
const { mounted, record } = vi.hoisted(() => {
  const mounted: Record<string, ChildProps> = {};
  const record = (name: string) => (props: ChildProps) => {
    mounted[name] = props;
    return null;
  };
  return { mounted, record };
});

vi.mock('@requests/patient', () => ({
  GetPatientVisitDetailedByID: vi.fn(),
  LookUpVisitByID: vi.fn(),
  LookUpVisitBySerial: vi.fn(),
  UpsertPatientVisitDetailRequest: vi.fn(),
}));
vi.mock('@requests/products', () => ({ ListOrderedProduct: vi.fn(), OrderProduct: vi.fn() }));
vi.mock('@requests/journey', () => ({
  GetJourneyPoints: vi.fn().mockResolvedValue([{ id: 5, name: 'Checkup', position: 1, board_id: 3, is_owned: true }]),
  GetJourneyBoards: vi.fn().mockResolvedValue([]),
}));
vi.mock('@requests/servicePoint', () => ({ listServicePoints: vi.fn().mockResolvedValue([]) }));

vi.mock('@components/VisitRecallList', () => ({ VisitRecallList: record('recalls') }));
vi.mock('@components/CreateRecallModal', () => ({ CreateRecallModal: record('createRecall') }));
vi.mock('@components/AnamnesaTabContent', () => ({ AnamnesaTabContent: record('anamnesa') }));
vi.mock('@components/DiagnosisTabContent', () => ({ DiagnosisTabContent: record('diagnosis') }));
vi.mock('@components/ProcedureTabContent', () => ({ ProcedureTabContent: record('procedure') }));
vi.mock('@components/compensation/VisitContributorPanel', () => ({ default: record('contributors') }));
vi.mock('@components/ProductAssignmentPanel', () => ({ ProductAssignmentPanel: record('products') }));
vi.mock('@components/MoveVisitJourneyPointModal', () => ({ MoveVisitJourneyPointModal: record('move') }));
vi.mock('@components/PatientVisitlDetailNotes', async () => {
  const { forwardRef } = await import('react');
  const Notes = record('notes');
  return {
    PatientVisitlDetailNotes: forwardRef<unknown, ChildProps>((props, ref) => {
      void ref;
      return <Notes {...props} />;
    }),
  };
});
vi.mock('@components/PatientComponent', () => ({ PatientVisitsComponent: record('patientRecord') }));
vi.mock('@components/PatientInfoDrawer', () => ({ PatientInfoDrawer: () => null }));
vi.mock('@components/DiagnosisHistoryDrawer', () => ({ DiagnosisHistoryDrawer: () => null }));

// The shell and the other pages are not under test.
vi.mock('@components/ProtectedRoute', () => ({ default: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock('@components/NavColumn', () => ({ default: () => null }));
vi.mock('@components/MobileNavHeader', () => ({ MobileNavHeader: () => null }));
vi.mock('@pages/Institution', () => ({ default: () => null }));
vi.mock('@pages/Inventory', () => ({ default: () => null }));
vi.mock('@pages/ProductReplenishment', () => ({ default: () => null }));
vi.mock('@pages/JourneyBoard', () => ({ default: () => null }));
vi.mock('@pages/Patient', () => ({ default: () => null }));
vi.mock('@pages/PatientDetail', () => ({ default: () => null }));
vi.mock('@pages/PatientRegistration', () => ({ default: () => null }));
vi.mock('@pages/Encounter', () => ({ default: () => null }));
vi.mock('@pages/GoogleLogin', () => ({ default: () => null }));
vi.mock('@pages/TokenExpired', () => ({ default: () => null }));
vi.mock('@pages/Recall', () => ({ default: () => null }));
vi.mock('@pages/Staff', () => ({ default: () => null }));
vi.mock('@pages/Compensation', () => ({ default: () => null }));

void i18next.use(initReactI18next).init({
  resources: { en: { translation: en }, id: { translation: id } },
  lng: 'en',
  interpolation: { escapeValue: false },
});

const visit = (visitId: number, serial: number | null, name: string) =>
  ({
    id: visitId,
    visit_serial_number: serial,
    board_id: 3,
    journey_point_id: '5',
    journey_point: { id: 5, name: 'Checkup', position: 1, board_id: 3 },
    patient_journeypoints: [],
    product_cart: [],
    patient: { uuid: `p-${visitId}`, name, sex: 'male' },
  }) as unknown as GetPatientVisitDetailedResponse;

const visit7 = visit(101, 7, 'Budi Contoh');
const visit8 = visit(102, 8, 'Sari Contoh');

const httpError = (status: number) => ({ response: { status, data: { message: 'backend text' } } });
const networkError = new Error('Network Error');

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

describe('visit URLs', () => {
  let container: HTMLDivElement;
  let root: Root;
  let navigate: NavigateFunction;
  let pathname: string;

  const Probe = () => {
    navigate = useNavigate();
    pathname = useLocation().pathname;
    return null;
  };
  const open = (...entries: string[]) =>
    act(async () => {
      root.render(
        <MemoryRouter initialEntries={entries}>
          <ModalProvider>
            <DefaultLayout />
            <Modal />
            <Probe />
          </ModalProvider>
        </MemoryRouter>,
      );
    });
  const go = (to: string | number) => act(async () => navigate(to as string));
  const click = (element: Element | null | undefined) =>
    act(async () => {
      element!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    });
  const tab = (name: string) =>
    [...container.querySelectorAll('[role="tab"]')].find((el) => el.textContent === name);
  const alertText = () => container.querySelector('[role="alert"]')?.textContent;
  const expectNoVisitActivity = () => {
    expect(Object.keys(mounted)).toEqual([]);
    expect(ListOrderedProduct).not.toHaveBeenCalled();
    expect(GetPatientVisitDetailedByID).not.toHaveBeenCalled();
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    for (const name of Object.keys(mounted)) delete mounted[name];
    vi.mocked(LookUpVisitBySerial).mockImplementation(async (serial) => (serial === '7' ? visit7 : visit8));
    vi.mocked(LookUpVisitByID).mockResolvedValue(visit7);
    vi.mocked(GetPatientVisitDetailedByID).mockResolvedValue(visit7);
    vi.mocked(ListOrderedProduct).mockResolvedValue([]);
    await i18next.changeLanguage('en');
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it.each(['/visits/12abc', '/visits/0', '/visits/0/diagnosis'])('shows not found on %s with no lookup', async (path) => {
    await open(path);

    expect(alertText()).toContain(en.patient.visitNotFound);
    expect(LookUpVisitBySerial).not.toHaveBeenCalled();
    expectNoVisitActivity();
  });

  it.each(['/visits/7', '/visits/7/diagnosis'])('mounts nothing visit-scoped on %s while pending', async (path) => {
    vi.mocked(LookUpVisitBySerial).mockReturnValue(new Promise(() => {}));
    await open(path);

    expect(LookUpVisitBySerial).toHaveBeenCalledWith('7');
    expect(container.querySelector('[role="status"]')).not.toBeNull();
    expectNoVisitActivity();
  });

  it('gives children and requests the internal id, never the serial', async () => {
    await open('/visits/7');

    expect(container.textContent).toContain('Budi Contoh');
    expect(ListOrderedProduct).toHaveBeenCalledWith({ visit_id: 101 });
    for (const name of ['Anamnesa', 'Diagnosis', 'Tindakan']) await click(tab(name));
    for (const child of ['recalls', 'contributors', 'anamnesa', 'diagnosis', 'procedure']) {
      expect(mounted[child].visitId, child).toBe(101);
    }
    expect(mounted.notes.patientVisit.id).toBe(101);
    expect(mounted.products.patientVisit.id).toBe(101);
    expect(LookUpVisitBySerial).toHaveBeenCalledTimes(1);
    expect(GetPatientVisitDetailedByID).not.toHaveBeenCalled();
  });

  it('loads the patient record only once its drawer is opened', async () => {
    HTMLDialogElement.prototype.showModal ??= () => {};
    await open('/visits/7');
    expect(mounted.patientRecord).toBeUndefined();

    await click(container.querySelector(`[aria-label="${en.patient.visits}"]`));
    expect(mounted.patientRecord).toBeTruthy();
  });

  it('creates a recall and reloads after a save or move with the internal id', async () => {
    await open('/visits/7');

    await act(async () => mounted.notes.updateVisitFunc({ id: 101, product_cart: [] }));
    expect(OrderProduct).toHaveBeenCalledWith({ visit_id: 101, products: [] });
    await act(async () => mounted.notes.reloadNoteById(1));
    await click(container.querySelector('[aria-label="Add Recall"]'));
    expect(mounted.createRecall.visitId).toBe(101);
    await click([...container.querySelectorAll('button')].find((el) => el.textContent?.includes('Checkup')));
    expect(mounted.move.visitId).toBe(101);
    await act(async () => mounted.move.onMoved());

    expect(vi.mocked(GetPatientVisitDetailedByID).mock.calls).toEqual([[101], [101], [101]]);
  });

  it('drops the previous visit as soon as the URL changes', async () => {
    const pending8 = deferred<GetPatientVisitDetailedResponse>();
    await open('/visits/7');
    expect(container.textContent).toContain('Budi Contoh');

    vi.mocked(LookUpVisitBySerial).mockReturnValue(pending8.promise);
    await go('/visits/8');
    expect(container.textContent).not.toContain('Budi Contoh');
    expect(container.querySelector('[role="tab"]')).toBeNull();
    expect(container.querySelector('[role="status"]')).not.toBeNull();

    await act(async () => pending8.resolve(visit8));
    expect(container.textContent).toContain('Sari Contoh');
    expect(mounted.recalls.visitId).toBe(102);
  });

  it('ignores a late response for the previous URL', async () => {
    const pending7 = deferred<GetPatientVisitDetailedResponse>();
    const pending8 = deferred<GetPatientVisitDetailedResponse>();
    vi.mocked(LookUpVisitBySerial).mockImplementation((serial) => (serial === '7' ? pending7 : pending8).promise);
    await open('/visits/7');
    await go('/visits/8');

    await act(async () => pending7.resolve(visit7));
    expect(container.querySelector('[role="status"]')).not.toBeNull();
    expectNoVisitActivity();

    await act(async () => pending8.resolve(visit8));
    expect(container.textContent).toContain('Sari Contoh');
    expect(container.textContent).not.toContain('Budi Contoh');
  });

  it('renders diagnosis with the internal id and goes back by serial', async () => {
    await open('/visits/7/diagnosis');

    expect(mounted.diagnosis.visitId).toBe(101);
    expect(GetPatientVisitDetailedByID).not.toHaveBeenCalled();
    await click([...container.querySelectorAll('button')].find((el) => el.textContent?.includes('Kembali')));
    expect(pathname).toBe('/visits/7');
  });

  describe('old links', () => {
    it.each([
      { from: '/patient-visit/101', to: '/visits/7' },
      { from: '/patient-visit/101/diagnosis', to: '/visits/7/diagnosis' },
    ])('replaces $from with $to', async ({ from, to }) => {
      await open('/patient');
      await go(from);

      expect(LookUpVisitByID).toHaveBeenCalledWith('101');
      expect(LookUpVisitBySerial).toHaveBeenCalledWith('7');
      expect(pathname).toBe(to);

      await go(-1);
      expect(pathname).toBe('/patient');
    });

    it.each(['/patient-visit/12abc', '/patient-visit/0/diagnosis'])('sends no request for %s', async (path) => {
      await open(path);

      expect(LookUpVisitByID).not.toHaveBeenCalled();
      expect(alertText()).toContain(en.patient.visitNotFound);
      expect(pathname).toBe(path);
    });

    it('stays on the old URL when the visit is not found', async () => {
      vi.mocked(LookUpVisitByID).mockRejectedValue(httpError(404));
      await open('/patient-visit/101');

      expect(alertText()).toContain(en.patient.visitNotFound);
      expect(pathname).toBe('/patient-visit/101');
      expectNoVisitActivity();
    });

    it('shows the load error for a visit without a serial', async () => {
      vi.mocked(LookUpVisitByID).mockResolvedValue(visit(101, null, 'Budi Contoh'));
      await open('/patient-visit/101');

      expect(alertText()).toContain(en.patient.loadVisitDetailsFailed);
      expect(container.textContent).not.toContain('Budi Contoh');
      expect(pathname).toBe('/patient-visit/101');
      expectNoVisitActivity();
    });
  });

  describe('failed lookups', () => {
    const openPage = () => open('/visits/7');
    const openDiagnosis = () => open('/visits/7/diagnosis');
    const openModal = async () => {
      await act(async () => {
        root.render(
          <MemoryRouter initialEntries={['/journey-board/3']}>
            <ModalProvider>
              <TaskCard
                task={{ id: 101, visit_serial_number: 7, columnId: 1, patient_name: '', column_update_time: 0 }}
                deleteTask={vi.fn()}
                updateTask={vi.fn()}
              />
              <Modal />
            </ModalProvider>
          </MemoryRouter>,
        );
      });
      await click(container.querySelector('a'));
      await vi.waitFor(() => act(async () => expect(alertText()).toBeTruthy()));
    };
    const outcomes = [
      { name: '400', error: httpError(400), key: 'visitNotFound' },
      { name: '404', error: httpError(404), key: 'visitNotFound' },
      { name: '403', error: httpError(403), key: 'loadVisitDetailsFailed' },
      { name: '500', error: httpError(500), key: 'loadVisitDetailsFailed' },
      { name: 'network failure', error: networkError, key: 'loadVisitDetailsFailed' },
    ] as const;

    it.each(
      [
        { place: 'page', show: openPage },
        { place: 'diagnosis page', show: openDiagnosis },
        { place: 'modal', show: openModal },
      ].flatMap((where) => outcomes.map((outcome) => ({ ...where, ...outcome }))),
    )('shows $key on the $place for $name', async ({ show, error, key }) => {
      vi.mocked(LookUpVisitBySerial).mockRejectedValue(error);
      await show();

      const hint = `${key}Hint` as const;
      expect(alertText()).toBe(en.patient[key] + en.patient[hint]);
      expectNoVisitActivity();

      await act(async () => void (await i18next.changeLanguage('id')));
      expect(alertText()).toBe(id.patient[key] + id.patient[hint]);
    });

    it('treats a success without a positive id as a load error', async () => {
      vi.mocked(LookUpVisitBySerial).mockResolvedValue(undefined as unknown as GetPatientVisitDetailedResponse);
      await openPage();

      expect(alertText()).toContain(en.patient.loadVisitDetailsFailed);
      expectNoVisitActivity();
    });
  });

  it('opens a board card in the modal by serial and restores the URL on close', async () => {
    window.history.replaceState(null, '', '/journey-board/3');
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={['/journey-board/3']}>
          <ModalProvider>
            <TaskCard
              task={{ id: 101, visit_serial_number: 7, columnId: 1, patient_name: 'Budi Contoh', column_update_time: 0 }}
              deleteTask={vi.fn()}
              updateTask={vi.fn()}
            />
            <Modal />
          </ModalProvider>
        </MemoryRouter>,
      );
    });
    await click(container.querySelector('a'));
    await vi.waitFor(() => act(async () => expect(mounted.recalls).toBeTruthy()));

    expect(window.location.pathname).toBe('/visits/7');
    expect(LookUpVisitBySerial).toHaveBeenCalledWith('7');
    expect(mounted.recalls.visitId).toBe(101);

    await click(container.querySelector('[aria-label="Close modal"]'));
    expect(window.location.pathname).toBe('/journey-board/3');
  });
});
