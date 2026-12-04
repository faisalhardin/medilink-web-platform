import { describe, expect, it, vi } from 'vitest';
import { createDragRoomPickerController } from './dragRoomPicker';

const rooms = [
  { id: 1, name: 'A', is_clinical: false },
  { id: 2, name: 'B', is_clinical: true },
];

describe('createDragRoomPickerController', () => {
  it('refresh then success: onCancel never runs and only one confirm PATCH', async () => {
    const onCancel1 = vi.fn();
    const onCancel2 = vi.fn();
    const onConfirm1 = vi.fn(async () => undefined);
    const onConfirm2 = vi.fn(async () => undefined);
    const ctrl = createDragRoomPickerController();

    ctrl.open({
      rooms,
      hint: 'picker_required',
      onConfirm: onConfirm1,
      onCancel: onCancel1,
    });
    ctrl.open({
      rooms: rooms.slice(0, 1),
      hint: 'room_not_in_column',
      onConfirm: onConfirm2,
      onCancel: onCancel2,
    });

    expect(ctrl.getRequest()?.hint).toBe('room_not_in_column');
    expect(ctrl.getRequest()?.rooms).toHaveLength(1);

    await expect(ctrl.confirm(1)).resolves.toBe(true);
    ctrl.settle();

    expect(onConfirm1).not.toHaveBeenCalled();
    expect(onConfirm2).toHaveBeenCalledTimes(1);
    expect(onCancel1).not.toHaveBeenCalled();
    expect(onCancel2).not.toHaveBeenCalled();
    expect(ctrl.isOpen()).toBe(false);

    // Stale Save after settle must not PATCH again.
    await expect(ctrl.confirm(1)).resolves.toBe(false);
    expect(onConfirm2).toHaveBeenCalledTimes(1);
  });

  it('refresh then cancel: onCancel runs once for the current request', () => {
    const onCancel1 = vi.fn();
    const onCancel2 = vi.fn();
    const ctrl = createDragRoomPickerController();

    ctrl.open({
      rooms,
      onConfirm: async () => undefined,
      onCancel: onCancel1,
    });
    ctrl.open({
      rooms: rooms.slice(0, 1),
      hint: 'room_not_in_column',
      onConfirm: async () => undefined,
      onCancel: onCancel2,
    });

    expect(ctrl.cancel()).toBe(true);
    expect(onCancel1).not.toHaveBeenCalled();
    expect(onCancel2).toHaveBeenCalledTimes(1);
    expect(ctrl.isOpen()).toBe(false);
    expect(ctrl.cancel()).toBe(false);
  });

  it('refresh then failed save: settle clears picker; confirm stays blocked', async () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn(async () => {
      throw new Error('move failed');
    });
    const ctrl = createDragRoomPickerController();

    ctrl.open({
      rooms,
      onConfirm: async () => undefined,
      onCancel: vi.fn(),
    });
    ctrl.open({
      rooms,
      hint: 'room_not_in_column',
      onConfirm,
      onCancel,
    });

    await expect(ctrl.confirm(2)).rejects.toThrow('move failed');
    ctrl.settle();

    expect(ctrl.isOpen()).toBe(false);
    expect(onCancel).not.toHaveBeenCalled();
    await expect(ctrl.confirm(2)).resolves.toBe(false);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('blocks a second confirm while the first is in flight', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const onConfirm = vi.fn(() => gate);
    const ctrl = createDragRoomPickerController();

    ctrl.open({
      rooms,
      onConfirm,
      onCancel: vi.fn(),
    });

    const first = ctrl.confirm(1);
    await expect(ctrl.confirm(1)).resolves.toBe(false);
    release();
    await expect(first).resolves.toBe(true);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('onConfirm mid-save open: second confirm blocked; refresh can confirm once', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const onConfirm2 = vi.fn(async () => undefined);
    const onCancel2 = vi.fn();
    const ctrl = createDragRoomPickerController();

    ctrl.open({
      rooms,
      onConfirm: async () => {
        // Mimic room_not_in_column: refresh picker while Save is still awaiting.
        ctrl.open({
          rooms: rooms.slice(0, 1),
          hint: 'room_not_in_column',
          onConfirm: onConfirm2,
          onCancel: onCancel2,
        });
        await gate;
      },
      onCancel: vi.fn(),
    });

    const first = ctrl.confirm(1);
    await vi.waitFor(() => {
      expect(ctrl.getRequest()?.hint).toBe('room_not_in_column');
    });

    // Without a submit token, open() used to clear submitting and allow this.
    await expect(ctrl.confirm(2)).resolves.toBe(false);
    expect(onConfirm2).not.toHaveBeenCalled();

    release();
    await expect(first).resolves.toBe(true);

    await expect(ctrl.confirm(1)).resolves.toBe(true);
    expect(onConfirm2).toHaveBeenCalledTimes(1);
    expect(onCancel2).not.toHaveBeenCalled();

    ctrl.settle();
    await expect(ctrl.confirm(1)).resolves.toBe(false);
    expect(onConfirm2).toHaveBeenCalledTimes(1);
  });
});
