import { FullFingerprint, FingerprintScore } from '../types/fingerprint';
export declare class FingerprintScoring {
    private knownHashes;
    calculateScore(fingerprint: FullFingerprint, allRecords?: FullFingerprint[]): Promise<FingerprintScore>;
    private calculateCanvasScore;
    private calculateWebGLScore;
    private calculateAudioScore;
    private calculateNavigatorScore;
    private calculatePluginsScore;
    private calculateScreenScore;
    private calculateFontsScore;
    private calculateOverallScore;
    private calculateUniqueness;
    private calculateEntropy;
    getCombinedHash(fp: FullFingerprint): string;
    getLevel(score: number): string;
    getColor(score: number): string;
}
//# sourceMappingURL=scoring.d.ts.map