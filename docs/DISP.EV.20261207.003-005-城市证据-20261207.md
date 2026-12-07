# DISP.EV.20261207.003–005 · T6 / T6.2 / T6.3 本轮验收证据（2026-12-07）

## 复现命令

```powershell
node .workbuddy/tools/show/probe_evidence_t6.js > .workbuddy/tmp/t6_evidence_probe.txt 2>&1
```

## 探针结果（实机，0 页面错误）

```
ENTER ok=true active=true deps{three,V,M,scene,base}=true
DBG base=cityBase_p1 baseVisible=false hidden=2 tiles=48 rootChildren=132
PANEL panel=true msg="" btn=退出圈地
SELECT gx=5,gz=0 quote{ok:true,cost:{grain:100,wood:175,stone:170,iron:180},time:600}
PLACE queue=[{gx:5,gz:0,bid:minfang,tt:600}]
EXPAND before{parcels:48,built:32,reserved:1,empty:15,buildings:29}
       after {parcels:80,built:32,reserved:1,empty:47,buildings:29}
ERRS []
```

## DISP.EV.20261207.003 · T6 城市架构收口

- **证据**：3D 城内 v2 地块层（48 parcels / 32 built / 29 buildings）与旧城数据共存
  （`cityBase_p1` 隐藏、v2 root 覆盖）；2D 面板 `flow-1-city.png` 与 3D 城 `t62-enter.png`
  同源同格；扩地/动态墙实时重画。
- **持久化**：§700⑮/⑯（拆除持久化、v2 队列取消退款）在册；全量 smoke 跑中。
- **剩余**：旧/新城数据双写对账的边界用例（读档/迁移后建筑数一致性）建议补断言。
- 原任务 T6 进度：**50%**。

## DISP.EV.20261207.004 · T6.2 3D 圈地玩法接线

- **在岗**：3D 圈地入口 `B.enter` active；点选地块 → 报价（成本 100/175/170/180 · 工期 600s）
  → 建造进 v2 队列；面板含尺寸/建筑/移动/拆除/扩地/退出。
- **缺口**：① `quoteBuild` 未接 `buildPrereqOf`，面板不显示前置原因；② 拆除无返还；
  ③ 迁移瞬时无成本/队列。
- 原任务 T6.2 进度：**40%**。

## DISP.EV.20261207.005 · T6.3 200m 城市与等级扩城

- **证据**：扩地一环 parcels **48 → 80**，动态墙重画；built/reserved/buildings 不变。
- **剩余**：200m 跨地块范围与“按等级扩城”的规格/上限未接；当前是环状扩地。
- 原任务 T6.3 进度：**30%**。

## 截图

- `t62-enter.png`（3D 圈地面板 + v2 地块/建筑/动态墙）
- `t62-select.png`（选中+报价）、`t62-queue.png`（下单队列）
- `t63-expand.png`（扩地一环 48→80）
- `flow-1-city.png`（2D 城市面板，与 3D 同格）
- 日志：`.workbuddy/tmp/t6_evidence_probe.txt`
