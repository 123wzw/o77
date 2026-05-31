import * as fs from 'fs';
import * as path from 'path';
import { RandomForestClassifier as RFClassifier } from 'ml-random-forest';
import { v4 as uuidv4 } from 'uuid';
import winston from 'winston';
import {
  FullFingerprint,
  FingerprintScore,
  BotPrediction,
  LabeledSample,
  ModelMetrics,
  ModelStatus,
} from '../types/fingerprint';
import { extractFeatures, getFeatureNames, getFeatureDescriptions } from './featureExtractor';

const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(winston.format.timestamp(), winston.format.json()),
  transports: [new winston.transports.Console()],
});

export interface BotDetectorOptions {
  numberOfTrees?: number;
  maxDepth?: number;
  minSamplesLeaf?: number;
  minSamplesSplit?: number;
  modelPath?: string;
  threshold?: number;
}

const DEFAULT_OPTIONS: Required<BotDetectorOptions> = {
  numberOfTrees: 100,
  maxDepth: 15,
  minSamplesLeaf: 5,
  minSamplesSplit: 10,
  modelPath: './data/bot-model.json',
  threshold: 0.5,
};

const HEURISTIC_RULES = [
  { name: 'webdriver_true', weight: 25, check: (v: Record<string, number>) => v['webdriver_value'] === 1 },
  { name: 'swiftshader', weight: 20, check: (v: Record<string, number>) => v['webgl_swiftshader'] === 1 },
  { name: 'ua_headless', weight: 15, check: (v: Record<string, number>) => v['ua_contains_headless'] === 1 },
  { name: 'no_plugins', weight: 15, check: (v: Record<string, number>) => v['plugins_count'] === 0 },
  { name: 'no_fonts', weight: 10, check: (v: Record<string, number>) => v['fonts_detected_count'] === 0 },
  { name: 'webdriver_present', weight: 10, check: (v: Record<string, number>) => v['webdriver_present'] === 1 },
  { name: 'canvas_error', weight: 8, check: (v: Record<string, number>) => v['canvas_hash_error'] === 1 },
  { name: 'webgl_error', weight: 8, check: (v: Record<string, number>) => v['webgl_hash_error'] === 1 },
  { name: 'no_hardware_concurrency', weight: 5, check: (v: Record<string, number>) => v['hardware_concurrency'] === 0 },
  { name: 'zero_device_memory', weight: 5, check: (v: Record<string, number>) => v['device_memory_present'] === 0 },
  { name: 'abnormal_cpu_cores', weight: 8, check: (v: Record<string, number>) => v['hardware_concurrency_normal'] === 0 },
  { name: 'zero_screen', weight: 5, check: (v: Record<string, number>) => v['screen_width'] === 0 || v['screen_height'] === 0 },
  { name: 'abnormal_pixel_ratio', weight: 5, check: (v: Record<string, number>) => v['device_pixel_ratio'] === 0 },
  { name: 'no_webrtc', weight: 3, check: (v: Record<string, number>) => v['webrtc_has'] === 0 },
  { name: 'low_score', weight: 10, check: (v: Record<string, number>) => v['score_overall'] >= 75 },
];

export class BotDetector {
  private options: Required<BotDetectorOptions>;
  private model: any = null;
  private labeledSamples: LabeledSample[] = [];
  private isTrained: boolean = false;
  private trainedAt: number | null = null;
  private trainingDuration: number = 0;
  private metrics: ModelMetrics | null = null;
  private version: string = '0.0.0';

  constructor(options: BotDetectorOptions = {}) {
    this.options = { ...DEFAULT_OPTIONS, ...options };
    this.ensureDataDir();
    this.loadFromDisk();
  }

  private ensureDataDir(): void {
    const dir = path.dirname(this.options.modelPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  public addLabeledSample(
    recordId: string,
    fingerprint: FullFingerprint,
    score: FingerprintScore,
    label: 'bot' | 'human',
    labeledBy: string = 'manual',
    notes?: string
  ): LabeledSample {
    const features = extractFeatures(fingerprint, score);
    const sample: LabeledSample = {
      id: uuidv4(),
      recordId,
      fingerprint,
      score,
      label,
      labeledAt: Date.now(),
      labeledBy,
      notes,
      features: features.vector,
    };
    this.labeledSamples.push(sample);
    this.saveToDisk();
    return sample;
  }

  public async train(): Promise<ModelMetrics> {
    if (this.labeledSamples.length < 10) {
      throw new Error(`至少需要10个标注样本才能训练，当前有 ${this.labeledSamples.length} 个`);
    }

    const botCount = this.labeledSamples.filter((s) => s.label === 'bot').length;
    const humanCount = this.labeledSamples.filter((s) => s.label === 'human').length;

    if (botCount < 3 || humanCount < 3) {
      throw new Error(`每个类别至少需要3个样本，当前 bot=${botCount}, human=${humanCount}`);
    }

    const startTime = Date.now();
    logger.info(`开始训练模型，样本数: ${this.labeledSamples.length}`);

    const shuffled = [...this.labeledSamples].sort(() => Math.random() - 0.5);
    const testSize = Math.max(5, Math.floor(shuffled.length * 0.2));
    const testSet = shuffled.slice(0, testSize);
    const trainSet = shuffled.slice(testSize);

    const X_train = trainSet.map((s) => s.features);
    const y_train = trainSet.map((s) => (s.label === 'bot' ? 1 : 0));
    const X_test = testSet.map((s) => s.features);
    const y_test = testSet.map((s) => (s.label === 'bot' ? 1 : 0));

    this.model = new RFClassifier({
      nEstimators: this.options.numberOfTrees,
      maxDepth: this.options.maxDepth as any,
      minSamplesLeaf: this.options.minSamplesLeaf,
      minSamplesSplit: this.options.minSamplesSplit,
      seed: 42,
    } as any);

    this.model.train(X_train, y_train);

    this.metrics = this.calculateMetrics(X_test, y_test, trainSet, testSet);
    this.isTrained = true;
    this.trainedAt = Date.now();
    this.trainingDuration = this.trainedAt - startTime;
    this.version = `${Math.floor(this.trainedAt / 1000)}.${this.labeledSamples.length}`;

    this.saveToDisk();
    logger.info(`模型训练完成，准确率: ${this.metrics.accuracy.toFixed(4)}，F1: ${this.metrics.f1Score.toFixed(4)}`);

    return this.metrics;
  }

  private calculateMetrics(
    X_test: number[][],
    y_test: number[],
    trainSet: LabeledSample[],
    testSet: LabeledSample[]
  ): ModelMetrics {
    const predictions = this.model.predict(X_test);
    const probabilities = this.model.predictProbability ? this.model.predictProbability(X_test) : null;

    let truePositives = 0,
      trueNegatives = 0,
      falsePositives = 0,
      falseNegatives = 0;

    for (let i = 0; i < y_test.length; i++) {
      const actual = y_test[i];
      const pred = predictions[i] >= this.options.threshold ? 1 : 0;
      if (actual === 1 && pred === 1) truePositives++;
      else if (actual === 0 && pred === 0) trueNegatives++;
      else if (actual === 0 && pred === 1) falsePositives++;
      else if (actual === 1 && pred === 0) falseNegatives++;
    }

    const total = y_test.length;
    const accuracy = total > 0 ? (truePositives + trueNegatives) / total : 0;
    const precision = truePositives + falsePositives > 0 ? truePositives / (truePositives + falsePositives) : 0;
    const recall = truePositives + falseNegatives > 0 ? truePositives / (truePositives + falseNegatives) : 0;
    const f1Score = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

    let auc = 0;
    if (probabilities && probabilities.length > 0) {
      const positiveProbs = probabilities.map((p: number[]) => p[1] || 0);
      auc = this.calculateAUC(positiveProbs, y_test);
    }

    const featureImportance = this.calculateFeatureImportance(trainSet);

    return {
      accuracy,
      precision,
      recall,
      f1Score,
      auc,
      confusionMatrix: { truePositives, trueNegatives, falsePositives, falseNegatives },
      trainingSamples: trainSet.length,
      testSamples: testSet.length,
      botSamples: this.labeledSamples.filter((s) => s.label === 'bot').length,
      humanSamples: this.labeledSamples.filter((s) => s.label === 'human').length,
      classDistribution: {
        bot: this.labeledSamples.filter((s) => s.label === 'bot').length / this.labeledSamples.length,
        human: this.labeledSamples.filter((s) => s.label === 'human').length / this.labeledSamples.length,
      },
      featureImportance,
    };
  }

  private calculateAUC(probabilities: number[], labels: number[]): number {
    const sorted = probabilities
      .map((p, i) => ({ prob: p, label: labels[i] }))
      .sort((a, b) => b.prob - a.prob);

    let auc = 0;
    let tp = 0;
    let fp = 0;
    const positives = labels.filter((l) => l === 1).length;
    const negatives = labels.length - positives;

    for (const s of sorted) {
      if (s.label === 1) {
        tp++;
      } else {
        fp++;
        auc += tp;
      }
    }

    if (positives === 0 || negatives === 0) return 0.5;
    return auc / (positives * negatives);
  }

  private calculateFeatureImportance(trainSet: LabeledSample[]): Record<string, number> {
    const featureNames = getFeatureNames();
    const importance: Record<string, number> = {};

    if (this.model && this.model.featureImportances) {
      const importances = this.model.featureImportances();
      featureNames.forEach((name, i) => {
        importance[name] = importances[i] || 0;
      });
    } else {
      const botFeatures = trainSet.filter((s) => s.label === 'bot').map((s) => s.features);
      const humanFeatures = trainSet.filter((s) => s.label === 'human').map((s) => s.features);

      if (botFeatures.length > 0 && humanFeatures.length > 0) {
        for (let i = 0; i < featureNames.length; i++) {
          const botMean = botFeatures.reduce((sum, f) => sum + f[i], 0) / botFeatures.length;
          const humanMean = humanFeatures.reduce((sum, f) => sum + f[i], 0) / humanFeatures.length;
          importance[featureNames[i]] = Math.abs(botMean - humanMean);
        }
      } else {
        featureNames.forEach((name) => {
          importance[name] = 0;
        });
      }
    }

    const total = Object.values(importance).reduce((a, b) => a + b, 0);
    if (total > 0) {
      Object.keys(importance).forEach((k) => {
        importance[k] = importance[k] / total;
      });
    }

    return importance;
  }

  public predict(
    fingerprint: FullFingerprint,
    score?: FingerprintScore
  ): BotPrediction {
    const features = extractFeatures(fingerprint, score);
    const featureValues = features.values;

    let mlBotProbability: number = 0;
    let mlHumanProbability: number = 0;
    let featureImportance: Record<string, number> = {};

    if (this.isTrained && this.model) {
      try {
        const probs = this.model.predictProbability
          ? this.model.predictProbability([features.vector])[0]
          : this.model.predict([features.vector])[0];

        if (Array.isArray(probs) && probs.length >= 2) {
          mlHumanProbability = probs[0] || 0;
          mlBotProbability = probs[1] || 0;
        } else {
          const pred = probs >= this.options.threshold ? 1 : 0;
          mlBotProbability = pred;
          mlHumanProbability = 1 - pred;
        }

        featureImportance = this.metrics?.featureImportance || this.calculateFeatureImportance(this.labeledSamples);
      } catch (e) {
        logger.warn('ML模型预测失败，回退到启发式规则');
      }
    }

    let heuristicScore = 0;
    const triggeredIndicators: string[] = [];

    for (const rule of HEURISTIC_RULES) {
      if (rule.check(featureValues)) {
        heuristicScore += rule.weight;
        triggeredIndicators.push(rule.name);
      }
    }

    const maxHeuristic = HEURISTIC_RULES.reduce((sum, r) => sum + r.weight, 0);
    const heuristicBotProbability = Math.min(1, heuristicScore / maxHeuristic);

    let finalBotProbability: number;
    let finalHumanProbability: number;
    let confidence: number;
    let modelVersion: string;

    if (this.isTrained && this.labeledSamples.length >= 20) {
      const mlWeight = 0.7;
      const heuristicWeight = 0.3;
      finalBotProbability = mlBotProbability * mlWeight + heuristicBotProbability * heuristicWeight;
      finalHumanProbability = 1 - finalBotProbability;
      confidence = Math.abs(finalBotProbability - 0.5) * 2;
      modelVersion = this.version;
    } else {
      finalBotProbability = heuristicBotProbability;
      finalHumanProbability = 1 - finalBotProbability;
      confidence = finalBotProbability > 0.8 || finalBotProbability < 0.2 ? 0.7 : 0.5;
      modelVersion = 'heuristic-v1';
      featureImportance = Object.fromEntries(
        HEURISTIC_RULES.map((r) => [r.name, r.weight / maxHeuristic])
      );
    }

    const isBot = finalBotProbability >= this.options.threshold;
    const botScore = Math.round(finalBotProbability * 100);
    const humanScore = Math.round(finalHumanProbability * 100);

    let riskLevel: 'low' | 'medium' | 'high' | 'critical';
    if (finalBotProbability >= 0.85) riskLevel = 'critical';
    else if (finalBotProbability >= 0.6) riskLevel = 'high';
    else if (finalBotProbability >= 0.4) riskLevel = 'medium';
    else riskLevel = 'low';

    const topIndicators = this.getTopIndicators(featureValues, featureImportance, isBot);

    return {
      isBot,
      probability: Math.round(finalBotProbability * 10000) / 10000,
      confidence: Math.round(confidence * 10000) / 10000,
      botScore,
      humanScore,
      riskLevel,
      featureImportance,
      topIndicators,
      modelVersion,
      predictedAt: Date.now(),
    };
  }

  private getTopIndicators(
    featureValues: Record<string, number>,
    importance: Record<string, number>,
    isBot: boolean
  ): string[] {
    const descriptions = getFeatureDescriptions();
    const indicators: Array<{ name: string; importance: number; description: string }> = [];

    for (const [name, imp] of Object.entries(importance)) {
      const value = featureValues[name];
      if (value !== undefined && (isBot ? value === 1 : value === 0)) {
        indicators.push({
          name,
          importance: imp,
          description: descriptions[name] || name,
        });
      }
    }

    return indicators
      .sort((a, b) => b.importance - a.importance)
      .slice(0, 8)
      .map((i) => i.description);
  }

  public getStatus(): ModelStatus {
    return {
      isTrained: this.isTrained,
      version: this.version,
      trainedAt: this.trainedAt,
      trainingDuration: this.trainingDuration,
      metrics: this.metrics,
      numberOfTrees: this.options.numberOfTrees,
      maxDepth: this.options.maxDepth,
      trainingSamples: this.labeledSamples.length,
      labeledSamples: this.labeledSamples.length,
      botSamples: this.labeledSamples.filter((s) => s.label === 'bot').length,
      humanSamples: this.labeledSamples.filter((s) => s.label === 'human').length,
    };
  }

  public getLabeledSamples(): LabeledSample[] {
    return [...this.labeledSamples];
  }

  public deleteLabeledSample(id: string): boolean {
    const index = this.labeledSamples.findIndex((s) => s.id === id);
    if (index !== -1) {
      this.labeledSamples.splice(index, 1);
      this.saveToDisk();
      return true;
    }
    return false;
  }

  public clearLabeledSamples(): void {
    this.labeledSamples = [];
    this.isTrained = false;
    this.model = null;
    this.metrics = null;
    this.trainedAt = null;
    this.version = '0.0.0';
    this.saveToDisk();
  }

  public reset(): void {
    this.clearLabeledSamples();
    const modelPath = this.options.modelPath;
    if (fs.existsSync(modelPath)) {
      fs.unlinkSync(modelPath);
    }
  }

  private saveToDisk(): void {
    try {
      const data = {
        options: this.options,
        labeledSamples: this.labeledSamples,
        isTrained: this.isTrained,
        trainedAt: this.trainedAt,
        trainingDuration: this.trainingDuration,
        metrics: this.metrics,
        version: this.version,
        modelState: this.model ? this.model.toJSON() : null,
      };
      fs.writeFileSync(this.options.modelPath, JSON.stringify(data, null, 2));
    } catch (e) {
      logger.error('保存模型失败:', e);
    }
  }

  private loadFromDisk(): void {
    try {
      if (!fs.existsSync(this.options.modelPath)) return;
      const data = JSON.parse(fs.readFileSync(this.options.modelPath, 'utf-8'));

      this.labeledSamples = data.labeledSamples || [];
      this.isTrained = data.isTrained || false;
      this.trainedAt = data.trainedAt || null;
      this.trainingDuration = data.trainingDuration || 0;
      this.metrics = data.metrics || null;
      this.version = data.version || '0.0.0';

      if (data.modelState && this.isTrained) {
        try {
          this.model = RFClassifier.load(data.modelState);
        } catch (e) {
          logger.warn('加载模型状态失败，将需要重新训练');
          this.isTrained = false;
          this.model = null;
        }
      }
    } catch (e) {
      logger.warn('加载模型文件失败:', (e as Error).message);
    }
  }

  public generateSyntheticData(count: number = 50): { bot: number; human: number } {
    const botFeatures = this.getBotFeaturePattern();
    const humanFeatures = this.getHumanFeaturePattern();

    for (let i = 0; i < count; i++) {
      const isBot = i % 2 === 0;
      const baseFeatures = isBot ? botFeatures : humanFeatures;
      const features = this.addNoise(baseFeatures, 0.1);

      const mockFp = this.featuresToFingerprint(features);
      const mockScore = this.featuresToScore(features, isBot);

      this.labeledSamples.push({
        id: uuidv4(),
        recordId: `synth-${Date.now()}-${i}`,
        fingerprint: mockFp,
        score: mockScore,
        label: isBot ? 'bot' : 'human',
        labeledAt: Date.now(),
        labeledBy: 'synthetic',
        features,
      });
    }

    this.saveToDisk();
    return {
      bot: this.labeledSamples.filter((s) => s.label === 'bot').length,
      human: this.labeledSamples.filter((s) => s.label === 'human').length,
    };
  }

  private getBotFeaturePattern(): number[] {
    const featureNames = getFeatureNames();
    return featureNames.map((name) => {
      switch (name) {
        case 'webdriver_present':
        case 'webdriver_value':
          return 1;
        case 'plugins_count':
        case 'mime_types_count':
        case 'fonts_detected_count':
          return 0;
        case 'webgl_swiftshader':
          return 1;
        case 'canvas_hash_error':
        case 'webgl_hash_error':
          return Math.random() > 0.5 ? 1 : 0;
        case 'hardware_concurrency':
          return 0;
        case 'hardware_concurrency_normal':
          return 0;
        case 'device_memory_present':
          return 0;
        case 'max_touch_points':
          return 0;
        case 'screen_width':
          return 800;
        case 'screen_height':
          return 600;
        case 'device_pixel_ratio':
          return 0;
        case 'ua_contains_headless':
          return 1;
        case 'webgl_extensions_count':
          return 10;
        case 'ua_length':
          return 200;
        case 'score_overall':
        case 'score_uniqueness':
        case 'score_entropy':
          return 85;
        default:
          return Math.random() > 0.7 ? 1 : 0;
      }
    });
  }

  private getHumanFeaturePattern(): number[] {
    const featureNames = getFeatureNames();
    return featureNames.map((name) => {
      switch (name) {
        case 'webdriver_present':
        case 'webdriver_value':
        case 'webgl_swiftshader':
        case 'ua_contains_headless':
          return 0;
        case 'plugins_count':
          return 3;
        case 'mime_types_count':
          return 6;
        case 'fonts_detected_count':
          return 20;
        case 'hardware_concurrency':
          return 8;
        case 'hardware_concurrency_normal':
          return 1;
        case 'device_memory_present':
          return 1;
        case 'device_memory_value':
          return 8;
        case 'screen_width':
          return 1920;
        case 'screen_height':
          return 1080;
        case 'screen_color_depth':
        case 'screen_pixel_depth':
          return 24;
        case 'device_pixel_ratio':
          return 1;
        case 'webgl_vendor_google':
        case 'navigator_platform_win32':
        case 'navigator_vendor_google':
        case 'navigator_product_sub_20030107':
        case 'navigator_vendor_sub_empty':
        case 'ua_contains_chrome':
          return 1;
        case 'webgl_extensions_count':
          return 30;
        case 'score_overall':
        case 'score_uniqueness':
        case 'score_entropy':
          return 45;
        default:
          return Math.random() > 0.3 ? 1 : 0;
      }
    });
  }

  private addNoise(features: number[], noiseLevel: number): number[] {
    return features.map((v) => {
      if (v === 0 || v === 1) {
        return Math.random() < noiseLevel * 0.5 ? 1 - v : v;
      }
      const noise = v * (Math.random() - 0.5) * noiseLevel;
      return Math.max(0, Math.round(v + noise));
    });
  }

  private featuresToFingerprint(features: number[]): FullFingerprint {
    const names = getFeatureNames();
    const v: Record<string, number> = {};
    names.forEach((name, i) => (v[name] = features[i]));

    return {
      timestamp: Date.now(),
      sessionId: uuidv4(),
      canvas: {
        dataUrl: 'data:image/png;base64,...',
        hash: v['canvas_hash_error'] ? 'error' : 'abc123',
        textRendering: 'auto',
      },
      webgl: {
        vendor: v['webgl_vendor_google'] ? 'Google Inc. (NVIDIA)' : 'Google Inc.',
        renderer: v['webgl_swiftshader'] ? 'SwiftShader' : 'ANGLE (NVIDIA GeForce GTX 1660)',
        version: 'WebGL 1.0',
        shadingLanguageVersion: 'WebGL GLSL ES 1.0',
        extensions: Array(v['webgl_extensions_count']).fill('EXT_texture_filter_anisotropic'),
        parameters: { MAX_TEXTURE_SIZE: '16384' },
        hash: v['webgl_hash_error'] ? 'error' : 'def456',
      },
      audio: {
        baseLatency: v['audio_base_latency_present'] ? 20 : null,
        sampleRate: v['audio_sample_rate'] || 48000,
        channelCount: v['audio_channel_count'] || 2,
        oscillatorFrequency: 440,
        periodicWave: Array(50).fill(128),
        hash: 'ghi789',
      },
      navigator: {
        userAgent: v['ua_contains_headless']
          ? 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/120.0.0.0 Safari/537.36'
          : 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        platform: v['navigator_platform_win32'] ? 'Win32' : 'Linux',
        vendor: v['navigator_vendor_google'] ? 'Google Inc.' : 'Google Inc.',
        language: 'zh-CN',
        languages: ['zh-CN', 'zh'],
        cookiesEnabled: true,
        doNotTrack: null,
        hardwareConcurrency: v['hardware_concurrency'] || 8,
        deviceMemory: v['device_memory_value'] || 8,
        maxTouchPoints: v['max_touch_points'] || 0,
        webdriver: v['webdriver_value'] === 1,
        appVersion: '5.0',
        product: 'Gecko',
        productSub: v['navigator_product_sub_20030107'] ? '20030107' : '',
        vendorSub: v['navigator_vendor_sub_empty'] ? '' : '20030107',
      },
      plugins: Array(v['plugins_count']).fill({
        name: 'Chrome PDF Plugin',
        description: 'PDF Viewer',
        filename: 'internal-pdf-viewer',
        version: '',
        mimeTypes: ['application/pdf'],
      }),
      screen: {
        width: v['screen_width'] || 1920,
        height: v['screen_height'] || 1080,
        availWidth: v['screen_width'] || 1920,
        availHeight: v['screen_height'] || 1080,
        colorDepth: v['screen_color_depth'] || 24,
        pixelDepth: v['screen_pixel_depth'] || 24,
        orientation: 'landscape-primary',
        devicePixelRatio: v['device_pixel_ratio'] || 1,
      },
      fonts: {
        detectedFonts: Array(v['fonts_detected_count']).fill('Arial'),
        hash: 'jkl012',
      },
      storage: {
        localStorageSupported: v['local_storage_supported'] === 1,
        sessionStorageSupported: v['session_storage_supported'] === 1,
        indexedDBSupported: v['indexed_db_supported'] === 1,
        webSQLSupported: v['web_sql_supported'] === 1,
      },
      timezone: {
        timezone: v['timezone_asia_shanghai'] ? 'Asia/Shanghai' : 'UTC',
        timezoneOffset: v['timezone_offset'] || -480,
      },
      webrtc: {
        localIPs: v['webrtc_local_ips_count'] ? ['192.168.1.100'] : [],
        publicIPs: v['webrtc_public_ips_count'] ? ['1.1.1.1'] : [],
        hasWebRTC: v['webrtc_has'] === 1,
      },
      targetUrl: 'https://example.com',
      title: 'Example',
      loadTime: v['load_time_ms'] || 1500,
    };
  }

  private featuresToScore(features: number[], isBot: boolean) {
    const base = isBot ? 85 : 45;
    return {
      overall: base,
      canvas: base,
      webgl: base,
      audio: base,
      navigator: base,
      plugins: base,
      screen: base,
      fonts: base,
      uniqueness: base,
      entropy: base,
      details: [],
    };
  }
}
