// src/db.ts
import { IDBPDatabase, openDB, deleteDB } from 'idb';
import { PlaybackLogEntry, AILogEntry, RadioProgram, CommercialContract } from './types';

const DB_NAME = 'roadic-db';
const DB_VERSION = 12;

let dbPromise: Promise<IDBPDatabase> | null = null;

export const initDB = (): Promise<IDBPDatabase> => {
    if (dbPromise) return dbPromise;
    dbPromise = openDB(DB_NAME, DB_VERSION, {
        upgrade(db, oldVersion) {
            console.log(`Upgrading database from version ${oldVersion} to ${DB_VERSION}`);

            const storesToCreate: { name: string, options?: IDBObjectStoreParameters, indexes?: { name: string, keyPath: string }[] }[] = [
                { name: 'library' },
                { name: 'playlist' },
                { name: 'cartwall' },
                { name: 'scheduler' },
                { name: 'settings' },
                { name: 'playback_log', options: { keyPath: 'id' }, indexes: [{ name: 'timestamp', keyPath: 'timestamp' }] },
                { name: 'radio_programs', options: { keyPath: 'id' } },
                { name: 'ai_logs', options: { keyPath: 'id' }, indexes: [{ name: 'timestamp', keyPath: 'timestamp' }] },
                { name: 'commercial_contracts', options: { keyPath: 'id' }, indexes: [{ name: 'clientName', keyPath: 'clientName' }] },
            ];

            storesToCreate.forEach(storeInfo => {
                if (!db.objectStoreNames.contains(storeInfo.name)) {
                    const store = db.createObjectStore(storeInfo.name, storeInfo.options);
                    if (storeInfo.indexes) {
                        storeInfo.indexes.forEach(index => {
                            store.createIndex(index.name, index.keyPath);
                        });
                    }
                }
            });

            // Migration from FileSystemDirectoryHandle to native paths
            if (oldVersion < 12) {
                if (db.objectStoreNames.contains('categorizedHandles')) {
                    db.deleteObjectStore('categorizedHandles');
                }
                if (!db.objectStoreNames.contains('categorizedPaths')) {
                    db.createObjectStore('categorizedPaths');
                }
            }
        },
    });
    return dbPromise;
};

// Generic wrapper for database operations to ensure robust error handling
async function dbOperation<T>(
    operation: (db: IDBPDatabase) => Promise<T>,
    errorMessage: string
): Promise<T> {
    try {
        const db = await initDB();
        return await operation(db);
    } catch (error) {
        console.error(`${errorMessage}:`, error);
        // Throw the error up to the caller so it can be handled, for example by the main App component
        throw error;
    }
}


export const setVal = <T>(storeName: string, key: string, val: T): Promise<void> => 
    dbOperation(async db => { await db.put(storeName, val, key); }, `Failed to set value in ${storeName}`);

// FIX: Pass the generic type to the idb `get` method to ensure type safety.
export const getVal = <T>(storeName: string, key: string): Promise<T | undefined> =>
    dbOperation(db => db.get<T>(storeName, key), `Failed to get value from ${storeName}`);

export const deleteVal = (storeName: string, key: string): Promise<void> =>
    dbOperation(db => db.delete(storeName, key), `Failed to delete value from ${storeName}`);

// FIX: Pass the generic type to the idb `getAll` method to ensure type safety.
export const getAllVals = <T>(storeName: string): Promise<T[]> =>
    dbOperation(db => db.getAll<T>(storeName), `Failed to get all values from ${storeName}`);

export const getAllKeys = (storeName: string): Promise<IDBValidKey[]> =>
    dbOperation(db => db.getAllKeys(storeName), `Failed to get all keys from ${storeName}`);

export const clearStore = (storeName: string): Promise<void> =>
    dbOperation(db => db.clear(storeName), `Failed to clear store ${storeName}`);

// Functions to save and load categorized folder paths
export const saveCategorizedPaths = (
    category: string,
    paths: string[]
): Promise<void> => {
    return dbOperation(async db => {
        await db.put('categorizedPaths', paths, category);
    }, `Failed to save paths for category ${category}`);
};

export const loadCategorizedPaths = async (): Promise<Map<string, string[]>> => {
    return dbOperation(async db => {
        const tx = db.transaction('categorizedPaths', 'readonly');
        const store = tx.store;
        let cursor = await store.openCursor();
        const pathsMap = new Map<string, string[]>();
        while (cursor) {
            pathsMap.set(cursor.key as string, cursor.value as string[]);
            cursor = await cursor.continue();
        }
        await tx.done;
        return pathsMap;
    }, 'Failed to load categorized paths');
};


// --- LOGGING FUNCTIONS ---
export async function addLogEntry(entry: Omit<PlaybackLogEntry, 'id' | 'timestamp'>): Promise<string> {
    const timestamp = Date.now();
    const id = `${timestamp}-${Math.random().toString(36).substr(2, 9)}`;
    const fullEntry: PlaybackLogEntry = { ...entry, timestamp, id };
    const result = await dbOperation(db => db.add('playback_log', fullEntry), 'Failed to add playback log entry');
    return result as string;
}


// FIX: Pass the generic type to the idb `getAllFromIndex` method to ensure type safety.
export const getLogsInRange = (startDate: Date, endDate: Date): Promise<PlaybackLogEntry[]> =>
    dbOperation(db => {
        const range = IDBKeyRange.bound(startDate.getTime(), endDate.getTime());
        return db.getAllFromIndex<PlaybackLogEntry>('playback_log', 'timestamp', range);
    }, 'Failed to get logs in range');


// --- AI LOG FUNCTIONS ---
export const addAILogEntry = (entry: Omit<AILogEntry, 'id' | 'timestamp'>): Promise<void> =>
    dbOperation(async db => {
        const timestamp = Date.now();
        const fullEntry: AILogEntry = {
            ...entry,
            timestamp,
            id: `${timestamp}-${Math.random().toString(36).substr(2, 9)}`,
        };
        await db.add('ai_logs', fullEntry);
    }, 'Failed to add AI log entry');

// FIX: Pass the generic type to the idb `getAllFromIndex` method to ensure type safety.
export const getAllAILogs = async (): Promise<AILogEntry[]> => {
    const logs = await dbOperation<AILogEntry[]>(db => db.getAllFromIndex<AILogEntry>('ai_logs', 'timestamp'), 'Failed to get all AI logs');
    return logs ? logs.reverse() : []; // Most recent first
};

export const clearAILogs = (): Promise<void> => 
    dbOperation(db => db.clear('ai_logs'), 'Failed to clear AI logs');

export const deleteAILogsInRange = (startDate: Date, endDate: Date): Promise<void> => 
    dbOperation(async db => {
        const range = IDBKeyRange.bound(startDate.getTime(), endDate.getTime());
        const tx = db.transaction('ai_logs', 'readwrite');
        const index = tx.store.index('timestamp');
        let cursor = await index.openCursor(range);
        while (cursor) {
            cursor.delete();
            cursor = await cursor.continue();
        }
        await tx.done;
    }, 'Failed to delete AI logs in range');


// --- RADIO PROGRAM FUNCTIONS ---
export const saveRadioProgram = (program: RadioProgram): Promise<void> => 
    dbOperation(async db => { await db.put('radio_programs', program); }, 'Failed to save radio program');

// FIX: Pass the generic type to the idb `getAll` method to ensure type safety.
export const getAllRadioPrograms = (): Promise<RadioProgram[]> => 
    dbOperation(db => db.getAll<RadioProgram>('radio_programs'), 'Failed to get all radio programs');

export const deleteRadioProgram = (id: string): Promise<void> =>
    dbOperation(db => db.delete('radio_programs', id), 'Failed to delete radio program');

// --- COMMERCIAL CONTRACT FUNCTIONS ---
export const saveCommercialContract = (contract: CommercialContract): Promise<void> =>
    dbOperation(async db => { await db.put('commercial_contracts', contract); }, 'Failed to save commercial contract');

// FIX: Pass the generic type to the idb `getAll` method to ensure type safety.
export const getAllCommercialContracts = (): Promise<CommercialContract[]> =>
    dbOperation(db => db.getAll<CommercialContract>('commercial_contracts'), 'Failed to get all commercial contracts');

export const deleteCommercialContract = (id: string): Promise<void> =>
    dbOperation(db => db.delete('commercial_contracts', id), 'Failed to delete commercial contract');

// FIX: Pass the generic type to the idb `get` method to ensure type safety.
export const getCommercialContract = (id: string): Promise<CommercialContract | undefined> =>
    dbOperation(db => db.get<CommercialContract>('commercial_contracts', id), 'Failed to get commercial contract');

// --- REPAIR FUNCTION ---
export const repairDB = async (): Promise<void> => {
    if (dbPromise) {
        // Since the promise has rejected, there is no open connection to close.
        // We can simply nullify the promise and proceed with deletion.
        dbPromise = null;
    }
    console.log(`[DB] Attempting to delete database: ${DB_NAME}`);
    await deleteDB(DB_NAME);
    console.log(`[DB] Database deleted successfully.`);
};