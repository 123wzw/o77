import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'fs';
import { join } from 'path';
import { Mutex } from 'async-mutex';
import { FingerprintRecord } from '../types/fingerprint';

export interface DatabaseSchema {
  fingerprints: FingerprintRecord[];
  metadata: {
    version: string;
    createdAt: number;
    updatedAt: number;
  };
}

export class Database {
  private dataDir: string;
  private dbPath: string;
  private data: DatabaseSchema;
  private mutex: Mutex = new Mutex();

  constructor(dataDir: string = './data') {
    this.dataDir = dataDir;
    this.dbPath = join(dataDir, 'fingerprints.json');
    this.data = this.initializeDatabase();
  }

  private initializeDatabase(): DatabaseSchema {
    if (!existsSync(this.dataDir)) {
      mkdirSync(this.dataDir, { recursive: true });
    }

    if (existsSync(this.dbPath)) {
      try {
        const rawData = readFileSync(this.dbPath, 'utf-8');
        return JSON.parse(rawData);
      } catch (error) {
        console.error('Error reading database file:', error);
      }
    }

    const initialData: DatabaseSchema = {
      fingerprints: [],
      metadata: {
        version: '1.0.0',
        createdAt: Date.now(),
        updatedAt: Date.now()
      }
    };

    this.saveToDisk(initialData);
    return initialData;
  }

  private saveToDisk(data: DatabaseSchema): void {
    try {
      const jsonString = JSON.stringify(data, null, 2);
      writeFileSync(this.dbPath, jsonString, 'utf-8');
    } catch (error) {
      console.error('Error saving database:', error);
      throw error;
    }
  }

  public async saveFingerprint(record: FingerprintRecord): Promise<void> {
    const release = await this.mutex.acquire();
    try {
      this.data.fingerprints.push(record);
      this.data.metadata.updatedAt = Date.now();
      this.saveToDisk(this.data);
    } finally {
      release();
    }
  }

  public async getAllFingerprints(): Promise<FingerprintRecord[]> {
    const release = await this.mutex.acquire();
    try {
      return [...this.data.fingerprints];
    } finally {
      release();
    }
  }

  public async getFingerprintById(id: string): Promise<FingerprintRecord | undefined> {
    const release = await this.mutex.acquire();
    try {
      return this.data.fingerprints.find(f => f.id === id);
    } finally {
      release();
    }
  }

  public async getFingerprintsByTargetUrl(targetUrl: string): Promise<FingerprintRecord[]> {
    const release = await this.mutex.acquire();
    try {
      return this.data.fingerprints.filter(f => f.targetUrl.includes(targetUrl));
    } finally {
      release();
    }
  }

  public async getFingerprintsBySessionId(sessionId: string): Promise<FingerprintRecord[]> {
    const release = await this.mutex.acquire();
    try {
      return this.data.fingerprints.filter(f => f.sessionId === sessionId);
    } finally {
      release();
    }
  }

  public async getLatestFingerprints(limit: number = 10): Promise<FingerprintRecord[]> {
    const release = await this.mutex.acquire();
    try {
      return [...this.data.fingerprints]
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, limit);
    } finally {
      release();
    }
  }

  public async deleteFingerprint(id: string): Promise<boolean> {
    const release = await this.mutex.acquire();
    try {
      const index = this.data.fingerprints.findIndex(f => f.id === id);
      if (index !== -1) {
        this.data.fingerprints.splice(index, 1);
        this.data.metadata.updatedAt = Date.now();
        this.saveToDisk(this.data);
        return true;
      }
      return false;
    } finally {
      release();
    }
  }

  public async clearAllFingerprints(): Promise<void> {
    const release = await this.mutex.acquire();
    try {
      this.data.fingerprints = [];
      this.data.metadata.updatedAt = Date.now();
      this.saveToDisk(this.data);
    } finally {
      release();
    }
  }

  public async getStats(): Promise<{
    total: number;
    today: number;
    thisWeek: number;
    uniqueHashes: number;
    avgScore: number;
    avgUniqueness: number;
  }> {
    const release = await this.mutex.acquire();
    try {
      const now = Date.now();
      const dayMs = 24 * 60 * 60 * 1000;
      const weekMs = 7 * dayMs;

      const today = this.data.fingerprints.filter(f => now - f.createdAt < dayMs).length;
      const thisWeek = this.data.fingerprints.filter(f => now - f.createdAt < weekMs).length;

      const uniqueHashes = new Set(
        this.data.fingerprints.map(f => f.fingerprint.canvas?.hash || '')
      ).size;

      const avgScore = this.data.fingerprints.length > 0
        ? this.data.fingerprints.reduce((sum, f) => sum + f.score.overall, 0) / this.data.fingerprints.length
        : 0;

      const avgUniqueness = this.data.fingerprints.length > 0
        ? this.data.fingerprints.reduce((sum, f) => sum + f.score.uniqueness, 0) / this.data.fingerprints.length
        : 0;

      return {
        total: this.data.fingerprints.length,
        today,
        thisWeek,
        uniqueHashes,
        avgScore: Math.round(avgScore * 100) / 100,
        avgUniqueness: Math.round(avgUniqueness * 100) / 100
      };
    } finally {
      release();
    }
  }

  public async getScoreDistribution(): Promise<{ range: string; count: number }[]> {
    const release = await this.mutex.acquire();
    try {
      const ranges = [
        { range: '0-20', min: 0, max: 20, count: 0 },
        { range: '20-40', min: 20, max: 40, count: 0 },
        { range: '40-60', min: 40, max: 60, count: 0 },
        { range: '60-80', min: 60, max: 80, count: 0 },
        { range: '80-100', min: 80, max: 100, count: 0 },
      ];

      for (const record of this.data.fingerprints) {
        const score = record.score.overall;
        for (const range of ranges) {
          if (score >= range.min && score < range.max) {
            range.count++;
            break;
          }
        }
      }

      return ranges.map(r => ({ range: r.range, count: r.count }));
    } finally {
      release();
    }
  }

  public getDbPath(): string {
    return this.dbPath;
  }
}
