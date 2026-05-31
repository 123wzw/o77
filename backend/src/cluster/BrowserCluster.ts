import puppeteer from 'puppeteer-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
import { Cluster } from 'puppeteer-cluster';
import { v4 as uuidv4 } from 'uuid';
import { Mutex } from 'async-mutex';
import winston from 'winston';
import { BrowserConfig, ClusterStatus, CrawlTask, FingerprintRecord, FullFingerprint } from '../types/fingerprint';
import { collectFingerprint } from '../fingerprint/collector';
import { FingerprintScoring } from '../fingerprint/scoring';
import { Database } from '../storage/Database';
import { BotDetector } from '../ml/BotDetector';

puppeteer.use(StealthPlugin());

const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json()
  ),
  transports: [
    new winston.transports.Console(),
    new winston.transports.File({ filename: 'browser-cluster.log' })
  ]
});

export interface ClusterOptions {
  maxConcurrency?: number;
  headless?: boolean;
  defaultTimeout?: number;
  monitor?: boolean;
  puppeteerOptions?: puppeteer.LaunchOptions;
}

const STEALTH_LAUNCH_ARGS = [
  '--no-sandbox',
  '--disable-setuid-sandbox',
  '--disable-dev-shm-usage',
  '--disable-blink-features=AutomationControlled',
  '--disable-features=AutomationControlled',
  '--disable-infobars',
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-background-timer-throttling',
  '--disable-backgrounding-occluded-windows',
  '--disable-renderer-backgrounding',
  '--disable-component-update',
  '--disable-domain-reliability',
  '--disable-extensions',
  '--disable-default-apps',
  '--disable-sync',
  '--metrics-recording-only',
  '--no-service-autorun',
  '--password-store=basic',
  '--use-mock-keychain',
  '--export-tagged-pdf',
  '--disable-hang-monitor',
  '--disable-prompt-on-repost',
  '--disable-client-side-phishing-detection',
  '--disable-breakpad',
  '--disable-component-extensions-with-background-pages',
  '--force-color-profile=srgb',
  '--enable-features=NetworkService,NetworkServiceInProcess',
  '--window-size=1920,1080',
];

const DEFAULT_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

function buildStealthScript(config: BrowserConfig): string {
  return `
(function() {
  'use strict';

  const userAgent = ${JSON.stringify(config.userAgent || DEFAULT_USER_AGENT)};
  const locale = ${JSON.stringify(config.locale || 'zh-CN')};
  const timezoneId = ${JSON.stringify(config.timezoneId || 'Asia/Shanghai')};
  const platform = 'Win32';

  // ========================================
  // 1. navigator.webdriver 彻底清除
  //    - 删除原有属性，重定义为 undefined
  //    - 修补 PropertyDescriptor 使检测脚本无法识别伪造
  // ========================================
  try {
    const descriptor = Object.getOwnPropertyDescriptor(Navigator.prototype, 'webdriver');
    if (descriptor) {
      Object.defineProperty(Navigator.prototype, 'webdriver', {
        get: () => undefined,
        set: (val) => {},
        configurable: true,
        enumerable: true,
      });
    }
    delete Navigator.prototype.webdriver;
    Object.defineProperty(navigator, 'webdriver', {
      get: () => undefined,
      configurable: true,
      enumerable: true,
    });
  } catch(e) {}

  // ========================================
  // 2. 完整的 window.chrome 对象模拟
  //    真实Chrome包含 app, csi, loadTimes 等
  // ========================================
  if (!window.chrome) {
    window.chrome = {};
  }
  if (!window.chrome.runtime) {
    window.chrome.runtime = {
      OnInstalledReason: {
        CHROME_UPDATE: 'chrome_update',
        INSTALL: 'install',
        SHARED_MODULE_UPDATE: 'shared_module_update',
        UPDATE: 'update',
      },
      OnRestartRequiredReason: {
        APP_UPDATE: 'app_update',
        OS_UPDATE: 'os_update',
        PERIODIC: 'periodic',
      },
      PlatformArch: {
        ARM: 'arm',
        MIPS: 'mips',
        MIPS64: 'mips64',
        X86_32: 'x86-32',
        X86_64: 'x86-64',
      },
      PlatformNaclArch: {
        ARM: 'arm',
        MIPS: 'mips',
        MIPS64: 'mips64',
        X86_32: 'x86-32',
        X86_64: 'x86-64',
      },
      PlatformOs: {
        ANDROID: 'android',
        CROS: 'cros',
        LINUX: 'linux',
        MAC: 'mac',
        OPENBSD: 'openbsd',
        WIN: 'win',
      },
      RequestUpdateCheckStatus: {
        NO_UPDATE: 'no_update',
        THROTTLED: 'throttled',
        UPDATE_AVAILABLE: 'update_available',
      },
      connect: function() {},
      sendMessage: function() {},
    };
  }
  if (!window.chrome.app) {
    window.chrome.app = {
      isInstalled: false,
      InstallState: {
        DISABLED: 'disabled',
        INSTALLED: 'installed',
        NOT_INSTALLED: 'not_installed',
      },
      RunningState: {
        CANNOT_RUN: 'cannot_run',
        READY_TO_RUN: 'ready_to_run',
        RUNNING: 'running',
      },
      getDetails: function() { return null; },
      getIsInstalled: function() { return false; },
      installState: function() { return 'not_installed'; },
    };
  }
  if (!window.chrome.csi) {
    window.chrome.csi = function() {
      return {
        onloadT: Date.now(),
        startE: Date.now(),
        pageT: Math.random() * 1000 + 500,
        tran: 15,
      };
    };
  }
  if (!window.chrome.loadTimes) {
    window.chrome.loadTimes = function() {
      const now = Date.now() / 1000;
      return {
        commitLoadTime: now - 0.3,
        connectionInfo: 'h2',
        finishDocumentLoadTime: now - 0.1,
        finishLoadTime: now,
        firstPaintAfterLoadTime: now - 0.05,
        firstPaintTime: now - 0.2,
        navigationType: 'Other',
        npnNegotiatedProtocol: 'h2',
        requestTime: now - 0.5,
        startLoadTime: now - 0.4,
        wasAlternateProtocolAvailable: false,
        wasFetchedViaSpdy: true,
        wasNpnNegotiated: true,
      };
    };
  }

  // ========================================
  // 3. navigator.plugins 真实模拟
  //    包含完整的 PluginArray 接口实现
  // ========================================
  function makeMimeType(type, suffixes, description) {
    function MimeType() {}
    MimeType.prototype = {
      type: type,
      suffixes: suffixes,
      description: description,
    };
    const mime = Object.create(MimeType.prototype);
    Object.defineProperties(mime, {
      type: { get: () => type, enumerable: true },
      suffixes: { get: () => suffixes, enumerable: true },
      description: { get: () => description, enumerable: true },
    });
    return mime;
  }

  function makePlugin(name, description, filename, version, mimes) {
    function Plugin() {}
    const plugin = Object.create(Plugin.prototype);
    const mimeObjs = mimes.map(m => {
      const mime = makeMimeType(m.type, m.suffixes, m.description);
      Object.defineProperty(mime, 'enabledPlugin', {
        get: () => plugin,
        enumerable: true,
      });
      return mime;
    });

    Object.defineProperties(plugin, {
      name: { get: () => name, enumerable: true },
      description: { get: () => description, enumerable: true },
      filename: { get: () => filename, enumerable: true },
      version: { get: () => version, enumerable: true },
      length: { get: () => mimeObjs.length, enumerable: true },
    });

    mimeObjs.forEach((mime, i) => {
      Object.defineProperty(plugin, i, {
        get: () => mime,
        enumerable: true,
        configurable: true,
      });
      Object.defineProperty(plugin, mime.type, {
        get: () => mime,
        enumerable: true,
        configurable: true,
      });
    });

    plugin[Symbol.iterator] = function*() { yield* mimeObjs; };
    plugin.item = function(i) { return plugin[i] || null; };
    plugin.namedItem = function(name) { return plugin[name] || null; };

    return { plugin, mimes: mimeObjs };
  }

  const pdfMimes = [
    { type: 'application/pdf', suffixes: 'pdf', description: 'Portable Document Format' },
    { type: 'text/pdf', suffixes: 'pdf', description: 'Portable Document Format' },
  ];
  const chromePdfMimes = [
    { type: 'application/x-google-chrome-pdf', suffixes: 'pdf', description: 'Portable Document Format' },
  ];
  const naclMimes = [
    { type: 'application/x-nacl', suffixes: '', description: 'Native Client Executable' },
    { type: 'application/x-pnacl', suffixes: '', description: 'Portable Native Client Executable' },
  ];

  const pdfPlugin = makePlugin('Chrome PDF Plugin', 'Portable Document Format', 'internal-pdf-viewer', '', pdfMimes);
  const chromePdfPlugin = makePlugin('Chrome PDF Viewer', '', 'mhjfbmdgcfjbbpaeojofohoefgiehjai', '', chromePdfMimes);
  const naclPlugin = makePlugin('Native Client', '', 'internal-nacl-plugin', '', naclMimes);

  const allPlugins = [pdfPlugin, chromePdfPlugin, naclPlugin];
  const allMimes = [...pdfPlugin.mimes, ...chromePdfPlugin.mimes, ...naclPlugin.mimes];

  function createFakeArray(items) {
    function FakeArray() {}
    const arr = Object.create(FakeArray.prototype);
    Object.defineProperty(arr, 'length', { get: () => items.length, enumerable: true });
    items.forEach((item, i) => {
      Object.defineProperty(arr, i, { get: () => item, enumerable: true, configurable: true });
    });
    arr[Symbol.iterator] = function*() { yield* items; };
    arr.item = function(i) { return arr[i] || null; };
    arr.namedItem = function(name) {
      for (const item of items) {
        if (item.name === name || item.type === name) return item;
      }
      return null;
    };
    arr.refresh = function() {};
    return arr;
  }

  const fakePlugins = createFakeArray(allPlugins.map(p => p.plugin));
  const fakeMimeTypes = createFakeArray(allMimes);

  Object.defineProperty(Navigator.prototype, 'plugins', {
    get: () => fakePlugins,
    configurable: true,
    enumerable: true,
  });

  Object.defineProperty(Navigator.prototype, 'mimeTypes', {
    get: () => fakeMimeTypes,
    configurable: true,
    enumerable: true,
  });

  // ========================================
  // 4. navigator.permissions.query 正确模拟
  // ========================================
  try {
    const originalQuery = window.navigator.permissions.query;
    Object.defineProperty(Navigator.prototype, 'permissions', {
      get: () => ({
        query: function(parameters) {
          const result = {
            name: parameters.name,
            state: 'prompt',
            onchange: null,
            addEventListener: function() {},
            removeEventListener: function() {},
            dispatchEvent: function() { return true; },
          };
          if (parameters.name === 'notifications') {
            result.state = Notification.permission === 'denied' ? 'denied' : 'prompt';
          } else if (parameters.name === 'geolocation') {
            result.state = 'prompt';
          } else if (parameters.name === 'push') {
            result.state = Notification.permission === 'denied' ? 'denied' : 'prompt';
          } else if (['midi', 'camera', 'microphone', 'persistent-storage'].includes(parameters.name)) {
            result.state = 'prompt';
          }
          return Promise.resolve(result);
        },
      }),
      configurable: true,
      enumerable: true,
    });
  } catch(e) {}

  // ========================================
  // 5. navigator.getBattery 模拟
  // ========================================
  try {
    Object.defineProperty(Navigator.prototype, 'getBattery', {
      value: function() {
        return Promise.resolve({
          charging: true,
          chargingTime: 0,
          dischargingTime: Infinity,
          level: 1.0,
          addEventListener: function() {},
          removeEventListener: function() {},
          dispatchEvent: function() { return true; },
          onchargingchange: null,
          onchargingtimechange: null,
          ondischargingtimechange: null,
          onlevelchange: null,
        });
      },
      writable: true,
      configurable: true,
      enumerable: true,
    });
  } catch(e) {}

  // ========================================
  // 6. navigator.connection 模拟
  // ========================================
  try {
    if (!navigator.connection) {
      Object.defineProperty(Navigator.prototype, 'connection', {
        get: () => ({
          effectiveType: '4g',
          rtt: 50,
          downlink: 10,
          saveData: false,
          onchange: null,
          addEventListener: function() {},
          removeEventListener: function() {},
          dispatchEvent: function() { return true; },
        }),
        configurable: true,
        enumerable: true,
      });
    }
  } catch(e) {}

  // ========================================
  // 7. navigator 属性深度修补
  //    platform / languages / hardwareConcurrency / deviceMemory
  // ========================================
  try {
    Object.defineProperty(Navigator.prototype, 'platform', {
      get: () => platform,
      configurable: true,
      enumerable: true,
    });
  } catch(e) {}

  try {
    Object.defineProperty(Navigator.prototype, 'languages', {
      get: () => Object.freeze([locale, locale.split('-')[0]]),
      configurable: true,
      enumerable: true,
    });
  } catch(e) {}

  try {
    Object.defineProperty(Navigator.prototype, 'hardwareConcurrency', {
      get: () => 8,
      configurable: true,
      enumerable: true,
    });
  } catch(e) {}

  try {
    Object.defineProperty(Navigator.prototype, 'deviceMemory', {
      get: () => 8,
      configurable: true,
      enumerable: true,
    });
  } catch(e) {}

  try {
    Object.defineProperty(Navigator.prototype, 'maxTouchPoints', {
      get: () => 0,
      configurable: true,
      enumerable: true,
    });
  } catch(e) {}

  try {
    Object.defineProperty(Navigator.prototype, 'vendor', {
      get: () => 'Google Inc.',
      configurable: true,
      enumerable: true,
    });
  } catch(e) {}

  try {
    Object.defineProperty(Navigator.prototype, 'productSub', {
      get: () => '20030107',
      configurable: true,
      enumerable: true,
    });
  } catch(e) {}

  try {
    Object.defineProperty(Navigator.prototype, 'vendorSub', {
      get: () => '',
      configurable: true,
      enumerable: true,
    });
  } catch(e) {}

  // ========================================
  // 8. UA 覆写（如用户指定了自定义UA）
  // ========================================
  if (${JSON.stringify(!!config.userAgent)}) {
    try {
      Object.defineProperty(Navigator.prototype, 'userAgent', {
        get: () => userAgent,
        configurable: true,
        enumerable: true,
      });
    } catch(e) {}
  }

  // ========================================
  // 9. iframe contentWindow 一致性修补
  //    防止检测脚本通过iframe获取真实的navigator.webdriver等
  // ========================================
  try {
    const originalContentWindow = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentWindow');
    Object.defineProperty(HTMLIFrameElement.prototype, 'contentWindow', {
      get: function() {
        const win = originalContentWindow ? originalContentWindow.get.call(this) : null;
        if (win) {
          try {
            if (win.Navigator.prototype) {
              Object.defineProperty(win.Navigator.prototype, 'webdriver', {
                get: () => undefined,
                configurable: true,
                enumerable: true,
              });
            }
          } catch(e) {}
        }
        return win;
      },
      configurable: true,
      enumerable: true,
    });
  } catch(e) {}

  try {
    const origCreateElement = document.createElement.bind(document);
    const patchIframe = (iframe) => {
      try {
        const origContentWindow = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentWindow');
        if (!origContentWindow) return;
        Object.defineProperty(iframe, 'contentWindow', {
          get: function() {
            const win = origContentWindow.get.call(this);
            if (win) {
              try {
                Object.defineProperty(win.Navigator.prototype, 'webdriver', {
                  get: () => undefined,
                  configurable: true,
                });
              } catch(e) {}
            }
            return win;
          },
          configurable: true,
        });
      } catch(e) {}
    };

    const origAppendChild = Node.prototype.appendChild;
    Node.prototype.appendChild = function(node) {
      if (node && node.tagName === 'IFRAME') {
        patchIframe(node);
      }
      return origAppendChild.call(this, node);
    };

    const origInsertBefore = Node.prototype.insertBefore;
    Node.prototype.insertBefore = function(newNode, refNode) {
      if (newNode && newNode.tagName === 'IFRAME') {
        patchIframe(newNode);
      }
      return origInsertBefore.call(this, newNode, refNode);
    };
  } catch(e) {}

  // ========================================
  // 10. Function.prototype.toString 保护
  //     使代理的原生函数 toString 仍返回 [native code]
  // ========================================
  try {
    const nativeToString = Function.prototype.toString;
    const fakeNativeToString = function() {
      if (this === window.navigator.permissions.query) {
        return 'function query() { [native code] }';
      }
      if (this === window.navigator.getBattery) {
        return 'function getBattery() { [native code] }';
      }
      for (const key of ['webdriver']) {
        const origDesc = Object.getOwnPropertyDescriptor(Navigator.prototype, key);
        if (origDesc && origDesc.get && this === origDesc.get) {
          return 'function get webdriver() { [native code] }';
        }
      }
      return nativeToString.call(this);
    };

    const toStringProxy = new Proxy(nativeToString, {
      apply: function(target, thisArg, argumentsList) {
        if (thisArg === fakeNativeToString) {
          return 'function toString() { [native code] }';
        }
        return nativeToString.call(thisArg);
      }
    });

    Function.prototype.toString = toStringProxy;
  } catch(e) {}

  // ========================================
  // 11. document.hasFocus 修补（headless 模式返回 false）
  // ========================================
  try {
    Object.defineProperty(Document.prototype, 'hasFocus', {
      value: function() { return true; },
      writable: true,
      configurable: true,
    });
  } catch(e) {}

  // ========================================
  // 12. window 外部尺寸修补（headless 下 outerWidth=0）
  // ========================================
  try {
    if (window.outerWidth === 0) {
      Object.defineProperty(window, 'outerWidth', {
        get: () => window.innerWidth,
        configurable: true,
      });
    }
    if (window.outerHeight === 0) {
      Object.defineProperty(window, 'outerHeight', {
        get: () => window.innerHeight + 85,
        configurable: true,
      });
    }
  } catch(e) {}

  // ========================================
  // 13. WebGL vendor/renderer 修补（headless 暴露 SwiftShader）
  // ========================================
  try {
    const getParameterOrig = WebGLRenderingContext.prototype.getParameter;
    WebGLRenderingContext.prototype.getParameter = function(param) {
      const debugInfo = this.getExtension('WEBGL_debug_renderer_info');
      if (debugInfo) {
        if (param === debugInfo.UNMASKED_VENDOR_WEBGL) {
          return 'Google Inc. (NVIDIA)';
        }
        if (param === debugInfo.UNMASKED_RENDERER_WEBGL) {
          return 'ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 SUPER Direct3D11 vs_5_0 ps_5_0, D3D11)';
        }
      }
      if (param === 37445) return 'Google Inc. (NVIDIA)';
      if (param === 37446) return 'ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 SUPER Direct3D11 vs_5_0 ps_5_0, D3D11)';
      return getParameterOrig.call(this, param);
    };

    if (typeof WebGL2RenderingContext !== 'undefined') {
      const getParameter2Orig = WebGL2RenderingContext.prototype.getParameter;
      WebGL2RenderingContext.prototype.getParameter = function(param) {
        const debugInfo = this.getExtension('WEBGL_debug_renderer_info');
        if (debugInfo) {
          if (param === debugInfo.UNMASKED_VENDOR_WEBGL) {
            return 'Google Inc. (NVIDIA)';
          }
          if (param === debugInfo.UNMASKED_RENDERER_WEBGL) {
            return 'ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 SUPER Direct3D11 vs_5_0 ps_5_0, D3D11)';
          }
        }
        if (param === 37445) return 'Google Inc. (NVIDIA)';
        if (param === 37446) return 'ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 SUPER Direct3D11 vs_5_0 ps_5_0, D3D11)';
        return getParameter2Orig.call(this, param);
      };
    }
  } catch(e) {}

  // ========================================
  // 14. 错误堆栈追踪清理
  //     隐藏 Puppeteer 注入脚本的堆栈痕迹
  // ========================================
  try {
    const origError = Error;
    const origCaptureStackTrace = Error.captureStackTrace;
    if (origCaptureStackTrace) {
      Error.captureStackTrace = function(obj, fn) {
        origCaptureStackTrace.call(this, obj, fn);
        if (obj.stack) {
          obj.stack = obj.stack
            .split('\\n')
            .filter(line =>
              !line.includes('puppeteer') &&
              !line.includes('__puppeteer_evaluation_script__') &&
              !line.includes('evaluateOnNewDocument')
            )
            .join('\\n');
        }
      };
    }
  } catch(e) {}

  // ========================================
  // 15. CDP (Chrome DevTools Protocol) 检测防护
  //     防止通过 Runtime.evaluate 等检测自动化
  // ========================================
  try {
    delete window.__cdAutomationLogId;
    delete window.__cdIsAutomation;
    delete window.__cdIsAutomationClient;
    delete window.__cdLastAutomationLogId;
    delete window.__webdriver_evaluate;
    delete window.__selenium_evaluate;
    delete window.__fxdriver_evaluate;
    delete window.__driver_unwrapped;
    delete window.__webdriver_unwrapped;
    delete window.__driver_evaluate;
    delete window.__selenium_unwrapped;
    delete window.__fxdriver_unwrapped;
    delete window.__phantomas;
    delete window._phantom;
    delete window.__nightmare;
    delete window._selenium;
    delete window.callSelenium;
    delete window._WEBDRIVER_ELEM_CACHE;
    delete window.ChromeDriverw;
    delete window.driver-HA;
    delete window.domAutomation;
    delete window.domAutomationController;
  } catch(e) {}

  // ========================================
  // 16. Console 检测防护
  //     防止通过 console 的行为检测 devtools
  // ========================================
  try {
    const origDebug = console.debug;
    const origLog = console.log;
    const origWarn = console.warn;
    const origError = console.error;
    const origInfo = console.info;

    Object.defineProperties(console, {
      debug: { get: () => origDebug, configurable: true },
      log: { get: () => origLog, configurable: true },
      warn: { get: () => origWarn, configurable: true },
      error: { get: () => origError, configurable: true },
      info: { get: () => origInfo, configurable: true },
    });

    Object.defineProperty(console, 'clear', {
      value: function() {},
      writable: true,
      configurable: true,
    });
  } catch(e) {}

  // ========================================
  // 17. screen 属性深度修补
  // ========================================
  try {
    const screenProps = {
      colorDepth: 24,
      pixelDepth: 24,
      availTop: 0,
      availLeft: 0,
    };
    for (const [key, value] of Object.entries(screenProps)) {
      const desc = Object.getOwnPropertyDescriptor(Screen.prototype, key);
      if (desc) {
        Object.defineProperty(Screen.prototype, key, {
          get: () => value,
          configurable: true,
          enumerable: true,
        });
      }
    }
  } catch(e) {}

  // ========================================
  // 18. 时区修补
  // ========================================
  try {
    const origDateTimeFormat = Intl.DateTimeFormat;
    const origResolvedOptions = Intl.DateTimeFormat.prototype.resolvedOptions;
    Intl.DateTimeFormat.prototype.resolvedOptions = function() {
      const opts = origResolvedOptions.call(this);
      opts.timeZone = timezoneId;
      return opts;
    };
  } catch(e) {}

  // ========================================
  // 19. Date.prototype.getTimezoneOffset 修补
  // ========================================
  try {
    const targetOffset = timezoneId === 'Asia/Shanghai' ? -480 :
                         timezoneId === 'America/New_York' ? 300 :
                         timezoneId === 'Europe/London' ? 0 :
                         timezoneId === 'Asia/Tokyo' ? -540 : -480;
    const origGetTimezoneOffset = Date.prototype.getTimezoneOffset;
    Date.prototype.getTimezoneOffset = function() {
      return targetOffset;
    };
  } catch(e) {}

  // ========================================
  // 20. 媒体设备枚举修补
  // ========================================
  try {
    if (navigator.mediaDevices && navigator.mediaDevices.enumerateDevices) {
      const origEnumerateDevices = navigator.mediaDevices.enumerateDevices.bind(navigator.mediaDevices);
      navigator.mediaDevices.enumerateDevices = function() {
        return origEnumerateDevices().then(devices => {
          return devices.map(d => ({
            deviceId: d.deviceId || '',
            groupId: d.groupId || '',
            kind: d.kind,
            label: '',
          }));
        });
      };
    }
  } catch(e) {}

  // ========================================
  // 21. SpeechSynthesis 修补
  // ========================================
  try {
    if (window.speechSynthesis) {
      const origGetVoices = window.speechSynthesis.getVoices;
      if (origGetVoices) {
        window.speechSynthesis.getVoices = function() {
          if (origGetVoices.call(this).length > 0) {
            return origGetVoices.call(this);
          }
          return [
            { voiceURI: 'Microsoft Huihui - Chinese (Simplified, PRC)', name: 'Microsoft Huihui', lang: 'zh-CN', localService: true, default: true },
            { voiceURI: 'Microsoft David - English (United States)', name: 'Microsoft David', lang: 'en-US', localService: true, default: false },
          ];
        };
      }
    }
  } catch(e) {}

  // ========================================
  // 22. Notification.permission 修补
  // ========================================
  try {
    Object.defineProperty(Notification, 'permission', {
      get: () => 'default',
      configurable: true,
    });
  } catch(e) {}

  // ========================================
  // 23. 阻止 Promise rejection 检测自动化
  // ========================================
  try {
    window.addEventListener('unhandledrejection', function(e) {
      const reason = e.reason;
      if (typeof reason === 'string' && (
        reason.includes('websocket') ||
        reason.includes('puppeteer') ||
        reason.includes('automation')
      )) {
        e.preventDefault();
      }
    });
  } catch(e) {}

})();
`;
}

export class BrowserCluster {
  private cluster: Cluster<any, FingerprintRecord | null> | null = null;
  private options: ClusterOptions;
  private scoring: FingerprintScoring;
  private db: Database;
  private botDetector: BotDetector;
  private mutex: Mutex = new Mutex();
  private startedAt: number = 0;
  private completedTasks: number = 0;
  private failedTasks: number = 0;
  private isInitialized: boolean = false;

  constructor(
    options: ClusterOptions = {},
    scoring: FingerprintScoring,
    db: Database,
    botDetector: BotDetector
  ) {
    this.options = {
      maxConcurrency: options.maxConcurrency || 3,
      headless: options.headless !== false,
      defaultTimeout: options.defaultTimeout || 30000,
      monitor: options.monitor !== false,
      puppeteerOptions: options.puppeteerOptions || {}
    };
    this.scoring = scoring;
    this.db = db;
    this.botDetector = botDetector;
  }

  public async init(): Promise<void> {
    if (this.isInitialized) {
      logger.info('Cluster already initialized');
      return;
    }

    const release = await this.mutex.acquire();
    try {
      logger.info(`Initializing browser cluster with ${this.options.maxConcurrency} workers`);

      const launchArgs = [
        ...STEALTH_LAUNCH_ARGS,
        ...(this.options.puppeteerOptions?.args || []),
      ];

      this.cluster = await Cluster.launch({
        concurrency: Cluster.CONCURRENCY_CONTEXT,
        maxConcurrency: this.options.maxConcurrency!,
        monitor: this.options.monitor,
        timeout: this.options.defaultTimeout,
        puppeteer,
        puppeteerOptions: {
          headless: this.options.headless ? 'new' : false,
          ignoreDefaultArgs: ['--enable-automation', '--enable-blink-features=IdleDetection'],
          ignoreHTTPSErrors: true,
          defaultViewport: {
            width: 1920,
            height: 1080,
            deviceScaleFactor: 1,
            isMobile: false,
            hasTouch: false,
            isLandscape: true,
          },
          ...this.options.puppeteerOptions,
          args: launchArgs,
        },
        retryLimit: 2,
        retryDelay: 1000
      });

      await this.cluster.task(this.taskHandler.bind(this));

      this.startedAt = Date.now();
      this.isInitialized = true;
      logger.info('Browser cluster initialized successfully');
    } catch (error) {
      logger.error('Failed to initialize cluster:', error);
      throw error;
    } finally {
      release();
    }
  }

  private async taskHandler({ page, data }: { page: puppeteer.Page; data: CrawlTask }): Promise<FingerprintRecord | null> {
    const sessionId = uuidv4();
    const loggerContext = { taskId: data.id, sessionId, targetUrl: data.targetUrl };

    try {
      logger.info('Starting task', loggerContext);

      await this.applyStealthToPage(page, data.browserConfig);

      const fingerprint = await collectFingerprint(
        page,
        sessionId,
        data.targetUrl,
        this.options.defaultTimeout
      );

      const allRecords = await this.db.getAllFingerprints();
      const score = await this.scoring.calculateScore(
        fingerprint,
        allRecords.map(r => r.fingerprint)
      );

      const botPrediction = this.botDetector.predict(fingerprint, score);

      const record: FingerprintRecord = {
        id: uuidv4(),
        createdAt: Date.now(),
        fingerprint,
        score,
        targetUrl: data.targetUrl,
        browserConfig: data.browserConfig || {},
        sessionId,
        botPrediction
      };

      await this.db.saveFingerprint(record);
      this.completedTasks++;

      logger.info('Task completed successfully', {
        ...loggerContext,
        overallScore: score.overall,
        uniqueness: score.uniqueness,
        isBot: botPrediction.isBot,
        botProbability: botPrediction.probability,
        riskLevel: botPrediction.riskLevel
      });

      return record;
    } catch (error) {
      this.failedTasks++;
      logger.error('Task failed:', { ...loggerContext, error: (error as Error).message });
      throw error;
    }
  }

  private async applyStealthToPage(page: puppeteer.Page, config?: BrowserConfig): Promise<void> {
    const mergedConfig: BrowserConfig = {
      userAgent: config?.userAgent || DEFAULT_USER_AGENT,
      viewport: config?.viewport || { width: 1920, height: 1080 },
      deviceScaleFactor: config?.deviceScaleFactor || 1,
      isMobile: config?.isMobile || false,
      hasTouch: config?.hasTouch || false,
      isLandscape: config?.isLandscape !== false,
      locale: config?.locale || 'zh-CN',
      timezoneId: config?.timezoneId || 'Asia/Shanghai',
      extraHeaders: config?.extraHeaders,
    };

    if (mergedConfig.viewport) {
      await page.setViewport({
        width: mergedConfig.viewport.width,
        height: mergedConfig.viewport.height,
        deviceScaleFactor: mergedConfig.deviceScaleFactor || 1,
        isMobile: mergedConfig.isMobile || false,
        hasTouch: mergedConfig.hasTouch || false,
        isLandscape: mergedConfig.isLandscape !== false,
      });
    }

    if (mergedConfig.userAgent) {
      await page.setUserAgent(mergedConfig.userAgent);
    }

    await page.setBypassCSP(true);

    if (mergedConfig.extraHeaders) {
      await page.setExtraHTTPHeaders(mergedConfig.extraHeaders);
    }

    await page.evaluateOnNewDocument(buildStealthScript(mergedConfig));

    try {
      const client = await page.createCDPSession();
      await client.send('Page.addScriptToEvaluateOnNewDocument', {
        source: buildStealthScript(mergedConfig),
        runImmediately: true,
      });

      await client.send('Network.setUserAgentOverride', {
        userAgent: mergedConfig.userAgent || DEFAULT_USER_AGENT,
        platform: 'Win32',
        userAgentMetadata: {
          brands: [
            { brand: 'Not_A Brand', version: '8' },
            { brand: 'Chromium', version: '120' },
            { brand: 'Google Chrome', version: '120' },
          ],
          fullVersion: '120.0.6099.130',
          platform: 'Windows',
          platformVersion: '10.0.0',
          architecture: 'x86',
          model: '',
          mobile: false,
        },
      });

      await client.send('Emulation.setLocaleOverride', {
        locale: mergedConfig.locale || 'zh-CN',
      });

      await client.send('Emulation.setTimezoneOverride', {
        timezoneId: mergedConfig.timezoneId || 'Asia/Shanghai',
      });

      await client.send('Emulation.setDeviceMetricsOverride', {
        width: mergedConfig.viewport?.width || 1920,
        height: mergedConfig.viewport?.height || 1080,
        deviceScaleFactor: mergedConfig.deviceScaleFactor || 1,
        mobile: false,
        screenWidth: mergedConfig.viewport?.width || 1920,
        screenHeight: mergedConfig.viewport?.height || 1080,
      });

      await client.send('Page.setBypassCSP', { enabled: true });
    } catch (e) {
      logger.warn('CDP session setup warning:', (e as Error).message);
    }
  }

  public async executeTask(task: CrawlTask): Promise<FingerprintRecord | null> {
    if (!this.cluster || !this.isInitialized) {
      throw new Error('Cluster not initialized');
    }

    try {
      const result = await this.cluster.execute(task);
      return result;
    } catch (error) {
      logger.error('Execute task error:', error);
      return null;
    }
  }

  public queueTask(task: CrawlTask): void {
    if (!this.cluster || !this.isInitialized) {
      throw new Error('Cluster not initialized');
    }

    this.cluster.queue(task);
  }

  public async getIdle(): Promise<void> {
    if (this.cluster) {
      await this.cluster.idle();
    }
  }

  public getStatus(): ClusterStatus {
    const clusterStats = (this.cluster as any)?.workers?.stats || {
      activeWorkers: 0,
      pendingTasks: 0
    };

    return {
      totalWorkers: this.options.maxConcurrency || 0,
      activeWorkers: clusterStats.activeWorkers || 0,
      pendingTasks: clusterStats.pendingTasks || 0,
      completedTasks: this.completedTasks,
      failedTasks: this.failedTasks,
      uptime: this.startedAt > 0 ? Date.now() - this.startedAt : 0
    };
  }

  public async close(): Promise<void> {
    const release = await this.mutex.acquire();
    try {
      if (this.cluster) {
        logger.info('Closing browser cluster');
        await this.cluster.close();
        this.cluster = null;
        this.isInitialized = false;
        logger.info('Browser cluster closed successfully');
      }
    } catch (error) {
      logger.error('Error closing cluster:', error);
    } finally {
      release();
    }
  }

  public isReady(): boolean {
    return this.isInitialized && this.cluster !== null;
  }
}
