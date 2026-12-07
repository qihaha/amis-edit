/**
 * 初始示例页面。
 * 这是一个标准的页面 Schema，编辑器打开后会直接渲染在画布中。
 */
export const initialSchema = {
  type: 'page',
  title: '可视化页面示例',
  subTitle: '拖拽搭建你的页面',
  remark: '从左侧拖拽组件到画布，选中组件后在右侧配置属性，改动会自动保存。',
  body: [
    {
      type: 'tpl',
      tpl:
        '<div style="line-height:1.8">' +
        '<h2 style="margin:0 0 8px;font-size:22px">👋 欢迎使用可视化编辑器</h2>' +
        '<p style="margin:0;color:#666">' +
        '这是一个纯前端的可视化搭建工具：<b>拖拽</b>左侧组件、<b>点击</b>画布元素、' +
        '<b>编辑</b>右侧属性。顶部可以切换预览、导入导出 JSON，改动会自动保存到浏览器本地。' +
        '</p>' +
        '</div>'
    },
    { type: 'divider' },
    {
      type: 'form',
      title: '用户信息登记',
      mode: 'horizontal',
      horizontal: { left: 3, right: 9 },
      body: [
        {
          type: 'input-text',
          name: 'name',
          label: '姓名',
          required: true,
          placeholder: '请输入姓名'
        },
        {
          type: 'input-email',
          name: 'email',
          label: '邮箱',
          placeholder: 'name@example.com'
        },
        {
          type: 'select',
          name: 'role',
          label: '角色',
          options: [
            { label: '管理员', value: 'admin' },
            { label: '普通用户', value: 'user' },
            { label: '访客', value: 'guest' }
          ]
        },
        {
          type: 'radios',
          name: 'gender',
          label: '性别',
          options: [
            { label: '男', value: 'male' },
            { label: '女', value: 'female' }
          ]
        },
        {
          type: 'switch',
          name: 'enabled',
          label: '启用账号',
          value: true
        },
        {
          type: 'textarea',
          name: 'remark',
          label: '备注',
          placeholder: '补充说明……'
        }
      ],
      actions: [
        { type: 'button', label: '提交', level: 'primary', actionType: 'submit' },
        { type: 'button', label: '重置', actionType: 'reset' }
      ]
    }
  ]
};

export default initialSchema;
