import TrashIcon from "assets/icons/TrashIcon";
import { Id } from "../types";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { PatientVisitTask } from "@models/journey";
import { Menu, MenuButton, MenuItem, MenuItems } from '@headlessui/react'
import { ChevronDownIcon } from '@heroicons/react/20/solid'
import { ModalLink } from "./ModalLink";
import { formatDateTimeHHmm } from "@utils/common";
import {
  visitSatuSehatStatusKey,
  visitSatuSehatStatusLabel,
} from "@utils/visitSatuSehatStatus";
import { visitDetailPath } from "@utils/visitPaths";
import { t } from "i18next";
import GenderBadge from "@components/GenderBadge";

interface Props {
  task: PatientVisitTask;
  deleteTask: (id: Id) => void;
  updateTask: (id: Id, content: string) => void;
  roomClearedFlash?: boolean;
}

function TaskCard({ task, deleteTask, roomClearedFlash }: Props) {
  const {
    setNodeRef,
    attributes,
    listeners,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: task.id,
    data: {
      type: "Task",
      task,
    },
    disabled: false,
  });

  const style = {
    transition,
    transform: CSS.Transform.toString(transform),
  };

  const visitPath = visitDetailPath(task.visit_serial_number);
  const timeLabel = task.create_time ? formatDateTimeHHmm(task.create_time) : '';
  const roomLabel = roomClearedFlash
    ? t('servicePoint.room_cleared')
    : task.service_point_name;
  const satuSehatKey = visitSatuSehatStatusKey(task.encounter_sync_status);

  if (isDragging) {
    return (
      <div
        ref={setNodeRef}
        style={style}
        className="
        relative
        flex
        shrink-0
        min-h-[72px]
        cursor-grab
        items-center
        rounded-[12px]
        border-2
        border-[#0B57D0]
        bg-white
        p-3
        text-left
        opacity-40
        shadow-lg
        max-sm:min-h-[40px]
        "
      />
    );
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className="
      group
      relative
      min-w-0
      shrink-0
      cursor-grab
      rounded-[12px]
      border
      border-[#E6EEF8]
      bg-white
      p-3
      text-left
      shadow-sm
      transition-all
      duration-200
      hover:border-[#D7E3F4]
      hover:shadow-md
      max-sm:grid
      max-sm:grid-cols-[auto_minmax(0,1fr)_auto]
      max-sm:items-center
      max-sm:gap-x-2
      max-sm:gap-y-1
      max-sm:rounded-[10px]
      max-sm:p-2
      sm:flex
      sm:min-h-[108px]
      sm:flex-col
      "
    >
      {/* ModalLink covering the entire card */}
      {visitPath && (
        <ModalLink to={visitPath} className="absolute inset-0 z-10">
          <div className="h-full w-full"></div>
        </ModalLink>
      )}

      <div className="relative mb-2 flex w-full items-start justify-between max-sm:contents">
        {task.visit_serial_number != null && (
          <div className="rounded-full bg-[#E8F1FF] px-2 py-0.5 text-xs font-semibold text-[#0B57D0] max-sm:row-span-2 max-sm:self-start">
            #{task.visit_serial_number}
          </div>
        )}
        <div className="relative z-20 ml-auto max-sm:col-start-3 max-sm:row-start-2 max-sm:justify-self-end">
          <TaskCardDropDown taskId={task.id} visitPath={visitPath} deleteTask={deleteTask} />
        </div>
      </div>

      <div className="relative w-full min-w-0 flex-1 max-sm:contents">
        <p className="flex min-w-0 items-center gap-1 text-sm font-semibold leading-tight text-[#0D1B2A] max-sm:col-start-2 max-sm:row-start-1">
          <GenderBadge sex={task.sex} />
          <span className="min-w-0 truncate sm:whitespace-normal">{task.patient_name}</span>
        </p>
        <p className="mt-1 text-xs tabular-nums text-[#8A97AB] max-sm:col-start-3 max-sm:row-start-1 max-sm:mt-0 max-sm:justify-self-end">
          {timeLabel}
        </p>
        {(roomClearedFlash || task.service_point_name) && (
          <p
            title={roomLabel || undefined}
            className={`mt-2 inline-flex min-w-0 max-w-full overflow-hidden rounded-full px-2 py-0.5 text-xs font-semibold max-sm:col-start-2 max-sm:row-start-2 max-sm:mt-0 max-sm:justify-self-start ${
              roomClearedFlash
                ? 'bg-[#F3F6FB] text-[#3D4F6F]'
                : 'bg-[#E8F1FF] text-[#0B57D0]'
            }`}
          >
            <span className="min-w-0 truncate">{roomLabel}</span>
          </p>
        )}
        {satuSehatKey ? (
          <p className="mt-1 text-[12px] text-[#9B2C2C] max-sm:col-span-3">
            {visitSatuSehatStatusLabel(task.encounter_sync_status, t)}
          </p>
        ) : null}
      </div>
    </div>
  );
}

export default TaskCard;


interface TaskCardDropDownProps {
  taskId: Id;
  /** Null when the visit has no serial, so there is no page to open. */
  visitPath: string | null;
  deleteTask: (id: Id) => void;
}

const TaskCardDropDown = ({ taskId, visitPath, deleteTask }: TaskCardDropDownProps) => {
  return (
    <Menu as="div" className="relative inline-block text-left">
      <div>
        <MenuButton
          className="
          inline-flex
          w-full
          justify-center
          gap-x-1
          rounded-lg
          bg-[#F4F8FF]
          px-2
          py-1
          text-xs
          font-medium
          text-[#3D4F6F]
          transition-all
          duration-200
          hover:bg-[#E8F1FF]
          hover:text-[#0B57D0]
          focus-visible:ring-4
          focus-visible:ring-[#0B57D0]/20
          group-hover:bg-[#E8F1FF]
          group-hover:text-[#0B57D0]
        ">
          ⋯
          <ChevronDownIcon aria-hidden="true" className="-mr-1 size-3 text-[#8A97AB]" />
        </MenuButton>
      </div>

      <MenuItems
        transition
        className="absolute right-0 z-30 mt-2 w-48 origin-top-right rounded-lg bg-white shadow-lg ring-1 ring-black/5 transition focus:outline-hidden data-closed:scale-95 data-closed:transform data-closed:opacity-0 data-enter:duration-100 data-enter:ease-out data-leave:duration-75 data-leave:ease-in"
      >
        <div className="py-1">
          {visitPath && (
            <>
              <MenuItem>
                <div className="block px-4 py-2 text-xs text-[#3D4F6F] hover:bg-[#E8F1FF] hover:text-[#0B57D0] data-focus:bg-[#F7FAFF] data-focus:text-[#0D1B2A] data-focus:outline-hidden sm:text-sm">
                  <ModalLink to={visitPath} className="block w-full">
                    {t('patient.editVisit')}
                  </ModalLink>
                </div>
              </MenuItem>
              <div className="my-1 border-t border-[#E6EEF8]"></div>
            </>
          )}
          <MenuItem>
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                deleteTask(taskId);
              }}
              className="block w-full px-4 py-2 text-left text-xs font-normal text-[#9B2C2C] transition-colors duration-200 hover:bg-[#FDECEC] hover:text-[#9B2C2C] data-focus:bg-[#FDECEC] data-focus:text-[#9B2C2C] data-focus:outline-hidden sm:text-sm"
            >
              <div className="flex items-center gap-2">
                <TrashIcon />
                {t('patient.archiveVisit')}
              </div>
            </button>
          </MenuItem>
        </div>
      </MenuItems>
    </Menu>
  );
};
