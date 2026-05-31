"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const winston_1 = __importDefault(require("winston"));
const fingerprint_1 = __importDefault(require("./routes/fingerprint"));
const cluster_1 = __importDefault(require("./routes/cluster"));
const ServiceContainer_1 = require("./core/ServiceContainer");
const logger = winston_1.default.createLogger({
    level: process.env.LOG_LEVEL || 'info',
    format: winston_1.default.format.combine(winston_1.default.format.timestamp(), winston_1.default.format.json()),
    transports: [
        new winston_1.default.transports.Console({
            format: winston_1.default.format.combine(winston_1.default.format.colorize(), winston_1.default.format.simple())
        }),
        new winston_1.default.transports.File({ filename: 'app.log' })
    ]
});
const app = (0, express_1.default)();
const PORT = parseInt(process.env.PORT || '3001');
const container = ServiceContainer_1.ServiceContainer.getInstance();
app.use((0, cors_1.default)());
app.use(express_1.default.json({ limit: '10mb' }));
app.use(express_1.default.urlencoded({ extended: true }));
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
app.use('/api/fingerprint', fingerprint_1.default);
app.use('/api/cluster', cluster_1.default);
app.use((err, req, res, next) => {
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
        const clusterOptions = {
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
    }
    catch (error) {
        logger.error('Failed to start server:', error);
        process.exit(1);
    }
}
startServer();
exports.default = app;
//# sourceMappingURL=index.js.map