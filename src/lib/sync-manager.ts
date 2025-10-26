import { db, SyncQueue, Project, Raiyat, LandRecord, Payment } from './offline-db';

class SyncManager {
  private syncInterval: NodeJS.Timeout | null = null;
  private isSyncing = false;
  private lastSyncTime: Date | null = null;

  // Start sync process
  startSync() {
    if (this.syncInterval) return;
    
    // Sync every 30 seconds
    this.syncInterval = setInterval(() => {
      this.performSync();
    }, 30000);
    
    // Initial sync
    this.performSync();
  }

  // Stop sync process
  stopSync() {
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
      this.syncInterval = null;
    }
  }

  // Add item to sync queue
  async addToSyncQueue(type: 'create' | 'update' | 'delete', table: string, data: any) {
    await db.syncQueue.add({
      type,
      table,
      data,
      timestamp: new Date().toISOString(),
      retryCount: 0
    });
  }

  // Mark local data as dirty (needs sync)
  async markAsDirty(table: string, id: string) {
    const tableMap: any = {
      'projects': db.projects,
      'raiyat': db.raiyat,
      'landRecords': db.landRecords,
      'payments': db.payments
    };
    
    if (tableMap[table]) {
      await tableMap[table].update(id, { isDirty: true });
    }
  }

  // Perform sync
  private async performSync() {
    if (this.isSyncing) return;
    
    this.isSyncing = true;
    
    try {
      // Get all pending sync items
      const pendingItems = await db.syncQueue.where('retryCount').below(3).toArray();
      
      for (const item of pendingItems) {
        try {
          await this.syncItem(item);
          await db.syncQueue.delete(item.id!);
        } catch (error) {
          // Update retry count and error
          await db.syncQueue.update(item.id!, {
            retryCount: (item.retryCount || 0) + 1,
            lastError: error instanceof Error ? error.message : 'Unknown error'
          });
        }
      }
      
      // Sync server data to local
      await this.syncFromServer();
      
      this.lastSyncTime = new Date();
    } catch (error) {
      console.error('Sync failed:', error);
    } finally {
      this.isSyncing = false;
    }
  }

  // Sync individual item
  private async syncItem(item: SyncQueue) {
    const { type, table, data } = item;
    
    let url = '';
    let options: RequestInit = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    };

    switch (table) {
      case 'projects':
        url = '/api/projects';
        if (type === 'update') url += `/${data.id}`;
        if (type === 'delete') {
          url += `/${data.id}`;
          options.method = 'DELETE';
        }
        break;
      case 'raiyat':
        url = `/api/projects/${data.projectId}/raiyat`;
        if (type === 'update') url += `/${data.id}`;
        if (type === 'delete') {
          url += `/${data.id}`;
          options.method = 'DELETE';
        }
        break;
      case 'landRecords':
        url = `/api/projects/${data.projectId}/records`;
        if (type === 'update') url += `/${data.id}`;
        if (type === 'delete') {
          url += `/${data.id}`;
          options.method = 'DELETE';
        }
        break;
      case 'payments':
        url = '/api/payments';
        if (type === 'update') url += `/${data.id}`;
        if (type === 'delete') {
          url += `/${data.id}`;
          options.method = 'DELETE';
        }
        break;
    }

    const response = await fetch(url, options);
    if (!response.ok) {
      throw new Error(`Sync failed: ${response.statusText}`);
    }

    // Mark local data as clean
    if (type !== 'delete') {
      await this.markAsClean(table, data.id);
    }
  }

  // Mark local data as clean (synced)
  private async markAsClean(table: string, id: string) {
    const tableMap: any = {
      'projects': db.projects,
      'raiyat': db.raiyat,
      'landRecords': db.landRecords,
      'payments': db.payments
    };
    
    if (tableMap[table]) {
      await tableMap[table].update(id, { 
        isDirty: false, 
        lastSync: new Date().toISOString() 
      });
    }
  }

  // Sync data from server to local
  private async syncFromServer() {
    try {
      // Get current user from localStorage
      const userStr = localStorage.getItem('user');
      if (!userStr) return;
      
      const user = JSON.parse(userStr);
      
      // Sync projects
      const projectsResponse = await fetch(`/api/projects?userId=${user.id}`);
      if (projectsResponse.ok) {
        const projectsData = await projectsResponse.json();
        await this.syncTable('projects', projectsData.projects || []);
      }
      
      // Sync payments
      const paymentsResponse = await fetch(`/api/payments?userId=${user.id}`);
      if (paymentsResponse.ok) {
        const paymentsData = await paymentsResponse.json();
        await this.syncTable('payments', paymentsData.payments || []);
      }
    } catch (error) {
      console.error('Server sync failed:', error);
    }
  }

  // Sync individual table
  private async syncTable(table: string, serverData: any[]) {
    const tableMap: any = {
      'projects': db.projects,
      'raiyat': db.raiyat,
      'landRecords': db.landRecords,
      'payments': db.payments
    };
    
    if (!tableMap[table]) return;
    
    for (const item of serverData) {
      const existing = await tableMap[table].get(item.id);
      if (!existing) {
        // Add new item from server
        await tableMap[table].add({
          ...item,
          isDirty: false,
          lastSync: new Date().toISOString()
        });
      } else if (!existing.isDirty) {
        // Update existing item only if not dirty
        await tableMap[table].update(item.id, {
          ...item,
          isDirty: false,
          lastSync: new Date().toISOString()
        });
      }
    }
  }

  // Get sync status
  getSyncStatus() {
    return {
      isSyncing: this.isSyncing,
      lastSyncTime: this.lastSyncTime,
      pendingItems: 0 // Could be calculated from syncQueue
    };
  }
}

export const syncManager = new SyncManager();