import path from 'node:path';
import { defineConfig } from 'vite';
import { handleProxy } from './server/proxy.mjs';

/**
 * 让构建产物可以通过 file:// 直接双击打开：
 * 1. 把入口脚本从 `type="module"` 改成经典脚本 + defer（module 脚本在 file:// 下会被 CORS 拦截）；
 * 2. 去掉 crossorigin 属性。
 */
function classicScriptPlugin() {
  return {
    name: 'classic-script-for-file-protocol',
    apply: 'build' as const,
    enforce: 'post' as const,
    transformIndexHtml(html: string) {
      // 1) module 脚本 -> 经典脚本 + defer
      let next = html.replace(/<script([^>]*)>/g, (tag: string, attrs: string) => {
        if (!/\btype="module"/.test(attrs)) {
          return tag;
        }
        let a = attrs
          .replace(/\s+type="module"/, '')
          .replace(/\s+crossorigin(?:="[^"]*")?/, '');
        if (!/\bdefer\b/.test(a)) {
          a = ' defer' + a;
        }
        return `<script${a}>`;
      });
      // 2) 去掉所有 crossorigin（file:// 下 origin 为 null，带 crossorigin 的资源可能被拦截）
      next = next.replace(/\s+crossorigin(?:="[^"]*")?/g, '');
      return next;
    },
  };
}

/**
 * 开发 / 预览服务器内置 API 代理：/__api_proxy
 * 前端 fetcher 会把请求发到这里，由 Node 去访问真实接口，绕开浏览器 CORS。
 */
function apiProxyPlugin() {
  return {
    name: 'visual-editor-api-proxy',
    configureServer(server: any) {
      server.middlewares.use('/__api_proxy', (req: any, res: any) => {
        handleProxy(req, res);
      });
    },
    configurePreviewServer(server: any) {
      server.middlewares.use('/__api_proxy', (req: any, res: any) => {
        handleProxy(req, res);
      });
    },
  };
}

// amis / amis-editor 依赖一些 Node / 全局变量，这里做兼容处理。
// 说明：不使用 @vitejs/plugin-react，直接使用 esbuild 的经典 JSX 转换，
// 以兼容 amis-editor 依赖的 React 16（无 react/jsx-runtime）。
export default defineConfig(({ command }) => ({
  // 构建产物使用相对路径，index.html 与 assets 同目录，双击即可打开
  base: command === 'build' ? './' : '/',
  plugins: [classicScriptPlugin(), apiProxyPlugin()],
  esbuild: {
    jsx: 'transform',
    jsxFactory: 'React.createElement',
    jsxFragment: 'React.Fragment',
  },
  resolve: {
    alias: {
      // i18n-runtime@1.0.12 的 package.json module 字段指向不存在的 es/index.js，
      // 这里显式指向实际存在的 CJS 入口，避免 Vite 预构建解析失败。
      'i18n-runtime': path.resolve(
        process.cwd(),
        'node_modules/i18n-runtime/lib/index.js'
      ),
    },
  },
  define: {
    // amis 内部会读取 process.env.NODE_ENV
    'process.env': '{}',
    global: 'globalThis',
  },
  server: {
    host: true,
    port: 5173,
    open: false,
  },
  optimizeDeps: {
    // 预构建这些体积较大的依赖，避免开发时频繁刷新
    include: [
      'react',
      'react-dom',
      'amis',
      'amis-core',
      'amis-ui',
      'amis-editor',
      'amis-editor-core',
      'mobx',
      'mobx-react',
      'mobx-state-tree',
    ],
  },
  build: {
    // amis 体积较大，放宽 chunk 警告阈值
    chunkSizeWarningLimit: 8000,
    // 关闭 modulepreload（经典脚本不需要）
    modulePreload: false,
    // 所有样式合并成一个 css 文件
    cssCodeSplit: false,
    // 把字体 / 小图片内联成 data URI，保证 file:// 离线打开时图标字体正常
    assetsInlineLimit: 1_500_000,
    // 不使用 gzip 统计等无关项
    rollupOptions: {
      output: {
        // 输出为 IIFE：经典 <script> 可直接执行
        format: 'iife',
        // 关闭代码分割，把动态 import 全部打进入口，避免 file:// 下加载失败
        inlineDynamicImports: true,
        entryFileNames: 'assets/app.js',
        chunkFileNames: 'assets/[name].js',
        assetFileNames: 'assets/[name][extname]',
      },
    },
  },
}));
