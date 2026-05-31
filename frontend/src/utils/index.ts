import dayjs from 'dayjs';

export function formatTimestamp(timestamp: number): string {
  return dayjs(timestamp).format('YYYY-MM-DD HH:mm:ss');
}

export function formatDuration(ms: number): string {
  if (ms < 1000) {
    return `${ms}ms`;
  }
  if (ms < 60000) {
    return `${(ms / 1000).toFixed(2)}s`;
  }
  const minutes = Math.floor(ms / 60000);
  const seconds = ((ms % 60000) / 1000).toFixed(0);
  return `${minutes}m ${seconds}s`;
}

export function getScoreLevel(score: number): { level: string; color: string } {
  if (score >= 90) return { level: '极高', color: '#ff4d4f' };
  if (score >= 75) return { level: '高', color: '#fa8c16' };
  if (score >= 60) return { level: '中', color: '#faad14' };
  if (score >= 40) return { level: '低', color: '#52c41a' };
  return { level: '极低', color: '#1890ff' };
}

export function getRiskColor(score: number): string {
  if (score >= 90) return '#ff4d4f';
  if (score >= 75) return '#fa8c16';
  if (score >= 60) return '#faad14';
  if (score >= 40) return '#52c41a';
  return '#1890ff';
}

export function truncateString(str: string, maxLength: number = 50): string {
  if (str.length <= maxLength) return str;
  return str.substring(0, maxLength) + '...';
}

export function copyToClipboard(text: string): Promise<void> {
  return navigator.clipboard.writeText(text);
}

export function validateUrl(url: string): boolean {
  try {
    new URL(url);
    return true;
  } catch {
    return false;
  }
}

export function getBotRiskColor(riskLevel: string): string {
  switch (riskLevel) {
    case 'critical': return '#ff4d4f';
    case 'high': return '#fa8c16';
    case 'medium': return '#faad14';
    case 'low': return '#52c41a';
    default: return '#8c8c8c';
  }
}

export function getBotRiskText(riskLevel: string): string {
  switch (riskLevel) {
    case 'critical': return '极高风险';
    case 'high': return '高风险';
    case 'medium': return '中风险';
    case 'low': return '低风险';
    default: return '未知';
  }
}

export function getBotRiskBgColor(riskLevel: string): string {
  switch (riskLevel) {
    case 'critical': return '#fff1f0';
    case 'high': return '#fff7e6';
    case 'medium': return '#fffbe6';
    case 'low': return '#f6ffed';
    default: return '#fafafa';
  }
}
