import { useCallback, useEffect, useReducer, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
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
import type { ServicePoint } from '@models/servicePoint';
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

const CHIP_LIMIT = 3;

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
  if (columns.length === 0) return null;

  const shown = expanded ? columns : columns.slice(0, CHIP_LIMIT);
  const hidden = columns.length - shown.length;

  return (
    <span className="flex flex-wrap items-center gap-1">
      {shown.map((column) => (
        <span
          key={column.id}
          className="rounded bg-blue-50 px-1.5 py-0.5 text-xs text-blue-700"
        >
          {column.name}
        </span>
      ))}
      {hidden > 0 && (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          aria-expanded={expanded}
          className="rounded bg-gray-100 px-1.5 py-0.5 text-xs text-gray-600 hover:bg-gray-200"
        >
          {t('servicePoint.columnsMore', { count: hidden })}
        </button>
      )}
      {expanded && columns.length > CHIP_LIMIT && (
        <button
          type="button"
          onClick={() => setExpanded(false)}
          aria-expanded={expanded}
          className="text-xs text-gray-500 underline hover:text-gray-700"
        >
          {t('servicePoint.columnsLess')}
        </button>
      )}
    </span>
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

  // Chips show column names, so load every board's columns once boards arrive.
  // A board that fails to load just leaves its chips out.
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
      // 403/404 render as the access-lost panel / not-found notice, not a toast.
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

  const rooms = view.status === 'ready' ? view.rooms : [];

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
      // Fresh room read so a replace-set Save cannot overwrite another manager's links.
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

  const saveColumnsLink = async (selected: Array<string | number>) => {
    if (columnsLink.phase !== 'open' || columnsLink.loadFailed) return;
    const journey_point_ids = selected.map(String);
    setColumnsLink({ ...columnsLink, submitting: true, error: null });
    try {
      await putRoomJourneyPoints(columnsLink.room.id, journey_point_ids);
      setColumnsLink({ phase: 'closed' });
      // Subscriber reloads the room list; do not call loadList again.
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

  const openRename = (room: ServicePoint) =>
    setForm({ mode: 'rename', room, name: room.name, error: null, submitting: false });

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
        await createServicePoint({ name: trimmed, board_id: form.boardId, is_clinical: false });
      } else {
        await patchServicePoint(form.room.id, buildRenameBody(form.room, trimmed));
      }
      closeForm();
      await loadList();
    } catch (error) {
      // Functional updates: the user may have kept typing during the request,
      // so preserve the latest form state rather than the stale pre-await copy.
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
      // Other errors are surfaced by the global interceptor toast.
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
      // 403/404 render as access-lost / not-found; skip the global toast for those.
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
      <div className="flex items-center justify-center py-16">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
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
      <div className="rounded-xl border border-red-200 bg-red-50 px-6 py-8 text-center text-sm text-red-800">
        {t('rooms.loadFailed')}
      </div>
    );
  }

  const showBoardFilter = boards.length > 1;

  return (
    <div className="space-y-4">
      {view.roomNotFound && (
        <div
          role="status"
          className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          {t('rooms.notFound')}
        </div>
      )}

      {clinicalSwitchEnabled && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={goSatuSehat}
            className="text-sm text-blue-700 underline hover:text-blue-900"
          >
            {t('servicePoint.go_satusehat')}
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          {showBoardFilter && (
            <label className="flex items-center gap-2 text-sm text-gray-600">
              <span>{t('servicePoint.boardFilterLabel')}</span>
              <select
                value={boardFilter ?? ''}
                onChange={(e) =>
                  setBoardFilter(e.target.value === '' ? null : Number(e.target.value))
                }
                className="rounded-md border border-gray-300 px-2 py-1 text-sm"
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
            <label className="flex items-center gap-2 text-sm text-gray-600">
              <input
                type="checkbox"
                checked={includeArchived}
                onChange={(e) => setIncludeArchived(e.target.checked)}
                className="h-4 w-4"
              />
              <span>{t('servicePoint.includeArchived')}</span>
            </label>
          )}
        </div>
        {rooms.length > 0 && form.mode === 'closed' && (
          <button
            type="button"
            onClick={openCreate}
            className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700"
          >
            {t('servicePoint.add')}
          </button>
        )}
      </div>

      {form.mode === 'create' && (
        <RoomForm
          title={t('servicePoint.createTitle')}
          form={form}
          boards={boards}
          onChange={setForm}
          onSubmit={submitForm}
          onCancel={closeForm}
        />
      )}

      {rooms.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-300 px-6 py-10 text-center">
          <p className="text-sm text-gray-500">{t('rooms.empty')}</p>
          {form.mode === 'closed' && (
            <button
              type="button"
              onClick={openCreate}
              className="mt-3 rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700"
            >
              {t('servicePoint.emptyCreate')}
            </button>
          )}
        </div>
      ) : (
        <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white">
          {rooms.map((room) => (
            <li key={room.id} className="px-4 py-3 text-sm">
              {form.mode === 'rename' && form.room.id === room.id ? (
                <RoomForm
                  title={t('servicePoint.renameTitle')}
                  form={form}
                  boards={boards}
                  onChange={setForm}
                  onSubmit={submitForm}
                  onCancel={closeForm}
                />
              ) : (
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 flex-col gap-1">
                    <span className="font-medium text-gray-900">{room.name}</span>
                    <LinkedColumnChips
                      columns={linkedColumnChips(room.journey_point_ids, columnNameById)}
                    />
                    {clinicalSwitchEnabled &&
                      !room.archived &&
                      clearingRoomIds.has(room.id) && (
                        <p className="text-xs text-red-800" role="status">
                          {t('servicePoint.errors.clearing')}
                        </p>
                      )}
                  </div>
                  <span className="flex shrink-0 items-center gap-2 text-xs text-gray-500">
                    {clinicalSwitchEnabled && <RoomSyncBadgeLive room={room} />}
                    {clinicalSwitchEnabled && !room.archived && (
                      <label className="flex items-center gap-1.5 text-xs text-gray-700">
                        <input
                          type="checkbox"
                          role="switch"
                          aria-label={t('servicePoint.clinical')}
                          checked={room.is_clinical}
                          disabled={
                            clearingRoomIds.has(room.id) || clinicalBusyId === room.id
                          }
                          onChange={(e) =>
                            requestClinicalChange(room, e.target.checked)
                          }
                          className="h-4 w-4"
                        />
                        <span>{t('servicePoint.clinical')}</span>
                      </label>
                    )}
                    {room.archived && (
                      <span className="rounded bg-gray-100 px-2 py-0.5 text-gray-600">
                        {t('rooms.archived')}
                      </span>
                    )}
                    {!room.archived && (
                      <>
                        <button
                          type="button"
                          onClick={() => void openColumnsLink(room)}
                          className="rounded-md border border-gray-300 px-2 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50"
                        >
                          {t('servicePoint.linkColumnsAction')}
                        </button>
                        <button
                          type="button"
                          onClick={() => openRename(room)}
                          className="rounded-md border border-gray-300 px-2 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50"
                        >
                          {t('servicePoint.renameAction')}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setArchiveDialog({
                              phase: 'confirm',
                              room,
                              submitting: false,
                              openVisits: null,
                              genericError: false,
                            })
                          }
                          className="rounded-md border border-gray-300 px-2 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50"
                        >
                          {t('servicePoint.archiveAction')}
                        </button>
                      </>
                    )}
                  </span>
                </div>
              )}
            </li>
          ))}
        </ul>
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
          className="fixed inset-0 z-50 !m-0 flex items-center justify-center bg-gray-900/40 p-4"
          role="presentation"
          onClick={closeArchiveDialog}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="archive-room-title"
            className="w-full max-w-md rounded-xl border border-gray-200 bg-white p-6 shadow-lg"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="archive-room-title" className="text-lg font-semibold text-gray-900">
              {t('servicePoint.archive_confirm', { name: archiveDialog.room.name })}
            </h2>
            <p className="mt-3 text-sm text-gray-600">{t('servicePoint.archive_links_note')}</p>
            {archiveDialog.openVisits !== null && (
              <p className="mt-3 text-sm text-red-800">
                {archiveDialog.openVisits.count === null
                  ? t('servicePoint.archive_open_visits_unknown')
                  : t('servicePoint.archive_open_visits', {
                      count: archiveDialog.openVisits.count,
                    })}
              </p>
            )}
            {archiveDialog.genericError && (
              <p className="mt-3 text-sm text-red-800">{t('servicePoint.archive_failed')}</p>
            )}
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={closeArchiveDialog}
                disabled={archiveDialog.submitting}
                className="rounded-md border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                {t('servicePoint.cancel')}
              </button>
              {archiveDialog.openVisits === null && (
                <button
                  type="button"
                  onClick={() => void confirmArchive()}
                  disabled={archiveDialog.submitting}
                  className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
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
        onSave={(selected) => void saveColumnsLink(selected)}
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
      className="space-y-3 rounded-lg border border-gray-200 bg-gray-50 p-4"
    >
      <p className="text-sm font-semibold text-gray-800">{title}</p>

      <div className="space-y-1">
        <label className="block text-xs font-medium text-gray-600">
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
          className={`w-full rounded-md border px-3 py-1.5 text-sm ${
            form.error ? 'border-red-400 bg-red-50' : 'border-gray-300'
          }`}
        />
        {showHint && (
          <p id={locationHintId} className="text-xs text-gray-600">
            {t('servicePoint.locationUpdateHint')}
          </p>
        )}
        {form.error && (
          <p role="alert" className="text-xs text-red-600">
            {t(`servicePoint.errors.${form.error}`)}
          </p>
        )}
      </div>

      {form.mode === 'create' && (
        <div className="space-y-1">
          <label className="block text-xs font-medium text-gray-600">
            {t('servicePoint.boardLabel')}
          </label>
          <select
            value={form.boardId ?? ''}
            onChange={(e) =>
              onChange({ ...form, boardId: e.target.value === '' ? null : Number(e.target.value) })
            }
            className="w-full rounded-md border border-gray-300 px-3 py-1.5 text-sm"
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
          className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {t('servicePoint.save')}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
        >
          {t('servicePoint.cancel')}
        </button>
      </div>
    </form>
  );
}
