import { db, Project, Raiyat, LandRecord, Payment } from './offline-db';

interface ConflictItem {
  type: 'project' | 'raiyat' | 'landRecord' | 'payment';
  localId: string;
  serverId?: string;
  localData: any;
  serverData?: any;
  conflict: 'timestamp' | 'data' | 'deleted';
}

class ConflictResolver {
  // Detect conflicts between local and server data
  async detectConflicts(serverData: any[], table: string): Promise<ConflictItem[]> {
    const conflicts: ConflictItem[] = [];
    const tableMap: any = {
      'projects': db.projects,
      'raiyat': db.raiyat,
      'landRecords': db.landRecords,
      'payments': db.payments
    };
    
    if (!tableMap[table]) return conflicts;
    
    for (const serverItem of serverData) {
      const localItem = await tableMap[table].get(serverItem.id);
      
      if (localItem && localItem.isDirty) {
        // Check if local and server data differ
        const hasDataConflict = this.hasDataChanged(localItem, serverItem);
        const hasTimestampConflict = new Date(localItem.updatedAt) > new Date(serverItem.updatedAt);
        
        if (hasDataConflict || hasTimestampConflict) {
          conflicts.push({
            type: table as any,
            localId: localItem.id,
            serverId: serverItem.id,
            localData: localItem,
            serverData: serverItem,
            conflict: hasDataConflict ? 'data' : 'timestamp'
          });
        }
      }
    }
    
    return conflicts;
  }
  
  // Check if data has changed between local and server
  private hasDataChanged(localItem: any, serverItem: any): boolean {
    // Compare relevant fields (excluding sync-related fields)
    const fieldsToCompare = this.getFieldsToCompare(localItem);
    
    for (const field of fieldsToCompare) {
      if (localItem[field] !== serverItem[field]) {
        return true;
      }
    }
    
    return false;
  }
  
  // Get fields to compare for conflict detection
  private getFieldsToCompare(item: any): string[] {
    const baseFields = ['name', 'email', 'mobile', 'address'];
    
    switch (item) {
      case 'project':
        return ['name', 'userId'];
      case 'raiyat':
        return ['name', 'color', 'projectId'];
      case 'landRecord':
        return [
          'timestamp', 'jamabandiNumber', 'khataNumber', 'khesraNumber',
          'rakwa', 'uttar', 'dakshin', 'purab', 'paschim', 'remarks',
          'raiyatId', 'projectId'
        ];
      case 'payment':
        return [
          'projectId', 'totalAmount', 'receivedAmount', 'pendingAmount',
          'paymentDate', 'status', 'paymentType', 'description'
        ];
      default:
        return baseFields;
    }
  }
  
  // Resolve conflicts using different strategies
  async resolveConflict(conflict: ConflictItem, strategy: 'local' | 'server' | 'merge'): Promise<any> {
    switch (strategy) {
      case 'local':
        // Keep local changes, mark server for update
        return conflict.localData;
        
      case 'server':
        // Accept server changes, update local
        await this.updateLocalWithServer(conflict);
        return conflict.serverData;
        
      case 'merge':
        // Attempt intelligent merge
        return await this.mergeData(conflict);
        
      default:
        return conflict.localData;
    }
  }
  
  // Update local data with server data
  private async updateLocalWithServer(conflict: ConflictItem): Promise<void> {
    const tableMap: any = {
      'project': db.projects,
      'raiyat': db.raiyat,
      'landRecord': db.landRecords,
      'payment': db.payments
    };
    
    if (tableMap[conflict.type] && conflict.serverData) {
      await tableMap[conflict.type].update(conflict.localId, {
        ...conflict.serverData,
        isDirty: false,
        lastSync: new Date().toISOString()
      });
    }
  }
  
  // Intelligent merge of conflicting data
  private async mergeData(conflict: ConflictItem): Promise<any> {
    if (!conflict.serverData) return conflict.localData;
    
    const merged = { ...conflict.localData };
    
    // Use most recent timestamp for updated field
    const localTime = new Date(conflict.localData.updatedAt);
    const serverTime = new Date(conflict.serverData.updatedAt);
    
    // For different types of data, use different merge strategies
    switch (conflict.type) {
      case 'project':
      case 'raiyat':
        // For simple entities, prefer most recent
        if (serverTime > localTime) {
          merged.name = conflict.serverData.name;
        }
        break;
        
      case 'landRecord':
        // For land records, merge fields intelligently
        if (serverTime > localTime) {
          // Update server fields if local is empty
          const fields = ['jamabandiNumber', 'khataNumber', 'rakwa', 'uttar', 'dakshin', 'purab', 'paschim', 'remarks'];
          for (const field of fields) {
            if (!merged[field] && conflict.serverData[field]) {
              merged[field] = conflict.serverData[field];
            }
          }
        }
        break;
        
      case 'payment':
        // For payments, prefer most recent amounts
        if (serverTime > localTime) {
          merged.totalAmount = conflict.serverData.totalAmount;
          merged.receivedAmount = conflict.serverData.receivedAmount;
          merged.pendingAmount = conflict.serverData.pendingAmount;
          merged.status = conflict.serverData.status;
        }
        break;
    }
    
    // Update timestamp to now
    merged.updatedAt = new Date().toISOString();
    
    // Update local with merged data
    const tableMap: any = {
      'project': db.projects,
      'raiyat': db.raiyat,
      'landRecord': db.landRecords,
      'payment': db.payments
    };
    
    if (tableMap[conflict.type]) {
      await tableMap[conflict.type].update(conflict.localId, merged);
    }
    
    return merged;
  }
  
  // Auto-resolve conflicts using default strategy
  async autoResolveConflicts(conflicts: ConflictItem[]): Promise<void> {
    for (const conflict of conflicts) {
      // Default strategy: prefer local changes (user's input)
      await this.resolveConflict(conflict, 'local');
    }
  }
}

export const conflictResolver = new ConflictResolver();