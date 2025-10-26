// Local cache implementation for offline functionality
import { toast } from '@/hooks/use-toast';

interface User {
  id: string;
  email: string;
  name?: string;
  mobile?: string;
  address?: string;
}

interface Project {
  id: string;
  name: string;
  userId: string;
  createdAt: string;
  updatedAt: string;
}

interface Raiyat {
  id: string;
  name: string;
  color?: string;
  projectId: string;
  createdAt: string;
  updatedAt: string;
}

interface LandRecord {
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
}

interface Payment {
  id: string;
  projectId: string;
  totalAmount: number;
  receivedAmount: number;
  pendingAmount: number;
  paymentDate: string;
  status: 'pending' | 'partial' | 'completed';
  paymentType?: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
}

class LocalCache {
  private dbName = 'landRecordDB';
  private version = 1;
  private db: IDBDatabase | null = null;

  async initDB(): Promise<void> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(this.dbName, this.version);

      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        this.db = request.result;
        resolve();
      };

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;

        // Create object stores
        if (!db.objectStoreNames.contains('users')) {
          db.createObjectStore('users', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('projects')) {
          db.createObjectStore('projects', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('raiyat')) {
          db.createObjectStore('raiyat', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('landRecords')) {
          db.createObjectStore('landRecords', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('payments')) {
          const paymentsStore = db.createObjectStore('payments', { keyPath: 'id' });
          paymentsStore.createIndex('projectId', 'projectId', { unique: false });
        }
      };
    });
  }

  private async getStore(storeName: string, mode: IDBTransactionMode = 'readonly'): Promise<IDBObjectStore> {
    if (!this.db) {
      await this.initDB();
    }
    const transaction = this.db!.transaction([storeName], mode);
    return transaction.objectStore(storeName);
  }

  // User operations
  async saveUser(user: User): Promise<void> {
    try {
      const store = await this.getStore('users', 'readwrite');
      await store.put(user);
    } catch (error) {
      console.error('Error saving user:', error);
    }
  }

  async getUser(userId: string): Promise<User | null> {
    try {
      const store = await this.getStore('users');
      return new Promise((resolve) => {
        const request = store.get(userId);
        request.onsuccess = () => resolve(request.result || null);
        request.onerror = () => resolve(null);
      });
    } catch (error) {
      console.error('Error getting user:', error);
      return null;
    }
  }

  // Project operations
  async saveProject(project: Project): Promise<void> {
    try {
      const store = await this.getStore('projects', 'readwrite');
      await store.put(project);
    } catch (error) {
      console.error('Error saving project:', error);
    }
  }

  async getProjects(userId: string): Promise<Project[]> {
    try {
      const store = await this.getStore('projects');
      return new Promise((resolve) => {
        const request = store.getAll();
        request.onsuccess = () => {
          const projects = request.result.filter((p: Project) => p.userId === userId);
          resolve(projects);
        };
        request.onerror = () => resolve([]);
      });
    } catch (error) {
      console.error('Error getting projects:', error);
      return [];
    }
  }

  async deleteProject(projectId: string): Promise<void> {
    try {
      const store = await this.getStore('projects', 'readwrite');
      await store.delete(projectId);
      
      // Also delete related data
      await this.deleteRaiyatByProject(projectId);
      await this.deleteLandRecordsByProject(projectId);
      await this.deletePaymentsByProject(projectId);
    } catch (error) {
      console.error('Error deleting project:', error);
    }
  }

  // Raiyat operations
  async saveRaiyat(raiyat: Raiyat): Promise<void> {
    try {
      const store = await this.getStore('raiyat', 'readwrite');
      await store.put(raiyat);
    } catch (error) {
      console.error('Error saving raiyat:', error);
    }
  }

  async getRaiyat(projectId: string): Promise<Raiyat[]> {
    try {
      const store = await this.getStore('raiyat');
      return new Promise((resolve) => {
        const request = store.getAll();
        request.onsuccess = () => {
          const raiyat = request.result.filter((r: Raiyat) => r.projectId === projectId);
          resolve(raiyat);
        };
        request.onerror = () => resolve([]);
      });
    } catch (error) {
      console.error('Error getting raiyat:', error);
      return [];
    }
  }

  async deleteRaiyat(raiyatId: string): Promise<void> {
    try {
      const store = await this.getStore('raiyat', 'readwrite');
      await store.delete(raiyatId);
    } catch (error) {
      console.error('Error deleting raiyat:', error);
    }
  }

  private async deleteRaiyatByProject(projectId: string): Promise<void> {
    try {
      const raiyatList = await this.getRaiyat(projectId);
      const store = await this.getStore('raiyat', 'readwrite');
      for (const raiyat of raiyatList) {
        await store.delete(raiyat.id);
      }
    } catch (error) {
      console.error('Error deleting raiyat by project:', error);
    }
  }

  // Land record operations
  async saveLandRecord(record: LandRecord): Promise<void> {
    try {
      const store = await this.getStore('landRecords', 'readwrite');
      await store.put(record);
    } catch (error) {
      console.error('Error saving land record:', error);
    }
  }

  async getLandRecords(projectId: string): Promise<LandRecord[]> {
    try {
      const store = await this.getStore('landRecords');
      return new Promise((resolve) => {
        const request = store.getAll();
        request.onsuccess = () => {
          const records = request.result.filter((r: LandRecord) => r.projectId === projectId);
          resolve(records);
        };
        request.onerror = () => resolve([]);
      });
    } catch (error) {
      console.error('Error getting land records:', error);
      return [];
    }
  }

  async deleteLandRecord(recordId: string): Promise<void> {
    try {
      const store = await this.getStore('landRecords', 'readwrite');
      await store.delete(recordId);
    } catch (error) {
      console.error('Error deleting land record:', error);
    }
  }

  private async deleteLandRecordsByProject(projectId: string): Promise<void> {
    try {
      const records = await this.getLandRecords(projectId);
      const store = await this.getStore('landRecords', 'readwrite');
      for (const record of records) {
        await store.delete(record.id);
      }
    } catch (error) {
      console.error('Error deleting land records by project:', error);
    }
  }

  // Payment operations
  async savePayment(payment: Payment): Promise<void> {
    try {
      const store = await this.getStore('payments', 'readwrite');
      await store.put(payment);
    } catch (error) {
      console.error('Error saving payment:', error);
    }
  }

  async getPayments(userId: string): Promise<Payment[]> {
    try {
      // First get all projects for the user
      const projects = await this.getProjects(userId);
      const projectIds = projects.map(p => p.id);
      
      const store = await this.getStore('payments');
      return new Promise((resolve) => {
        const request = store.getAll();
        request.onsuccess = () => {
          const payments = request.result.filter((p: Payment) => projectIds.includes(p.projectId));
          resolve(payments);
        };
        request.onerror = () => resolve([]);
      });
    } catch (error) {
      console.error('Error getting payments:', error);
      return [];
    }
  }

  async deletePayment(paymentId: string): Promise<void> {
    try {
      const store = await this.getStore('payments', 'readwrite');
      await store.delete(paymentId);
    } catch (error) {
      console.error('Error deleting payment:', error);
    }
  }

  private async deletePaymentsByProject(projectId: string): Promise<void> {
    try {
      const store = await this.getStore('payments', 'readwrite');
      return new Promise((resolve) => {
        const request = store.index('projectId').openCursor(IDBKeyRange.only(projectId));
        request.onsuccess = (event) => {
          const cursor = (event.target as IDBRequest).result;
          if (cursor) {
            cursor.delete();
            cursor.continue();
          } else {
            resolve();
          }
        };
        request.onerror = () => resolve();
      });
    } catch (error) {
      console.error('Error deleting payments by project:', error);
    }
  }

  // Initialize from server
  async initializeFromServer(userId: string): Promise<void> {
    try {
      // Fetch projects from server
      const projectsResponse = await fetch(`/api/projects?userId=${userId}`);
      if (projectsResponse.ok) {
        const projects = await projectsResponse.json();
        
        // Save projects to local cache
        for (const project of projects) {
          await this.saveProject(project);
          
          // Fetch and save related data
          await this.loadProjectData(project.id);
        }
      }
    } catch (error) {
      console.error('Error initializing from server:', error);
    }
  }

  private async loadProjectData(projectId: string): Promise<void> {
    try {
      // Load raiyat
      const raiyatResponse = await fetch(`/api/raiyat?projectId=${projectId}`);
      if (raiyatResponse.ok) {
        const raiyat = await raiyatResponse.json();
        for (const r of raiyat) {
          await this.saveRaiyat(r);
        }
      }

      // Load land records
      const recordsResponse = await fetch(`/api/land-records?projectId=${projectId}`);
      if (recordsResponse.ok) {
        const records = await recordsResponse.json();
        for (const record of records) {
          await this.saveLandRecord(record);
        }
      }

      // Load payments
      const paymentsResponse = await fetch(`/api/payments?projectId=${projectId}`);
      if (paymentsResponse.ok) {
        const payments = await paymentsResponse.json();
        for (const payment of payments) {
          await this.savePayment(payment);
        }
      }
    } catch (error) {
      console.error('Error loading project data:', error);
    }
  }

  // Clear all data
  async clearAll(): Promise<void> {
    try {
      const stores = ['users', 'projects', 'raiyat', 'landRecords', 'payments'];
      for (const storeName of stores) {
        const store = await this.getStore(storeName, 'readwrite');
        await store.clear();
      }
    } catch (error) {
      console.error('Error clearing cache:', error);
    }
  }
}

export const localCache = new LocalCache();