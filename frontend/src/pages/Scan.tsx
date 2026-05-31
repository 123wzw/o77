import React, { useState } from 'react';
import {
  Card,
  Form,
  Input,
  Button,
  Space,
  InputNumber,
  Select,
  Row,
  Col,
  Tabs,
  message,
  Spin,
  Alert,
  Divider,
  Progress,
  Tag,
} from 'antd';
import { ScanOutlined, PlayCircleOutlined, SettingOutlined } from '@ant-design/icons';
import { fingerprintApi } from '../services/api';
import { FingerprintRecord, BrowserConfig } from '../types';
import { getScoreLevel, validateUrl, formatTimestamp } from '../utils';
import FingerprintDisplay from '../components/FingerprintDisplay';
import { useNavigate } from 'react-router-dom';

const { TextArea } = Input;
const { Option } = Select;

const Scan: React.FC = () => {
  const [form] = Form.useForm();
  const [batchForm] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<FingerprintRecord | null>(null);
  const [batchResults, setBatchResults] = useState<FingerprintRecord[]>([]);
  const [batchLoading, setBatchLoading] = useState(false);
  const navigate = useNavigate();

  const handleSingleScan = async (values: any) => {
    const { targetUrl, ...configValues } = values;

    if (!validateUrl(targetUrl)) {
      message.error('请输入有效的URL地址');
      return;
    }

    setLoading(true);
    setResult(null);

    try {
      const browserConfig: BrowserConfig = {};
      if (configValues.userAgent) browserConfig.userAgent = configValues.userAgent;
      if (configValues.viewportWidth && configValues.viewportHeight) {
        browserConfig.viewport = {
          width: configValues.viewportWidth,
          height: configValues.viewportHeight,
        };
      }
      if (configValues.deviceScaleFactor) {
        browserConfig.deviceScaleFactor = configValues.deviceScaleFactor;
      }
      if (configValues.locale) browserConfig.locale = configValues.locale;
      if (configValues.timezoneId) browserConfig.timezoneId = configValues.timezoneId;

      const response = await fingerprintApi.scan(targetUrl, browserConfig);

      if (response.success && response.data) {
        setResult(response.data);
        message.success('扫描完成');
      } else {
        message.error(response.error || '扫描失败');
      }
    } catch (error) {
      message.error('扫描失败: ' + (error as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleBatchScan = async (values: any) => {
    const { urls, concurrency, ...configValues } = values;
    const targetUrls = urls.split('\n').map((u: string) => u.trim()).filter(Boolean);

    if (targetUrls.length === 0) {
      message.error('请输入至少一个URL');
      return;
    }

    const invalidUrls = targetUrls.filter((u: string) => !validateUrl(u));
    if (invalidUrls.length > 0) {
      message.error(`以下URL无效: ${invalidUrls.join(', ')}`);
      return;
    }

    setBatchLoading(true);
    setBatchResults([]);

    try {
      const browserConfig: BrowserConfig = {};
      if (configValues.batchUserAgent) browserConfig.userAgent = configValues.batchUserAgent;
      if (configValues.batchLocale) browserConfig.locale = configValues.batchLocale;
      if (configValues.batchTimezone) browserConfig.timezoneId = configValues.batchTimezone;

      const response = await fingerprintApi.batchScan(targetUrls, browserConfig, concurrency);

      if (response.success && response.data) {
        setBatchResults(response.data.results);
        message.success(`批量扫描完成，成功 ${response.data.success}/${response.data.total}`);
      } else {
        message.error(response.error || '批量扫描失败');
      }
    } catch (error) {
      message.error('批量扫描失败: ' + (error as Error).message);
    } finally {
      setBatchLoading(false);
    }
  };

  const viewDetail = (id: string) => {
    navigate(`/detail/${id}`);
  };

  const quickScan = async () => {
    form.setFieldsValue({
      targetUrl: 'https://www.baidu.com',
    });
    handleSingleScan(form.getFieldsValue());
  };

  return (
    <div>
      <Tabs
        defaultActiveKey="single"
        items={[
          {
            key: 'single',
            label: (
              <span>
                <ScanOutlined />
                单次扫描
              </span>
            ),
            children: (
              <div>
                <Row gutter={[16, 16]}>
                  <Col xs={24} lg={12}>
                    <Card title="扫描配置" extra={<Button type="dashed" onClick={quickScan}>快速测试</Button>}>
                      <Form
                        form={form}
                        layout="vertical"
                        onFinish={handleSingleScan}
                        initialValues={{
                          viewportWidth: 1920,
                          viewportHeight: 1080,
                          deviceScaleFactor: 1,
                        }}
                      >
                        <Form.Item
                          name="targetUrl"
                          label="目标URL"
                          rules={[{ required: true, message: '请输入目标URL' }]}
                        >
                          <Input
                            placeholder="https://example.com"
                            prefix="🌐"
                            size="large"
                          />
                        </Form.Item>

                        <Divider orientation="left">
                          <SettingOutlined /> 浏览器配置（可选）
                        </Divider>

                        <Form.Item name="userAgent" label="自定义 User-Agent">
                          <Input placeholder="Mozilla/5.0..." />
                        </Form.Item>

                        <Row gutter={[8, 8]}>
                          <Col span={12}>
                            <Form.Item name="viewportWidth" label="视口宽度">
                              <InputNumber style={{ width: '100%' }} min={320} max={4096} />
                            </Form.Item>
                          </Col>
                          <Col span={12}>
                            <Form.Item name="viewportHeight" label="视口高度">
                              <InputNumber style={{ width: '100%' }} min={240} max={2160} />
                            </Form.Item>
                          </Col>
                        </Row>

                        <Form.Item name="deviceScaleFactor" label="设备像素比">
                          <InputNumber style={{ width: '100%' }} min={1} max={4} step={0.5} />
                        </Form.Item>

                        <Form.Item name="locale" label="语言区域">
                          <Select placeholder="选择语言区域" allowClear>
                            <Option value="zh-CN">中文 (zh-CN)</Option>
                            <Option value="en-US">英语 (en-US)</Option>
                            <Option value="ja-JP">日语 (ja-JP)</Option>
                            <Option value="ko-KR">韩语 (ko-KR)</Option>
                            <Option value="de-DE">德语 (de-DE)</Option>
                            <Option value="fr-FR">法语 (fr-FR)</Option>
                          </Select>
                        </Form.Item>

                        <Form.Item name="timezoneId" label="时区">
                          <Select placeholder="选择时区" allowClear>
                            <Option value="Asia/Shanghai">Asia/Shanghai (UTC+8)</Option>
                            <Option value="America/New_York">America/New_York (UTC-5)</Option>
                            <Option value="Europe/London">Europe/London (UTC+0)</Option>
                            <Option value="Asia/Tokyo">Asia/Tokyo (UTC+9)</Option>
                            <Option value="Australia/Sydney">Australia/Sydney (UTC+11)</Option>
                          </Select>
                        </Form.Item>

                        <Form.Item>
                          <Space>
                            <Button
                              type="primary"
                              htmlType="submit"
                              icon={<PlayCircleOutlined />}
                              loading={loading}
                              size="large"
                              block
                            >
                              {loading ? '扫描中...' : '开始扫描'}
                            </Button>
                          </Space>
                        </Form.Item>
                      </Form>
                    </Card>
                  </Col>

                  <Col xs={24} lg={12}>
                    <Card title="扫描结果">
                      {loading ? (
                        <div style={{ textAlign: 'center', padding: '60px' }}>
                          <Spin size="large" tip="正在采集指纹数据..." />
                          <div style={{ marginTop: 20, color: '#666' }}>
                            <p>正在访问目标网站...</p>
                            <p>采集 Canvas / WebGL / Audio 等指纹...</p>
                            <p>分析指纹唯一性评分...</p>
                          </div>
                        </div>
                      ) : result ? (
                        <div>
                          <Alert
                            message={`指纹分数: ${result.score.overall.toFixed(1)} / 100`}
                            description={`唯一性: ${result.score.uniqueness.toFixed(1)}% | 信息熵: ${result.score.entropy.toFixed(1)}`}
                            type={result.score.overall >= 75 ? 'warning' : result.score.overall >= 60 ? 'info' : 'success'}
                            showIcon
                            style={{ marginBottom: 16 }}
                          />

                          <div className="score-card">
                            <div
                              className="score-value"
                              style={{ color: getScoreLevel(result.score.overall).color }}
                            >
                              {result.score.overall.toFixed(1)}
                            </div>
                            <Tag color={getScoreLevel(result.score.overall).color} style={{ fontSize: 16 }}>
                              {getScoreLevel(result.score.overall).level}识别风险
                            </Tag>
                            <div className="score-label" style={{ marginTop: 8 }}>
                              页面加载时间: {result.fingerprint.loadTime}ms
                            </div>
                          </div>

                          <Row gutter={[8, 8]} style={{ marginTop: 16 }}>
                            {result.score.details.map((detail) => (
                              <Col span={12} key={detail.category}>
                                <div style={{ marginBottom: 8 }}>
                                  <div style={{ fontSize: 12, color: '#666', marginBottom: 4 }}>
                                    {detail.category}
                                  </div>
                                  <Progress
                                    percent={detail.score}
                                    size="small"
                                    strokeColor={getScoreLevel(detail.score).color}
                                  />
                                </div>
                              </Col>
                            ))}
                          </Row>

                          <div style={{ marginTop: 16, textAlign: 'center' }}>
                            <Button type="primary" onClick={() => viewDetail(result.id)}>
                              查看详细报告
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div style={{ textAlign: 'center', padding: '60px', color: '#999' }}>
                          <ScanOutlined style={{ fontSize: 48, marginBottom: 16 }} />
                          <p>输入URL并点击开始扫描</p>
                          <p style={{ fontSize: 12 }}>将采集浏览器指纹并分析唯一性</p>
                        </div>
                      )}
                    </Card>
                  </Col>
                </Row>

                {result && (
                  <Card
                    title="指纹详情"
                    style={{ marginTop: 16 }}
                    extra={<Button onClick={() => setResult(null)}>清除结果</Button>}
                  >
                    <FingerprintDisplay record={result} />
                  </Card>
                )}
              </div>
            ),
          },
          {
            key: 'batch',
            label: (
              <span>
                <ScanOutlined />
                批量扫描
              </span>
            ),
            children: (
              <div>
                <Row gutter={[16, 16]}>
                  <Col xs={24} lg={12}>
                    <Card title="批量扫描配置">
                      <Form
                        form={batchForm}
                        layout="vertical"
                        onFinish={handleBatchScan}
                        initialValues={{
                          concurrency: 3,
                        }}
                      >
                        <Form.Item
                          name="urls"
                          label="目标URL列表"
                          rules={[{ required: true, message: '请输入URL列表' }]}
                          extra="每行一个URL地址"
                        >
                          <TextArea
                            rows={8}
                            placeholder="https://example1.com&#10;https://example2.com&#10;https://example3.com"
                          />
                        </Form.Item>

                        <Form.Item name="concurrency" label="并发数">
                          <InputNumber min={1} max={10} style={{ width: '100%' }} />
                        </Form.Item>

                        <Divider orientation="left">浏览器配置（可选）</Divider>

                        <Form.Item name="batchUserAgent" label="自定义 User-Agent">
                          <Input placeholder="Mozilla/5.0..." />
                        </Form.Item>

                        <Form.Item name="batchLocale" label="语言区域">
                          <Select placeholder="选择语言区域" allowClear>
                            <Option value="zh-CN">中文 (zh-CN)</Option>
                            <Option value="en-US">英语 (en-US)</Option>
                            <Option value="ja-JP">日语 (ja-JP)</Option>
                          </Select>
                        </Form.Item>

                        <Form.Item name="batchTimezone" label="时区">
                          <Select placeholder="选择时区" allowClear>
                            <Option value="Asia/Shanghai">Asia/Shanghai</Option>
                            <Option value="America/New_York">America/New_York</Option>
                            <Option value="Europe/London">Europe/London</Option>
                          </Select>
                        </Form.Item>

                        <Form.Item>
                          <Button
                            type="primary"
                            htmlType="submit"
                            icon={<PlayCircleOutlined />}
                            loading={batchLoading}
                            size="large"
                            block
                          >
                            {batchLoading ? '扫描中...' : '开始批量扫描'}
                          </Button>
                        </Form.Item>
                      </Form>
                    </Card>
                  </Col>

                  <Col xs={24} lg={12}>
                    <Card title="批量扫描结果">
                      {batchLoading ? (
                        <div style={{ textAlign: 'center', padding: '60px' }}>
                          <Spin size="large" tip="批量扫描中..." />
                        </div>
                      ) : batchResults.length > 0 ? (
                        <div>
                          {batchResults.map((record, index) => (
                            <div
                              key={record.id}
                              style={{
                                padding: '12px',
                                borderBottom: '1px solid #f0f0f0',
                                marginBottom: 8,
                                borderRadius: 4,
                              }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <div style={{ flex: 1, minWidth: 0 }}>
                                  <div style={{ fontWeight: 500 }}>
                                    #{index + 1} {record.targetUrl}
                                  </div>
                                  <div style={{ fontSize: 12, color: '#666' }}>
                                    {formatTimestamp(record.createdAt)}
                                  </div>
                                </div>
                                <div style={{ textAlign: 'center', marginLeft: 16 }}>
                                  <div
                                    style={{
                                      fontSize: 20,
                                      fontWeight: 'bold',
                                      color: getScoreLevel(record.score.overall).color,
                                    }}
                                  >
                                    {record.score.overall.toFixed(0)}
                                  </div>
                                  <Tag color={getScoreLevel(record.score.overall).color}>
                                    {getScoreLevel(record.score.overall).level}
                                  </Tag>
                                </div>
                              </div>
                              <div style={{ textAlign: 'right', marginTop: 8 }}>
                                <Button size="small" onClick={() => viewDetail(record.id)}>
                                  查看详情
                                </Button>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div style={{ textAlign: 'center', padding: '60px', color: '#999' }}>
                          <ScanOutlined style={{ fontSize: 48, marginBottom: 16 }} />
                          <p>输入URL列表开始批量扫描</p>
                        </div>
                      )}
                    </Card>
                  </Col>
                </Row>
              </div>
            ),
          },
        ]}
      />
    </div>
  );
};

export default Scan;
