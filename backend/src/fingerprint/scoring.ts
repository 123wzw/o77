import { FullFingerprint, FingerprintScore, ScoreDetail } from '../types/fingerprint';
import * as CryptoJS from 'crypto-js';

const SCORE_WEIGHTS = {
  canvas: 0.20,
  webgl: 0.18,
  audio: 0.12,
  navigator: 0.15,
  plugins: 0.10,
  screen: 0.10,
  fonts: 0.10,
  webrtc: 0.05,
};

export class FingerprintScoring {
  private knownHashes: Map<string, number> = new Map();

  public async calculateScore(
    fingerprint: FullFingerprint,
    allRecords: FullFingerprint[] = []
  ): Promise<FingerprintScore> {
    const details: ScoreDetail[] = [];

    const canvasScore = this.calculateCanvasScore(fingerprint);
    details.push({
      category: 'Canvas',
      score: canvasScore,
      weight: SCORE_WEIGHTS.canvas,
      description: 'Canvas渲染指纹是最主要的识别方式之一，分数越高表示越独特',
    });

    const webglScore = this.calculateWebGLScore(fingerprint);
    details.push({
      category: 'WebGL',
      score: webglScore,
      weight: SCORE_WEIGHTS.webgl,
      description: 'WebGL显卡信息指纹，反映GPU型号和驱动版本',
    });

    const audioScore = this.calculateAudioScore(fingerprint);
    details.push({
      category: 'Audio',
      score: audioScore,
      weight: SCORE_WEIGHTS.audio,
      description: '音频处理指纹，反映声卡和音频处理能力',
    });

    const navigatorScore = this.calculateNavigatorScore(fingerprint);
    details.push({
      category: 'Navigator',
      score: navigatorScore,
      weight: SCORE_WEIGHTS.navigator,
      description: '浏览器基本信息，包括UA、平台、语言等',
    });

    const pluginsScore = this.calculatePluginsScore(fingerprint);
    details.push({
      category: 'Plugins',
      score: pluginsScore,
      weight: SCORE_WEIGHTS.plugins,
      description: '浏览器插件信息，安装的插件组合非常独特',
    });

    const screenScore = this.calculateScreenScore(fingerprint);
    details.push({
      category: 'Screen',
      score: screenScore,
      weight: SCORE_WEIGHTS.screen,
      description: '屏幕分辨率和显示设置',
    });

    const fontsScore = this.calculateFontsScore(fingerprint);
    details.push({
      category: 'Fonts',
      score: fontsScore,
      weight: SCORE_WEIGHTS.fonts,
      description: '已安装字体列表，字体组合是强识别特征',
    });

    const overall = this.calculateOverallScore(details);
    const uniqueness = this.calculateUniqueness(fingerprint, allRecords);
    const entropy = this.calculateEntropy(fingerprint);

    return {
      overall,
      canvas: canvasScore,
      webgl: webglScore,
      audio: audioScore,
      navigator: navigatorScore,
      plugins: pluginsScore,
      screen: screenScore,
      fonts: fontsScore,
      uniqueness,
      entropy,
      details,
    };
  }

  private calculateCanvasScore(fp: FullFingerprint): number {
    const canvas = fp.canvas;
    if (!canvas || canvas.hash === 'error') return 0;

    let score = 80;

    if (canvas.hash && canvas.hash !== 'default') {
      score += 10;
    }

    if (canvas.textRendering && canvas.textRendering !== 'auto') {
      score += 5;
    }

    if (canvas.dataUrl && canvas.dataUrl.length > 100) {
      score += 5;
    }

    return Math.min(100, score);
  }

  private calculateWebGLScore(fp: FullFingerprint): number {
    const webgl = fp.webgl;
    if (!webgl || webgl.hash === 'error') return 0;

    let score = 50;

    if (webgl.vendor && webgl.vendor !== 'error') {
      score += 10;
      if (!webgl.vendor.includes('Google') && !webgl.vendor.includes('Mesa')) {
        score += 10;
      }
    }

    if (webgl.renderer && webgl.renderer !== 'error') {
      score += 10;
      if (!webgl.renderer.includes('SwiftShader') && !webgl.renderer.includes('llvmpipe')) {
        score += 10;
      }
    }

    if (webgl.extensions && webgl.extensions.length > 20) {
      score += 5;
    }

    if (webgl.parameters && Object.keys(webgl.parameters).length > 10) {
      score += 5;
    }

    return Math.min(100, score);
  }

  private calculateAudioScore(fp: FullFingerprint): number {
    const audio = fp.audio;
    if (!audio || audio.hash === 'error') return 0;

    let score = 60;

    if (audio.sampleRate && audio.sampleRate !== 0) {
      score += 10;
    }

    if (audio.channelCount && audio.channelCount > 0) {
      score += 10;
    }

    if (audio.periodicWave && audio.periodicWave.length > 0) {
      const uniqueValues = new Set(audio.periodicWave).size;
      if (uniqueValues > 20) {
        score += 10;
      }
    }

    if (audio.baseLatency !== null) {
      score += 10;
    }

    return Math.min(100, score);
  }

  private calculateNavigatorScore(fp: FullFingerprint): number {
    const nav = fp.navigator;
    if (!nav) return 0;

    let score = 40;

    if (nav.userAgent && nav.userAgent.length > 100) {
      score += 10;
    }

    if (nav.hardwareConcurrency && nav.hardwareConcurrency > 0) {
      score += 10;
    }

    if (nav.deviceMemory !== null) {
      score += 10;
    }

    if (nav.languages && nav.languages.length > 1) {
      score += 10;
    }

    if (nav.maxTouchPoints > 0) {
      score += 10;
    }

    if (nav.webdriver === false) {
      score += 10;
    }

    return Math.min(100, score);
  }

  private calculatePluginsScore(fp: FullFingerprint): number {
    const plugins = fp.plugins;
    if (!plugins) return 0;

    let score = 50;

    if (plugins.length > 0) {
      score += Math.min(plugins.length * 5, 30);
    }

    for (const plugin of plugins) {
      if (plugin.mimeTypes && plugin.mimeTypes.length > 0) {
        score += 2;
      }
    }

    const uniqueNames = new Set(plugins.map(p => p.name)).size;
    if (uniqueNames > 3) {
      score += 10;
    }

    return Math.min(100, score);
  }

  private calculateScreenScore(fp: FullFingerprint): number {
    const screen = fp.screen;
    if (!screen) return 0;

    let score = 50;

    if (screen.width && screen.height) {
      score += 10;
      if (screen.width > 1920 || screen.height > 1080) {
        score += 10;
      }
    }

    if (screen.devicePixelRatio && screen.devicePixelRatio !== 1) {
      score += 10;
    }

    if (screen.colorDepth && screen.colorDepth > 24) {
      score += 10;
    }

    if (screen.orientation && screen.orientation !== 'unknown') {
      score += 10;
    }

    return Math.min(100, score);
  }

  private calculateFontsScore(fp: FullFingerprint): number {
    const fonts = fp.fonts;
    if (!fonts) return 0;

    let score = 50;

    if (fonts.detectedFonts && fonts.detectedFonts.length > 0) {
      score += Math.min(fonts.detectedFonts.length * 2, 30);
    }

    const uniqueFonts = new Set(fonts.detectedFonts).size;
    if (uniqueFonts > 15) {
      score += 20;
    }

    return Math.min(100, score);
  }

  private calculateOverallScore(details: ScoreDetail[]): number {
    let totalScore = 0;
    let totalWeight = 0;

    for (const detail of details) {
      totalScore += detail.score * detail.weight;
      totalWeight += detail.weight;
    }

    return Math.round((totalScore / totalWeight) * 100) / 100;
  }

  private calculateUniqueness(fp: FullFingerprint, allRecords: FullFingerprint[]): number {
    if (allRecords.length === 0) return 95;

    const combinedHash = this.getCombinedHash(fp);
    
    let matches = 0;
    for (const record of allRecords) {
      const recordHash = this.getCombinedHash(record);
      if (recordHash === combinedHash) {
        matches++;
      }
    }

    if (matches === 0) return 100;

    const uniqueness = (1 - matches / allRecords.length) * 100;
    return Math.round(uniqueness * 100) / 100;
  }

  private calculateEntropy(fp: FullFingerprint): number {
    const components = [
      fp.canvas?.hash || '',
      fp.webgl?.hash || '',
      fp.audio?.hash || '',
      fp.navigator?.userAgent || '',
      fp.fonts?.hash || '',
      JSON.stringify(fp.plugins || []),
      JSON.stringify(fp.screen || {}),
    ];

    let totalEntropy = 0;

    for (const component of components) {
      if (component && component !== 'error') {
        const charCounts = new Map<string, number>();
        for (const char of component) {
          charCounts.set(char, (charCounts.get(char) || 0) + 1);
        }

        let entropy = 0;
        const length = component.length;
        for (const count of charCounts.values()) {
          const probability = count / length;
          entropy -= probability * Math.log2(probability);
        }

        totalEntropy += entropy;
      }
    }

    return Math.round(totalEntropy * 100) / 100;
  }

  public getCombinedHash(fp: FullFingerprint): string {
    const components = [
      fp.canvas?.hash || '',
      fp.webgl?.hash || '',
      fp.audio?.hash || '',
      fp.navigator?.userAgent || '',
      fp.navigator?.platform || '',
      fp.navigator?.hardwareConcurrency || '',
      fp.fonts?.hash || '',
      JSON.stringify(fp.plugins?.map(p => p.name) || []),
      fp.screen?.width + 'x' + fp.screen?.height,
      fp.screen?.devicePixelRatio || '',
      fp.timezone?.timezone || '',
    ];

    const combined = components.join('|');
    return CryptoJS.SHA256(combined).toString();
  }

  public getLevel(score: number): string {
    if (score >= 90) return '极高';
    if (score >= 75) return '高';
    if (score >= 60) return '中';
    if (score >= 40) return '低';
    return '极低';
  }

  public getColor(score: number): string {
    if (score >= 90) return '#ff4d4f';
    if (score >= 75) return '#fa8c16';
    if (score >= 60) return '#faad14';
    if (score >= 40) return '#52c41a';
    return '#1890ff';
  }
}
