import { CrawlTask, FingerprintRecord, BrowserConfig } from '../types/fingerprint';
import { BrowserCluster } from '../cluster/BrowserCluster';
export declare class CrawlerController {
    private cluster;
    private tasks;
    private mutex;
    constructor(cluster: BrowserCluster);
    createTask(targetUrl: string, browserConfig?: BrowserConfig, priority?: number): CrawlTask;
    executeTask(task: CrawlTask): Promise<FingerprintRecord | null>;
    queueTask(task: CrawlTask): void;
    execute(targetUrl: string, browserConfig?: BrowserConfig): Promise<FingerprintRecord | null>;
    batchExecute(targetUrls: string[], browserConfig?: BrowserConfig, concurrency?: number): Promise<FingerprintRecord[]>;
    batchQueue(targetUrls: string[], browserConfig?: BrowserConfig): Promise<string[]>;
    getTask(taskId: string): CrawlTask | undefined;
    getAllTasks(): CrawlTask[];
    getTasksByStatus(status: CrawlTask['status']): CrawlTask[];
    getPendingTasks(): CrawlTask[];
    waitForIdle(): Promise<void>;
    cancelTask(taskId: string): boolean;
    clearCompletedTasks(): number;
    getStats(): {
        total: number;
        pending: number;
        running: number;
        completed: number;
        failed: number;
    };
}
//# sourceMappingURL=CrawlerController.d.ts.map