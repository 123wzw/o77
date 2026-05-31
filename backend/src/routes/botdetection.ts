import { Router, Request, Response } from 'express';
import { ServiceContainer } from '../core/ServiceContainer';
import { getFeatureDescriptions } from '../ml/featureExtractor';

const router = Router();
const container = ServiceContainer.getInstance();

router.post('/label', async (req: Request, res: Response) => {
  try {
    const { recordId, label, labeledBy, notes } = req.body;

    if (!recordId || !label) {
      return res.status(400).json({
        success: false,
        error: '缺少必要参数: recordId 和 label',
      });
    }

    if (!['bot', 'human'].includes(label)) {
      return res.status(400).json({
        success: false,
        error: 'label 必须是 "bot" 或 "human"',
      });
    }

    if (!container.isInitialized()) {
      return res.status(503).json({
        success: false,
        error: '服务尚未初始化',
      });
    }

    const db = container.getDb();
    const botDetector = container.getBotDetector();

    const record = await db.getFingerprintById(recordId);
    if (!record) {
      return res.status(404).json({
        success: false,
        error: `找不到记录: ${recordId}`,
      });
    }

    const sample = botDetector.addLabeledSample(
      recordId,
      record.fingerprint,
      record.score,
      label,
      labeledBy || 'manual',
      notes
    );

    res.json({
      success: true,
      data: {
        sample,
        totalSamples: botDetector.getStatus().labeledSamples,
      },
    });
  } catch (error) {
    console.error('标注失败:', error);
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

router.post('/train', async (req: Request, res: Response) => {
  try {
    if (!container.isInitialized()) {
      return res.status(503).json({
        success: false,
        error: '服务尚未初始化',
      });
    }

    const botDetector = container.getBotDetector();
    const status = botDetector.getStatus();

    if (status.labeledSamples < 10) {
      return res.status(400).json({
        success: false,
        error: `至少需要10个标注样本才能训练，当前有 ${status.labeledSamples} 个`,
      });
    }

    const metrics = await botDetector.train();

    res.json({
      success: true,
      data: {
        metrics,
        status: botDetector.getStatus(),
      },
    });
  } catch (error) {
    console.error('训练失败:', error);
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

router.get('/status', async (req: Request, res: Response) => {
  try {
    if (!container.isInitialized()) {
      return res.status(503).json({
        success: false,
        error: '服务尚未初始化',
      });
    }

    const botDetector = container.getBotDetector();
    const status = botDetector.getStatus();

    res.json({
      success: true,
      data: status,
    });
  } catch (error) {
    console.error('获取状态失败:', error);
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

router.get('/samples', async (req: Request, res: Response) => {
  try {
    if (!container.isInitialized()) {
      return res.status(503).json({
        success: false,
        error: '服务尚未初始化',
      });
    }

    const botDetector = container.getBotDetector();
    const samples = botDetector.getLabeledSamples();

    const page = parseInt(req.query.page as string) || 1;
    const pageSize = parseInt(req.query.pageSize as string) || 20;
    const label = req.query.label as string;

    let filtered = samples;
    if (label && ['bot', 'human'].includes(label)) {
      filtered = samples.filter((s) => s.label === label);
    }

    const start = (page - 1) * pageSize;
    const end = start + pageSize;
    const paginated = filtered.slice(start, end);

    res.json({
      success: true,
      data: {
        samples: paginated.map((s) => ({
          id: s.id,
          recordId: s.recordId,
          label: s.label,
          labeledAt: s.labeledAt,
          labeledBy: s.labeledBy,
          notes: s.notes,
          targetUrl: s.fingerprint.targetUrl,
          createdAt: s.fingerprint.timestamp,
        })),
        total: filtered.length,
        page,
        pageSize,
        totalPages: Math.ceil(filtered.length / pageSize),
      },
    });
  } catch (error) {
    console.error('获取样本失败:', error);
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

router.delete('/samples/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    if (!container.isInitialized()) {
      return res.status(503).json({
        success: false,
        error: '服务尚未初始化',
      });
    }

    const botDetector = container.getBotDetector();
    const deleted = botDetector.deleteLabeledSample(id);

    if (!deleted) {
      return res.status(404).json({
        success: false,
        error: `找不到样本: ${id}`,
      });
    }

    res.json({
      success: true,
      data: {
        deleted: true,
        remainingSamples: botDetector.getStatus().labeledSamples,
      },
    });
  } catch (error) {
    console.error('删除样本失败:', error);
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

router.post('/reset', async (req: Request, res: Response) => {
  try {
    if (!container.isInitialized()) {
      return res.status(503).json({
        success: false,
        error: '服务尚未初始化',
      });
    }

    const botDetector = container.getBotDetector();
    botDetector.reset();

    res.json({
      success: true,
      data: {
        message: '模型已重置，所有标注数据已清除',
      },
    });
  } catch (error) {
    console.error('重置模型失败:', error);
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

router.post('/generate-synthetic', async (req: Request, res: Response) => {
  try {
    const { count } = req.body;
    const sampleCount = count || 50;

    if (!container.isInitialized()) {
      return res.status(503).json({
        success: false,
        error: '服务尚未初始化',
      });
    }

    const botDetector = container.getBotDetector();
    const result = botDetector.generateSyntheticData(sampleCount);

    res.json({
      success: true,
      data: {
        message: `已生成 ${sampleCount} 条合成训练数据`,
        botSamples: result.bot,
        humanSamples: result.human,
        totalSamples: result.bot + result.human,
      },
    });
  } catch (error) {
    console.error('生成合成数据失败:', error);
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

router.get('/features', async (req: Request, res: Response) => {
  try {
    const features = getFeatureDescriptions();

    res.json({
      success: true,
      data: {
        features: Object.entries(features).map(([name, description]) => ({
          name,
          description,
        })),
        totalFeatures: Object.keys(features).length,
      },
    });
  } catch (error) {
    console.error('获取特征列表失败:', error);
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

router.post('/predict/:recordId', async (req: Request, res: Response) => {
  try {
    const { recordId } = req.params;

    if (!container.isInitialized()) {
      return res.status(503).json({
        success: false,
        error: '服务尚未初始化',
      });
    }

    const db = container.getDb();
    const botDetector = container.getBotDetector();

    const record = await db.getFingerprintById(recordId);
    if (!record) {
      return res.status(404).json({
        success: false,
        error: `找不到记录: ${recordId}`,
      });
    }

    const prediction = botDetector.predict(record.fingerprint, record.score);

    res.json({
      success: true,
      data: {
        recordId,
        prediction,
      },
    });
  } catch (error) {
    console.error('预测失败:', error);
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

export default router;
