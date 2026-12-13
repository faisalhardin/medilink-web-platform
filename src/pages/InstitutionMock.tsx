import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  BuildingOffice2Icon,
  MagnifyingGlassIcon,
} from '@heroicons/react/24/outline';
import ContentCard from '@components/compensation/ContentCard';
import {
  MOCK_BOARDS,
  MOCK_INSTITUTION,
  MOCK_ROOMS,
  type MockRoom,
  type MockSyncStatus,
} from '../mocks/institutionMock';

type Tab = 'profile' | 'rooms';

const fieldClass =
  'h-9 w-full rounded-full border border-[#D7E3F4] bg-white px-4 text-sm text-[#0D1B2A] outline-none placeholder:text-[#8A97AB] focus:border-[#0B57D0] focus:ring-4 focus:ring-[#0B57D0]/15 disabled:bg-[#F4F8FF] disabled:text-[#8A97AB]';
const primaryButton =
  'h-9 shrink-0 rounded-full bg-[#0B57D0] px-4 text-sm font-semibold text-white hover:bg-[#0847B0] focus-visible:ring-4 focus-visible:ring-[#0B57D0]/25 disabled:opacity-50';
const ghostButton =
  'h-9 shrink-0 rounded-full bg-white px-4 text-sm font-semibold text-[#0B57D0] ring-1 ring-[#D7E3F4] hover:bg-[#E8F1FF] focus-visible:ring-4 focus-visible:ring-[#0B57D0]/20';

const CHIP_LIMIT = 4;

function syncTone(status: MockSyncStatus): string {
  if (status === 'synced') return 'bg-[#E8F1FF] text-[#0B57D0]';
  if (status === 'failed') return 'bg-[#FDECEC] text-[#9B2C2C]';
  if (status === 'inactive') return 'bg-[#F3F6FB] text-[#3D4F6F]';
  if (status === 'pending' || status === 'processing') return 'bg-[#F3F6FB] text-[#3D4F6F]';
  return 'bg-[#F3F6FB] text-[#5C6B80]';
}

function ColumnChips({
  names,
}: {
  names: string[];
}) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);

  if (names.length === 0) {
    return <p className="text-[13px] text-[#5C6B80]">{t('institutionMock.noColumns')}</p>;
  }

  const shown = expanded ? names : names.slice(0, CHIP_LIMIT);
  const hidden = names.length - shown.length;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {shown.map((name) => (
        <span
          key={name}
          title={name}
          className="inline-flex max-w-[12rem] min-w-0 items-center truncate whitespace-nowrap rounded-full bg-[#E8F1FF] px-2.5 py-1 text-[12px] font-medium text-[#0B57D0]"
        >
          {name}
        </span>
      ))}
      {hidden > 0 && (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          aria-expanded={expanded}
          className="rounded-full bg-[#F3F6FB] px-2.5 py-1 text-[12px] font-medium text-[#3D4F6F] hover:bg-[#E8F1FF] focus-visible:ring-4 focus-visible:ring-[#0B57D0]/20"
        >
          {t('institutionMock.moreColumns', { count: hidden })}
        </button>
      )}
      {expanded && names.length > CHIP_LIMIT && (
        <button
          type="button"
          onClick={() => setExpanded(false)}
          aria-expanded={expanded}
          className="text-[13px] font-medium text-[#0B57D0] underline hover:text-[#0847B0]"
        >
          {t('institutionMock.lessColumns')}
        </button>
      )}
    </div>
  );
}

const InstitutionMock = () => {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('rooms');
  const [rooms, setRooms] = useState<MockRoom[]>(MOCK_ROOMS);
  const [query, setQuery] = useState('');
  const [boardFilter, setBoardFilter] = useState<number | 'all'>('all');
  const [showArchived, setShowArchived] = useState(false);
  const [selectedId, setSelectedId] = useState<number>(MOCK_ROOMS[0]?.id ?? 0);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newBoardId, setNewBoardId] = useState(MOCK_BOARDS[0].id);
  const [renaming, setRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState('');
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkDraft, setLinkDraft] = useState<string[]>([]);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const boardById = useMemo(
    () => new Map(MOCK_BOARDS.map((board) => [board.id, board])),
    []
  );

  const visibleRooms = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return rooms.filter((room) => {
      if (!showArchived && room.archived) return false;
      if (boardFilter !== 'all' && room.boardId !== boardFilter) return false;
      if (needle && !room.name.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [rooms, query, boardFilter, showArchived]);

  const grouped = useMemo(() => {
    return MOCK_BOARDS.map((board) => ({
      board,
      rooms: visibleRooms.filter((room) => room.boardId === board.id),
    })).filter((group) => group.rooms.length > 0);
  }, [visibleRooms]);

  const selected =
    visibleRooms.find((room) => room.id === selectedId) ?? visibleRooms[0] ?? null;

  const selectedBoard = selected ? boardById.get(selected.boardId) : undefined;
  const selectedColumns =
    selected && selectedBoard
      ? selected.columnIds
          .map((id) => selectedBoard.columns.find((column) => column.id === id)?.name)
          .filter((name): name is string => Boolean(name))
      : [];

  const flash = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(null), 2200);
  };

  const addRoom = () => {
    const name = newName.trim();
    if (!name) return;
    const next: MockRoom = {
      id: Date.now(),
      name,
      boardId: newBoardId,
      isClinical: false,
      archived: false,
      columnIds: [],
      syncStatus: 'pending',
    };
    setRooms((prev) => [next, ...prev]);
    setSelectedId(next.id);
    setCreating(false);
    setNewName('');
    flash(t('institutionMock.savedLocal'));
  };

  const saveRename = () => {
    if (!selected) return;
    const name = renameValue.trim();
    if (!name) return;
    setRooms((prev) =>
      prev.map((room) => (room.id === selected.id ? { ...room, name } : room))
    );
    setRenaming(false);
    flash(t('institutionMock.savedLocal'));
  };

  const saveLinks = () => {
    if (!selected) return;
    setRooms((prev) =>
      prev.map((room) =>
        room.id === selected.id ? { ...room, columnIds: linkDraft } : room
      )
    );
    setLinkOpen(false);
    flash(t('institutionMock.savedLocal'));
  };

  const confirmArchive = () => {
    if (!selected) return;
    setRooms((prev) =>
      prev.map((room) =>
        room.id === selected.id ? { ...room, archived: true } : room
      )
    );
    setArchiveOpen(false);
    flash(t('institutionMock.savedLocal'));
  };

  const syncLabel = (status: MockSyncStatus) => {
    if (!status) return t('institutionMock.syncNone');
    return t(`institutionMock.sync.${status}`);
  };

  return (
    <div className="min-h-screen w-full flex-1 bg-[#F4F8FF] px-5 py-5 sm:px-8">
      <div className="mx-auto max-w-5xl">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1 text-[13px]">
          <p className="text-[#5C6B80]">
            <span className="text-[#0D1B2A]">{t('institutionMock.crumb')}</span>
          </p>
          <Link
            to="/institution?tab=rooms"
            className="font-medium text-[#0B57D0] underline hover:text-[#0847B0]"
          >
            {t('institutionMock.openCurrent')}
          </Link>
        </div>

        <ContentCard>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <p className="text-[13px] text-[#5C6B80]">{t('institutionMock.previewBadge')}</p>
              <h1 className="mt-1 text-2xl font-semibold leading-none tracking-[-0.03em] text-[#0D1B2A]">
                {MOCK_INSTITUTION.name}
              </h1>
              <p className="mt-2 text-[13px] text-[#5C6B80]">
                {MOCK_INSTITUTION.id}
                <span className="mx-2 text-[#C5D0E0]">/</span>
                {t('institutionMock.staffMeta', {
                  used: MOCK_INSTITUTION.staffNumber,
                  max: MOCK_INSTITUTION.maxStaff,
                })}
              </p>
            </div>
            {tab === 'rooms' && (
              <button
                type="button"
                className={primaryButton}
                onClick={() => {
                  setCreating(true);
                  setNewName('');
                }}
              >
                {t('servicePoint.add')}
              </button>
            )}
          </div>

          <div
            className="mt-5 inline-flex rounded-full bg-[#F4F8FF] p-1"
            role="tablist"
            aria-label={t('institutionMock.tabsLabel')}
          >
            {(['profile', 'rooms'] as const).map((value) => {
              const active = tab === value;
              return (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(value)}
                  className={`h-9 rounded-full px-4 text-sm font-semibold outline-none focus-visible:ring-4 focus-visible:ring-[#0B57D0]/20 ${
                    active
                      ? 'bg-white text-[#0D1B2A] shadow-sm'
                      : 'text-[#5C6B80] hover:text-[#0D1B2A]'
                  }`}
                >
                  {value === 'profile'
                    ? t('institution.institutionProfile')
                    : t('rooms.tab')}
                </button>
              );
            })}
          </div>

          {notice && (
            <p
              role="status"
              className="mt-4 rounded-2xl bg-[#E8F1FF] px-4 py-3 text-sm text-[#0B57D0]"
            >
              {notice}
            </p>
          )}

          {tab === 'profile' ? (
            <div className="mt-6 space-y-6">
              <div className="flex items-start gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#E8F1FF]">
                  <BuildingOffice2Icon className="h-7 w-7 text-[#0B57D0]" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#0D1B2A]">
                    {t('institutionMock.profileHeading')}
                  </h2>
                  <p className="mt-1 text-[13px] text-[#5C6B80]">
                    {t('institutionMock.profileLead')}
                  </p>
                </div>
              </div>

              <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div>
                  <dt className="text-[13px] text-[#5C6B80]">{t('institutionMock.fieldName')}</dt>
                  <dd className="mt-1 text-[15px] font-semibold tabular-nums text-[#0D1B2A]">
                    {MOCK_INSTITUTION.name}
                  </dd>
                </div>
                <div>
                  <dt className="text-[13px] text-[#5C6B80]">{t('institutionMock.fieldId')}</dt>
                  <dd className="mt-1 text-[15px] font-semibold tabular-nums text-[#0D1B2A]">
                    {MOCK_INSTITUTION.id}
                  </dd>
                </div>
                <div>
                  <dt className="text-[13px] text-[#5C6B80]">{t('institutionMock.fieldStaff')}</dt>
                  <dd className="mt-1 text-[15px] font-semibold tabular-nums text-[#0D1B2A]">
                    {MOCK_INSTITUTION.staffNumber} / {MOCK_INSTITUTION.maxStaff}
                  </dd>
                </div>
                <div>
                  <dt className="text-[13px] text-[#5C6B80]">{t('institutionMock.fieldRooms')}</dt>
                  <dd className="mt-1 text-[15px] font-semibold tabular-nums text-[#0D1B2A]">
                    {rooms.filter((room) => !room.archived).length}
                  </dd>
                </div>
              </dl>

              <div className="flex flex-wrap gap-2">
                <button type="button" className={ghostButton}>
                  {t('institution.editInstitution')}
                </button>
                <Link to="/inventory" className={`${ghostButton} inline-flex items-center`}>
                  {t('institution.manageProducts')}
                </Link>
              </div>
            </div>
          ) : (
            <div className="mt-6">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <label className="relative min-w-0 flex-1">
                  <span className="sr-only">{t('institutionMock.searchRooms')}</span>
                  <MagnifyingGlassIcon
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8A97AB]"
                    aria-hidden="true"
                  />
                  <input
                    className={`${fieldClass} pl-9`}
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder={t('institutionMock.searchRooms')}
                  />
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex items-center gap-2 text-[13px] font-medium text-[#3D4F6F]">
                    <span>{t('servicePoint.boardFilterLabel')}</span>
                    <select
                      className="h-9 rounded-full border border-[#D7E3F4] bg-white px-3 text-sm text-[#0D1B2A] outline-none focus:border-[#0B57D0] focus:ring-4 focus:ring-[#0B57D0]/15"
                      value={boardFilter === 'all' ? '' : boardFilter}
                      onChange={(event) =>
                        setBoardFilter(
                          event.target.value === '' ? 'all' : Number(event.target.value)
                        )
                      }
                    >
                      <option value="">{t('servicePoint.boardFilterAll')}</option>
                      {MOCK_BOARDS.map((board) => (
                        <option key={board.id} value={board.id}>
                          {board.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex h-9 items-center gap-2 rounded-full bg-[#F4F8FF] px-3 text-[13px] font-medium text-[#3D4F6F]">
                    <input
                      type="checkbox"
                      checked={showArchived}
                      onChange={(event) => setShowArchived(event.target.checked)}
                      className="h-4 w-4 rounded border-[#D7E3F4] text-[#0B57D0]"
                    />
                    {t('servicePoint.includeArchived')}
                  </label>
                </div>
              </div>

              {creating && (
                <form
                  className="mt-4 space-y-3 rounded-[20px] bg-[#F7FAFF] p-4"
                  onSubmit={(event) => {
                    event.preventDefault();
                    addRoom();
                  }}
                >
                  <p className="text-[15px] font-semibold tracking-[-0.01em] text-[#0D1B2A]">
                    {t('servicePoint.createTitle')}
                  </p>
                  <div>
                    <label className="block text-[13px] font-medium text-[#3D4F6F]" htmlFor="mock-room-name">
                      {t('servicePoint.nameLabel')}
                    </label>
                    <input
                      id="mock-room-name"
                      autoFocus
                      className={`${fieldClass} mt-2`}
                      value={newName}
                      onChange={(event) => setNewName(event.target.value)}
                      placeholder={t('servicePoint.namePlaceholder')}
                    />
                  </div>
                  <div>
                    <label className="block text-[13px] font-medium text-[#3D4F6F]" htmlFor="mock-room-board">
                      {t('servicePoint.boardLabel')}
                    </label>
                    <select
                      id="mock-room-board"
                      className={`${fieldClass} mt-2`}
                      value={newBoardId}
                      onChange={(event) => setNewBoardId(Number(event.target.value))}
                    >
                      {MOCK_BOARDS.map((board) => (
                        <option key={board.id} value={board.id}>
                          {board.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex gap-2">
                    <button type="submit" className={primaryButton} disabled={!newName.trim()}>
                      {t('servicePoint.save')}
                    </button>
                    <button type="button" className={ghostButton} onClick={() => setCreating(false)}>
                      {t('servicePoint.cancel')}
                    </button>
                  </div>
                </form>
              )}

              {visibleRooms.length === 0 ? (
                <div className="mt-4 rounded-[28px] border border-dashed border-[#D7E3F4] px-6 py-16 text-center text-[15px] text-[#5C6B80]">
                  {t('rooms.empty')}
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
                            return (
                              <li key={room.id}>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedId(room.id);
                                    setRenaming(false);
                                    setLinkOpen(false);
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
                                      {t('institutionMock.columnCount', {
                                        count: room.columnIds.length,
                                      })}
                                    </span>
                                    {room.archived && (
                                      <span className="rounded-full bg-[#F3F6FB] px-2.5 py-1 font-medium text-[#3D4F6F]">
                                        {t('rooms.archived')}
                                      </span>
                                    )}
                                    <span
                                      className={`rounded-full px-2.5 py-1 font-medium ${syncTone(room.syncStatus)}`}
                                    >
                                      {syncLabel(room.syncStatus)}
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
                      {renaming ? (
                        <form
                          className="space-y-3"
                          onSubmit={(event) => {
                            event.preventDefault();
                            saveRename();
                          }}
                        >
                          <label className="block text-[13px] font-medium text-[#3D4F6F]" htmlFor="mock-rename">
                            {t('servicePoint.nameLabel')}
                          </label>
                          <input
                            id="mock-rename"
                            autoFocus
                            className={fieldClass}
                            value={renameValue}
                            onChange={(event) => setRenameValue(event.target.value)}
                          />
                          <div className="flex gap-2">
                            <button type="submit" className={primaryButton} disabled={!renameValue.trim()}>
                              {t('servicePoint.save')}
                            </button>
                            <button type="button" className={ghostButton} onClick={() => setRenaming(false)}>
                              {t('servicePoint.cancel')}
                            </button>
                          </div>
                        </form>
                      ) : (
                        <>
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                            <div className="min-w-0">
                              <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#0D1B2A]">
                                {selected.name}
                              </h2>
                              <p className="mt-1 text-[13px] text-[#5C6B80]">
                                {selectedBoard?.name}
                                <span className="mx-2 text-[#C5D0E0]">/</span>
                                {selected.isClinical
                                  ? t('institutionMock.clinical')
                                  : t('institutionMock.nonClinical')}
                              </p>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              <span
                                className={`rounded-full px-2.5 py-1 text-[12px] font-medium ${syncTone(selected.syncStatus)}`}
                              >
                                {syncLabel(selected.syncStatus)}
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
                              {t('institutionMock.linkedColumns')}
                            </p>
                            <div className="mt-2">
                              <ColumnChips names={selectedColumns} />
                            </div>
                          </div>

                          {!selected.archived && (
                            <div className="mt-5 flex flex-wrap gap-2">
                              <button
                                type="button"
                                className={ghostButton}
                                onClick={() => {
                                  setLinkDraft([...selected.columnIds]);
                                  setLinkOpen(true);
                                }}
                              >
                                {t('servicePoint.linkColumnsAction')}
                              </button>
                              <button
                                type="button"
                                className={ghostButton}
                                onClick={() => {
                                  setRenameValue(selected.name);
                                  setRenaming(true);
                                }}
                              >
                                {t('servicePoint.renameAction')}
                              </button>
                              <button
                                type="button"
                                onClick={() => setArchiveOpen(true)}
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
            </div>
          )}
        </ContentCard>
      </div>

      {linkOpen && selected && selectedBoard && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#0D1B2A]/40 p-4 sm:items-center"
          role="presentation"
          onClick={() => setLinkOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="mock-link-title"
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-[28px] bg-white p-6 shadow-[0_24px_60px_rgba(13,27,42,0.16)]"
            onClick={(event) => event.stopPropagation()}
          >
            <h2
              id="mock-link-title"
              className="text-xl font-semibold tracking-[-0.02em] text-[#0D1B2A]"
            >
              {t('servicePoint.linkColumnsTitle')}
            </h2>
            <ul className="mt-4 space-y-2">
              {selectedBoard.columns.map((column) => {
                const checked = linkDraft.includes(column.id);
                return (
                  <li key={column.id}>
                    <label className="flex cursor-pointer items-center gap-3 rounded-2xl px-2 py-2 hover:bg-[#F7FAFF]">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setLinkDraft((prev) =>
                            prev.includes(column.id)
                              ? prev.filter((id) => id !== column.id)
                              : [...prev, column.id]
                          )
                        }
                        className="h-4 w-4 rounded border-[#D7E3F4] text-[#0B57D0]"
                      />
                      <span className="min-w-0 truncate text-sm text-[#0D1B2A]" title={column.name}>
                        {column.name}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLinkOpen(false)}
                className="h-11 rounded-full px-4 text-sm font-semibold text-[#3D4F6F] hover:bg-[#F4F8FF]"
              >
                {t('servicePoint.cancel')}
              </button>
              <button
                type="button"
                onClick={saveLinks}
                className="h-11 rounded-full bg-[#0B57D0] px-5 text-sm font-semibold text-white hover:bg-[#0847B0]"
              >
                {t('servicePoint.save')}
              </button>
            </div>
          </div>
        </div>
      )}

      {archiveOpen && selected && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#0D1B2A]/40 p-4 sm:items-center"
          role="presentation"
          onClick={() => setArchiveOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="mock-archive-title"
            className="w-full max-w-md rounded-[28px] bg-white p-6 shadow-[0_24px_60px_rgba(13,27,42,0.16)]"
            onClick={(event) => event.stopPropagation()}
          >
            <h2
              id="mock-archive-title"
              className="text-xl font-semibold tracking-[-0.02em] text-[#0D1B2A]"
            >
              {t('servicePoint.archive_confirm', { name: selected.name })}
            </h2>
            <p className="mt-3 text-sm text-[#5C6B80]">{t('servicePoint.archive_links_note')}</p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setArchiveOpen(false)}
                className="h-11 rounded-full px-4 text-sm font-semibold text-[#3D4F6F] hover:bg-[#F4F8FF]"
              >
                {t('servicePoint.cancel')}
              </button>
              <button
                type="button"
                onClick={confirmArchive}
                className="h-11 rounded-full bg-[#0B57D0] px-5 text-sm font-semibold text-white hover:bg-[#0847B0]"
              >
                {t('servicePoint.archiveAction')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default InstitutionMock;
