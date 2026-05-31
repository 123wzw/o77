import React, { useEffect, useState } from 'react';
import {
  Card,
  Row,
  Col,
  Descriptions,
  Progress,
  Tag,
  Button,
  Space,
  Spin,
  message,
  List,
  Divider,
} from 'antd';
import {
  ArrowLeftOutlined,
  CopyOutlined,
  DownloadOutlined,
  BarChartOutlined,
  RobotOutlined,
  UserOutlined,
  SafetyOutlined,
} from '@ant-design/icons';
import { useParams, useNavigate } from 'react-router-dom';
import ReactECharts from 'echarts-for-react';
import { fingerprintApi, botDetectionApi } from '../services/api';
import { FingerprintRecord } from '../types';
import { formatTimestamp, getScoreLevel, copyToClipboard, getBotRiskColor, getBotRiskText, getBotRiskBgColor } from '../utils';
import FingerprintDisplay from '../components/FingerprintDisplay';

const Detail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [record, setRecord] = useState<FingerprintRecord | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (id) {
      loadRecord();
    }
  }, [id]);

  const loadRecord = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const response = await fingerprintApi.getRecord(id);
      if (response.success && response.data) {
        setRecord(response.data);
      } else {
        message.error(response.error || '加载失败');
      }
    } catch (error) {
      message.error('加载失败: ' + (error as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleCopyJson = async () => {
    if (record) {
      try {
        await copyToClipboard(JSON.stringify(record, null, 2));
        message.success('JSON已复制到剪贴板');
      } catch {
        message.error('复制失败');
      }
    }
  };

  const handleDownloadJson = () => {
    if (record) {
      const blob = new Blob([JSON.stringify(record, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `fingerprint-${record.id.substring(0, 8)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  const getRadarChart = () => {
    if (!record) return null;
    return {
      tooltip: { trigger: 'item' },
      radar: {
        indicator: [
          { name: 'Canvas', max: 100 },
          { name: 'WebGL', max: 100 },
          { name: 'Audio', max: 100 },
          { name: 'Navigator', max: 100 },
          { name: 'Plugins', max: 100 },
          { name: 'Screen', max: 100 },
          { name: 'Fonts', max: 100 },
        ],
      },
      series: [{
        type: 'radar',
        data: [{
          value: [
            record.score.canvas,
            record.score.webgl,
            record.score.audio,
            record.score.navigator,
            record.score.plugins,
            record.score.screen,
            record.score.fonts,
          ],
          name: '指纹分数',
          areaStyle: { opacity: 0.3 },
          lineStyle: { width: 2 },
          itemStyle: { color: '#1890ff' },
          areaColor: '#1890ff',
        }]
      }]
    };
  };

  const getScoreBarChart = () => {
    if (!record) return null;
    return {
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      grid: { left: '3%', right: '4%', bottom: '3%', containLabel: true },
      xAxis: {
        type: 'value',
        max: 100,
      },
      yAxis: {
        type: 'category',
        data: record.score.details.map(d => d.category),
      },
      series: [{
        type: 'bar',
        data: record.score.details.map(d => ({
          value: d.score,
          itemStyle: { color: getScoreLevel(d.score).color }
        })),
        label: {
          show: true,
          position: 'right',
          formatter: '{c}'
        }
      }]
    };
  };

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: '100px' }}>
        <Spin size="large" />
      </div>
    );
  }

  if (!record) {
    return (
      <div style={{ textAlign: 'center', padding: '100px' }}>
        <p>记录不存在</p>
        <Button onClick={() => navigate('/history')}>返回列表</Button>
      </div>
    );
  }

  const level = getScoreLevel(record.score.overall);
  const botPrediction = record.botPrediction;

  const handleLabel = async (label: 'bot' | 'human') => {
    try {
      const res = await botDetectionApi.addLabel(record.id, label, 'manual');
      if (res.success) {
        message.success(`已标注为 ${label === 'bot' ? 'Bot' : 'Human'}`);
        loadRecord();
      }
    } catch (error) {
      message.error('标注失败');
    }
  };

  const getBotIndicatorChart = () => {
    if (!botPrediction) return null;
    const topFeatures = Object.entries(botPrediction.featureImportance)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10);

    return {
      title: { text: 'Bot 特征重要性', left: 'center', textStyle: { fontSize: 14 } },
      tooltip: { trigger: 'axis' },
      grid: { left: '3%', right: '4%', bottom: '3%', containLabel: true },
      xAxis: { type: 'value' },
      yAxis: {
        type: 'category',
        data: topFeatures.map(([name]) => name),
        axisLabel: { fontSize: 10 },
      },
      series: [
        {
          type: 'bar',
          data: topFeatures.map(([, value]) => ({
            value: Math.round(value * 1000) / 10,
            itemStyle: { color: botPrediction.isBot ? '#ff4d4f' : '#52c41a' },
          })),
          label: { show: true, position: 'right', formatter: '{c}%', fontSize: 10 },
        },
      ],
    };
  };

  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/history')}>
          返回列表
        </Button>
      </div>

      <Row gutter={[16, 16]}>
        <Col xs={24} lg={8}>
          <Card>
            <div className="score-card">
              <div className="score-value" style={{ color: level.color }}>
                {record.score.overall.toFixed(1)}
              </div>
              <Tag color={level.color} style={{ fontSize: 18, padding: '4px 16px' }}>
                {level.level}识别风险
              </Tag>
              <div className="score-label" style={{ marginTop: 16 }}>
                综合指纹分数 / 100
              </div>
            </div>

            <Descriptions column={1} size="small" style={{ marginTop: 16 }}>
              <Descriptions.Item label="唯一性">
                <span style={{ fontWeight: 'bold', color: getScoreLevel(record.score.uniqueness).color }}>
                  {record.score.uniqueness.toFixed(1)}%
                </span>
              </Descriptions.Item>
              <Descriptions.Item label="信息熵">
                {record.score.entropy.toFixed(1)}
              </Descriptions.Item>
              <Descriptions.Item label="目标URL">
                {record.targetUrl}
              </Descriptions.Item>
              <Descriptions.Item label="页面标题">
                {record.fingerprint.title || '-'}
              </Descriptions.Item>
              <Descriptions.Item label="扫描时间">
                {formatTimestamp(record.createdAt)}
              </Descriptions.Item>
              <Descriptions.Item label="加载时间">
                {record.fingerprint.loadTime}ms
              </Descriptions.Item>
              <Descriptions.Item label="会话ID">
                <span className="monospace" style={{ fontSize: 12 }}>
                  {record.sessionId}
                </span>
              </Descriptions.Item>
            </Descriptions>

            <Space style={{ marginTop: 16 }}>
              <Button icon={<CopyOutlined />} onClick={handleCopyJson}>
                复制JSON
              </Button>
              <Button icon={<DownloadOutlined />} onClick={handleDownloadJson}>
                下载JSON
              </Button>
            </Space>
          </Card>
        </Col>

        <Col xs={24} lg={16}>
          <Card
            title="分数分析"
            extra={
              <Space>
                <Button type="primary" icon={<BarChartOutlined />} size="small">
                  分析报告
                </Button>
              </Space>
            }
          >
            <Row gutter={[16, 16]}>
              <Col xs={24} md={12}>
                <ReactECharts option={getRadarChart()} style={{ height: 300 }} />
              </Col>
              <Col xs={24} md={12}>
                <ReactECharts option={getScoreBarChart()} style={{ height: 300 }} />
              </Col>
            </Row>

            <Divider />

            <h4>评分详情</h4>
            <List
              grid={{ gutter: 16, column: 2 }}
              dataSource={record.score.details}
              renderItem={(item) => (
                <List.Item>
                  <Card size="small">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                      <span style={{ fontWeight: 600 }}>{item.category}</span>
                      <Tag color={getScoreLevel(item.score).color}>
                        {item.score} 分
                      </Tag>
                    </div>
                    <Progress
                      percent={item.score}
                      size="small"
                      strokeColor={getScoreLevel(item.score).color}
                    />
                    <div style={{ fontSize: 12, color: '#666', marginTop: 8 }}>
                      权重: {(item.weight * 100).toFixed(0)}%
                    </div>
                    <div style={{ fontSize: 12, color: '#999', marginTop: 4 }}>
                      {item.description}
                    </div>
                  </Card>
                </List.Item>
              )}
            />
          </Card>
        </Col>
      </Row>

      {botPrediction && (
        <Card
          title={
            <Space>
              <SafetyOutlined />
              Bot 检测分析
            </Space>
          }
          style={{ marginTop: 16 }}
          extra={
            <Space>
              <Tag color={getBotRiskColor(botPrediction.riskLevel)} style={{ fontSize: 14, padding: '4px 12px' }}>
                {botPrediction.isBot ? <RobotOutlined /> : <UserOutlined />}
                {' '}{getBotRiskText(botPrediction.riskLevel)}
              </Tag>
            </Space>
          }
        >
          <Row gutter={[16, 16]}>
            <Col xs={24} md={8}>
              <Card
                style={{
                  background: getBotRiskBgColor(botPrediction.riskLevel),
                  borderColor: getBotRiskColor(botPrediction.riskLevel),
                }}
              >
                <div style={{ textAlign: 'center' }}>
                  <div
                    style={{
                      fontSize: 48,
                      fontWeight: 'bold',
                      color: getBotRiskColor(botPrediction.riskLevel),
                    }}
                  >
                    {botPrediction.botScore}
                  </div>
                  <div style={{ fontSize: 16, color: '#666', marginTop: 8 }}>
                    Bot 可能性分数
                  </div>
                  <div style={{ fontSize: 14, color: '#999', marginTop: 4 }}>
                    Human: {botPrediction.humanScore} / Bot: {botPrediction.botScore}
                  </div>
                  <Divider />
                  <Descriptions column={1} size="small">
                    <Descriptions.Item label="分类结果">
                      <Tag color={botPrediction.isBot ? '#ff4d4f' : '#52c41a'}>
                        {botPrediction.isBot ? <RobotOutlined /> : <UserOutlined />}
                        {' '}{botPrediction.isBot ? 'Bot' : 'Human'}
                      </Tag>
                    </Descriptions.Item>
                    <Descriptions.Item label="置信度">
                      {(botPrediction.confidence * 100).toFixed(1)}%
                    </Descriptions.Item>
                    <Descriptions.Item label="模型版本">
                      {botPrediction.modelVersion}
                    </Descriptions.Item>
                    <Descriptions.Item label="检测时间">
                      {formatTimestamp(botPrediction.predictedAt)}
                    </Descriptions.Item>
                  </Descriptions>
                  <Space style={{ marginTop: 16 }}>
                    <Button
                      type={botPrediction.isBot ? 'default' : 'primary'}
                      icon={<UserOutlined />}
                      onClick={() => handleLabel('human')}
                    >
                      标注为 Human
                    </Button>
                    <Button
                      type={botPrediction.isBot ? 'primary' : 'default'}
                      danger={botPrediction.isBot}
                      icon={<RobotOutlined />}
                      onClick={() => handleLabel('bot')}
                    >
                      标注为 Bot
                    </Button>
                  </Space>
                </div>
              </Card>
            </Col>
            <Col xs={24} md={16}>
              <Row gutter={[16, 16]}>
                <Col xs={24} md={12}>
                  <Card title="Bot vs Human 概率" size="small">
                    <div style={{ padding: '8px 0' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                        <span><UserOutlined style={{ color: '#52c41a' }} /> Human</span>
                        <span style={{ fontWeight: 'bold', color: '#52c41a' }}>{botPrediction.humanScore}%</span>
                      </div>
                      <Progress
                        percent={botPrediction.humanScore}
                        strokeColor="#52c41a"
                        showInfo={false}
                        style={{ marginBottom: 16 }}
                      />
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                        <span><RobotOutlined style={{ color: '#ff4d4f' }} /> Bot</span>
                        <span style={{ fontWeight: 'bold', color: '#ff4d4f' }}>{botPrediction.botScore}%</span>
                      </div>
                      <Progress
                        percent={botPrediction.botScore}
                        strokeColor="#ff4d4f"
                        showInfo={false}
                      />
                    </div>
                  </Card>
                </Col>
                <Col xs={24} md={12}>
                  <Card title="主要检测指标" size="small">
                    <List
                      size="small"
                      dataSource={botPrediction.topIndicators.slice(0, 6)}
                      renderItem={(item) => (
                        <List.Item>
                          <Tag color={botPrediction.isBot ? '#ff4d4f' : '#52c41a'}>
                            {botPrediction.isBot ? '风险' : '正常'}
                          </Tag>
                          <span style={{ marginLeft: 8, fontSize: 12 }}>{item}</span>
                        </List.Item>
                      )}
                    />
                  </Card>
                </Col>
                <Col xs={24}>
                  <ReactECharts option={getBotIndicatorChart()} style={{ height: 320 }} />
                </Col>
              </Row>
            </Col>
          </Row>
        </Card>
      )}

      <Card
        title="指纹数据详情"
        style={{ marginTop: 16 }}
      >
        <FingerprintDisplay record={record} />
      </Card>
    </div>
  );
};

export default Detail;
