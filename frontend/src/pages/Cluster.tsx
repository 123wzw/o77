import React, { useEffect, useState } from 'react';
import {
  Card,
  Row,
  Col,
  Statistic,
  Table,
  Tag,
  Button,
  Space,
  Progress,
  message,
  Popconfirm,
} from 'antd';
import {
  PlayCircleOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  ClockCircleOutlined,
  ReloadOutlined,
  DeleteOutlined,
  StopOutlined,
} from '@ant-design/icons';
import { clusterApi } from '../services/api';
import { ClusterStatus, CrawlTask } from '../types';
import { formatTimestamp, formatDuration } from '../utils';

const Cluster: React.FC = () => {
  const [status, setStatus] = useState<ClusterStatus | null>(null);
  const [tasks, setTasks] = useState<CrawlTask[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 3000);
    return () => clearInterval(interval);
  }, []);

  const loadData = async () => {
    try {
      const [statusRes, tasksRes] = await Promise.all([
        clusterApi.getStatus(),
        clusterApi.getTasks(),
      ]);

      if (statusRes.success && statusRes.data) {
        setStatus(statusRes.data);
      }
      if (tasksRes.success && tasksRes.data) {
        setTasks(tasksRes.data);
      }
    } catch (error) {
      console.error('Failed to load cluster data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCancelTask = async (id: string) => {
    try {
      const response = await clusterApi.cancelTask(id);
      if (response.success) {
        message.success('任务已取消');
        loadData();
      } else {
        message.error(response.error || '取消失败');
      }
    } catch (error) {
      message.error('取消失败: ' + (error as Error).message);
    }
  };

  const handleClearTasks = async () => {
    try {
      const response = await clusterApi.clearTasks();
      if (response.success) {
        message.success(`已清除 ${response.data?.removed || 0} 条已完成任务`);
        loadData();
      } else {
        message.error(response.error || '清除失败');
      }
    } catch (error) {
      message.error('清除失败: ' + (error as Error).message);
    }
  };

  const getStatusTag = (status: CrawlTask['status']) => {
    const map = {
      pending: { color: 'default', icon: <ClockCircleOutlined />, text: '等待中' },
      running: { color: 'processing', icon: <PlayCircleOutlined />, text: '运行中' },
      completed: { color: 'success', icon: <CheckCircleOutlined />, text: '已完成' },
      failed: { color: 'error', icon: <CloseCircleOutlined />, text: '失败' },
    };
    const info = map[status];
    return (
      <Tag icon={info.icon} color={info.color}>
        {info.text}
      </Tag>
    );
  };

  const columns = [
    {
      title: '任务ID',
      dataIndex: 'id',
      key: 'id',
      width: 180,
      render: (text: string) => <span className="monospace">{text.substring(0, 16)}...</span>,
    },
    {
      title: '目标URL',
      dataIndex: 'targetUrl',
      key: 'targetUrl',
      ellipsis: true,
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (status: CrawlTask['status']) => getStatusTag(status),
    },
    {
      title: '优先级',
      dataIndex: 'priority',
      key: 'priority',
      width: 80,
      render: (p: number) => (p === 0 ? '普通' : `高 (${p})`),
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 170,
      render: (t: number) => formatTimestamp(t),
    },
    {
      title: '耗时',
      key: 'duration',
      width: 100,
      render: (_: any, record: CrawlTask) => {
        if (record.status === 'pending') return '-';
        const end = record.completedAt || Date.now();
        const start = record.startedAt || record.createdAt;
        return formatDuration(end - start);
      },
    },
    {
      title: '错误信息',
      dataIndex: 'error',
      key: 'error',
      ellipsis: true,
      render: (text: string) => text || '-',
    },
    {
      title: '操作',
      key: 'action',
      width: 120,
      render: (_: any, record: CrawlTask) => (
        <Space>
          {record.status === 'pending' && (
            <Popconfirm
              title="确认取消这个任务?"
              onConfirm={() => handleCancelTask(record.id)}
              okText="确认"
              cancelText="取消"
            >
              <Button type="link" danger icon={<StopOutlined />} size="small">
                取消
              </Button>
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ];

  return (
    <div>
      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} md={6}>
          <Card>
            <Statistic
              title="总工作节点"
              value={status?.totalWorkers || 0}
              suffix="个"
              valueStyle={{ color: '#1890ff' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={6}>
          <Card>
            <Statistic
              title="活跃节点"
              value={status?.activeWorkers || 0}
              suffix="个"
              valueStyle={{ color: status?.activeWorkers ? '#52c41a' : '#ff4d4f' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={6}>
          <Card>
            <Statistic
              title="待处理任务"
              value={status?.pendingTasks || 0}
              suffix="个"
              valueStyle={{ color: status?.pendingTasks ? '#faad14' : '#52c41a' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={6}>
          <Card>
            <Statistic
              title="已完成任务"
              value={status?.completedTasks || 0}
              suffix="个"
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col xs={24} md={12}>
          <Card
            title="任务状态统计"
            extra={<Button icon={<ReloadOutlined />} onClick={loadData} size="small">刷新</Button>}
          >
            <Row gutter={[16, 16]}>
              <Col span={12}>
                <Statistic
                  title="总任务数"
                  value={status?.tasks.total || 0}
                  valueStyle={{ color: '#1890ff' }}
                />
              </Col>
              <Col span={12}>
                <Statistic
                  title="运行中"
                  value={status?.tasks.running || 0}
                  valueStyle={{ color: '#1890ff' }}
                />
              </Col>
              <Col span={12}>
                <Statistic
                  title="失败任务"
                  value={status?.tasks.failed || 0}
                  valueStyle={{ color: '#ff4d4f' }}
                />
              </Col>
              <Col span={12}>
                <Statistic
                  title="运行时间"
                  value={formatDuration(status?.uptime || 0)}
                />
              </Col>
            </Row>

            <div style={{ marginTop: 16 }}>
              <h4>任务分布</h4>
              <div style={{ marginBottom: 8 }}>
                <span style={{ display: 'inline-block', width: 60 }}>完成率</span>
                <Progress
                  percent={status?.tasks.total ? Math.round((status.tasks.completed / status.tasks.total) * 100) : 0}
                  strokeColor="#52c41a"
                />
              </div>
              <div style={{ marginBottom: 8 }}>
                <span style={{ display: 'inline-block', width: 60 }}>失败率</span>
                <Progress
                  percent={status?.tasks.total ? Math.round((status.tasks.failed / status.tasks.total) * 100) : 0}
                  strokeColor="#ff4d4f"
                />
              </div>
            </div>
          </Card>
        </Col>
        <Col xs={24} md={12}>
          <Card title="节点资源使用">
            <div style={{ textAlign: 'center', padding: '20px 0' }}>
              <Progress
                type="dashboard"
                percent={status?.totalWorkers ? Math.round((status.activeWorkers / status.totalWorkers) * 100) : 0}
                width={150}
                strokeColor={{
                  '0%': '#108ee9',
                  '100%': '#87d068',
                }}
              />
              <div style={{ marginTop: 16, color: '#666' }}>
                节点使用率: {status?.totalWorkers ? Math.round((status.activeWorkers / status.totalWorkers) * 100) : 0}%
              </div>
            </div>
            <Row gutter={[8, 8]}>
              {Array.from({ length: status?.totalWorkers || 0 }).map((_, i) => (
                <Col span={8} key={i}>
                  <Card
                    size="small"
                    style={{
                      textAlign: 'center',
                      background: i < (status?.activeWorkers || 0) ? '#f6ffed' : '#fafafa',
                      borderColor: i < (status?.activeWorkers || 0) ? '#b7eb8f' : '#d9d9d9',
                    }}
                  >
                    <div style={{ fontSize: 24 }}>
                      {i < (status?.activeWorkers || 0) ? '🟢' : '⚪'}
                    </div>
                    <div style={{ fontSize: 12, color: '#666' }}>
                      节点 {i + 1}
                    </div>
                  </Card>
                </Col>
              ))}
            </Row>
          </Card>
        </Col>
      </Row>

      <Card
        title="任务列表"
        style={{ marginTop: 16 }}
        extra={
          <Space>
            <Button icon={<ReloadOutlined />} onClick={loadData} size="small">
              刷新
            </Button>
            <Popconfirm
              title="确认清除所有已完成的任务?"
              onConfirm={handleClearTasks}
              okText="确认"
              cancelText="取消"
            >
              <Button icon={<DeleteOutlined />} size="small">
                清除已完成
              </Button>
            </Popconfirm>
          </Space>
        }
      >
        <Table
          dataSource={tasks}
          columns={columns}
          rowKey="id"
          loading={loading}
          scroll={{ x: 1000 }}
          pagination={{
            pageSize: 10,
            showSizeChanger: true,
            showQuickJumper: true,
            showTotal: (total) => `共 ${total} 条任务`,
          }}
        />
      </Card>
    </div>
  );
};

export default Cluster;
