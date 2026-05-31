import React from 'react';
import { Tabs, Descriptions, Tag, Collapse, Table, Row, Col, Alert } from 'antd';
import { FingerprintRecord } from '../types';
import { copyToClipboard } from '../utils';
import { message } from 'antd';

const { Panel } = Collapse;

interface Props {
  record: FingerprintRecord;
}

const FingerprintDisplay: React.FC<Props> = ({ record }) => {
  const fp = record.fingerprint;

  const handleCopyHash = async (hash: string) => {
    try {
      await copyToClipboard(hash);
      message.success('Hash已复制');
    } catch {
      message.error('复制失败');
    }
  };

  const renderHash = (hash: string, label: string) => (
    <div onClick={() => handleCopyHash(hash)} style={{ cursor: 'pointer' }} title="点击复制">
      <span className="hash-text">{hash}</span>
      <Tag color="blue" style={{ marginLeft: 8, fontSize: 10 }}>{label}</Tag>
    </div>
  );

  return (
    <Tabs
      items={[
        {
          key: 'canvas',
          label: '🎨 Canvas',
          children: (
            <div>
              <Alert
                message={`Canvas指纹分数: ${record.score.canvas} / 100`}
                type={record.score.canvas >= 75 ? 'warning' : 'info'}
                showIcon
                style={{ marginBottom: 16 }}
              />
              <Descriptions column={2} bordered size="small">
                <Descriptions.Item label="Canvas Hash">
                  {renderHash(fp.canvas?.hash || '', 'Canvas')}
                </Descriptions.Item>
                <Descriptions.Item label="文本渲染">
                  {fp.canvas?.textRendering || '-'}
                </Descriptions.Item>
                <Descriptions.Item label="DataURL (前500字符)" span={2}>
                  <div className="hash-text" style={{ fontSize: 11 }}>
                    {fp.canvas?.dataUrl || '-'}
                  </div>
                </Descriptions.Item>
              </Descriptions>
            </div>
          ),
        },
        {
          key: 'webgl',
          label: '🖥️ WebGL',
          children: (
            <div>
              <Alert
                message={`WebGL指纹分数: ${record.score.webgl} / 100`}
                type={record.score.webgl >= 75 ? 'warning' : 'info'}
                showIcon
                style={{ marginBottom: 16 }}
              />
              <Descriptions column={2} bordered size="small">
                <Descriptions.Item label="WebGL Hash">
                  {renderHash(fp.webgl?.hash || '', 'WebGL')}
                </Descriptions.Item>
                <Descriptions.Item label="供应商">
                  {fp.webgl?.vendor || '-'}
                </Descriptions.Item>
                <Descriptions.Item label="渲染器">
                  {fp.webgl?.renderer || '-'}
                </Descriptions.Item>
                <Descriptions.Item label="版本">
                  {fp.webgl?.version || '-'}
                </Descriptions.Item>
                <Descriptions.Item label="着色语言版本">
                  {fp.webgl?.shadingLanguageVersion || '-'}
                </Descriptions.Item>
                <Descriptions.Item label="扩展数量">
                  {fp.webgl?.extensions?.length || 0} 个
                </Descriptions.Item>
              </Descriptions>

              <Collapse style={{ marginTop: 16 }} size="small">
                <Panel header={`WebGL参数 (${Object.keys(fp.webgl?.parameters || {}).length}项)`} key="params">
                  <Descriptions column={2} bordered size="small">
                    {Object.entries(fp.webgl?.parameters || {}).map(([key, value]) => (
                      <Descriptions.Item key={key} label={key}>
                        {String(value)}
                      </Descriptions.Item>
                    ))}
                  </Descriptions>
                </Panel>
                <Panel header={`WebGL扩展 (${fp.webgl?.extensions?.length || 0}项)`} key="exts">
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                    {fp.webgl?.extensions?.map((ext, i) => (
                      <Tag key={i}>{ext}</Tag>
                    ))}
                  </div>
                </Panel>
              </Collapse>
            </div>
          ),
        },
        {
          key: 'audio',
          label: '🎵 Audio',
          children: (
            <div>
              <Alert
                message={`Audio指纹分数: ${record.score.audio} / 100`}
                type={record.score.audio >= 75 ? 'warning' : 'info'}
                showIcon
                style={{ marginBottom: 16 }}
              />
              <Descriptions column={2} bordered size="small">
                <Descriptions.Item label="Audio Hash">
                  {renderHash(fp.audio?.hash || '', 'Audio')}
                </Descriptions.Item>
                <Descriptions.Item label="采样率">
                  {fp.audio?.sampleRate || '-'} Hz
                </Descriptions.Item>
                <Descriptions.Item label="声道数">
                  {fp.audio?.channelCount || '-'}
                </Descriptions.Item>
                <Descriptions.Item label="基础延迟">
                  {fp.audio?.baseLatency !== null ? `${fp.audio.baseLatency}s` : '-'}
                </Descriptions.Item>
                <Descriptions.Item label="振荡器频率">
                  {fp.audio?.oscillatorFrequency || '-'} Hz
                </Descriptions.Item>
                <Descriptions.Item label="波形数据点">
                  {fp.audio?.periodicWave?.length || 0} 个
                </Descriptions.Item>
              </Descriptions>

              {fp.audio?.periodicWave && fp.audio.periodicWave.length > 0 && (
                <div style={{ marginTop: 16 }}>
                  <h4>音频波形数据 (前50点)</h4>
                  <div style={{ height: 100, background: '#f5f5f5', borderRadius: 4, padding: 8 }}>
                    <svg width="100%" height="100%" viewBox={`0 0 ${fp.audio.periodicWave.length} 256`}>
                      <polyline
                        fill="none"
                        stroke="#1890ff"
                        strokeWidth="2"
                        points={fp.audio.periodicWave.map((v, i) => `${i},${255 - v}`).join(' ')}
                      />
                    </svg>
                  </div>
                </div>
              )}
            </div>
          ),
        },
        {
          key: 'navigator',
          label: '🌐 Navigator',
          children: (
            <div>
              <Alert
                message={`Navigator指纹分数: ${record.score.navigator} / 100`}
                type={record.score.navigator >= 75 ? 'warning' : 'info'}
                showIcon
                style={{ marginBottom: 16 }}
              />
              <Descriptions column={2} bordered size="small">
                <Descriptions.Item label="User Agent" span={2}>
                  <span className="monospace" style={{ fontSize: 12 }}>
                    {fp.navigator?.userAgent || '-'}
                  </span>
                </Descriptions.Item>
                <Descriptions.Item label="平台">
                  {fp.navigator?.platform || '-'}
                </Descriptions.Item>
                <Descriptions.Item label="供应商">
                  {fp.navigator?.vendor || '-'}
                </Descriptions.Item>
                <Descriptions.Item label="语言">
                  {fp.navigator?.language || '-'}
                </Descriptions.Item>
                <Descriptions.Item label="语言列表">
                  {fp.navigator?.languages?.join(', ') || '-'}
                </Descriptions.Item>
                <Descriptions.Item label="Cookie启用">
                  {fp.navigator?.cookiesEnabled ? '是' : '否'}
                </Descriptions.Item>
                <Descriptions.Item label="Do Not Track">
                  {fp.navigator?.doNotTrack || '-'}
                </Descriptions.Item>
                <Descriptions.Item label="CPU核心数">
                  {fp.navigator?.hardwareConcurrency || '-'}
                </Descriptions.Item>
                <Descriptions.Item label="内存">
                  {fp.navigator?.deviceMemory ? `${fp.navigator.deviceMemory} GB` : '-'}
                </Descriptions.Item>
                <Descriptions.Item label="最大触摸点数">
                  {fp.navigator?.maxTouchPoints || '-'}
                </Descriptions.Item>
                <Descriptions.Item label="WebDriver">
                  {fp.navigator?.webdriver ? (
                    <Tag color="red">检测到自动化工具</Tag>
                  ) : (
                    <Tag color="green">未检测到</Tag>
                  )}
                </Descriptions.Item>
                <Descriptions.Item label="App版本" span={2}>
                  <span className="monospace" style={{ fontSize: 11 }}>
                    {fp.navigator?.appVersion || '-'}
                  </span>
                </Descriptions.Item>
              </Descriptions>
            </div>
          ),
        },
        {
          key: 'plugins',
          label: '🔌 Plugins',
          children: (
            <div>
              <Alert
                message={`Plugins指纹分数: ${record.score.plugins} / 100`}
                type={record.score.plugins >= 75 ? 'warning' : 'info'}
                showIcon
                style={{ marginBottom: 16 }}
              />
              <p style={{ marginBottom: 16 }}>
                检测到 <strong>{fp.plugins?.length || 0}</strong> 个浏览器插件
              </p>
              {fp.plugins && fp.plugins.length > 0 ? (
                <Table
                  dataSource={fp.plugins}
                  rowKey="name"
                  size="small"
                  pagination={false}
                  columns={[
                    { title: '名称', dataIndex: 'name', key: 'name' },
                    { title: '描述', dataIndex: 'description', key: 'description' },
                    { title: '文件名', dataIndex: 'filename', key: 'filename' },
                    { title: '版本', dataIndex: 'version', key: 'version' },
                    {
                      title: 'MIME类型',
                      dataIndex: 'mimeTypes',
                      key: 'mimeTypes',
                      render: (types: string[]) => types.map((t, i) => <Tag key={i}>{t}</Tag>),
                    },
                  ]}
                />
              ) : (
                <p>未检测到插件</p>
              )}
            </div>
          ),
        },
        {
          key: 'screen',
          label: '🖥️ Screen',
          children: (
            <div>
              <Alert
                message={`Screen指纹分数: ${record.score.screen} / 100`}
                type={record.score.screen >= 75 ? 'warning' : 'info'}
                showIcon
                style={{ marginBottom: 16 }}
              />
              <Row gutter={[16, 16]}>
                <Col xs={24} md={12}>
                  <Descriptions column={1} bordered size="small">
                    <Descriptions.Item label="分辨率">
                      {fp.screen?.width} x {fp.screen?.height}
                    </Descriptions.Item>
                    <Descriptions.Item label="可用区域">
                      {fp.screen?.availWidth} x {fp.screen?.availHeight}
                    </Descriptions.Item>
                    <Descriptions.Item label="颜色深度">
                      {fp.screen?.colorDepth} 位
                    </Descriptions.Item>
                    <Descriptions.Item label="像素深度">
                      {fp.screen?.pixelDepth} 位
                    </Descriptions.Item>
                  </Descriptions>
                </Col>
                <Col xs={24} md={12}>
                  <Descriptions column={1} bordered size="small">
                    <Descriptions.Item label="屏幕方向">
                      {fp.screen?.orientation || '-'}
                    </Descriptions.Item>
                    <Descriptions.Item label="设备像素比">
                      {fp.screen?.devicePixelRatio}x
                    </Descriptions.Item>
                    <Descriptions.Item label="视口尺寸">
                      {record.browserConfig.viewport
                        ? `${record.browserConfig.viewport.width} x ${record.browserConfig.viewport.height}`
                        : '-'}
                    </Descriptions.Item>
                  </Descriptions>
                </Col>
              </Row>
            </div>
          ),
        },
        {
          key: 'fonts',
          label: '📝 Fonts',
          children: (
            <div>
              <Alert
                message={`Fonts指纹分数: ${record.score.fonts} / 100`}
                type={record.score.fonts >= 75 ? 'warning' : 'info'}
                showIcon
                style={{ marginBottom: 16 }}
              />
              <Descriptions column={2} bordered size="small">
                <Descriptions.Item label="Fonts Hash">
                  {renderHash(fp.fonts?.hash || '', 'Fonts')}
                </Descriptions.Item>
                <Descriptions.Item label="检测到的字体数">
                  {fp.fonts?.detectedFonts?.length || 0} 个
                </Descriptions.Item>
              </Descriptions>
              {fp.fonts?.detectedFonts && fp.fonts.detectedFonts.length > 0 && (
                <div style={{ marginTop: 16 }}>
                  <h4>已检测字体</h4>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                    {fp.fonts.detectedFonts.map((font, i) => (
                      <Tag key={i} style={{ fontFamily: font }}>{font}</Tag>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ),
        },
        {
          key: 'other',
          label: '📋 其他信息',
          children: (
            <div>
              <Row gutter={[16, 16]}>
                <Col xs={24} md={12}>
                  <h4>时区信息</h4>
                  <Descriptions column={1} bordered size="small">
                    <Descriptions.Item label="时区">
                      {fp.timezone?.timezone || '-'}
                    </Descriptions.Item>
                    <Descriptions.Item label="时区偏移">
                      {fp.timezone?.timezoneOffset !== undefined
                        ? `UTC${fp.timezone.timezoneOffset > 0 ? '-' : '+'}${Math.abs(fp.timezone.timezoneOffset) / 60}`
                        : '-'}
                    </Descriptions.Item>
                  </Descriptions>
                </Col>
                <Col xs={24} md={12}>
                  <h4>存储支持</h4>
                  <Descriptions column={1} bordered size="small">
                    <Descriptions.Item label="LocalStorage">
                      {fp.storage?.localStorageSupported ? '✓ 支持' : '✗ 不支持'}
                    </Descriptions.Item>
                    <Descriptions.Item label="SessionStorage">
                      {fp.storage?.sessionStorageSupported ? '✓ 支持' : '✗ 不支持'}
                    </Descriptions.Item>
                    <Descriptions.Item label="IndexedDB">
                      {fp.storage?.indexedDBSupported ? '✓ 支持' : '✗ 不支持'}
                    </Descriptions.Item>
                    <Descriptions.Item label="WebSQL">
                      {fp.storage?.webSQLSupported ? '✓ 支持' : '✗ 不支持'}
                    </Descriptions.Item>
                  </Descriptions>
                </Col>
              </Row>

              <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
                <Col xs={24}>
                  <h4>WebRTC信息</h4>
                  <Descriptions column={2} bordered size="small">
                    <Descriptions.Item label="WebRTC支持">
                      {fp.webrtc?.hasWebRTC ? (
                        <Tag color="green">支持</Tag>
                      ) : (
                        <Tag color="red">不支持/已禁用</Tag>
                      )}
                    </Descriptions.Item>
                    <Descriptions.Item label="本地IP">
                      {fp.webrtc?.localIPs?.length > 0 ? fp.webrtc.localIPs.join(', ') : '-'}
                    </Descriptions.Item>
                    <Descriptions.Item label="公网IP" span={2}>
                      {fp.webrtc?.publicIPs?.length > 0 ? fp.webrtc.publicIPs.join(', ') : '-'}
                    </Descriptions.Item>
                  </Descriptions>
                </Col>
              </Row>
            </div>
          ),
        },
      ]}
    />
  );
};

export default FingerprintDisplay;
