"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.BrowserCluster = void 0;
const puppeteer_cluster_1 = require("puppeteer-cluster");
const uuid_1 = require("uuid");
const async_mutex_1 = require("async-mutex");
const winston_1 = __importDefault(require("winston"));
const collector_1 = require("../fingerprint/collector");
const logger = winston_1.default.createLogger({
    level: 'info',
    format: winston_1.default.format.combine(winston_1.default.format.timestamp(), winston_1.default.format.json()),
    transports: [
        new winston_1.default.transports.Console(),
        new winston_1.default.transports.File({ filename: 'browser-cluster.log' })
    ]
});
class BrowserCluster {
    constructor(options = {}, scoring, db) {
        this.cluster = null;
        this.mutex = new async_mutex_1.Mutex();
        this.startedAt = 0;
        this.completedTasks = 0;
        this.failedTasks = 0;
        this.isInitialized = false;
        this.options = {
            maxConcurrency: options.maxConcurrency || 3,
            headless: options.headless !== false,
            defaultTimeout: options.defaultTimeout || 30000,
            monitor: options.monitor !== false,
            puppeteerOptions: options.puppeteerOptions || {}
        };
        this.scoring = scoring;
        this.db = db;
    }
    async init() {
        if (this.isInitialized) {
            logger.info('Cluster already initialized');
            return;
        }
        const release = await this.mutex.acquire();
        try {
            logger.info(`Initializing browser cluster with ${this.options.maxConcurrency} workers`);
            this.cluster = await puppeteer_cluster_1.Cluster.launch({
                concurrency: puppeteer_cluster_1.Cluster.CONCURRENCY_CONTEXT,
                maxConcurrency: this.options.maxConcurrency,
                monitor: this.options.monitor,
                timeout: this.options.defaultTimeout,
                puppeteerOptions: {
                    headless: this.options.headless,
                    args: [
                        '--no-sandbox',
                        '--disable-setuid-sandbox',
                        '--disable-dev-shm-usage',
                        '--disable-accelerated-2d-canvas',
                        '--no-first-run',
                        '--no-zygote',
                        '--disable-gpu'
                    ],
                    ...this.options.puppeteerOptions
                },
                retryLimit: 2,
                retryDelay: 1000
            });
            await this.cluster.task(this.taskHandler.bind(this));
            this.startedAt = Date.now();
            this.isInitialized = true;
            logger.info('Browser cluster initialized successfully');
        }
        catch (error) {
            logger.error('Failed to initialize cluster:', error);
            throw error;
        }
        finally {
            release();
        }
    }
    async taskHandler({ page, data }) {
        const sessionId = (0, uuid_1.v4)();
        const loggerContext = { taskId: data.id, sessionId, targetUrl: data.targetUrl };
        try {
            logger.info('Starting task', loggerContext);
            await this.applyBrowserConfig(page, data.browserConfig);
            const fingerprint = await (0, collector_1.collectFingerprint)(page, sessionId, data.targetUrl, this.options.defaultTimeout);
            const allRecords = await this.db.getAllFingerprints();
            const score = await this.scoring.calculateScore(fingerprint, allRecords.map(r => r.fingerprint));
            const record = {
                id: (0, uuid_1.v4)(),
                createdAt: Date.now(),
                fingerprint,
                score,
                targetUrl: data.targetUrl,
                browserConfig: data.browserConfig || {},
                sessionId
            };
            await this.db.saveFingerprint(record);
            this.completedTasks++;
            logger.info('Task completed successfully', {
                ...loggerContext,
                overallScore: score.overall,
                uniqueness: score.uniqueness
            });
            return record;
        }
        catch (error) {
            this.failedTasks++;
            logger.error('Task failed:', { ...loggerContext, error: error.message });
            throw error;
        }
    }
    async applyBrowserConfig(page, config) {
        if (!config)
            return;
        if (config.viewport) {
            await page.setViewport(config.viewport);
        }
        if (config.extraHeaders) {
            await page.setExtraHTTPHeaders(config.extraHeaders);
        }
        await page.evaluateOnNewDocument((config) => {
            if (config.userAgent) {
                Object.defineProperty(navigator, 'userAgent', {
                    get: () => config.userAgent
                });
            }
            if (config.locale) {
                Object.defineProperty(navigator, 'language', {
                    get: () => config.locale
                });
                Object.defineProperty(navigator, 'languages', {
                    get: () => [config.locale]
                });
            }
            if (config.timezoneId) {
                try {
                    Intl.DateTimeFormat.prototype.resolvedOptions = function () {
                        const original = new Intl.DateTimeFormat().resolvedOptions();
                        return { ...original, timeZone: config.timezoneId };
                    };
                }
                catch (e) { }
            }
            Object.defineProperty(navigator, 'webdriver', {
                get: () => false
            });
            Object.defineProperty(navigator, 'plugins', {
                get: () => {
                    const plugins = [
                        {
                            name: 'Chrome PDF Plugin',
                            filename: 'internal-pdf-viewer',
                            description: 'Portable Document Format',
                            version: ''
                        },
                        {
                            name: 'Chrome PDF Viewer',
                            filename: 'mhjfbmdgcfjbbpaeojofohoefgiehjai',
                            description: '',
                            version: ''
                        },
                        {
                            name: 'Native Client',
                            filename: 'internal-nacl-plugin',
                            description: '',
                            version: ''
                        }
                    ];
                    return plugins;
                }
            });
            Object.defineProperty(navigator, 'mimeTypes', {
                get: () => {
                    const mimeTypes = [
                        { type: 'application/pdf', suffixes: 'pdf', description: 'Portable Document Format' },
                        { type: 'application/x-google-chrome-pdf', suffixes: 'pdf', description: 'Portable Document Format' },
                        { type: 'application/x-nacl', suffixes: '', description: 'Native Client Executable' },
                        { type: 'application/x-pnacl', suffixes: '', description: 'Portable Native Client Executable' }
                    ];
                    return mimeTypes;
                }
            });
            Object.defineProperty(window, 'chrome', {
                get: () => ({
                    runtime: {},
                    loadTimes: () => ({})
                })
            });
            if (navigator.permissions) {
                Object.defineProperty(navigator.permissions, 'query', {
                    value: function (permission) {
                        if (permission.name === 'notifications') {
                            return Promise.resolve({ state: 'prompt' });
                        }
                        return Promise.resolve({ state: 'granted' });
                    }
                });
            }
        }, config);
    }
    async executeTask(task) {
        if (!this.cluster || !this.isInitialized) {
            throw new Error('Cluster not initialized');
        }
        try {
            const result = await this.cluster.execute(task);
            return result;
        }
        catch (error) {
            logger.error('Execute task error:', error);
            return null;
        }
    }
    queueTask(task) {
        if (!this.cluster || !this.isInitialized) {
            throw new Error('Cluster not initialized');
        }
        this.cluster.queue(task);
    }
    async getIdle() {
        if (this.cluster) {
            await this.cluster.idle();
        }
    }
    getStatus() {
        const clusterStats = this.cluster?.workers?.stats || {
            activeWorkers: 0,
            pendingTasks: 0
        };
        return {
            totalWorkers: this.options.maxConcurrency || 0,
            activeWorkers: clusterStats.activeWorkers || 0,
            pendingTasks: clusterStats.pendingTasks || 0,
            completedTasks: this.completedTasks,
            failedTasks: this.failedTasks,
            uptime: this.startedAt > 0 ? Date.now() - this.startedAt : 0
        };
    }
    async close() {
        const release = await this.mutex.acquire();
        try {
            if (this.cluster) {
                logger.info('Closing browser cluster');
                await this.cluster.close();
                this.cluster = null;
                this.isInitialized = false;
                logger.info('Browser cluster closed successfully');
            }
        }
        catch (error) {
            logger.error('Error closing cluster:', error);
        }
        finally {
            release();
        }
    }
    isReady() {
        return this.isInitialized && this.cluster !== null;
    }
}
exports.BrowserCluster = BrowserCluster;
//# sourceMappingURL=BrowserCluster.js.map