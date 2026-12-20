import { SortableContext, useSortable } from "@dnd-kit/sortable";
import TrashIcon from "assets/icons/TrashIcon";
import { Id } from "../types";
import { CSS } from "@dnd-kit/utilities";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import PlusIcon from "assets/icons/PlusIcon";
import TaskCard from "./TaskCard";
import { JourneyPoint, PatientVisitTask } from "@models/journey";
import { Menu, MenuButton, MenuItem, MenuItems } from "@headlessui/react";
import { t } from "i18next";
import { getStorageUser } from "@utils/storage";
import { canManageRooms } from "@utils/permissions";
import {
  notifyRoomLinksChanged,
  subscribeRoomLinksChanged,
} from "@utils/journeyPointRoomsCache";
import {
  classifyLinkSaveError,
  fetchJourneyPointRoomsForEditor,
  linkEditorCanSave,
  linkEditorOpenFromFetch,
} from "@utils/roomManageView";
import {
  getJourneyPointRooms,
  listServicePoints,
  putJourneyPointRooms,
} from "@requests/servicePoint";
import LinkSetDialog, { type LinkSetOption } from "@components/LinkSetDialog";
import { fitRoomPillStyles } from "@utils/fitRoomPills";

interface Props {
  column: JourneyPoint;
  deleteColumn: (id: Id) => void;
  updateColumn: (id: Id, name: string) => void;

  createTask: (columnId: Id) => void;
  updateTask: (id: Id, content: string) => void;
  deleteTask: (id: Id) => void;
  tasks: PatientVisitTask[];
  roomClearedVisitIds?: ReadonlySet<number>;
}

type RoomsLinkDialog =
  | { phase: "closed" }
  | {
      phase: "open";
      options: LinkSetOption[];
      selected: number[];
      submitting: boolean;
      loadFailed: boolean;
      error: "cross_board" | "load_failed" | "generic" | null;
    };

const columnShell =
  "flex h-full min-h-0 w-[var(--col-w,280px)] min-w-[var(--col-w,280px)] max-w-[var(--col-w,280px)] shrink-0 snap-start flex-col overflow-hidden rounded-[20px] border border-[#D7E3F4] bg-white shadow-[0_8px_24px_rgba(13,27,42,0.06)]";

function ColumnContainer({
  column,
  deleteColumn,
  updateColumn,
  createTask,
  tasks,
  deleteTask,
  updateTask,
  roomClearedVisitIds,
}: Props) {
  const [editMode, setEditMode] = useState(false);
  const [editValue, setEditValue] = useState(column.name);
  const [linkedRooms, setLinkedRooms] = useState<{ id: number; name: string }[]>([]);
  const [roomsLink, setRoomsLink] = useState<RoomsLinkDialog>({ phase: "closed" });
  const pointShortId = String(column.id);
  const canLoadLinks =
    typeof column.id === "string" || (typeof column.id === "number" && column.id > 0);

  // Reset editValue when column name changes
  useEffect(() => {
    setEditValue(column.name);
  }, [column.name]);

  const refreshLinkedRooms = useCallback(async () => {
    if (!canLoadLinks) {
      setLinkedRooms([]);
      return;
    }
    try {
      const result = await getJourneyPointRooms(pointShortId);
      setLinkedRooms(result.items.map((item) => ({ id: item.id, name: item.name })));
    } catch {
      setLinkedRooms([]);
    }
  }, [canLoadLinks, pointShortId]);

  useEffect(() => {
    void refreshLinkedRooms();
  }, [refreshLinkedRooms]);

  useEffect(
    () =>
      subscribeRoomLinksChanged(() => {
        void refreshLinkedRooms();
      }),
    [refreshLinkedRooms]
  );

  const openRoomsLink = async () => {
    if (!canLoadLinks) return;
    let loaded: {
      options: LinkSetOption[];
      selected: number[];
    } | null = null;
    try {
      const [rooms, linked] = await Promise.all([
        listServicePoints({ board_id: column.board_id }),
        fetchJourneyPointRoomsForEditor(pointShortId, getJourneyPointRooms),
      ]);
      loaded = {
        options: rooms
          .filter((room) => !room.archived)
          .map((room) => ({ id: room.id, label: room.name })),
        selected: linked.items.map((item) => item.id),
      };
    } catch {
      loaded = null;
    }
    const open = linkEditorOpenFromFetch(loaded);
    if (open.status === "load_failed") {
      setRoomsLink({
        phase: "open",
        options: [],
        selected: [],
        submitting: false,
        loadFailed: true,
        error: "load_failed",
      });
      return;
    }
    setRoomsLink({
      phase: "open",
      options: open.options,
      selected: open.selected.map(Number),
      submitting: false,
      loadFailed: false,
      error: null,
    });
  };

  const closeRoomsLink = () => {
    setRoomsLink((prev) =>
      prev.phase === "open" && prev.submitting ? prev : { phase: "closed" }
    );
  };

  const saveRoomsLink = async (selected: Array<string | number>) => {
    if (roomsLink.phase !== "open" || roomsLink.loadFailed) return;
    const service_point_ids = selected.map(Number);
    setRoomsLink({ ...roomsLink, submitting: true, error: null });
    try {
      await putJourneyPointRooms(pointShortId, service_point_ids);
      setRoomsLink({ phase: "closed" });
      // Subscriber refreshes chips; do not call refreshLinkedRooms again.
      notifyRoomLinksChanged(pointShortId);
    } catch (error) {
      const kind = classifyLinkSaveError(error);
      setRoomsLink((prev) =>
        prev.phase === "open"
          ? {
              ...prev,
              submitting: false,
              error: kind === "access_lost" ? "generic" : kind,
            }
          : prev
      );
    }
  };
  
  const tasksIds = useMemo(() => {
    return tasks.map((task) => task.id);
  }, [tasks]);

  const {
    setNodeRef,
    attributes,
    listeners,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: column.id, // changing this to position smoothens columns swap transition
    data: {
      type: "Column",
      column,
    },
    disabled: editMode || (typeof column.id === "number" && column.id <= 0),
  });

  const style = {
    transition,
    transform: CSS.Transform.toString(transform),
  };

  if (isDragging) {

    if (typeof column.id === "number" &&  column.id < 0) {
      return;
    }
    return (
      <div
        ref={setNodeRef}
        style={style}
        className={`${columnShell} border-2 border-pink-500 bg-[#0B57D0] opacity-40`}
      ></div>
    );
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={columnShell}
    >
      {/* Column title */}
      <div className="relative z-10 flex shrink-0 flex-col gap-1.5 overflow-visible bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] px-2.5 py-2 font-semibold text-white">
        <div
          {...attributes}
          {...listeners}
          className="flex cursor-grab items-center justify-between gap-2"
        >
          <div className="flex min-w-0 items-center gap-2">
            <div className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-full bg-white/20 px-2 text-[13px] font-bold">
              {tasks.length}
            </div>
            {!editMode && (
              <span onClick={() => {
                setEditMode(true);
              }} className="min-w-0 truncate text-sm font-semibold text-white">
                {column.name}
              </span>
            )}
            {editMode && (
              <input
                className="rounded-lg border border-white/30 bg-white/20 px-3 py-1 text-xs font-semibold text-white outline-none transition-all duration-200 placeholder:text-white/70 focus:border-white focus:bg-white focus:text-[#0D1B2A] focus:placeholder:text-[#8A97AB] sm:text-sm"
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                autoFocus
                placeholder={t("journey.enterColumnName")}
                onBlur={() => {
                  setEditMode(false);
                  if (editValue !== column.name) {
                    updateColumn(column.id, editValue);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key !== "Enter") return;
                  setEditMode(false);
                  if (editValue !== column.name) {
                    updateColumn(column.id, editValue);
                  }
                }}
              />
            )}
          </div>
          <ColumnActionsMenu
            columnId={column.id}
            deleteColumn={deleteColumn}
            onLinkRooms={() => void openRoomsLink()}
          />
        </div>
        <ColumnRoomPills rooms={linkedRooms} />
      </div>

      {/* Column task container */}
      <div className="flex min-h-0 flex-grow flex-col gap-2.5 overflow-x-hidden overflow-y-auto bg-[#F7FAFF] p-3">
          <SortableContext items={tasksIds} >
            {tasks
              .sort((a: PatientVisitTask, b: PatientVisitTask) => {
                return a.column_update_time - b.column_update_time
              })
              .map((task) =>
              (<TaskCard
                key={task.id}
                task={task}
                deleteTask={deleteTask}
                updateTask={updateTask}
                roomClearedFlash={
                  typeof task.id === 'number' && roomClearedVisitIds?.has(task.id)
                }
              />)
              )}
          </SortableContext>
      </div>
      {column.is_owned && (
        <button
          type="button"
          onClick={() => {
            createTask(column.id);
          }}
          className="mx-3 mb-3 flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-[10px] border-2 border-dashed border-[#D7E3F4] bg-white px-2.5 py-2 text-[13px] font-medium text-[#3D4F6F] transition-all duration-200 hover:border-[#0B57D0] hover:bg-[#E8F1FF] hover:text-[#0B57D0] focus-visible:ring-4 focus-visible:ring-[#0B57D0]/20"
        >
          <PlusIcon />
          <span>{t("journey.addTask")}</span>
        </button>
      )}

      <LinkSetDialog
        open={roomsLink.phase === "open"}
        title={t("servicePoint.linkRoomsTitle")}
        options={roomsLink.phase === "open" ? roomsLink.options : []}
        initialSelected={roomsLink.phase === "open" ? roomsLink.selected : []}
        submitting={roomsLink.phase === "open" ? roomsLink.submitting : false}
        saveDisabled={
          roomsLink.phase === "open" &&
          !linkEditorCanSave(
            roomsLink.loadFailed
              ? { status: "load_failed" }
              : {
                  status: "ready",
                  options: roomsLink.options,
                  selected: roomsLink.selected,
                },
            roomsLink.submitting
          )
        }
        error={
          roomsLink.phase !== "open" || roomsLink.error == null
            ? null
            : roomsLink.error === "cross_board"
              ? t("servicePoint.errors.cross_board")
              : roomsLink.error === "load_failed"
                ? t("servicePoint.linkLoadFailed")
                : t("servicePoint.linkSaveFailed")
        }
        onClose={closeRoomsLink}
        onSave={(selected) => void saveRoomsLink(selected)}
      />
    </div>
  );
}

function ColumnRoomPills({ rooms }: { rooms: { id: number; name: string }[] }) {
  const rowRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  useLayoutEffect(() => {
    const row = rowRef.current;
    if (!row) return;

    const apply = () => {
      const pills = [...row.querySelectorAll<HTMLButtonElement>("[data-room-pill]")];
      pills.forEach((pill) => {
        pill.style.flex = "0 0 auto";
        pill.style.maxWidth = "none";
      });
      const styles = fitRoomPillStyles(
        pills.map((pill) => Math.ceil(pill.getBoundingClientRect().width)),
        row.clientWidth,
      );
      pills.forEach((pill, i) => {
        const fit = styles[i];
        if (!fit) return;
        pill.style.flex = fit.flex;
        pill.style.maxWidth = fit.maxWidth;
      });
    };

    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(row);
    return () => observer.disconnect();
  }, [rooms]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!rowRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  return (
    <div ref={rowRef} className="relative flex h-7 min-w-0 items-center gap-1.5">
      {rooms.map((room) => (
        <button
          key={room.id}
          type="button"
          data-room-pill=""
          title={room.name}
          aria-label={room.name}
          aria-expanded={open}
          onClick={(event) => {
            event.stopPropagation();
            setOpen((prev) => !prev);
          }}
          onPointerDown={(event) => {
            event.stopPropagation();
          }}
          className="h-7 min-w-0 overflow-hidden text-ellipsis whitespace-nowrap rounded-full bg-white/15 px-2.5 text-xs font-semibold text-white outline-none focus-visible:ring-2 focus-visible:ring-white/80"
        >
          {room.name}
        </button>
      ))}
      {open && rooms.length > 0 ? (
        <div
          role="dialog"
          aria-label={t("journey.linkedRooms")}
          className="absolute left-0 right-0 top-[calc(100%-4px)] z-20 flex flex-col gap-1 rounded-xl bg-[#1D4ED8] p-2 shadow-[0_10px_24px_rgba(13,27,42,0.2)]"
        >
          {rooms.map((room) => (
            <span
              key={room.id}
              className="rounded-lg bg-white/15 px-2 py-1.5 text-xs font-semibold [overflow-wrap:anywhere]"
            >
              {room.name}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

interface ColumnActionsMenuProps {
  columnId: Id;
  deleteColumn: (id: Id) => void;
  onLinkRooms: () => void;
}

const ColumnActionsMenu = ({
  columnId,
  deleteColumn,
  onLinkRooms,
}: ColumnActionsMenuProps) => {
  const canLinkRooms = canManageRooms(getStorageUser());

  return (
    <Menu as="div" className="relative inline-block text-left">
      <div>
        <MenuButton
          title={t("journey.listActions")}
          aria-label={t("journey.listActions")}
          onClick={(e) => {
            e.stopPropagation();
          }}
          onPointerDown={(e) => {
            e.stopPropagation();
          }}
          className="
            z-5
            inline-flex
            items-center
            justify-center
            rounded-lg
            px-2
            py-1
            text-lg
            leading-none
            text-white
            text-opacity-70
            transition-all
            duration-200
            hover:bg-white
            hover:bg-opacity-20
            hover:text-white
            focus-visible:ring-2
            focus-visible:ring-white/80
          "
        >
          ⋯
        </MenuButton>
      </div>

      <MenuItems
        transition
        className="absolute right-0 z-30 mt-2 w-48 origin-top-right rounded-lg bg-white shadow-lg ring-1 ring-black/5 transition focus:outline-hidden data-closed:scale-95 data-closed:transform data-closed:opacity-0 data-enter:duration-100 data-enter:ease-out data-leave:duration-75 data-leave:ease-in"
      >
        <div className="py-1">
          {canLinkRooms && (
            <MenuItem>
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onLinkRooms();
                }}
                className="block w-full px-4 py-2 text-left text-xs font-normal text-[#3D4F6F] hover:bg-[#F7FAFF] data-focus:bg-[#F7FAFF] data-focus:outline-hidden sm:text-sm"
              >
                {t("journey.linkRooms")}
              </button>
            </MenuItem>
          )}
          <MenuItem>
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                deleteColumn(columnId);
              }}
              className="block w-full px-4 py-2 text-left text-xs font-normal text-[#9B2C2C] transition-colors duration-200 hover:bg-[#FDECEC] hover:text-[#9B2C2C] data-focus:bg-[#FDECEC] data-focus:text-[#9B2C2C] data-focus:outline-hidden sm:text-sm"
            >
              <div className="flex items-center gap-2">
                <TrashIcon />
                {t("journey.removeColumn")}
              </div>
            </button>
          </MenuItem>
        </div>
      </MenuItems>
    </Menu>
  );
};

export default ColumnContainer;
