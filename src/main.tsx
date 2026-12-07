import React from 'react';
import ReactDOM from 'react-dom';

// 样式：字体图标、amis 主题、编辑器样式
import '@fortawesome/fontawesome-free/css/all.css';
import '@fortawesome/fontawesome-free/css/v4-shims.css';
import 'amis/lib/themes/cxd.css';
import 'amis/lib/helper.css';
import 'amis/sdk/iconfont.css';
import 'amis-editor-core/lib/style.css';
import './styles.css';

import { setDefaultTheme } from 'amis';
import { setThemeConfig } from 'amis-editor-core';
import themeConfig from 'amis-theme-editor-helper/lib/systemTheme/cxd';

import App from './App';

// 使用 cxd 主题（与官方 demo 一致）
setDefaultTheme('cxd');
setThemeConfig(themeConfig);

ReactDOM.render(<App />, document.getElementById('root'));
