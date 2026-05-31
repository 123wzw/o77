import { FullFingerprint, FingerprintScore } from '../types/fingerprint';

export interface FeatureDefinition {
  name: string;
  description: string;
  extract: (fp: FullFingerprint, score?: FingerprintScore) => number;
}

export const FEATURE_DEFINITIONS: FeatureDefinition[] = [
  {
    name: 'webdriver_present',
    description: 'navigator.webdriver 属性是否存在',
    extract: (fp) => (fp.navigator.webdriver ? 1 : 0),
  },
  {
    name: 'webdriver_value',
    description: 'navigator.webdriver 的值 (1=true, 0=false/undefined)',
    extract: (fp) => (fp.navigator.webdriver === true ? 1 : 0),
  },
  {
    name: 'plugins_count',
    description: '浏览器插件数量',
    extract: (fp) => (fp.plugins ? fp.plugins.length : 0),
  },
  {
    name: 'mime_types_count',
    description: 'MIME 类型数量（从plugins推断）',
    extract: (fp) => {
      if (!fp.plugins) return 0;
      return fp.plugins.reduce((sum, p) => sum + (p.mimeTypes ? p.mimeTypes.length : 0), 0);
    },
  },
  {
    name: 'fonts_detected_count',
    description: '检测到的字体数量',
    extract: (fp) => (fp.fonts?.detectedFonts ? fp.fonts.detectedFonts.length : 0),
  },
  {
    name: 'canvas_hash_error',
    description: 'Canvas 指纹采集是否出错',
    extract: (fp) => (fp.canvas?.hash === 'error' ? 1 : 0),
  },
  {
    name: 'webgl_hash_error',
    description: 'WebGL 指纹采集是否出错',
    extract: (fp) => (fp.webgl?.hash === 'error' ? 1 : 0),
  },
  {
    name: 'audio_hash_error',
    description: 'Audio 指纹采集是否出错',
    extract: (fp) => (fp.audio?.hash === 'error' ? 1 : 0),
  },
  {
    name: 'webgl_swiftshader',
    description: 'WebGL 是否使用 SwiftShader（软件渲染，Headless特征）',
    extract: (fp) => {
      if (!fp.webgl?.renderer) return 0;
      const r = fp.webgl.renderer.toLowerCase();
      return r.includes('swiftshader') || r.includes('llvmpipe') || r.includes('mesa') ? 1 : 0;
    },
  },
  {
    name: 'webgl_vendor_google',
    description: 'WebGL vendor 是否为 Google Inc.（正常Chrome）',
    extract: (fp) => {
      if (!fp.webgl?.vendor) return 0;
      return fp.webgl.vendor.includes('Google') ? 1 : 0;
    },
  },
  {
    name: 'hardware_concurrency',
    description: 'CPU核心数（Headless可能异常）',
    extract: (fp) => fp.navigator.hardwareConcurrency || 0,
  },
  {
    name: 'hardware_concurrency_normal',
    description: 'CPU核心数是否为正常值 (2/4/6/8/12/16)',
    extract: (fp) => {
      const c = fp.navigator.hardwareConcurrency;
      return [2, 4, 6, 8, 12, 16].includes(c) ? 1 : 0;
    },
  },
  {
    name: 'device_memory_present',
    description: 'deviceMemory 属性是否存在',
    extract: (fp) => (fp.navigator.deviceMemory !== null ? 1 : 0),
  },
  {
    name: 'device_memory_value',
    description: '设备内存大小',
    extract: (fp) => fp.navigator.deviceMemory || 0,
  },
  {
    name: 'max_touch_points',
    description: '最大触摸点数',
    extract: (fp) => fp.navigator.maxTouchPoints || 0,
  },
  {
    name: 'cookies_enabled',
    description: 'Cookie是否启用',
    extract: (fp) => (fp.navigator.cookiesEnabled ? 1 : 0),
  },
  {
    name: 'dnt_present',
    description: 'Do Not Track 是否存在',
    extract: (fp) => (fp.navigator.doNotTrack ? 1 : 0),
  },
  {
    name: 'languages_count',
    description: '语言设置数量',
    extract: (fp) => (fp.navigator.languages ? fp.navigator.languages.length : 0),
  },
  {
    name: 'screen_width',
    description: '屏幕宽度',
    extract: (fp) => fp.screen?.width || 0,
  },
  {
    name: 'screen_height',
    description: '屏幕高度',
    extract: (fp) => fp.screen?.height || 0,
  },
  {
    name: 'screen_color_depth',
    description: '颜色深度',
    extract: (fp) => fp.screen?.colorDepth || 0,
  },
  {
    name: 'screen_pixel_depth',
    description: '像素深度',
    extract: (fp) => fp.screen?.pixelDepth || 0,
  },
  {
    name: 'device_pixel_ratio',
    description: '设备像素比',
    extract: (fp) => fp.screen?.devicePixelRatio || 0,
  },
  {
    name: 'outer_width_zero',
    description: 'window.outerWidth 是否为0（Headless特征）',
    extract: () => 0,
  },
  {
    name: 'has_focus',
    description: 'document.hasFocus() 是否返回 true',
    extract: () => 1,
  },
  {
    name: 'local_storage_supported',
    description: 'localStorage 是否支持',
    extract: (fp) => (fp.storage?.localStorageSupported ? 1 : 0),
  },
  {
    name: 'session_storage_supported',
    description: 'sessionStorage 是否支持',
    extract: (fp) => (fp.storage?.sessionStorageSupported ? 1 : 0),
  },
  {
    name: 'indexed_db_supported',
    description: 'indexedDB 是否支持',
    extract: (fp) => (fp.storage?.indexedDBSupported ? 1 : 0),
  },
  {
    name: 'web_sql_supported',
    description: 'webSQL 是否支持（现代Chrome不支持）',
    extract: (fp) => (fp.storage?.webSQLSupported ? 1 : 0),
  },
  {
    name: 'timezone_offset',
    description: '时区偏移量（分钟）',
    extract: (fp) => fp.timezone?.timezoneOffset || 0,
  },
  {
    name: 'timezone_asia_shanghai',
    description: '时区是否为 Asia/Shanghai',
    extract: (fp) => (fp.timezone?.timezone === 'Asia/Shanghai' ? 1 : 0),
  },
  {
    name: 'webrtc_has',
    description: '是否支持 WebRTC',
    extract: (fp) => (fp.webrtc?.hasWebRTC ? 1 : 0),
  },
  {
    name: 'webrtc_local_ips_count',
    description: 'WebRTC 检测到的本地IP数量',
    extract: (fp) => (fp.webrtc?.localIPs ? fp.webrtc.localIPs.length : 0),
  },
  {
    name: 'webrtc_public_ips_count',
    description: 'WebRTC 检测到的公网IP数量',
    extract: (fp) => (fp.webrtc?.publicIPs ? fp.webrtc.publicIPs.length : 0),
  },
  {
    name: 'audio_sample_rate',
    description: '音频采样率',
    extract: (fp) => fp.audio?.sampleRate || 0,
  },
  {
    name: 'audio_channel_count',
    description: '音频通道数',
    extract: (fp) => fp.audio?.channelCount || 0,
  },
  {
    name: 'audio_base_latency_present',
    description: 'audio.baseLatency 是否存在',
    extract: (fp) => (fp.audio?.baseLatency !== null ? 1 : 0),
  },
  {
    name: 'audio_periodic_wave_unique',
    description: '音频波形唯一值数量',
    extract: (fp) => {
      if (!fp.audio?.periodicWave) return 0;
      return new Set(fp.audio.periodicWave).size;
    },
  },
  {
    name: 'webgl_extensions_count',
    description: 'WebGL 扩展数量',
    extract: (fp) => (fp.webgl?.extensions ? fp.webgl.extensions.length : 0),
  },
  {
    name: 'webgl_parameters_count',
    description: 'WebGL 参数数量',
    extract: (fp) => {
      if (!fp.webgl?.parameters) return 0;
      return Object.keys(fp.webgl.parameters).length;
    },
  },
  {
    name: 'navigator_platform_win32',
    description: 'navigator.platform 是否为 Win32',
    extract: (fp) => (fp.navigator.platform === 'Win32' ? 1 : 0),
  },
  {
    name: 'navigator_vendor_google',
    description: 'navigator.vendor 是否为 Google Inc.',
    extract: (fp) => (fp.navigator.vendor === 'Google Inc.' ? 1 : 0),
  },
  {
    name: 'navigator_product_sub_20030107',
    description: 'navigator.productSub 是否为 20030107（真实Chrome特征）',
    extract: (fp) => (fp.navigator.productSub === '20030107' ? 1 : 0),
  },
  {
    name: 'navigator_vendor_sub_empty',
    description: 'navigator.vendorSub 是否为空（真实Chrome特征）',
    extract: (fp) => (fp.navigator.vendorSub === '' ? 1 : 0),
  },
  {
    name: 'ua_length',
    description: 'User-Agent 字符串长度',
    extract: (fp) => (fp.navigator.userAgent ? fp.navigator.userAgent.length : 0),
  },
  {
    name: 'ua_contains_headless',
    description: 'UA 是否包含 Headless',
    extract: (fp) => {
      if (!fp.navigator.userAgent) return 0;
      return fp.navigator.userAgent.toLowerCase().includes('headless') ? 1 : 0;
    },
  },
  {
    name: 'ua_contains_chrome',
    description: 'UA 是否包含 Chrome',
    extract: (fp) => {
      if (!fp.navigator.userAgent) return 0;
      return fp.navigator.userAgent.toLowerCase().includes('chrome') ? 1 : 0;
    },
  },
  {
    name: 'load_time_ms',
    description: '页面加载时间（毫秒）',
    extract: (fp) => fp.loadTime || 0,
  },
  {
    name: 'canvas_dataurl_length',
    description: 'Canvas dataURL 长度',
    extract: (fp) => (fp.canvas?.dataUrl ? fp.canvas.dataUrl.length : 0),
  },
  {
    name: 'webgl_vendor_length',
    description: 'WebGL vendor 字符串长度',
    extract: (fp) => (fp.webgl?.vendor ? fp.webgl.vendor.length : 0),
  },
  {
    name: 'webgl_renderer_length',
    description: 'WebGL renderer 字符串长度',
    extract: (fp) => (fp.webgl?.renderer ? fp.webgl.renderer.length : 0),
  },
  {
    name: 'score_overall',
    description: '指纹总评分',
    extract: (_fp, score) => (score ? score.overall : 0),
  },
  {
    name: 'score_canvas',
    description: 'Canvas 指纹评分',
    extract: (_fp, score) => (score ? score.canvas : 0),
  },
  {
    name: 'score_webgl',
    description: 'WebGL 指纹评分',
    extract: (_fp, score) => (score ? score.webgl : 0),
  },
  {
    name: 'score_audio',
    description: 'Audio 指纹评分',
    extract: (_fp, score) => (score ? score.audio : 0),
  },
  {
    name: 'score_navigator',
    description: 'Navigator 指纹评分',
    extract: (_fp, score) => (score ? score.navigator : 0),
  },
  {
    name: 'score_plugins',
    description: 'Plugins 指纹评分',
    extract: (_fp, score) => (score ? score.plugins : 0),
  },
  {
    name: 'score_screen',
    description: 'Screen 指纹评分',
    extract: (_fp, score) => (score ? score.screen : 0),
  },
  {
    name: 'score_fonts',
    description: 'Fonts 指纹评分',
    extract: (_fp, score) => (score ? score.fonts : 0),
  },
  {
    name: 'score_uniqueness',
    description: '指纹唯一性评分',
    extract: (_fp, score) => (score ? score.uniqueness : 0),
  },
  {
    name: 'score_entropy',
    description: '指纹信息熵',
    extract: (_fp, score) => (score ? score.entropy : 0),
  },
];

export interface ExtractedFeatures {
  vector: number[];
  names: string[];
  values: Record<string, number>;
}

export function extractFeatures(
  fingerprint: FullFingerprint,
  score?: FingerprintScore
): ExtractedFeatures {
  const vector: number[] = [];
  const names: string[] = [];
  const values: Record<string, number> = {};

  for (const def of FEATURE_DEFINITIONS) {
    let value: number;
    try {
      value = def.extract(fingerprint, score);
      if (typeof value !== 'number' || isNaN(value)) {
        value = 0;
      }
    } catch {
      value = 0;
    }
    vector.push(value);
    names.push(def.name);
    values[def.name] = value;
  }

  return { vector, names, values };
}

export function getFeatureNames(): string[] {
  return FEATURE_DEFINITIONS.map((d) => d.name);
}

export function getFeatureDescriptions(): Record<string, string> {
  const result: Record<string, string> = {};
  for (const def of FEATURE_DEFINITIONS) {
    result[def.name] = def.description;
  }
  return result;
}

export function normalizeFeatures(vectors: number[][]): number[][] {
  if (vectors.length === 0) return [];
  const numFeatures = vectors[0].length;
  const mins: number[] = new Array(numFeatures).fill(Infinity);
  const maxs: number[] = new Array(numFeatures).fill(-Infinity);

  for (const vec of vectors) {
    for (let i = 0; i < numFeatures; i++) {
      mins[i] = Math.min(mins[i], vec[i]);
      maxs[i] = Math.max(maxs[i], vec[i]);
    }
  }

  return vectors.map((vec) =>
    vec.map((val, i) => {
      const range = maxs[i] - mins[i];
      if (range === 0) return 0;
      return (val - mins[i]) / range;
    })
  );
}
