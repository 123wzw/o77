export interface CanvasFingerprint {
    dataUrl: string;
    hash: string;
    textRendering: string;
}
export interface WebGLFingerprint {
    vendor: string;
    renderer: string;
    version: string;
    shadingLanguageVersion: string;
    extensions: string[];
    parameters: Record<string, string>;
    hash: string;
}
export interface AudioFingerprint {
    baseLatency: number | null;
    sampleRate: number;
    channelCount: number;
    oscillatorFrequency: number;
    periodicWave: number[];
    hash: string;
}
export interface NavigatorFingerprint {
    userAgent: string;
    platform: string;
    vendor: string;
    language: string;
    languages: string[];
    cookiesEnabled: boolean;
    doNotTrack: string | null;
    hardwareConcurrency: number;
    deviceMemory: number | null;
    maxTouchPoints: number;
    webdriver: boolean;
    appVersion: string;
    product: string;
    productSub: string;
    vendorSub: string;
}
export interface PluginInfo {
    name: string;
    description: string;
    filename: string;
    version: string;
    mimeTypes: string[];
}
export interface ScreenFingerprint {
    width: number;
    height: number;
    availWidth: number;
    availHeight: number;
    colorDepth: number;
    pixelDepth: number;
    orientation: string;
    devicePixelRatio: number;
}
export interface FontFingerprint {
    detectedFonts: string[];
    hash: string;
}
export interface StorageFingerprint {
    localStorageSupported: boolean;
    sessionStorageSupported: boolean;
    indexedDBSupported: boolean;
    webSQLSupported: boolean;
}
export interface TimezoneFingerprint {
    timezone: string;
    timezoneOffset: number;
}
export interface WebRTCLikeFingerprint {
    localIPs: string[];
    publicIPs: string[];
    hasWebRTC: boolean;
}
export interface FullFingerprint {
    timestamp: number;
    sessionId: string;
    canvas: CanvasFingerprint;
    webgl: WebGLFingerprint;
    audio: AudioFingerprint;
    navigator: NavigatorFingerprint;
    plugins: PluginInfo[];
    screen: ScreenFingerprint;
    fonts: FontFingerprint;
    storage: StorageFingerprint;
    timezone: TimezoneFingerprint;
    webrtc: WebRTCLikeFingerprint;
    targetUrl: string;
    title: string;
    loadTime: number;
}
export interface FingerprintScore {
    overall: number;
    canvas: number;
    webgl: number;
    audio: number;
    navigator: number;
    plugins: number;
    screen: number;
    fonts: number;
    uniqueness: number;
    entropy: number;
    details: ScoreDetail[];
}
export interface ScoreDetail {
    category: string;
    score: number;
    weight: number;
    description: string;
}
export interface FingerprintRecord {
    id: string;
    createdAt: number;
    fingerprint: FullFingerprint;
    score: FingerprintScore;
    targetUrl: string;
    browserConfig: BrowserConfig;
    sessionId: string;
}
export interface BrowserConfig {
    userAgent?: string;
    viewport?: {
        width: number;
        height: number;
    };
    deviceScaleFactor?: number;
    isMobile?: boolean;
    hasTouch?: boolean;
    isLandscape?: boolean;
    locale?: string;
    timezoneId?: string;
    extraHeaders?: Record<string, string>;
}
export interface CrawlTask {
    id: string;
    targetUrl: string;
    browserConfig?: BrowserConfig;
    status: 'pending' | 'running' | 'completed' | 'failed';
    priority: number;
    createdAt: number;
    startedAt?: number;
    completedAt?: number;
    error?: string;
    result?: FingerprintRecord;
}
export interface ClusterStatus {
    totalWorkers: number;
    activeWorkers: number;
    pendingTasks: number;
    completedTasks: number;
    failedTasks: number;
    uptime: number;
}
//# sourceMappingURL=fingerprint.d.ts.map