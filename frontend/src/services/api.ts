import axios from 'axios';
import {
  FingerprintRecord,
  BrowserConfig,
  ClusterStatus,
  CrawlTask,
  StatsResponse,
  ApiResponse,
  CompareResponse,
  BotPrediction,
  ModelStatus,
  LabeledSample,
  ModelMetrics,
} from '../types';

const api = axios.create({
  baseURL: '/api',
  timeout: 60000,
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    console.error('API Error:', error);
    return Promise.reject(error);
  }
);

export const fingerprintApi = {
  scan: async (targetUrl: string, browserConfig?: BrowserConfig) => {
    const response = await api.post<ApiResponse<FingerprintRecord>>('/fingerprint/scan', {
      targetUrl,
      browserConfig,
    });
    return response.data;
  },

  batchScan: async (targetUrls: string[], browserConfig?: BrowserConfig, concurrency?: number) => {
    const response = await api.post<ApiResponse<{
      total: number;
      success: number;
      results: FingerprintRecord[];
    }>>('/fingerprint/batch-scan', {
      targetUrls,
      browserConfig,
      concurrency,
    });
    return response.data;
  },

  getRecords: async (limit = 50, offset = 0, targetUrl?: string) => {
    const params: Record<string, any> = { limit, offset };
    if (targetUrl) params.targetUrl = targetUrl;
    
    const response = await api.get<ApiResponse<{
      total: number;
      limit: number;
      offset: number;
      items: FingerprintRecord[];
    }>>('/fingerprint/records', { params });
    return response.data;
  },

  getLatestRecords: async (limit = 10) => {
    const response = await api.get<ApiResponse<FingerprintRecord[]>>('/fingerprint/records/latest', {
      params: { limit },
    });
    return response.data;
  },

  getRecord: async (id: string) => {
    const response = await api.get<ApiResponse<FingerprintRecord>>(`/fingerprint/records/${id}`);
    return response.data;
  },

  deleteRecord: async (id: string) => {
    const response = await api.delete<ApiResponse<void>>(`/fingerprint/records/${id}`);
    return response.data;
  },

  getStats: async () => {
    const response = await api.get<ApiResponse<StatsResponse>>('/fingerprint/stats');
    return response.data;
  },

  compare: async (record1: string, record2: string) => {
    const response = await api.get<ApiResponse<CompareResponse>>(
      `/fingerprint/compare/${record1}/${record2}`
    );
    return response.data;
  },
};

export const clusterApi = {
  getStatus: async () => {
    const response = await api.get<ApiResponse<ClusterStatus>>('/cluster/status');
    return response.data;
  },

  getTasks: async (status?: string) => {
    const params = status ? { status } : {};
    const response = await api.get<ApiResponse<CrawlTask[]>>('/cluster/tasks', { params });
    return response.data;
  },

  getTask: async (id: string) => {
    const response = await api.get<ApiResponse<CrawlTask>>(`/cluster/tasks/${id}`);
    return response.data;
  },

  cancelTask: async (id: string) => {
    const response = await api.post<ApiResponse<void>>(`/cluster/tasks/${id}/cancel`);
    return response.data;
  },

  clearTasks: async () => {
    const response = await api.post<ApiResponse<{ removed: number }>>('/cluster/tasks/clear');
    return response.data;
  },
};

export const botDetectionApi = {
  getModelStatus: async () => {
    const response = await api.get<ApiResponse<ModelStatus>>('/bot-detection/status');
    return response.data;
  },

  getSamples: async (page = 1, pageSize = 20, label?: 'bot' | 'human') => {
    const params: Record<string, any> = { page, pageSize };
    if (label) params.label = label;
    const response = await api.get<ApiResponse<{
      samples: LabeledSample[];
      total: number;
      page: number;
      pageSize: number;
      totalPages: number;
    }>>('/bot-detection/samples', { params });
    return response.data;
  },

  addLabel: async (recordId: string, label: 'bot' | 'human', labeledBy?: string, notes?: string) => {
    const response = await api.post<ApiResponse<{
      sample: LabeledSample;
      totalSamples: number;
    }>>('/bot-detection/label', {
      recordId,
      label,
      labeledBy,
      notes,
    });
    return response.data;
  },

  deleteSample: async (id: string) => {
    const response = await api.delete<ApiResponse<{
      deleted: boolean;
      remainingSamples: number;
    }>>(`/bot-detection/samples/${id}`);
    return response.data;
  },

  trainModel: async () => {
    const response = await api.post<ApiResponse<{
      metrics: ModelMetrics;
      status: ModelStatus;
    }>>('/bot-detection/train');
    return response.data;
  },

  resetModel: async () => {
    const response = await api.post<ApiResponse<{ message: string }>>('/bot-detection/reset');
    return response.data;
  },

  generateSynthetic: async (count = 50) => {
    const response = await api.post<ApiResponse<{
      message: string;
      botSamples: number;
      humanSamples: number;
      totalSamples: number;
    }>>('/bot-detection/generate-synthetic', { count });
    return response.data;
  },

  predictRecord: async (recordId: string) => {
    const response = await api.post<ApiResponse<{
      recordId: string;
      prediction: BotPrediction;
    }>>(`/bot-detection/predict/${recordId}`);
    return response.data;
  },

  getFeatures: async () => {
    const response = await api.get<ApiResponse<{
      features: Array<{ name: string; description: string }>;
      totalFeatures: number;
    }>>('/bot-detection/features');
    return response.data;
  },
};

export default api;
