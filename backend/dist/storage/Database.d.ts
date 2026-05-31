import { FingerprintRecord } from '../types/fingerprint';
export interface DatabaseSchema {
    fingerprints: FingerprintRecord[];
    metadata: {
        version: string;
        createdAt: number;
        updatedAt: number;
    };
}
export declare class Database {
    private dataDir;
    private dbPath;
    private data;
    private mutex;
    constructor(dataDir?: string);
    private initializeDatabase;
    private saveToDisk;
    saveFingerprint(record: FingerprintRecord): Promise<void>;
    getAllFingerprints(): Promise<FingerprintRecord[]>;
    getFingerprintById(id: string): Promise<FingerprintRecord | undefined>;
    getFingerprintsByTargetUrl(targetUrl: string): Promise<FingerprintRecord[]>;
    getFingerprintsBySessionId(sessionId: string): Promise<FingerprintRecord[]>;
    getLatestFingerprints(limit?: number): Promise<FingerprintRecord[]>;
    deleteFingerprint(id: string): Promise<boolean>;
    clearAllFingerprints(): Promise<void>;
    getStats(): Promise<{
        total: number;
        today: number;
        thisWeek: number;
        uniqueHashes: number;
        avgScore: number;
        avgUniqueness: number;
    }>;
    getScoreDistribution(): Promise<{
        range: string;
        count: number;
    }[]>;
    getDbPath(): string;
}
//# sourceMappingURL=Database.d.ts.map