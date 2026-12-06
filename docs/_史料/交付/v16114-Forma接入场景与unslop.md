# v161.14 Forma 接入场景 + unslop light pass

> 老板选：「接入场景」；并说「采用unslop去去网页塑料味」。

## Forma 进场景

- `crate`（补给箱）和新增 `waystone`（路碑）带 `asset:'crate'/'waystone'`。
- `map3d._formaProp(id, it)`：读 `window.__FORMA_GLB`（与 `__NATURE_GLB` 共用 `_natureParts` 解析）→
  克隆几何/材质 → 按目录 `h` 归一 → 外层仍吃 `propScale`。
- 缺资产/测试环境（jsdom）自动回退程序化 `geo`。
- GLTF 解析补 `baseColorFactor`：Forma 无贴图，只靠材质色；不补会白模。
- `index.html` 已加载 `assets/forma/{crate,waystone}.glb.js`。

## unslop light pass

- 按 unslop 的「already good → polish only」，只摘塑料感来源：
  - 活跃页签：去金色发光文字 + 青色内发光，改 quiet hairline；
  - 事件按钮：去无限 breathing，改静态金色内缘；
  - 保留锈金/暗色世界观与功能色，不把游戏 UI 改成通用 SaaS。
- 说明：这是 light pass；全面 unslop 会改掉游戏类型需要的 bevel/功能色，暂不做。

## 验证

- `p_v16114_forma_scene.js`：`__FORMA_GLB=true`；crate/waystone 都放置成功；`buildPlacements()` 返回 2 个实体；无页面错误。
- `scripts/probe_forma_assets.js`：两件 GLB 各 96 顶点，`GTF.parse` 通过。
- smoke **4791/0**；e2e **1097/0**；`gate --full` **✅ 通过**（9 脚本并发 / 552.1s）。
