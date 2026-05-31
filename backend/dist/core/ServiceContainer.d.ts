import { Database } from '../storage/Database';
import { FingerprintScoring } from '../fingerprint/scoring';
import { BrowserCluster, ClusterOptions } from '../cluster/BrowserCluster';
import { CrawlerController } from '../crawler/CrawlerController';
export declare class ServiceContainer {
    private static instance;
    private db;
    private scoring;
    private cluster;
    private crawler;
    private initialized;
    private constructor();
    static getInstance(): ServiceContainer;
    init(clusterOptions?: ClusterOptions): Promise<void>;
    getDb(): Database;
    getScoring(): FingerprintScoring;
    getCluster(): BrowserCluster;
    getCrawler(): CrawlerController;
    isInitialized(): boolean;
    shutdown(): Promise<void>;
}
//# sourceMappingURL=ServiceContainer.d.ts.map