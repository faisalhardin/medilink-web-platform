import { SortableContext, useSortable } from "@dnd-kit/sortable";
import TrashIcon from "assets/icons/TrashIcon";
import { Id } from "../types";
import { CSS } from "@dnd-kit/utilities";
import { useCallback, useEffect, useMemo, useState } from "react";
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
        className="
      bg-primary-1
      opacity-40
      border-2
      border-pink-500
      w-[300px]
      h-[500px]
      max-h-[500px]
      rounded-md
      flex
      flex-col
      "
      ></div>
    );
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="
      bg-white
      w-[300px]
      h-[500px]
      max-h-[500px]
      rounded-xl
      flex
      flex-col
      shadow-lg
      border
      border-gray-200
      hover:shadow-xl
      transition-all
      duration-300
      "
    >
      {/* Column title */}
      <div
        {...attributes}
        {...listeners}
        
        className="
        bg-gradient-to-r
        from-blue-500
        to-blue-600
        text-white
        text-md
        h-[60px]
        cursor-grab
        rounded-t-xl
        p-4
        font-semibold
        flex
        items-center
        justify-between
        hover:from-blue-600
        hover:to-blue-700
        transition-all
        duration-200
        shadow-md
        "
      >
        <div className="flex gap-3 items-center">
          <div
            className="
        flex
        justify-center
        items-center
        bg-white
        bg-opacity-20
        px-3
        py-1
        text-sm
        font-bold
        rounded-full
        min-w-[24px]
        h-6
        "
          >
            {tasks.length}
          </div>
          {!editMode && (
            <span  onClick={() => {
              setEditMode(true);
            }} className="w-full text-white font-semibold text-sm sm:text-base lg:text-lg truncate">
              {column.name}
            </span>
          )}
          {editMode && (
            <input
              className="bg-white bg-opacity-20 text-white placeholder-white placeholder-opacity-70 focus:bg-white focus:text-gray-900 focus:placeholder-gray-500 border border-white border-opacity-30 focus:border-white rounded-lg outline-none px-3 py-1 text-xs sm:text-sm font-semibold transition-all duration-200"
              value={editValue}
              onChange={(e) => setEditValue(e.target.value)}
              autoFocus
              placeholder="Enter column name..."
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

      {linkedRooms.length > 0 && (
        <div className="flex flex-wrap gap-1 bg-blue-50/80 px-3 py-1.5">
          {linkedRooms.map((room) => (
            <LinkedRoomChip key={room.id} name={room.name} />
          ))}
        </div>
      )}

      {/* Column task container */}
      <div className="flex flex-grow flex-col gap-3 p-4 overflow-x-hidden overflow-y-auto bg-gray-50">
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
        <div
          onClick={() => {
            createTask(column.id);
          }}
          className="
          flex 
          gap-3 
          items-center 
          justify-center
          border-2 
          border-dashed 
          border-gray-300 
          rounded-lg 
          p-4 
          m-4
          hover:border-blue-400 
          hover:bg-blue-50 
          hover:text-blue-600 
          active:bg-blue-100 
          cursor-pointer
          transition-all
          duration-200
          group
          "
        >
          <PlusIcon />
          <span className="font-medium text-xs sm:text-sm">Add task</span>
        </div>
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

function LinkedRoomChip({ name }: { name: string }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <button
      type="button"
      title={name}
      aria-label={name}
      onClick={(event) => {
        event.stopPropagation();
        setExpanded((prev) => !prev);
      }}
      onFocus={() => setExpanded(true)}
      onBlur={() => setExpanded(false)}
      className={`rounded bg-white/90 px-1.5 py-0.5 text-xs text-blue-800 outline-none ring-blue-400 focus-visible:ring-2 ${
        expanded
          ? "max-w-full break-words whitespace-normal"
          : "shrink-0 max-w-[7rem] truncate whitespace-nowrap"
      }`}
    >
      {name}
    </button>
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
          title="List actions"
          aria-label="List actions"
          onClick={(e) => {
            e.stopPropagation();
          }}
          onPointerDown={(e) => {
            e.stopPropagation();
          }}
          className="
            inline-flex
            items-center
            justify-center
            text-white
            text-opacity-70
            hover:text-white
            hover:bg-white
            hover:bg-opacity-20
            rounded-lg
            px-2
            py-1
            text-lg
            leading-none
            transition-all
            duration-200
            hover:scale-105
            active:scale-95
            z-5
          "
        >
          ⋯
        </MenuButton>
      </div>

      <MenuItems
        transition
        className="absolute right-0 z-30 mt-2 w-48 origin-top-right rounded-lg bg-white ring-1 shadow-lg ring-black/5 transition focus:outline-hidden data-closed:scale-95 data-closed:transform data-closed:opacity-0 data-enter:duration-100 data-enter:ease-out data-leave:duration-75 data-leave:ease-in"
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
                className="block w-full px-4 py-2 text-left text-xs sm:text-sm font-normal text-gray-700 data-focus:bg-gray-50 data-focus:outline-hidden hover:bg-gray-50"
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
              className="block w-full px-4 py-2 text-left text-xs sm:text-sm font-normal text-red-600 data-focus:bg-red-50 data-focus:text-red-700 data-focus:outline-hidden hover:bg-red-50 hover:text-red-700 transition-colors duration-200"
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
