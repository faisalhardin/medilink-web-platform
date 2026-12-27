import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { MapPinIcon } from '@heroicons/react/24/outline';
import { EditorComponent } from './EditorComponent';
import { PatientVisit, PatientVisitDetail, UpdatePatientVisitRequest, PatientVisitDetail as VisitDetail } from "@models/patient";
import { canSaveVisitNote, JourneyTab } from '@utils/journeyTabs';
import { JourneyPoint } from '@models/journey';
import { t } from 'i18next';
import { showErrorToast, showInfoToast } from '@utils/toast';
import { formatDateTimeHHmm } from '@utils/common';
import { noteHasContent, normalizeNotesPayload, notesAreWhitespaceOnly, notesForEditor } from '@utils/noteContent';
import { parseNoteExistsError } from '@utils/apiErrors';
import { groupNotesByRoom, mergeDraftIntoNoteNotes, noteAfterExistsConflict, noteIdForSave, noteRoomId, noteRoomKey, otherNotesForTab, resolveRoomName, sortNotesNewestFirst } from '@utils/noteRoomLabel';

interface patientVisitProps {
    patientVisit: PatientVisit,
    visitDetail?: VisitDetail,
    tabNotes?: VisitDetail[],
    earlierNotes?: VisitDetail[],
    activeTab: JourneyTab,
    journeyPoints: JourneyPoint[],
    upsertVisitDetailFunc: (param: PatientVisitDetail) => Promise<PatientVisitDetail>;
    /** Reload visit notes and return the note for note_id after a 409 note_exists. */
    reloadNoteById?: (noteId: number) => Promise<VisitDetail | undefined>;
    updateVisitFunc: (params: UpdatePatientVisitRequest) => void;
    onDirtyChange?: (dirty: boolean) => void;
    roomNames?: Record<number, string>;
    roomsReady?: boolean;
    currentRoomName?: string;
}

export type VisitNotesHandle = {
    save: () => Promise<boolean>;
    isDirty: () => boolean;
};

/** Hand notes to Editor.js only after legacy/unknown shaping. */
function NotesEditor({
    id,
    notes,
    readOnly,
    placeHolder,
    className,
    onChange,
    patientUuid,
    visitId,
    journeyPointId,
}: {
    id: string;
    notes: unknown;
    readOnly: boolean;
    placeHolder: string;
    className: string;
    onChange: (data: Record<string, unknown>) => void;
    patientUuid: string;
    visitId: number;
    journeyPointId: string;
}) {
    const prepared = notesForEditor(notes);
    if (prepared.mode === 'unsupported') {
        return (
            <div data-testid={`${id}-unsupported`} className="space-y-2 py-1">
                <p className="text-[13px] text-[#5C6B80]">{t('patient.noteUnsupportedFormat')}</p>
                <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-[#F5F8FC] p-2 text-[12px] text-[#0D1B2A]">
                    {prepared.preview}
                </pre>
            </div>
        );
    }
    return (
        <EditorComponent
            key={id}
            id={id}
            readOnly={readOnly}
            data={prepared.data}
            placeHolder={placeHolder}
            className={className}
            onChange={onChange}
            patientUuid={patientUuid}
            visitId={visitId}
            journeyPointId={journeyPointId}
        />
    );
}

/** Flat shell shared with ArrivalRow — no wash header / ring. */
function NoteCard({
    current = false,
    header,
    children,
}: {
    current?: boolean;
    header: ReactNode;
    children: ReactNode;
}) {
    return (
        <article className={`rounded-2xl border bg-white px-3 py-2.5 sm:px-4 ${
            current ? 'border-[#0B57D0]/40' : 'border-[#D7E3F4]'
        }`}>
            {header != null ? (
                <div className="mb-2 flex flex-wrap items-center gap-2">
                    {header}
                </div>
            ) : null}
            <div>{children}</div>
        </article>
    );
}

function ArrivalRow({
    time,
    room,
    onAddNote,
}: {
    time?: string;
    room?: string;
    onAddNote?: () => void;
}) {
    const meta = [time, room].filter(Boolean).join(' · ');
    return (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#D7E3F4] bg-white px-3 py-2.5 sm:px-4">
            <span className="rounded-full bg-[#E8F1FF] px-2.5 py-1 text-[12px] font-medium text-[#0B57D0]">
                {t('patient.noteArrived')}
            </span>
            {meta ? <p className="min-w-0 flex-1 text-[13px] text-[#5C6B80]">{meta}</p> : <span className="min-w-0 flex-1" />}
            {onAddNote ? (
                <button
                    type="button"
                    className="shrink-0 text-[13px] font-semibold text-[#0B57D0] underline decoration-[#0B57D0]/40 underline-offset-2 hover:text-[#0847B0] focus-visible:rounded focus-visible:ring-4 focus-visible:ring-[#0B57D0]/20"
                    onClick={onAddNote}
                >
                    {t('patient.addNote')}
                </button>
            ) : null}
        </div>
    );
}

function RoomTabs({
    tabs,
    selected,
    onSelect,
}: {
    tabs: { id: number; label: string }[];
    selected: number;
    onSelect: (id: number) => void;
}) {
    if (tabs.length < 2) return null;
    const move = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
        if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
        event.preventDefault();
        const nextIndex = event.key === 'ArrowRight'
            ? (index + 1) % tabs.length
            : (index - 1 + tabs.length) % tabs.length;
        onSelect(tabs[nextIndex].id);
        const buttons = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
        buttons?.[nextIndex]?.focus();
    };
    return (
        <div className="flex max-w-full gap-1 overflow-x-auto rounded-full bg-[#F4F8FF] p-1" role="tablist" aria-label={t('patient.noteRooms')}>
            {tabs.map((tab, index) => {
                const active = tab.id === selected;
                return (
                    <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        tabIndex={active ? 0 : -1}
                        title={tab.label}
                        className={active
                            ? 'max-w-[16rem] shrink-0 truncate rounded-full bg-white px-3 py-1.5 text-[13px] font-semibold text-[#0D1B2A] focus-visible:ring-4 focus-visible:ring-[#0B57D0]/20'
                            : 'max-w-[16rem] shrink-0 truncate rounded-full px-3 py-1.5 text-[13px] font-medium text-[#3D4F6F] hover:bg-[#E8F1FF] focus-visible:ring-4 focus-visible:ring-[#0B57D0]/20'}
                        onClick={() => onSelect(tab.id)}
                        onKeyDown={(event) => move(event, index)}
                    >
                        {tab.label}
                    </button>
                );
            })}
        </div>
    );
}

export const PatientVisitlDetailNotes = forwardRef<VisitNotesHandle, patientVisitProps>(function PatientVisitlDetailNotes(
    { patientVisit, visitDetail, tabNotes = [], earlierNotes, activeTab, journeyPoints, upsertVisitDetailFunc, reloadNoteById, onDirtyChange, roomNames = {}, roomsReady = false, currentRoomName = '' },
    ref,
) {
    const isChangedRef = useRef(false);
    const activeTabIdRef = useRef(activeTab.id);
    const newNoteRef = useRef<VisitDetail | null>(null);
    const updatedNoteRef = useRef<VisitDetail | null>(null);
    const [selectedRoom, setSelectedRoom] = useState<number | null>(null);
    const [writingNote, setWritingNote] = useState(false);
    const [editorNote, setEditorNote] = useState<VisitDetail | undefined>(undefined);
    const [editorEpoch, setEditorEpoch] = useState(0);
    /** Memory-only draft kept after 409 note_exists — never localStorage/sessionStorage. */
    const [conflictDraft, setConflictDraft] = useState<Record<string, unknown> | null>(null);
    activeTabIdRef.current = activeTab.id;
    const activeEditorNote = editorNote ?? visitDetail;

    const setDirty = useCallback((dirty: boolean) => {
        if (isChangedRef.current === dirty) {
            return;
        }
        isChangedRef.current = dirty;
        onDirtyChange?.(dirty);
    }, [onDirtyChange]);

    useEffect(() => {
        newNoteRef.current = null;
        updatedNoteRef.current = null;
        setEditorNote(undefined);
        setConflictDraft(null);
        setDirty(false);
        setSelectedRoom(null);
        setWritingNote(false);
    }, [activeTab.id, setDirty]);

    useEffect(() => {
        if (editorNote && visitDetail?.id === editorNote.id) {
            setEditorNote(undefined);
        }
    }, [visitDetail, editorNote]);

    useEffect(() => {
        return () => {
            onDirtyChange?.(false);
        };
    }, [onDirtyChange]);

    const handleNoteChange = (notes: Record<string, any>) => {
        if (String(activeTab.id) !== String(activeTabIdRef.current)) {
            return;
        }
        setWritingNote(true);
        const normalized = normalizeNotesPayload(notes);
        const base = editorNote ?? visitDetail;
        if (base) {
            updatedNoteRef.current = {
                ...base,
                notes: normalized
            };
        } else if (!newNoteRef.current) {
            newNoteRef.current = {
                notes: normalized,
                journey_point_id: activeTab.id as string,
                id_trx_patient_visit: patientVisit.id,
                service_point_id: patientVisit.service_point_id,
            };
        } else {
            newNoteRef.current.notes = normalized;
        }
        setDirty(true);
    };

    const copyConflictDraftIntoNote = useCallback(() => {
        if (!conflictDraft || !activeEditorNote) return;
        const base = updatedNoteRef.current?.notes ?? activeEditorNote.notes;
        const view = notesForEditor(base);
        if (view.mode !== 'editor') return;
        const merged = {
            ...activeEditorNote,
            notes: mergeDraftIntoNoteNotes(view.data, conflictDraft),
        };
        updatedNoteRef.current = merged;
        setEditorNote(merged);
        setConflictDraft(null);
        setEditorEpoch((n) => n + 1);
        setWritingNote(true);
        setDirty(true);
    }, [activeEditorNote, conflictDraft, setDirty]);

    const dismissConflictDraft = useCallback(() => {
        if (!conflictDraft) return;
        const loadedNotes = activeEditorNote?.notes;
        const currentNotes = updatedNoteRef.current?.notes ?? loadedNotes;
        const edited = JSON.stringify(currentNotes ?? null) !== JSON.stringify(loadedNotes ?? null);
        setConflictDraft(null);
        setDirty(edited);
    }, [activeEditorNote, conflictDraft, setDirty]);

    const saveNote = useCallback(async (): Promise<boolean> => {
        if (!canSaveVisitNote(activeTab.readOnly)) return false;
        if (!isChangedRef.current) return false;
        // 409 draft open + editor untouched → do not re-upsert the loaded note
        if (conflictDraft) {
            const loadedNotes = activeEditorNote?.notes;
            const currentNotes = updatedNoteRef.current?.notes ?? loadedNotes;
            if (JSON.stringify(currentNotes ?? null) === JSON.stringify(loadedNotes ?? null)) {
                return false;
            }
        }
        const noteToSave = updatedNoteRef.current || activeEditorNote || newNoteRef.current;

        if (!noteToSave) {
            return false;
        }
        // BE-7: a save without an id must not take over another note.
        const payload = {
            ...noteToSave,
            id: noteIdForSave(noteToSave),
            notes: normalizeNotesPayload(noteToSave.notes),
        };

        try {
            await upsertVisitDetailFunc(payload);
            updatedNoteRef.current = null;
            setEditorNote(undefined);
            setConflictDraft(null);
            setDirty(false);
            return true;
        } catch (error) {
            const conflict = parseNoteExistsError(error);
            if (conflict && reloadNoteById) {
                const existing = await reloadNoteById(conflict.noteId);
                if (existing?.id) {
                    const { editorNote: loaded, keptDraft } = noteAfterExistsConflict(existing, noteToSave.notes);
                    const draftEmpty = !noteHasContent(keptDraft) || notesAreWhitespaceOnly(keptDraft);
                    updatedNoteRef.current = loaded;
                    newNoteRef.current = null;
                    setEditorNote(loaded);
                    if (draftEmpty) {
                        setConflictDraft(null);
                        setDirty(false);
                    } else {
                        setConflictDraft(
                            keptDraft && typeof keptDraft === 'object'
                                ? keptDraft as Record<string, unknown>
                                : { blocks: [] },
                        );
                        setDirty(true);
                    }
                    setEditorEpoch((n) => n + 1);
                    setWritingNote(true);
                    showInfoToast(t('patient.noteExistsReload'));
                    return false;
                }
            }
            showErrorToast(t('patient.saveNotesFailed'));
            return false;
        }
    }, [activeEditorNote, activeTab.readOnly, conflictDraft, reloadNoteById, setDirty, upsertVisitDetailFunc]);

    useImperativeHandle(ref, () => ({
        save: saveNote,
        isDirty: () => isChangedRef.current,
    }), [saveNote]);

    const editorId = `editor-${activeTab.id}-${activeEditorNote?.id ?? 'new'}-${editorEpoch}`;
    const isReadOnlyTab = activeTab.readOnly === true;
    const canEditNotes = !isReadOnlyTab && journeyPoints.some(jp => jp.id === activeTab.id && jp.is_owned);
    const noAccess = !isReadOnlyTab && journeyPoints.some(jp => jp.id === activeTab.id && !jp.is_owned);
    const isCurrentStep = String(activeTab.id) === String(patientVisit.journey_point_id);
    const listedNotes = isCurrentStep
        ? otherNotesForTab(tabNotes, activeEditorNote)
        : sortNotesNewestFirst(tabNotes);
    const currentRoomKey = noteRoomKey(noteRoomId(activeEditorNote?.service_point_id, patientVisit.service_point_id, !activeEditorNote));

    /** Room name for a note, or `pending` while the room list can still supply one. */
    const roomNameOrPending = (
        storedRoomId: number | undefined,
        storedRoomName: string | undefined,
        useCurrentWhenMissing: boolean,
        pending: string,
    ) => {
        const id = noteRoomId(storedRoomId, patientVisit.service_point_id, useCurrentWhenMissing);
        const name = resolveRoomName(storedRoomName, id, roomNames, patientVisit.service_point_id, currentRoomName);
        if (name) return name;
        if (!id) return t('patient.noteRoomUnknown');
        if (!roomsReady) return pending;
        return t('patient.noteRoomUnnamed');
    };

    // A room tab cannot be blank, so an unresolved room waits behind an ellipsis.
    const roomTabLabel = (storedRoomId: number | undefined, storedRoomName: string | undefined, useCurrentWhenMissing: boolean) =>
        roomNameOrPending(storedRoomId, storedRoomName, useCurrentWhenMissing, '…');

    // ArrivalRow drops an empty segment, so an unresolved room shows nothing, as in the drawer.
    const arrivalRoomName = (storedRoomId: number | undefined, storedRoomName: string | undefined, useCurrentWhenMissing: boolean) =>
        roomNameOrPending(storedRoomId, storedRoomName, useCurrentWhenMissing, '');

    const roomLabel = (storedRoomId: number | undefined, storedRoomName: string | undefined, useCurrentWhenMissing: boolean) => {
        const id = noteRoomId(storedRoomId, patientVisit.service_point_id, useCurrentWhenMissing);
        const name = resolveRoomName(storedRoomName, id, roomNames, patientVisit.service_point_id, currentRoomName);
        const label = name
            ? t('patient.noteTakenInRoom', { name })
            : id
                ? t('patient.noteRoomUnnamed')
                : t('patient.noteRoomUnknown');
        // Nothing resolved while the room list is in flight: render no label instead of
        // calling the room unnamed, the same way the drawer drops its room segment.
        if (!name && !roomsReady) return null;
        return (
            <p className="inline-flex min-w-0 max-w-full items-center gap-1.5 text-[13px] text-[#5C6B80]">
                <MapPinIcon className="h-3.5 w-3.5 shrink-0 text-[#0B57D0]" aria-hidden="true" />
                <span className="min-w-0 break-words">{label}</span>
            </p>
        );
    };

    const renderRoomNotes = (notes: VisitDetail[]) => {
        const emptyNotes = notes.filter((note) => !noteHasContent(note.notes));
        const filledNotes = notes.filter((note) => noteHasContent(note.notes));
        return (
            <>
                {emptyNotes.map((note, index) => (
                    <ArrivalRow
                        key={note.id ?? `empty-${index}`}
                        time={note.create_time ? formatDateTimeHHmm(note.create_time) : undefined}
                        room={arrivalRoomName(note.service_point_id, note.service_point_name, false)}
                    />
                ))}
                {filledNotes.length > 0 ? (
                    <NoteCard header={(
                        <>
                            {roomLabel(filledNotes[0]?.service_point_id, filledNotes[0]?.service_point_name, false)}
                            {filledNotes[0]?.create_time ? (
                                <p className="text-[13px] text-[#5C6B80]">{formatDateTimeHHmm(filledNotes[0].create_time)}</p>
                            ) : null}
                        </>
                    )}>
                        {filledNotes.map((note, index) => {
                            const blockId = `editor-${activeTab.id}-${note.id ?? index}`;
                            return (
                                <div key={note.id ?? index} className={index > 0 ? 'border-t border-[#E6EEF8] pt-2' : ''}>
                                    {index > 0 && note.create_time ? (
                                        <p className="pb-1 text-[13px] text-[#5C6B80]">{formatDateTimeHHmm(note.create_time)}</p>
                                    ) : null}
                                    <NotesEditor
                                        id={blockId}
                                        notes={note.notes}
                                        readOnly={true}
                                        placeHolder=""
                                        className="min-h-0"
                                        onChange={() => {}}
                                        patientUuid={patientVisit.patient.uuid}
                                        visitId={patientVisit.id}
                                        journeyPointId={activeTab.id as string} />
                                </div>
                            );
                        })}
                    </NoteCard>
                ) : null}
            </>
        );
    };

    const listedGroups = groupNotesByRoom(listedNotes);
    const showCurrentEditor = canEditNotes && isCurrentStep;
    const roomTabs: { id: number; label: string }[] = [];
    if (showCurrentEditor) {
        roomTabs.push({
            id: currentRoomKey,
            label: roomTabLabel(activeEditorNote?.service_point_id, activeEditorNote?.service_point_name, !activeEditorNote),
        });
    }
    if (canEditNotes) {
        for (const group of listedGroups) {
            const id = noteRoomKey(group[0]?.service_point_id);
            if (!roomTabs.some((tab) => tab.id === id)) {
                roomTabs.push({ id, label: roomTabLabel(group[0]?.service_point_id, group[0]?.service_point_name, false) });
            }
        }
    }
    // Earlier notes tab: flat list (PM #91). Room tabs only on the current step.
    const earlierFlat = isReadOnlyTab && earlierNotes
        ? sortNotesNewestFirst(earlierNotes)
        : [];
    const activeRoom = roomTabs.some((tab) => tab.id === selectedRoom) ? selectedRoom as number : roomTabs[0]?.id;
    const showRoom = (roomId: number) => roomTabs.length < 2 || activeRoom === roomId;
    const visibleListedNotes = listedNotes.filter((note) => showRoom(noteRoomKey(note.service_point_id)));
    const visibleListedGroups = groupNotesByRoom(visibleListedNotes);
    const olderCurrentRoomNotes = listedNotes.filter((note) => noteRoomKey(note.service_point_id) === currentRoomKey);
    const showCurrentArrival = showCurrentEditor && !writingNote && !noteHasContent(activeEditorNote?.notes);
    const canCopyConflictDraft = notesForEditor(activeEditorNote?.notes).mode === 'editor';

    return (
        <div className='w-full max-w-4xl mx-auto'>
            <div className='space-y-4'>
                {!isReadOnlyTab && roomTabs.length > 1 && activeRoom != null ? (
                    <RoomTabs tabs={roomTabs} selected={activeRoom} onSelect={setSelectedRoom} />
                ) : null}

                {showCurrentEditor ? (
                    <div className={showRoom(currentRoomKey) ? 'space-y-4' : 'hidden'}>
                        {conflictDraft ? (
                            <NoteCard
                                header={(
                                    <>
                                        <p className="text-[13px] font-semibold text-[#0D1B2A]">{t('patient.noteConflictDraft')}</p>
                                        <div className="flex flex-wrap gap-2">
                                            <button
                                                type="button"
                                                data-testid="note-conflict-copy"
                                                disabled={!canCopyConflictDraft}
                                                className={`text-[13px] font-semibold underline underline-offset-2 ${
                                                    canCopyConflictDraft
                                                        ? 'text-[#0B57D0] decoration-[#0B57D0]/40 hover:text-[#0847B0]'
                                                        : 'cursor-not-allowed text-[#9AA8BC] decoration-[#9AA8BC]/40'
                                                }`}
                                                onClick={copyConflictDraftIntoNote}
                                            >
                                                {t('patient.noteCopyIntoNote')}
                                            </button>
                                            <button
                                                type="button"
                                                data-testid="note-conflict-dismiss"
                                                className="text-[13px] font-semibold text-[#5C6B80] underline decoration-[#5C6B80]/40 underline-offset-2 hover:text-[#0D1B2A]"
                                                onClick={dismissConflictDraft}
                                            >
                                                {t('patient.noteDismissDraft')}
                                            </button>
                                        </div>
                                    </>
                                )}
                            >
                                <NotesEditor
                                    id={`${editorId}-conflict-draft`}
                                    notes={conflictDraft}
                                    readOnly={true}
                                    placeHolder=""
                                    className="min-h-0"
                                    onChange={() => {}}
                                    patientUuid={patientVisit.patient.uuid}
                                    visitId={patientVisit.id}
                                    journeyPointId={activeTab.id as string} />
                            </NoteCard>
                        ) : null}
                        {showCurrentArrival && !conflictDraft ? (
                            <ArrivalRow
                                time={activeEditorNote?.create_time ? formatDateTimeHHmm(activeEditorNote.create_time) : undefined}
                                room={arrivalRoomName(activeEditorNote?.service_point_id, activeEditorNote?.service_point_name, !activeEditorNote)}
                                onAddNote={() => setWritingNote(true)}
                            />
                        ) : (
                            <NoteCard
                                current
                                header={(
                                    <>
                                        {roomLabel(activeEditorNote?.service_point_id, activeEditorNote?.service_point_name, !activeEditorNote)}
                                        {activeEditorNote?.create_time ? (
                                            <p className="text-[13px] text-[#5C6B80]">{formatDateTimeHHmm(activeEditorNote.create_time)}</p>
                                        ) : null}
                                    </>
                                )}
                            >
                                <NotesEditor
                                    id={editorId}
                                    notes={activeEditorNote?.notes}
                                    readOnly={false}
                                    placeHolder="Write your notes here..."
                                    className="min-h-[220px]"
                                    onChange={handleNoteChange}
                                    patientUuid={patientVisit.patient.uuid}
                                    visitId={patientVisit.id}
                                    journeyPointId={activeTab.id as string} />
                            </NoteCard>
                        )}
                        {olderCurrentRoomNotes.length > 0 && showRoom(currentRoomKey) ? renderRoomNotes(olderCurrentRoomNotes) : null}
                    </div>
                ) : null}

                {canEditNotes && visibleListedGroups.length > 0 ? (
                    <div className="space-y-4">
                        {visibleListedGroups
                            .filter((group) => !(showCurrentEditor && noteRoomKey(group[0]?.service_point_id) === currentRoomKey))
                            .map((group) => (
                                <div key={group.map((note) => note.id ?? 'x').join('-')}>
                                    {renderRoomNotes(group)}
                                </div>
                            ))}
                    </div>
                ) : null}

                {canEditNotes && !isCurrentStep && listedNotes.length === 0 ? (
                    <p className="py-6 text-center text-[15px] text-[#5C6B80]">{t('patient.noNotesRecorded')}</p>
                ) : null}

                {isReadOnlyTab && earlierFlat.length > 0 ? (
                    <div className="space-y-4">
                        {earlierFlat.map((note, index) => {
                            if (!noteHasContent(note.notes)) {
                                return (
                                    <ArrivalRow
                                        key={note.id ?? `empty-${index}`}
                                        time={note.create_time ? formatDateTimeHHmm(note.create_time) : undefined}
                                        room={arrivalRoomName(note.service_point_id, note.service_point_name, false)}
                                    />
                                );
                            }
                            const blockId = `editor-${activeTab.id}-${note.id ?? index}`;
                            return (
                                <NoteCard
                                    key={note.id ?? index}
                                    header={(
                                        <>
                                            {roomLabel(note.service_point_id, note.service_point_name, false)}
                                            {note.create_time ? (
                                                <p className="text-[13px] text-[#5C6B80]">{formatDateTimeHHmm(note.create_time)}</p>
                                            ) : null}
                                        </>
                                    )}
                                >
                                    <NotesEditor
                                        id={blockId}
                                        notes={note.notes}
                                        readOnly={true}
                                        placeHolder=""
                                        className="min-h-0"
                                        onChange={() => {}}
                                        patientUuid={patientVisit.patient.uuid}
                                        visitId={patientVisit.id}
                                        journeyPointId={activeTab.id as string} />
                                </NoteCard>
                            );
                        })}
                    </div>
                ) : null}

                {isReadOnlyTab && earlierFlat.length === 0 ? (
                    <div className='text-center py-8 text-gray-500'>
                        <p>{t('journey.earlierNotesEmpty')}</p>
                    </div>
                ) : null}

                {noAccess ? (
                    <div className='text-center py-8 text-gray-500'>
                        <p>You don't have permission to add notes for this section.</p>
                    </div>
                ) : null}
            </div>
        </div>
    )
});
