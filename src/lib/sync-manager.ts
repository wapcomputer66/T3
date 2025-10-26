import { localCache } from './local-cache';
import { toast } from '@/hooks/use-toast';

interface User {
  id: string;
  email: string;
  name?: string;
}

class SyncManager {
  private syncInterval: NodeJS.Timeout | null = null;
  private isSyncing = false;
  private lastSyncTime: Date | null = null;
  private currentUser: User | null = null;

  // Start sync process
  startSync() {
    if (this.syncInterval) return;
    
    // Get current user
    const userStr = localStorage.getItem('user');
    if (userStr) {
      this.currentUser = JSON.parse(userStr);
    }
    
    // Sync every 30 seconds
    this.syncInterval = setInterval(() => {
      this.performSync();
    }, 30000);
    
    // Initial sync after a short delay
    setTimeout(() => this.performSync(), 2000);
  }

  // Stop sync process
  stopSync() {
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
      this.syncInterval = null;
    }
    this.currentUser = null;
  }

  // Perform sync
  private async performSync() {
    if (this.isSyncing || !this.currentUser) return;
    
    this.isSyncing = true;
    
    try {
      // Sync from server to local
      await this.syncFromServer();
      
      this.lastSyncTime = new Date();
      console.log('Sync completed successfully');
    } catch (error) {
      console.error('Sync failed:', error);
    } finally {
      this.isSyncing = false;
    }
  }

  // Sync data from server to local
  private async syncFromServer() {
    try {
      if (!this.currentUser) return;
      
      // Sync projects
      const projectsResponse = await fetch(`/api/projects?userId=${this.currentUser.id}`);
      if (projectsResponse.ok) {
        const projectsData = await projectsResponse.json();
        
        // Save projects to local cache
        for (const project of projectsData) {
          await localCache.saveProject(project);
          
          // Sync related data for each project
          await this.syncProjectData(project.id);
        }
      }
      
      // Sync payments
      const paymentsResponse = await fetch(`/api/payments?userId=${this.currentUser.id}`);
      if (paymentsResponse.ok) {
        const paymentsData = await paymentsResponse.json();
        
        // Save payments to local cache
        for (const payment of paymentsData) {
          await localCache.savePayment(payment);
        }
      }
    } catch (error) {
      console.error('Server sync failed:', error);
    }
  }

  // Sync individual project data
  private async syncProjectData(projectId: string) {
    try {
      // Sync raiyat
      const raiyatResponse = await fetch(`/api/raiyat?projectId=${projectId}`);
      if (raiyatResponse.ok) {
        const raiyatData = await raiyatResponse.json();
        for (const raiyat of raiyatData) {
          await localCache.saveRaiyat(raiyat);
        }
      }

      // Sync land records
      const recordsResponse = await fetch(`/api/land-records?projectId=${projectId}`);
      if (recordsResponse.ok) {
        const recordsData = await recordsResponse.json();
        for (const record of recordsData) {
          await localCache.saveLandRecord(record);
        }
      }
    } catch (error) {
      console.error('Project data sync failed:', error);
    }
  }

  // Get sync status
  getSyncStatus() {
    return {
      isSyncing: this.isSyncing,
      lastSyncTime: this.lastSyncTime,
      hasUser: !!this.currentUser
    };
  }

  // Force sync now
  async forceSync() {
    await this.performSync();
  }
}

export const syncManager = new SyncManager();