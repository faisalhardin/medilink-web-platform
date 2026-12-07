import PlusIcon from "assets/icons/PlusIcon";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Id } from "../types";
import { CreateJourneyPointRequest, JourneyPoint, PatientVisitTask } from "@models/journey";
import ColumnContainer from "./ColumnContainer";
import { GetPatientVisitParam, PatientVisit } from "@models/patient";
import lodash from 'lodash';
import {
  DndContext,
  DragEndEvent,
  DragOverEvent,
  DragOverlay,
  DragStartEvent,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { SortableContext, arrayMove } from "@dnd-kit/sortable";
import { createPortal } from "react-dom";
import TaskCard from "./TaskCard";
import { ArchiveJourneyPoint, CreateJourneyPoint, GetJourneyPoints, RenameJourneyPoint, UpdateJourneyPoint } from "@requests/journey";
import { ArchiveVisit, ListVisitsByParams } from "@requests/patient";
import { useParams } from "react-router-dom";
import { useModal } from "context/ModalContext";
import React from "react";
import VisitFormComponent from "./VisitForm";
import FilterBar, { FilterPresetToday } from "./FilterBar";
import { formatDateTimeForAPI, formatDateTimeWithOffset } from "@utils/common";
import { PATIENT_VISIT_UPDATED_EVENT } from "@utils/visitEvents";
import { showErrorToast } from "@utils/toast";
import { VisitRoomPickerModal } from "./VisitRoomPickerModal";
import {
  createDragRoomPickerController,
  type DragRoomPickerRequest,
} from "@utils/dragRoomPicker";
import {
  runVisitRoomMove,
  visitHadRoom,
} from "@utils/visitRoomMove";
import { useTranslation } from "react-i18next";

// Function to map PatientVisit to PatientVisitTask
function mapPatientVisitsToTasks(visits: PatientVisit[]): PatientVisitTask[] {
  return visits.map((visit) => {


    const columnId = visit.journey_point_id;
    const patientVisitTask: PatientVisitTask = {
      id: visit.id,
      notes: visit.notes,
      status: visit.status,
      encounter_sync_status: visit.encounter_sync_status,
      create_time: visit.create_time,
      update_time: visit.update_time,
      patient_name: visit.name,
      service_point_name: visit.service_point_name,
      service_point_id: visit.service_point_id,
      sex: visit.sex,
      columnId: columnId,
      column_update_time: visit.column_update_time,
    };

    if (columnId === undefined || columnId === null) {
      patientVisitTask.columnId = '';
    }

    return patientVisitTask;
  }).sort((a, b) => {
    return a.column_update_time - b.column_update_time
  });
}



function KanbanBoard() {
  const { t } = useTranslation();
  const { boardID } = useParams<{ boardID: string }>();
  const [queryParams, setQueryParams] = useState<GetPatientVisitParam>({
    journey_board_id: boardID,
    from_time: formatDateTimeWithOffset(FilterPresetToday.startDate()),
    to_time: formatDateTimeWithOffset(FilterPresetToday.endDate()),
    limit: 1000,
    offset: 0,
  } as GetPatientVisitParam);

  const { openModal } = useModal();

  const [columns, setColumns] = useState<JourneyPoint[]>([]);
  const [tasks, setTasks] = useState<PatientVisitTask[]>([]);
  const [isShowAddColumnPanel, setShowAddColumnPanel] = useState(false);
  const [newColumnName, setNewColumnName] = useState('');
  const [isCreatingColumn, setIsCreatingColumn] = useState(false);
  const [createColumnError, setCreateColumnError] = useState<string | null>(null);
  const [dragPickerStep, setDragPickerStep] = useState<DragRoomPickerRequest | null>(null);
  const [dragPickerSubmitting, setDragPickerSubmitting] = useState(false);
  const dragPickerRef = useRef(createDragRoomPickerController());

  const queryParamsRef = useRef(queryParams);
  queryParamsRef.current = queryParams;

  const fetchVisitsData = useCallback(async () => {
    try {
      const patientVisits = await ListVisitsByParams(queryParamsRef.current);
      setTasks(mapPatientVisitsToTasks(patientVisits));
    } catch (error) {
      console.error("Error fetching data:", error);
    }
  }, []);

  useEffect(() => {
    const fetchData = async () => {
      try {

        if (typeof boardID !== 'string') {
          throw new Error('Invalid board ID');
        }

        const boardIDNumber = Number(boardID);
        if (isNaN(boardIDNumber)) {
          throw new Error('Invalid board ID');
        }

        // First API call
        const journeyPoints = await GetJourneyPoints(boardIDNumber);
        setColumns((journeyPoints || []).sort((a, b) => {
          return a.position - b.position;
        }));

      } catch (error) {
        console.error("Error fetching data:", error);
      }
    };
    fetchData();
  }, [boardID]);

  useEffect(() => {
    void fetchVisitsData();
  }, [queryParams, fetchVisitsData]);

  useEffect(() => {
    const handler = () => {
      void fetchVisitsData();
    };
    window.addEventListener(PATIENT_VISIT_UPDATED_EVENT, handler);
    return () => {
      window.removeEventListener(PATIENT_VISIT_UPDATED_EVENT, handler);
    };
  }, [fetchVisitsData]);

  const onFilterChange = (filter: Record<string, any>) => {
    const updatedParams: GetPatientVisitParam = {
      ...queryParams,
      journey_board_id: queryParams.journey_board_id,

      from_time: formatDateTimeForAPI(filter.timeRange?.startDate || queryParams.from_time || ''),
      to_time: formatDateTimeForAPI(filter.timeRange?.endDate || queryParams.to_time || ''),
    };
    setQueryParams(updatedParams);

  };

  const columnsId = useMemo(() => columns.map((col) => col.id), [columns]); // TODO: changes cause it to have unresponsive draging effect

  const [activeColumn, setActiveColumn] = useState<JourneyPoint | null>(null);

  const [activeTask, setActiveTask] = useState<PatientVisitTask | null>(null);

  const [previousTasks, setPreviousTasks] = useState<PatientVisitTask[] | null>(null);
  const [roomClearedVisitIds, setRoomClearedVisitIds] = useState<ReadonlySet<number>>(
    () => new Set()
  );
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 20,
      },
    })
  );

  const flashRoomCleared = useCallback((visitId: number) => {
    setRoomClearedVisitIds((prev) => new Set(prev).add(visitId));
    window.setTimeout(() => {
      setRoomClearedVisitIds((prev) => {
        const next = new Set(prev);
        next.delete(visitId);
        return next;
      });
    }, 4000);
  }, []);

  const settleDragPicker = useCallback(() => {
    dragPickerRef.current.settle();
    setDragPickerStep(null);
    setDragPickerSubmitting(false);
  }, []);

  const openDragRoomPicker = useCallback((request: DragRoomPickerRequest) => {
    // Single picker in state (same idea as Move modal pickerStep) — refresh
    // replaces rooms/hint; never stacks a second ModalContext entry.
    dragPickerRef.current.open(request);
    setDragPickerStep(request);
  }, []);

  return (
    <div className="m-auto gap-2 flex flex-col min-h-screen w-full items-center overflow-x-auto overflow-y-hidden p-6">
      <div className="w-full">
        <FilterBar onFiltersChange={onFilterChange} defaultFilters={FilterPresetToday} />
      </div>
      {dragPickerStep ? (
        <VisitRoomPickerModal
          rooms={dragPickerStep.rooms}
          hint={dragPickerStep.hint}
          submitting={dragPickerSubmitting}
          onCancel={() => {
            if (dragPickerRef.current.cancel()) {
              setDragPickerStep(null);
              setDragPickerSubmitting(false);
            }
          }}
          onConfirm={async (servicePointId) => {
            setDragPickerSubmitting(true);
            try {
              await dragPickerRef.current.confirm(servicePointId);
            } finally {
              setDragPickerSubmitting(false);
            }
          }}
        />
      ) : null}
      <div
        className="
        flex
        w-full
        items-center
        overflow-x-auto
        overflow-y-hidden
        
    "
      >
        <DndContext
          sensors={sensors}
          onDragStart={onDragStart}
          onDragEnd={onDragEnd}
          onDragOver={onDragOver}
        >
          <div className="m-auto flex gap-4">
            <div className="flex gap-4">
              <SortableContext items={columnsId}>
                {columns
                  .sort((a, b) => (
                    a.position - b.position
                  ))
                  .map((col) => {
                    return (
                      <ColumnContainer
                        key={col.id}
                        column={col}
                        deleteColumn={deleteColumn}
                        updateColumn={updateColumn}
                        createTask={createTask}
                        deleteTask={deleteTask}
                        updateTask={updateTask}
                        tasks={tasks.filter((task) => task.columnId === col.id)}
                        roomClearedVisitIds={roomClearedVisitIds}
                      />
                    )
                  })}
              </SortableContext>
            </div>
            {isShowAddColumnPanel ? (
              <div className="
              h-[120px]
              w-[300px]
              min-w-[300px]
              bg-white
              border-2
              border-blue-300
              rounded-lg
              p-4
              shadow-lg
              flex
              flex-col
              gap-3
            ">
                <input
                  type="text"
                  value={newColumnName}
                  onChange={(e) => setNewColumnName(e.target.value)}
                  placeholder="Enter column name..."
                  className="
                  w-full
                  px-3
                  py-2
                  border
                  border-gray-300
                  rounded-lg
                  focus:outline-none
                  focus:ring-2
                  focus:ring-blue-500
                  focus:border-transparent
                "
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      createNewColumn();
                    } else if (e.key === 'Escape') {
                      cancelAddColumn();
                    }
                  }}
                />

                {createColumnError && (
                  <div className="text-red-600 text-xs sm:text-sm">
                    {createColumnError}
                  </div>
                )}

                <div className="flex gap-2">
                  <button
                    onClick={createNewColumn}
                    disabled={isCreatingColumn || !newColumnName.trim()}
                    className="
                    flex-1
                    bg-blue-500
                    text-white
                    px-4
                    py-2
                    rounded-lg
                    hover:bg-blue-600
                    disabled:bg-gray-300
                    disabled:cursor-not-allowed
                    transition-colors
                    duration-200
                    flex
                    items-center
                    justify-center
                    gap-2
                  "
                  >
                    {isCreatingColumn ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                        Creating...
                      </>
                    ) : (
                      <>
                        <PlusIcon />
                        Add Column
                      </>
                    )}
                  </button>

                  <button
                    onClick={cancelAddColumn}
                    disabled={isCreatingColumn}
                    className="
                    px-4
                    py-2
                    border
                    border-gray-300
                    text-gray-700
                    rounded-lg
                    hover:bg-gray-50
                    disabled:opacity-50
                    disabled:cursor-not-allowed
                    transition-colors
                    duration-200
                  "
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button
                onClick={() => {
                  ShowAddColumnPanel();
                }}
                className="
        h-[60px]
        w-[300px]
        min-w-[300px]
        cursor-pointer
        rounded-lg
        bg-gradient-to-r
        border-2
        border-primary-1
        p-4
        hover:ring-2
        flex
        gap-2
        "
              >
                <PlusIcon />
                Add Column
              </button>
            )}
          </div>

          {createPortal(
            <DragOverlay>
              {activeColumn && (
                <ColumnContainer
                  column={activeColumn}
                  deleteColumn={deleteColumn}
                  updateColumn={updateColumn}
                  createTask={createTask}
                  deleteTask={deleteTask}
                  updateTask={updateTask}
                  tasks={tasks.filter(
                    (task) => task.columnId === activeColumn.id
                  )}
                  roomClearedVisitIds={roomClearedVisitIds}
                />
              )}
              {activeTask && (
                <TaskCard
                  task={activeTask}
                  deleteTask={deleteTask}
                  updateTask={updateTask}
                  roomClearedFlash={
                    typeof activeTask.id === 'number' &&
                    roomClearedVisitIds.has(activeTask.id)
                  }
                />
              )}
            </DragOverlay>,
            document.body
          )}
        </DndContext>
      </div>
    </div>
  );

  function createTask(columnId: Id) {

    openModal(
      <Suspense fallback={<div>Loading...</div>}>
        {React.createElement(VisitFormComponent, {
          journeyPointID: String(columnId),
        })}
      </Suspense>,
      () => {
        fetchVisitsData();
      }
    )
  }

  async function deleteTask(id: Id) {
    try {
      await ArchiveVisit({
        id: id as number,
      });

      // Remove the deleted task from the local state
      setTasks((prevTasks) => prevTasks.filter((task) => task.id !== id));
    } catch (error) {
      console.error("Failed to delete task:", error);
    }
  }

  function updateTask(id: Id, content: string) {
    const newTasks = tasks.map((task) => {
      if (task.id !== id) return task;
      return { ...task, content };
    });

    setTasks(newTasks);
  }

  function ShowAddColumnPanel() {
    setShowAddColumnPanel(true);
    setNewColumnName('');
    setCreateColumnError(null);
  }

  async function createNewColumn() {
    if (!newColumnName.trim()) {
      setCreateColumnError('Column name is required');
      return;
    }

    setIsCreatingColumn(true);
    setCreateColumnError(null);

    try {
      const boardIDNumber = Number(boardID);
      if (isNaN(boardIDNumber)) {
        throw new Error('Invalid board ID');
      }

      const columnToAdd: CreateJourneyPointRequest = {
        name: newColumnName.trim(),
        board_id: boardIDNumber,
      };

      // Simulate API delay
      const newJourneyPoint = await CreateJourneyPoint(columnToAdd);

      setColumns([...columns, newJourneyPoint]);
      setShowAddColumnPanel(false);
      setNewColumnName('');
    } catch (error) {
      console.error('Error creating column:', error);
      setCreateColumnError('Failed to create column. Please try again.');
    } finally {
      setIsCreatingColumn(false);
    }
  }

  function cancelAddColumn() {
    setShowAddColumnPanel(false);
    setNewColumnName('');
    setCreateColumnError(null);
  }

  async function deleteColumn(id: Id) {
    try {
      // Archive the column on the server
      await ArchiveJourneyPoint({
        id: id as number,
      });

      // Remove the column locally
      const filteredColumns = columns.filter((col) => col.id !== id);
      setColumns(filteredColumns);

      // Remove all tasks associated with this column
      const newTasks = tasks.filter((t) => t.columnId !== id);
      setTasks(newTasks);

    } catch (error) {
      console.error("Failed to delete column:", error);
    }
  }

  async function updateColumn(id: Id, title: string) {
    try {
      // Update on server
      await RenameJourneyPoint({
        id: id as number,
        name: title,
      });

      // Update locally
      const newColumns = columns.map((col) => {
        if (col.id !== id) return col;
        return { ...col, name: title };
      });

      setColumns(newColumns);
    } catch (error) {
      // Optionally handle error, e.g. show notification
      console.error("Failed to update column name:", error);
    }
  }

  function onDragStart(event: DragStartEvent) {
    if (event.active.data.current?.type === "Column") {
      setActiveColumn(event.active.data.current.column);
      return;
    }

    if (event.active.data.current?.type === "Task") {
      setActiveTask(event.active.data.current.task);
      setPreviousTasks(lodash.cloneDeep(tasks));
      return;
    }
  }

  function onDragEnd(event: DragEndEvent) {
    setActiveColumn(null);

    const localPrevTask = previousTasks;
    setPreviousTasks(null);
    setActiveTask(null);

    const { active, over } = event;
    if (!over) return;

    const activeId = active.id;
    const overId = over.id;

    const isActiveATask = active.data.current?.type === "Task";
    if (isActiveATask && localPrevTask != null) {
      const activeIndex = tasks.findIndex((t) => t.id === activeId);
      const prevIndex = localPrevTask.findIndex((t) => t.id === activeId);
      if (activeIndex < 0 || prevIndex < 0) return;

      const visitId = tasks[activeIndex].id;
      const destinationId = String(tasks[activeIndex].columnId);
      const sourceId = String(localPrevTask[prevIndex].columnId);

      if (destinationId === sourceId) {
        setTasks(localPrevTask);
        return;
      }

      if (typeof visitId !== 'number') {
        setTasks(localPrevTask);
        return;
      }

      const restore = () => setTasks(localPrevTask);
      const prevTask = localPrevTask[prevIndex];
      const hadRoom = visitHadRoom(prevTask ?? {});

      void runVisitRoomMove(
        {
          visitId,
          journeyPointId: destinationId,
          hadRoom,
        },
        {
          onRestore: (opts) => {
            restore();
            if (opts?.reason === 'no_rooms') {
              showErrorToast(t('servicePoint.column_no_rooms'));
            } else if (opts?.showError) {
              showErrorToast(t('journey.moveFailed'));
            }
            settleDragPicker();
          },
          onSuccess: ({ roomCleared }) => {
            if (roomCleared) flashRoomCleared(visitId);
            settleDragPicker();
            void fetchVisitsData();
          },
          openPicker: (request) => {
            openDragRoomPicker(request);
          },
        }
      );
    }

    const isActiveAColumn = active.data.current?.type === "Column";
    if (!isActiveAColumn || activeId === overId) return;

    if (activeId === overId) {
      return
    };

    if (overId.valueOf() === 0) return; // return if it is the registration columns;


    // DRAG END

    setColumns((columns) => {
      const activeColumnIndex = columns.findIndex((col) => col.id === activeId);

      const overColumnIndex = columns.findIndex((col) => col.id === overId);

      const updatedColumns = arrayMove(columns, activeColumnIndex, overColumnIndex);
      let beforePosition = overColumnIndex > 0 ? updatedColumns[overColumnIndex - 1].position : 0;
      let afterPosition = overColumnIndex < columns.length - 1 ? updatedColumns[overColumnIndex + 1].position : updatedColumns[overColumnIndex].position + 100;

      updatedColumns[overColumnIndex].position = Math.round((beforePosition + afterPosition) / 2);
      try {
        UpdateJourneyPoint(updatedColumns[overColumnIndex]);
      } catch (error) {
        return columns;
      }
      return updatedColumns;
    });

  }

  function onDragOver(event: DragOverEvent) {
    const { active, over } = event;
    if (!over) return;

    const activeId = active.id;
    const overId = over.id;

    if (activeId === overId) return;

    const isActiveATask = active.data.current?.type === "Task";
    const isOverATask = over.data.current?.type === "Task";

    if (!isActiveATask) return;

    // Im dropping a Task over another Task
    if (isActiveATask && isOverATask) {
      setTasks((tasks) => {

        const activeIndex = tasks.findIndex((t) => t.id === activeId);
        const overIndex = tasks.findIndex((t) => t.id === overId);

        if (tasks[activeIndex].columnId != tasks[overIndex].columnId) {
          tasks[activeIndex].columnId = tasks[overIndex].columnId;
        }
        tasks[activeIndex].column_update_time = Math.floor(Date.now() / 1000);
        return arrayMove(tasks, activeIndex, -1);
      });
    }

    const isOverAColumn = over.data.current?.type === "Column";

    // Im dropping a Task over a column
    if (isActiveATask && isOverAColumn) {
      setTasks((tasks) => {
        const activeIndex = tasks.findIndex((t) => t.id === activeId);

        tasks[activeIndex].columnId = overId;
        // "DROPPING TASK OVER COLUMN"
        return arrayMove(tasks, activeIndex, -1);
      });
    }
  }
}

export default KanbanBoard;
