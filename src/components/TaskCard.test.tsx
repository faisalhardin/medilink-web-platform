/** @vitest-environment happy-dom */
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PatientVisitTask } from '@models/journey';
import TaskCard from './TaskCard';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('../context/ModalContext', () => ({ useModal: () => ({ openModal: vi.fn() }) }));
vi.mock('../modalRegistry', () => ({ findComponentForPath: vi.fn() }));

const task: PatientVisitTask = { id: 101, columnId: 1, patient_name: 'Budi', column_update_time: 0 };

describe('TaskCard visit number', () => {
  let container: HTMLDivElement;
  let root: Root;

  const renderCard = (serial?: number | null) =>
    act(async () => {
      root.render(
        <MemoryRouter>
          <TaskCard task={{ ...task, visit_serial_number: serial }} deleteTask={vi.fn()} updateTask={vi.fn()} />
        </MemoryRouter>,
      );
    });
  const menuRow = () => container.querySelector('button')?.closest('.justify-between');

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('shows the serial in the badge and links by table id', async () => {
    await renderCard(7);

    expect(menuRow()?.children).toHaveLength(2);
    expect(menuRow()?.firstElementChild?.textContent).toBe('#7');
    expect(container.textContent).not.toContain('101');
    expect(container.querySelector('a')?.getAttribute('href')).toBe('/patient-visit/101');
  });

  it.each([undefined, null])('renders no badge when the serial is %s', async (serial) => {
    await renderCard(serial);

    expect(menuRow()?.children).toHaveLength(1);
    expect(container.textContent).toContain('Budi');
    expect(container.textContent).not.toMatch(/#|101|undefined|null/);
    expect(container.querySelector('a')?.getAttribute('href')).toBe('/patient-visit/101');
  });
});
