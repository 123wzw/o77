import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import winston from 'winston';
import fingerprintRoutes from './routes/fingerprint';
import clusterRoutes from './routes/cluster';
import botDetectionRoutes from './routes/botdetection';
import { ServiceContainer } from './core/ServiceContainer';
import { ClusterOptions } from './cluster/BrowserCluster';

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json()
  ),
  transports: [
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.simple()
      )
    }),
    new winston.transports.File({ filename: 'app.log' })
  ]
});

const app = express();
const PORT = parseInt(process.env.PORT || '3001');
const container = ServiceContainer.getInstance();

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    data: {
      status: 'ok',
      timestamp: Date.now(),
      clusterReady: container.isInitialized()
    }
  });
});

app.use('/api/fingerprint', fingerprintRoutes);
app.use('/api/cluster', clusterRoutes);
app.use('/api/bot-detection', botDetectionRoutes);

app.use((err: Error, req: express.Request, res: express.Response, next: express.NextFunction) => {
  logger.error('Unhandled error:', err);
  res.status(500).json({
    success: false,
    error: 'Internal server error',
    message: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
});

app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: 'Endpoint not found'
  });
});

async function startServer() {
  try {
    logger.info('Starting Fingerprint Test Platform Backend...');

    const clusterOptions: ClusterOptions = {
      maxConcurrency: parseInt(process.env.CLUSTER_SIZE || '3'),
      headless: process.env.HEADLESS !== 'false',
      defaultTimeout: parseInt(process.env.DEFAULT_TIMEOUT || '30000')
    };

    logger.info('Initializing service container...');
    await container.init(clusterOptions);
    logger.info('Service container initialized successfully');

    app.listen(PORT, () => {
      logger.info(`Server is running on port ${PORT}`);
      logger.info(`Health check: http://localhost:${PORT}/api/health`);
      logger.info(`API Base: http://localhost:${PORT}/api`);
    });

    process.on('SIGINT', async () => {
      logger.info('Received SIGINT, shutting down gracefully...');
      await container.shutdown();
      process.exit(0);
    });

    process.on('SIGTERM', async () => {
      logger.info('Received SIGTERM, shutting down gracefully...');
      await container.shutdown();
      process.exit(0);
    });

  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
}

startServer();

export default app;
