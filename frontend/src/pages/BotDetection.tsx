import React, { useState, useEffect } from 'react';
import {
  Card,
  Row,
  Col,
  Statistic,
  Progress,
  Button,
  Space,
  Table,
  Tag,
  Modal,
  Form,
  Input,
  Select,
  message,
  Popconfirm,
  Tabs,
  List,
  Alert,
  Descriptions,
} from 'antd';
import {
  RobotOutlined,
  UserOutlined,
  ThunderboltOutlined,
  ReloadOutlined,
  PlayCircleOutlined,
  DeleteOutlined,
  ExperimentOutlined,
  BarChartOutlined,
  SafetyOutlined,
} from '@ant-design/icons';
import ReactECharts from 'echarts-for-react';
import { botDetectionApi } from '../services/api';
import { ModelStatus, LabeledSample, ModelMetrics } from '../types';
import { formatTimestamp } from '../utils';

const { Option } = Select;
const { TextArea } = Input;

const BotDetection: React.FC = () => {
  const [modelStatus, setModelStatus] = useState<ModelStatus | null>(null);
  const [samples, setSamples] = useState<LabeledSample[]>([]);
  const [loading, setLoading] = useState(false);
  const [trainLoading, setTrainLoading] = useState(false);
  const [pagination, setPagination] = useState({ current: 1, pageSize: 10, total: 0 });
  const [labelFilter, setLabelFilter] = useState<'bot' | 'human' | undefined>();
  const [isLabelModalOpen, setIsLabelModalOpen] = useState(false);
  const [labelForm] = Form.useForm();
  const [features, setFeatures] = useState<Array<{ name: string; description: string }>>([]);

  useEffect(() => {
    loadData();
    loadFeatures();
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);
      const [statusRes, samplesRes] = await Promise.all([
        botDetectionApi.getModelStatus(),
        botDetectionApi.getSamples(pagination.current, pagination.pageSize, labelFilter),
      ]);

      if (statusRes.success && statusRes.data) {
        setModelStatus(statusRes.data);
      }
      if (samplesRes.success && samplesRes.data) {
        setSamples(samplesRes.data.samples);
        setPagination((prev) => ({ ...prev, total: samplesRes.data!.total }));
      }
    } catch (error) {
      message.error('加载数据失败');
    } finally {
      setLoading(false);
    }
  };

  const loadFeatures = async () => {
    try {
      const res = await botDetectionApi.getFeatures();
      if (res.success && res.data) {
        setFeatures(res.data.features);
      }
    } catch (error) {
      console.error('加载特征列表失败');
    }
  };

  const handleTrain = async () => {
    if (!modelStatus || modelStatus.labeledSamples < 10) {
      message.warning('至少需要10个标注样本才能训练');
      return;
    }
    if (modelStatus.botSamples < 3 || modelStatus.humanSamples < 3) {
      message.warning('每个类别至少需要3个样本');
      return;
    }

    try {
      setTrainLoading(true);
      const res = await botDetectionApi.trainModel();
      if (res.success && res.data) {
        message.success(
          `模型训练完成！准确率: ${(res.data.metrics.accuracy * 100).toFixed(2)}%, F1: ${(res.data.metrics.f1Score * 100).toFixed(2)}%`
        );
        setModelStatus(res.data.status);
      }
    } catch (error) {
      message.error('模型训练失败');
    } finally {
      setTrainLoading(false);
    }
  };

  const handleGenerateSynthetic = async () => {
    Modal.confirm({
      title: '生成合成训练数据',
      content: '将生成50条合成的训练数据（25条Bot，25条Human），用于快速测试模型功能。是否继续？',
      onOk: async () => {
        try {
          const res = await botDetectionApi.generateSynthetic(50);
          if (res.success && res.data) {
            message.success(res.data.message);
            loadData();
          }
        } catch (error) {
          message.error('生成合成数据失败');
        }
      },
    });
  };

  const handleReset = async () => {
    Modal.confirm({
      title: '确认重置模型',
      content: '此操作将清除所有标注数据和已训练的模型，且不可恢复。是否继续？',
      okText: '确认重置',
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const res = await botDetectionApi.resetModel();
          if (res.success) {
            message.success('模型已重置');
            loadData();
          }
        } catch (error) {
          message.error('重置失败');
        }
      },
    });
  };

  const handleDeleteSample = async (id: string) => {
    try {
      const res = await botDetectionApi.deleteSample(id);
      if (res.success) {
        message.success('样本已删除');
        loadData();
      }
    } catch (error) {
      message.error('删除失败');
    }
  };

  const handleTableChange = (newPagination: any) => {
    setPagination((prev) => ({ ...prev, current: newPagination.current, pageSize: newPagination.pageSize }));
    loadData();
  };

  const handleLabelFilterChange = (value: 'bot' | 'human' | undefined) => {
    setLabelFilter(value);
    setPagination((prev) => ({ ...prev, current: 1 }));
    loadData();
  };

  const renderConfusionMatrix = (metrics: ModelMetrics) => {
    const cm = metrics.confusionMatrix;
    return (
      <Card title="混淆矩阵" size="small">
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'center' }}>
          <thead>
            <tr>
              <th style={{ padding: '8px', border: '1px solid #f0f0f0' }}></th>
              <th style={{ padding: '8px', border: '1px solid #f0f0f0', color: '#52c41a' }}>预测: Human</th>
              <th style={{ padding: '8px', border: '1px solid #f0f0f0', color: '#ff4d4f' }}>预测: Bot</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style={{ padding: '8px', border: '1px solid #f0f0f0', color: '#52c41a', fontWeight: 500 }}>实际: Human</td>
              <td style={{ padding: '16px', border: '1px solid #f0f0f0', background: '#f6ffed', fontSize: '18px', fontWeight: 600 }}>
                {cm.trueNegatives}
              </td>
              <td style={{ padding: '16px', border: '1px solid #f0f0f0', background: '#fff1f0', fontSize: '18px', fontWeight: 600 }}>
                {cm.falsePositives}
              </td>
            </tr>
            <tr>
              <td style={{ padding: '8px', border: '1px solid #f0f0f0', color: '#ff4d4f', fontWeight: 500 }}>实际: Bot</td>
              <td style={{ padding: '16px', border: '1px solid #f0f0f0', background: '#fff1f0', fontSize: '18px', fontWeight: 600 }}>
                {cm.falseNegatives}
              </td>
              <td style={{ padding: '16px', border: '1px solid #f0f0f0', background: '#f6ffed', fontSize: '18px', fontWeight: 600 }}>
                {cm.truePositives}
              </td>
            </tr>
          </tbody>
        </table>
      </Card>
    );
  };

  const renderMetricsChart = (metrics: ModelMetrics) => {
    const option = {
      title: { text: '模型指标', left: 'center', textStyle: { fontSize: 14 } },
      tooltip: { trigger: 'axis' },
      radar: {
        indicator: [
          { name: '准确率', max: 1 },
          { name: '精确率', max: 1 },
          { name: '召回率', max: 1 },
          { name: 'F1分数', max: 1 },
          { name: 'AUC', max: 1 },
        ],
        center: ['50%', '55%'],
        radius: '60%',
      },
      series: [
        {
          type: 'radar',
          data: [
            {
              value: [metrics.accuracy, metrics.precision, metrics.recall, metrics.f1Score, metrics.auc],
              name: '模型性能',
              areaStyle: { opacity: 0.3 },
              lineStyle: { width: 2 },
            },
          ],
        },
      ],
    };
    return <ReactECharts option={option} style={{ height: '300px' }} />;
  };

  const renderFeatureImportance = (metrics: ModelMetrics) => {
    const topFeatures = Object.entries(metrics.featureImportance)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 15);

    const option = {
      title: { text: '特征重要性 Top 15', left: 'center', textStyle: { fontSize: 14 } },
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
          data: topFeatures.map(([, value]) => ({ value, itemStyle: { color: '#1890ff' } })),
          label: { show: true, position: 'right', formatter: '{c}', fontSize: 10 },
        },
      ],
    };
    return <ReactECharts option={option} style={{ height: '400px' }} />;
  };

  const columns = [
    {
      title: '标签',
      dataIndex: 'label',
      key: 'label',
      width: 100,
      render: (label: string) => (
        <Tag color={label === 'bot' ? '#ff4d4f' : '#52c41a'}>
          {label === 'bot' ? <RobotOutlined /> : <UserOutlined />} {label === 'bot' ? 'Bot' : 'Human'}
        </Tag>
      ),
    },
    {
      title: '目标网站',
      dataIndex: 'targetUrl',
      key: 'targetUrl',
      ellipsis: true,
    },
    {
      title: '标注者',
      dataIndex: 'labeledBy',
      key: 'labeledBy',
      width: 120,
    },
    {
      title: '备注',
      dataIndex: 'notes',
      key: 'notes',
      ellipsis: true,
    },
    {
      title: '标注时间',
      dataIndex: 'labeledAt',
      key: 'labeledAt',
      width: 180,
      render: (t: number) => formatTimestamp(t),
    },
    {
      title: '操作',
      key: 'action',
      width: 80,
      render: (_: any, record: LabeledSample) => (
        <Popconfirm title="确认删除此样本？" onConfirm={() => handleDeleteSample(record.id)}>
          <Button type="link" danger size="small" icon={<DeleteOutlined />}>
            删除
          </Button>
        </Popconfirm>
      ),
    },
  ];

  return (
    <div>
      <Row gutter={[16, 16]}>
        <Col span={24}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <h2 style={{ margin: 0 }}>
              <SafetyOutlined /> Bot 检测模型管理
            </h2>
            <Space>
              <Button icon={<ExperimentOutlined />} onClick={handleGenerateSynthetic}>
                生成合成数据
              </Button>
              <Button
                type="primary"
                icon={<PlayCircleOutlined />}
                loading={trainLoading}
                onClick={handleTrain}
                disabled={!modelStatus || modelStatus.labeledSamples < 10}
              >
                训练模型
              </Button>
              <Popconfirm title="确认重置模型？" onConfirm={handleReset} okText="重置" okButtonProps={{ danger: true }}>
                <Button icon={<ReloadOutlined />} danger>
                  重置
                </Button>
              </Popconfirm>
            </Space>
          </div>
        </Col>

        <Col xs={24} sm={12} md={6}>
          <Card>
            <Statistic
              title="已标注样本"
              value={modelStatus?.labeledSamples || 0}
              prefix={<BarChartOutlined />}
            />
            <div style={{ marginTop: 8, fontSize: 12, color: '#8c8c8c' }}>
              至少需要 10 个样本才能训练
            </div>
          </Card>
        </Col>
        <Col xs={24} sm={12} md={6}>
          <Card>
            <Statistic
              title="Bot 样本"
              value={modelStatus?.botSamples || 0}
              valueStyle={{ color: '#ff4d4f' }}
              prefix={<RobotOutlined />}
            />
            <div style={{ marginTop: 8, fontSize: 12, color: '#8c8c8c' }}>
              至少需要 3 个 Bot 样本
            </div>
          </Card>
        </Col>
        <Col xs={24} sm={12} md={6}>
          <Card>
            <Statistic
              title="Human 样本"
              value={modelStatus?.humanSamples || 0}
              valueStyle={{ color: '#52c41a' }}
              prefix={<UserOutlined />}
            />
            <div style={{ marginTop: 8, fontSize: 12, color: '#8c8c8c' }}>
              至少需要 3 个 Human 样本
            </div>
          </Card>
        </Col>
        <Col xs={24} sm={12} md={6}>
          <Card>
            <Statistic
              title="模型状态"
              value={modelStatus?.isTrained ? '已训练' : '未训练'}
              valueStyle={{ color: modelStatus?.isTrained ? '#52c41a' : '#faad14' }}
              prefix={<ThunderboltOutlined />}
            />
            {modelStatus?.isTrained && modelStatus.metrics && (
              <div style={{ marginTop: 8 }}>
                <Progress
                  percent={Math.round(modelStatus.metrics.accuracy * 100)}
                  size="small"
                  format={(p) => `准确率 ${p}%`}
                />
              </div>
            )}
          </Card>
        </Col>
      </Row>

      <Tabs defaultActiveKey="1" style={{ marginTop: 16 }}>
        <Tabs.TabPane tab="模型性能" key="1">
          {modelStatus?.isTrained && modelStatus.metrics ? (
            <Row gutter={[16, 16]}>
              <Col xs={24} md={12}>
                {renderConfusionMatrix(modelStatus.metrics)}
                <Card title="详细指标" size="small" style={{ marginTop: 16 }}>
                  <Descriptions column={2} size="small">
                    <Descriptions.Item label="准确率">
                      {(modelStatus.metrics.accuracy * 100).toFixed(2)}%
                    </Descriptions.Item>
                    <Descriptions.Item label="精确率">
                      {(modelStatus.metrics.precision * 100).toFixed(2)}%
                    </Descriptions.Item>
                    <Descriptions.Item label="召回率">
                      {(modelStatus.metrics.recall * 100).toFixed(2)}%
                    </Descriptions.Item>
                    <Descriptions.Item label="F1 分数">
                      {(modelStatus.metrics.f1Score * 100).toFixed(2)}%
                    </Descriptions.Item>
                    <Descriptions.Item label="AUC">
                      {(modelStatus.metrics.auc * 100).toFixed(2)}%
                    </Descriptions.Item>
                    <Descriptions.Item label="模型版本">
                      {modelStatus.version}
                    </Descriptions.Item>
                    <Descriptions.Item label="训练样本">
                      {modelStatus.metrics.trainingSamples}
                    </Descriptions.Item>
                    <Descriptions.Item label="测试样本">
                      {modelStatus.metrics.testSamples}
                    </Descriptions.Item>
                    <Descriptions.Item label="训练时间">
                      {modelStatus.trainedAt ? formatTimestamp(modelStatus.trainedAt) : '-'}
                    </Descriptions.Item>
                    <Descriptions.Item label="训练耗时">
                      {(modelStatus.trainingDuration / 1000).toFixed(2)}s
                    </Descriptions.Item>
                  </Descriptions>
                </Card>
              </Col>
              <Col xs={24} md={12}>
                <Card>{renderMetricsChart(modelStatus.metrics)}</Card>
              </Col>
              <Col span={24}>
                <Card>{renderFeatureImportance(modelStatus.metrics)}</Card>
              </Col>
            </Row>
          ) : (
            <Alert
              message="模型尚未训练"
              description={
                <div>
                  <p>请先标注足够的样本数据，然后点击「训练模型」按钮：</p>
                  <List size="small">
                    <List.Item>• 至少需要 10 个标注样本</List.Item>
                    <List.Item>• 每个类别（Bot/Human）至少需要 3 个样本</List.Item>
                    <List.Item>• 可以点击「生成合成数据」快速获得测试数据</List.Item>
                  </List>
                </div>
              }
              type="info"
              showIcon
            />
          )}
        </Tabs.TabPane>

        <Tabs.TabPane tab="标注数据" key="2">
          <Card
            extra={
              <Space>
                <Select
                  placeholder="按标签筛选"
                  allowClear
                  style={{ width: 150 }}
                  value={labelFilter}
                  onChange={handleLabelFilterChange}
                >
                  <Option value="bot">Bot</Option>
                  <Option value="human">Human</Option>
                </Select>
                <Button icon={<ReloadOutlined />} onClick={loadData} />
              </Space>
            }
          >
            <Table
              columns={columns}
              dataSource={samples}
              rowKey="id"
              loading={loading}
              pagination={{
                ...pagination,
                showSizeChanger: true,
                showQuickJumper: true,
                showTotal: (total) => `共 ${total} 条`,
              }}
              onChange={handleTableChange}
            />
          </Card>
        </Tabs.TabPane>

        <Tabs.TabPane tab="特征列表" key="3">
          <Card title={`特征列表（共 ${features.length} 个）`}>
            <Descriptions column={2} size="small" bordered>
              {features.map((f) => (
                <Descriptions.Item key={f.name} label={f.name}>
                  {f.description}
                </Descriptions.Item>
              ))}
            </Descriptions>
          </Card>
        </Tabs.TabPane>
      </Tabs>

      <Modal
        title="标注数据"
        open={isLabelModalOpen}
        onCancel={() => setIsLabelModalOpen(false)}
        footer={null}
      >
        <Form
          form={labelForm}
          layout="vertical"
          onFinish={async (values) => {
            try {
              const res = await botDetectionApi.addLabel(
                values.recordId,
                values.label,
                values.labeledBy,
                values.notes
              );
              if (res.success) {
                message.success('标注成功');
                setIsLabelModalOpen(false);
                labelForm.resetFields();
                loadData();
              }
            } catch (error) {
              message.error('标注失败');
            }
          }}
        >
          <Form.Item
            name="recordId"
            label="记录ID"
            rules={[{ required: true, message: '请输入记录ID' }]}
          >
            <Input placeholder="输入指纹记录ID" />
          </Form.Item>
          <Form.Item
            name="label"
            label="标签"
            rules={[{ required: true, message: '请选择标签' }]}
          >
            <Select placeholder="选择标签">
              <Option value="bot">
                <RobotOutlined /> Bot（爬虫/自动化）
              </Option>
              <Option value="human">
                <UserOutlined /> Human（真实人类）
              </Option>
            </Select>
          </Form.Item>
          <Form.Item name="labeledBy" label="标注者">
            <Input placeholder="标注者名称（可选）" defaultValue="manual" />
          </Form.Item>
          <Form.Item name="notes" label="备注">
            <TextArea rows={3} placeholder="添加备注信息（可选）" />
          </Form.Item>
          <Form.Item>
            <Space style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <Button onClick={() => setIsLabelModalOpen(false)}>取消</Button>
              <Button type="primary" htmlType="submit">
                提交标注
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default BotDetection;
