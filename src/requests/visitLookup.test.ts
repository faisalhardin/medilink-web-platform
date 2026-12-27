/** @vitest-environment happy-dom */
import { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import authedClient from '@utils/apiClient';
import { setApiErrorReportListener } from '@utils/apiErrorReport';
import { GetPatientVisitDetailedByID, LookUpVisitByID, LookUpVisitBySerial } from './patient';

describe('visit lookup requests', () => {
  const originalAdapter = authedClient.defaults.adapter;
  const report = vi.fn();
  let urls: (string | undefined)[];

  const respondWith = (status: number, data: unknown = {}) => {
    authedClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      urls.push(config.url);
      const response = { status, data, statusText: '', headers: {}, config };
      if (status >= 400) {
        throw new AxiosError('failed', undefined, config, null, response);
      }
      return response;
    };
  };

  beforeEach(() => {
    urls = [];
    report.mockReset();
    setApiErrorReportListener(report);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    authedClient.defaults.adapter = originalAdapter;
    setApiErrorReportListener(null);
    vi.restoreAllMocks();
  });

  it('sends the URL value as is and returns the payload', async () => {
    respondWith(200, { data: { id: 101, visit_serial_number: 7 } });

    await expect(LookUpVisitBySerial('90071992547409931')).resolves.toMatchObject({ id: 101 });
    await expect(LookUpVisitByID('90071992547409931')).resolves.toMatchObject({ id: 101 });

    expect(urls).toEqual(['/v1/visit/serial/90071992547409931', '/v1/visit/90071992547409931']);
  });

  it.each([400, 403, 404, 422])('does not open the global error report on %i', async (status) => {
    respondWith(status);

    await expect(LookUpVisitBySerial('7')).rejects.toMatchObject({ response: { status } });
    await expect(LookUpVisitByID('101')).rejects.toMatchObject({ response: { status } });

    expect(report).not.toHaveBeenCalled();
  });

  it.each([400, 403, 404])('still reports an ordinary visit fetch failing with %i', async (status) => {
    respondWith(status);

    await expect(GetPatientVisitDetailedByID(101)).rejects.toMatchObject({ response: { status } });

    expect(report).toHaveBeenCalledTimes(1);
  });

  it('still reports a 400 on a request flagged only with skipErrorReport', async () => {
    respondWith(400);

    await expect(authedClient.get('/v1/room', { skipErrorReport: true })).rejects.toBeInstanceOf(AxiosError);

    expect(report).toHaveBeenCalledTimes(1);
  });
});
