import React, { useEffect, useState } from 'react';
import {
  Card,
  Table,
  Tag,
  Button,
  Space,
  Input,
  Popconfirm,
  message,
  Progress,
  Empty,
  Pagination,
  Dropdown,
  MenuProps,
} from 'antd';
import {
  SearchOutlined,
  DeleteOutlined,
  EyeOutlined,
  ReloadOutlined,
  RobotOutlined,
  UserOutlined,
  SafetyOutlined,
} from '@ant-design/icons';
import { fingerprintApi, botDetectionApi } from '../services/api';
import { FingerprintRecord } from '../types';
import { formatTimestamp, getScoreLevel, truncateString, getBotRiskColor, getBotRiskText } from '../utils';
import { useNavigate } from 'react-router-dom';

const History: React.FC = () => {
  const [records, setRecords] = useState<FingerprintRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [searchText, setSearchText] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    loadRecords();
  }, [page, pageSize, searchText]);

  const loadRecords = async () => {
    setLoading(true);
    try {
      const response = await fingerprintApi.getRecords(pageSize, (page - 1) * pageSize, searchText || undefined);
      if (response.success && response.data) {
        setRecords(response.data.items);
        setTotal(response.data.total);
      }
    } catch (error) {
      message.error('加载记录失败: ' + (error as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const response = await fingerprintApi.deleteRecord(id);
      if (response.success) {
        message.success('删除成功');
        loadRecords();
      } else {
        message.error(response.error || '删除失败');
      }
    } catch (error) {
      message.error('删除失败: ' + (error as Error).message);
    }
  };

  const handleSearch = (value: string) => {
    setSearchText(value);
    setPage(1);
  };

  const handleLabel = async (recordId: string, label: 'bot' | 'human') => {
    try {
      const res = await botDetectionApi.addLabel(recordId, label, 'manual');
      if (res.success) {
        message.success(`已标注为 ${label === 'bot' ? 'Bot' : 'Human'}`);
      }
    } catch (error) {
      message.error('标注失败');
    }
  };

  const getLabelMenu = (record: FingerprintRecord): MenuProps => ({
    items: [
      {
        key: 'bot',
        icon: <RobotOutlined style={{ color: '#ff4d4f' }} />,
        label: '标注为 Bot',
        onClick: () => handleLabel(record.id, 'bot'),
      },
      {
        key: 'human',
        icon: <UserOutlined style={{ color: '#52c41a' }} />,
        label: '标注为 Human',
        onClick: () => handleLabel(record.id, 'human'),
      },
    ],
  });

  const columns = [
    {
      title: '目标URL',
      dataIndex: 'targetUrl',
      key: 'targetUrl',
      ellipsis: true,
      render: (text: string) => (
        <span title={text}>{truncateString(text, 50)}</span>
      ),
    },
    {
      title: '页面标题',
      dataIndex: ['fingerprint', 'title'],
      key: 'title',
      ellipsis: true,
      render: (text: string) => text || '-',
    },
    {
      title: '指纹分数',
      dataIndex: ['score', 'overall'],
      key: 'score',
      width: 150,
      render: (score: number) => {
        const level = getScoreLevel(score);
        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Progress
              type="dashboard"
              percent={score}
              width={48}
              strokeColor={level.color}
              showInfo={false}
            />
            <div>
              <div style={{ fontWeight: 'bold', color: level.color }}>
                {score.toFixed(1)}
              </div>
              <Tag color={level.color} style={{ margin: 0 }}>
                {level.level}
              </Tag>
            </div>
          </div>
        );
      },
    },
    {
      title: '唯一性',
      dataIndex: ['score', 'uniqueness'],
      key: 'uniqueness',
      width: 120,
      render: (value: number) => (
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontWeight: 'bold' }}>{value.toFixed(1)}%</div>
        </div>
      ),
    },
    {
      title: '信息熵',
      dataIndex: ['score', 'entropy'],
      key: 'entropy',
      width: 100,
      render: (value: number) => value.toFixed(1),
    },
    {
      title: 'Bot检测',
      dataIndex: 'botPrediction',
      key: 'botPrediction',
      width: 180,
      render: (botPrediction: any) => {
        if (!botPrediction) {
          return <Tag color="default">待检测</Tag>;
        }
        return (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <Tag color={getBotRiskColor(botPrediction.riskLevel)}>
                {botPrediction.isBot ? <RobotOutlined /> : <UserOutlined />}
                {' '}{getBotRiskText(botPrediction.riskLevel)}
              </Tag>
            </div>
            <Progress
              percent={Math.round(botPrediction.probability * 100)}
              size="small"
              strokeColor={getBotRiskColor(botPrediction.riskLevel)}
              format={(p) => `${p}%`}
            />
          </div>
        );
      },
    },
    {
      title: '加载时间',
      dataIndex: ['fingerprint', 'loadTime'],
      key: 'loadTime',
      width: 100,
      render: (value: number) => `${value}ms`,
    },
    {
      title: '扫描时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 170,
      render: (timestamp: number) => formatTimestamp(timestamp),
    },
    {
      title: '操作',
      key: 'action',
      width: 200,
      fixed: 'right' as const,
      render: (_: any, record: FingerprintRecord) => (
        <Space>
          <Button
            type="link"
            icon={<EyeOutlined />}
            onClick={() => navigate(`/detail/${record.id}`)}
          >
            详情
          </Button>
          <Dropdown menu={getLabelMenu(record)} trigger={['click']}>
            <Button type="link" icon={<SafetyOutlined />}>
              标注
            </Button>
          </Dropdown>
          <Popconfirm
            title="确认删除这条记录?"
            onConfirm={() => handleDelete(record.id)}
            okText="确认"
            cancelText="取消"
          >
            <Button type="link" danger icon={<DeleteOutlined />}>
              删除
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div>
      <Card
        title="历史扫描记录"
        extra={
          <Space>
            <Input.Search
              placeholder="搜索目标URL"
              allowClear
              enterButton={<SearchOutlined />}
              onSearch={handleSearch}
              style={{ width: 300 }}
            />
            <Button icon={<ReloadOutlined />} onClick={loadRecords}>
              刷新
            </Button>
          </Space>
        }
      >
        <Table
          dataSource={records}
          columns={columns}
          rowKey="id"
          loading={loading}
          pagination={false}
          scroll={{ x: 1200 }}
          locale={{
            emptyText: records.length === 0 && !loading ? (
              <Empty
                description={
                  <span>
                    暂无扫描记录
                    <br />
                    前往 <a href="#/scan">指纹扫描</a> 页面开始测试
                  </span>
                }
              />
            ) : null,
          }}
        />
        <div style={{ marginTop: 16, textAlign: 'right' }}>
          <Pagination
            current={page}
            pageSize={pageSize}
            total={total}
            onChange={setPage}
            onShowSizeChange={(current, size) => {
              setPage(current);
              setPageSize(size);
            }}
            showSizeChanger
            showQuickJumper
            showTotal={(total) => `共 ${total} 条记录`}
          />
        </div>
      </Card>
    </div>
  );
};

export default History;
