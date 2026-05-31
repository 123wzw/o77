"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateFingerprintCollectorScript = void 0;
exports.collectFingerprint = collectFingerprint;
const generateFingerprintCollectorScript = (sessionId, targetUrl) => {
    return `
    (async function() {
      const sessionId = '${sessionId}';
      const targetUrl = '${targetUrl}';
      
      function hashString(str) {
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
          const char = str.charCodeAt(i);
          hash = ((hash << 5) - hash) + char;
          hash = hash & hash;
        }
        return Math.abs(hash).toString(16);
      }

      function collectCanvas() {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = 400;
          canvas.height = 200;
          const ctx = canvas.getContext('2d');
          
          if (!ctx) return null;
          
          ctx.textBaseline = 'top';
          ctx.font = '14px Arial';
          ctx.fillStyle = '#f60';
          ctx.fillRect(125, 1, 62, 20);
          ctx.fillStyle = '#069';
          ctx.fillText('BrowserFingerprintTest', 2, 15);
          ctx.fillStyle = 'rgba(102, 204, 0, 0.7)';
          ctx.fillText('Anti-fingerprinting Test', 2, 45);
          
          ctx.beginPath();
          ctx.arc(50, 100, 40, 0, Math.PI * 2);
          ctx.fillStyle = '#ff00ff';
          ctx.fill();
          
          ctx.beginPath();
          ctx.moveTo(150, 50);
          ctx.lineTo(250, 150);
          ctx.lineTo(150, 150);
          ctx.closePath();
          ctx.fillStyle = '#00ffff';
          ctx.fill();
          
          const textRendering = window.getComputedStyle(document.body).textRendering || 'auto';
          const dataUrl = canvas.toDataURL();
          
          return {
            dataUrl: dataUrl.substring(0, 500),
            hash: hashString(dataUrl),
            textRendering
          };
        } catch (e) {
          return { dataUrl: '', hash: 'error', textRendering: 'error' };
        }
      }

      function collectWebGL() {
        try {
          const canvas = document.createElement('canvas');
          const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
          
          if (!gl) return null;
          
          const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
          const vendor = debugInfo ? gl.getParameter(debugInfo.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR);
          const renderer = debugInfo ? gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
          
          const parameters = {};
          const paramKeys = [
            'MAX_TEXTURE_SIZE', 'MAX_CUBE_MAP_TEXTURE_SIZE', 'MAX_RENDERBUFFER_SIZE',
            'MAX_VERTEX_ATTRIBS', 'MAX_VERTEX_UNIFORM_VECTORS', 'MAX_FRAGMENT_UNIFORM_VECTORS',
            'MAX_VARYING_VECTORS', 'MAX_TEXTURE_IMAGE_UNITS', 'MAX_VERTEX_TEXTURE_IMAGE_UNITS',
            'RED_BITS', 'GREEN_BITS', 'BLUE_BITS', 'ALPHA_BITS', 'DEPTH_BITS', 'STENCIL_BITS'
          ];
          
          for (const key of paramKeys) {
            try {
              parameters[key] = String(gl.getParameter(gl[key]));
            } catch (e) {
              parameters[key] = 'unknown';
            }
          }
          
          const extensions = gl.getSupportedExtensions() || [];
          const version = gl.getParameter(gl.VERSION);
          const shadingLangVersion = gl.getParameter(gl.SHADING_LANGUAGE_VERSION);
          
          const rawString = vendor + renderer + version + shadingLangVersion + JSON.stringify(parameters) + extensions.join(',');
          
          return {
            vendor,
            renderer,
            version,
            shadingLanguageVersion: shadingLangVersion,
            extensions,
            parameters,
            hash: hashString(rawString)
          };
        } catch (e) {
          return {
            vendor: 'error', renderer: 'error', version: 'error',
            shadingLanguageVersion: 'error', extensions: [], parameters: {},
            hash: 'error'
          };
        }
      }

      function collectAudio() {
        try {
          const AudioContext = window.AudioContext || window.webkitAudioContext;
          if (!AudioContext) return null;
          
          const audioCtx = new AudioContext();
          const oscillator = audioCtx.createOscillator();
          const analyser = audioCtx.createAnalyser();
          const gainNode = audioCtx.createGain();
          
          oscillator.type = 'sine';
          oscillator.frequency.setValueAtTime(440, audioCtx.currentTime);
          gainNode.gain.setValueAtTime(0.5, audioCtx.currentTime);
          
          oscillator.connect(gainNode);
          gainNode.connect(analyser);
          analyser.connect(audioCtx.destination);
          
          oscillator.start();
          
          const bufferLength = analyser.frequencyBinCount;
          const dataArray = new Uint8Array(bufferLength);
          analyser.getByteTimeDomainData(dataArray);
          
          oscillator.stop();
          
          const periodicWave = Array.from(dataArray).slice(0, 50);
          
          const rawString = audioCtx.sampleRate + audioCtx.destination.channelCount + 
                           JSON.stringify(periodicWave) + (audioCtx.baseLatency || '');
          
          return {
            baseLatency: audioCtx.baseLatency || null,
            sampleRate: audioCtx.sampleRate,
            channelCount: audioCtx.destination.channelCount,
            oscillatorFrequency: 440,
            periodicWave,
            hash: hashString(rawString)
          };
        } catch (e) {
          return {
            baseLatency: null, sampleRate: 0, channelCount: 0,
            oscillatorFrequency: 0, periodicWave: [], hash: 'error'
          };
        }
      }

      function collectNavigator() {
        const n = navigator;
        return {
          userAgent: n.userAgent,
          platform: n.platform,
          vendor: n.vendor,
          language: n.language,
          languages: n.languages ? Array.from(n.languages) : [n.language],
          cookiesEnabled: n.cookieEnabled,
          doNotTrack: n.doNotTrack || null,
          hardwareConcurrency: n.hardwareConcurrency || 0,
          deviceMemory: (n as any).deviceMemory || null,
          maxTouchPoints: n.maxTouchPoints || 0,
          webdriver: (n as any).webdriver || false,
          appVersion: n.appVersion,
          product: n.product,
          productSub: n.productSub,
          vendorSub: n.vendorSub
        };
      }

      function collectPlugins() {
        try {
          const plugins = navigator.plugins;
          const result = [];
          
          for (let i = 0; i < plugins.length; i++) {
            const plugin = plugins[i];
            const mimeTypes = [];
            for (let j = 0; j < plugin.length; j++) {
              mimeTypes.push(plugin[j].type);
            }
            result.push({
              name: plugin.name,
              description: plugin.description,
              filename: plugin.filename,
              version: plugin.version,
              mimeTypes
            });
          }
          
          return result;
        } catch (e) {
          return [];
        }
      }

      function collectScreen() {
        const s = screen;
        const orientation = s.orientation ? s.orientation.type : 'unknown';
        return {
          width: s.width,
          height: s.height,
          availWidth: s.availWidth,
          availHeight: s.availHeight,
          colorDepth: s.colorDepth,
          pixelDepth: s.pixelDepth,
          orientation,
          devicePixelRatio: window.devicePixelRatio
        };
      }

      function collectFonts() {
        try {
          const baseFonts = ['monospace', 'sans-serif', 'serif'];
          const testFonts = [
            'Arial', 'Arial Black', 'Arial Narrow', 'Calibri', 'Cambria', 'Cambria Math',
            'Comic Sans MS', 'Consolas', 'Courier', 'Courier New', 'Georgia', 'Helvetica',
            'Impact', 'Lucida Console', 'Lucida Sans Unicode', 'Microsoft Sans Serif',
            'Palatino Linotype', 'Segoe UI', 'Tahoma', 'Times', 'Times New Roman',
            'Trebuchet MS', 'Verdana', 'Century Gothic', 'Garamond', 'Book Antiqua'
          ];
          
          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');
          const detectedFonts = [];
          
          if (!ctx) return { detectedFonts: [], hash: '' };
          
          const testString = 'mmmmmmmmmwwwwwww';
          
          for (const font of testFonts) {
            let matched = false;
            for (const base of baseFonts) {
              ctx.font = '72px ' + base;
              const baseWidth = ctx.measureText(testString).width;
              
              ctx.font = '72px ' + font + ', ' + base;
              const testWidth = ctx.measureText(testString).width;
              
              if (Math.abs(baseWidth - testWidth) > 0.5) {
                matched = true;
                break;
              }
            }
            if (matched) {
              detectedFonts.push(font);
            }
          }
          
          return {
            detectedFonts,
            hash: hashString(detectedFonts.join(','))
          };
        } catch (e) {
          return { detectedFonts: [], hash: 'error' };
        }
      }

      function collectStorage() {
        return {
          localStorageSupported: typeof localStorage !== 'undefined',
          sessionStorageSupported: typeof sessionStorage !== 'undefined',
          indexedDBSupported: typeof indexedDB !== 'undefined',
          webSQLSupported: typeof (window as any).openDatabase !== 'undefined'
        };
      }

      function collectTimezone() {
        const d = new Date();
        return {
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          timezoneOffset: d.getTimezoneOffset()
        };
      }

      async function collectWebRTC() {
        const result = { localIPs: [] as string[], publicIPs: [] as string[], hasWebRTC: false };
        
        try {
          const RTCPeerConnection = window.RTCPeerConnection || 
                                   (window as any).webkitRTCPeerConnection || 
                                   (window as any).mozRTCPeerConnection;
          
          if (!RTCPeerConnection) return result;
          
          result.hasWebRTC = true;
          
          const pc = new RTCPeerConnection({
            iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
          });
          
          pc.createDataChannel('');
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          
          return new Promise((resolve) => {
            const ips = new Set<string>();
            const timeout = setTimeout(() => {
              pc.close();
              for (const ip of ips) {
                if (ip.startsWith('192.168.') || ip.startsWith('10.') || ip.startsWith('172.')) {
                  result.localIPs.push(ip);
                } else {
                  result.publicIPs.push(ip);
                }
              }
              resolve(result);
            }, 2000);
            
            pc.onicecandidate = (e: any) => {
              if (e.candidate) {
                const parts = e.candidate.candidate.split(' ');
                const ip = parts[4];
                if (ip && !ip.endsWith('.local')) {
                  ips.add(ip);
                }
              } else {
                clearTimeout(timeout);
                for (const ip of ips) {
                  if (ip.startsWith('192.168.') || ip.startsWith('10.') || ip.startsWith('172.16.')) {
                    result.localIPs.push(ip);
                  } else {
                    result.publicIPs.push(ip);
                  }
                }
                pc.close();
                resolve(result);
              }
            };
          });
        } catch (e) {
          return result;
        }
      }

      const startTime = Date.now();
      
      const canvas = collectCanvas();
      const webgl = collectWebGL();
      const audio = collectAudio();
      const navigator = collectNavigator();
      const plugins = collectPlugins();
      const screen = collectScreen();
      const fonts = collectFonts();
      const storage = collectStorage();
      const timezone = collectTimezone();
      const webrtc = await collectWebRTC();
      
      const loadTime = Date.now() - startTime;
      
      const fingerprint = {
        timestamp: Date.now(),
        sessionId,
        canvas,
        webgl,
        audio,
        navigator,
        plugins,
        screen,
        fonts,
        storage,
        timezone,
        webrtc,
        targetUrl,
        title: document.title,
        loadTime
      };
      
      return fingerprint;
    })();
  `;
};
exports.generateFingerprintCollectorScript = generateFingerprintCollectorScript;
async function collectFingerprint(page, sessionId, targetUrl, timeout = 30000) {
    const script = (0, exports.generateFingerprintCollectorScript)(sessionId, targetUrl);
    try {
        await page.goto(targetUrl, {
            waitUntil: 'networkidle2',
            timeout
        });
        const result = await page.evaluate(script);
        if (!result) {
            throw new Error('Failed to collect fingerprint');
        }
        return result;
    }
    catch (error) {
        console.error('Error collecting fingerprint:', error);
        throw error;
    }
}
//# sourceMappingURL=collector.js.map