// src/db.ts
import { IDBPDatabase, openDB, deleteDB } from 'idb';
import { PlaybackLogEntry, AILogEntry, RadioProgram, CommercialContract } from './types';

const DB_NAME = 'roadic-db';
const DB_VERSION = 11;

let dbPromise: Promise<IDBPDatabase> | null = null;

export const initDB = (): Promise<IDBPDatabase> => {
    if (dbPromise) return dbPromise;
    dbPromise = openDB(DB_NAME, DB_VERSION, {
        upgrade(db, oldVersion) {
            console.log(`Upgrading database from version ${oldVersion} to ${DB_VERSION}`);
            // The upgrade logic handles the creation of stores if they don't exist.
            const storesToCreate: { name: string, options?: IDBObjectStoreParameters, indexes?: { name: string, keyPath: string }[] }[] = [
                { name: 'library' },
                { name: 'playlist' },
                { name: 'cartwall' },
                { name: 'scheduler' },
                { name: 'settings' },
                { name: 'categorizedHandles' },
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

            // Specific migration logic for older versions if necessary
            if (oldVersion < 2 && db.objectStoreNames.contains('fileSystemHandles')) {
                db.deleteObjectStore('fileSystemHandles');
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


// FIX: The 'put' operation returns the key, but the function is typed to return void.
// Awaiting the operation and not returning a value fixes the type mismatch.
export const setVal = <T>(storeName: string, key: string, val: T): Promise<void> => 
    dbOperation(async db => { await db.put(storeName, val, key); }, `Failed to set value in ${storeName}`);

export const getVal = <T>(storeName: string, key: string): Promise<T | undefined> =>
    dbOperation(db => db.get(storeName, key) as Promise<T | undefined>, `Failed to get value from ${storeName}`);

export const deleteVal = (storeName: string, key: string): Promise<void> =>
    dbOperation(db => db.delete(storeName, key), `Failed to delete value from ${storeName}`);

export const getAllVals = <T>(storeName: string): Promise<T[]> =>
    dbOperation(db => db.getAll(storeName), `Failed to get all values from ${storeName}`);

export const getAllKeys = (storeName: string): Promise<IDBValidKey[]> =>
    dbOperation(db => db.getAllKeys(storeName), `Failed to get all keys from ${storeName}`);

export const clearStore = (storeName: string): Promise<void> =>
    dbOperation(db => db.clear(storeName), `Failed to clear store ${storeName}`);

// FIX: Add missing functions to save and load FileSystemDirectoryHandle objects for library categories.
// These functions are used by App.tsx to persist the user's library folder connections.
export const saveCategorizedHandles = (
    category: string,
    handles: FileSystemDirectoryHandle[]
): Promise<void> => {
    return dbOperation(async db => {
        await db.put('categorizedHandles', handles, category);
    }, `Failed to save handles for category ${category}`);
};

export const loadCategorizedHandles = async (): Promise<Map<string, FileSystemDirectoryHandle[]>> => {
    return dbOperation(async db => {
        const tx = db.transaction('categorizedHandles', 'readonly');
        const store = tx.store;
        let cursor = await store.openCursor();
        const handlesMap = new Map<string, FileSystemDirectoryHandle[]>();
        while (cursor) {
            // FIX: Explicitly cast cursor.key and cursor.value to ensure correct type inference for the Map.
            // This prevents cascading 'unknown' type errors in other parts of the application.
            handlesMap.set(cursor.key as string, cursor.value as FileSystemDirectoryHandle[]);
            cursor = await cursor.continue();
        }
        await tx.done;
        return handlesMap;
    }, 'Failed to load categorized handles');
};


// --- LOGGING FUNCTIONS ---
export async function addLogEntry(entry: Omit<PlaybackLogEntry, 'id' | 'timestamp'>): Promise<string> {
    const timestamp = Date.now();
    const id = `${timestamp}-${Math.random().toString(36).substr(2, 9)}`;
    const fullEntry: PlaybackLogEntry = { ...entry, timestamp, id };
    const result = await dbOperation(db => db.add('playback_log', fullEntry), 'Failed to add playback log entry');
    return result as string;
}


export const getLogsInRange = (startDate: Date, endDate: Date): Promise<PlaybackLogEntry[]> =>
    dbOperation(db => {
        const range = IDBKeyRange.bound(startDate.getTime(), endDate.getTime());
        return db.getAllFromIndex('playback_log', 'timestamp', range);
    }, 'Failed to get logs in range');


// --- AI LOG FUNCTIONS ---
// FIX: The 'add' operation returns the key, but the function is typed to return void.
// Awaiting the operation and not returning a value fixes the type mismatch.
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

export const getAllAILogs = async (): Promise<AILogEntry[]> => {
    const logs = await dbOperation<AILogEntry[]>(db => db.getAllFromIndex('ai_logs', 'timestamp'), 'Failed to get all AI logs');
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
// FIX: The 'put' operation returns the key, but the function is typed to return void.
// Awaiting the operation and not returning a value fixes the type mismatch.
export const saveRadioProgram = (program: RadioProgram): Promise<void> => 
    dbOperation(async db => { await db.put('radio_programs', program); }, 'Failed to save radio program');

export const getAllRadioPrograms = (): Promise<RadioProgram[]> => 
    dbOperation(db => db.getAll('radio_programs'), 'Failed to get all radio programs');

export const deleteRadioProgram = (id: string): Promise<void> =>
    dbOperation(db => db.delete('radio_programs', id), 'Failed to delete radio program');

// --- COMMERCIAL CONTRACT FUNCTIONS ---
// FIX: The 'put' operation returns the key, but the function is typed to return void.
// Awaiting the operation and not returning a value fixes the type mismatch.
export const saveCommercialContract = (contract: CommercialContract): Promise<void> =>
    dbOperation(async db => { await db.put('commercial_contracts', contract); }, 'Failed to save commercial contract');

export const getAllCommercialContracts = (): Promise<CommercialContract[]> =>
    dbOperation(db => db.getAll('commercial_contracts'), 'Failed to get all commercial contracts');

export const deleteCommercialContract = (id: string): Promise<void> =>
    dbOperation(db => db.delete('commercial_contracts', id), 'Failed to delete commercial contract');

export const getCommercialContract = (id: string): Promise<CommercialContract | undefined> =>
    dbOperation(db => db.get('commercial_contracts', id), 'Failed to get commercial contract');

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
