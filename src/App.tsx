import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Editor } from 'amis-editor';
import { toast, confirm } from 'amis';
import { initialSchema } from './initialSchema';

const STORAGE_KEY = 'visual-editor-schema-v1';

/** 从 localStorage 读取上次保存的 Schema，失败则使用初始示例 */
function readStoredSchema(): any {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch (e) {
    // ignore
  }
  return initialSchema;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}

const PROXY_PATH = '/__api_proxy';
const DEFAULT_FILE_PROXY = 'http://127.0.0.1:8787/__api_proxy';
const FILE_API_BASE = 'http://127.0.0.1:8787';

/**
 * 代理地址：
 * - http(s) 下使用同源 /__api_proxy（dev/preview/自定义 server 都内置了代理）
 * - file:// 下默认使用本地 http://localhost:8787/__api_proxy
 *   可通过 localStorage['visual-editor-api-proxy'] 覆盖
 */
function getProxyEndpoint(): string {
  try {
    if (window.location.protocol === 'file:') {
      return (
        window.localStorage.getItem('visual-editor-api-proxy') ||
        DEFAULT_FILE_PROXY
      );
    }
  } catch (e) {
    // ignore
  }
  return PROXY_PATH;
}

function resolveRequestUrl(url: string): string {
  if (/^https?:\/\//i.test(url)) {
    return url;
  }
  const base =
    window.location.protocol === 'file:'
      ? FILE_API_BASE + '/'
      : window.location.href;
  return new URL(url, base).href;
}

function normalizeHeaders(headers: any): Record<string, string> {
  const out: Record<string, string> = {};
  if (headers && typeof headers === 'object') {
    Object.keys(headers).forEach(key => {
      const value = headers[key];
      if (value !== undefined && value !== null) {
        out[key] = String(value);
      }
    });
  }
  return out;
}

function hasHeader(headers: Record<string, string>, name: string) {
  const lower = name.toLowerCase();
  return Object.keys(headers).some(key => key.toLowerCase() === lower);
}

function prepareBody(config: any, headers: Record<string, string>) {
  const method = String(config.method || 'get').toUpperCase();
  if (method === 'GET' || method === 'HEAD') {
    return undefined;
  }
  let body: any = config.data;
  if (body === undefined || body === null || body === '') {
    return undefined;
  }
  if (typeof body === 'string') {
    return body;
  }
  if (
    (typeof FormData !== 'undefined' && body instanceof FormData) ||
    (typeof Blob !== 'undefined' && body instanceof Blob) ||
    (typeof ArrayBuffer !== 'undefined' && body instanceof ArrayBuffer)
  ) {
    return body;
  }
  if (!hasHeader(headers, 'content-type')) {
    headers['content-type'] = 'application/json';
  }
  return JSON.stringify(body);
}

async function readResponse(response: Response, config: any) {
  const contentType = response.headers.get('content-type') || '';
  let data: any = undefined;

  if (config.responseType === 'blob') {
    data = await response.blob();
  } else if (config.responseType === 'text') {
    data = await response.text();
  } else if (/json|javascript/i.test(contentType)) {
    data = await response.json().catch(() => null);
  } else {
    const text = await response.text();
    const trimmed = text.trim();
    if (trimmed && (trimmed[0] === '{' || trimmed[0] === '[')) {
      try {
        data = JSON.parse(trimmed);
      } catch (e) {
        data = text;
      }
    } else {
      data = text;
    }
  }

  // 兼容 204 / 空响应，避免 amis 报 "Response is empty"
  if (config.responseType !== 'blob' && (data === undefined || data === null || data === '')) {
    data = {};
  }

  const headers: Record<string, string> = {};
  response.headers.forEach((value, key) => {
    headers[key] = value;
  });

  return { status: response.status, data, headers, ok: response.ok };
}

async function proxyRequest(config: any) {
  const target = resolveRequestUrl(config.url || '');
  const endpoint = getProxyEndpoint();
  const method = String(config.method || 'get').toUpperCase();
  const headers = normalizeHeaders(config.headers);
  headers['x-proxy-target'] = encodeURIComponent(target);
  const body = prepareBody(config, headers);

  const response = await fetch(endpoint, {
    method,
    headers,
    body,
    credentials: 'omit'
  });

  // 代理中间件会给响应打上 x-proxy-handled 标记
  if (response.headers.get('x-proxy-handled') !== '1') {
    throw new Error('proxy not available');
  }
  if (response.headers.get('x-proxy-error') === '1') {
    const text = await response.text().catch(() => '');
    throw new Error(text || 'proxy request failed');
  }

  return readResponse(response, config);
}

async function directRequest(config: any) {
  const target = resolveRequestUrl(config.url || '');
  const method = String(config.method || 'get').toUpperCase();
  const headers = normalizeHeaders(config.headers);
  const body = prepareBody(config, headers);

  const response = await fetch(target, {
    method,
    headers,
    body,
    credentials: 'include'
  });
  return readResponse(response, config);
}

export default function App() {
  const [schema, setSchema] = useState<any>(() => readStoredSchema());
  const [preview, setPreview] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [savedAt, setSavedAt] = useState('');
  // 导入 / 重置时通过 key 强制重建编辑器
  const [editorKey, setEditorKey] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);

  // 变更即自动保存到本地
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(schema));
    } catch (e) {
      // 忽略存储异常（隐私模式 / 空间不足）
    }
  }, [schema]);

  const handleChange = useCallback((value: any) => {
    setSchema(value);
  }, []);

  const handleSave = useCallback(
    (value?: any) => {
      try {
        window.localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify(value ?? schema)
        );
        setSavedAt(new Date().toLocaleTimeString());
        toast.success('保存成功', '提示');
      } catch (e) {
        toast.error('保存失败：' + String(e), '错误');
      }
    },
    [schema]
  );

  // Ctrl / Cmd + S 保存
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        handleSave();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSave]);

  const handleExport = useCallback(() => {
    const blob = new Blob([JSON.stringify(schema, null, 2)], {
      type: 'application/json'
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'page-schema.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success('已导出 JSON', '提示');
  }, [schema]);

  const handleImport = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files && event.target.files[0];
      event.target.value = '';
      if (!file) {
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const json = JSON.parse(String(reader.result));
          setSchema(json);
          setEditorKey(k => k + 1);
          toast.success('导入成功', '提示');
        } catch (e) {
          toast.error('JSON 解析失败，请检查文件内容', '错误');
        }
      };
      reader.readAsText(file);
    },
    []
  );

  const handleReset = useCallback(async () => {
    const ok = await confirm('确认恢复为初始示例页面？当前修改将会丢失。');
    if (ok) {
      setSchema(clone(initialSchema));
      setEditorKey(k => k + 1);
      toast.info('已重置为初始页面', '提示');
    }
  }, []);

  const handleCopy = useCallback(() => {
    const text = JSON.stringify(schema, null, 2);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => toast.success('JSON 已复制到剪贴板', '提示'),
        () => toast.error('复制失败', '错误')
      );
    } else {
      toast.error('当前浏览器不支持剪贴板 API', '错误');
    }
  }, [schema]);

  const amisEnv = {
    notify: (type: string, msg: string) => {
      const fn = (toast as any)[type];
      fn ? fn(msg) : console.log('[notify]', type, msg);
    },
    fetcher: async (config: any) => {
      try {
        // 优先走代理：无 CORS、支持 http/https、支持自签名证书
        return await proxyRequest(config);
      } catch (proxyError) {
        // 代理不可用时回退直连（直连是否成功取决于目标接口 CORS）
        try {
          return await directRequest(config);
        } catch (directError) {
          const message = String(
            (directError && (directError as any).message) || directError
          );
          console.warn('[fetcher] proxy failed:', proxyError);
          toast.error(`接口请求失败：${message}`, '错误');
          return { status: 0, data: { status: 1, msg: message } };
        }
      }
    }
  };

  return (
    <div className="Editor-Demo">
      <header className="Editor-header">
        <div className="Editor-title">
          <span className="Editor-logo">
            <i className="fa fa-magic" />
          </span>
          <div className="Editor-title-text">
            <span className="Editor-name">可视化编辑器</span>
            <span className="Editor-tag">纯前端 · 拖拽搭建 · 自动保存</span>
          </div>
        </div>

        <div className="Editor-view-mode-group-container">
          <div className="Editor-view-mode-group">
            <button
              type="button"
              className={`Editor-view-mode-btn ${!isMobile ? 'is-active' : ''}`}
              title="PC 模式"
              onClick={() => setIsMobile(false)}
            >
              <i className="fa fa-desktop" />
            </button>
            <button
              type="button"
              className={`Editor-view-mode-btn ${isMobile ? 'is-active' : ''}`}
              title="移动端模式"
              onClick={() => setIsMobile(true)}
            >
              <i className="fa fa-mobile" />
            </button>
          </div>
        </div>

        <div className="Editor-header-actions">
          {savedAt ? (
            <span className="Editor-saved-tip">已保存 {savedAt}</span>
          ) : null}
          <button
            type="button"
            className={`header-action-btn preview-btn ${
              preview ? 'is-active' : ''
            }`}
            onClick={() => setPreview(v => !v)}
          >
            <i className={`fa ${preview ? 'fa-pencil' : 'fa-eye'}`} />
            {preview ? '编辑' : '预览'}
          </button>
          <button
            type="button"
            className="header-action-btn ghost"
            onClick={() => fileRef.current && fileRef.current.click()}
          >
            <i className="fa fa-upload" />
            导入
          </button>
          <button
            type="button"
            className="header-action-btn ghost"
            onClick={handleExport}
          >
            <i className="fa fa-download" />
            导出
          </button>
          <button
            type="button"
            className="header-action-btn ghost"
            onClick={handleCopy}
          >
            <i className="fa fa-copy" />
            复制
          </button>
          <button
            type="button"
            className="header-action-btn ghost"
            onClick={handleReset}
          >
            <i className="fa fa-undo" />
            重置
          </button>
          <button
            type="button"
            className="header-action-btn primary"
            onClick={() => handleSave()}
          >
            <i className="fa fa-save" />
            保存
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            style={{ display: 'none' }}
            onChange={handleImport}
          />
        </div>
      </header>

      <main className="Editor-inner">
        <Editor
          key={editorKey}
          theme="cxd"
          preview={preview}
          isMobile={isMobile}
          value={schema}
          onChange={handleChange}
          onSave={handleSave}
          onPreview={() => setPreview(true)}
          className="is-fixed"
          showCustomRenderersPanel={true}
          amisEnv={amisEnv}
        />
      </main>
    </div>
  );
}
