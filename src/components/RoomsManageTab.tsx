import { useCallback, useEffect, useMemo, useReducer, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import AccessLostPanel from '@components/AccessLostPanel';
import {
  createServicePoint,
  getServicePoint,
  archiveServicePoint,
  listServicePoints,
  patchServicePoint,
  putRoomJourneyPoints,
} from '@requests/servicePoint';
import { GetJourneyPoints } from '@requests/journey';
import { useJourneyBoards } from 'hooks/useJourneyBoards';
import { canManageRooms } from '@utils/permissions';
import { getStorageUser } from '@utils/storage';
import { parseServicePointError } from '@utils/apiErrors';
import { notifyRoomLinksChanged, subscribeRoomLinksChanged } from '@utils/journeyPointRoomsCache';
import type { ServicePoint, ServicePointLocation } from '@models/servicePoint';
import LinkSetDialog, { type LinkSetOption } from '@components/LinkSetDialog';
import {
  buildColumnNameMap,
  buildRenameBody,
  classifyArchiveError,
  classifyLinkSaveError,
  classifyManageHttpError,
  isDuplicateRoomName,
  linkEditorCanSave,
  linkEditorOpenFromFetch,
  linkedColumnChips,
  parseRoomQuery,
  reduceRoomManageView,
  showLocationUpdateHint,
  type RoomManageView,
} from '@utils/roomManageView';
import {
  getRoomSyncBadge,
  isRoomClinicalSwitchEnabled,
  needsClinicalOffConfirm,
} from '@utils/roomSyncBadge';

const initialView: RoomManageView = { status: 'loading' };
const clinicalSwitchEnabled = isRoomClinicalSwitchEnabled();

const fieldClass =
  'h-9 w-full rounded-full border border-[#D7E3F4] bg-white px-4 text-sm text-[#0D1B2A] outline-none placeholder:text-[#8A97AB] focus:border-[#0B57D0] focus:ring-4 focus:ring-[#0B57D0]/15 disabled:bg-[#F4F8FF] disabled:text-[#8A97AB]';
const primaryButton =
  'h-9 shrink-0 rounded-full bg-[#0B57D0] px-4 text-sm font-semibold text-white hover:bg-[#0847B0] focus-visible:ring-4 focus-visible:ring-[#0B57D0]/25 disabled:opacity-50';
const ghostButton =
  'h-9 shrink-0 rounded-full bg-white px-4 text-sm font-semibold text-[#0B57D0] ring-1 ring-[#D7E3F4] hover:bg-[#E8F1FF] focus-visible:ring-4 focus-visible:ring-[#0B57D0]/20';

/** Inline, field-level errors only — never toasted. */
type FieldError = 'name_required' | 'name_taken' | 'clearing';

type FormState =
  | { mode: 'closed' }
  | { mode: 'create'; name: string; boardId: number | null; error: FieldError | null; submitting: boolean }
  | { mode: 'rename'; room: ServicePoint; name: string; error: FieldError | null; submitting: boolean };

type ArchiveDialog =
  | { phase: 'closed' }
  | {
      phase: 'confirm';
      room: ServicePoint;
      submitting: boolean;
      /** null = not blocked; count null = 409 without a numeric count */
      openVisits: null | { count: number | null };
      genericError: boolean;
    };

type ColumnsLinkDialog =
  | { phase: 'closed' }
  | {
      phase: 'open';
      room: ServicePoint;
      options: LinkSetOption[];
      selected: string[];
      submitting: boolean;
      loadFailed: boolean;
      error: 'cross_board' | 'load_failed' | 'generic' | null;
    };

type ClinicalOffDialog =
  | { phase: 'closed' }
  | { phase: 'confirm'; room: ServicePoint; submitting: boolean };

const CHIP_LIMIT = 4;

function syncTone(status: ServicePointLocation['sync_status'] | null): string {
  if (status === 'synced') return 'bg-[#E8F1FF] text-[#0B57D0]';
  if (status === 'failed') return 'bg-[#FDECEC] text-[#9B2C2C]';
  if (status === 'inactive') return 'bg-[#F3F6FB] text-[#3D4F6F]';
  if (status === 'pending' || status === 'processing') return 'bg-[#F3F6FB] text-[#3D4F6F]';
  return 'bg-[#F3F6FB] text-[#5C6B80]';
}

/** Plain text badge. Live-region status stays on the clearing message only (FE review). */
function RoomSyncBadgeLive({ room }: { room: ServicePoint }) {
  const { t } = useTranslation();
  const badge = getRoomSyncBadge(room.location, room.is_clinical);
  if (!badge) return null;
  return (
    <span className="flex flex-col items-end gap-0.5 text-xs text-gray-600">
      <span>{t(badge.primaryKey)}</span>
      {badge.detailKey && <span>{t(badge.detailKey)}</span>}
    </span>
  );
}

function LinkedColumnChips({ columns }: { columns: { id: string; name: string }[] }) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);

  if (columns.length === 0) {
    return <p className="text-[13px] text-[#5C6B80]">{t('institution.noColumns')}</p>;
  }

  const shown = expanded ? columns : columns.slice(0, CHIP_LIMIT);
  const hidden = columns.length - shown.length;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {shown.map((column) => (
        <span
          key={column.id}
          title={column.name}
          className="inline-flex max-w-[12rem] min-w-0 items-center truncate whitespace-nowrap rounded-full bg-[#E8F1FF] px-2.5 py-1 text-[12px] font-medium text-[#0B57D0]"
        >
          {column.name}
        </span>
      ))}
      {hidden > 0 && (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          aria-expanded={expanded}
          className="rounded-full bg-[#F3F6FB] px-2.5 py-1 text-[12px] font-medium text-[#3D4F6F] hover:bg-[#E8F1FF] focus-visible:ring-4 focus-visible:ring-[#0B57D0]/20"
        >
          {t('servicePoint.columnsMore', { count: hidden })}
        </button>
      )}
      {expanded && columns.length > CHIP_LIMIT && (
        <button
          type="button"
          onClick={() => setExpanded(false)}
          aria-expanded={expanded}
          className="text-[13px] font-medium text-[#0B57D0] underline hover:text-[#0847B0]"
        >
          {t('servicePoint.columnsLess')}
        </button>
      )}
    </div>
  );
}

/**
 * Rooms manage tab (FE-2 shell + FE-3 list/create/rename).
 * Field errors (name_required, name_taken, clearing) show inline on the name
 * input; 403 → access lost, 404 → not-found notice + refetch (FE-2 behavior).
 */
export default function RoomsManageTab() {
  const { t } = useTranslation();
  const user = getStorageUser();
  const canArchiveView = canManageRooms(user);
  const [searchParams, setSearchParams] = useSearchParams();
  const { boards } = useJourneyBoards();
  const [view, dispatch] = useReducer(reduceRoomManageView, initialView);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [boardFilter, setBoardFilter] = useState<number | null>(null);
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [form, setForm] = useState<FormState>({ mode: 'closed' });
  const [archiveDialog, setArchiveDialog] = useState<ArchiveDialog>({ phase: 'closed' });
  const [columnsLink, setColumnsLink] = useState<ColumnsLinkDialog>({ phase: 'closed' });
  const [clinicalOff, setClinicalOff] = useState<ClinicalOffDialog>({ phase: 'closed' });
  const [clearingRoomIds, setClearingRoomIds] = useState<ReadonlySet<number>>(
    () => new Set()
  );
  const [clinicalBusyId, setClinicalBusyId] = useState<number | null>(null);
  const [columnNameById, setColumnNameById] = useState<Map<string, string>>(new Map());

  const goSatuSehat = useCallback(() => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('room');
        next.set('tab', 'satusehat');
        return next;
      },
      { replace: true }
    );
  }, [setSearchParams]);
  useEffect(() => {
    if (boards.length === 0) return;
    let cancelled = false;
    Promise.allSettled(boards.map((board) => GetJourneyPoints(board.id))).then((results) => {
      if (cancelled) return;
      const points = results.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
      setColumnNameById(buildColumnNameMap(points));
    });
    return () => {
      cancelled = true;
    };
  }, [boards]);

  const loadList = useCallback(async () => {
    dispatch({ type: 'fetch_start' });
    try {
      const rooms = await listServicePoints(
        {
          include_archived: canArchiveView && includeArchived,
          ...(boardFilter != null ? { board_id: boardFilter } : {}),
        },
        { skipErrorReport: true }
      );
      dispatch({ type: 'fetch_ok', rooms });
      // Clearing is after-click only until SH-2 exposes it on the list; drop sticky blocks on refetch.
      setClearingRoomIds(new Set());
      return rooms;
    } catch (error) {
      dispatch({ type: 'http_error', kind: classifyManageHttpError(error) });
      return null;
    }
  }, [canArchiveView, includeArchived, boardFilter]);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const rooms = await loadList();
      if (cancelled || rooms === null) return;

      const roomId = parseRoomQuery(searchParams.get('room'));
      if (roomId == null) return;

      setSelectedId(roomId);

      try {
        await getServicePoint(roomId, { skipErrorReport: true });
      } catch (error) {
        if (cancelled) return;
        const kind = classifyManageHttpError(error);
        if (kind === 'room_not_found') {
          dispatch({ type: 'http_error', kind, rooms });
          await loadList();
          return;
        }
        dispatch({ type: 'http_error', kind, rooms });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [loadList, searchParams]);

  useEffect(() => subscribeRoomLinksChanged(() => {
    void loadList();
  }), [loadList]);

  const rooms = useMemo(() => (view.status === 'ready' ? view.rooms : []), [view]);

  const visibleRooms = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return rooms;
    return rooms.filter((room) => room.name.toLowerCase().includes(needle));
  }, [rooms, query]);

  const grouped = useMemo(() => {
    const byBoard = new Map<number, ServicePoint[]>();
    for (const room of visibleRooms) {
      const list = byBoard.get(room.board_id) ?? [];
      list.push(room);
      byBoard.set(room.board_id, list);
    }
    const knownIds = new Set(boards.map((board) => board.id));
    const known = boards
      .map((board) => ({ board, rooms: byBoard.get(board.id) ?? [] }))
      .filter((group) => group.rooms.length > 0);
    const extras = [...byBoard.entries()]
      .filter(([id]) => !knownIds.has(id))
      .map(([id, groupRooms]) => ({ board: { id, name: String(id) }, rooms: groupRooms }));
    return [...known, ...extras];
  }, [visibleRooms, boards]);

  const selected =
    visibleRooms.find((room) => room.id === selectedId) ?? visibleRooms[0] ?? null;

  const selectedBoardName =
    selected == null
      ? ''
      : boards.find((board) => board.id === selected.board_id)?.name ?? String(selected.board_id);

  const syncLabel = (status: ServicePointLocation['sync_status'] | null) => {
    if (!status) return t('institution.syncNone');
    return t(`institution.sync.${status}`);
  };

  const applyClinical = async (room: ServicePoint, is_clinical: boolean) => {
    setClinicalBusyId(room.id);
    try {
      await patchServicePoint(room.id, { is_clinical }, { skipErrorReport: true });
      setClinicalOff({ phase: 'closed' });
      await loadList();
    } catch (error) {
      const parsed = parseServicePointError(error);
      if (parsed?.name === 'clearing') {
        // Clearing 409 only applies when turning clinical on (PM / BE).
        if (is_clinical) {
          setClearingRoomIds((prev) => new Set(prev).add(room.id));
        }
        setClinicalOff({ phase: 'closed' });
        return;
      }
      const kind = classifyManageHttpError(error);
      if (kind === 'access_lost') {
        dispatch({ type: 'http_error', kind: 'access_lost' });
        setClinicalOff({ phase: 'closed' });
        return;
      }
      if (kind === 'room_not_found') {
        dispatch({ type: 'http_error', kind: 'room_not_found', rooms });
        setClinicalOff({ phase: 'closed' });
        await loadList();
        return;
      }
    } finally {
      setClinicalBusyId(null);
      setClinicalOff((prev) =>
        prev.phase === 'confirm' ? { ...prev, submitting: false } : prev
      );
    }
  };

  const requestClinicalChange = (room: ServicePoint, next: boolean) => {
    if (clearingRoomIds.has(room.id) || clinicalBusyId === room.id) return;
    if (!next && needsClinicalOffConfirm(room.location)) {
      setClinicalOff({ phase: 'confirm', room, submitting: false });
      return;
    }
    void applyClinical(room, next);
  };

  const confirmClinicalOff = () => {
    if (clinicalOff.phase !== 'confirm' || clinicalOff.submitting) return;
    setClinicalOff({ ...clinicalOff, submitting: true });
    void applyClinical(clinicalOff.room, false);
  };

  const openColumnsLink = async (room: ServicePoint) => {
    let loaded: {
      options: LinkSetOption[];
      selected: string[];
    } | null = null;
    try {
      const [points, fresh] = await Promise.all([
        GetJourneyPoints(room.board_id),
        getServicePoint(room.id, { skipErrorReport: true }),
      ]);
      loaded = {
        options: points.map((point) => ({ id: String(point.id), label: point.name })),
        selected: [...fresh.journey_point_ids],
      };
    } catch (error) {
      const kind = classifyManageHttpError(error);
      if (kind === 'access_lost') {
        dispatch({ type: 'http_error', kind: 'access_lost' });
        return;
      }
      if (kind === 'room_not_found') {
        dispatch({ type: 'http_error', kind: 'room_not_found', rooms });
        return;
      }
      loaded = null;
    }
    const open = linkEditorOpenFromFetch(loaded);
    if (open.status === 'load_failed') {
      setColumnsLink({
        phase: 'open',
        room,
        options: [],
        selected: [...room.journey_point_ids],
        submitting: false,
        loadFailed: true,
        error: 'load_failed',
      });
      return;
    }
    setColumnsLink({
      phase: 'open',
      room,
      options: open.options,
      selected: open.selected.map(String),
      submitting: false,
      loadFailed: false,
      error: null,
    });
  };

  const closeColumnsLink = () => {
    setColumnsLink((prev) =>
      prev.phase === 'open' && prev.submitting ? prev : { phase: 'closed' }
    );
  };

  const saveColumnsLink = async (selectedIds: Array<string | number>) => {
    if (columnsLink.phase !== 'open' || columnsLink.loadFailed) return;
    const journey_point_ids = selectedIds.map(String);
    setColumnsLink({ ...columnsLink, submitting: true, error: null });
    try {
      await putRoomJourneyPoints(columnsLink.room.id, journey_point_ids);
      setColumnsLink({ phase: 'closed' });
      notifyRoomLinksChanged();
    } catch (error) {
      const kind = classifyLinkSaveError(error);
      if (kind === 'access_lost') {
        dispatch({ type: 'http_error', kind: 'access_lost' });
        setColumnsLink({ phase: 'closed' });
        return;
      }
      setColumnsLink((prev) =>
        prev.phase === 'open'
          ? { ...prev, submitting: false, error: kind }
          : prev
      );
    }
  };

  const openCreate = () =>
    setForm({
      mode: 'create',
      name: '',
      boardId: boardFilter ?? boards[0]?.id ?? null,
      error: null,
      submitting: false,
    });

  const openRename = (room: ServicePoint) => {
    setSelectedId(room.id);
    setForm({ mode: 'rename', room, name: room.name, error: null, submitting: false });
  };

  const closeForm = () => setForm({ mode: 'closed' });

  const submitForm = async () => {
    if (form.mode === 'closed') return;

    const trimmed = form.name.trim();
    const excludeId = form.mode === 'rename' ? form.room.id : undefined;

    if (trimmed === '') {
      setForm({ ...form, error: 'name_required' });
      return;
    }
    if (isDuplicateRoomName(form.name, rooms, excludeId)) {
      setForm({ ...form, error: 'name_taken' });
      return;
    }

    setForm({ ...form, error: null, submitting: true });
    try {
      if (form.mode === 'create') {
        if (form.boardId == null) {
          setForm({ ...form, submitting: false });
          return;
        }
        const created = await createServicePoint({ name: trimmed, board_id: form.boardId, is_clinical: false });
        setSelectedId(created.id);
      } else {
        await patchServicePoint(form.room.id, buildRenameBody(form.room, trimmed));
      }
      closeForm();
      await loadList();
    } catch (error) {
      const parsed = parseServicePointError(error);
      if (parsed && (parsed.name === 'name_taken' || parsed.name === 'clearing')) {
        const fieldError: FieldError = parsed.name;
        setForm((prev) =>
          prev.mode === 'closed' ? prev : { ...prev, error: fieldError, submitting: false }
        );
        return;
      }
      const kind = classifyManageHttpError(error);
      if (kind === 'access_lost') {
        dispatch({ type: 'http_error', kind: 'access_lost' });
        closeForm();
        return;
      }
      if (kind === 'room_not_found') {
        dispatch({ type: 'http_error', kind: 'room_not_found', rooms });
        closeForm();
        await loadList();
        return;
      }
      setForm((prev) => (prev.mode === 'closed' ? prev : { ...prev, submitting: false }));
    }
  };

  const closeArchiveDialog = () => {
    setArchiveDialog((prev) =>
      prev.phase === 'confirm' && prev.submitting ? prev : { phase: 'closed' }
    );
  };

  const confirmArchive = async () => {
    if (
      archiveDialog.phase !== 'confirm' ||
      archiveDialog.submitting ||
      archiveDialog.openVisits !== null
    ) {
      return;
    }
    const roomId = archiveDialog.room.id;
    setArchiveDialog({ ...archiveDialog, submitting: true, genericError: false });
    try {
      await archiveServicePoint(roomId, { skipErrorReport: true });
      setArchiveDialog({ phase: 'closed' });
      await loadList();
    } catch (error) {
      const outcome = classifyArchiveError(error);
      if (outcome.kind === 'blocked') {
        setArchiveDialog((prev) =>
          prev.phase === 'confirm'
            ? {
                ...prev,
                submitting: false,
                openVisits: { count: outcome.count },
                genericError: false,
              }
            : prev
        );
        return;
      }
      if (outcome.kind === 'access_lost') {
        dispatch({ type: 'http_error', kind: 'access_lost' });
        setArchiveDialog({ phase: 'closed' });
        return;
      }
      if (outcome.kind === 'not_found') {
        dispatch({ type: 'http_error', kind: 'room_not_found', rooms });
        setArchiveDialog({ phase: 'closed' });
        await loadList();
        return;
      }
      setArchiveDialog((prev) =>
        prev.phase === 'confirm'
          ? { ...prev, submitting: false, genericError: true }
          : prev
      );
    }
  };

  if (view.status === 'loading') {
    return (
      <div className="flex items-center justify-center py-16" aria-busy="true">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#0B57D0] border-t-transparent" />
      </div>
    );
  }

  if (view.status === 'access_lost') {
    return (
      <AccessLostPanel
        title={t('rooms.accessLostTitle')}
        message={t('rooms.accessLostMessage')}
      />
    );
  }

  if (view.status === 'error') {
    return (
      <div className="rounded-2xl bg-[#FDECEC] px-4 py-3 text-sm text-[#9B2C2C]">
        {t('rooms.loadFailed')}
      </div>
    );
  }

  const showBoardFilter = boards.length > 1;

  return (
    <div>
      {view.roomNotFound && (
        <div
          role="status"
          className="mb-4 rounded-2xl bg-[#FDECEC] px-4 py-3 text-sm text-[#9B2C2C]"
        >
          {t('rooms.notFound')}
        </div>
      )}

      {clinicalSwitchEnabled && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={goSatuSehat}
            className="text-[13px] font-medium text-[#0B57D0] underline hover:text-[#0847B0]"
          >
            {t('servicePoint.go_satusehat')}
          </button>
        </div>
      )}

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">{t('institution.searchRooms')}</span>
          <MagnifyingGlassIcon
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8A97AB]"
            aria-hidden="true"
          />
          <input
            className={`${fieldClass} pl-9`}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('institution.searchRooms')}
          />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          {showBoardFilter && (
            <label className="flex items-center gap-2 text-[13px] font-medium text-[#3D4F6F]">
              <span>{t('servicePoint.boardFilterLabel')}</span>
              <select
                className="h-9 rounded-full border border-[#D7E3F4] bg-white px-3 text-sm text-[#0D1B2A] outline-none focus:border-[#0B57D0] focus:ring-4 focus:ring-[#0B57D0]/15"
                value={boardFilter ?? ''}
                onChange={(e) =>
                  setBoardFilter(e.target.value === '' ? null : Number(e.target.value))
                }
              >
                <option value="">{t('servicePoint.boardFilterAll')}</option>
                {boards.map((board) => (
                  <option key={board.id} value={board.id}>
                    {board.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {canArchiveView && (
            <label className="flex h-9 items-center gap-2 rounded-full bg-[#F4F8FF] px-3 text-[13px] font-medium text-[#3D4F6F]">
              <input
                type="checkbox"
                checked={includeArchived}
                onChange={(e) => setIncludeArchived(e.target.checked)}
                className="h-4 w-4 rounded border-[#D7E3F4] text-[#0B57D0]"
              />
              {t('servicePoint.includeArchived')}
            </label>
          )}
          {form.mode === 'closed' && (
            <button type="button" onClick={openCreate} className={primaryButton}>
              {t('servicePoint.add')}
            </button>
          )}
        </div>
      </div>

      {form.mode === 'create' && (
        <div className="mt-4">
          <RoomForm
            title={t('servicePoint.createTitle')}
            form={form}
            boards={boards}
            onChange={setForm}
            onSubmit={submitForm}
            onCancel={closeForm}
          />
        </div>
      )}

      {rooms.length === 0 ? (
        <div className="mt-4 rounded-[28px] border border-dashed border-[#D7E3F4] px-6 py-16 text-center text-[15px] text-[#5C6B80]">
          <p>{t('rooms.empty')}</p>
          {form.mode === 'closed' && (
            <button type="button" onClick={openCreate} className={`${primaryButton} mt-3`}>
              {t('servicePoint.emptyCreate')}
            </button>
          )}
        </div>
      ) : visibleRooms.length === 0 ? (
        <div className="mt-4 rounded-[28px] border border-dashed border-[#D7E3F4] px-6 py-16 text-center text-[15px] text-[#5C6B80]">
          {t('common.noResults')}
        </div>
      ) : (
        <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)]">
          <div className="min-w-0">
            {grouped.map(({ board, rooms: boardRooms }) => (
              <section key={board.id} className="mb-4 last:mb-0">
                <h2 className="px-1 text-[13px] font-medium text-[#3D4F6F]">{board.name}</h2>
                <ul className="mt-1">
                  {boardRooms.map((room) => {
                    const active = selected?.id === room.id;
                    const status = room.location?.sync_status ?? null;
                    return (
                      <li key={room.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedId(room.id);
                            if (form.mode === 'rename') closeForm();
                          }}
                          className={`flex w-full flex-col gap-1 border-b border-[#E6EEF8] px-3 py-2.5 text-left outline-none transition-colors hover:bg-[#F7FAFF] focus-visible:ring-2 focus-visible:ring-[#0B57D0] ${
                            active ? 'bg-[#F4F8FF]' : ''
                          }`}
                        >
                          <span className="truncate text-[15px] font-semibold tracking-[-0.01em] text-[#0D1B2A]">
                            {room.name}
                          </span>
                          <span className="flex flex-wrap items-center gap-2 text-[12px] text-[#5C6B80]">
                            <span>
                              {t('institution.columnCount', { count: room.journey_point_ids.length })}
                            </span>
                            {room.archived && (
                              <span className="rounded-full bg-[#F3F6FB] px-2.5 py-1 font-medium text-[#3D4F6F]">
                                {t('rooms.archived')}
                              </span>
                            )}
                            <span className={`rounded-full px-2.5 py-1 font-medium ${syncTone(status)}`}>
                              {syncLabel(status)}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>

          {selected && (
            <section className="min-w-0 rounded-[20px] bg-[#F7FAFF] p-4 sm:p-5">
              {form.mode === 'rename' && form.room.id === selected.id ? (
                <RoomForm
                  title={t('servicePoint.renameTitle')}
                  form={form}
                  boards={boards}
                  onChange={setForm}
                  onSubmit={submitForm}
                  onCancel={closeForm}
                />
              ) : (
                <>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#0D1B2A]">
                        {selected.name}
                      </h2>
                      <p className="mt-1 text-[13px] text-[#5C6B80]">
                        {selectedBoardName}
                        <span className="mx-2 text-[#C5D0E0]">/</span>
                        {selected.is_clinical ? t('institution.clinical') : t('institution.nonClinical')}
                      </p>
                      {clinicalSwitchEnabled &&
                        !selected.archived &&
                        clearingRoomIds.has(selected.id) && (
                          <p className="mt-1 text-[13px] text-[#9B2C2C]" role="status">
                            {t('servicePoint.errors.clearing')}
                          </p>
                        )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {clinicalSwitchEnabled && <RoomSyncBadgeLive room={selected} />}
                      {clinicalSwitchEnabled && !selected.archived && (
                        <label className="flex items-center gap-1.5 text-[13px] font-medium text-[#3D4F6F]">
                          <input
                            type="checkbox"
                            role="switch"
                            aria-label={t('servicePoint.clinical')}
                            checked={selected.is_clinical}
                            disabled={
                              clearingRoomIds.has(selected.id) || clinicalBusyId === selected.id
                            }
                            onChange={(e) =>
                              requestClinicalChange(selected, e.target.checked)
                            }
                            className="h-4 w-4 rounded border-[#D7E3F4] text-[#0B57D0]"
                          />
                          <span>{t('servicePoint.clinical')}</span>
                        </label>
                      )}
                      <span
                        className={`rounded-full px-2.5 py-1 text-[12px] font-medium ${syncTone(
                          selected.location?.sync_status ?? null
                        )}`}
                      >
                        {syncLabel(selected.location?.sync_status ?? null)}
                      </span>
                      {selected.archived && (
                        <span className="rounded-full bg-[#F3F6FB] px-2.5 py-1 text-[12px] font-medium text-[#3D4F6F]">
                          {t('rooms.archived')}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-5">
                    <p className="text-[13px] font-medium text-[#3D4F6F]">
                      {t('institution.linkedColumns')}
                    </p>
                    <div className="mt-2">
                      <LinkedColumnChips
                        columns={linkedColumnChips(selected.journey_point_ids, columnNameById)}
                      />
                    </div>
                  </div>

                  {!selected.archived && (
                    <div className="mt-5 flex flex-wrap gap-2">
                      <button
                        type="button"
                        className={ghostButton}
                        onClick={() => void openColumnsLink(selected)}
                      >
                        {t('servicePoint.linkColumnsAction')}
                      </button>
                      <button
                        type="button"
                        className={ghostButton}
                        onClick={() => openRename(selected)}
                      >
                        {t('servicePoint.renameAction')}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setArchiveDialog({
                            phase: 'confirm',
                            room: selected,
                            submitting: false,
                            openVisits: null,
                            genericError: false,
                          })
                        }
                        className="h-9 shrink-0 rounded-full px-4 text-sm font-semibold text-[#9B2C2C] hover:bg-[#FDECEC] focus-visible:ring-4 focus-visible:ring-[#9B2C2C]/15"
                      >
                        {t('servicePoint.archiveAction')}
                      </button>
                    </div>
                  )}
                </>
              )}
            </section>
          )}
        </div>
      )}

      {clinicalOff.phase === 'confirm' && (
        <div
          className="fixed inset-0 z-50 !m-0 flex items-center justify-center bg-gray-900/40 p-4"
          role="presentation"
          onClick={() => {
            if (clinicalOff.submitting) return;
            setClinicalOff({ phase: 'closed' });
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="clinical-off-title"
            className="w-full max-w-md rounded-xl border border-gray-200 bg-white p-6 shadow-lg"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="clinical-off-title" className="text-lg font-semibold text-gray-900">
              {t('servicePoint.clinical_off_title')}
            </h2>
            <p className="mt-3 text-sm text-gray-600">
              {t('servicePoint.clinical_off_confirm')}
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setClinicalOff({ phase: 'closed' })}
                disabled={clinicalOff.submitting}
                className="rounded-md border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                {t('servicePoint.cancel')}
              </button>
              <button
                type="button"
                onClick={confirmClinicalOff}
                disabled={clinicalOff.submitting}
                className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {t('servicePoint.clinical_off_action')}
              </button>
            </div>
          </div>
        </div>
      )}

      {archiveDialog.phase === 'confirm' && (
        <div
          className="fixed inset-0 z-50 !m-0 flex items-end justify-center bg-[#0D1B2A]/40 p-4 sm:items-center"
          role="presentation"
          onClick={closeArchiveDialog}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="archive-room-title"
            className="w-full max-w-md rounded-[28px] bg-white p-6 shadow-[0_24px_60px_rgba(13,27,42,0.16)]"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="archive-room-title" className="text-xl font-semibold tracking-[-0.02em] text-[#0D1B2A]">
              {t('servicePoint.archive_confirm', { name: archiveDialog.room.name })}
            </h2>
            <p className="mt-3 text-sm text-[#5C6B80]">{t('servicePoint.archive_links_note')}</p>
            {archiveDialog.openVisits !== null && (
              <p className="mt-3 text-sm text-[#9B2C2C]">
                {archiveDialog.openVisits.count === null
                  ? t('servicePoint.archive_open_visits_unknown')
                  : t('servicePoint.archive_open_visits', {
                      count: archiveDialog.openVisits.count,
                    })}
              </p>
            )}
            {archiveDialog.genericError && (
              <p className="mt-3 text-sm text-[#9B2C2C]">{t('servicePoint.archive_failed')}</p>
            )}
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={closeArchiveDialog}
                disabled={archiveDialog.submitting}
                className="h-11 rounded-full px-4 text-sm font-semibold text-[#3D4F6F] hover:bg-[#F4F8FF] disabled:opacity-50"
              >
                {t('servicePoint.cancel')}
              </button>
              {archiveDialog.openVisits === null && (
                <button
                  type="button"
                  onClick={() => void confirmArchive()}
                  disabled={archiveDialog.submitting}
                  className="h-11 rounded-full bg-[#0B57D0] px-5 text-sm font-semibold text-white hover:bg-[#0847B0] disabled:opacity-50"
                >
                  {t('servicePoint.archiveAction')}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <LinkSetDialog
        open={columnsLink.phase === 'open'}
        title={t('servicePoint.linkColumnsTitle')}
        options={columnsLink.phase === 'open' ? columnsLink.options : []}
        initialSelected={columnsLink.phase === 'open' ? columnsLink.selected : []}
        submitting={columnsLink.phase === 'open' ? columnsLink.submitting : false}
        saveDisabled={
          columnsLink.phase === 'open' &&
          !linkEditorCanSave(
            columnsLink.loadFailed
              ? { status: 'load_failed' }
              : {
                  status: 'ready',
                  options: columnsLink.options,
                  selected: columnsLink.selected,
                },
            columnsLink.submitting
          )
        }
        error={
          columnsLink.phase !== 'open' || columnsLink.error == null
            ? null
            : columnsLink.error === 'cross_board'
              ? t('servicePoint.errors.cross_board')
              : columnsLink.error === 'load_failed'
                ? t('servicePoint.linkLoadFailed')
                : t('servicePoint.linkSaveFailed')
        }
        onClose={closeColumnsLink}
        onSave={(selectedIds) => void saveColumnsLink(selectedIds)}
      />
    </div>
  );
}

function RoomForm({
  title,
  form,
  boards,
  onChange,
  onSubmit,
  onCancel,
}: {
  title: string;
  form: Extract<FormState, { mode: 'create' | 'rename' }>;
  boards: { id: number; name: string }[];
  onChange: (next: FormState) => void;
  onSubmit: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const showHint =
    form.mode === 'rename' && showLocationUpdateHint(form.room, clinicalSwitchEnabled);
  const locationHintId = 'room-name-location-update-hint';

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
      className="space-y-3 rounded-[20px] bg-[#F7FAFF] p-4"
    >
      <p className="text-[15px] font-semibold tracking-[-0.01em] text-[#0D1B2A]">{title}</p>

      <div>
        <label className="block text-[13px] font-medium text-[#3D4F6F]">
          {t('servicePoint.nameLabel')}
        </label>
        <input
          type="text"
          autoFocus
          value={form.name}
          placeholder={t('servicePoint.namePlaceholder')}
          onChange={(e) => onChange({ ...form, name: e.target.value, error: null })}
          aria-invalid={form.error != null}
          aria-describedby={showHint ? locationHintId : undefined}
          className={`${fieldClass} mt-2 ${form.error ? 'border-[#9B2C2C]' : ''}`}
        />
        {showHint && (
          <p id={locationHintId} className="text-xs text-gray-600">
            {t('servicePoint.locationUpdateHint')}
          </p>
        )}
        {form.error && (
          <p role="alert" className="mt-1 text-[13px] text-[#9B2C2C]">
            {t(`servicePoint.errors.${form.error}`)}
          </p>
        )}
      </div>

      {form.mode === 'create' && (
        <div>
          <label className="block text-[13px] font-medium text-[#3D4F6F]">
            {t('servicePoint.boardLabel')}
          </label>
          <select
            value={form.boardId ?? ''}
            onChange={(e) =>
              onChange({ ...form, boardId: e.target.value === '' ? null : Number(e.target.value) })
            }
            className={`${fieldClass} mt-2`}
          >
            {boards.map((board) => (
              <option key={board.id} value={board.id}>
                {board.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="flex items-center gap-2">
        <button
          type="submit"
          disabled={form.submitting || (form.mode === 'create' && form.boardId == null)}
          className={primaryButton}
        >
          {t('servicePoint.save')}
        </button>
        <button type="button" onClick={onCancel} className={ghostButton}>
          {t('servicePoint.cancel')}
        </button>
      </div>
    </form>
  );
}
