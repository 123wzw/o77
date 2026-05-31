import React, { useEffect, useState } from 'react';
import { Card, Row, Col, Statistic, Progress, Spin, Empty, Tag } from 'antd';
import {
  ScanOutlined,
  CheckCircleOutlined,
  BarChartOutlined,
  RiseOutlined,
  SafetyOutlined,
  RobotOutlined,
  UserOutlined,
} from '@ant-design/icons';
import ReactECharts from 'echarts-for-react';
import { fingerprintApi, clusterApi, botDetectionApi } from '../services/api';
import { StatsResponse, ClusterStatus, FingerprintRecord, ModelStatus } from '../types';
import { formatTimestamp, getScoreLevel, formatDuration, getBotRiskColor, getBotRiskText } from '../utils';
import { Link } from 'react-router-dom';

const Dashboard: React.FC = () => {
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [clusterStatus, setClusterStatus] = useState<ClusterStatus | null>(null);
  const [modelStatus, setModelStatus] = useState<ModelStatus | null>(null);
  const [latestRecords, setLatestRecords] = useState<FingerprintRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 5000);
    return () => clearInterval(interval);
  }, []);

  const loadData = async () => {
    try {
      const [statsRes, clusterRes, latestRes, modelRes] = await Promise.all([
        fingerprintApi.getStats(),
        clusterApi.getStatus(),
        fingerprintApi.getLatestRecords(5),
        botDetectionApi.getModelStatus().catch(() => ({ success: false } as { success: boolean; data?: ModelStatus })),
      ]);

      if (statsRes.success && statsRes.data) {
        setStats(statsRes.data);
      }
      if (clusterRes.success && clusterRes.data) {
        setClusterStatus(clusterRes.data);
      }
      if (latestRes.success && latestRes.data) {
        setLatestRecords(latestRes.data);
      }
      if (modelRes.success && 'data' in modelRes && modelRes.data) {
        setModelStatus(modelRes.data);
      }
    } catch (error) {
      console.error('Failed to load dashboard data:', error);
    } finally {
      setLoading(false);
    }
  };

  const getScoreDistributionChart = () => {
    if (!stats?.scoreDistribution) return null;
    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' }
      },
      grid: { left: '3%', right: '4%', bottom: '3%', containLabel: true },
      xAxis: {
        type: 'category',
        data: stats.scoreDistribution.map(d => d.range),
        axisLabel: { interval: 0 }
      },
      yAxis: { type: 'value' },
      series: [{
        data: stats.scoreDistribution.map(d => ({
          value: d.count,
          itemStyle: {
            color: d.range === '80-100' ? '#ff4d4f' :
                   d.range === '60-80' ? '#fa8c16' :
                   d.range === '40-60' ? '#faad14' :
                   d.range === '20-40' ? '#52c41a' : '#1890ff'
          }
        })),
        type: 'bar',
        label: { show: true, position: 'top' }
      }]
    };
  };

  const getScoreCategoryChart = () => {
    if (!stats || latestRecords.length === 0) return null;
    const latest = latestRecords[0];
    return {
      tooltip: { trigger: 'item' },
      legend: { orient: 'vertical', left: 'left' },
      series: [{
        type: 'pie',
        radius: ['40%', '70%'],
        avoidLabelOverlap: false,
        itemStyle: { borderRadius: 10, borderColor: '#fff', borderWidth: 2 },
        label: { show: false, position: 'center' },
        emphasis: {
          label: { show: true, fontSize: 24, fontWeight: 'bold' }
        },
        labelLine: { show: false },
        data: [
          { value: latest.score.canvas, name: 'Canvas' },
          { value: latest.score.webgl, name: 'WebGL' },
          { value: latest.score.audio, name: 'Audio' },
          { value: latest.score.navigator, name: 'Navigator' },
          { value: latest.score.plugins, name: 'Plugins' },
          { value: latest.score.screen, name: 'Screen' },
          { value: latest.score.fonts, name: 'Fonts' },
        ]
      }]
    };
  };

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: '50px' }}>
        <Spin size="large" />
      </div>
    );
  }

  return (
    <div>
      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} md={6}>
          <Card>
            <Statistic
              title="总扫描次数"
              value={stats?.total || 0}
              prefix={<ScanOutlined />}
              valueStyle={{ color: '#1890ff' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={6}>
          <Card>
            <Statistic
              title="今日扫描"
              value={stats?.today || 0}
              prefix={<RiseOutlined />}
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={6}>
          <Card>
            <Statistic
              title="平均指纹分数"
              value={stats?.avgScore || 0}
              precision={2}
              suffix="/ 100"
              prefix={<BarChartOutlined />}
              valueStyle={{ color: getScoreLevel(stats?.avgScore || 0).color }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={6}>
          <Card>
            <Statistic
              title="Bot检测模型"
              value={modelStatus?.isTrained ? '已训练' : '待训练'}
              prefix={<SafetyOutlined />}
              valueStyle={{ color: modelStatus?.isTrained ? '#52c41a' : '#faad14' }}
              suffix={
                modelStatus?.metrics ? (
                  <span style={{ fontSize: 12, color: '#8c8c8c' }}>
                    准确率 {(modelStatus.metrics.accuracy * 100).toFixed(0)}%
                  </span>
                ) : null
              }
            />
            <div style={{ marginTop: 8, fontSize: 12, color: '#8c8c8c' }}>
              <RobotOutlined style={{ color: '#ff4d4f', marginRight: 4 }} /> {modelStatus?.botSamples || 0} Bot ·
              <UserOutlined style={{ color: '#52c41a', margin: '0 4px 0 8px' }} /> {modelStatus?.humanSamples || 0} Human
            </div>
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col xs={24} lg={12}>
          <Card title="集群状态" extra={<Link to="/cluster">查看详情</Link>}>
            <Row gutter={[16, 16]}>
              <Col span={12}>
                <Statistic
                  title="工作节点"
                  value={`${clusterStatus?.activeWorkers || 0}/${clusterStatus?.totalWorkers || 0}`}
                  prefix={<CheckCircleOutlined />}
                  valueStyle={{ color: clusterStatus?.activeWorkers ? '#52c41a' : '#ff4d4f' }}
                />
              </Col>
              <Col span={12}>
                <Statistic
                  title="运行时间"
                  value={formatDuration(clusterStatus?.uptime || 0)}
                />
              </Col>
              <Col span={12}>
                <Statistic
                  title="待处理任务"
                  value={clusterStatus?.pendingTasks || 0}
                  valueStyle={{ color: clusterStatus?.pendingTasks ? '#faad14' : '#52c41a' }}
                />
              </Col>
              <Col span={12}>
                <Statistic
                  title="已完成任务"
                  value={clusterStatus?.completedTasks || 0}
                  valueStyle={{ color: '#52c41a' }}
                />
              </Col>
            </Row>
          </Card>
        </Col>
        <Col xs={24} lg={12}>
          <Card title="最新扫描 - 指纹构成">
            {latestRecords.length > 0 ? (
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                  <div>
                    <div style={{ fontSize: 12, color: '#666' }}>
                      目标: {latestRecords[0].targetUrl}
                    </div>
                    <div style={{ fontSize: 12, color: '#666' }}>
                      时间: {formatTimestamp(latestRecords[0].createdAt)}
                    </div>
                  </div>
                  <div className="score-card" style={{ textAlign: 'center' }}>
                    <div className="score-value" style={{ color: getScoreLevel(latestRecords[0].score.overall).color }}>
                      {latestRecords[0].score.overall.toFixed(1)}
                    </div>
                    <Tag color={getScoreLevel(latestRecords[0].score.overall).color}>
                      {getScoreLevel(latestRecords[0].score.overall).level}风险
                    </Tag>
                  </div>
                </div>
                <ReactECharts
                  option={getScoreCategoryChart()}
                  style={{ height: 280 }}
                />
              </div>
            ) : (
              <Empty description="暂无扫描记录" />
            )}
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col xs={24} lg={12}>
          <Card title="指纹分数分布">
            {stats?.scoreDistribution ? (
              <ReactECharts
                option={getScoreDistributionChart()}
                style={{ height: 300 }}
              />
            ) : (
              <Empty description="暂无数据" />
            )}
          </Card>
        </Col>
        <Col xs={24} lg={12}>
          <Card title="最近扫描记录" extra={<Link to="/history">查看全部</Link>}>
            {latestRecords.length > 0 ? (
              <div>
                {latestRecords.map((record) => (
                  <div
                    key={record.id}
                    style={{
                      padding: '12px 0',
                      borderBottom: '1px solid #f0f0f0',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {record.targetUrl}
                      </div>
                      <div style={{ fontSize: 12, color: '#666', marginTop: 4 }}>
                        {formatTimestamp(record.createdAt)}
                        {record.botPrediction && (
                          <Tag
                            color={getBotRiskColor(record.botPrediction.riskLevel)}
                            style={{ marginLeft: 8 }}
                          >
                            {record.botPrediction.isBot ? <RobotOutlined /> : <UserOutlined />}
                            {' '}{getBotRiskText(record.botPrediction.riskLevel)}
                            {' '}({Math.round(record.botPrediction.probability * 100)}%)
                          </Tag>
                        )}
                      </div>
                    </div>
                    <div style={{ marginLeft: 16, textAlign: 'center' }}>
                      <Progress
                        type="dashboard"
                        percent={record.score.overall}
                        width={60}
                        strokeColor={getScoreLevel(record.score.overall).color}
                        showInfo={false}
                      />
                      <div style={{ fontSize: 12, marginTop: 4 }}>
                        {record.score.overall.toFixed(0)}分
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <Empty description="暂无扫描记录" />
            )}
          </Card>
        </Col>
      </Row>
    </div>
  );
};

export default Dashboard;
