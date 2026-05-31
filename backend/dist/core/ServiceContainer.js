"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ServiceContainer = void 0;
const Database_1 = require("../storage/Database");
const scoring_1 = require("../fingerprint/scoring");
const BrowserCluster_1 = require("../cluster/BrowserCluster");
const CrawlerController_1 = require("../crawler/CrawlerController");
const winston_1 = __importDefault(require("winston"));
const logger = winston_1.default.createLogger({
    level: 'info',
    format: winston_1.default.format.combine(winston_1.default.format.timestamp(), winston_1.default.format.json()),
    transports: [
        new winston_1.default.transports.Console(),
        new winston_1.default.transports.File({ filename: 'service-container.log' })
    ]
});
class ServiceContainer {
    constructor() {
        this.db = null;
        this.scoring = null;
        this.cluster = null;
        this.crawler = null;
        this.initialized = false;
    }
    static getInstance() {
        if (!ServiceContainer.instance) {
            ServiceContainer.instance = new ServiceContainer();
        }
        return ServiceContainer.instance;
    }
    async init(clusterOptions) {
        if (this.initialized) {
            logger.info('Services already initialized');
            return;
        }
        logger.info('Initializing service container...');
        this.db = new Database_1.Database();
        logger.info('Database initialized');
        this.scoring = new scoring_1.FingerprintScoring();
        logger.info('FingerprintScoring initialized');
        this.cluster = new BrowserCluster_1.BrowserCluster(clusterOptions, this.scoring, this.db);
        await this.cluster.init();
        logger.info('BrowserCluster initialized');
        this.crawler = new CrawlerController_1.CrawlerController(this.cluster);
        logger.info('CrawlerController initialized');
        this.initialized = true;
        logger.info('All services initialized successfully');
    }
    getDb() {
        if (!this.db) {
            throw new Error('Database not initialized');
        }
        return this.db;
    }
    getScoring() {
        if (!this.scoring) {
            throw new Error('FingerprintScoring not initialized');
        }
        return this.scoring;
    }
    getCluster() {
        if (!this.cluster) {
            throw new Error('BrowserCluster not initialized');
        }
        return this.cluster;
    }
    getCrawler() {
        if (!this.crawler) {
            throw new Error('CrawlerController not initialized');
        }
        return this.crawler;
    }
    isInitialized() {
        return this.initialized;
    }
    async shutdown() {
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
exports.ServiceContainer = ServiceContainer;
ServiceContainer.instance = null;
//# sourceMappingURL=ServiceContainer.js.map