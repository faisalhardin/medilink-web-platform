export type MockSyncStatus = 'pending' | 'processing' | 'synced' | 'failed' | 'inactive' | null;

export type MockColumn = {
  id: string;
  name: string;
};

export type MockBoard = {
  id: number;
  name: string;
  columns: MockColumn[];
};

export type MockRoom = {
  id: number;
  name: string;
  boardId: number;
  isClinical: boolean;
  archived: boolean;
  columnIds: string[];
  syncStatus: MockSyncStatus;
};

export type MockInstitution = {
  id: string;
  name: string;
  staffNumber: number;
  maxStaff: number;
};

export const MOCK_INSTITUTION: MockInstitution = {
  id: 'INS-10428',
  name: 'Klinik Medianne Menteng',
  staffNumber: 18,
  maxStaff: 30,
};

export const MOCK_BOARDS: MockBoard[] = [
  {
    id: 1,
    name: 'Poli Umum',
    columns: [
      { id: 'pu-reg', name: 'Pendaftaran' },
      { id: 'pu-wait', name: 'Ruang tunggu' },
      { id: 'pu-exam', name: 'Pemeriksaan dokter' },
      { id: 'pu-rx', name: 'Farmasi' },
      { id: 'pu-done', name: 'Selesai' },
    ],
  },
  {
    id: 2,
    name: 'Poli Gigi',
    columns: [
      { id: 'pg-reg', name: 'Pendaftaran gigi' },
      { id: 'pg-chair', name: 'Tindakan kursi' },
      { id: 'pg-xray', name: 'Radiologi dental panoramic' },
      { id: 'pg-done', name: 'Selesai' },
    ],
  },
];

export const MOCK_ROOMS: MockRoom[] = [
  {
    id: 11,
    name: 'Ruang Periksa 1',
    boardId: 1,
    isClinical: true,
    archived: false,
    columnIds: ['pu-exam', 'pu-wait'],
    syncStatus: 'synced',
  },
  {
    id: 12,
    name: 'Ruang Periksa 2',
    boardId: 1,
    isClinical: true,
    archived: false,
    columnIds: ['pu-exam'],
    syncStatus: 'pending',
  },
  {
    id: 13,
    name: 'Loket Pendaftaran',
    boardId: 1,
    isClinical: false,
    archived: false,
    columnIds: ['pu-reg'],
    syncStatus: 'synced',
  },
  {
    id: 14,
    name: 'Farmasi Depan',
    boardId: 1,
    isClinical: false,
    archived: false,
    columnIds: ['pu-rx', 'pu-done', 'pu-wait', 'pu-exam'],
    syncStatus: 'failed',
  },
  {
    id: 15,
    name: 'Ruang Observasi Anak dengan Nama Sangat Panjang',
    boardId: 1,
    isClinical: true,
    archived: false,
    columnIds: ['pu-wait', 'pu-exam', 'pu-rx'],
    syncStatus: 'processing',
  },
  {
    id: 16,
    name: 'Ruang Isolasi Lama',
    boardId: 1,
    isClinical: true,
    archived: true,
    columnIds: [],
    syncStatus: 'inactive',
  },
  {
    id: 21,
    name: 'Kursi Gigi A',
    boardId: 2,
    isClinical: true,
    archived: false,
    columnIds: ['pg-chair', 'pg-xray'],
    syncStatus: 'synced',
  },
  {
    id: 22,
    name: 'Kursi Gigi B',
    boardId: 2,
    isClinical: true,
    archived: false,
    columnIds: ['pg-chair'],
    syncStatus: null,
  },
  {
    id: 23,
    name: 'Pendaftaran Gigi',
    boardId: 2,
    isClinical: false,
    archived: false,
    columnIds: ['pg-reg', 'pg-done'],
    syncStatus: 'synced',
  },
];
