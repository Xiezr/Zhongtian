/* ============================================================
 * map.js  全国地图（500×500 · 真实坐标 · 7地形 · 野地）
 * v42：地块改 2.5D「顶面 + 土色侧壁」两片；观察框内逐格绘制（不再用离屏全图层）
 * ============================================================ */
import './core.js';
import './data.js';
import './state.js';
(function () {
  var GAME = window.GAME = window.GAME || {};
  var DATA = GAME.DATA, U = GAME.utils;

  GAME.map = {};

  /* ============================================================
   * v89.43：**地形集中走势**（老板：「不要随机地形，按山地/湖泊/草原/荒漠等的
   *   集中走势，模拟实际地形」）
   * ------------------------------------------------------------
   * 旧做法：逐格独立掷点（TERRAIN_WEIGHTS）→ 相邻格几乎不相关，
   *   是"椒盐噪声"不是"地形"。
   * 新做法：**连续场 + 分位切分** ——
   *   ① 两张 fBm 连续场（elev 高程 / moist 湿度），由 seed 决定、逐点确定性；
   *      主波长 64 格（一条山脉/一片湖的尺度），叠 32 / 16 两层细节；
   *   ② 按 TERRAIN_WEIGHTS 的**目标占比**取分位点切分 —— 于是
   *      "成片"与"占比"同时成立：**场决定形状，权重决定多少**；
   *   ③ 切分顺序模拟真实地势：低洼 → 水（最深为湖泊、其次沼泽）·
   *      高地 → 山地 · 陆地中段按湿度：干 → 荒漠、湿 → 森林、居中 → 草原/平地。
   *   ④ 出生点 ±2 仍强制平原（P2-10：只有平原能筑新城，见下）。
   * ============================================================ */
  function nhash(ix, iy, salt) {
    var h = Math.imul(ix | 0, 0x27d4eb2d) ^ Math.imul(iy | 0, 0x165667b1) ^ Math.imul(salt | 0, 0x9e3779b1);
    h = Math.imul(h ^ (h >>> 15), 0x2545f491);
    h ^= h >>> 13;
    return (h >>> 8) / 16777216;                 /* 0 ~ 1 */
  }
  /* 值噪声（格点哈希 + smoothstep 插值）。
     线性插值会让等值线出折角（看着像"方块田"），所以用 smoothstep。 */
  function vnoise(x, y, step, salt) {
    var fx = x / step, fy = y / step;
    var ix = Math.floor(fx), iy = Math.floor(fy);
    var tx = fx - ix, ty = fy - iy;
    tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
    var a = nhash(ix, iy, salt), b = nhash(ix + 1, iy, salt);
    var c = nhash(ix, iy + 1, salt), d = nhash(ix + 1, iy + 1, salt);
    var t0 = a + (b - a) * tx, t1 = c + (d - c) * tx;
    return t0 + (t1 - t0) * ty;
  }
  var FIELD_OCT = [[21, 0.55], [11, 0.30], [6, 0.15]];   /* 高度场波长（heightAt 用）；平面平台地形生成已退役 v90.76 */
  /* fBm：三层叠加（heightAt 高度场用）。 */
  function fbm(x, y, salt) {
    var v = 0;
    for (var i = 0; i < FIELD_OCT.length; i++) {
      v += FIELD_OCT[i][1] * vnoise(x, y, FIELD_OCT[i][0], salt + i * 101);
    }
    return v;
  }

  /* 生成地形网格（可复现 seed） */
  GAME.map.generate = function () {
    var s = GAME.state;
    /* v90.69：地形判据的**唯一出口**是球面内核（GAME.sphere）。此处确保内核已建（幂等）。 */
    if (GAME.sphere && GAME.sphere.ensure) GAME.sphere.ensure();
    /* v91.25（球系）：**不再构建平面投影网格 `s.map.grid`** —— 地形一律由
       `map.terrainAt(x,y)` 从球面现算（grid 退役）。仅重建 NPC 城与出生点覆盖。 */
    if (!s.map.cities) {
      /* NPC 城由 seed 确定性重建（不入存档）。重建后剔除**已被我方占领**的城。 */
      s.map.cities = GAME.buildNpcCities(s.map.seed);
      var taken = {}, _mypid = GAME.curPid();
      (s.cities || []).forEach(function (c) { if (c.origId && GAME.pidOf(c) === _mypid) taken[c.origId] = 1; });
      s.map.cities = s.map.cities.filter(function (c) { return !taken[c.id]; });
    }
    return null;
  };

  /* ============================================================
   * v91.25（球系）：**平面格地形唯一出口** `map.terrainAt(x,y)` —— 从**球面**现算，
   *   不再依赖存储的投影网格 `s.map.grid`：
   *     · 出生圈（startPos ±2）强制平原（保证开局可拓，与球面 3D 一致）；
   *     · 城格（我方城 / NPC 名城）标为 'city'；
   *     · 其余 = 该格球面地块 terrain（`sphere.ciOfXY` → cell.type）。
   * ============================================================ */
  GAME.map.terrainAt = function (x, y) {
    var s = GAME.state;
    if (x < 0 || y < 0 || x >= DATA.MAP_W || y >= DATA.MAP_H) return null;
    /* ⛔ v155b：删掉旧补丁「出生点 2 环内一律当平地」。
       它让 `terrainAt`（2D/建造判定读它）与**球面地块类型**（3D/前传读它）对不上 ——
       同一个坐标，地图显示平地、点下去却是海，就是这条。出生点另行保证在平地上。 */
    var SP = GAME.sphere, ci = (SP && SP.ciOfXY) ? SP.ciOfXY(x, y) : -1;
    if (ci >= 0) {
      if (GAME.map._cityCiSet()[ci]) return 'city';
      var cell = SP.cells[ci];
      return cell ? cell.type : 'plain';
    }
    return 'plain';
  };
  /* 城市格 ci 集合（我方城 + NPC 名城）—— 随城清单变化重建；供 terrainAt O(1) 判定。 */
  GAME.map._cityCiSet = function () {
    var s = GAME.state, _pid = GAME.curPid();
    var cs = (s.cities || []).filter(function (c) { return GAME.pidOf(c) === _pid; })
      .concat((s.map && s.map.cities) || []);
    var sig = _pid + '#' + cs.length + '#' + cs.map(function (c) { return c.id || '?'; }).join(',');
    if (GAME.map._ccs && GAME.map._ccs.sig === sig) return GAME.map._ccs.set;
    var set = {};
    cs.forEach(function (c) { if (c.ci != null && c.ci >= 0) set[c.ci] = 1; });
    GAME.map._ccs = { sig: sig, set: set };
    return set;
  };
  /* 2026-12-05：2D 地图/放置的内陆水系查询 —— 与 SP.water 同一出口。
     只读；不改变 terrainAt 的玩法语义（城市/建造判定另有出口）。 */
  GAME.map.waterAt = function (x, y) {
    var SP = GAME.sphere;
    if (!SP || !SP.waterAt || !SP.ciOfXY) return null;
    if (x < 0 || y < 0 || x >= DATA.MAP_W || y >= DATA.MAP_H) return null;
    var ci = SP.ciOfXY(x, y);
    return ci >= 0 ? (SP.waterAt(ci) || null) : null;
  };
  /* 平面格视图（兼容旧调用）—— 由 terrainAt + ciOfXY 现算，**不再是存储对象**。 */
  GAME.map.tile = function (x, y) {
    var s = GAME.state;
    if (x < 0 || y < 0 || x >= DATA.MAP_W || y >= DATA.MAP_H) return null;
    var SP = GAME.sphere;
    return { x: x, y: y, ci: (SP && SP.ciOfXY) ? SP.ciOfXY(x, y) : -1, terrain: GAME.map.terrainAt(x, y) };
  };

  GAME.map.playerCity = function () {
    return GAME.state.cities[0];
  };

  /* v89.43：城市位图 tier 取值口（地图渲染的唯一口径）。
     own 城 type 'self'（自建/首城）按 **county 档**出图 —— 玩家的城就是一座小城；
     攻占来的系统城保留原 type（capital/zhou/jun/county 各归各档）。 */
  GAME.map.cityArtKeyAt = function (ci) {
    var s = GAME.state;
    var i, c;
    for (i = 0; i < (s.cities || []).length; i++) {
      c = s.cities[i];
      if (c.ci === ci) {
        return 'city_' + (!c.type || c.type === 'self' ? 'county' : c.type);
      }
    }
    for (i = 0; i < (s.map.cities || []).length; i++) {
      c = s.map.cities[i];
      if (c.ci === ci) return 'city_' + c.type;
    }
    return null;
  };

  /* v23（需求 1）：**玩家自己的城**在任何格（球系：按格索引 ci）。
     v90.100：ci 即身份；x/y 退役。 */
  GAME.map.ownCityAt = function (ci) {
    var cs = (GAME.state && GAME.state.cities) || [];
    for (var i = 0; i < cs.length; i++) if (cs[i].ci === ci) return cs[i];
    return null;
  };

  GAME.map.npcAt = function (ci) {
    var s = GAME.state;
    for (var i = 0; i < s.map.cities.length; i++) {
      var c = s.map.cities[i];
      if (c.ci === ci) return c;
    }
    return null;
  };

  /* 该格是否已被占领为野地（按 ci） */
  /* v91.74：野地按 `(pid, ci)` 取 —— 归一后各星球 ci 会重号，必须带星球。 */
  GAME.map.wildAt = function (ci, pid) {
    var s = GAME.state;
    pid = (pid == null) ? GAME.curPid() : pid;
    for (var i = 0; i < (s.wilds || []).length; i++) {
      var w = s.wilds[i];
      if (w.ci === ci && GAME.pidOf(w) === pid) return w;
    }
    return null;
  };

  /* 野地等级（可复现：seed 随机） */
  /* ============================================================
   * 野外城市（动态生成，不入存档）
   * ============================================================ */
  /* 据点哈希（0~1）—— **全项目唯一**的据点随机口径。
     与旧写法 `U.rng(h)()` **逐位等价**（同一条 mulberry32 序列），只是把闭包内联：
     全图 25 万格枚举与每日排序都在热路径上，每次构一个闭包太贵。
     smoke 有一条断言逐点比对"内联版 == U.rng 版"（两处实现不许漂移）。 */
  GAME.map._fortHash = function (x, y, salt) {
    var h = (x * 73856093 ^ y * 19349663 ^ ((GAME.state.map.seed || 1) * 2654435761) ^ (salt * 83492791)) >>> 0;
    var a = h || 1;
    a = (a + 0x6D2B79F5) | 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  /* ============================================================
   * 据点「保护区」（出生点半径 + 名城 1 环）—— 唯一判据 · **v90.75 球系化**
   * ------------------------------------------------------------
   * 改前对 500×500 平面格摊集合；现**直接建在球面六边格上**（Set of ci）：
   *   · 出生点：距出生格 ≤ safeRadius 环（SP.hopsWithin）
   *   · 名城：距名城格 ≤ 1 环
   * 按 (seed) 缓存。
   * ============================================================ */
  /* ============================================================
   * v90.97（双球面）：**星球上下文** —— 据点生成/查询的参数化 SSOT。
   * ------------------------------------------------------------
   * 据点生成此前**硬编码** `GAME.sphere`（逻辑球面）+ `s.map.seed`（老家种子，永不更新）
   * → 地图看别星球时，据点与该星地形/种子不符。现按**指定星球**算：
   *   · 缺省（不传 pid）= 当前星球（activePlanet + GAME.sphere），供城市/战斗侧沿用；
   *   · 传 pid（地图星球）= 该星球的球面（mapSphere）+ seed + 分片（城/占掠记录/出生点）。
   * 返回 {id, sphere, seed, startPos, cities(己方+名城), fortsRazed, fortsTaken}。
   * ============================================================ */
  GAME.map._pctx = function (pid) {
    var s = GAME.state; if (!s) return null;
    var useMap = (pid != null);
    var id = useMap ? pid : (s.activePlanet || 0);
    var ps = (GAME.planetsOf ? GAME.planetsOf() : (s.planets || []));
    var p = null; ps.forEach(function (x) { if (x.id === id) p = x; });
    var SP = GAME.sphereOf(id);
    var isActive = (id === (s.activePlanet || 0));
    var cities = (s.cities || []).filter(function (c) { return GAME.pidOf(c) === id; });
    var seed = p ? p.seed : ((s.map && s.map.seed) || 1);
    var startPos = (isActive && s.map && s.map.startPos) || DATA.START_POS;
    /* v91.74：据点类字典键带 `p<pid>|` 前缀 —— ctx 保持**完整键**（与 fortAt 的查表同一口径）。 */
    var pickF = function (o) {
      var out = {};
      Object.keys(o || {}).forEach(function (k) {
        if (String(k).indexOf('p' + id + '|') === 0) out[k] = o[k];
        else if (GAME.fortKeyCi(k) >= 0 && id === (s.activePlanet || 1)) out[k] = o[k];   /* 老裸键 = 当前星 */
      });
      return out;
    };
    var fortsRazed = pickF(s.fortsRazed);
    var fortsTaken = pickF(s.fortsTaken);
    /* 名城按该星球球面算 ci（DATA.NPC_CITIES 位置固定）；按 (id,seed) 缓存免热路径重算。 */
    var cch = GAME.map._npcOf = GAME.map._npcOf || {};
    var npcKey = id + '|' + seed, npc = cch[npcKey];
    if (!npc) { npc = GAME.buildNpcCities ? GAME.buildNpcCities(seed, SP) : []; cch[npcKey] = npc; }
    return { id: id, sphere: SP, seed: seed, startPos: startPos,
      cities: cities.concat(npc), fortsRazed: fortsRazed, fortsTaken: fortsTaken };
  };
  GAME.map._fortBlockSet = function (ctx) {
    var s = GAME.state, F = DATA.FORT;
    ctx = ctx || GAME.map._pctx();
    var SP = ctx.sphere, seed = ctx.seed;
    var cch = GAME.map._fortBlocks;
    if (cch && cch.seed === seed) return cch.set;
    var set = {};
    GAME.map._fortBlocks = { seed: seed, set: set };
    if (!SP || !SP.cells || !SP.hopsWithin) return set;
    var sp = ctx.startPos || DATA.START_POS;
    var spCi = SP.ciOfXY(sp.x, sp.y);
    if (spCi >= 0) SP.hopsWithin(spCi, F.safeRadius || 1).forEach(function (ci) { set[ci] = 1; });
    var cs = ctx.cities || [];
    for (var i = 0; i < cs.length; i++) {
      var c = cs[i]; var ci = (c.ci != null && c.ci >= 0) ? c.ci : SP.ciOfXY(c.x, c.y);
      if (ci >= 0) SP.hopsWithin(ci, 1).forEach(function (x) { set[x] = 1; });
    }
    return set;
  };
  /* 六边格版据点哈希（**放置/等级的唯一随机源** · 与位置/等级判据同族） */
  GAME.map._fortHashCi = function (ci, salt, ctx) {
    var seed = ((ctx && ctx.seed) || (GAME.state.map && GAME.state.map.seed) || 1) | 0;
    var h = (Math.imul(ci | 0, 73856093) ^ Math.imul(seed, 2654435761) ^ Math.imul(salt | 0, 83492791)) >>> 0;
    var a = h || 1;
    a = (a + 0x6D2B79F5) | 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  /* ============================================================
   * v90.58（老板三条）+ v90.75 球系化：据点放置规则（唯一判据 · 六边格）
   *   · 密度：陆地 = F.density；**海面（lake）减半**。
   *   · **不相邻**：一格成为据点，当且仅当其**六边邻格**里没有哈希更小的合格据点格。
   *   · **不与名城/出生点同格**：_fortBlockSet（球面环）。
   * ============================================================ */
  GAME.map._fortActive = function (ci, ctx) {
    ctx = ctx || GAME.map._pctx();
    var F = DATA.FORT, SP = ctx.sphere;
    if (!F || !SP || !SP.cells || !SP.cells[ci]) return false;
    if (GAME.map._fortBlockSet(ctx)[ci]) return false;
    var h = GAME.map._fortHashCi(ci, 1, ctx);
    if (h >= GAME.map._fortThr(ci, ctx)) return false;
    var nb = SP.adj[ci];
    for (var i = 0; i < nb.length; i++) {
      var nci = nb[i]; if (!SP.cells[nci]) continue;
      if (GAME.map._fortBlockSet(ctx)[nci]) continue;
      if (GAME.map._fortHashCi(nci, 1, ctx) >= GAME.map._fortThr(nci, ctx)) continue;
      if (GAME.map._fortHashCi(nci, 1, ctx) < h) return false;
    }
    return true;
  };
  /* 某格据点密度阈值：海面（lake）减半（老板）。 */
  GAME.map._fortThr = function (ci, ctx) {
    ctx = ctx || GAME.map._pctx();
    var F = DATA.FORT, SP = ctx.sphere;
    var c = SP && SP.cells && SP.cells[ci];
    return (c && c.type === 'lake') ? F.density / 2 : F.density;
  };
  /* 该六边格是否有一座城（我方或名城）—— 据点不在城格生成 */
  GAME.map._cellHasCity = function (ci, ctx) {
    ctx = ctx || GAME.map._pctx();
    var SP = ctx.sphere; if (!SP) return false;
    var arr = ctx.cities || [];
    for (var i = 0; i < arr.length; i++) {
      var c = arr[i]; if (!c) continue;
      var cci = (c.ci != null && c.ci >= 0) ? c.ci : SP.ciOfXY(c.x, c.y);
      /* v154：城格若落在水里（换格网/地形变化）→ 视为"最近陆地格上的那座城" */
      if (cci >= 0 && SP.cells && SP.cells[cci] && (SP.cells[cci].type === 'lake' || SP.cells[cci].type === 'zhaoze')) {
        var _nb = SP.adj && SP.adj[cci] ? SP.adj[cci] : [];
        for (var _j = 0; _j < _nb.length; _j++) if (_nb[_j] === ci) return true;
      }
      if (cci === ci) return true;
      /* v154：城的记录坐标（x,y）与**当前格网**偶尔对不上（老档/换过格网/地形重选址）——
         于是"城脚下居然能生成据点"（实测 1 座名城）。用近似距离容忍 1.5 格。 */
      if (cci >= 0 && SP.roughDistOf) {
        try { if (SP.roughDistOf({ ci: cci }, { ci: ci }) <= 1.5) return true; } catch (e0) { }
      }
    }
    return false;
  };
  /* 是否生有野外城市（确定性；**位置固定** —— 与"等级每日变化"各管一头；球系：按 ci） */
  GAME.map.hasFort = function (ci, ctx) {
    ctx = ctx || GAME.map._pctx();
    var F = DATA.FORT, SP = ctx.sphere;
    if (!F || !SP || !SP.cells || !SP.cells[ci]) return false;
    /* v154：水/沼泽**永远不生成据点**（城可以落水/浮岛，据点不行 —— 据点要步兵驻守）。
       实测换格网后各seed都有 1 处据点亮在水/沼泽上。 */
    if (SP.cells[ci].type === 'lake' || SP.cells[ci].type === 'zhaoze') return false;
    if (GAME.map._cellHasCity(ci, ctx)) return false;
    return GAME.map._fortActive(ci, ctx);
  };
  /* ============================================================
   * v89.88（老板需求 3）：据点等级 —— **构造性配额分布**
   * ------------------------------------------------------------
   * 老板：「普通城 8，9，10 级城分别占 30%，其他低级城均分 10%」。
   * 占比必须构造性成立（v89.72 的教训：161 样本掷点 σ≈3.9%，肉眼可见）：
   *   ① 全图候选格（位置，不含"日"纬度）按 seed 缓存一次（约 250k 格扫一遍）；
   *   ② 每个现实日，把候选按**当日哈希**排序 → 按名额切段：
   *        前 30% → Lv8 · 次 30% → Lv9 · 再 30% → Lv10 · 末 10% → 1~7 均分；
   *   ③ 当日结果按 (seed, 日) 缓存 —— 逐日重掷（"据点等级每日变化"不退役），
   *      同日稳定（渲染 / 面板 / 出征 / 战斗读的**同一份表**）。
   * ⚠️ 日 = 现实日（`GAME.questDayIndex`），与"据点次日重置 / 掠夺限一次"同一把尺子。
   * ============================================================ */
  GAME.map._fortCandidates = function (ctx) {
    ctx = ctx || GAME.map._pctx();
    var SP = ctx.sphere;
    if (!ctx || !SP || !SP.cells) return [];           /* 内核未建 → 无候选 */
    var seed = ctx.seed, _cp = ctx.id;
    /* ============================================================
     * v154（实测抓到）：**城随地形重选址**之后，有些 NPC 城的记录 ci 实测是水格
     * （例如 jun_21 落在 zhaoze 上）—— 但"城格"在玩家眼里是**它站的那块陆地**。
     * 这里把"城实际占的格"也剔掉（城格 + 它周围的陆地邻格），
     * 否则据点会紧贴着城冒出来（跟"名城位置不生成据点"冲突，且看起来像贴脸野怪）。
     * 只在候选阶段剔 —— 判定 `hasFort` 仍走城格本身，不扩大语义。
     * ============================================================ */
    var _cityGuard = {};
    try {
      (ctx.cities || []).forEach(function (c) {
        if (!c) return;
        var cci = (c.ci != null && c.ci >= 0) ? c.ci : SP.ciOfXY(c.x, c.y);
        if (cci < 0) return;
        var cell0 = SP.cells[cci];
        if (!cell0) return;
        if (cell0.type === 'lake' || cell0.type === 'zhaoze') {
          /* 城落在水上 → 视为占住最近的陆地邻格 */
          var adj = (SP.adj && SP.adj[cci]) ? SP.adj[cci] : [];
          adj.forEach(function (a) { if (!_cityGuard[a]) _cityGuard[a] = 1; });
        } else _cityGuard[cci] = 1;
      });
    } catch (eCG) { }
    var cch = GAME.map._fortCand;
    /* v91.74：缓存按**星球**分桶（各星球面/城集不同，共用一份会串）。 */
    if (!GAME.map._fortCandBy) GAME.map._fortCandBy = {};
    cch = GAME.map._fortCandBy[_cp];
    if (cch && cch.seed === seed && cch.list) return cch.list;
    /* **球系化（v90.75）**：候选 = 全星六边格（~4 万，O(nv)），逐个走放置判据。
       改前对 500×500=25 万平面格哈希；现直接枚举球面地块，与地形/距离/标记同源。 */
    var list = [], cells = SP.cells;
    for (var ci = 0; ci < cells.length; ci++) {
      if (!cells[ci]) continue;
      if (GAME.map._cellHasCity(ci, ctx)) continue;          /* 城格不生成据点 */
      if (_cityGuard[ci]) continue;                          /* v154：城实际站的陆地格 */
      if (!GAME.map._fortActive(ci, ctx)) continue;          /* 海面由 _fortThr 折半（非排除） */
      list.push(ci);
    }
    GAME.map._fortCandBy[_cp] = { seed: seed, list: list };
    GAME.map._fortCand = GAME.map._fortCandBy[_cp];
    return list;
  };
  GAME.map._fortLevelTable = function (day, ctx) {
    ctx = ctx || GAME.map._pctx();
    var F = DATA.FORT, SP = ctx.sphere;
    if (!ctx || !SP || !SP.cells) return {};   /* 内核未建 → 空表 */
    var seed = ctx.seed, _cp2 = ctx.id;
    if (!GAME.map._fortLvBy) GAME.map._fortLvBy = {};
    var cch = GAME.map._fortLvBy[_cp2];
    if (cch && cch.seed === seed && cch.day === day) return cch.map;
    /* v89.197（老板 2）：「5 级以上占 80% · 等级越高比例越高」——
       按**累计占比边界**逐级切段（构造性：排序后切段，不是掷点；v89.72 教训）。
       边界 = round(n × 累计权重 / 总权重)，最后一级吃满 —— 总数恒 = 候选数。 */
    var Wt = (F.levelDist && F.levelDist.weights) || null;
    /* 键 = 该六边格的**格索引 ci**（球系唯一身份）—— 使 fortAt(ci) 精确命中。 */
    var _kf = GAME.fk(ctx ? ctx.id : null);
    var arr = GAME.map._fortCandidates(ctx).map(function (ci) {
      return { k: _kf('c' + ci), r: GAME.map._fortHashCi(ci, 9001 + day, ctx) };
    });
    arr.sort(function (a, b) { return a.r - b.r; });
    var n = arr.length, map = {}, idx = 0, k;
    if (Wt) {
      var tot = 0, lv;
      for (lv in Wt) tot += (Wt[lv] || 0);
      var levels = Object.keys(Wt).map(Number).sort(function (a, b) { return a - b; });
      var cum = 0;
      levels.forEach(function (lv2, li) {
        cum += (Wt[lv2] || 0);
        var end = (li === levels.length - 1) ? n : Math.min(n, Math.round(n * cum / tot));
        for (; idx < end; idx++) { k = arr[idx].k; map[k] = lv2; }
      });
    } else {
      for (; idx < n; idx++) { map[arr[idx].k] = F.levelMin; }
    }
    GAME.map._fortLvBy[_cp2] = { seed: seed, day: day, map: map };
    GAME.map._fortLv = GAME.map._fortLvBy[_cp2];
    return map;
  };
  /* 某格在指定日的据点等级（0 = 不是据点格）—— 按格索引 ci 精确查 */
  GAME.map._fortLevelAt = function (day, ci, ctx) {
    return GAME.map._fortLevelTable(day, ctx)[GAME.fk(ctx ? ctx.id : null)('c' + ci)] || 0;
  };
  /* 今日是否仍在（被攻取的据点次日重置） */
  /* ============================================================
   * v89.196（老板 6）：前哨辐射范围 = **覆盖格的地块边界折线**（唯一出口）。
   * ------------------------------------------------------------
   * 老板原话：「不要（旋转扫描线），有点晃眼，静态圈就行，已涉及到最远的地块
   *   格子边界为边界（因此外周不是圆弧，而是地块的边界折线）」。
   * 口径：边界 = 覆盖格集合（dx²+dy² ≤ R²，与 GAME.fortAuraAt 判定**同源**）
   *   的**外轮廓** —— 每格的 4 条边中"邻格不在集合内"的那几条；
   *   等距投影下每条格边都是菱形斜线 → 外周呈锯齿折线（不再是圆弧）。
   * 缓存：段集合只与前哨**半径**有关（相对前哨中心的格坐标）→ 按 R 缓存，
   *   渲染时平移 + 投影（gxy 是线性映射，半整数角标可直代）。
   * 返回 { segs:[[x1,y1,x2,y2]…]（相对格坐标，含 ±0.5 角标）,
   *        ring:[[x,y]…]（外轮廓环，供填充）}。
   * ============================================================ */
  GAME.map.fortRingOf = function (R) {
    R = Math.max(1, Math.round(R || 0));
    var cache = GAME.map._fortRing = GAME.map._fortRing || {};
    if (cache[R]) return cache[R];
    var inside = {}, list = [];
    for (var dy = -R; dy <= R; dy++) {
      for (var dx = -R; dx <= R; dx++) {
        if (dx * dx + dy * dy <= R * R) { inside[dx + ',' + dy] = 1; list.push([dx, dy]); }
      }
    }
    var segs = [];
    list.forEach(function (p) {
      var dx = p[0], dy = p[1];
      /* 四邻检查 → 外露边（端点用半整数角坐标：格 (dx,dy) 的角 = (dx±0.5, dy±0.5)） */
      if (!inside[dx + ',' + (dy - 1)]) segs.push([dx - 0.5, dy - 0.5, dx + 0.5, dy - 0.5]);
      if (!inside[dx + ',' + (dy + 1)]) segs.push([dx - 0.5, dy + 0.5, dx + 0.5, dy + 0.5]);
      if (!inside[(dx - 1) + ',' + dy]) segs.push([dx - 0.5, dy - 0.5, dx - 0.5, dy + 0.5]);
      if (!inside[(dx + 1) + ',' + dy]) segs.push([dx + 0.5, dy - 0.5, dx + 0.5, dy + 0.5]);
    });
    /* 环连接（填充用）：**无向走法** —— 段的方向不保证首尾同向（按格序生成），
       所以沿"当前端点 → 找另一条以它为端点的未用段 → 跳到该段另一端"走；
       网格边界的角点度数为 2（无对角接触时），必走出一个闭合环。
       ⚠️ 首版按"有向链"走（每段终点接下一段起点）——在端点方向不一致时会提前断链
       （实测 R1 环只连出 5/12 段，smoke 抓出）。 */
    var ends = {}, k2 = function (x, y) { return x + '|' + y; };
    segs.forEach(function (sg, i) {
      var a = k2(sg[0], sg[1]), b = k2(sg[2], sg[3]);
      (ends[a] = ends[a] || []).push(i);
      (ends[b] = ends[b] || []).push(i);
    });
    var ring = [], used = {}, guard = 0;
    var pt = [segs[0][0], segs[0][1]];
    var startK = k2(pt[0], pt[1]);
    while (guard++ < segs.length + 8) {
      var pk = k2(pt[0], pt[1]);
      var hit = -1;
      (ends[pk] || []).forEach(function (i2) { if (hit < 0 && !used[i2]) hit = i2; });
      if (hit < 0) break;
      used[hit] = 1;
      var sg2 = segs[hit];
      var npt = (k2(sg2[0], sg2[1]) === pk) ? [sg2[2], sg2[3]] : [sg2[0], sg2[1]];
      ring.push(pt);
      pt = npt;
      if (k2(pt[0], pt[1]) === startK) break;       /* 回起点 = 闭合 */
    }
    var out = { segs: segs, ring: ring };
    cache[R] = out;
    return out;
  };
  GAME.map.fortRazedToday = function (ci, ctx) {
    var day = GAME.questDayIndex ? GAME.questDayIndex() : 0;
    var rz = (ctx && ctx.fortsRazed) || ((GAME.state || {}).fortsRazed) || {};
    return GAME._fkGet(rz, ci, ctx ? ctx.id : null) === day;
  };
  GAME.map.fortAt = function (ci, ctx) {
    ctx = ctx || GAME.map._pctx();
    var F = DATA.FORT, SP = ctx.sphere;
    if (!F || !SP || !SP.cells || !SP.cells[ci]) return null;
    if (GAME.map.fortRazedToday(ci, ctx)) return null;
    /* v89.103（老板「拔除据点可以占据该据点」）：已据为己有的格子**永久**不再生成据点 ——
       与 fortsRazed（当日标记，次日重置）不同：那一格现在是我方一座城（分片 cities 里）。 */
    if (GAME._fkGet(ctx.fortsTaken, ci, ctx.id)) return null;
    var day = GAME.questDayIndex ? GAME.questDayIndex() : 0;
    var level = GAME.map._fortLevelAt(day, ci, ctx);   /* 等级表 = 据点存在的唯一事实（已排除城/海） */
    if (!level) return null;
    var a = Math.floor(GAME.map._fortHashCi(ci, 7, ctx) * F.nameA.length);
    var b = Math.floor(GAME.map._fortHashCi(ci, 13, ctx) * F.nameB.length);
    var c = SP.cells[ci];
    return { pid: (ctx && ctx.id) || GAME.curPid(), ci: ci, lon: c.lon, lat: c.lat,
      level: level, name: F.nameA[a] + F.nameB[b], kind: 'fort' };
  };
  GAME.map.fortGarrison = function (lv) {
    var F = DATA.FORT;
    var mul = (DATA.EXPEDITION && DATA.EXPEDITION.garrisonMul) || 1;
    var base = Math.round(F.garrisonBase * Math.pow(F.garrisonGrowth, lv - 1) * mul);
    /* v89.229（兵种重构 18→14）：键按 `GAME.TROOP_MAP_229` 换代 —— 权重**相加**保持总数不变：
         步行机 35% + 步行机 25% → 步行机 60%；刀盾 20% → 盾卫；弓箭 20% → 自走火炮；
         伏击车 10%（Lv4 起）→ 伏击车。
       ⛔ 这里曾漏改（键留着 yibing/changqiang/… 五个退役 id）→ 据点守军**整支为空**：
         引擎拿到 0 防守单位，战斗 0 回合结束、defLoss 恒 0（俘获/战功/战报全空），
         且"兵力悬殊二次确认"因比值算不出而永不触发。旧档迁移（migrateTroops229）
         救不了它 —— 本函数是**运行时派生**，每次现算。 */
    var _gar = {
      buxingji: Math.round(base * 0.6),
      dunwei: Math.round(base * 0.2),
      daodanche: Math.round(base * 0.2),
      fujiche: lv >= 4 ? Math.round(base * 0.1) : 0
    };
    /* v91.87：据点守将变强 → 守军数量同幅下调（开关关闭时原样返回） */
    return (GAME.guardBal && GAME.guardBal.on()) ? GAME.guardBal.scaleArmy(_gar, 'fort', lv) : _gar;
  };
  /* ============================================================
   * v89.129（老板：「任何野外目标（野地，城市，名城等）均应有英雄带领，
   *   根据等级配备相称资质和等级的英雄」）——**据点守将**（唯一出口）：
   * ------------------------------------------------------------
   * 缺口修复：此前据点只有守军没有守将 ——
   *   ① 战斗侧 `scGen = t.guard || null` 恒 null（守方不吃英雄加成、不参加斗将）；
   *   ② 侦查面板"守将"行恒显示「无（守军无将，即无加成）」——与其他野外目标不一致。
   * 口径（"相称" = 按据点等级配置 · v89.185 老板 2 定稿）：
   *   · 资质：**觉醒体**（`GAME.guardRankIdxOf('fort', lv)`；老板：「据点则为觉醒体」）；
   *   · 等级：`base + (lv−1)×perLv + rand(jit)`（DATA.FORT_GUARD_LV）
   *     —— lv1 → 60~69、lv10 → 150~159（老板：「等级60起步-150级」）；
   *   · **必有**（非概率：野地劫掠者可无大当家，据点是有建制的守备军）；
   *   · **确定性**：名字 / 资质 / 等级 / 特性 / 四维全部按 (x, y, level) + map seed
   *     经 `_fortHash` 派生 —— 同一天"侦查看到的"与"打起来遇到的"必然是同一人；
   *   · 每日随据点等级刷新（level 变则人变）；不存档、不占 generals 列表
   *     （与 npcCityGuard / wildDefenseAt 同族 —— 接触时派生）。
   * ============================================================ */
  GAME.fortGuardOf = function (fort) {
    if (!fort) return null;
    var lv = Math.max(1, Math.min(10, fort.level | 0));
    /* 确定性 rng 流：同一 (x,y,level) 每次产出同一个人（含四维）。
       level 混进种子 —— 每个"据点形态"是一位独立的守备官
       （不同等级不再是"同一个人忽高忽低"，而是不同规模的守备军官）。 */
    var rand = U.rng((Math.floor(GAME.map._fortHashCi((fort.ci != null ? fort.ci : (GAME.sphere ? GAME.sphere.ciOfXY(fort.x, fort.y) : 0)), 23) * 4294967295) ^ (lv * 83492791)) >>> 0);
    var rk = DATA.GEN_RANKS[GAME.guardRankIdxOf('fort', lv)];   /* v89.129：唯一出口 */
    /* v89.185（老板 2）：「据点则为觉醒体，等级60起步-150级」—— DATA.FORT_GUARD_LV */
    var LG = DATA.FORT_GUARD_LV || { base: 60, perLv: 10, jit: 10 };
    var gLv = LG.base + Math.max(0, lv - 1) * LG.perLv + Math.floor(rand() * LG.jit);
    /* 名字走守备军官系池（城守/武卫一系；与野地劫掠者、征召大厅招募都不重名） */
    var sn = DATA.NPC_GUARD_SURNAME, gv = DATA.NPC_GUARD_GIVEN, tt = DATA.NPC_GUARD_TITLE;
    var name = sn[Math.floor(rand() * sn.length)] + gv[Math.floor(rand() * gv.length)];
    /* 特性：抽一门（与 npcCityGuard 同款权重抽签 —— 猛将/智将有偏科，战报有戏） */
    var styles = DATA.GEN_STYLES || [{ id: 'balance', name: '均衡', w: 1, mul: { tong: 1, nz: 1, yw: 1, zm: 1 } }];
    var stTotal = 0;
    styles.forEach(function (x) { stTotal += (x.w || 0); });
    var rollS = rand() * (stTotal || 1), st = styles[0];
    for (var si = 0; si < styles.length; si++) {
      rollS -= (styles[si].w || 0);
      if (rollS <= 0) { st = styles[si]; break; }
    }
    var g = GAME.makeGeneral(name, gLv, 'guard', null, false, rk.id, st.id, rand);
    GAME.guardFillOf(g, GAME.guardBal ? GAME.guardBal.fold() : DATA.GUARD_FOLD);   /* v91.87：开关决定折损档 */
    if (GAME.guardBal) GAME.guardBal.applyGear(g, 'fort', lv);   /* v91.88：据点守将配等效装备 */
    g.npcGuard = true;                        /* 系统派生标记（与 npcCityGuard 同） */
    g.title = tt[Math.floor(rand() * tt.length)];
    return g;
  };
  GAME.map.razeFort = function (ci, pid) {
    var s = GAME.state;
    s.fortsRazed = s.fortsRazed || {};
    s.fortsRazed[GAME.fk(pid)('c' + ci)] = GAME.questDayIndex ? GAME.questDayIndex() : 0;
  };
  /* v89.103（老板「拔除据点可以占据该据点」）：**永久**占据登记（唯一出口）。
     与 fortsRazed 的分工：那张表只管"今天不再出现"，次日重置；
     这张表是"这格已经是我的城了"，永不失效 —— `fortAt` 读到它就直接返回 null，
     于是渲染 / 出征目标 / 自动出征 / 侦查**全部**看不到它（一个出口，处处生效）。 */
  GAME.map.markFortTaken = function (ci, cityId, pid) {
    var s = GAME.state;
    if (!s) return null;
    s.fortsTaken = s.fortsTaken || {};
    var _k = GAME.fk(pid)('c' + ci);
    s.fortsTaken[_k] = { day: GAME.questDayIndex ? GAME.questDayIndex() : 0, cityId: cityId || null };
    return s.fortsTaken[_k];
  };
  /* ============================================================
   * 野外城市的**每日掠夺上限**（v63 · 老板：「野外城每天只能被掠夺一次」）
   * ------------------------------------------------------------
   * 与 `fortsRazed` 同一套记法：键 = 'x,y'，值 = 游戏日索引。
   * 只按"日"比较，过一天自动失效 —— 不需要定时清理，也不会随存档膨胀
   * （每天最多留几行，且同一格只会被覆盖）。
   * 之所以要拦：掠夺（raid）**不破城**（只有占领才 raze），同一座据点
   * 一天内可以反复刷 —— 财货、材料、珠宝、军械全部可以无限取。
   * ============================================================ */
  GAME.map.fortRaidedToday = function (ci, pid) {
    var s = GAME.state;
    var day = GAME.questDayIndex ? GAME.questDayIndex() : 0;
    return GAME._fkGet(s.fortRaids, ci, pid) === day;
  };
  GAME.map.markFortRaided = function (ci, pid) {
    var s = GAME.state;
    s.fortRaids = s.fortRaids || {};
    s.fortRaids[GAME.fk(pid)('c' + ci)] = GAME.questDayIndex ? GAME.questDayIndex() : 0;
  };
  /* 视口内所有野外城市（供渲染与提示） */
  /* 视口内所有野外城市。v90.100（球系）：据点已按 ci 生成，视口 = 平面概览语义淡化 ——
     直接返回当前星球全部据点（供一览 / 提示）。 */
  GAME.map.fortsInView = function () {
    var out = [];
    var cands = GAME.map._fortCandidates();
    for (var i = 0; i < cands.length; i++) { var f = GAME.map.fortAt(cands[i]); if (f) out.push(f); }
    return out;
  };

  /* ============================================================
   * v90.79（性能）：**区域场（最近聚落多源 BFS）** —— 一次性把全星每格归到最近的「聚落(county)」格。
   * 背景：`regionOf` 逐点跑六边 BFS（每次 O(全星)），`expTargetCandidates` 对 ~150 城各调一次
   *   = O(150 × 全星) ≈ **5.5 秒** —— 出征面板"卡死"的根因。
   * 改：这里从所有聚落格**一次性多源 BFS** 铺一张 `ci → 最近聚落 ci` 的表（约 150ms，随 seed 缓存），
   *   `regionOf` 变成 O(1) 查表；后续最远聚落/镇/区仍由该表派生。
   * ============================================================ */
  GAME.map._countyField = function () {
    var s = GAME.state, SP = GAME.sphere;
    if (!s || !SP || !SP.cells || !SP.adj) return null;
    var seed = (s.map && s.map.seed) || 1;
    var cch = GAME.map._cntyF;
    if (cch && cch.seed === seed) return cch.field;
    var nv = SP.nv, field = new Int32Array(nv);
    for (var i = 0; i < nv; i++) field[i] = -1;
    var adj = SP.adj, srcs = [], byCi = {};
    (DATA.NPC_CITIES || []).forEach(function (c) {
      if (c.type !== 'county') return;
      var ci = (c.ci != null && c.ci >= 0) ? c.ci : SP.ciOfXY(c.x, c.y);
      if (ci >= 0 && field[ci] === -1) { field[ci] = ci; srcs.push(ci); byCi[ci] = c; }
    });
    /* 多源 BFS：每格继承最近聚落格的归属 */
    var head = 0, q = srcs.slice();
    while (head < q.length) {
      var cur = q[head++], owner = field[cur], nb = adj[cur];
      for (var k = 0; k < nb.length; k++) {
        var w = nb[k];
        if (field[w] === -1) { field[w] = owner; q.push(w); }
      }
    }
    GAME.map._cntyF = { seed: seed, field: field, byCi: byCi, junOf: {} };
    return field;
  };
  /* 格索引 ci 所属**聚落格索引**（最近聚落；无 → -1）。O(1)。 */
  GAME.map.countyCiAt = function (ci) {
    var SP = GAME.sphere; if (!SP) return -1;
    var f = GAME.map._countyField(); if (!f) return -1;
    return (ci >= 0 && ci < f.length) ? f[ci] : -1;
  };
  /* ============================================================
   * v156.24（老板「占领省市区首府，可以看到该省市区下辖地的视野」）
   * ------------------------------------------------------------
   * **行政区 → 格清单** 的唯一出口。数据源是地图真正的省/市/区：
   *   `GAME.map3d._settle`（`genSettlements()` 生成，UI 检索栏那三个下拉就是它）：
   *     provOf / marketOf / districtOf  = 每个格属于哪个省 / 市 / 区（-1 = 不属）
   *   · prov 覆盖**全球（陆+海）**；market/district 只划在陆地 —— 见 genSettlements 注释。
   * 为什么要一个"出口"而不是各处直接读 `_settle`：
   *   ① 没有 three 的环境（node 门禁）里 `_settle` 为 null，这里统一返回 null，
   *      调用方不必到处 try/catch；
   *   ② 索引口径只有一处（下面是**顶点/格索引**，与 sphere.cells、fog 的 ci 同一套编号）。
   * ============================================================ */
  GAME.map.adminFields = function () {
    var S = GAME.map3d && GAME.map3d._settle;
    if (!S || !S.provOf) return null;
    return { prov: S.provOf, market: S.marketOf, district: S.districtOf, table: S.table };
  };

  /* ============================================================
   * **过滤逻辑本体（纯函数，无副作用、不碰 three）**
   * ------------------------------------------------------------
   * 为什么单独拆出来：行政区数据（provOf/marketOf/districtOf）只在浏览器里
   *   由 `genSettlements()` 生成；而"按 level+index 取格清单"这一步是纯数组操作。
   *   拆开后，node 门禁可以喂构造数组验证**过滤是否正确**（含越界/串级/乱 level），
   *   不必等浏览器——这是这个功能唯一能在 CI 里守住的部分。
   * fields: {prov, market, district} 三个 Int16Array/数组（-1 = 无归属）
   * level : 'prov' | 'market' | 'district'
   * index : 该级序号（>= 0）
   * 返回：格索引数组；fields/level/index 非法 → null（**区分"没有这种级别"与"这一格都没有"**）
   * ============================================================ */
  GAME.map.adminCisOf = function (fields, level, index) {
    if (!fields || index == null || index < 0) return null;
    var arr = level === 'prov' ? fields.prov
      : level === 'market' ? fields.market
        : level === 'district' ? fields.district : null;
    if (!arr || !arr.length) return null;
    var out = [];
    for (var i = 0; i < arr.length; i++) if (arr[i] === index) out.push(i);
    return out;
  };

  /* level: 'prov' | 'market' | 'district'；index: 该级序号。返回格索引数组（可能为空数组）。 */
  GAME.map.adminCiList = function (level, index) {
    return GAME.map.adminCisOf(GAME.map.adminFields(), level, index);
  };

  /* 格 → 所属行政区（{level,index,name,prov,market,district}；无归属 → null）。 */
  GAME.map.adminOf = function (ci) {
    var f = GAME.map.adminFields();
    if (!f || ci == null || ci < 0 || ci >= f.prov.length) return null;
    var T = f.table || {}, pi = f.prov[ci], mi = f.market[ci], di = f.district[ci];
    if (pi < 0) return null;
    var pn = (T.prov && T.prov[pi]) ? T.prov[pi].name : '';
    var mn2 = (mi >= 0 && T.market && T.market[mi]) ? T.market[mi].name : '';
    var dn = (di >= 0 && T.district && T.district[di]) ? T.district[di].name : '';
    return { provIndex: pi, marketIndex: mi, districtIndex: di, prov: pn, market: mn2, district: dn };
  };

  /* 聚落 ci → 该聚落城的**近邻重镇**（同州最近 jun，按聚落缓存）。O(1) 摊还。 */
  GAME.map._junOfCounty = function (countyCity) {
    var cache = GAME.map._cntyF && GAME.map._cntyF.junOf;
    if (!countyCity) return null;
    if (cache && cache[countyCity.id] !== undefined) return cache[countyCity.id];
    var jun = null, jd = Infinity;
    (DATA.NPC_CITIES || []).forEach(function (c) {
      if (c.type !== 'jun' || c.state !== countyCity.state) return;
      var d = GAME.cityDist(c, countyCity);
      if (d < jd) { jd = d; jun = c; }
    });
    if (cache) cache[countyCity.id] = jun;
    return jun;
  };

  /* ------------------------------------------------------------
   * 野地等级（v15：动态）
   *  · 无主野地：基础 hash + 现实日 —— **每日 +1 级**（模 11 循环），
   *    因此无需为 25 万格存储状态，且"高等级野地会自己长出来"
   *  · 被占野地：用 state.wilds[].level（占领时快照），**每现实日 −1 级**，
   *    由 GAME.decayWilds() 结算 —— 迫使玩家轮换争夺
   *  · 取"当前实际等级"一律用 GAME.wildLevelNow(x,y)
   * ------------------------------------------------------------ */
  /* v89.56（老板）：野地等级**局部成团、按类型分野、居大都统高**——
     旧做法（v89.43）用「到地图中心的归一化距离」做基准（中心 9 → 边角 0），
     结果整张地图中央一大片高等级、四边一大片低等级，且不分地形类型全都一样 ——
     老板判定"异常集中、不合常理"。
     新做法：
       · 去掉全局中心距离项，改用**局部值噪声场**（两层 octave，主波长 ~9~17 格），
         等级随坐标平滑起伏 —— 自然形成"小范围团块"，块内中心高、边缘低，
         正合老板要的"在小范围同类地块中，越居中的等级越高"；
       · **按地形类型加盐**（per-terrain salt），使不同地形有各自独立的等级场，
         避免"所有地块不分类型等级高的聚拢在一起"；
       · 保留少量确定性例外（约 4% 边陲遗迹 8~10 级、约 4% 腹地弱地 0~2 级），
         让地图有可远征的高价值点与新手软柿子，用坐标哈希、同 seed 完全复现。 */
  /* v90.100（球系）：野地等级 = 球面原生噪声 —— 输入格索引 ci + 经纬，非平面 (x,y)。
     同 seed 完全复现；地形盐由该格球面地形取（所见即所得）。 */
  GAME.map.wildLevelBase = function (ci) {
    var sd = (GAME.state.map.seed || 1) | 0;
    var SP = GAME.sphere, cell = SP && SP.cells ? SP.cells[ci] : null;
    var tn = (cell && cell.type) || 'plain';
    /* 经度折到 [-180,180]（消 0/360 缝）、按纬度余弦压经度（极区不挤）；单位=度。 */
    var lon = cell ? ((cell.lon + 180) % 360 - 180) : 0, lat = cell ? cell.lat : 0;
    var sx = lon * Math.cos(lat * Math.PI / 180), sy = lat;
    var tSalt = 0;
    for (var _i = 0; _i < tn.length; _i++) tSalt = (tSalt * 31 + tn.charCodeAt(_i)) >>> 0;
    /* 两层 octave（度尺度）：团块 ~9~17°，既成团又不成片同值。 */
    var n1 = vnoise(sx, sy, 9, sd * 13 + (tSalt % 997));
    var n2 = vnoise(sx, sy, 17, sd * 7 + (tSalt % 991));
    var field = n1 * 0.72 + n2 * 0.28;
    var lv = Math.round(field * 10);
    /* 少量确定性例外（格哈希，跨引擎一致） */
    var r = GAME.map._fortHashCi(ci, sd * 3 + 991, GAME.map._pctx());
    if (r < 0.04) lv = 8 + Math.floor(GAME.map._fortHashCi(ci, sd + 771, GAME.map._pctx()) * 3);   /* 边陲遗迹 8~10 */
    else if (r > 0.96) lv = Math.floor(GAME.map._fortHashCi(ci, sd + 772, GAME.map._pctx()) * 3);  /* 腹地弱地 0~2 */
    /* v91.89（老板同意「野地上限放到 15」）：**稀有高级地** —— 约 1.2% 的格子固定 11~15 级。
       刻意做成"固定高价值点"而不是拉高整张地图：既保留既有 0~10 的手感，
       又给后期玩家一个真正需要配兵的目标。这些点**不随日盐漂移**（下面 wildLevel 里判）。 */
    else if (r > 0.988) lv = 11 + Math.floor(GAME.map._fortHashCi(ci, sd + 773, GAME.map._pctx()) * 5);
    return Math.max(0, Math.min(15, lv));
  };
  GAME.map.wildLevel = function (ci) {
    var day = Math.floor(Date.now() / 86400000);
    var base = GAME.map.wildLevelBase(ci);
    /* v91.89：常规野地（0~10）保持"每日 +1 级、模 11 循环"的原语义；
       稀有高级地（11~15）是固定地标，不参与日盐（否则一天一个样，没法规划）。 */
    return base > 10 ? base : (base + day) % 11;
  };
  /* 当前实际等级：已占野地用记录值（会衰减），无主野地用日盐值 */
  GAME.map.wildLevelNow = function (ci) {
    var w = GAME.map.wildAt(ci);
    if (w && w.level != null) return w.level;
    return GAME.map.wildLevel(ci);
  };

  /* --------- 离屏地形层（v22 遗留，v42 删除） ---------
     当年为"25 万格每帧重绘太慢"做过一整块离屏地形层（offCanvas + 一次性
     putImageData）；v26 改**观察框**后每帧只画 span×span 格，这块就再没被调用，
     连它的 hexToRgb / TERRAIN_RGB 缓存一起成了死代码 —— 至此整簇删除。
     （audit 只看 GAME.x = / ui.x = 这类赋值，闭包内的局部函数它看不见，
      所以这类残留只能靠"局部函数零调用"普查来抓。） */

  /* ============================================================
   * 视口渲染：只绘制 span×span 格（默认 12×12，每格 44px）
   * 全图 500×500 直接铺满 canvas 时每格不足 2px，图标变像素点、无法点击；
   * 改为观察框 + 平移导航后，格子足够大，图标与点击都可用。
   * ============================================================ */
  /* --------- 矢量绘制：野地与城市（不再使用 emoji 字体） ---------
     v42：`tri`（三点多边形）随 v30 的装饰重绘一起失去调用点 —— 一并删除。 */
  function dot(ctx, x, y, r, fill) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  }
  function seg(ctx, x1, y1, x2, y2, col, w) {
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
    ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke();
  }
  function roundRect(ctx, x, y, w, h, r, fill) {
    ctx.beginPath(); ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y); ctx.lineTo(x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.lineTo(x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.lineTo(x, y + h - r);
    ctx.lineTo(x, y + r); ctx.closePath();
    ctx.fillStyle = fill; ctx.fill();
  }
  /* ============================================================
   * v30 贴图升级：对齐原版「暗框亮画面」——
   *   草丛/小花、塔形密林、层叠山体、波光湖面、沙丘、芦苇泽。
   * ============================================================ */
  /* 草丛：三笔草叶（固定形状，无随机，保证每帧渲染一致） */
  function grassTuft(ctx, x, y, u) {
    ctx.strokeStyle = 'rgba(58,96,30,.85)';
    ctx.lineWidth = Math.max(1, 1.5 * u);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y); ctx.quadraticCurveTo(x - 1.6 * u, y - 2.6 * u, x - 2.6 * u, y - 5.2 * u);
    ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 0.4 * u, y - 3.4 * u, x + 0.2 * u, y - 6.2 * u);
    ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 1.8 * u, y - 2.6 * u, x + 3.0 * u, y - 4.6 * u);
    ctx.stroke();
  }
  /* 小花：白瓣黄心 */
  function flower(ctx, x, y, u) {
    dot(ctx, x, y, 1.6 * u, 'rgba(248,244,224,.95)');
    dot(ctx, x, y, 0.75 * u, '#e0b23e');
  }
  /* 松塔一层：三角形，左亮右暗 */
  function tier(ctx, x, yBase, hw, hh, hi, lo) {
    var g = ctx.createLinearGradient(x - hw, yBase - hh, x + hw, yBase);
    g.addColorStop(0, hi); g.addColorStop(1, lo);
    ctx.beginPath();
    ctx.moveTo(x, yBase - hh);
    ctx.lineTo(x + hw, yBase);
    ctx.lineTo(x - hw, yBase);
    ctx.closePath();
    ctx.fillStyle = g; ctx.fill();
  }
  /* 一棵塔形松树（v30：三层塔冠 + 落影 + 亮暗面） */
  function drawTree(ctx, x, y, s) {
    ctx.fillStyle = 'rgba(28,52,18,.28)';
    ctx.beginPath(); ctx.ellipse(x + 1 * s, y + 0.8 * s, 5.4 * s, 1.6 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5f3d1f';
    ctx.fillRect(x - 1.1 * s, y - 3.6 * s, 2.2 * s, 4 * s);
    tier(ctx, x, y - 2.2 * s, 6.0 * s, 6.6 * s, '#31622a', '#1f441c');
    tier(ctx, x, y - 6.6 * s, 4.8 * s, 5.8 * s, '#3d7434', '#295422');
    tier(ctx, x, y - 10.6 * s, 3.5 * s, 4.8 * s, '#4c8a3e', '#33642a');
  }
  /* 山体：主三角 + 左上受光面 + 山脊折线 */
  function mountain(ctx, xBase, yBase, hw, hh, hi, lo) {
    var g = ctx.createLinearGradient(xBase - hw, yBase - hh, xBase + hw, yBase);
    g.addColorStop(0, hi); g.addColorStop(1, lo);
    ctx.beginPath();
    ctx.moveTo(xBase, yBase - hh);
    ctx.lineTo(xBase + hw, yBase);
    ctx.lineTo(xBase - hw, yBase);
    ctx.closePath();
    ctx.fillStyle = g; ctx.fill();
    ctx.beginPath();
    ctx.moveTo(xBase, yBase - hh);
    ctx.lineTo(xBase + hw * 0.30, yBase - hh * 0.40);
    ctx.lineTo(xBase - hw * 0.08, yBase - hh * 0.26);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,252,238,.32)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(70,60,40,.30)';
    ctx.lineWidth = Math.max(1, hw * 0.05);
    ctx.beginPath();
    ctx.moveTo(xBase, yBase - hh);
    ctx.lineTo(xBase + hw * 0.16, yBase - hh * 0.62);
    ctx.lineTo(xBase + hw * 0.05, yBase - hh * 0.40);
    ctx.stroke();
  }
  /* ============================================================
   * v50-c：**等距立体绘制**的原语（老板："通过绘图呈现立体感"）
   * ------------------------------------------------------------
   * 之前城市是把"正交俯视平面图"做等距变换 —— 轮廓贴合了，但建筑没有高度。
   * 现在全部程序化绘制：每个构件都是一个**等距盒体**
   *   （顶面菱形 + 左下立面 + 右下立面），由下往上堆叠。
   * 立体感来自三件事：
   *   ① 顶面 > 左面 > 右面 的明度差（光源取左上）；
   *   ② 构件之间的高低差（主楼高于角楼、角楼高于围墙）；
   *   ③ 每层顶面留一道受光亮线，构件分界一眼可辨。
   * 所有尺寸以**地块顶面宽 baseW** 为基准，不写死像素 —— 换分辨率自适应。
   * ============================================================ */
  /* 等距盒体的三块几何（底面中心 (cx,cy)，底面宽 w、高 w/2，向上挤出 h） */
  function isoBoxFaces(cx, cy, w, h) {
    var hw = w / 2, hh = w / 4, ty = cy - h;
    return {
      hw: hw, hh: hh, ty: ty,
      top: [[cx, ty - hh], [cx + hw, ty], [cx, ty + hh], [cx - hw, ty]],
      left: [[cx - hw, ty], [cx, ty + hh], [cx, cy + hh], [cx - hw, cy]],
      right: [[cx, ty + hh], [cx + hw, ty], [cx + hw, cy], [cx, cy + hh]]
    };
  }
  function polyFill(ctx, pts, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.fill();
  }
  /* 画一个等距盒体：右面 → 左面 → 顶面（顶面最后画，上棱才干净）
     col = [顶面色, 左面色, 右面色]；lit = 顶棱亮线颜色。返回几何供上层堆叠（ty 即下层顶面中心）。 */
  function isoBox(ctx, cx, cy, w, h, col, lit) {
    var f = isoBoxFaces(cx, cy, w, h);
    polyFill(ctx, f.right, col[2]);
    polyFill(ctx, f.left, col[1]);
    polyFill(ctx, f.top, col[0]);
    if (lit) {
      ctx.strokeStyle = lit;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(f.top[3][0], f.top[3][1] + 0.5);
      ctx.lineTo(f.top[0][0], f.top[0][1] + 0.5);
      ctx.lineTo(f.top[1][0], f.top[1][1] + 0.5);
      ctx.stroke();
    }
    return f;
  }
  /* 四坡屋顶：底菱形 → 顶脊小菱形。只画朝南的两个坡 + 脊面（背面被自身挡住）。 */
  function isoRoof(ctx, cx, cy, w, h, col) {
    var hw = w / 2, hh = w / 4, ty = cy - h;
    var tw = w * 0.20, thw = tw / 2, thh = tw / 4;
    polyFill(ctx, [[cx - hw, cy], [cx, cy + hh], [cx, ty + thh], [cx - thw, ty]], col[1]);
    polyFill(ctx, [[cx, cy + hh], [cx + hw, cy], [cx + thw, ty], [cx, ty + thh]], col[2]);
    polyFill(ctx, [[cx, ty - thh], [cx + thw, ty], [cx, ty + thh], [cx - thw, ty]], col[0]);
  }
  function drawTerrainArt(ctx, terrain, px, py, S) {
    var u = S / 44, cx = px + S / 2, by = py + S * 0.82;
    switch (terrain) {
      case 'plain':
        grassTuft(ctx, px + 0.22 * S, by, u);
        grassTuft(ctx, px + 0.56 * S, by - 3 * u, u * 0.9);
        grassTuft(ctx, px + 0.78 * S, by + 1.6 * u, u * 0.75);
        flower(ctx, px + 0.38 * S, by - 4.6 * u, u);
        flower(ctx, px + 0.70 * S, by - 0.6 * u, u * 0.85);
        break;
      case 'caoyuan':
        grassTuft(ctx, px + 0.18 * S, by, u * 1.05);
        grassTuft(ctx, px + 0.40 * S, by - 2.6 * u, u);
        grassTuft(ctx, px + 0.60 * S, by, u * 1.1);
        grassTuft(ctx, px + 0.80 * S, by - 1.8 * u, u * 0.9);
        flower(ctx, px + 0.30 * S, by - 5 * u, u);
        flower(ctx, px + 0.70 * S, by - 4 * u, u);
        break;
      case 'zhaoze':
        /* 两处浅洼 + 三茎芦苇（穗顶） */
        ctx.fillStyle = 'rgba(52,96,88,.78)';
        ctx.beginPath(); ctx.ellipse(px + 0.30 * S, py + 0.68 * S, 0.16 * S, 0.085 * S, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(96,150,140,.5)';
        ctx.beginPath(); ctx.ellipse(px + 0.27 * S, py + 0.66 * S, 0.09 * S, 0.04 * S, 0, 0, Math.PI * 2); ctx.fill();
        [0.62, 0.72, 0.80].forEach(function (fx, i) {
          var rx = px + fx * S, ry = py + 0.72 * S;
          seg(ctx, rx, ry, rx + (i - 1) * 1.6 * u, ry - 12 * u, 'rgba(74,104,44,.95)', 1.5 * u);
          dot(ctx, rx + (i - 1) * 2.2 * u, ry - 12.5 * u, 1.6 * u, '#a8894a');
        });
        break;
      case 'lake':
        /* 沙岸 → 径向渐变湖体 → 波光弧 */
        ctx.fillStyle = '#cdbb7c';
        ctx.beginPath(); ctx.ellipse(cx, py + 0.60 * S, 0.40 * S, 0.30 * S, 0, 0, Math.PI * 2); ctx.fill();
        var wg = ctx.createRadialGradient(cx - 0.08 * S, py + 0.52 * S, 0.02 * S, cx, py + 0.60 * S, 0.42 * S);
        wg.addColorStop(0, '#82c4e6'); wg.addColorStop(0.55, '#4a90be'); wg.addColorStop(1, '#2f6b9a');
        ctx.fillStyle = wg;
        ctx.beginPath(); ctx.ellipse(cx, py + 0.60 * S, 0.345 * S, 0.25 * S, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.62)';
        ctx.lineWidth = Math.max(1, 1.3 * u); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(cx - 0.05 * S, py + 0.58 * S, 0.13 * S, Math.PI * 1.12, Math.PI * 1.72); ctx.stroke();
        ctx.beginPath(); ctx.arc(cx + 0.07 * S, py + 0.66 * S, 0.10 * S, Math.PI * 1.1, Math.PI * 1.78); ctx.stroke();
        break;
      case 'forest':
        /* 密林：一大两小 + 灌木点缀 */
        drawTree(ctx, px + 0.28 * S, by, 0.95 * u);
        drawTree(ctx, px + 0.72 * S, by + 1.4 * u, 0.78 * u);
        drawTree(ctx, cx + 0.02 * S, by - 2.4 * u, 1.08 * u);
        dot(ctx, px + 0.14 * S, by - 0.6 * u, 2.6 * u, '#2f5c26');
        dot(ctx, px + 0.88 * S, by - 1.2 * u, 2.2 * u, '#356428');
        break;
      case 'desert':
        /* 两道沙丘（亮顶暗腹）+ 沙纹 + 石粒 */
        ctx.fillStyle = '#e6cc8e';
        ctx.beginPath();
        ctx.moveTo(px + 0.04 * S, py + 0.92 * S);
        ctx.quadraticCurveTo(px + 0.30 * S, py + 0.44 * S, px + 0.58 * S, py + 0.92 * S);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(150,116,54,.42)';
        ctx.beginPath();
        ctx.moveTo(px + 0.30 * S, py + 0.665 * S);
        ctx.quadraticCurveTo(px + 0.46 * S, py + 0.76 * S, px + 0.58 * S, py + 0.92 * S);
        ctx.lineTo(px + 0.30 * S, py + 0.92 * S);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#d8ba76';
        ctx.beginPath();
        ctx.moveTo(px + 0.42 * S, py + 0.94 * S);
        ctx.quadraticCurveTo(px + 0.68 * S, py + 0.56 * S, px + 0.96 * S, py + 0.94 * S);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(160,124,56,.6)';
        ctx.lineWidth = Math.max(1, 1.2 * u);
        ctx.beginPath(); ctx.moveTo(px + 0.08 * S, py + 0.80 * S); ctx.quadraticCurveTo(px + 0.16 * S, py + 0.77 * S, px + 0.24 * S, py + 0.80 * S); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(px + 0.66 * S, py + 0.84 * S); ctx.quadraticCurveTo(px + 0.74 * S, py + 0.81 * S, px + 0.82 * S, py + 0.84 * S); ctx.stroke();
        dot(ctx, px + 0.88 * S, py + 0.72 * S, 1.8 * u, '#a8874c');
        break;
      case 'hill':
        /* 层叠双山 + 岩石纹 + 草坡脚 */
        ctx.fillStyle = 'rgba(96,120,58,.5)';
        ctx.beginPath(); ctx.ellipse(cx, by + 1.6 * u, 0.42 * S, 0.07 * S, 0, 0, Math.PI * 2); ctx.fill();
        mountain(ctx, px + 0.30 * S, by + 1.2 * u, 0.30 * S, 0.44 * S, '#c3b696', '#8f8266');
        mountain(ctx, px + 0.68 * S, by + 1.6 * u, 0.36 * S, 0.62 * S, '#d2c6a4', '#9c8f6e');
        seg(ctx, px + 0.58 * S, py + 0.62 * S, px + 0.66 * S, py + 0.66 * S, 'rgba(88,76,52,.4)', 1 * u);
        seg(ctx, px + 0.64 * S, py + 0.50 * S, px + 0.72 * S, py + 0.55 * S, 'rgba(88,76,52,.32)', 1 * u);
        break;
    }
  }

  /* ============================================================
   * v50-c：**等距立体城市**（老板："通过绘图呈现立体感"）
   * ------------------------------------------------------------
   * 层次（由下往上）：台基（旧都/首府）→ 围墙 → 角楼 + 门楼 → 中央主楼 → 四坡屋顶
   *   → 旧都/首府再叠一层小阁楼；玩家城插一面绿旗。
   * 四档规模：旧都（大 + 金瓦）> 首府 > 重镇 > 聚落（夯土 + 茅顶）。
   * 参数口径：cx,cy = **底面中心**；baseW = 地块顶面宽（菱形宽）。
   * ============================================================ */
  function drawCityArt(ctx, cx, cy, baseW, opts) {
    opts = opts || {};
    var cap = !!opts.cap, zhou = !!opts.zhou, jun = !!opts.jun, own = !!opts.player;
    var big = cap || zhou || jun;
    var WALL = cap ? ['#e3d2a8', '#c6ae80', '#8d7852']
      : zhou ? ['#d8c8a0', '#baa87c', '#837252']
        : ['#cdbb92', '#ad9a70', '#78694c'];
    var ROOF = cap ? ['#f2d182', '#d1b060', '#9e813e']
      : zhou ? ['#bb7259', '#99563f', '#6d3c2c']
        : ['#a96c54', '#88523d', '#60382b'];
    var STONE = ['#a89c86', '#8d8371', '#6a6255'];

    var y = cy;                                    /* 当前层的底面中心 y */
    /* ① 台基：把城抬一级，与地块拉开层次 */
    if (big) {
      var hb = baseW * 0.05;
      isoBox(ctx, cx, y, baseW * 0.88, hb, STONE, 'rgba(255,255,255,.16)');
      y -= hb;
    }
    /* ② 围墙：实心盒 + 顶面内院地坪（读起来才像"一圈墙"而不是一块台） */
    var ww = baseW * (cap ? 0.78 : zhou ? 0.74 : 0.68);
    var hw2 = baseW * (cap ? 0.17 : zhou ? 0.155 : 0.14);
    var fw = isoBox(ctx, cx, y, ww, hw2, WALL, 'rgba(255,255,255,.22)');
    y = fw.ty;
    polyFill(ctx, isoBoxFaces(cx, y + hw2 * 0.07, ww * 0.74, 0).top, 'rgba(40,34,24,.30)');

    /* ③ 角楼 ×2（左 / 右）+ 门楼 ×1（下，即朝南那一角） */
    var tw = ww * (cap ? 0.20 : zhou ? 0.19 : 0.17);
    var th = baseW * (cap ? 0.11 : zhou ? 0.10 : 0.085);
    [[cx - fw.hw * 0.80, y, false], [cx + fw.hw * 0.80, y, false],
      [cx, y + fw.hh * 0.80, true]].forEach(function (p) {
      var isGate = p[2];
      var bw2 = isGate ? tw * 1.25 : tw;
      var bh2 = isGate ? th * 1.25 : th;
      var by = p[1] + fw.hh * 0.10;
      var f2 = isoBox(ctx, p[0], by, bw2, bh2, WALL, 'rgba(255,255,255,.22)');
      isoRoof(ctx, p[0], f2.ty, bw2 * 1.15, bh2 * 0.75, ROOF);
      if (isGate) {
        /* 门洞：在门楼朝南的立面上开一个暗口 */
        polyFill(ctx, [[p[0] - bw2 * 0.16, by - bh2 * 0.18], [p[0] + bw2 * 0.16, by - bh2 * 0.18],
          [p[0] + bw2 * 0.16, by], [p[0] - bw2 * 0.16, by]], 'rgba(28,20,12,.82)');
      }
    });

    /* ④ 中央主楼 + 四坡顶 */
    var mw = ww * (cap ? 0.40 : zhou ? 0.37 : 0.34);
    var mh = baseW * (cap ? 0.20 : zhou ? 0.18 : 0.15);
    var fm = isoBox(ctx, cx, y + fw.hh * 0.07, mw, mh, WALL, 'rgba(255,255,255,.22)');
    isoRoof(ctx, cx, fm.ty, mw * 1.24, mh * 0.62, ROOF);
    var topY = fm.ty - mh * 0.62;
    if (big) {
      /* 旧都 / 首府：主楼之上再叠一座小阁楼（两级屋顶 = 更高的等级感） */
      var f2b = isoBox(ctx, cx, topY, mw * 0.52, mh * 0.40, WALL, 'rgba(255,255,255,.20)');
      isoRoof(ctx, cx, f2b.ty, mw * 0.52 * 1.26, mh * 0.38, ROOF);
      topY = f2b.ty - mh * 0.38;
    }
    /* ⑤ 玩家城：插绿旗（"这是你的城"从格框延伸到建筑本身） */
    if (own) {
      ctx.strokeStyle = '#f0f4e8';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx, topY);
      ctx.lineTo(cx, topY - baseW * 0.20);
      ctx.stroke();
      polyFill(ctx, [[cx, topY - baseW * 0.20], [cx + baseW * 0.085, topY - baseW * 0.163],
        [cx, topY - baseW * 0.126]], '#7bc96f');
    } else {
      /* ⑥ 名城旗：城楼顶立一面小旗，强化"城"的识别度（按档位配色） */
      var bcol = cap ? '#e0503e' : zhou ? '#e8b13a' : '#5a8fd0';
      ctx.strokeStyle = 'rgba(40,30,20,.92)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx, topY);
      ctx.lineTo(cx, topY - baseW * 0.14);
      ctx.stroke();
      polyFill(ctx, [[cx, topY - baseW * 0.14], [cx + baseW * 0.11, topY - baseW * 0.105],
        [cx, topY - baseW * 0.07]], bcol);
    }
  }

  /* 每种地形一组[亮,暗]双色（v30 提亮为鲜草绿系） */
  var TERRAIN_TINT = {
    /* v41（需求 5）：平地**不放任何图形**，靠底色表达 —— 老板指定"浅青绿色"。
       平地在观察框里动辄十几格，每格都摆一件小东西等于满屏噪声；
       留白反而让有图形的野地（湖/林/山）跳出来。 */
    /* v45（需求 1）：老板说「野地现在区分度不好」。查旧值后问题很清楚 ——
       七种地形**塌成了两个色族**，族内几乎分不开：
         绿族：草原 #aec66e / 沼泽 #8aab5c / 森林 #6ba14e（色相 90~100°、亮度 48~60）
         土族：荒漠 #e2c684 / 山地 #b3a17c / 城市 #c09a5c（色相 35~45°、亮度 55~70）
       重排原则：**色相拉开 + 明度分档 + 同名色相时用饱和度兜底**。
         平原 150°/L86/S35 浅青绿最亮 ｜ 草原  72°/L60/S58 亮黄绿
         森林 106°/L42/S45 深饱和绿     ｜ 沼泽 137°/L42/S14 暗青灰绿（低饱和）
         荒漠  43°/L78/S74 浅沙黄（高明度高饱和）｜ 山地 43°/L56/S10 冷灰岩（同色相、几乎无饱和）
         湖泊 205°/L61/S65 蓝          ｜ 城市  36°/L56/S44 暖金（画的是城，底色只作衬）
       任意两族至少在「色相 / 明度 / 饱和度」三维里有一维明显拉开。 */
    plain: ['#cfe8d8', '#b3d8c2'],
    caoyuan: ['#bcd45f', '#9cb63f'],
    zhaoze: ['#5c7a63', '#3d5546'],
    lake: ['#5aa8dd', '#2f6fa6'],
    forest: ['#4f9a3a', '#2f6b25'],
    desert: ['#f0daa0', '#d6b96e'],
    hill: ['#9a9484', '#6f6a5c'],
    city: ['#c09a5c', '#a07c44'],
  };

  /* v41（需求 5）：野地名称 —— 老板要求"在图标中显示名称（如湖泊）"。
     唯一取值口：地图绘制与浮层都从这里取，别再各写一份。 */
  /* v41（需求 1）：地块四边内缩的像素数 —— 只改这一个数就能调缝隙宽窄 */
  /* v45（需求 0）：地块之间的缝由 1px 加到 4px —— 老板要求"地块之间间隔合理距离"。
     缝里露的是**地形底色**（顶面被贴图铺满后，颜色只剩缝与侧壁看得见），
     所以加宽缝 = 让"地形色"这层信息重新可见，同时把相邻地块分开。 */
  var TILE_GAP = 2;
  var TERRAIN_NAME = { plain: '平地', caoyuan: '草原', zhaoze: '沼泽', lake: '湖泊',
    forest: '森林', desert: '荒漠', hill: '山地', city: '城' };
  GAME.map.terrainName = function (t) { return TERRAIN_NAME[t] || ''; };
  /* ============================================================
   * v90.67 · **球系坐标全局映射**（老板）——
   *   存储/逻辑仍用**平面 (x,y)**（存档、战斗、行军、距离全按 x,y）；
   *   **界面显示球系坐标**（lon/lat）；三维按此映射放置。
   *   (x,y) ↔ (lon,lat) **确定性双向**（x→lon 东经、y→lat 纬度）。
   * ============================================================ */
  GAME.map.lonlatOf = function (x, y) {
    /* 球系映射 SSOT = GAME.sphere.lonLatOfXY（见 sphere.js）—— 不在此复写公式。 */
    if (GAME.sphere && GAME.sphere.lonLatOfXY) return GAME.sphere.lonLatOfXY(x, y);
    var W = DATA.MAP_W, H = DATA.MAP_H;
    return { lon: ((x / W) * 360 + 360) % 360, lat: (0.5 - y / H) * 180 };
  };
  /* 经纬 → 单位球方向（3D 放置用） */
  GAME.map.dirOf = function (lon, lat) {
    var a = lat * Math.PI / 180, b = lon * Math.PI / 180, cl = Math.cos(a);
    /* v2026-11-01（老板）：经度方向镜像，与 sphere.js 的 icoSpheres/dirOfLonLat 同源。
       务必与 SP.dirOfLonLat 保持一致（两处公式都要翻 z）。 */
    return [cl * Math.cos(b), Math.sin(a), -cl * Math.sin(b)];
  };
  /* 球系坐标显示文本（界面统一口径） */
  GAME.map.coordText = function (x, y) {
    var c = GAME.map.lonlatOf(x, y);
    return Math.round(c.lon) + '°E ' + Math.round(c.lat) + '°N';
  };
  /* 格索引 → 球系坐标显示文本（球系唯一身份的口径） */
  GAME.map.coordTextCi = function (ci) {
    var c = GAME.sphere && GAME.sphere.cells && GAME.sphere.cells[ci];
    if (!c) return '—';
    return Math.round(c.lon) + '°E ' + Math.round(c.lat) + '°N';
  };
  /* ============================================================
   * v90.61 · 地形高度 —— **单一出口**（2D 量化台阶 / 3D 连续网格 共用）
   * ------------------------------------------------------------
   * `heightAt`：连续高度场（地形绑定：山必然高、平原必然低 + fbm 微起伏 +
   *   山穹顶=到最近异类地形的距离 → 中间高）。0~约 2.7。
   * `depthAt`：每格到最近异类地形的 BFS 距离（按 seed 缓存，山穹顶/配色共用）。
   * ⚠️ 必须定义在**模块顶层**（渲染外）—— 3D 渲图时 2D render 不跑，若定义在
   *   render 内，3D 取高度会拿到 undefined → 全平（踩过）。
   * ============================================================ */
  var _dcache = null, _dseed = null;
  GAME.map.depthAt = function (gx, gy) {
    if (gx < 0 || gy < 0 || gx >= DATA.MAP_W || gy >= DATA.MAP_H) return 0;
    var s2 = GAME.state;
    if (!s2 || !s2.map) return 0;
    var seed = (s2.map.seed || 1) | 0;
    if (!_dcache || _dseed !== seed) {
      var w = DATA.MAP_W, h = DATA.MAP_H, d = new Int16Array(w * h);
      var q = [], i;
      for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
        var tt = GAME.map.terrainAt(x, y) || 'plain', edge = false;
        if (x === 0 || y === 0 || x === w - 1 || y === h - 1) edge = true;
        else if ((GAME.map.terrainAt(x - 1, y) || 'plain') !== tt || (GAME.map.terrainAt(x + 1, y) || 'plain') !== tt
          || (GAME.map.terrainAt(x, y - 1) || 'plain') !== tt || (GAME.map.terrainAt(x, y + 1) || 'plain') !== tt) edge = true;
        if (edge) { d[y * w + x] = 0; q.push(y * w + x); } else d[y * w + x] = -1;
      }
      var head = 0;
      while (head < q.length) {
        i = q[head++]; var ix = i % w, iy = (i / w) | 0, nd = d[i] + 1;
        var nb = [i - 1, i + 1, i - w, i + w];
        if (ix === 0) nb[0] = -1; if (ix === w - 1) nb[1] = -1;
        for (var k = 0; k < 4; k++) { var ni = nb[k]; if (ni >= 0 && ni < w * h && d[ni] === -1) { d[ni] = nd; q.push(ni); } }
      }
      _dcache = d; _dseed = seed;
    }
    return _dcache[gy * DATA.MAP_W + gx];
  };
  GAME.map.heightAt = function (gx, gy) {
    if (gx < 0 || gy < 0 || gx >= DATA.MAP_W || gy >= DATA.MAP_H) return 0;
    var s2 = GAME.state;
    if (!s2 || !s2.map) return 0;
    var t = GAME.map.terrainAt(gx, gy) || 'plain';
    if (t === 'lake' || t === 'zhaoze') return 0;
    var seed = (s2.map.seed || 1) | 0;
    var base = fbm(gx, gy, seed * 7 + 11);
    var bias = { plain: 0.16, caoyuan: 0.20, desert: 0.22, forest: 0.29, hill: 0.46, city: 0.18 }[t];
    if (bias == null) bias = 0.20;
    var hh = base * 0.22 + bias;
    if (t === 'hill') hh += Math.pow(Math.min(1, GAME.map.depthAt(gx, gy) / 10), 0.6) * 1.0;   /* 穹顶：缓而大的锥 */
    return Math.max(0, hh);
  };
  /* v41（需求 1）：可显示名称与等级的地形 —— 平地没有图标，不挂标签 */
  /* v90.60（老板）：「地形名称和等级在方块中间」—— **每个地形都挂标签**（含平地）。 */
  var WILD_TERRAINS = { plain: 1, caoyuan: 1, zhaoze: 1, lake: 1, forest: 1, desert: 1, hill: 1 };

  /* ---- 草地纹理（v30）已在 v42 撤除 ----
     v30 用 64px 离屏草皮 pattern 垫在整张画布下，靠它区分相邻格；
     v42 改 2.5D「方块 + 土色缝」后，缝隙本身就是分界，
     再铺草皮会把方块边界染回一片绿 —— 于是整段（含 LCG 与 pattern 缓存）删除。 */

  /* v89.5（老板：样式仍丑 → 重做）：野外据点 = 木质营寨
     （矮墙 + 院内泥地 + 四角角楼 + 中央望楼 + 红旗）。
     比旧版"木栅+尖桩"更像一座可守的据点，且比名城小一圈、配色更朴，
     等级感 据点 < 聚落 < 重镇 < 首府 < 旧都 一眼可分。 */
  function drawFortArt(ctx, cx, cy, baseW) {
    var WOOD = ['#c8a978', '#a9855a', '#7a6141'];
    var COURT = '#8a6f4a';                       /* 院内泥地（覆盖墙顶亮色，显"中空"） */
    var ROOF = ['#b97a5c', '#95583f', '#6b3d2c'];
    var BANNER = '#d85a4a';
    var ww = baseW * 0.80, hw2 = baseW * 0.14;
    var f = isoBox(ctx, cx, cy, ww, hw2, WOOD, 'rgba(255,255,255,.18)');
    polyFill(ctx, f.top, COURT);                  /* 院落地面 */
    /* 四角角楼（矮塔 + 小坡顶） */
    [f.top[0], f.top[1], f.top[2], f.top[3]].forEach(function (p) {
      var tw2 = baseW * 0.10, th2 = baseW * 0.072;
      var tf = isoBox(ctx, p[0], p[1] + hw2 * 0.08, tw2, th2, WOOD, 'rgba(255,255,255,.20)');
      isoRoof(ctx, p[0], tf.ty, tw2 * 1.22, th2 * 0.72, ROOF);
    });
    /* 中央望楼（更高的塔 + 坡顶 + 旗） */
    var mw = baseW * 0.30, mh = baseW * 0.20;
    var fm = isoBox(ctx, cx, cy + hw2 * 0.08, mw, mh, WOOD, 'rgba(255,255,255,.20)');
    isoRoof(ctx, cx, fm.ty, mw * 1.22, mh * 0.60, ROOF);
    var topY = fm.ty - mh * 0.60;
    ctx.strokeStyle = 'rgba(40,30,20,.92)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, topY);
    ctx.lineTo(cx, topY - baseW * 0.16);
    ctx.stroke();
    polyFill(ctx, [[cx, topY - baseW * 0.16], [cx + baseW * 0.12, topY - baseW * 0.125],
      [cx, topY - baseW * 0.09]], BANNER);
  }

  /* ============================================================
   * v89.5（老板：「按建议进行」）：灵机之地 · 灵机旗
   * ------------------------------------------------------------
   * 野地之事已逐地概率化（v89.4），需要"一眼看到哪有荒野事"的地标。
   * 判定「灵机」= 事数 × 等级（GAME.jianghuSpotInfo，唯一出口）——
   * 达阈者在**等级角标右侧**悬一面青旗：
   *   · 只借角标右侧那一小片空当 —— 菱形格内其余空间已被 名带 / 角标 占满
   *     （上顶点被角标顶到、下半部是名带），这是格内唯一不撞已有元素的落点；
   *   · 青碧色在现有调色盘（土黄 / 绿族 / 水蓝 / 金）中没有同族 —— 一眼可辨；
   *   · ⛔ 零三角函数、零仿射变换（v50 全文件守卫：只用直线原语）。
   * ============================================================ */
  function drawJhPennant(ctx, bx, by) {
    var poleX = bx + 13.5, top = by - 8;         /* by = 角标中心行 */
    ctx.strokeStyle = 'rgba(24,58,50,.92)';      /* 旗杆：深青（衬任何地形） */
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(poleX, top);
    ctx.lineTo(poleX, by + 7);
    ctx.stroke();
    ctx.beginPath();                             /* 旗面：青碧三角，朝右迎风 */
    ctx.moveTo(poleX, top + 0.4);
    ctx.lineTo(poleX + 7.6, by - 3.6);
    ctx.lineTo(poleX, by + 0.4);
    ctx.closePath();
    ctx.fillStyle = 'rgba(126,226,198,.96)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(18,46,40,.85)';      /* 描边：暗青，压住地形杂色 */
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  /* ⛔ v90.80（老板「去除奇遇系统」）：奇缘星（drawWonderStar）随奇遇系统整条退役（悬星调用同步清）。 */

  /* ============================================================
   * 正方形俯视网格渲染（v20）
   *   每格画成正方形地块，地形装饰与城市/据点居中绘制
   * ============================================================ */
  /* ============================================================
   * 正方形俯视网格渲染（v20）
   *   · 画布 = span×cell 正方形，格子密铺、四角无留白
   *   · 格心 = (tx*cell + cell/2, ty*cell + cell/2)，拾取即 floor 换算
   *   · 暗色界面按规范用「亮度分层 + 发丝描边」表达层级，不用侧壁/投影
   * ============================================================ */
  /* ============================================================
   * 地图位图层（v40 · 需求 0-a）
   * ------------------------------------------------------------
   * 地图此前是 canvas **纯矢量**绘制（v30 的手绘地形/城市/据点），
   * 与城内建筑的 AI 位图风格不在一条线上。这里补一层位图：
   *   · 位图优先、矢量兜底（未就绪 / 素材缺失时自动回落，永不开天窗）
   *   · 只在地图渲染路径里惰性加载一次；**jsdom 等无 Image 环境直接跳过**
   *     （否则 `new Image()` 会让 smoke 整片崩掉）
   *   · 预缩放到 2× 最大格边长的离屏 canvas —— 地图每帧重绘，
   *     拿 512px 源图 drawImage 缩放几十次会明显掉帧
   *   · 素材已标准化为「内容占方画布 92%、居中」，所以绘制尺寸统一按格边长算
   * ============================================================ */
  var ART = {};
  var ART_KEYS = ['terrain_plain', 'terrain_caoyuan', 'terrain_zhaoze', 'terrain_lake',
    'terrain_forest', 'terrain_desert', 'terrain_hill',
    'fort', 'city_county', 'city_jun', 'city_zhou', 'city_capital'];
  /* v89.42：192 → 256 —— v85 自适应格距后 cell 最大 128（旧的"96 的 2 倍"口径过期）。
     地形贴图本身 256px：预缩放不再缩小它，采样窗（中心 45%）≈ 显示尺寸（104×52），
     整条链路只经一次 drawImage 重采样，像素风细节不再被二次缩放磨掉。 */
  var ART_MAX = 1024;   /* v90.4：贴图源提升到 1024（原图像素充足）—— 让一张大图铺满区域、少重复 */
  /* v90.7（老板）：「只在不同地形之间有融合过渡」——
     每格**四边各自**决定：邻居**同地形** → 该边不透明（与邻格无缝拼接）；
     邻居**不同地形**（或城市/地图外）→ 该边按**边长 1/4** 羽化，与邻格交叉淡入。 */
  var _TILE = null, _MASK = {};   /* 缓存：按边组合键存遮罩（最多 16 种） */
  function rectMask(F, cell, nS, eS, sS, wS) {
    if (typeof document === 'undefined') return null;
    var key = F + '|' + cell + '|' + (nS ? 1 : 0) + (eS ? 1 : 0) + (sS ? 1 : 0) + (wS ? 1 : 0);
    if (_MASK[key]) return _MASK[key];
    var m = document.createElement('canvas'); m.width = F; m.height = F;
    var mc = m.getContext('2d'), img = mc.createImageData(F, F);
    /* v157.63（老板：「视野范围渲染出杂色，要边界感，不要视野内增加渲染」）：
       原 fade = cell/3（约 1/3 边长的羽化带）→ 不同地形交界被柔化成半透渐变，
       底下透出土壤/邻格色 → 海岸线读成"蓝绿噪点互渗"的抖动带（即老板说的杂色）。
       收收到 cell/14（约 2px 干净切边）：交界从"柔化填充"变"清晰边界"，
       同地形边仍 opaque（无缝连片），只在不同地形之间留一道干净的边。 */
    var fade = Math.max(1, Math.round(cell / 14));
    for (var j = 0; j < F; j++) {
      for (var i = 0; i < F; i++) {
        var aL = wS ? 1 : (i + 0.5) / fade;
        var aR = eS ? 1 : (F - 0.5 - i) / fade;
        var aT = nS ? 1 : (j + 0.5) / fade;
        var aB = sS ? 1 : (F - 0.5 - j) / fade;
        var a = Math.min(aL, aR, aT, aB, 1); if (a < 0) a = 0;
        var ix = (j * F + i) * 4;
        img.data[ix] = 255; img.data[ix + 1] = 255; img.data[ix + 2] = 255;
        img.data[ix + 3] = Math.round(a * 255);
      }
    }
    mc.putImageData(img, 0, 0);
    _MASK[key] = m;
    return m;
  }
  var _artTried = false;
  function loadArt() {
    if (_artTried) return;
    _artTried = true;
    if (typeof Image === 'undefined' || typeof document === 'undefined') return;
    ART_KEYS.forEach(function (k) {
      var im = new Image();
      /* 用 addEventListener 而不是 `im.onload = fn` —— 后者会被 audit 的
         "函数定义"识别规则当成一个从没被引用的函数（误报）。 */
      im.addEventListener('load', function () {
        try {
          var c = document.createElement('canvas');
          c.width = ART_MAX; c.height = ART_MAX;
          c.getContext('2d').drawImage(im, 0, 0, ART_MAX, ART_MAX);
          ART[k] = c;
          GAME.map._artVer = (GAME.map._artVer || 0) + 1;
          /* 位图是异步到的 —— 主动重绘一次，否则要切走再切回才看得见 */
          if (GAME.ui && GAME.ui.view === 'map' && GAME.ui.renderMapCanvas) GAME.ui.renderMapCanvas();
        } catch (e) { /* 无 canvas 环境（测试桩）时忽略 */ }
      });
      im.addEventListener('error', function () { /* 缺素材 → 保持矢量兜底 */ });
      im.src = 'assets/icons/ui/ai_' + k + '.png';
    });
  }
  GAME.map.loadArt = loadArt;
  /* 已就绪的位图张数（e2e 用它验"素材真的加载上了"，而不是只看代码写了） */
  GAME.map.artCount = function () { return Object.keys(ART).length; };
  /* v90.2（老板）：「用超大写实图按地块边缘切割 → 同类地形连成片」——
     地形贴图改**世界坐标采样**（默认开）。设 false 退回旧的"每格整图铺贴"。 */
  GAME.map.showWorld = true;
  /* v90.50（老板）：**高度模式** —— 地形按高程 fbm 分层抬升、露出垂直崖壁（阶梯方块）。
     开：平涂色顶面 + 崖壁（不再逐格铺写实贴图）；关：退回 v89.226 的平铺贴图。 */
  GAME.map.useHeight = true;

  /* v89.42：逐格贴图镜像变体（0 原样 / 1 横镜像 / 2 竖镜像 / 3 双镜像）。
     确定性 hash —— 同一格每次渲染的变体固定（截图与回归可复现）；
     目的只是打破"同地形相邻格贴图一模一样"的墙纸感。
     ⚠️ 只用**轴对齐线性变换**（translate + scale(±1)），不引入旋转/仿射 ——
     理由同 blitArtRect 的注释：真仿射会把沙纹 / 水波这类方向性纹理拧歪。 */
  function texVariant(gx, gy) {
    /* v89.226（老板）：**限制逐格镜像** —— 直切的地形贴图有明确方向（光源/纹理朝向），
       逐格镜像会让同一地形每格朝向乱翻（"图在地图上会旋转"）。
       现固定返回 0（一律原样），保证朝向一致。
       若要恢复"打破墙纸感"，改回下面注释里的原 hash。 */
    return 0;
    /* 原实现：
    var h = Math.imul(gx, 0x27d4eb2d) ^ Math.imul(gy, 0x165667b1);
    h = Math.imul(h ^ (h >>> 15), 0x2545f491);
    return ((h ^ (h >>> 13)) >>> 4) & 3; */
  }

  /* 按**任意矩形**铺图（cover：只裁不缩，保持素材长宽比）。
     v50 菱形化后用法不变 —— 目标矩形改成"菱形的外接矩形"，外面再套一层
     菱形路径 clip（见渲染段的 ② 地形贴图）。
     ⚠️ **不要在这里加 rotate**：地形贴图是俯视素材，斜切会把沙纹、水波这类
        方向性纹理拧歪。（城市/据点已改为**绘图**呈现立体感，见 isoBox 一节。） */
  function blitArtRect(ctx, key, x, y, w, h) {
    var c = ART[key];
    if (!c) return false;
    /* v47：**cover（裁而不缩）**，不再直接拉伸。
       原来顶面高度 = cell − el，山地的顶面只有 66% 高 → 岩石纹理被纵向压扁 34%，
       看着就是"贴图没铺正"。cover 保持素材长宽比，只把多出来的部分裁掉；
       顶面越矮纵向裁得越多，顺带把 AI 生成图最外圈（最容易畸形的一圈）也裁了。 */
    var k = Math.max(w / c.width, h / c.height);
    var cw = w / k, ch = h / k;
    /* v89.226（老板）：源取用范围 45% → **100%**（全用整张素材）。
       老板裁的素材是"**只去白、全量保留**"的完整景物（如森林=草地上一丛松树），
       采样 45% 只取中心一块会切掉边缘景物；改成 100% 让整张素材铺进菱形，
       菱形四角的透明区被菱形 clip 自然切掉，景物完整不漏。 */
    var USE = 1.0;
    var maxSide = Math.min(c.width, c.height) * USE;
    if (cw > maxSide || ch > maxSide) {
      var k2 = Math.max(w / maxSide, h / maxSide);
      cw = w / k2; ch = h / k2;
    }
    ctx.drawImage(c, (c.width - cw) / 2, (c.height - ch) / 2, cw, ch, x, y, w, h);
    return true;
  }

  /* v90.8（老板）：「野外据点/名城图标再放大到边」——
     用位图图标（含透明底）按**底边居中**画，宽度极限到地块边（isoSpan 的 1.04 倍，
     左右几乎贴边）。返回是否画成功（false 时上层退回矢量绘制）。 */
  function drawMarkIcon(ctx, key, cx, baseY, w, h) {
    var c = ART[key];
    if (!c) return false;
    ctx.drawImage(c, 0, 0, c.width, c.height, cx - w / 2, baseY - h, w, h);
    return true;
  }

  GAME.map.render = function (canvas, opts) {
    opts = opts || {};
    var s = GAME.state;
    if (!s.map.cities) GAME.map.generate();
    /* v26（需求 4）：观察框由 12×12 改为 **12×8**（宽 12 格、高 8 格）——
       平板 1024×768 是可横可纵的屏，正方观察框上下留白太多、横向又不够看。
       spanX / spanY 分开后：画布不再是正方形，拾取、平移、边缘提示都要各用各的。
       opts.span 仍作为 spanX 的别名保留（旧调用与测试不必改）。 */
    var spanX = opts.spanX || opts.span || 12;
    var spanY = opts.spanY || 6;
    var cell = opts.cell || 44;
    /* v50：画布尺寸仍 = spanX×spanY 个"格距"（旧调用与测试不必改），
       但格子在屏幕上不再是 cell×cell 的方块，而是宽 cell、高 cell/2 的**菱形**。
       于是同一块画布能看到 spanX 个菱形宽、2×spanY 个菱形高 —— 密度感与
       正方形时代接近，但排布变成侧向菱形。 */
    var cvW = Math.round(spanX * cell);
    var cvH = Math.round(spanY * cell);
    if (canvas.width !== cvW) canvas.width = cvW;
    if (canvas.height !== cvH) canvas.height = cvH;
    var ctx = canvas.getContext('2d');
    loadArt();                      /* v40：位图惰性加载（幂等，测试环境自动跳过） */
    /* v50：vx / vy 的语义由"视口左上角格"改为**视野中心格** ——
       菱形网格在屏幕上是斜的，"左上角"不再是一个有意义的格。 */
    var vx = U.clamp(Math.round(opts.vx == null ? Math.floor(DATA.MAP_W / 2) : opts.vx),
      0, Math.max(0, DATA.MAP_W - 1));
    var vy = U.clamp(Math.round(opts.vy == null ? Math.floor(DATA.MAP_H / 2) : opts.vy),
      0, Math.max(0, DATA.MAP_H - 1));
    var ox = 0, oy = 0;
    /* ============================================================
     * v42（需求 2）：地块的「抬起高度」—— 每格拆成「顶面 + 侧壁(土色剖面)」两片。
     *   侧壁完全落在自己那一格的纵向范围内，逐行绘制不会互相遮挡，
     *   所以 pick / span / 画布比例一行都不用改。
     * ------------------------------------------------------------
     * v45（需求 1）：「野地稍微搞点 2.5D」→ 抬升改为**按地形分档**。
     *   原先七种地形一个厚度（cell×0.15），等于没有高低差，只像一层厚边框。
     *   现在：山最厚、林次之、泽/草居中、沙/丘薄、平地最薄
     *   （与"平地不放图形"一脉相承 —— 它就是整片的地基）。
     *   关键约束仍然成立：**侧壁只在格内**，所以 pick 的整除取格一字不改，
     *   也不会出现前后排互相遮挡。
     * ============================================================ */
    /* ⚠️ v50-a：抬升改**绝对像素**（不再按 cell 比例）。
       菱形密铺里本格的下尖角与南邻的上尖角**共点** —— 屏幕垂直方向本来就没有空隙，
       所以"地块厚度"能吃掉的只有**缝**。首版按 cell 比例给到 35px（山），
       侧壁直接盖住了北邻格的顶面（老板："地块都叠在一起了"）。
       现在分档压进缝里（1.2 ~ 5px），保留"山最厚、平地最薄"的语义。 */
    /* v90.50 · 高度系统（老板：地形要有高低错落，像我的世界，不要平铺贴图）——
       ① 高度场 = 生成时的**高程 fbm**（与地形分类同源），离散成 0~7 级台阶；
       ② 每级 = STEP 像素；渲染时按高度把顶面上移，相邻高度差露出**垂直崖壁**；
       ③ 高度按 seed 缓存（`s.map.heights`），不改存档、不改 pick 反投影。 */
    var HSTEP = Math.max(6, Math.round(cell * 0.30));   /* 每级高度的屏幕像素（随格距缩放） */
    var HMAX = 7;                           /* 最高级（2D 台阶数） */
    var _hcache = null, _hseed = null;
    function heightLevels() {
      var s2 = GAME.state, seed = (s2.map.seed || 1) | 0;
      if (_hcache && _hseed === seed) return _hcache;
      var w = DATA.MAP_W, h = DATA.MAP_H, lv = new Uint8Array(w * h);
      for (var yy = 0; yy < h; yy++) for (var xx = 0; xx < w; xx++) {
        /* 2D = 连续高度场的**量化台阶**（山≈4~7 · 平原≈1~2 · 水=0） */
        var l = Math.round(GAME.map.heightAt(xx, yy) * HMAX);
        if (l < 0) l = 0; else if (l > HMAX) l = HMAX;
        lv[yy * w + xx] = l;
      }
      _hcache = lv; _hseed = seed;
      return lv;
    }
    function levelOf(gx, gy) {
      if (gx < 0 || gy < 0 || gx >= DATA.MAP_W || gy >= DATA.MAP_H) return 0;
      return heightLevels()[gy * DATA.MAP_W + gx];
    }
    var ELEV_PX_MAX = HMAX * HSTEP;
    function elevFor(terrain, gx, gy) {
      if (gx == null) return HSTEP;           /* 无坐标的旧调用（画小树等）：给一级 */
      return levelOf(gx, gy) * HSTEP;
    }
    var ELEV = ELEV_PX_MAX;
    /* 地形纯色（按 3D 图调色板）—— 每个地形一个基色；同地形按**深度**渐变：
       边界淡（偏白）、中部浓（基色压深）→ "同类地形中部更浓郁" + 自然过渡。 */
    var H_FLAT = {
      plain: [150, 172, 120], caoyuan: [168, 186, 104], forest: [79, 127, 58],
      desert: [212, 186, 120], hill: [158, 146, 118], zhaoze: [104, 124, 100],
      lake: [70, 138, 176], city: [198, 162, 118]
    };
    var _hlen = [235, 233, 220];   /* 边界淡色 */
    var _hflat = {};
    function heightColorOf(depth, terrain) {
      var key = terrain + '|' + (depth > 8 ? 8 : depth);
      if (_hflat[key]) return _hflat[key];
      var b = H_FLAT[terrain] || H_FLAT.plain;
      var f = Math.min(1, depth / 7);                 /* 0=边界 → 1=深中部 */
      var r = 0, g = 0, bl = 0;
      [0, 1, 2].forEach(function (i) {
        var edge = b[i] + (_hlen[i] - b[i]) * 0.30;    /* 边界：提亮 */
        var mid = b[i] * 0.72;                         /* 中部：压深（浓郁）*/
        var v = edge + (mid - edge) * f;
        if (i === 0) r = v; else if (i === 1) g = v; else bl = v;
      });
      return (_hflat[key] = 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (bl | 0) + ')');
    }
    /* ============================================================
     * v90.6（老板）：「贴图不要旋转」——根因是**地图底子是等距菱形网格**，
     * 地块中心/边界斜着排，看着像整片被转了。改为**方格网**：
     *      x = ox + gx · cell,  y = oy + gy · cell
     * 每块地是轴对齐的 cell×cell 正方形。贴图轴对齐平铺 → 方向完全一致。
     * ============================================================ */
    var HW = cell / 2;              /* 半宽（正方格） */
    var HH = cell / 2;              /* 半高（正方格） */
    /* 视野中心格 (vx,vy) 落在画布正中 —— ox/oy 即"格 (0,0) 的格心"在屏幕上的位置 */
    ox = cvW / 2 - vx * cell;
    oy = cvH / 2 - vy * cell;
    GAME.map._view = { vx: vx, vy: vy, spanX: spanX, spanY: spanY, elev: ELEV,
      span: spanX, cell: cell, ox: ox, oy: oy, cvW: cvW, cvH: cvH,
      HW: HW, HH: HH, iso: false };

    ctx.clearRect(0, 0, cvW, cvH);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    /* 格心 —— **唯一的坐标出口**（方格网）。el = 本格抬升像素（顶面上移）。 */
    function gxy(gx, gy, el) {
      return { x: ox + gx * cell, y: oy + gy * cell - (el || 0) };
    }
    /* 屏幕 → 格坐标（浮点）。inverse 与 gxy 是一对，pick 与绘制范围共用。 */
    function invScreen(sx, sy) {
      return { i: (sx - ox) / cell, j: (sy - oy) / cell };
    }
    /* 顶面方框路径。k 为向外(+) / 向内(−) 的偏移量。 */
    function diaPath(gx, gy, el, k) {
      var c = gxy(gx, gy, el);
      k = k || 0;
      var hw = HW + k, hh = HH + k, cy = c.y;
      ctx.beginPath();
      ctx.moveTo(c.x - hw, cy - hh);
      ctx.lineTo(c.x + hw, cy - hh);
      ctx.lineTo(c.x + hw, cy + hh);
      ctx.lineTo(c.x - hw, cy + hh);
      ctx.closePath();
    }
    /* 顶面方框的外接矩形（= 方框本身） */
    function diaBox(gx, gy, el, k) {
      var c = gxy(gx, gy, el);
      k = k || 0;
      return { x: c.x - HW - k, y: c.y - HH - k, w: cell + k * 2, h: cell + k * 2,
        cx: c.x, cy: c.y };
    }
    /* 侧壁：**顶面下方那两条边（左下 / 右下）向下平移 el** 得到的两个平行四边形。
       光源取左上方 → 左面受光稍亮、右面背光稍暗。
       ⚠️ 最低点 y = cy + HH − IN/2 + el，只要 el ≤ IN 就仍在"缝"以内，
       不会碰到南邻格的顶面（其上尖角在 cy + HH + IN/2）。 */
    /* 侧壁：顶面方框向下挤出 el 像素 → 可见的左/右两个平行四边形。
       顶面已上移 el，故壁从顶面下边 (cy+HH) 一直画到地表 (cy+HH+el)。 */
    function sideSides(gx, gy, el) {
      if (!el) return null;
      var c = gxy(gx, gy, el);
      var hw = HW, top = c.y + HH, bot = top + el;
      return {
        left: [[c.x - hw, top], [c.x, top], [c.x, bot], [c.x - hw, bot]],
        right: [[c.x, top], [c.x + hw, top], [c.x + hw, bot], [c.x, bot]],
      };
    }
    function polyPath(pts) {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (var q = 1; q < pts.length; q++) ctx.lineTo(pts[q][0], pts[q][1]);
      ctx.closePath();
    }
    /* ============================================================
     * v50：每格的立体构造（菱形版）
     * ------------------------------------------------------------
     *   基底 = 菱形整块铺该地形的土色（缝里露的是**邻格的土色**，不是深色空洞）
     *   侧壁 = 菱形向下挤出 el 后的两个面（左下 / 右下），左面受光稍亮、右面背光稍暗
     *   顶面 = 菱形顶面，铺地形贴图
     *   顶棱 = 顶面上方那两条棱（左上 / 右上）加受光高光，抬得越高越亮
     * 全部几何由 gxy / diaPath / diaBox / sideSides 派生 —— 别处不许再写裸算式。
     * ============================================================ */
    var TG = TILE_GAP;
    /* ============================================================
     * v50-a 修正（老板：「地块都叠在一起了」）
     * ------------------------------------------------------------
     * 几何事实：菱形密铺里，格 A 的下尖角 (cx, cy+HH) 与南邻格的上尖角**是同一个点**，
     * 而 A 的侧壁顶点 (cx−HW, cy−el) 所在的那条竖线 x = cx−HW，正好是北邻格
     * B(gx−1,gy) 的中心 x —— B 在该处的 y 范围是 [cy−2·HH, cy]。
     * 所以只要 el < 2·HH，A 的侧壁就**必然落在 B 的菱形内部**：这不是参数没调好，
     * 而是"给菱形地块加厚度"这件事本身就会侵入邻居。
     * ✅ 结论：顶面**固定在格心**（不上浮），侧壁厚度必须 ≤ 缝宽。
     * ============================================================ */
    var IN = (GAME.map.showWorld !== false) ? 0 : 5;      /* 世界采样：无缝（同地形连片）；旧模式保留 5 */
    /* 顶面中心 y / 顶面下顶点 y —— 图标与文字的定位口，同样由菱形几何派生 */
    /* 顶面中心 y / 顶面下尖角 y。
       ⚠️ 两者都**不再随 el 变化** —— 顶面固定在格心（见上面 IN 的几何说明：
       菱形密铺里本格下尖角与南邻上尖角共点，垂直方向没有空间可让）。
       el 参数保留是为了不动调用点，它只影响侧壁厚度。 */
    function topCY(gx, gy, el) { return gxy(gx, gy, el).y; }
    function topBottom(gx, gy, el) { return gxy(gx, gy, el).y + HH - IN * 0.5; }
    /* 顶面**上/左边**受光高光 + **下边** AO 内阴影（方格版）。必须画在贴图之后。 */
    function edgeOf(gx, gy, el, at) {
      var c = gxy(gx, gy), hw = HW - IN, hh = HH - IN;
      var T = at ? at(gx, gy) : null;
      var bN = !T || (at(gx, gy - 1) !== T);   /* 上边（北邻） */
      var bW = !T || (at(gx - 1, gy) !== T);   /* 左边（西邻） */
      var bS = !T || (at(gx, gy + 1) !== T);   /* 下边（南邻） */
      if (bN || bW) {
        ctx.strokeStyle = 'rgba(255,255,255,0.16)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        if (bN) { ctx.moveTo(c.x - hw, c.y - hh + 0.5); ctx.lineTo(c.x + hw, c.y - hh + 0.5); }
        if (bW) { ctx.moveTo(c.x - hw + 0.5, c.y - hh); ctx.lineTo(c.x - hw + 0.5, c.y + hh); }
        ctx.stroke();
      }
      /* 下边 AO 内阴影（厚度感）：与南邻不同地形处才压暗 */
      if (bS) {
        var sh = ctx.createLinearGradient(0, c.y + hh * 0.4, 0, c.y + hh);
        sh.addColorStop(0, 'rgba(12,14,8,0)');
        sh.addColorStop(1, 'rgba(12,14,8,.30)');
        ctx.save();
        diaPath(gx, gy, el, -IN);
        ctx.clip();
        ctx.fillStyle = sh;
        ctx.fillRect(c.x - hw, c.y + hh * 0.4 - 1, hw * 2, hh * 0.6 + 2);
        ctx.restore();
      }
    }
    /* 暗土色：把地形色压暗，当「泥土剖面」用 */
    /* 土色：把地形色压暗当「土层」用。k 分三档（v49 减少格子感引入）：
       基底 0.62（铺满整格，缝里露的就是它）> 侧壁上端 0.62 → 下端 0.34（厚度阴影）。 */
    function soilOf(tint, k) {
      k = k == null ? 0.44 : k;
      function mul(hex, kk) {
        return 'rgb(' + Math.round(parseInt(hex.substr(1, 2), 16) * kk) + ','
          + Math.round(parseInt(hex.substr(3, 2), 16) * kk) + ','
          + Math.round(parseInt(hex.substr(5, 2), 16) * kk) + ')';
      }
      return mul(tint[1], k);
    }

    /* ---- ① 地块层（v50：菱形等距） ----
       v30 的草皮纹理垫底在 2.5D 下要撤：那时靠纹理区分相邻格，
       现在靠"菱形之间的土色缝 + 侧壁厚度"区分；再铺草皮会把边界染回一片绿。 */
    ctx.fillStyle = '#57503e';
    ctx.fillRect(0, 0, cvW, cvH);

    /* 可视格范围：把画布四角反投影回格坐标。菱形网格在屏幕上是斜的，
       所以可见范围不是矩形 —— 取四角包络再向外放 2 格余量，最后裁到地图内。 */
    var CORN = [invScreen(0, 0), invScreen(cvW, 0), invScreen(0, cvH), invScreen(cvW, cvH)];
    var gx0 = Math.max(0, Math.floor(Math.min(CORN[0].i, CORN[1].i, CORN[2].i, CORN[3].i)) - 2);
    var gx1 = Math.min(DATA.MAP_W - 1, Math.ceil(Math.max(CORN[0].i, CORN[1].i, CORN[2].i, CORN[3].i)) + 2);
    var gy0 = Math.max(0, Math.floor(Math.min(CORN[0].j, CORN[1].j, CORN[2].j, CORN[3].j)) - 2);
    var gy1 = Math.min(DATA.MAP_H - 1, Math.ceil(Math.max(CORN[0].j, CORN[1].j, CORN[2].j, CORN[3].j)) + 2);

    /* 先收集本次要画的格，按 (gx+gy) 升序 —— 等距投影里"屏幕纵深"就是 gx+gy，
       必须按它排序绘制：这样后面的格才会正确盖住前面格的侧壁。
       （正方形时代只是按行扫，不需要排序；这是菱形带来的第一个结构性变化。） */
    var drawList = [];
    for (var gy2 = gy0; gy2 <= gy1; gy2++) {
      for (var gx2 = gx0; gx2 <= gx1; gx2++) {
        var c0 = gxy(gx2, gy2);
        /* 屏幕包围盒外再放一格余量（菱形的四个尖角会伸出格心 ±HW/±HH） */
        if (c0.x < -cell || c0.x > cvW + cell || c0.y < -cell || c0.y > cvH + cell) continue;
        var _wt = GAME.map.waterAt ? GAME.map.waterAt(gx2, gy2) : null;
        drawList.push({ gx: gx2, gy: gy2,
          terrain: _wt ? 'lake' : (GAME.map.terrainAt(gx2, gy2) || 'plain'), water: _wt });
      }
    }
    drawList.sort(function (a, b) { return (a.gx + a.gy) - (b.gx + b.gy); });

    drawList.forEach(function (d) {
      var tint = d.water
        ? (d.water.kind === 'river' ? '#4c8cc8' : '#3a78b8')
        : (TERRAIN_TINT[d.terrain] || TERRAIN_TINT.plain);
      var el = d.water ? 0 : elevFor(d.terrain, d.gx, d.gy);
      var c = gxy(d.gx, d.gy, el);
      d.el = el; d.c = c; d.tint = tint;
      /* ① 基底：整块菱形铺该地形的土色（v49 减少格子感）—— 缝里露的是**邻格土色**，
         而不是画布底那个深色空洞，地形读起来才连续。 */
      ctx.fillStyle = soilOf(tint, 0.70);
      diaPath(d.gx, d.gy, 0, 0);
      ctx.fill();
      /* ② 侧壁：顶面方框向下挤出 el → 左面受光稍亮、右面背光稍暗，
         崖壁整体比顶面暗一档 → 高低错落一眼可读。 */
      if (el > 0.4) {
        var ss = sideSides(d.gx, d.gy, el);
        if (ss) ['left', 'right'].forEach(function (which) {
          var kTop = which === 'left' ? 0.50 : 0.34;
          var kBot = which === 'left' ? 0.26 : 0.12;
          var g3 = ctx.createLinearGradient(0, c.y + HH, 0, c.y + HH + el);
          g3.addColorStop(0, soilOf(tint, kTop));
          g3.addColorStop(1, soilOf(tint, kBot));
          polyPath(ss[which]);
          ctx.fillStyle = g3;
          ctx.fill();
        });
      }
      /* ③ 顶面：**地形纯色方块**（按地形取色，实心、无过渡、无光照） */
      diaPath(d.gx, d.gy, el, -IN);
      ctx.fillStyle = heightColorOf(levelOf(d.gx, d.gy), d.terrain);
      ctx.fill();
    });

    /* ---- ② 地形/城市贴图（铺满菱形顶面） ----
       v89.43：城市纳入同一管线 —— tier 由城对象决定（cityArtKeyAt），
       素材缺席时退回矢量立体城（marks 段画），永不开天窗。
       城市**不参与**逐格镜像：建筑有朝向，镜像会左右反。 */
    drawList.forEach(function (d) {
      var isCity = d.terrain === 'city';
      /* v90.8：城市不再把建筑位图当**地面院落**铺（新图是建筑立绘）——
         地形底色照铺，建筑图标在 marks 段按位图画（放大到边）。 */
      if (isCity) return;
      /* v90.50 高度模式：地形层改由 ① 底层块的「平涂色顶面 + 崖壁」呈现，
         不再逐格铺写实贴图（老板：「拿各种地形图片贴图，不好看不自然」）。 */
      if (GAME.map.useHeight) return;
      var aKey = 'terrain_' + d.terrain;
      if (!aKey) return;
      /* v90.2（老板）：「用超大写实图按地块边缘切割 → 同类地形连成片」——
         非城市地形走**世界坐标采样**：把贴图平铺在整张地图上，每个菱形只取它
         对应的那一小块（斜切 45° + 纵向压扁 = 等距地面投影）。相邻同地形格取到
         贴图上相邻的区域 → 自然连成山脉 / 森林 / 湖泊；不同地形在边界处硬切。
         WSC 越大，单个地形特征覆盖越多格（越像"一大片"）。
         旧路径（每格整图铺贴，见下方）保留为兜底 —— 关掉 GAME.map.showWorld 即退回。 */
      if (!isCity && ART[aKey] && GAME.map.showWorld !== false) {
        /* v90.6（老板选 B）：「贴图不旋转、不按菱形边裁；交界按边长 1/4 交融」——
           每格画成**轴对齐 cell×cell 方块**（不裁菱形、不做斜切），
           贴图原方向等比放大铺满；边缘按**边长 1/3**（v90.10 老板）的带宽羽化，与邻格交叉淡入。 */
        var Wt = 20;                            /* 一张贴图覆盖的格数（等比）：4 倍 */
        var tex = ART[aKey].width || 1024;
        var sc = Wt * cell / tex;               /* 等比放大（屏幕 px / 贴图 px） */
        var fade = cell / 3;                    /* 交界过渡带宽 = 边长 1/3（v90.10 老板，原 1/4） */
        var F = Math.round(cell + 2 * fade);
        var cf = gxy(d.gx, d.gy);
        var fx = Math.round(cf.x - F / 2), fy = Math.round(cf.y - F / 2);
        var T = _TILE;
        if (!T) { T = document.createElement('canvas'); _TILE = T; }
        if (T.width < F || T.height < F) {
          T.width = Math.max(T.width, F); T.height = Math.max(T.height, F);
        }
        var tctx = T.getContext('2d');
        tctx.setTransform(1, 0, 0, 1, 0, 0);
        tctx.clearRect(0, 0, F, F);
        /* 世界坐标：锚定地图原点（所有格共用）；本格窗口把 (ox,oy) 映到 tile 的 (ox−fx,oy−fy) */
        tctx.setTransform(sc, 0, 0, sc, ox - fx, oy - fy);
        var pat = tctx.createPattern(ART[aKey], 'repeat');
        if (pat) {
          var u0 = (0 - (ox - fx)) / sc, v0 = (0 - (oy - fy)) / sc;
          var u1 = (F - (ox - fx)) / sc, v1 = (F - (oy - fy)) / sc;
          tctx.fillStyle = pat;
          tctx.fillRect(u0, v0, u1 - u0, v1 - v0);
          /* v90.7：四边各自决定 —— 邻居**同地形** → 该边不透明（无缝拼接）；
             邻居不同地形 / 城市 / 地图外 → 该边按边长 1/4 羽化（只在不同地形之间过渡）。 */
          var _tt = GAME.map.tile, _ter = d.terrain;
          function _same(dx, dy) { var t = _tt(d.gx + dx, d.gy + dy); return !!(t && t.terrain === _ter); }
          var mask = rectMask(F, cell, _same(0, -1), _same(1, 0), _same(0, 1), _same(-1, 0));
          if (mask) {
            tctx.setTransform(1, 0, 0, 1, 0, 0);
            tctx.globalCompositeOperation = 'destination-in';
            tctx.drawImage(mask, 0, 0);
            tctx.globalCompositeOperation = 'source-over';
          }
          ctx.drawImage(T, 0, 0, F, F, fx, fy, F, F);
        }
        return;
      }
      var ab = diaBox(d.gx, d.gy, d.el, IN);
      if (ART[aKey]) {
        ctx.save();
        diaPath(d.gx, d.gy, d.el, -IN);        /* 按菱形路径裁切 */
        ctx.clip();
        /* v50：贴图**正交铺贴**到菱形的外接矩形上，不做斜切变形 ——
           地表材质本来就是俯视素材，铺到菱形上"纵向压扁 2:1"正是等距视角应有的观感；
           若改成旋转 45° 的真仿射映射，沙纹 / 水波这类**方向性纹理会被拧歪**，
           静态材质（草地/石砾）看不出差别，方向性材质一眼就假。 */
        /* v89.42：逐格镜像变体 —— 在 clip 之内做轴对齐镜像（clip 区域在 clip() 时刻
           已定格于设备空间，之后的 transform 不影响裁剪形状）。 */
        var tv = isCity ? 0 : texVariant(d.gx, d.gy);
        if (tv & 1) { ctx.translate(2 * ab.x + ab.w, 0); ctx.scale(-1, 1); }
        if (tv & 2) { ctx.translate(0, 2 * ab.y + ab.h); ctx.scale(1, -1); }
        blitArtRect(ctx, aKey, ab.x, ab.y, ab.w, ab.h);
        ctx.restore();
        return;
      }
      if (isCity || d.terrain === 'plain') return;
      /* 位图缺席时才走矢量兜底（立着的小树/山，尺寸按菱形外接框收） */
      var S = Math.min(cell * 0.72, ab.h * 1.7);
      ctx.save();
      drawTerrainArt(ctx, d.terrain, d.c.x - S / 2, topCY(d.gx, d.gy, d.el) - S * 0.58, S);
      ctx.restore();
    });

    /* ---- ②b 顶棱高光 + 顶面描边（必须在贴图之后 —— 贴图会盖掉它们） ---- */
    /* v90.2：世界采样下，同地形**内部不描边**（否则每格一圈线，连片感被切碎），
       只在**地形交界**（本条格与邻格不同地形）和地图外缘画分界。 */
    var _tMap = {};
    drawList.forEach(function (d) { _tMap[d.gx + ',' + d.gy] = d.terrain; });
    function _terrAt(gx, gy) { return _tMap[gx + ',' + gy] || null; }
    /* v157.63：世界采样模式重新启用 edgeOf 边界描边（只在地形类型不同处画，不每格画线，
       不会重现 v90.5「X 格纹」），与上方 rectMask 收掉的羽化噪声配套：交界变清晰边界。 */
    drawList.forEach(function (d) {
      if (d.terrain !== 'city') edgeOf(d.gx, d.gy, d.el, _terrAt);
    });

    /* v90.7（老板）：「地块线条可以有，隐约一点」—— 方格网铺一层**极淡的格线**，
       同地形之间也画（只作隐约的网格暗示，不抢地形）。 */
    if (GAME.map.showWorld !== false) {
      ctx.save();
      ctx.strokeStyle = 'rgba(28,22,12,.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (var _ix = gx0; _ix <= gx1 + 1; _ix++) {
        var _xx = Math.round(ox + _ix * cell) + 0.5;
        ctx.moveTo(_xx, oy + gy0 * cell); ctx.lineTo(_xx, oy + (gy1 + 1) * cell);
      }
      for (var _iy = gy0; _iy <= gy1 + 1; _iy++) {
        var _yy = Math.round(oy + _iy * cell) + 0.5;
        ctx.moveTo(ox + gx0 * cell, _yy); ctx.lineTo(ox + (gx1 + 1) * cell, _yy);
      }
      ctx.stroke();
      ctx.restore();
    }

    /* ============================================================
     * v41（需求 5）：野地信息层
     * ------------------------------------------------------------
     * 老板要求：
     *   ① 不要显示"粮 / 石"这类**资源归属**标识（那是换算结果，不是地方名）
     *   ② 在图标中显示**名称**（如"湖泊"）
     *   ③ 图标右上显示**等级**
     * 所以：撤掉左上角的资源小方块，改中部名称 + 右上等级角标。
     * 名称压在图标上，所以加一层底部渐隐底衬，保证在任何地形上都读得清。
     * ============================================================ */
    /* v89.52：建筑（城市）名称 + 等级标注。
       v89.67（老板：「名城的名称永不消失（左下角名称菜单不影响名城的显示，不然地图上看不见了）」）
       —— 于是判定顺序**倒过来**：城市先画、且**不看开关**；开关只留给野地与据点。
       理由：城市名是地图的骨架（哪座是哪座全靠它），关掉=地图失去可读性；
       而野地/据点是密集的"背景信息"，才是真正需要一键收起来的东西。 */
    function drawCityLabel(d) {
      var ci = GAME.sphere ? GAME.sphere.ciOfXY(d.gx, d.gy) : -1;
      var city = GAME.map.ownCityAt(ci) || GAME.map.npcAt(ci);
      if (!city) return;
      var nm = city.name || '城';
      /* v89.70：**自带对齐设置**，不依赖环境遗留状态 ——
         城市名现在画在整张图的最后一趟（见下方 ⑨b），中途任何一趟改了
         textAlign/textBaseline，名字就会偏到格子外（看着像"没画"）。 */
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      var ly = topBottom(d.gx, d.gy, d.el) - 10;
      var w = nm.length * 12 + 16, h = 15;
      var lg = ctx.createLinearGradient(d.c.x - w / 2, 0, d.c.x + w / 2, 0);
      lg.addColorStop(0, 'rgba(40,28,8,.10)');
      lg.addColorStop(.22, 'rgba(40,28,8,.66)');
      lg.addColorStop(.78, 'rgba(40,28,8,.66)');
      lg.addColorStop(1, 'rgba(40,28,8,.10)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(d.c.x - w / 2, ly - h / 2, w, h, 7);
      else ctx.rect(d.c.x - w / 2, ly - h / 2, w, h);
      ctx.fill();
      ctx.font = 'bold 12px sans-serif';
      ctx.fillStyle = '#ffe9b0';
      ctx.fillText(nm, d.c.x, ly + 0.5);
      /* 等级角标：菱形上半部居中（建筑=金底，野地=暗绿底，一眼区分）
         v89.79（老板「城等级不是跟随政务厅等级吗」）：改读**唯一出口** `GAME.cityLvOf` ——
         城等级 = 政务厅等级 = 建筑等级（聚落 12 / 重镇 16 / 首府 20 / 旧都 24）。
         历史：v89.70 读档位满配、v89.74 改回 `city.level`（当时它是 1~10 的分布），
         两轮反复都因为"同一个数字被当成两件事"。现在只有**一个**城等级口径。 */
      var lv = GAME.cityLvOf(city);
      var bx = d.c.x, by = d.c.y - HH * 0.36;
      ctx.fillStyle = 'rgba(120,90,24,.92)';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(bx - 10, by - 7, 21, 15, 4);
      else ctx.rect(bx - 10, by - 7, 21, 15);
      ctx.fill();
      ctx.strokeStyle = 'rgba(232,206,136,.7)';
      ctx.lineWidth = 1; ctx.stroke();
      ctx.font = 'bold 10px sans-serif';
      ctx.fillStyle = '#ffe9b0';
      ctx.fillText(String(lv), bx, by + 0.5);
    }
    /* v89.52：整层受 showLabels 开关控制（底部「🏷 名称」按钮一键切换）
       v89.67：**城市例外** —— 城市标注不受开关控制（老板：名城的名称永不消失）。
       顺序很关键：先判城市并 return，之后才轮到 `if (!SHOW_LB) return;`。
       反过来写（先判开关）就会把城市一起收掉 —— 那正是这次要修的病。 */
    var SHOW_LB = opts.showLabels !== false;
    drawList.forEach(function (d) {
      /* ① 城市：**不在这一趟画** —— 它走最后的专属一趟（见下方 ⑨b），
         这样它在结构上不可能被任何图层盖住 */
      if (d.terrain === 'city') return;
      /* ② 野地：受「🏷 名称」开关控制 */
      if (!SHOW_LB) return;
      if (!WILD_TERRAINS[d.terrain]) return;
      /* 走唯一取值口（terrainName）—— 别在绘制里再读一遍表，
         否则换名规则时地图与别处会不一致 */
      var nm = GAME.map.terrainName(d.terrain);
      if (!nm) return;
      /* v90.8（老板）：「野外地块名称位于该地块正中间，一行为等级，下一行为名称」——
         居中两行：上行等级、下行名称。 */
      var cx = d.c.x, cy = d.c.y;
      var lv = GAME.map.wildLevelNow(d.gx, d.gy);
      /* 上行：等级 */
      if (lv >= 0) {
        var lvTxt = String(lv);
        ctx.font = 'bold 11px sans-serif';
        var lw = 18, lh = 15;
        ctx.fillStyle = lv >= 9 ? 'rgba(150,40,28,.92)' : 'rgba(28,36,20,.84)';
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(cx - lw / 2, cy - 20, lw, lh, 4);
        else ctx.rect(cx - lw / 2, cy - 20, lw, lh);
        ctx.fill();
        ctx.strokeStyle = lv >= 9 ? 'rgba(255,214,160,.9)' : 'rgba(232,220,170,.65)';
        ctx.lineWidth = 1; ctx.stroke();
        ctx.fillStyle = lv >= 9 ? '#ffd9c8' : '#f0e6bf';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(lvTxt, cx, cy - 12.5);
        if (GAME.jianghuWildMounted) {
          var jhM5 = GAME.jianghuSpotInfo((GAME.sphere.ciOfXY) ? GAME.sphere.ciOfXY(d.gx, d.gy) : -1);
          if (jhM5 && jhM5.mark) drawJhPennant(ctx, cx, cy - 12);
        }
      }
      /* 下行：名称（居中，带底衬） */
      var w = nm.length * 11 + 14, h = 15;
      var lg = ctx.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0);
      lg.addColorStop(0, 'rgba(18,24,14,.10)');
      lg.addColorStop(.22, 'rgba(18,24,14,.66)');
      lg.addColorStop(.78, 'rgba(18,24,14,.66)');
      lg.addColorStop(1, 'rgba(18,24,14,.10)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(cx - w / 2, cy + 4, w, h, 7);
      else ctx.rect(cx - w / 2, cy + 4, w, h);
      ctx.fill();
      ctx.font = 'bold 12px sans-serif';
      ctx.fillStyle = '#f3f6ea';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(nm, cx, cy + 12);
    });

    /* 取某格地形（供 at() 换算抬升量） */
    function terrainAt(gx, gy) { return GAME.map.terrainAt(gx, gy) || 'plain'; }
    /* 依次把「格号 / 格心 / 本格抬升量」交给回调。
       菱形版比正方形版**多给一个格号** —— 因为菱形路径由 (gx,gy) 决定，
       只给格心是画不出形状的（这也是斜投影最容易出错的地方：格心对了、形状还错着）。
       视口裁剪改成"格心是否落在画布内"（菱形视野不是矩形，旧的矩形判断会漏掉边角）。 */
    function at(gx, gy, fn) {
      if (gx < 0 || gy < 0 || gx >= DATA.MAP_W || gy >= DATA.MAP_H) return false;
      var c = gxy(gx, gy);
      if (c.x < -cell || c.x > cvW + cell || c.y < -cell || c.y > cvH + cell) return false;
      fn(gx, gy, c, elevFor(terrainAt(gx, gy), gx, gy));
      return true;
    }

    /* ---- ④a 己方前哨：辐射范围（v89.194 圆 → v89.196 地块边界折线 · 静态） ----
       老板原话（v89.196 6）：「不要（旋转扫描线），有点晃眼，静态圈就行，已涉及到
       最远的地块格子边界为边界（因此外周不是圆弧，而是地块的边界折线）」。
       几何：覆盖格集合（欧氏判定，与 GAME.fortAuraAt 同源）的**外轮廓** ——
       GAME.map.fortRingOf(R) 唯一出口（段按 R 缓存）；等距投影下每条格边都是
       菱形斜线 → 外周为锯齿折线。静态：无相位/无动画；填充极淡（不遮地块）。 */
    (function () {
      if (!ctx) return;                              /* 能力判据（桩环境无 canvas 2d） */
      var fs196 = (GAME.fortsOf ? GAME.fortsOf() : null) || {};
      for (var k196 in fs196) {
        var f196 = fs196[k196];
        if (!f196 || !f196.cityId) continue;         /* 只画**己方前哨**（老板口径） */
        if (f196.x < gx0 - 16 || f196.x > gx1 + 16 || f196.y < gy0 - 16 || f196.y > gy1 + 16) continue;
        var R196 = GAME.fortRadiusOf(f196) || 0;
        if (!(R196 > 0)) continue;
        var ring196 = GAME.map.fortRingOf(R196);
        ctx.save();
        /* ① 填充：轮廓环（极淡，地块纹理透得出来） */
        if (ring196.ring && ring196.ring.length >= 3) {
          ctx.beginPath();
          ring196.ring.forEach(function (pt, i2) {
            var sc = gxy(f196.x + pt[0], f196.y + pt[1]);
            if (i2) ctx.lineTo(sc.x, sc.y); else ctx.moveTo(sc.x, sc.y);
          });
          ctx.closePath();
          ctx.fillStyle = 'rgba(140,220,170,.055)';
          ctx.fill();
        }
        /* ② 描边：全部边界段（静态 · 边缘相对清晰） */
        ctx.beginPath();
        ring196.segs.forEach(function (sg) {
          var a2 = gxy(f196.x + sg[0], f196.y + sg[1]);
          var b2 = gxy(f196.x + sg[2], f196.y + sg[3]);
          ctx.moveTo(a2.x, a2.y);
          ctx.lineTo(b2.x, b2.y);
        });
        ctx.strokeStyle = 'rgba(168,235,188,.55)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.restore();
      }
    })();

    /* ---- ④ 已占野地：金色菱形框（描在**顶面**上，不框到侧壁） ---- */
    (s.wilds || []).forEach(function (w) {
      at(w.x, w.y, function (gx, gy, c, el) {
        ctx.strokeStyle = '#ffe9b0';
        ctx.lineWidth = 2.5;
        diaPath(gx, gy, el, 0);
        ctx.stroke();
        /* v41（需求 5）：等级已统一到格内角标，这里不再重复一份 "Lv n" */
        /* ============================================================
         * v89.137（老板 1①）：**采集"在采"状态在大地图可见** ——
         * 有采集队的地块在菱形顶面北缘画一枚**绿色圆点**（白描边，外圈微光），
         * 不点进野地就能一眼看出哪几块在开采。
         * 画在框之后 = 永远压在最上层（同名教训：§46.1 图层序）。
         * ============================================================ */
        if (GAME.gatherAt && GAME.gatherAt(w.ci)) {
          var _bx = diaBox(gx, gy, el, 0);
          var _px = c.x, _py = c.y - _bx.h * 0.46;
          dot(ctx, _px, _py, 5.2, 'rgba(58,208,122,.30)');
          dot(ctx, _px, _py, 3.4, '#3ad07a');
          ctx.strokeStyle = 'rgba(255,255,255,.85)';
          ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.arc(_px, _py, 3.4, 0, Math.PI * 2); ctx.stroke();
        }
      });
    });

    /* ---- ⑤⑥⑦ 据点 / NPC 城 / 玩家城 ----
       菱形版必须先把三者**合并、按纵深 (x+y) 排序**再画：
       斜投影里北边的物件要能被南边的物件盖住，而三种物件原本各走各的循环、
       顺序由数据决定 —— 南北相邻时会出现"南边的城被北边的城穿透"。
       分两遍：先画图标（受纵深遮挡），再画名带与角标（永远在最上层，保证可读）。 */
    var marks = [];
    GAME.map.fortsInView().forEach(function (f) {
      marks.push({ gx: f.x, gy: f.y, kind: 'fort', o: f });
    });
    (s.map.cities || []).forEach(function (cy2) {
      marks.push({ gx: cy2.x, gy: cy2.y, kind: 'npc', o: cy2 });
    });
    (s.cities || []).forEach(function (cy3) {
      marks.push({ gx: cy3.x, gy: cy3.y, kind: 'own', o: cy3 });
    });
    marks.sort(function (a, b) { return (a.gx + a.gy) - (b.gx + b.gy); });

    /* 图标：以**菱形中心**为基准。图标本身不旋转（等距游戏里建筑都是正交绘制的），
       高度按菱形外接框的 1.7 倍 —— 高于地块是正常的，那正是"立体"的来源。 */
    marks.forEach(function (m) {
      at(m.gx, m.gy, function (gx, gy, c, el) {
        var tcy = topCY(gx, gy, el);
        var ah = diaBox(gx, gy, el, 0).h;
        var isoSpan = (cell - IN * 2) * 1.04;   /* v90.8：图标极限到边（原 0.97 收着） */
        if (m.kind === 'fort') {
          /* v90.8：野外据点优先用**位图图标**（放大到边、底边居中）；
             素材缺席才退回矢量木寨。 */
          if (drawMarkIcon(ctx, 'fort', c.x, tcy + HH * 0.72, isoSpan, isoSpan)) return;
          drawFortArt(ctx, c.x, tcy + HH * 0.16, isoSpan * 0.74);
          return;
        }
        var o = m.o;
        var own = m.kind === 'own';
        var isCap = !own && o.type === 'capital', isZhou = !own && o.type === 'zhou';
        var isJun = !own && o.type === 'jun';
        /* v90.8：名城优先用**位图图标**（按档位放大到边）；素材缺席才退回矢量立体城。 */
        var tier = isCap ? 'capital' : isZhou ? 'zhou' : isJun ? 'jun' : 'county';
        if (drawMarkIcon(ctx, 'city_' + tier, c.x, tcy + HH * 0.72, isoSpan, isoSpan)) {
          if (own) {
            var fy2 = tcy - HH * 0.98;      /* 玩家城绿旗立到图标顶 */
            ctx.strokeStyle = '#f0f4e8'; ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.moveTo(c.x, fy2); ctx.lineTo(c.x, fy2 - isoSpan * 0.24); ctx.stroke();
            polyFill(ctx, [[c.x, fy2 - isoSpan * 0.24], [c.x + isoSpan * 0.095, fy2 - isoSpan * 0.195],
              [c.x, fy2 - isoSpan * 0.15]], '#7bc96f');
          }
          return;
        }
        var bw = isoSpan * (isCap ? 0.72 : isZhou ? 0.68 : isJun ? 0.62 : 0.56);
        ctx.save();
        drawCityArt(ctx, c.x, tcy + HH * 0.18, bw,
          own ? { player: true } : { cap: isCap, zhou: isZhou, jun: isJun });
        ctx.restore();
        if (own) {
          /* 玩家城绿旗（"这是你的城"识别记号，立在城楼顶上） */
          var fy = tcy - HH * 0.60;
          ctx.strokeStyle = '#f0f4e8';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(c.x, fy);
          ctx.lineTo(c.x, fy - isoSpan * 0.24);
          ctx.stroke();
          polyFill(ctx, [[c.x, fy - isoSpan * 0.24], [c.x + isoSpan * 0.095, fy - isoSpan * 0.195],
            [c.x, fy - isoSpan * 0.15]], '#7bc96f');
        }
      });
    });

    /* 名带 + 玩家城绿框 + 据点等级：统一放最上层（不随纵深被邻格盖住） */
    marks.forEach(function (m) {
      at(m.gx, m.gy, function (gx, gy, c, el) {
        var tcy = topCY(gx, gy, el), tb = topBottom(gx, gy, el);
        if (m.kind === 'fort') {
          if (!SHOW_LB) return;            /* v89.53：城外据点（建筑）标注随「🏷 名称」按钮同步显示/消失 */
          /* 名称底带（菱形下顶点下方，与城市/野地同款铭牌） */
          var fnm = m.o.name || '据点';
          ctx.font = 'bold 10px sans-serif';
          var fnw = fnm.length * 11 + 12;
          ctx.fillStyle = 'rgba(0,0,0,.72)';
          ctx.beginPath();
          if (ctx.roundRect) ctx.roundRect(c.x - fnw / 2, tb - 1, fnw, 14, 4);
          else ctx.rect(c.x - fnw / 2, tb - 1, fnw, 14);
          ctx.fill();
          ctx.fillStyle = '#e9c89a';       /* 木寨暖色，区别于城市金/野地绿 */
          ctx.fillText(fnm, c.x, tb + 6);
          /* 等级角标（菱形上半部居中，配色走木质营寨） */
          var flv = m.o.level || 1;
          var fbx = c.x, fby = c.y - HH * 0.36;
          ctx.fillStyle = 'rgba(96,66,28,.94)';
          ctx.beginPath();
          if (ctx.roundRect) ctx.roundRect(fbx - 10, fby - 7, 21, 15, 4);
          else ctx.rect(fbx - 10, fby - 7, 21, 15);
          ctx.fill();
          ctx.strokeStyle = 'rgba(233,200,154,.75)';
          ctx.lineWidth = 1; ctx.stroke();
          ctx.font = 'bold 10px sans-serif';
          ctx.fillStyle = '#e9c89a';
          ctx.fillText(String(flv), fbx, fby + 0.5);
          return;
        }
        var o = m.o, own = m.kind === 'own';
        var isCap = !own && o.type === 'capital', isZhou = !own && o.type === 'zhou';
        var isCty = !own && o.type === 'county';
        if (own) {
          ctx.strokeStyle = 'rgba(123,201,111,.92)';
          ctx.lineWidth = 2.5;
          diaPath(gx, gy, el, 0);
          ctx.stroke();
        } else {
          /* v50-a：城市也是**菱形地块** —— 加一圈描边把轮廓显出来。
             之前城市格不铺贴图、只有一个大方块图标，读起来"这块地还是正方形"。 */
          ctx.strokeStyle = (isCap || isZhou) ? 'rgba(255,236,180,.75)' : 'rgba(214,204,168,.5)';
          ctx.lineWidth = (isCap || isZhou) ? 1.8 : 1.2;
          diaPath(gx, gy, el, -IN * 0.5);
          ctx.stroke();
          if (isCap || isZhou) {   /* v89.67：档位药丸与城市名同命 —— **不再随开关消失**
                                      （老板：名城的显示不受「🏷 名称」影响；只关药丸会与
                                       "名字还在、档位没了"打架，读起来像坏了） */
            /* 档位标签：菱形**上半部居中** —— 菱形没有"格内上方"这种矩形区域。
               v89.5：黑底→彩色圆角药丸（旧都朱红 / 首府鎏金），白字更清晰。 */
            var lvLabel = isCap ? '旧都' : '首府';
            ctx.font = 'bold 9px sans-serif';
            ctx.fillStyle = isCap ? 'rgba(176,46,46,.94)' : 'rgba(176,128,32,.94)';
            ctx.beginPath();
            if (ctx.roundRect) ctx.roundRect(c.x - 14, tcy - HH * 0.82, 28, 14, 4);
            else ctx.rect(c.x - 14, tcy - HH * 0.82, 28, 14);
            ctx.fill();
            ctx.fillStyle = '#fff';
            ctx.fillText(lvLabel, c.x, tcy - HH * 0.82 + 7);
          }
        }
        /* v89.56：城市名称不再在此处无条件绘制（曾导致「🏷 名称」按钮关不掉城市名）。
           城市名 + 等级统一由 drawCityLabel 绘制（单一出口，避免双写）。
           v89.67：drawCityLabel 现在**不受 SHOW_LB 控制** —— 老板要求名城名称永不消失，
           所以它成了城市标注的唯一出口，且常显（档位药丸同理，见上面 isCap/isZhou 分支）。 */
      });
    });

    /* ⛔ v89.139（老板 1）：「目前地图中有几个上下左右的箭头，去掉」——
       原「⑧ 视野外的首府/旧都：边缘方向提示」（把视野外的名城投影到画布边缘、画 ◀▶▲▼）
       **整段退役**。它的信息（城在哪个方向）由缩略图/小地图承载，主图不再挂箭头。
       如需恢复：见 backup/v89139/map.js。 */

    /* ---- ⑨b 城市（名城 / 己方城）名称与等级：**整张图的最后一趟** ----
       v89.70（老板：「名城的名称永不消失（左下角名称菜单不影响名城的显示，不然地图上看不见了）」）
       原来城市名画在**标注趟**里，而那一趟之后还有 ⑦ 城市描边与档位药丸、
       ⑧ 野外据点的名称+等级、⑨ 视野外方向箭头 —— 任何一样都可能**压在城市名上**。
       真正的解法不是"再补一次判断"，而是**改绘制次序**：把它挪到最后，
       于是它在结构上**不可能**被任何图层盖住（"把约束力放在环境上"）。
       仍然**不看 SHOW_LB**：开关只收野地与据点（见上面标注趟）。 */
    drawList.forEach(function (d) {
      if (d.terrain === 'city') drawCityLabel(d);
    });

    /* ---- ⑨ 视口坐标标注（v44 移除） ----
       这里原来在画布左下角又画一块「(x,y) — (x,y)」，与浮动条上的"视野区间"重复。
       老板要求"坐标整到一行"—— 那一行在浮动条上，画布里不再重复画。
       textAlign 复位保留，供后续帧使用。 */
    ctx.textAlign = 'center';
  };
  /* 点击地图：视口坐标换算 + 命中城或野地 */
  /* v50：菱形网格的拾取 —— 反投影 + 取最近格心。
     屏幕 (mx,my) → 令 a = (mx−ox)/HW, b = (my−oy)/HH，则 (gx,gy) = ((a+b)/2, (b−a)/2)。
     菱形密铺时"格心最近"等价于"点在该菱形内"（菱形正是格心的 Voronoi 元）。
     全程只有乘除与 Math.round —— 无三角函数、无累积误差，同一像素必得同一格，
     所以 v16/v18 那种"某处对不齐"在这里结构上不可能发生。 */
  GAME.map.pick = function (canvas, clientX, clientY) {
    var v = GAME.map._view;
    if (!v || !v.cell || !v.HW) return null;
    var rect = canvas.getBoundingClientRect();
    /* ⚠️ 不能用 rect.width 直接缩放：canvas 带 3px 边框时 rect 含边框
       （实测 rect 1254 / 属性 1248），只差 0.5% —— 但菱形半宽只有 52px，
       在**靠近边界**的点上足以选到邻格，而且这种错"看起来像是手抖"，最难查。
       改用 clientWidth（布局宽，不含边框）并显式扣掉边框厚度。
       jsdom 无布局 → clientWidth 为 0，回落到 rect（旧行为，测试不受影响）。
       v89.150（老板 2）再加一层：整幅画面被 `transform: scale(k)` 缩放后，
       rect 给的是**视觉尺寸**（已乘过 k）。三处都要换口径：
         · 缩放比 k = GAME.appKOf()（实测「视觉宽 ÷ 布局宽」）；
         · 边框厚度 = offsetWidth − clientWidth（**布局值**，与缩放无关）；
         · 相对偏移 = (clientX − rect.left) ÷ k（把视觉偏移还原成布局偏移）。
       k=1 时与旧式逐像素一致 —— 不引入新口径。 */
    var _k150 = (GAME.appKOf ? GAME.appKOf() : 1) || 1;
    var cw = canvas.clientWidth || rect.width / _k150, ch = canvas.clientHeight || rect.height / _k150;
    var bl = Math.max(0, ((canvas.offsetWidth || cw) - cw) / 2);
    var bt = Math.max(0, ((canvas.offsetHeight || ch) - ch) / 2);
    var mx = ((clientX - rect.left) / _k150 - bl) / cw * canvas.width;
    var my = ((clientY - rect.top) / _k150 - bt) / ch * canvas.height;
    /* v90.6：方格网反投影 —— x = ox + gx·cell, y = oy + gy·cell。 */
    var gx = Math.round((mx - v.ox) / v.cell), gy = Math.round((my - v.oy) / v.cell);
    if (gx < 0 || gy < 0 || gx >= DATA.MAP_W || gy >= DATA.MAP_H) return null;
    /* v90.100（球系）：2D 平面点击 → 格索引 ci → 按 ci 定位。 */
    var pci = (GAME.sphere && GAME.sphere.ciOfXY) ? GAME.sphere.ciOfXY(gx, gy) : -1;
    /* 自己的城（含第二座起）优先于 NPC 判定 */
    var own = GAME.map.ownCityAt(pci);
    if (own) return { kind: 'player', city: own, ci: pci, x: gx, y: gy };
    var npc = GAME.map.npcAt(pci);
    if (npc) return { kind: 'npc', city: npc, ci: pci, x: gx, y: gy };
    var w2 = GAME.map.wildAt(pci);
    if (w2) return { kind: 'wild', wild: w2, ci: pci, x: gx, y: gy };
    var f = GAME.map.fortAt(pci);
    if (f) return { kind: 'fort', fort: f, ci: pci, x: gx, y: gy };
    return { kind: 'land', ci: pci, x: gx, y: gy };
  };

  /* ⛔ v90.93 退役：场景插画（v89.2）—— `GAME.map.paintScene` / `SCENE_KEYS` /
     `SCENE_W` / `SCENE_H` 与内部 `SCENE_PAINT`（12 幅程序化风景）、旗帜原语 `sFlag`
     一并删除：它们只供 `ui.paintSceneFx`（全屏剧本画布）调用，
     随全屏剧本退役后成为无引用死代码。 */

  /* 距离（曼哈顿） */
})();
