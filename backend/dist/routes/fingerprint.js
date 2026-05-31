"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const ServiceContainer_1 = require("../core/ServiceContainer");
const router = (0, express_1.Router)();
const container = ServiceContainer_1.ServiceContainer.getInstance();
router.post('/scan', async (req, res) => {
    try {
        const { targetUrl, browserConfig } = req.body;
        if (!targetUrl) {
            return res.status(400).json({
                success: false,
                error: 'targetUrl is required'
            });
        }
        const crawler = container.getCrawler();
        const result = await crawler.execute(targetUrl, browserConfig);
        if (!result) {
            return res.status(500).json({
                success: false,
                error: 'Failed to collect fingerprint'
            });
        }
        res.json({
            success: true,
            data: result
        });
    }
    catch (error) {
        console.error('Scan error:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});
router.post('/batch-scan', async (req, res) => {
    try {
        const { targetUrls, browserConfig, concurrency } = req.body;
        if (!targetUrls || !Array.isArray(targetUrls) || targetUrls.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'targetUrls must be a non-empty array'
            });
        }
        const crawler = container.getCrawler();
        const results = await crawler.batchExecute(targetUrls, browserConfig, concurrency || 3);
        res.json({
            success: true,
            data: {
                total: targetUrls.length,
                success: results.length,
                results
            }
        });
    }
    catch (error) {
        console.error('Batch scan error:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});
router.get('/records', async (req, res) => {
    try {
        const { limit, offset, targetUrl } = req.query;
        const db = container.getDb();
        let records;
        if (targetUrl) {
            records = await db.getFingerprintsByTargetUrl(targetUrl);
        }
        else {
            records = await db.getAllFingerprints();
        }
        const limitNum = parseInt(limit) || 50;
        const offsetNum = parseInt(offset) || 0;
        const sortedRecords = records
            .sort((a, b) => b.createdAt - a.createdAt)
            .slice(offsetNum, offsetNum + limitNum);
        res.json({
            success: true,
            data: {
                total: records.length,
                limit: limitNum,
                offset: offsetNum,
                items: sortedRecords
            }
        });
    }
    catch (error) {
        console.error('Get records error:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});
router.get('/records/latest', async (req, res) => {
    try {
        const { limit } = req.query;
        const db = container.getDb();
        const records = await db.getLatestFingerprints(parseInt(limit) || 10);
        res.json({
            success: true,
            data: records
        });
    }
    catch (error) {
        console.error('Get latest records error:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});
router.get('/records/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const db = container.getDb();
        const record = await db.getFingerprintById(id);
        if (!record) {
            return res.status(404).json({
                success: false,
                error: 'Record not found'
            });
        }
        res.json({
            success: true,
            data: record
        });
    }
    catch (error) {
        console.error('Get record error:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});
router.delete('/records/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const db = container.getDb();
        const deleted = await db.deleteFingerprint(id);
        if (!deleted) {
            return res.status(404).json({
                success: false,
                error: 'Record not found'
            });
        }
        res.json({
            success: true,
            message: 'Record deleted successfully'
        });
    }
    catch (error) {
        console.error('Delete record error:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});
router.get('/stats', async (req, res) => {
    try {
        const db = container.getDb();
        const stats = await db.getStats();
        const distribution = await db.getScoreDistribution();
        res.json({
            success: true,
            data: {
                ...stats,
                scoreDistribution: distribution
            }
        });
    }
    catch (error) {
        console.error('Get stats error:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});
router.get('/compare/:record1/:record2', async (req, res) => {
    try {
        const { record1, record2 } = req.params;
        const db = container.getDb();
        const scoring = container.getScoring();
        const r1 = await db.getFingerprintById(record1);
        const r2 = await db.getFingerprintById(record2);
        if (!r1 || !r2) {
            return res.status(404).json({
                success: false,
                error: 'One or both records not found'
            });
        }
        const hash1 = scoring.getCombinedHash(r1.fingerprint);
        const hash2 = scoring.getCombinedHash(r2.fingerprint);
        const differences = [];
        if (r1.fingerprint.canvas?.hash !== r2.fingerprint.canvas?.hash) {
            differences.push('Canvas fingerprint differs');
        }
        if (r1.fingerprint.webgl?.hash !== r2.fingerprint.webgl?.hash) {
            differences.push('WebGL fingerprint differs');
        }
        if (r1.fingerprint.audio?.hash !== r2.fingerprint.audio?.hash) {
            differences.push('Audio fingerprint differs');
        }
        if (r1.fingerprint.navigator?.userAgent !== r2.fingerprint.navigator?.userAgent) {
            differences.push('User agent differs');
        }
        if (r1.fingerprint.fonts?.hash !== r2.fingerprint.fonts?.hash) {
            differences.push('Font fingerprint differs');
        }
        if (JSON.stringify(r1.fingerprint.plugins) !== JSON.stringify(r2.fingerprint.plugins)) {
            differences.push('Plugins differ');
        }
        if (JSON.stringify(r1.fingerprint.screen) !== JSON.stringify(r2.fingerprint.screen)) {
            differences.push('Screen properties differ');
        }
        const similarity = hash1 === hash2 ? 100 : Math.max(0, 100 - differences.length * 15);
        res.json({
            success: true,
            data: {
                similarity,
                isIdentical: hash1 === hash2,
                differences,
                hash1,
                hash2,
                record1: r1,
                record2: r2
            }
        });
    }
    catch (error) {
        console.error('Compare error:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});
exports.default = router;
//# sourceMappingURL=fingerprint.js.map