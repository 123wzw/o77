import * as puppeteer from 'puppeteer';
import { ClusterStatus, CrawlTask, FingerprintRecord } from '../types/fingerprint';
import { FingerprintScoring } from '../fingerprint/scoring';
import { Database } from '../storage/Database';
export interface ClusterOptions {
    maxConcurrency?: number;
    headless?: boolean;
    defaultTimeout?: number;
    monitor?: boolean;
    puppeteerOptions?: puppeteer.LaunchOptions;
}
export declare class BrowserCluster {
    private cluster;
    private options;
    private scoring;
    private db;
    private mutex;
    private startedAt;
    private completedTasks;
    private failedTasks;
    private isInitialized;
    constructor(options: ClusterOptions | undefined, scoring: FingerprintScoring, db: Database);
    init(): Promise<void>;
    private taskHandler;
    private applyBrowserConfig;
    executeTask(task: CrawlTask): Promise<FingerprintRecord | null>;
    queueTask(task: CrawlTask): void;
    getIdle(): Promise<void>;
    getStatus(): ClusterStatus;
    close(): Promise<void>;
    isReady(): boolean;
}
//# sourceMappingURL=BrowserCluster.d.ts.map