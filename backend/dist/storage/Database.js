"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Database = void 0;
const fs_1 = require("fs");
const path_1 = require("path");
const async_mutex_1 = require("async-mutex");
class Database {
    constructor(dataDir = './data') {
        this.mutex = new async_mutex_1.Mutex();
        this.dataDir = dataDir;
        this.dbPath = (0, path_1.join)(dataDir, 'fingerprints.json');
        this.data = this.initializeDatabase();
    }
    initializeDatabase() {
        if (!(0, fs_1.existsSync)(this.dataDir)) {
            (0, fs_1.mkdirSync)(this.dataDir, { recursive: true });
        }
        if ((0, fs_1.existsSync)(this.dbPath)) {
            try {
                const rawData = (0, fs_1.readFileSync)(this.dbPath, 'utf-8');
                return JSON.parse(rawData);
            }
            catch (error) {
                console.error('Error reading database file:', error);
            }
        }
        const initialData = {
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
    saveToDisk(data) {
        try {
            const jsonString = JSON.stringify(data, null, 2);
            (0, fs_1.writeFileSync)(this.dbPath, jsonString, 'utf-8');
        }
        catch (error) {
            console.error('Error saving database:', error);
            throw error;
        }
    }
    async saveFingerprint(record) {
        const release = await this.mutex.acquire();
        try {
            this.data.fingerprints.push(record);
            this.data.metadata.updatedAt = Date.now();
            this.saveToDisk(this.data);
        }
        finally {
            release();
        }
    }
    async getAllFingerprints() {
        const release = await this.mutex.acquire();
        try {
            return [...this.data.fingerprints];
        }
        finally {
            release();
        }
    }
    async getFingerprintById(id) {
        const release = await this.mutex.acquire();
        try {
            return this.data.fingerprints.find(f => f.id === id);
        }
        finally {
            release();
        }
    }
    async getFingerprintsByTargetUrl(targetUrl) {
        const release = await this.mutex.acquire();
        try {
            return this.data.fingerprints.filter(f => f.targetUrl.includes(targetUrl));
        }
        finally {
            release();
        }
    }
    async getFingerprintsBySessionId(sessionId) {
        const release = await this.mutex.acquire();
        try {
            return this.data.fingerprints.filter(f => f.sessionId === sessionId);
        }
        finally {
            release();
        }
    }
    async getLatestFingerprints(limit = 10) {
        const release = await this.mutex.acquire();
        try {
            return [...this.data.fingerprints]
                .sort((a, b) => b.createdAt - a.createdAt)
                .slice(0, limit);
        }
        finally {
            release();
        }
    }
    async deleteFingerprint(id) {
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
        }
        finally {
            release();
        }
    }
    async clearAllFingerprints() {
        const release = await this.mutex.acquire();
        try {
            this.data.fingerprints = [];
            this.data.metadata.updatedAt = Date.now();
            this.saveToDisk(this.data);
        }
        finally {
            release();
        }
    }
    async getStats() {
        const release = await this.mutex.acquire();
        try {
            const now = Date.now();
            const dayMs = 24 * 60 * 60 * 1000;
            const weekMs = 7 * dayMs;
            const today = this.data.fingerprints.filter(f => now - f.createdAt < dayMs).length;
            const thisWeek = this.data.fingerprints.filter(f => now - f.createdAt < weekMs).length;
            const uniqueHashes = new Set(this.data.fingerprints.map(f => f.fingerprint.canvas?.hash || '')).size;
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
        }
        finally {
            release();
        }
    }
    async getScoreDistribution() {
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
        }
        finally {
            release();
        }
    }
    getDbPath() {
        return this.dbPath;
    }
}
exports.Database = Database;
//# sourceMappingURL=Database.js.map