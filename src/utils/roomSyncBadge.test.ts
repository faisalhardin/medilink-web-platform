import { describe, expect, it } from 'vitest';
import type { ServicePointLocation } from '@models/servicePoint';
import { getRoomSyncBadge, needsClinicalOffConfirm } from './roomSyncBadge';

const loc = (
  overrides: Partial<ServicePointLocation> &
    Pick<ServicePointLocation, 'sync_status'>
): ServicePointLocation => ({
  last_job_type: 'create',
  failure_kind: null,
  from_clear: false,
  ...overrides,
});

describe('getRoomSyncBadge', () => {
  it.each([
    {
      name: 'non-clinical → no badge',
      location: loc({ sync_status: 'synced' }),
      isClinical: false,
      want: null,
    },
    {
      name: 'null Location → Not created',
      location: null,
      isClinical: true,
      want: { primaryKey: 'servicePoint.sync.null' },
    },
    {
      name: 'pending create → Creating…',
      location: loc({ sync_status: 'pending', last_job_type: 'create' }),
      isClinical: true,
      want: { primaryKey: 'servicePoint.sync.job.create' },
    },
    {
      name: 'pending update → Updating…',
      location: loc({ sync_status: 'pending', last_job_type: 'update' }),
      isClinical: true,
      want: { primaryKey: 'servicePoint.sync.job.update' },
    },
    {
      name: 'processing inactivate → Deactivating…',
      location: loc({ sync_status: 'processing', last_job_type: 'inactivate' }),
      isClinical: true,
      want: { primaryKey: 'servicePoint.sync.job.inactivate' },
    },
    {
      name: 'pending without job → Pending',
      location: loc({
        sync_status: 'pending',
        last_job_type: '' as ServicePointLocation['last_job_type'],
      }),
      isClinical: true,
      want: { primaryKey: 'servicePoint.sync.pending' },
    },
    {
      name: 'synced',
      location: loc({ sync_status: 'synced' }),
      isClinical: true,
      want: { primaryKey: 'servicePoint.sync.synced' },
    },
    {
      name: 'inactive',
      location: loc({ sync_status: 'inactive', last_job_type: 'inactivate' }),
      isClinical: true,
      want: { primaryKey: 'servicePoint.sync.inactive' },
    },
    {
      name: 'failed needs_fixing + retry',
      location: loc({
        sync_status: 'failed',
        failure_kind: 'needs_fixing',
        last_job_type: 'create',
      }),
      isClinical: true,
      want: {
        primaryKey: 'servicePoint.sync.failed',
        detailKey: 'servicePoint.sync.failure.needs_fixing',
        showRetry: true,
      },
    },
    {
      name: 'failed retries_exhausted + retry',
      location: loc({
        sync_status: 'failed',
        failure_kind: 'retries_exhausted',
        last_job_type: 'update',
      }),
      isClinical: true,
      want: {
        primaryKey: 'servicePoint.sync.failed',
        detailKey: 'servicePoint.sync.failure.retries_exhausted',
        showRetry: true,
      },
    },
    {
      name: 'failed with null failure_kind still offers retry',
      location: loc({ sync_status: 'failed', failure_kind: null }),
      isClinical: true,
      want: { primaryKey: 'servicePoint.sync.failed', showRetry: true },
    },
    {
      name: 'from_clear true does not change synced keys',
      location: loc({ sync_status: 'synced', from_clear: true }),
      isClinical: true,
      want: { primaryKey: 'servicePoint.sync.synced' },
    },
    {
      name: 'from_clear true on inactive',
      location: loc({
        sync_status: 'inactive',
        last_job_type: 'inactivate',
        from_clear: true,
      }),
      isClinical: true,
      want: { primaryKey: 'servicePoint.sync.inactive' },
    },
    {
      name: 'from_clear true on failed',
      location: loc({
        sync_status: 'failed',
        failure_kind: 'needs_fixing',
        from_clear: true,
      }),
      isClinical: true,
      want: {
        primaryKey: 'servicePoint.sync.failed',
        detailKey: 'servicePoint.sync.failure.needs_fixing',
        showRetry: true,
      },
    },
  ])('$name', ({ location, isClinical, want }) => {
    expect(getRoomSyncBadge(location, isClinical)).toEqual(want);
  });
});

describe('needsClinicalOffConfirm', () => {
  it('false when no Location', () => {
    expect(needsClinicalOffConfirm(null)).toBe(false);
  });

  it('false when already inactive', () => {
    expect(needsClinicalOffConfirm(loc({ sync_status: 'inactive' }))).toBe(false);
  });

  it.each(['pending', 'processing', 'synced', 'failed'] as const)(
    'true for %s',
    (sync_status) => {
      expect(needsClinicalOffConfirm(loc({ sync_status }))).toBe(true);
    }
  );
});
