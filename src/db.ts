// src/db.ts
import { IDBPDatabase, openDB } from 'idb';

const DB_NAME = 'roadic-db';
const DB_VERSION = 2;
const STORE_NAMES = ['library', 'playlist', 'cartwall', 'scheduler', 'settings', 'categorizedHandles'];

let dbPromise: Promise<IDBPDatabase> | null = null;

export const initDB = async () => {
    if (dbPromise) return dbPromise;
    dbPromise = openDB(DB_NAME, DB_VERSION, {
        upgrade(db, oldVersion) {
            if (oldVersion < 2) {
                // The old store 'fileSystemHandles' is no longer needed.
                // The new store 'categorizedHandles' will be created.
                if (db.objectStoreNames.contains('fileSystemHandles')) {
                    db.deleteObjectStore('fileSystemHandles');
                }
            }
            STORE_NAMES.forEach(name => {
                if (!db.objectStoreNames.contains(name)) {
                    db.createObjectStore(name);
                }
            });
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
