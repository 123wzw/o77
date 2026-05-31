import { v4 as uuidv4 } from 'uuid';
import { Mutex } from 'async-mutex';
import winston from 'winston';
import { CrawlTask, FingerprintRecord, BrowserConfig } from '../types/fingerprint';
import { BrowserCluster } from '../cluster/BrowserCluster';

const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json()
  ),
  transports: [
    new winston.transports.Console(),
    new winston.transports.File({ filename: 'crawler-controller.log' })
  ]
});

export class CrawlerController {
  private cluster: BrowserCluster;
  private tasks: Map<string, CrawlTask> = new Map();
  private mutex: Mutex = new Mutex();

  constructor(cluster: BrowserCluster) {
    this.cluster = cluster;
  }

  public createTask(
    targetUrl: string,
    browserConfig?: BrowserConfig,
    priority: number = 0
  ): CrawlTask {
    const task: CrawlTask = {
      id: uuidv4(),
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

  public async executeTask(task: CrawlTask): Promise<FingerprintRecord | null> {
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
      } else {
        task.status = 'failed';
        task.completedAt = Date.now();
        task.error = 'No result returned';
        logger.warn('Task returned no result', { taskId: task.id });
      }

      this.tasks.set(task.id, task);
      return result;
    } catch (error) {
      task.status = 'failed';
      task.completedAt = Date.now();
      task.error = (error as Error).message;
      this.tasks.set(task.id, task);
      logger.error('Task failed', { taskId: task.id, error: (error as Error).message });
      return null;
    } finally {
      release();
    }
  }

  public queueTask(task: CrawlTask): void {
    task.status = 'pending';
    this.tasks.set(task.id, task);
    this.cluster.queueTask(task);
    logger.info('Task queued', { taskId: task.id, targetUrl: task.targetUrl });
  }

  public async execute(
    targetUrl: string,
    browserConfig?: BrowserConfig
  ): Promise<FingerprintRecord | null> {
    const task = this.createTask(targetUrl, browserConfig);
    return this.executeTask(task);
  }

  public async batchExecute(
    targetUrls: string[],
    browserConfig?: BrowserConfig,
    concurrency: number = 3
  ): Promise<FingerprintRecord[]> {
    logger.info('Starting batch execution', { count: targetUrls.length, concurrency });

    const results: FingerprintRecord[] = [];
    const executing: Promise<FingerprintRecord | null>[] = [];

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

  public async batchQueue(
    targetUrls: string[],
    browserConfig?: BrowserConfig
  ): Promise<string[]> {
    logger.info('Starting batch queue', { count: targetUrls.length });

    const taskIds: string[] = [];

    for (let i = 0; i < targetUrls.length; i++) {
      const url = targetUrls[i];
      const task = this.createTask(url, browserConfig, targetUrls.length - i);
      this.queueTask(task);
      taskIds.push(task.id);
    }

    logger.info('Batch queue completed', { count: taskIds.length });
    return taskIds;
  }

  public getTask(taskId: string): CrawlTask | undefined {
    return this.tasks.get(taskId);
  }

  public getAllTasks(): CrawlTask[] {
    return Array.from(this.tasks.values())
      .sort((a, b) => b.createdAt - a.createdAt);
  }

  public getTasksByStatus(status: CrawlTask['status']): CrawlTask[] {
    return this.getAllTasks().filter(t => t.status === status);
  }

  public getPendingTasks(): CrawlTask[] {
    return this.getTasksByStatus('pending')
      .sort((a, b) => b.priority - a.priority || a.createdAt - b.createdAt);
  }

  public async waitForIdle(): Promise<void> {
    await this.cluster.getIdle();
  }

  public cancelTask(taskId: string): boolean {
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

  public clearCompletedTasks(): number {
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

  public getStats(): {
    total: number;
    pending: number;
    running: number;
    completed: number;
    failed: number;
  } {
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
