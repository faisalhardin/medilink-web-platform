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

  const deleteTask = vi.fn();

  const renderCard = (serial?: number | null) =>
    act(async () => {
      root.render(
        <MemoryRouter>
          <TaskCard task={{ ...task, visit_serial_number: serial }} deleteTask={deleteTask} updateTask={vi.fn()} />
        </MemoryRouter>,
      );
    });
  const openMenu = () =>
    act(async () => {
      container.querySelector('button')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
  const links = () => [...container.querySelectorAll('a')].map((link) => link.getAttribute('href'));
  const menuRow = () => container.querySelector('button')?.closest('.justify-between');

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    deleteTask.mockReset();
  });

  it('shows the serial in the badge and links by serial', async () => {
    await renderCard(7);

    expect(menuRow()?.children).toHaveLength(2);
    expect(menuRow()?.firstElementChild?.textContent).toBe('#7');
    expect(container.textContent).not.toContain('101');
    expect(links()).toEqual(['/visits/7']);

    await openMenu();
    expect(links()).toEqual(['/visits/7', '/visits/7']);
  });

  it.each([undefined, null])('renders no badge and no link when the serial is %s', async (serial) => {
    await renderCard(serial);

    expect(menuRow()?.children).toHaveLength(1);
    expect(container.textContent).toContain('Budi');
    expect(container.textContent).not.toMatch(/#|101|undefined|null/);
    expect(links()).toEqual([]);

    await openMenu();
    const items = container.querySelectorAll('[role="menuitem"]');
    expect(links()).toEqual([]);
    expect(items).toHaveLength(1);
    expect(container.querySelector('[role="menu"] .border-t')).toBeNull();

    await act(async () => (items[0] as HTMLElement).click());
    expect(deleteTask).toHaveBeenCalledWith(101);
  });
});
