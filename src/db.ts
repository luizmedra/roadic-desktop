// src/db.ts
import { IDBPDatabase, openDB } from 'idb';
import { PlaybackLogEntry, AILogEntry, RadioProgram, CommercialContract } from './types';

const DB_NAME = 'roadic-db';
const DB_VERSION = 6; // Incremented version for new store
const STORE_NAMES = ['library', 'playlist', 'cartwall', 'scheduler', 'settings', 'playback_log', 'radio_programs', 'ai_logs', 'commercial_contracts'];

let dbPromise: Promise<IDBPDatabase> | null = null;

export const initDB = async () => {
    if (dbPromise) return dbPromise;
    dbPromise = openDB(DB_NAME, DB_VERSION, {
        upgrade(db, oldVersion) {
            // Create stores based on version increments for proper schema management
            if (oldVersion < 1) {
                if (!db.objectStoreNames.contains('library')) db.createObjectStore('library');
                if (!db.objectStoreNames.contains('playlist')) db.createObjectStore('playlist');
                if (!db.objectStoreNames.contains('cartwall')) db.createObjectStore('cartwall');
                if (!db.objectStoreNames.contains('scheduler')) db.createObjectStore('scheduler');
                if (!db.objectStoreNames.contains('settings')) db.createObjectStore('settings');
            }
             if (oldVersion < 2) {
                if (db.objectStoreNames.contains('fileSystemHandles')) {
                    db.deleteObjectStore('fileSystemHandles');
                }
                 // This store is now obsolete with the path-based approach, but we leave the logic
                 // for users upgrading from this specific version.
                if (!db.objectStoreNames.contains('categorizedHandles')) {
                    db.createObjectStore('categorizedHandles');
                }
            }
             if (oldVersion < 3) {
                if (!db.objectStoreNames.contains('playback_log')) {
                    const logStore = db.createObjectStore('playback_log', { keyPath: 'id' });
                    logStore.createIndex('timestamp', 'timestamp');
                }
            }
            if (oldVersion < 4) {
                 if (!db.objectStoreNames.contains('radio_programs')) {
                    db.createObjectStore('radio_programs', { keyPath: 'id' });
                 }
                 if (!db.objectStoreNames.contains('ai_logs')) {
                    const logStore = db.createObjectStore('ai_logs', { keyPath: 'id' });
                    logStore.createIndex('timestamp', 'timestamp');
                 }
            }
             if (oldVersion < 5) {
                 if (!db.objectStoreNames.contains('commercial_contracts')) {
                    const contractStore = db.createObjectStore('commercial_contracts', { keyPath: 'id' });
                    contractStore.createIndex('clientName', 'clientName');
                 }
            }
            if (oldVersion < 6) {
                // The 'categorizedHandles' store is no longer needed as we now store paths directly
                // in the 'settings' store. This migration cleans up the old store if it exists.
                if (db.objectStoreNames.contains('categorizedHandles')) {
                    db.deleteObjectStore('categorizedHandles');
                }
            }
        },
    });
    return dbPromise;
};

export async function setVal<T>(storeName: string, key: string, val: T): Promise<void> {
    try {
        const db = await initDB();
        await db.put(storeName, val, key);
    } catch (error) {
        console.error(`Failed to set value in ${storeName}:`, error);
    }
}

export async function getVal<T>(storeName: string, key: string): Promise<T | undefined> {
    try {
        const db = await initDB();
        return await db.get(storeName, key);
    } catch (error) {
        console.error(`Failed to get value from ${storeName}:`, error);
        return undefined;
    }
}

export async function deleteVal(storeName: string, key: string): Promise<void> {
    try {
        const db = await initDB();
        await db.delete(storeName, key);
    } catch (error) {
        console.error(`Failed to delete value from ${storeName}:`, error);
    }
}

export async function getAllVals<T>(storeName: string): Promise<T[]> {
    try {
        const db = await initDB();
        return await db.getAll(storeName);
    } catch (error) {
        console.error(`Failed to get all values from ${storeName}:`, error);
        return [];
    }
}

export async function getAllKeys(storeName: string): Promise<IDBValidKey[]> {
    try {
        const db = await initDB();
        return await db.getAllKeys(storeName);
    } catch (error) {
        console.error(`Failed to get all keys from ${storeName}:`, error);
        return [];
    }
}


export async function clearStore(storeName: string): Promise<void> {
    try {
        const db = await initDB();
        await db.clear(storeName);
    } catch (error) {
        console.error(`Failed to clear store ${storeName}:`, error);
    }
}

// --- LOGGING FUNCTIONS ---
export async function addLogEntry(entry: Omit<PlaybackLogEntry, 'id' | 'timestamp'>): Promise<string> {
    const db = await initDB();
    const timestamp = Date.now();
    const id = `${timestamp}-${Math.random().toString(36).substr(2, 9)}`;
    const fullEntry: PlaybackLogEntry = {
        ...entry,
        timestamp,
        id,
    };
    await db.add('playback_log', fullEntry);
    return id;
}


export async function getLogsInRange(startDate: Date, endDate: Date): Promise<PlaybackLogEntry[]> {
    try {
        const db = await initDB();
        const range = IDBKeyRange.bound(startDate.getTime(), endDate.getTime());
        return await db.getAllFromIndex('playback_log', 'timestamp', range);
    } catch (error) {
        console.error("Failed to get logs in range:", error);
        return [];
    }
}


// --- AI LOG FUNCTIONS ---
export async function addAILogEntry(entry: Omit<AILogEntry, 'id' | 'timestamp'>): Promise<void> {
    const db = await initDB();
    const timestamp = Date.now();
    const fullEntry: AILogEntry = {
        ...entry,
        timestamp,
        id: `${timestamp}-${Math.random().toString(36).substr(2, 9)}`,
    };
    await db.add('ai_logs', fullEntry);
}

export async function getAllAILogs(): Promise<AILogEntry[]> {
    const db = await initDB();
    const allLogs = await db.getAllFromIndex('ai_logs', 'timestamp');
    return allLogs.reverse(); // Most recent first
}

export async function clearAILogs(): Promise<void> {
    const db = await initDB();
    await db.clear('ai_logs');
}

export async function deleteAILogsInRange(startDate: Date, endDate: Date): Promise<void> {
    const db = await initDB();
    const range = IDBKeyRange.bound(startDate.getTime(), endDate.getTime());
    const tx = db.transaction('ai_logs', 'readwrite');
    const index = tx.store.index('timestamp');
    let cursor = await index.openCursor(range);
    while (cursor) {
        cursor.delete();
        cursor = await cursor.continue();
    }
    await tx.done;
}


// --- RADIO PROGRAM FUNCTIONS ---
export async function saveRadioProgram(program: RadioProgram): Promise<void> {
    const db = await initDB();
    await db.put('radio_programs', program);
}

export async function getAllRadioPrograms(): Promise<RadioProgram[]> {
    const db = await initDB();
    return await db.getAll('radio_programs');
}

export async function deleteRadioProgram(id: string): Promise<void> {
    const db = await initDB();
    await db.delete('radio_programs', id);
}

// --- COMMERCIAL CONTRACT FUNCTIONS ---
export async function saveCommercialContract(contract: CommercialContract): Promise<void> {
    const db = await initDB();
    await db.put('commercial_contracts', contract);
}

export async function getAllCommercialContracts(): Promise<CommercialContract[]> {
    const db = await initDB();
    return await db.getAll('commercial_contracts');
}

export async function deleteCommercialContract(id: string): Promise<void> {
    const db = await initDB();
    await db.delete('commercial_contracts', id);
}

export async function getCommercialContract(id: string): Promise<CommercialContract | undefined> {
    const db = await initDB();
    return await db.get('commercial_contracts', id);
}
