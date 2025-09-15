// src/db.ts
import { IDBPDatabase, openDB } from 'idb';
import { PlaybackLogEntry } from './types';

const DB_NAME = 'roadic-db';
const DB_VERSION = 3; // Incremented version for new store
const STORE_NAMES = ['library', 'playlist', 'cartwall', 'scheduler', 'settings', 'categorizedHandles', 'playback_log'];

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
            // REMOVED: The generic forEach loop was causing issues by attempting to re-create
            // stores without proper configuration (like keyPath), leading to silent failures.
            // The versioned upgrade blocks above are the correct way to handle schema changes.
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
export async function addLogEntry(entry: Omit<PlaybackLogEntry, 'id' | 'timestamp'>): Promise<void> {
    try {
        const db = await initDB();
        const timestamp = Date.now();
        const fullEntry: PlaybackLogEntry = {
            ...entry,
            timestamp,
            id: `${timestamp}-${Math.random().toString(36).substr(2, 9)}`,
        };
        await db.add('playback_log', fullEntry);
    } catch (error) {
        console.error("Failed to add log entry:", error);
    }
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