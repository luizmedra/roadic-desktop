
// src/db.ts
import { IDBPDatabase, openDB, deleteDB } from 'idb';
import { PlaybackLogEntry, AILogEntry, RadioProgram, CommercialContract, MusicTag, ClockTemplate, FileTagRelation, LicenseData } from './types';

const DB_NAME = 'roadic-db';
const DB_VERSION = 13; 

let dbPromise: Promise<IDBPDatabase> | null = null;

export const initDB = (): Promise<IDBPDatabase> => {
    if (dbPromise) return dbPromise;
    dbPromise = openDB(DB_NAME, DB_VERSION, {
        upgrade(db, oldVersion, newVersion, transaction) {
            console.log(`Upgrading database from version ${oldVersion} to ${newVersion}`);
            
            // V12 Migration
            if (oldVersion < 12) {
                const storesToEnsure = [
                    { name: 'library', options: undefined, indexes: [] },
                    { name: 'playlist', options: undefined, indexes: [] },
                    { name: 'cartwall', options: undefined, indexes: [] },
                    { name: 'scheduler', options: undefined, indexes: [] },
                    { name: 'settings', options: undefined, indexes: [] },
                    { name: 'categorizedHandles', options: undefined, indexes: [] },
                    { name: 'playback_log', options: { keyPath: 'id' }, indexes: [{ name: 'timestamp', keyPath: 'timestamp' }] },
                    { name: 'radio_programs', options: { keyPath: 'id' }, indexes: [] },
                    { name: 'ai_logs', options: { keyPath: 'id' }, indexes: [{ name: 'timestamp', keyPath: 'timestamp' }] },
                    { name: 'commercial_contracts', options: { keyPath: 'id' }, indexes: [{ name: 'clientName', keyPath: 'clientName' }] },
                ];

                storesToEnsure.forEach(storeInfo => {
                    if (!db.objectStoreNames.contains(storeInfo.name)) {
                        const store = db.createObjectStore(storeInfo.name, storeInfo.options);
                        storeInfo.indexes.forEach(index => {
                            store.createIndex(index.name, index.keyPath);
                        });
                    }
                });
            }

            // V13 Migration (Roadic Pro)
            if (oldVersion < 13) {
                if (!db.objectStoreNames.contains('music_tags')) {
                    db.createObjectStore('music_tags', { keyPath: 'id' });
                }

                if (!db.objectStoreNames.contains('file_tags')) {
                    const fileTagsStore = db.createObjectStore('file_tags', { keyPath: 'path' });
                    if (!fileTagsStore.indexNames.contains('tagIds')) {
                        fileTagsStore.createIndex('tagIds', 'tagIds', { multiEntry: true });
                    }
                }

                if (!db.objectStoreNames.contains('clock_templates')) {
                    db.createObjectStore('clock_templates', { keyPath: 'id' });
                }
            }
        },
        blocked() {
            console.warn('DB blocked: older version needs to close');
        },
        blocking() {
            console.warn('DB blocking: closing to allow upgrade');
            if (dbPromise) {
                dbPromise.then(db => db.close());
                dbPromise = null;
            }
        },
        terminated() {
            console.error('DB terminated unexpectedly');
            dbPromise = null;
        }
    });
    return dbPromise;
};

// Generic wrapper
async function dbOperation<T>(
    operation: (db: IDBPDatabase) => Promise<T>,
    errorMessage: string
): Promise<T> {
    try {
        const db = await initDB();
        return await operation(db);
    } catch (error) {
        console.error(`${errorMessage}:`, error);
        throw error;
    }
}

// Basic CRUD operations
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

// Specific Store Functions
export const saveCategorizedPaths = (category: string, paths: string[]): Promise<void> => {
    return dbOperation(async db => {
        await db.put('categorizedHandles', paths, category);
    }, `Failed to save paths for category ${category}`);
};

export const loadCategorizedPaths = async (): Promise<Map<string, string[]>> => {
    return dbOperation(async db => {
        const tx = db.transaction('categorizedHandles', 'readonly');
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

export async function addLogEntry(entry: Omit<PlaybackLogEntry, 'id' | 'timestamp'>): Promise<string> {
    const timestamp = Date.now();
    const id = `${timestamp}-${Math.random().toString(36).substr(2, 9)}`;
    const fullEntry: PlaybackLogEntry = { ...entry, timestamp, id };
    await dbOperation(db => db.add('playback_log', fullEntry), 'Failed to add playback log entry');
    return id;
}

export const getLogsInRange = (startDate: Date, endDate: Date): Promise<PlaybackLogEntry[]> =>
    dbOperation(db => {
        const range = IDBKeyRange.bound(startDate.getTime(), endDate.getTime());
        return db.getAllFromIndex('playback_log', 'timestamp', range);
    }, 'Failed to get logs in range');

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
    return logs ? logs.reverse() : []; 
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

export const saveRadioProgram = (program: RadioProgram): Promise<void> => 
    dbOperation(async db => { await db.put('radio_programs', program); }, 'Failed to save radio program');

export const getAllRadioPrograms = (): Promise<RadioProgram[]> => 
    dbOperation(db => db.getAll('radio_programs'), 'Failed to get all radio programs');

export const deleteRadioProgram = (id: string): Promise<void> =>
    dbOperation(db => db.delete('radio_programs', id), 'Failed to delete radio program');

export const saveCommercialContract = (contract: CommercialContract): Promise<void> =>
    dbOperation(async db => { await db.put('commercial_contracts', contract); }, 'Failed to save commercial contract');

export const getAllCommercialContracts = (): Promise<CommercialContract[]> =>
    dbOperation(db => db.getAll('commercial_contracts'), 'Failed to get all commercial contracts');

export const deleteCommercialContract = (id: string): Promise<void> =>
    dbOperation(db => db.delete('commercial_contracts', id), 'Failed to delete commercial contract');

export const getCommercialContract = (id: string): Promise<CommercialContract | undefined> =>
    dbOperation(db => db.get('commercial_contracts', id), 'Failed to get commercial contract');

// --- ROADIC PRO: MUSIC TAGS & CLOCKS ---
export const saveMusicTag = (tag: MusicTag): Promise<void> =>
    dbOperation(async db => { await db.put('music_tags', tag); }, 'Failed to save music tag');

export const getAllMusicTags = (): Promise<MusicTag[]> =>
    dbOperation(db => db.getAll('music_tags'), 'Failed to get all music tags');

export const deleteMusicTag = (id: string): Promise<void> =>
    dbOperation(db => db.delete('music_tags', id), 'Failed to delete music tag');

export const saveFileTags = (path: string, tagIds: string[]): Promise<void> =>
    dbOperation(async db => {
        const relation: FileTagRelation = { path, tagIds };
        await db.put('file_tags', relation);
    }, 'Failed to save file tags');

export const getFileTags = (path: string): Promise<string[]> =>
    dbOperation(async db => {
        const relation = await db.get('file_tags', path) as FileTagRelation | undefined;
        return relation ? relation.tagIds : [];
    }, 'Failed to get file tags');

export const addTagsToPathBatch = async (paths: string[], tagIdsToAdd: string[]): Promise<void> => {
    return dbOperation(async db => {
        const tx = db.transaction('file_tags', 'readwrite');
        const store = tx.objectStore('file_tags');
        await Promise.all(paths.map(async (path) => {
            const existing = await store.get(path) as FileTagRelation | undefined;
            const currentTagIds = new Set(existing ? existing.tagIds : []);
            tagIdsToAdd.forEach(id => currentTagIds.add(id));
            await store.put({ path, tagIds: Array.from(currentTagIds) });
        }));
        await tx.done;
    }, 'Failed to add tags to batch');
};

export const getAllFileTagRelations = (): Promise<FileTagRelation[]> =>
    dbOperation(db => db.getAll('file_tags'), 'Failed to get all file tag relations');

export const getTagsForFile = async (path: string): Promise<MusicTag[]> => {
    try {
        const db = await initDB();
        const relation = await db.get('file_tags', path) as FileTagRelation | undefined;
        if (!relation || !relation.tagIds || relation.tagIds.length === 0) {
            return [];
        }
        const allTags = await db.getAll('music_tags') as MusicTag[];
        const tagMap = new Map(allTags.map(t => [t.id, t]));
        return relation.tagIds.map(id => tagMap.get(id)).filter((t): t is MusicTag => t !== undefined);
    } catch (e) {
        console.error("Error getting tags for file:", e);
        return [];
    }
};

export const getFilesByTagId = (tagId: string): Promise<string[]> =>
    dbOperation(async db => {
        const relations = await db.getAllFromIndex('file_tags', 'tagIds', tagId);
        return relations.map((r: FileTagRelation) => r.path);
    }, 'Failed to get files by tag id');

export const saveClockTemplate = (clock: ClockTemplate): Promise<void> =>
    dbOperation(async db => { await db.put('clock_templates', clock); }, 'Failed to save clock template');

export const getAllClockTemplates = (): Promise<ClockTemplate[]> =>
    dbOperation(db => db.getAll('clock_templates'), 'Failed to get all clock templates');

export const deleteClockTemplate = (id: string): Promise<void> =>
    dbOperation(db => db.delete('clock_templates', id), 'Failed to delete clock template');


// --- LICENSE MANAGEMENT ---
export const saveLicense = (license: LicenseData): Promise<void> =>
    setVal('settings', 'license', license);

export const getLicense = (): Promise<LicenseData | undefined> =>
    getVal<LicenseData>('settings', 'license');

// --- ROBUST BACKUP & RESTORE ---

export const exportAllData = async (): Promise<string> => {
    return dbOperation(async (db) => {
        const exportData: Record<string, any[]> = {};
        for (const storeName of db.objectStoreNames) {
            exportData[storeName] = await db.getAll(storeName);
        }
        return JSON.stringify(exportData);
    }, 'Failed to export data');
};

// REESCRITA ROBUSTA DE RESTAURAÇÃO (MÉTODO ADITIVO - SEM CLEAR)
// Tenta restaurar tabela por tabela de forma ADITIVA (Merge/Upsert).
// NUNCA limpa a tabela antes. Se o item do backup já existe, atualiza. Se não, cria.
// Se o backup de uma tabela estiver vazio, a tabela atual PERMANECE INTACTA.
export const importAllData = async (jsonString: string): Promise<void> => {
    let data: any;
    try {
        data = JSON.parse(jsonString);
    } catch (e) {
        throw new Error("O arquivo de backup não é um JSON válido.");
    }

    const db = await initDB();
    
    // Itera sobre as chaves do backup
    const backupStores = Object.keys(data);
    
    console.log("[Restore] Iniciando restauração ADITIVA (Merge)...");

    for (const storeName of backupStores) {
        if (!db.objectStoreNames.contains(storeName)) {
            console.warn(`[Restore] Tabela '${storeName}' não existe no banco atual. Ignorando.`);
            continue;
        }

        const items = data[storeName];
        if (!Array.isArray(items)) {
            console.warn(`[Restore] Dados inválidos para '${storeName}' (não é array).`);
            continue;
        }
        
        if (items.length === 0) {
             console.log(`[Restore] Backup da tabela '${storeName}' está vazio. Dados atuais preservados.`);
             continue;
        }

        try {
            const tx = db.transaction(storeName, 'readwrite');
            const store = tx.objectStore(storeName);
            
            console.log(`[Restore] Mesclando ${items.length} itens em '${storeName}'...`);
            
            // REMOVIDO: await store.clear(); -> Isso causava a perda de dados se o backup falhasse.
            
            for (const item of items) {
                // put() atualiza se existir, cria se não existir (Upsert)
                await store.put(item); 
            }
            
            await tx.done;
            console.log(`[Restore] Sucesso: '${storeName}' mesclada.`);
        } catch (err) {
            console.error(`[Restore] Erro ao mesclar tabela '${storeName}':`, err);
            // Não damos throw para permitir que outras tabelas sejam restauradas
        }
    }
    
    console.log("[Restore] Processo finalizado.");
};

// --- REPAIR FUNCTION ---
export const repairDB = async (): Promise<void> => {
    if (dbPromise) {
        dbPromise = null;
    }
    console.log(`[DB] Attempting to delete database: ${DB_NAME}`);
    await deleteDB(DB_NAME);
    console.log(`[DB] Database deleted successfully.`);
};
