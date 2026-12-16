/** @vitest-environment happy-dom */
import { createRef } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import type { PatientVisit, PatientVisitDetail } from '@models/patient';
import { PatientVisitlDetailNotes, type VisitNotesHandle } from './PatientVisitlDetailNotes';

vi.mock('./EditorComponent', () => ({
  EditorComponent: ({
    id,
    data,
    readOnly,
    onChange,
  }: {
    id: string;
    data?: unknown;
    readOnly?: boolean;
    onChange?: (data: unknown) => void;
  }) => (
    <div data-testid={id} data-readonly={String(!!readOnly)} data-notes={JSON.stringify(data ?? null)}>
      {!readOnly && onChange ? (
        <>
          <button
            type="button"
            data-testid="seed-draft"
            onClick={() => onChange({ blocks: [{ type: 'paragraph', data: { text: 'My draft' } }] })}
          >
            seed
          </button>
          <button
            type="button"
            data-testid="seed-empty"
            onClick={() => onChange({ blocks: [] })}
          >
            empty
          </button>
          <button
            type="button"
            data-testid="seed-after"
            onClick={() => onChange({ blocks: [{ type: 'paragraph', data: { text: 'After edit' } }] })}
          >
            after
          </button>
        </>
      ) : null}
    </div>
  ),
}));

vi.mock('@utils/toast', () => ({
  showErrorToast: vi.fn(),
  showInfoToast: vi.fn(),
}));

vi.mock('i18next', () => ({
  t: (key: string) => key,
}));

function noteExistsErr(noteId: number) {
  return {
    config: { url: '/v1/visit-detail', method: 'post' },
    response: {
      status: 409,
      data: {
        error_messages: [{ error_name: 'note_exists', error_description: 'exists', note_id: noteId }],
      },
    },
  };
}

const existingNote: PatientVisitDetail = {
  id: 11,
  id_trx_patient_visit: 1,
  journey_point_id: 'treatment',
  service_point_id: 4,
  notes: { blocks: [{ type: 'paragraph', data: { text: 'Server kept' } }] },
};

const patientVisit = {
  id: 1,
  journey_point_id: 'treatment',
  service_point_id: 4,
  patient: { uuid: 'p-1' },
} as PatientVisit;

describe('PatientVisitlDetailNotes 409 conflict draft', () => {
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

  it('keeps the draft visible and dirty after a 409, without a second upsert', async () => {
    const handle = createRef<VisitNotesHandle>();
    const upsert = vi.fn().mockRejectedValue(noteExistsErr(11));
    const reload = vi.fn().mockResolvedValue(existingNote);
    const onDirtyChange = vi.fn();

    await act(async () => {
      root.render(
        <PatientVisitlDetailNotes
          ref={handle}
          patientVisit={patientVisit}
          activeTab={{ id: 'treatment', name: 'Treatment', position: 1, is_owned: true, type: 'journey' }}
          journeyPoints={[{ id: 'treatment', name: 'Treatment', position: 1, board_id: 1, is_owned: true }]}
          upsertVisitDetailFunc={upsert}
          reloadNoteById={reload}
          updateVisitFunc={vi.fn()}
          onDirtyChange={onDirtyChange}
          roomsReady
        />,
      );
    });

    await act(async () => {
      container.querySelector('button')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    await act(async () => {
      container.querySelector('[data-testid="seed-draft"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(handle.current?.isDirty()).toBe(true);

    let saved: boolean | undefined;
    await act(async () => {
      saved = await handle.current?.save();
    });

    expect(saved).toBe(false);
    expect(upsert).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledWith(11);
    expect(container.querySelector('[data-testid="note-conflict-copy"]')).toBeTruthy();
    expect(container.querySelector('[data-testid="note-conflict-dismiss"]')).toBeTruthy();

    const draftEditor = container.querySelector('[data-testid$="-conflict-draft"]');
    expect(draftEditor?.getAttribute('data-readonly')).toBe('true');
    expect(draftEditor?.getAttribute('data-notes')).toContain('My draft');

    const mainEditor = [...container.querySelectorAll('[data-testid^="editor-treatment-11"]')]
      .find((el) => !el.getAttribute('data-testid')?.endsWith('-conflict-draft'));
    expect(mainEditor?.getAttribute('data-readonly')).toBe('false');
    expect(mainEditor?.getAttribute('data-notes')).toContain('Server kept');
    expect(mainEditor?.getAttribute('data-notes')).not.toContain('My draft');

    expect(handle.current?.isDirty()).toBe(true);
    expect(onDirtyChange).toHaveBeenCalledWith(true);
  });

  it('keeps post-409 editor edits when the draft is copied into the note', async () => {
    const handle = createRef<VisitNotesHandle>();
    const upsert = vi.fn().mockRejectedValue(noteExistsErr(11));
    const reload = vi.fn().mockResolvedValue(existingNote);

    await act(async () => {
      root.render(
        <PatientVisitlDetailNotes
          ref={handle}
          patientVisit={patientVisit}
          activeTab={{ id: 'treatment', name: 'Treatment', position: 1, is_owned: true, type: 'journey' }}
          journeyPoints={[{ id: 'treatment', name: 'Treatment', position: 1, board_id: 1, is_owned: true }]}
          upsertVisitDetailFunc={upsert}
          reloadNoteById={reload}
          updateVisitFunc={vi.fn()}
          roomsReady
        />,
      );
    });

    await act(async () => {
      container.querySelector('button')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await act(async () => {
      container.querySelector('[data-testid="seed-draft"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await act(async () => {
      await handle.current?.save();
    });
    await act(async () => {
      container.querySelector('[data-testid="seed-after"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await act(async () => {
      container.querySelector('[data-testid="note-conflict-copy"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const mainEditor = [...container.querySelectorAll('[data-testid^="editor-treatment-11"]')]
      .find((el) => !el.getAttribute('data-testid')?.endsWith('-conflict-draft'));
    const notes = mainEditor?.getAttribute('data-notes') ?? '';
    expect(notes).toContain('After edit');
    expect(notes).toContain('My draft');
    expect(container.querySelector('[data-testid="note-conflict-copy"]')).toBeNull();
  });

  it('does not upsert a legacy note opened and saved without edits', async () => {
    const handle = createRef<VisitNotesHandle>();
    const upsert = vi.fn().mockResolvedValue(undefined);
    const legacy: PatientVisitDetail = {
      ...existingNote,
      notes: { text: 'Nyeri gigi' },
    };

    await act(async () => {
      root.render(
        <PatientVisitlDetailNotes
          ref={handle}
          patientVisit={patientVisit}
          visitDetail={legacy}
          activeTab={{ id: 'treatment', name: 'Treatment', position: 1, is_owned: true, type: 'journey' }}
          journeyPoints={[{ id: 'treatment', name: 'Treatment', position: 1, board_id: 1, is_owned: true }]}
          upsertVisitDetailFunc={upsert}
          updateVisitFunc={vi.fn()}
          roomsReady
        />,
      );
    });

    expect(handle.current?.isDirty()).toBe(false);
    let saved: boolean | undefined;
    await act(async () => {
      saved = await handle.current?.save();
    });
    expect(saved).toBe(false);
    expect(upsert).not.toHaveBeenCalled();
    expect(container.querySelector('[data-testid^="editor-treatment-11"]')?.getAttribute('data-notes')).toContain('Nyeri gigi');
  });

  it('hides an empty 409 draft and clears dirty', async () => {
    const handle = createRef<VisitNotesHandle>();
    const upsert = vi.fn().mockRejectedValue(noteExistsErr(11));
    const reload = vi.fn().mockResolvedValue(existingNote);
    const onDirtyChange = vi.fn();

    await act(async () => {
      root.render(
        <PatientVisitlDetailNotes
          ref={handle}
          patientVisit={patientVisit}
          activeTab={{ id: 'treatment', name: 'Treatment', position: 1, is_owned: true, type: 'journey' }}
          journeyPoints={[{ id: 'treatment', name: 'Treatment', position: 1, board_id: 1, is_owned: true }]}
          upsertVisitDetailFunc={upsert}
          reloadNoteById={reload}
          updateVisitFunc={vi.fn()}
          onDirtyChange={onDirtyChange}
          roomsReady
        />,
      );
    });

    await act(async () => {
      container.querySelector('button')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await act(async () => {
      container.querySelector('[data-testid="seed-empty"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await act(async () => {
      await handle.current?.save();
    });

    expect(upsert).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[data-testid="note-conflict-copy"]')).toBeNull();
    expect(container.querySelector('[data-testid$="-conflict-draft"]')).toBeNull();
    expect(handle.current?.isDirty()).toBe(false);
    expect(onDirtyChange).toHaveBeenLastCalledWith(false);
    expect(container.querySelector('[data-testid^="editor-treatment-11"]')?.getAttribute('data-notes')).toContain('Server kept');
  });
});
