"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CrawlerController = void 0;
const uuid_1 = require("uuid");
const async_mutex_1 = require("async-mutex");
const winston_1 = __importDefault(require("winston"));
const logger = winston_1.default.createLogger({
    level: 'info',
    format: winston_1.default.format.combine(winston_1.default.format.timestamp(), winston_1.default.format.json()),
    transports: [
        new winston_1.default.transports.Console(),
        new winston_1.default.transports.File({ filename: 'crawler-controller.log' })
    ]
});
class CrawlerController {
    constructor(cluster) {
        this.tasks = new Map();
        this.mutex = new async_mutex_1.Mutex();
        this.cluster = cluster;
    }
    createTask(targetUrl, browserConfig, priority = 0) {
        const task = {
            id: (0, uuid_1.v4)(),
            targetUrl,
            browserConfig,
            status: 'pending',
            priority,
            createdAt: Date.now()
        };
        this.tasks.set(task.id, task);
        logger.info('Created new crawl task', { taskId: task.id, targetUrl });
        return task;
    }
    async executeTask(task) {
        const release = await this.mutex.acquire();
        try {
            task.status = 'running';
            task.startedAt = Date.now();
            this.tasks.set(task.id, task);
            logger.info('Executing task', { taskId: task.id, targetUrl: task.targetUrl });
            const result = await this.cluster.executeTask(task);
            if (result) {
                task.status = 'completed';
                task.completedAt = Date.now();
                task.result = result;
                logger.info('Task completed', { taskId: task.id, score: result.score.overall });
            }
            else {
                task.status = 'failed';
                task.completedAt = Date.now();
                task.error = 'No result returned';
                logger.warn('Task returned no result', { taskId: task.id });
            }
            this.tasks.set(task.id, task);
            return result;
        }
        catch (error) {
            task.status = 'failed';
            task.completedAt = Date.now();
            task.error = error.message;
            this.tasks.set(task.id, task);
            logger.error('Task failed', { taskId: task.id, error: error.message });
            return null;
        }
        finally {
            release();
        }
    }
    queueTask(task) {
        task.status = 'pending';
        this.tasks.set(task.id, task);
        this.cluster.queueTask(task);
        logger.info('Task queued', { taskId: task.id, targetUrl: task.targetUrl });
    }
    async execute(targetUrl, browserConfig) {
        const task = this.createTask(targetUrl, browserConfig);
        return this.executeTask(task);
    }
    async batchExecute(targetUrls, browserConfig, concurrency = 3) {
        logger.info('Starting batch execution', { count: targetUrls.length, concurrency });
        const results = [];
        const executing = [];
        for (let i = 0; i < targetUrls.length; i++) {
            const url = targetUrls[i];
            const task = this.createTask(url, browserConfig, targetUrls.length - i);
            const promise = this.executeTask(task).then(result => {
                if (result) {
                    results.push(result);
                }
                return result;
            });
            executing.push(promise);
            if (executing.length >= concurrency) {
                await Promise.race(executing);
                const index = executing.findIndex(p => p === promise);
                if (index !== -1) {
                    executing.splice(index, 1);
                }
            }
        }
        await Promise.all(executing);
        logger.info('Batch execution completed', { total: targetUrls.length, success: results.length });
        return results;
    }
    async batchQueue(targetUrls, browserConfig) {
        logger.info('Starting batch queue', { count: targetUrls.length });
        const taskIds = [];
        for (let i = 0; i < targetUrls.length; i++) {
            const url = targetUrls[i];
            const task = this.createTask(url, browserConfig, targetUrls.length - i);
            this.queueTask(task);
            taskIds.push(task.id);
        }
        logger.info('Batch queue completed', { count: taskIds.length });
        return taskIds;
    }
    getTask(taskId) {
        return this.tasks.get(taskId);
    }
    getAllTasks() {
        return Array.from(this.tasks.values())
            .sort((a, b) => b.createdAt - a.createdAt);
    }
    getTasksByStatus(status) {
        return this.getAllTasks().filter(t => t.status === status);
    }
    getPendingTasks() {
        return this.getTasksByStatus('pending')
            .sort((a, b) => b.priority - a.priority || a.createdAt - b.createdAt);
    }
    async waitForIdle() {
        await this.cluster.getIdle();
    }
    cancelTask(taskId) {
        const task = this.tasks.get(taskId);
        if (task && task.status === 'pending') {
            task.status = 'failed';
            task.error = 'Cancelled by user';
            task.completedAt = Date.now();
            this.tasks.set(taskId, task);
            logger.info('Task cancelled', { taskId });
            return true;
        }
        return false;
    }
    clearCompletedTasks() {
        let removed = 0;
        for (const [id, task] of this.tasks) {
            if (task.status === 'completed' || task.status === 'failed') {
                this.tasks.delete(id);
                removed++;
            }
        }
        logger.info('Cleared completed tasks', { removed });
        return removed;
    }
    getStats() {
        const stats = {
            total: this.tasks.size,
            pending: 0,
            running: 0,
            completed: 0,
            failed: 0
        };
        for (const task of this.tasks.values()) {
            stats[task.status]++;
        }
        return stats;
    }
}
exports.CrawlerController = CrawlerController;
//# sourceMappingURL=CrawlerController.js.map