import Dexie, { Table } from 'dexie';

// Interfaces matching our Prisma schema
export interface User {
  id: string;
  email: string;
  name?: string;
  mobile?: string;
  address?: string;
  password: string;
  createdAt: string;
  updatedAt: string;
}

export interface Project {
  id: string;
  name: string;
  userId: string;
  createdAt: string;
  updatedAt: string;
  lastSync?: string;
  isDirty?: boolean;
}

export interface Raiyat {
  id: string;
  name: string;
  color?: string;
  projectId: string;
  createdAt: string;
  updatedAt: string;
  lastSync?: string;
  isDirty?: boolean;
}

export interface LandRecord {
  id: string;
  timestamp: string;
  jamabandiNumber?: string;
  khataNumber?: string;
  khesraNumber: string;
  rakwa?: string;
  uttar?: string;
  dakshin?: string;
  purab?: string;
  paschim?: string;
  remarks?: string;
  raiyatId: string;
  projectId: string;
  createdAt: string;
  updatedAt: string;
  lastSync?: string;
  isDirty?: boolean;
}

export interface Payment {
  id: string;
  projectId: string;
  totalAmount: number;
  receivedAmount: number;
  pendingAmount: number;
  paymentDate: string;
  status: string;
  paymentType?: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
  lastSync?: string;
  isDirty?: boolean;
}

export interface SyncQueue {
  id?: number;
  type: 'create' | 'update' | 'delete';
  table: string;
  data: any;
  timestamp: string;
  retryCount?: number;
  lastError?: string;
}

class OfflineDB extends Dexie {
  users!: Table<User>;
  projects!: Table<Project>;
  raiyat!: Table<Raiyat>;
  landRecords!: Table<LandRecord>;
  payments!: Table<Payment>;
  syncQueue!: Table<SyncQueue>;

  constructor() {
    super('LandRecordDB');
    
    this.version(1).stores({
      users: 'id, email, name, createdAt, updatedAt',
      projects: 'id, name, userId, createdAt, updatedAt, lastSync, isDirty',
      raiyat: 'id, name, projectId, createdAt, updatedAt, lastSync, isDirty',
      landRecords: 'id, projectId, raiyatId, khesraNumber, createdAt, updatedAt, lastSync, isDirty',
      payments: 'id, projectId, createdAt, updatedAt, lastSync, isDirty',
      syncQueue: '++id, type, table, timestamp, retryCount'
    });
  }
}

export const db = new OfflineDB();