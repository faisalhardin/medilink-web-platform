import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const roomsTab = readFileSync(
  resolve(__dirname, '../components/RoomsManageTab.tsx'),
  'utf8'
);
const layout = readFileSync(resolve(__dirname, '../layout/DefaultLayout.tsx'), 'utf8');
const en = readFileSync(resolve(__dirname, '../i18n/locales/en.json'), 'utf8');
const id = readFileSync(resolve(__dirname, '../i18n/locales/id.json'), 'utf8');

describe('parked SATUSEHAT rooms UI', () => {
  it('uses RoomSyncBadgeLive as the only rooms sync badge', () => {
    expect(roomsTab).toContain('clinicalSwitchEnabled && <RoomSyncBadgeLive room={selected} />');
    expect(roomsTab).not.toContain('syncLabel');
    expect(roomsTab).not.toContain('syncTone');
    expect(roomsTab).not.toContain('institution.syncNone');
    expect(roomsTab).not.toContain('institution.sync.');
  });

  it('shows the clinical subtitle only when the clinical switch is on', () => {
    expect(roomsTab).toMatch(
      /clinicalSwitchEnabled && \(\s*<>\s*<span className="mx-2 text-\[#C5D0E0\]">\/<\/span>/
    );
  });

  it('keeps /institution/mock behind the Vite dev flag', () => {
    expect(layout).toContain('import.meta.env.DEV');
    expect(layout).toContain('/institution/mock');
    expect(layout).not.toMatch(/import InstitutionMock from/);
  });

  it('drops unused live-page sync strings and keeps the mock-page strings', () => {
    const enJson = JSON.parse(en) as {
      institution: Record<string, unknown>;
      institutionMock: { syncNone: string };
    };
    const idJson = JSON.parse(id) as {
      institution: Record<string, unknown>;
      institutionMock: { syncNone: string };
    };
    expect(enJson.institution.syncNone).toBeUndefined();
    expect(enJson.institution.sync).toBeUndefined();
    expect(idJson.institution.syncNone).toBeUndefined();
    expect(idJson.institution.sync).toBeUndefined();
    expect(enJson.institutionMock.syncNone).toBe('Not sent');
    expect(idJson.institutionMock.syncNone).toBe('Belum dikirim');
  });
});
