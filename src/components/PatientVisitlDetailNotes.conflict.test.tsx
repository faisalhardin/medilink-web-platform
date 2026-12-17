/** @vitest-environment happy-dom */
import { createRef } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import type { PatientVisit, PatientVisitDetail } from '@models/patient';
import { PatientVisitlDetailNotes, type VisitNotesHandle } from './PatientVisitlDetailNotes';

vi.mock('./EditorComponent', () => ({
  // Real Editor.js only reads data.blocks — keep the mock honest so legacy wipe is caught.
  EditorComponent: ({
    id,
    data,
    readOnly,
    onChange,
  }: {
    id: string;
    data?: { blocks?: unknown };
    readOnly?: boolean;
    onChange?: (data: unknown) => void;
  }) => {
    const blocks = Array.isArray(data?.blocks) ? data.blocks : undefined;
    const visible = Array.isArray(blocks)
      ? blocks.map((block: { data?: { text?: string } }) => String(block?.data?.text ?? '')).join('\n')
      : '';
    return (
      <div
        data-testid={id}
        data-readonly={String(!!readOnly)}
        data-notes={JSON.stringify(blocks ?? null)}
        data-visible={visible}
      >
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
            <button
              type="button"
              data-testid="seed-append"
              onClick={() =>
                onChange({
                  blocks: [
                    ...(Array.isArray(blocks) ? blocks : []),
                    { type: 'paragraph', data: { text: 'new line' } },
                  ],
                })
              }
            >
              append
            </button>
            <button
              type="button"
              data-testid="seed-blank"
              onClick={() =>
                onChange({ blocks: [{ type: 'paragraph', data: { text: '   ' } }] })
              }
            >
              blank
            </button>
          </>
        ) : null}
      </div>
    );
  },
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
    const editor = container.querySelector('[data-testid^="editor-treatment-11"]');
    expect(editor?.getAttribute('data-notes')).toContain('Nyeri gigi');
    expect(editor?.getAttribute('data-visible')).toContain('Nyeri gigi');
  });

  it('keeps legacy text in the save payload after an edit (blocks-only editor)', async () => {
    const handle = createRef<VisitNotesHandle>();
    const upsert = vi.fn().mockResolvedValue(undefined);
    const raw = 'a < b & c\nline2 ';
    const legacy: PatientVisitDetail = {
      ...existingNote,
      notes: { text: raw },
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

    const visible = container.querySelector('[data-testid^="editor-treatment-11"]')?.getAttribute('data-visible') ?? '';
    expect(visible).toContain('a &lt; b &amp; c');
    expect(visible).toContain('line2 ');

    await act(async () => {
      container.querySelector('[data-testid="seed-append"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    let saved: boolean | undefined;
    await act(async () => {
      saved = await handle.current?.save();
    });
    expect(saved).toBe(true);
    expect(upsert).toHaveBeenCalledTimes(1);
    const payload = upsert.mock.calls[0][0] as PatientVisitDetail;
    const blocks = (payload.notes as { blocks: { data?: { text?: string } }[] }).blocks;
    expect(blocks.some((block) => String(block.data?.text ?? '').includes('a &lt; b &amp; c'))).toBe(true);
    expect(blocks.some((block) => String(block.data?.text ?? '').includes('line2 '))).toBe(true);
    expect(blocks.some((block) => block.data?.text === 'new line')).toBe(true);
  });

  it('renders unknown note shapes read-only without an editable editor', async () => {
    const handle = createRef<VisitNotesHandle>();
    const upsert = vi.fn().mockResolvedValue(undefined);
    const weird: PatientVisitDetail = {
      ...existingNote,
      notes: { blocks: 'x' },
    };

    await act(async () => {
      root.render(
        <PatientVisitlDetailNotes
          ref={handle}
          patientVisit={patientVisit}
          visitDetail={weird}
          activeTab={{ id: 'treatment', name: 'Treatment', position: 1, is_owned: true, type: 'journey' }}
          journeyPoints={[{ id: 'treatment', name: 'Treatment', position: 1, board_id: 1, is_owned: true }]}
          upsertVisitDetailFunc={upsert}
          updateVisitFunc={vi.fn()}
          roomsReady
        />,
      );
    });

    expect(container.querySelector('[data-testid$="-unsupported"]')).toBeTruthy();
    expect(container.querySelector('[data-testid="seed-draft"]')).toBeNull();
    expect(container.textContent).toContain('patient.noteUnsupportedFormat');
    let saved: boolean | undefined;
    await act(async () => {
      saved = await handle.current?.save();
    });
    expect(saved).toBe(false);
    expect(upsert).not.toHaveBeenCalled();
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

  it('hides a blank-paragraph 409 draft and clears dirty', async () => {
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
      container.querySelector('[data-testid="seed-blank"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await act(async () => {
      await handle.current?.save();
    });

    expect(container.querySelector('[data-testid="note-conflict-copy"]')).toBeNull();
    expect(handle.current?.isDirty()).toBe(false);
    expect(onDirtyChange).toHaveBeenLastCalledWith(false);
  });

  it('copy after 409 on a legacy note keeps original text then draft on save', async () => {
    const handle = createRef<VisitNotesHandle>();
    const legacyLoaded: PatientVisitDetail = {
      ...existingNote,
      notes: { text: 'Nyeri gigi' },
    };
    const upsert = vi.fn()
      .mockRejectedValueOnce(noteExistsErr(11))
      .mockResolvedValueOnce(undefined);
    const reload = vi.fn().mockResolvedValue(legacyLoaded);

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

    expect(container.querySelector('[data-testid="note-conflict-copy"]')).toBeTruthy();
    expect((container.querySelector('[data-testid="note-conflict-copy"]') as HTMLButtonElement).disabled).toBe(false);

    await act(async () => {
      container.querySelector('[data-testid="note-conflict-copy"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await act(async () => {
      await handle.current?.save();
    });

    expect(upsert).toHaveBeenCalledTimes(2);
    const payload = upsert.mock.calls[1][0] as PatientVisitDetail;
    const blocks = (payload.notes as { blocks: { data?: { text?: string } }[] }).blocks;
    expect(blocks.some((block) => String(block.data?.text ?? '').includes('Nyeri gigi'))).toBe(true);
    expect(blocks.some((block) => block.data?.text === 'My draft')).toBe(true);
  });

  it('does not upsert when Save is clicked with an open 409 draft and untouched editor', async () => {
    const handle = createRef<VisitNotesHandle>();
    const legacyLoaded: PatientVisitDetail = {
      ...existingNote,
      notes: { text: 'Nyeri gigi', blocks: [] },
    };
    const upsert = vi.fn().mockRejectedValue(noteExistsErr(11));
    const reload = vi.fn().mockResolvedValue(legacyLoaded);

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

    expect(container.querySelector('[data-testid="note-conflict-copy"]')).toBeTruthy();
    expect(handle.current?.isDirty()).toBe(true);
    upsert.mockClear();

    let saved: boolean | undefined;
    await act(async () => {
      saved = await handle.current?.save();
    });
    expect(saved).toBe(false);
    expect(upsert).not.toHaveBeenCalled();
  });

  it('disables Copy into note when the 409-loaded note is unsupported', async () => {
    const handle = createRef<VisitNotesHandle>();
    const weird: PatientVisitDetail = {
      ...existingNote,
      notes: { blocks: 'x' },
    };
    const upsert = vi.fn().mockRejectedValue(noteExistsErr(11));
    const reload = vi.fn().mockResolvedValue(weird);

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

    const copy = container.querySelector('[data-testid="note-conflict-copy"]') as HTMLButtonElement | null;
    expect(copy).toBeTruthy();
    expect(copy?.disabled).toBe(true);
    expect(container.querySelector('[data-testid$="-unsupported"]')).toBeTruthy();
  });
});
