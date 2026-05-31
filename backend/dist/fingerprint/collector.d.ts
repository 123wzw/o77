import { FullFingerprint } from '../types/fingerprint';
export declare const generateFingerprintCollectorScript: (sessionId: string, targetUrl: string) => string;
export declare function collectFingerprint(page: any, sessionId: string, targetUrl: string, timeout?: number): Promise<FullFingerprint>;
//# sourceMappingURL=collector.d.ts.map