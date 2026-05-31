import { Database } from '../storage/Database';
import { FingerprintScoring } from '../fingerprint/scoring';
import { BrowserCluster, ClusterOptions } from '../cluster/BrowserCluster';
import { CrawlerController } from '../crawler/CrawlerController';
import { BotDetector } from '../ml/BotDetector';
import winston from 'winston';

const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json()
  ),
  transports: [
    new winston.transports.Console(),
    new winston.transports.File({ filename: 'service-container.log' })
  ]
});

export class ServiceContainer {
  private static instance: ServiceContainer | null = null;
  private db: Database | null = null;
  private scoring: FingerprintScoring | null = null;
  private cluster: BrowserCluster | null = null;
  private crawler: CrawlerController | null = null;
  private botDetector: BotDetector | null = null;
  private initialized: boolean = false;

  private constructor() {}

  public static getInstance(): ServiceContainer {
    if (!ServiceContainer.instance) {
      ServiceContainer.instance = new ServiceContainer();
    }
    return ServiceContainer.instance;
  }

  public async init(clusterOptions?: ClusterOptions): Promise<void> {
    if (this.initialized) {
      logger.info('Services already initialized');
      return;
    }

    logger.info('Initializing service container...');

    this.db = new Database();
    logger.info('Database initialized');

    this.scoring = new FingerprintScoring();
    logger.info('FingerprintScoring initialized');

    this.botDetector = new BotDetector();
    logger.info('BotDetector initialized');

    this.cluster = new BrowserCluster(clusterOptions, this.scoring, this.db, this.botDetector);
    await this.cluster.init();
    logger.info('BrowserCluster initialized');

    this.crawler = new CrawlerController(this.cluster);
    logger.info('CrawlerController initialized');

    this.initialized = true;
    logger.info('All services initialized successfully');
  }

  public getDb(): Database {
    if (!this.db) {
      throw new Error('Database not initialized');
    }
    return this.db;
  }

  public getScoring(): FingerprintScoring {
    if (!this.scoring) {
      throw new Error('FingerprintScoring not initialized');
    }
    return this.scoring;
  }

  public getCluster(): BrowserCluster {
    if (!this.cluster) {
      throw new Error('BrowserCluster not initialized');
    }
    return this.cluster;
  }

  public getCrawler(): CrawlerController {
    if (!this.crawler) {
      throw new Error('CrawlerController not initialized');
    }
    return this.crawler;
  }

  public getBotDetector(): BotDetector {
    if (!this.botDetector) {
      throw new Error('BotDetector not initialized');
    }
    return this.botDetector;
  }

  public isInitialized(): boolean {
    return this.initialized;
  }

  public async shutdown(): Promise<void> {
    logger.info('Shutting down service container...');

    if (this.cluster) {
      await this.cluster.close();
    }

    this.db = null;
    this.scoring = null;
    this.cluster = null;
    this.crawler = null;
    this.initialized = false;

    logger.info('Service container shutdown complete');
  }
}
