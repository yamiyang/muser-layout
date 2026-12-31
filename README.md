# Motmot Layout

**English** · [简体中文](README_CN.md)　 [![Canvas CI](https://github.com/yamiyang/motmot-layout/actions/workflows/canvas.yml/badge.svg?branch=master)](https://github.com/yamiyang/motmot-layout/actions/workflows/canvas.yml)

**Motmot Layout** turns a component tree and a viewport into boxes that Canvas can paint and hit-test. It runs on the main thread and in workers with no runtime dependencies.

- Nest rows and columns with gaps, padding, margins, alignment and flexible sizing.
- Measure text at the width it receives after layout, so wrapped lines determine the row’s height.
- Position overlays independently while keeping the original child order.

Each container uses one flex line. The root fills the viewport. Child coordinates are relative to the parent, in logical pixels.

[React guide](https://yamiyang.github.io/motmot/?lang=en#/docs/react) · [Layout API](src/index.ts) · [Motmot ecosystem](https://github.com/yamiyang/motmot)
