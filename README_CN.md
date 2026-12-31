# Motmot Layout

[English](README.md) · **简体中文**　 [![Canvas CI](https://github.com/yamiyang/motmot-layout/actions/workflows/canvas.yml/badge.svg?branch=master)](https://github.com/yamiyang/motmot-layout/actions/workflows/canvas.yml)

**Motmot Layout** 根据组件树和画布大小计算每个组件的位置与尺寸，供 Canvas 绘制和点击检测使用。它没有运行时依赖，在主线程和 Worker 中都可以运行。

- 嵌套行与列，设置间距、内外边距、对齐方式和伸缩比例。
- 按最终分配的宽度测量文字，让换行后的文字决定容器高度。
- 浮层独立定位，保留原有的子组件顺序。

每个容器沿一个方向排列子组件，不自动折行。根节点占满视口，子节点使用相对父节点的逻辑像素坐标。

[React 指南](https://yamiyang.github.io/motmot/?lang=zh#/docs/react) · [布局 API](src/index.ts) · [Motmot 生态](https://github.com/yamiyang/motmot)
