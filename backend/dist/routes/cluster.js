"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const ServiceContainer_1 = require("../core/ServiceContainer");
const router = (0, express_1.Router)();
const container = ServiceContainer_1.ServiceContainer.getInstance();
router.get('/status', (req, res) => {
    try {
        const cluster = container.getCluster();
        const crawler = container.getCrawler();
        const status = cluster.getStatus();
        const taskStats = crawler.getStats();
        res.json({
            success: true,
            data: {
                ...status,
                tasks: taskStats,
                isReady: cluster.isReady()
            }
        });
    }
    catch (error) {
        console.error('Get cluster status error:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});
router.get('/tasks', (req, res) => {
    try {
        const crawler = container.getCrawler();
        const { status } = req.query;
        let tasks;
        if (status) {
            tasks = crawler.getTasksByStatus(status);
        }
        else {
            tasks = crawler.getAllTasks();
        }
        res.json({
            success: true,
            data: tasks
        });
    }
    catch (error) {
        console.error('Get tasks error:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});
router.get('/tasks/:id', (req, res) => {
    try {
        const { id } = req.params;
        const crawler = container.getCrawler();
        const task = crawler.getTask(id);
        if (!task) {
            return res.status(404).json({
                success: false,
                error: 'Task not found'
            });
        }
        res.json({
            success: true,
            data: task
        });
    }
    catch (error) {
        console.error('Get task error:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});
router.post('/tasks/:id/cancel', (req, res) => {
    try {
        const { id } = req.params;
        const crawler = container.getCrawler();
        const cancelled = crawler.cancelTask(id);
        if (!cancelled) {
            return res.status(400).json({
                success: false,
                error: 'Task cannot be cancelled (already running or completed)'
            });
        }
        res.json({
            success: true,
            message: 'Task cancelled successfully'
        });
    }
    catch (error) {
        console.error('Cancel task error:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});
router.post('/tasks/clear', (req, res) => {
    try {
        const crawler = container.getCrawler();
        const removed = crawler.clearCompletedTasks();
        res.json({
            success: true,
            data: { removed }
        });
    }
    catch (error) {
        console.error('Clear tasks error:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});
exports.default = router;
//# sourceMappingURL=cluster.js.map