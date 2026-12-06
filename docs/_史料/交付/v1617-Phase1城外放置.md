# v161.7 Phase 1：城外自由放置（现有 place 体系）

> 老板：「开始Phase1」；范围确认：先做**现有 place 外迁**（树/木屋/望塔/神龛等），
> 不先动居所/矿场/军营等生产建筑的 `city.cells` + 建造队列。

## 做了什么

- `js/placement.js`
  - `PL.ADMIN_R = 30`：离最近城 ≤30 格 → 归该城；超出 → **前哨（无主）**。
  - `PL.adminOf(i,j)`：最近城 + pid + 距离；`PL.cityNameOf`；`PL.countOfCity`。
  - `PL.add` 的记录新增 `cityId` / `pid`（旧档无此字段按前哨显示）。
- `js/ui-space.js`
  - 城外建造面板写明归属规则；已放置清单显示“归属：城名 / 前哨”。
- `js/map3d.js`
  - 放下成功的 toast 追加“（归属：…）”。
- 地形校验、5×5 整平、存档沿用现有 `GAME.place`，没有另开第二套。

## 收费/统计（v161.8）

- 放置时按最近城（≤30 格）扣 `cost`；超出前哨若无城 → 不扣（否则新球无法建）。
- `cloth` 折成 `wood`（城市资源表里没有 cloth）。
- 拆除返还 **50%**（只退 `rec.paid`；旧档无 paid 不补退）。
- 城外建造面板显示每件耗材；显示本城城外建造件数（`PL.statsOfCity`）。

## 明确没做

- 不做道路/连通/分区（Phase 2）。
- 不做道路/连通/分区（Phase 2）。
- 不把生产建筑塞进 `city.cells`（会破坏城市重建/占城逻辑）。

## 验证

- `p_v1617_place_owner.js`：城边 `hut` → `cityId=p1`；40+格外 → `cityId=null`；两处都可放。
- `smoke §676` 锁 `ADMIN_R/adminOf/cityId/UI 归属`。
- smoke **4786/0**；e2e 1097/0；`gate --full` **✅ 通过**（9 脚本并发 / 545.5s）。
