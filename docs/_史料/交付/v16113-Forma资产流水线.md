# v161.13 Forma 资产流水线

> 老板：「善用工具才是智慧的象征。没有必要重复造轮子。」

## 结论

- 使用 **Forma**（Rust 重写的 headless Blender，`forma-3d` 0.4.3 WASM）做**离线**资产生成。
- 不把 Forma 二进制/代码打进游戏运行期；游戏仍只吃 GLB / base64 `.glb.js`。
- Forma 许可证 **GPL-3.0-or-later**：只当外部构建工具，注意隔离。

## 流水线

```
assets_src/forma/*.forma
        │  python scripts/build_forma_assets.py
        ▼
assets/forma/*.glb          ← 游戏 GLB 管线
assets/forma/*.glb.js       ← base64，window.__FORMA_GLB[name]
assets/forma/manifest.json  ← 字节数 / sha256
```

- 代码：`scripts/build_forma_assets.py`；探针：`scripts/probe_forma_assets.js`。
- 工具：`npx -y forma-3d eval --strict --out ...`；有原生 `forma` 则优先用。
- Forma-Pipe 的 `bevel("all", 0.04)` 需要 selector + width（实测）。

## 已生成

- `crate`：4,420 B GLB，96 顶点；`waystone`：4,424 B GLB，96 顶点。
- 探针用**游戏自己的 `GAME.gltf.parse`** 解析两件，`parts=1 / verts=96 / textures=0`，无页面错误。

## 还没接

- 尚未把 Forma 资产挂到 `GAME.place` 的放置物或 nature scatter（当前只验证到“GLB 能被游戏解析”）。
- 下一步给放置物加 `asset` 字段，或把 `waystone` 做成路网节点装饰。
