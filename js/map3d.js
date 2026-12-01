/* ============================================================
 * map3d.js — Three.js **星球 3D 地图**（cube-sphere 地形 + 等面积地块）
 * ------------------------------------------------------------
 * 老板口径：地形卷成**球形**（星球表面地形）；地形与地块都**不在两极收敛**；
 *   地块**等面积**、随数量缩小；地块**依附地形高度**（距球心 = 海平面 R + 地形高）。
 * 地形：**cube-sphere**（立方体 6 面细分投影球面 → 顶点全球均匀，无极性挤压）。
 * 地块：**斐波那契球面均匀分布**（等面积 · 无极性收敛）。
 * 数据：高度/深度来自 GAME.map.heightAt / depthAt（单一出口）；地形读 GAME.map.tile。
 * 相机：轨道（左键拖动转向 · 滚轮缩放）。回退：GAME.map3d.enabled=false → 二维。
 * ============================================================ */
import './core.js';
import './data.js';
import './state.js';
import './gltf.js';
(function () {
  'use strict';
  var GAME = window.GAME = window.GAME || {};
  /* ============================================================
   * v156.15：两个**不依赖 THREE** 的地块分派函数，提前定义好 ——
   * ------------------------------------------------------------
   * 为什么提出来：本文件在 jsdom（无 THREE）下第 18 行就整块 `return`，
   * 于是"点哪一格该给什么面板 / 该不该给手势条"这段**纯数据逻辑**在 smoke 里根本不存在，
   * 只能靠正则扫源码（等于没测）。
   * 这两个函数只碰 GAME.map / GAME.camp / GAME.village / GAME.fortOwnAt（v158.25 起不含 ruin）
   * 和 `GAME.map3d.cellRef|cellKind`，**一行 THREE 都不需要** → 提到守卫之前，
   * 两种环境都挂上同一份实现（不许在无 THREE 分支里另写一份）。
   * ============================================================ */
  /* ============================================================
   * v156.17（老板：「地图上各颜色地块是啥意思，能不能悬停显示」）
   * `_cellBrief(ci)` —— 一格到底**是什么**（纯数据，不碰 THREE）
   * ------------------------------------------------------------
   * 返回 { icon, title, lv, facts[], tasks[], coord, kind }：
   *   facts = 它是什么（地形 / 归属 / 状态）
   *   tasks = 点它能干什么（营地可清剿、遗迹可探索、村社可交涉、未占野地可占领……）
   * 为什么做成纯函数：悬停提示在 jsdom 里没法测（无 WebGL），但这套判定必须能测 ——
   * 所以判定与渲染分开，smoke 直接调它（§582）。
   * ============================================================ */
  function _cellBrief(ci) {
    var S = GAME.mapSphere || GAME.sphere || {};
    var cells = S.cells;
    if (!cells || !(ci >= 0) || !cells[ci]) return null;
    var c = cells[ci];
    var TN = S.TYPE_NAME || (GAME.sphere && GAME.sphere.TYPE_NAME) || {};
    var ICON = { lake: '💧', zhaoze: '🪵', plain: '🌿', caoyuan: '🌾', forest: '🌲', desert: '🏜', hill: '⛰' };
    var lv = (c.level != null) ? Math.max(0, c.level | 0) : 0;
    var kind = null;
    try { kind = (GAME.map3d && GAME.map3d.cellKind) ? GAME.map3d.cellKind[ci] : null; } catch (e) { kind = null; }
    var out = {
      icon: ICON[c.type] || '🗺',
      title: (TN[c.type] || '地块'),
      lv: lv,
      facts: [],
      tasks: [],
      coord: (GAME.map && GAME.map.coordText && c.x != null && c.y != null)
        ? GAME.map.coordText(c.x, c.y) : null,
      kind: kind
    };
    var hidden = false;
    try { hidden = !!(GAME.fog && GAME.fog.get && GAME.fog.get(ci) === 0); } catch (e) { hidden = false; }
    if (hidden) {
      out.icon = '🌫';
      out.title = '未探明';
      out.lv = null;
      /* ============================================================
       * v157.77（老板：「依旧还有很多色块……没有声明这个是什么东西」）
       * ------------------------------------------------------------
       * 未探明格上有两种长相：干净的一片空白，和**一层暖褐色**
       * （v92.6 半信息痕迹：迷雾边缘按概率泛色，表示"那边有东西"）。
       * 以前两者都只说"这一带还没有记载"，于是褐色块变成"没人解释的色块"。
       * 这里把颜色含义说清楚，但**仍然不透露是什么** —— 守住 v92.6 的口径：
       * 「知道有东西、不知是什么」是设计，不是缺陷。
       * ============================================================ */
      out.facts.push('这一带还没有记载');
      out.tasks.push('派一队过去（点它 = 派队），抵达后周围显现');
      return out;
    }
    /* v157.77：补上 `lord` —— 地图上亮黄那格是「君主所在」，
       以前这里没有分支，它会一路掉到"野地（未占）"，等于君主脚下说不出是什么。 */
    out.facts.push(kind === 'own' ? '己方城市'
      : kind === 'npc' ? '名城'
        : kind === 'adm' ? '行政城'
          : kind === 'lord' ? '君主所在（你的主力在此）' : null);
    out.facts = out.facts.filter(Boolean);
    var ownCity = GAME.map && GAME.map.ownCityAt ? GAME.map.ownCityAt(ci) : null;
    var npc = GAME.map && GAME.map.npcAt ? GAME.map.npcAt(ci) : null;
    if (ownCity) {
      out.facts.push('你的城：' + (ownCity.name || '无名'));
      out.tasks.push('点它 = 进城 / 运输 / 派遣');
    } else if (npc) {
      out.facts.push('名城：' + (npc.name || '无名'));
      out.tasks.push('点它 = 出征（面板底部有侦查 / 掠夺 / 占领）');
    } else {
      var fort = null;
      try {
        fort = (GAME.map.fortAt && GAME.map.fortAt(ci,
          GAME.map._pctx && GAME.mapPlanetOf ? GAME.map._pctx(GAME.mapPlanetOf().id) : null)) || null;
      } catch (e2) { fort = null; }
      var ownFort = null;
      try { ownFort = (GAME.fortOwnAt && GAME.fortOwnAt(ci)) || null; } catch (e3) { ownFort = null; }
      if (ownFort) { out.facts.push('我方前哨'); out.tasks.push('点它 = 驻军 / 采集 / 据点情报'); }
      else if (fort) { out.facts.push('据点（未占）'); out.tasks.push('点它 = 出征攻打（先侦查可看守军）'); }
      else if (GAME.camp && GAME.camp.isFound && GAME.camp.isFound(ci)) {
        out.facts.push('营地');
        out.tasks.push('⚔️ 可清剿（走到跟前动手，给经验与物资）');
      } else if (GAME.village && GAME.village.at && GAME.village.at(ci)
        && (!GAME.village.isKnown || GAME.village.isKnown(ci))) {
        out.facts.push('村社');
        out.tasks.push('🏘️ 可交涉（关系长期变化）');
      /* ⛔ v158.25：遗迹情报分支随遗迹系统退役（老板选 A）。 */
      } else {
        var w = null;
        try { w = GAME.map.wildAt ? GAME.map.wildAt(ci) : null; } catch (e4) { w = null; }
        if (w) { out.facts.push('野地（已占）'); out.tasks.push('点它 = 采集 / 派驻 / 放弃'); }
        else {
          out.facts.push('野地（未占）');
          out.tasks.push('点它 = 出征占领 / 掠夺（可先侦查）');
          if (c.type === 'plain') out.tasks.push('平地：占领后可在这里立城');
        }
      }
    }
    /* ============================================================
     * v157.77：色块说明兜底
     * ------------------------------------------------------------
     * 整格涂色有 5 类来源（营地 / 村社 / 遗迹 / 我方占领 / 阵亡纪念）。
     * ⚠️ v157.98：「迷雾边缘的动静痕迹」已整条退役（老板指令）—— 它是前传
     *    （v92.6 构想 A2）的遗留，前传下线后既没有玩法承接，又让地图多出一批
     *    "说不清是什么的色块"。别再把它加回来。
     * 上面各分支已经覆盖了绝大多数情况，但**任何一格只要上了色，就应当说得出它是什么** ——
     * 玩家不该对着色块猜。这里按"来源表"补一行，并用 indexOf 去重，
     * 避免与上面已经写明的"营地 / 村社"重复（遗迹 v158.25 退役）。
     * ============================================================ */
    var _tkK = null;
    try { _tkK = (GAME.map3d && GAME.map3d._tintKind) ? GAME.map3d._tintKind[ci] : null; } catch (e6) { _tkK = null; }
    var TK_DESC = {
      camp: '幸存者营地',
      village: '村社',
      /* v158.25：ruin 随遗迹系统退役 */
      own: '我方占领',
      memorial: '阵亡纪念地'
    };
    if (_tkK && TK_DESC[_tkK]) {
      var _hit = out.facts.join('').indexOf(TK_DESC[_tkK]) >= 0
        || (_tkK === 'own' && out.facts.join('').indexOf('前哨') >= 0)
        || (_tkK === 'camp' && out.facts.join('').indexOf('营地') >= 0)
        || (_tkK === 'village' && out.facts.join('').indexOf('村社') >= 0);
      if (!_hit) out.facts.push('地面标记：' + TK_DESC[_tkK]);
    }
    return out;
  }
  /* ============================================================
   * v158.20（老板「去掉人物模式 · 只提示人物位置 · 让人物真实走动起来」）
   * ------------------------------------------------------------
   * 点场景 = 小人**走过去** + 开面板，一次包住。
   * 为什么包一层、不改 `_openCellPanel`：那个出口还被别处用（面板内跳转、程序化打开），
   * 那些地方不该让小人跑一趟。只有**玩家点地图**这条路径才走这里。
   * ============================================================ */
  function _openAndWalk(ci) {
    M._openWalkCi = ci;                      /* 可观测标记（探针/调试：证明"点图"确实走了这条路） */
    M._openWalkErr = null;
    /* ============================================================
     * v158.67（老板「取消在地面的左键点击选择方向功能，仅由 WSAD 决定运动」）
     * ------------------------------------------------------------
     * 这里原来会 `walkTo(ci)` —— 点哪儿小人就自动走过去，等于把"走路方向"
     * 交给了鼠标。现在点图**只开面板，不移动**；位移唯一来源是 WASD
     * （stepAvatar）。面板里的「🚶 走过去」按钮仍走 M.walkTo（那是显式指令，
     * 不是方向选择），不受此限。
     * ============================================================ */
    return _openCellPanel(ci);
  }
  /* 那一格**原来的**面板分派（v156.15 从 pickAt 里原样抽出）。
     ⚠️ 分支顺序是 v92 定的语义，一个字别动：
       己方城 → 名城 → 行政城 → 据点 → **营地**（人）→ **村社**（关系）→ **遗迹**（死物）→ 野地兜底。 */
  function _openCellPanel(ci) {
    var ui = GAME.ui;
    if (!ui) return;
    var M = GAME.map3d || {};
    var cell = (M._collider && M._collider.cells) ? M._collider.cells[ci] : null;
    var kind = (M.cellKind && M.cellKind[ci]) || 'wild';
    var reg = M.regionAt ? M.regionAt(ci) : null;
    var ref = M.cellRef && M.cellRef[ci];
    /* ⛔ v158.43（老板「不要再弹出这个了『未探明地块』」）：v158.38 的
       未探明一级详情面板（ui.openFogModalCi）整条退役 —— 按诉求 2 拍板口径
       「常规点击地面无响应」，雾格点击不弹任何面板。E 键已由 nearestInteractable
       过滤雾格、walkTo 到达不开面板，此分支无调用者，随面板一起撤。
       雾格守卫：任何残留路径（面板内跳转等）点到未探明格也静默返回，
       不落进 kind 分派弹野地面板。 */
    try {
      if (GAME.fog && GAME.fog.get && GAME.fog.get(ci) === 0) return;
    } catch (eFg43) { }
    if (kind === 'own' && ref && ui.openCityPanel) ui.openCityPanel(ref);
    /* v158.41（老板「总是分层，不要立即出征」）：名城/行政城（敌方城）不再直跳 ⚔️出征界面，
       改走 openCityPanel（🏙 看城详情 + 底部侦查/掠夺/占领按钮），与己方城、野地统一分层。 */
    else if (kind === 'npc' && ref && ui.openCityPanel) ui.openCityPanel(ref);
    else if (kind === 'adm' && ref && ui.openCityPanel) ui.openCityPanel(ref);
    else if (kind === 'fort' && GAME.map.fortAt) {
      var ff = GAME.map.fortAt(ci, GAME.map._pctx(GAME.mapPlanetOf ? GAME.mapPlanetOf().id : null));
      if (ff && ui.openFortModal) ui.openFortModal(ff);
      else if (ui.openLandModalCi) { GAME.map._terrOverride = cell ? cell.type : null; GAME.map._regionOverride = reg; ui.openLandModalCi(ci); }
    }
    else if (GAME.camp && GAME.camp.isFound(ci) && ui.openCampModal) ui.openCampModal(ci);
    else if (GAME.village && GAME.village.at && GAME.village.at(ci) && GAME.village.isKnown(ci) && ui.openVillageModal) ui.openVillageModal(ci);
    /* ⛔ v158.25：`ui.openRuinModal` 随遗迹系统退役。 */
    else if (ui.openLandModalCi) {
      GAME.map._terrOverride = cell ? cell.type : null;
      GAME.map._regionOverride = reg;
      ui.openLandModalCi(ci);
    }
    /* v158.6（P5-b 任务链）：打开过任一面板 = "环顾四周"这一格看过。
       观察钩子只登记、不拦截、不改面板内容（见 js/quest.js onLook）。 */
    if (GAME.questline && GAME.questline.onLook) GAME.questline.onLook();
  }
  /* ---- 纯数学实现（**不依赖 THREE**）----
     为什么不用 THREE.Vector3/Quaternion：map3d 在没有 three 的环境（node 门禁、
     首屏未加载）会走"enabled:false · why:no-three"降级分支，**根本注册不到出口**，
     于是这条坐标系不变量在门禁里永远测不到。改成纯数组运算后，
     数学本身可以在 node 里直接验，浏览器端再包成 THREE 四元数用。 */
  function _hyp(a, b, c) { return Math.sqrt(a * a + b * b + c * c); }
  function _cross(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }
  function _qmul(a, b) {                     /* 四元数 x,y,z,w 相乘（a 先不作用，b 先作用） */
    return [
      a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
      a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
      a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
      a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]
    ];
  }
  /* 把 +Y 对到 dir（基座 ⟂ 半径），再绕**自身竖轴**转 yawDeg 度。返回 [x,y,z,w]。
     v156.25：`seatProp()` 是同一件事的另一种写法（setFromUnitVectors + rotateY），
       两者实测完全等价 —— 改这里时请一并看那处的注释（判据：转身只绕局部轴）。 */
  function surfaceQuad(dir, yawDeg) {
    var x = dir[0], y = dir[1], z = dir[2];
    var L = _hyp(x, y, z) || 1; x /= L; y /= L; z /= L;
    var d = y;                                /* dot((0,1,0), n) */
    var q;
    if (d > -0.999999) {
      /* axis = cross((0,1,0), n) = (z, 0, -x)；w = 1 + dot */
      q = [z, 0, -x, 1 + d];
    } else {
      q = [1, 0, 0, 0];                       /* n ≈ −Y：绕 X 转 180° */
    }
    var ql = _hyp(q[0], q[1], q[2]) || Math.abs(q[3]) || 1;
    var qn = Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]) || 1;
    q = [q[0] / qn, q[1] / qn, q[2] / qn, q[3] / qn];
    if (yawDeg) {
      var a = yawDeg * Math.PI / 360;         /* 半角 */
      /* 右乘绕**局部** Y —— 与"先自转再对齐"同序；
         若改成绕世界法线右乘，就是把上轴先掰歪再拉平（v156.19 城堡歪掉的根因） */
      q = _qmul(q, [0, Math.sin(a), 0, Math.cos(a)]);
    }
    return q;
  }
  /* 球面正交基（右手）：up = 半径，east = 东（世界口径 = −Z），south = 南。返回数组。 */
  function surfaceFrame(dir) {
    var L = _hyp(dir[0], dir[1], dir[2]) || 1;
    var n = [dir[0] / L, dir[1] / L, dir[2] / L];
    var dN = n[1];
    var north = [-n[0] * dN, 1 - n[1] * dN, -n[2] * dN];
    var nl = _hyp(north[0], north[1], north[2]);
    if (nl < 1e-8) { north = [1 - n[0] * n[0], -n[0] * n[1], -n[0] * n[2]]; nl = _hyp(north[0], north[1], north[2]) || 1; }
    north = [north[0] / nl, north[1] / nl, north[2] / nl];
    var east = _cross(north, n);
    var south = _cross(east, n);
    return { up: n, east: east, south: south };
  }
  /* v158.0（P0）：行走用的**连续**切平面基。
     ⚠️ 不能直接复用 surfaceFrame：它的 north 在极点用 [1,0,0] 兜底，而
        dir=[ε,1,0] 时连续极限是 [−1,0,0] —— 跨极点那一格 east/south 会瞬间反向，
        表现为"角色在极点来回抖、相机瞬间贴脸"。surfaceQuad 是 shortest-arc
        四元数，除南极外处处连续，这里把局部 +X/+Z 旋到切平面当 east/south。 */
  function avatarBasis(dir) {
    var q = surfaceQuad(dir, 0);
    function rot(v) {
      var u0 = q[0], u1 = q[1], u2 = q[2], w = q[3];
      var cx = u1 * v[2] - u2 * v[1], cy = u2 * v[0] - u0 * v[2], cz = u0 * v[1] - u1 * v[0];
      var dx = u1 * cz - u2 * cy, dy = u2 * cx - u0 * cz, dz = u0 * cy - u1 * cx;
      return [v[0] + 2 * (w * cx + dx), v[1] + 2 * (w * cy + dy), v[2] + 2 * (w * cz + dz)];
    }
    var L = _hyp(dir[0], dir[1], dir[2]) || 1;
    return { up: [dir[0] / L, dir[1] / L, dir[2] / L], east: rot([1, 0, 0]), south: rot([0, 0, 1]) };
  }

  /* 把纯数组四元数灌进一个 THREE.Quaternion（浏览器路径专用；函数体里才碰 THREE） */
  function applyQuad(qt, dir, yawDeg) {
    var q = surfaceQuad(dir, yawDeg);
    qt.set(q[0], q[1], q[2], q[3]);
    return qt;
  }
  /* ============================================================
   * v157.54（老板「近地面左键长按拖动画面剧烈跳动 · 绝对稳定 · 最保守方法」）
   * ------------------------------------------------------------
   * 两个**不依赖 THREE** 的纯数学出口，故意放在无 THREE 守卫之前：
   * jsdom 下本文件整块 return，若把「按下冻结 / 每帧算位移」留在守卫之后，
   * smoke 就只能 grep 源码（等于没测 —— v156.15 的教训）。
   *
   * 病根（.workbuddy/tools/probe/probe_v15754_pan_stability.js 实测）：
   *   v157.24 的「锚点抓取」每帧从**当前相机**重新拾取地面命中点，
   *   T = 按下锚点 − 当前命中点 → 相机 += T，**输入依赖自己的输出**。
   *   贴地平视时俯角 θ→0，纵向每像素地面位移按 1/sin²θ 放大
   *   （42°→2° 实测 367.607 倍；手抖 3px = 5.025 米 = 2.956 倍眼高）；
   *   单帧实测可达 7.883 米（4.637 倍眼高）、90 帧内方向反转 25 次。
   *   再叠加它写 camO.dist 却没同步 _zoomTarget，placeCamera 每帧回拉半径
   *   —— 方向已变、半径被拽回，整屏地面与标记一起跳。
   *
   * 修法 = 拖拽平移的行业标准（OrbitControls / Google Earth）：
   *   按下时一次算定每像素地面位移并**冻结**；之后每帧只读鼠标增量。
   *   不改视线 _surfDir / 契约向量 _surfRight，不写 camO.dist，不动玩法语义。
   * ============================================================ */
  function _panProj(v, r) {                 /* 去掉径向分量，只留切平面 */
    var d = v.x * r.x + v.y * r.y + v.z * r.z;
    return { x: v.x - d * r.x, y: v.y - d * r.y, z: v.z - d * r.z };
  }
  function _panClamp(v, cap) {              /* 收口到 cap 米以内；退化/坏值返回 null */
    var L = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
    if (!isFinite(L) || L < 1e-9 || !isFinite(cap) || cap <= 0) return null;
    if (L > cap * 50) return null;         /* 明显不是"相邻一像素"，交给兜底方向 */
    var s = L > cap ? cap / L : 1;
    return { x: v.x * s, y: v.y * s, z: v.z * s };
  }
  /* ① 按下时冻结基准。pa=(x,y) 命中点、pb=(x+1,y)、pc=(x,y+1)；
     返回 { ex, ey, maxStep, dist, ok }。ex/ey 是「鼠标右移/下移一像素时地面点的
     切平面位移」，符号由实测给出，不需猜 fov、视口或俯角公式（拾取出口即唯一口径）。
     opts: cap 每像素上限 · fallback 打空时的兜底尺度 · fx/fy 兜底方向 ·
           maxStep 单帧上限 · dist 按下时的相机半径（全程冻结）。 */
  function panBasisOf(pa, pb, pc, radial, opts) {
    var o = opts || {}, r = radial || { x: 0, y: 1, z: 0 };
    var cap = (isFinite(o.cap) && o.cap > 0) ? o.cap : 0.255;
    var fb = (isFinite(o.fallback) && o.fallback > 0) ? o.fallback : cap * 0.5;
    function pick(p, q, f) {
      if (p && q) {
        var c = _panClamp(_panProj({ x: q.x - p.x, y: q.y - p.y, z: q.z - p.z }, r), cap);
        if (c) return c;
      }
      /* 拾取打空或异常：沿兜底方向给一个保守小尺度，保证这一轴仍能拖 */
      var d = _panProj(f || { x: 1, y: 0, z: 0 }, r);
      var dl = Math.sqrt(d.x * d.x + d.y * d.y + d.z * d.z);
      if (!isFinite(dl) || dl < 1e-9) return { x: 0, y: 0, z: 0 };
      return { x: d.x / dl * fb, y: d.y / dl * fb, z: d.z / dl * fb };
    }
    var ex = pick(pa, pb, o.fx), ey = pick(pa, pc, o.fy);
    var ok = (Math.sqrt(ex.x * ex.x + ex.y * ex.y + ex.z * ex.z) > 1e-9 ||
              Math.sqrt(ey.x * ey.x + ey.y * ey.y + ey.z * ey.z) > 1e-9);
    return {
      ex: ex, ey: ey, cap: cap,
      maxStep: (isFinite(o.maxStep) && o.maxStep > 0) ? o.maxStep : 0.85,
      dist: o.dist, ok: ok
    };
  }
  /* ② 每帧位移：只读鼠标增量与冻结基准，**不读相机**（回路已断）。
     单帧按 maxStep 限幅；非有限输入/输出一律返回 ok:false（跳过本帧，绝不写状态）。
     返回值不含任何半径或相机量 —— 拖拽对滚轮阻尼零干扰。 */
  function panStepOf(dx, dy, b) {
    var none = { x: 0, y: 0, z: 0, len: 0, ok: false };
    if (!b || !isFinite(dx) || !isFinite(dy)) return none;
    var ex = b.ex || none, ey = b.ey || none;
    var x = -(dx * ex.x + dy * ey.x);
    var y = -(dx * ex.y + dy * ey.y);
    var z = -(dx * ex.z + dy * ey.z);
    var L = Math.sqrt(x * x + y * y + z * z);
    if (!isFinite(L) || L < 1e-9) return none;
    var mx = (isFinite(b.maxStep) && b.maxStep > 0) ? b.maxStep : 0.85;
    if (L > mx) { var s = mx / L; x *= s; y *= s; z *= s; L = mx; }
    return { x: x, y: y, z: z, len: L, ok: true };
  }
  var SP = GAME.mapSphere;                         /* v90.97（双球面）：地图渲染走**地图球面**（与逻辑球面 GAME.sphere 解耦）*/
  var R = (SP && SP.R) || 300;                    /* 星球海平面半径 */
  /* v158.93：超采样默认值 —— 早退分支（无 THREE）与浏览器分支**共用这一份**，
     避免"门禁里用一套常数、游戏里用另一套"。 */
  var SS_DEF = 2, SS_MAX_DEF = 2.5, SS_PIX_DEF = 9.5e6;
  if (typeof THREE === 'undefined') {
    /* 无 THREE（jsdom）：只留这几个纯数据出口 —— smoke 靠它们验"这一格是什么" */
    GAME.map3d = { enabled: false, why: 'no-three',
      openCellPanel: _openCellPanel, cellBrief: _cellBrief,
      townScaleOf: _townScaleOf,
      /* v156.19：球面坐标系的纯数学出口（无 three 也要能验） */
      surfaceQuad: surfaceQuad, surfaceFrame: surfaceFrame,
      /* v158.2（P2）：街区几何挂到同一个 scene 的唯一出口（无 THREE 时返回 null） */
      _scene: function () { return (typeof scene !== 'undefined') ? scene : null; },
      /* v158.1（P1）：行走/交互共用的连续切平面基 —— 探针与游戏必须同口径 */
      avatarBasis: avatarBasis,
      /* v157.54：拖拽平移的两个纯数学出口（无 three 也要能真调，见上方注释） */
      panBasisOf: panBasisOf, panStepOf: panStepOf,
      /* v158.93：超采样倍率 / 近地雾参数 —— 与浏览器端**同一份实现**（函数声明提升） */
      ssaaOf: ssaaOfPure, hazeTick: hazeTickPure,
      SS: SS_DEF, SS_MAX: SS_MAX_DEF, SS_PIX: SS_PIX_DEF };
    return;
  }
  var M = GAME.map3d = { enabled: true,
    openCellPanel: _openCellPanel, cellBrief: _cellBrief,
    townScaleOf: _townScaleOf,
    surfaceQuad: surfaceQuad, surfaceFrame: surfaceFrame,
    _scene: function () { return scene; },
    avatarBasis: avatarBasis,
    panBasisOf: panBasisOf, panStepOf: panStepOf };

  var HSC = (SP && SP.HSC) || 26;                 /* 高度 → 世界单位（山≈40 · 陆地≈5）*/
  /* ============================================================
   * v92.240j（老板：「云层不切割，已探明的地块更亮即可」）
   * ------------------------------------------------------------
   * 上一版（v92.240i）把厚云做成**按格拼六边形、已探明格不进网格** —— 那就是"切割"：
   * 云是一块块被挖掉洞的马赛克，洞口边缘随格子走向锯齿，远看像破洞的纱网。
   * 现在改口径：**云层不切割** —— 一整层连续球壳（buildSkyClouds 的 M._sky）
   * 罩住全星，探明度**不再决定有没有云**；
   * 已探明与否仍由**地表亮度**表达（v92.240j 口径，注意：v157.76 起地表亮度
   *   **不再参与迷雾**——顶点色压暗已退役，见下方墓碑）；
   *   探明范围自此只由**地块线框**标识（已探明冷蓝 / 未探明隐形），
   *   且不再按格铺贴地加亮六边形（会在视野内造碎斑）。
   *
   * 大气层基准高度（海平面之上，世界单位）。取 **55** 的依据：
   *   · 最高峰 ≈ 40 —— 云顶必须整体高于它，否则山会穿破云壳、读起来是"地面上的斑块"；
   *   · 再高（如 90）会让斜视角下整层云幕把地表压得过暗（历史教训：lift 14 时已被截图确认）。
   * ============================================================ */
  /* v92.241：大气高度/浓度**不再写死** —— 由 planetgen 依据星球特征（半径/山脉强度/
     大气密度/云量）派生后写进 SP.ATM_H / SP.ATM_A。此处改为**调用时解引用**，
     否则换星球（参数变了）后仍是旧值。缺省 55 / 0.30 与改前观感一致。 */
  function atmH() { return (SP && SP.ATM_H) || 55; }
  function atmA() { return (SP && SP.ATM_A != null) ? SP.ATM_A : 0.30; }
  /* 换星球/改大气参数后重建云壳。v92.246：原处还留着 `_atmoVer` 与只读的 `M.atmoVer`，
     但那两个**全仓没有任何读者**（复核抓到的死出口）—— 一并删掉，只留这一个真出口。 */
  M.invalidateAtmo = function () { if (M.buildSkyClouds) M.buildSkyClouds(); };
  /* v155g（性能）：200 → 128。
     实测（软件光栅）单地形球就吃 ~300ms/帧：6 面 × 201² ≈ 73.6 万顶点。
     128 → 6 面 × 129² ≈ 30 万顶点（-60%），远看几乎无差别（贴图/顶点色承担细节）。*/
  var K = 128;                   /* cube-sphere 每面细分 */
  /* 地块细分（固定）：icosphere 顶点数 = 10×4^6+2 = **40962 个地块** —— SSOT 在 sphere.js。*/
  var TILE_SUB = (SP && SP.sub) || 6;
  /* v90.97（双球面）：球面内核别名**调用时解引用 SP** —— 地图切星球后地形/噪声须随地图球面走；
     若像旧版冻结 `SP.sphElev` 的绑定，切球后地形色/高仍按**逻辑球面**算（双球面错配）。
     地形/噪声一律走 sphere.js，别在此重算。*/
  var sphElev = function (d) { return SP.sphElev(d); };
  var seed3 = function () { return SP.seed3(); };
  var nearestCell = function (d) { return SP.nearestCell(d); };
  var h3 = function () { return SP.h3.apply(SP, arguments); };
  var n3 = function () { return SP.n3.apply(SP, arguments); };
  var fbm3 = function () { return SP.fbm3.apply(SP, arguments); };
  var TYPE_NAME = SP.TYPE_NAME;                   /* 地形名表（各星球一致，静态即可）*/

  /* ============================================================
   * v157.15：**地面高度唯一出口**（自然地形 ∪ 玩家整平台面）
   * ------------------------------------------------------------
   * 整平后"地面"不再是 sphElev 一个函数能回答的：
   *   已整平的格 → 层号 × 层高（水平台面）；
   *   其余        → 自然地形。
   * 地表层所有"贴地"的几何（地形网格 / 地砖 / 景物 / 方格 / 高亮 / 拾取 / 相机基线）
   * 必须**统一走这里**，否则会出现"砖抬上去了、相机还埋在原来的坡里"这类错位。
   *
   * 性能：没有整平数据时（绝大多数存档 / 老档）直接返回自然高度，
   *   一次 hasOwnProperty 都不做 —— 现有画面与开销零变化。
   * ============================================================ */
  function _terrMapOf() {
    var s = (typeof GAME !== 'undefined' && GAME.state) ? GAME.state : null;
    var m = s && s.terrain;
    return (m && typeof m === 'object') ? m : null;
  }
  function _terrAny() {
    var m = _terrMapOf();
    if (!m) return false;
    for (var k in m) if (m.hasOwnProperty(k)) return true;
    return false;
  }
  /* 层号 → **归一化高度**（与 sphElev 同口径）。
     ⚠️ 这里踩过一次单位坑：sphElev 返回的是归一化高度，渲染处再 × HSC(26) 变世界单位。
        直接把"米"当归一化用，8 层会抬 208 世界单位（比最高的山还高 5 倍）。 */
  function _lvToElev(lv) {
    return (lv || 0) * (GAME.TERRACE_H || 1.0) / (HSC || 26);
  }
  /* 方向 → 该处台面高度（归一化）；未整平返回 null */
  /* ============================================================
   * v157.26：高度查询的**键**从六边形 ci 换成方格 (i,j)
   * ------------------------------------------------------------
   * 这是"整平按方格走"的关键一步：地形层、地砖、放置全部调这一个函数，
   * 换了键之后，台面边界自然变成方格边界（1.4 米采样切出的锯齿 < 半格）。
   * `gridCellOf` 依赖切平面锚；锚还没建（没进过地表）时返回 null → 走自然地形。
   * ============================================================ */
  function _terrLevelHAt(d) {
    var m = _terrMapOf();
    if (!m) return null;
    var g = null;
    try { g = M.gridCellOf(d); } catch (e) { return null; }
    if (!g) return null;
    var lv = m[g.i + ',' + g.j];
    return (lv == null) ? null : _lvToElev(lv);
  }
  /* 方向 → 地面高度（**归一化**，与 sphElev 同口径）。**地表层唯一入口** */
  function groundHAt(d) {
    var th = _terrLevelHAt(d);
    if (th != null) return Math.max(0, th);
    var e = 0;
    try { e = sphElev(d); } catch (eX) { e = 0; }
    return Math.max(0, e) || 0;
  }
  M.groundHAt = groundHAt;                 /* 探针 / 交互用 */
  M.terrAny = _terrAny;

  /* 按**方格编号**直接查台面高度（渲染循环里逐格用，不做坐标换算） */
  function _terrHOfIJ(i, j) {
    var m = _terrMapOf();
    if (!m) return null;
    var lv = m[(i | 0) + ',' + (j | 0)];
    return (lv == null) ? null : _lvToElev(lv);
  }
  /* 自然地形高度（归一化）—— 给数据层算"无记录时的基准层"用 */
  M.elevNatAt = function (d) {
    try { return sphElev(d); } catch (e) { return 0; }
  };
  /* 第 t 条边外侧的邻居格号。
     边的中点方向正好落在两格交界上，nearestCell 会摇摆 —— 所以从**格心**
     沿"格心→边中点"再延伸 1.5 倍（越过边界 50%），稳稳落进邻格里。 */


  /* ============================================================
   * v154：地形配色**按类型**（与 GAME.sphere.cellType 同一把尺）
   * ------------------------------------------------------------
   * 老板：「黄黄的一看以为是荒漠，结果一点是森林……绿绿的以为是草原，结果一点是沼泽」。
   * 病根是上色走高度色带、分类走另一套阈值。现在颜色只由**类型**决定基色，
   * 再叠一点同类型内部的明暗（同一种地也有深浅，但绝不会串色）。
   * 同类型相邻格颜色接近 → 成片；类型交界处颜色断开 → 边界自然出现（不需要再画线）。
   * ============================================================ */
  /* ============================================================
   * v155e（老板：「云量太少了」）—— 一层**全星高空云**（原 r = R*1.015，v92.240i 起抬到 R + ATM_H）
   * ------------------------------------------------------------
   * 与"已探明/未探明"无关：这层是**天候**，全星都有、不遮操作、不影响判定，
   * 只让画面"天上有云"。两层不同速度的 fbm → 云团缓慢漂移。
   * v92.240j：这一层**就是完整大气层**（此前还有第二层按格切割的厚云，已删）。
   * ============================================================ */
  function buildSkyClouds() {
    if (typeof THREE === 'undefined' || !scene) return;
    if (M._sky) { scene.remove(M._sky); if (M._sky.geometry) M._sky.geometry.dispose(); M._sky = null; }
    /* v92.240i：整球云壳从 R*1.015（=R+4.5，**比山峰还低**，山会穿破它、读起来像"地面斑块"）
       抬到大气层基准高度 R + ATM_H —— 这才是一层罩住整颗星球的**完整大气层**。 */
    var g = new THREE.SphereGeometry(R + atmH(), 128, 84);
    var mat = new THREE.ShaderMaterial({
      /* v157.73：`uIn` = 「相机正在云层里」的浓度（钟形，见下方每帧更新）。
         只给壳加浓用 —— 球壳在壳面上必然透明（`edge` 归零），单靠它做不出穿越感，
         真正的穿越感来自云片掠过 + 背景压白，这里只是让"云墙扑过来"更实。
         v157.84：`uClean` = 近景云纹抑制（0 = 只有均匀薄雾，1 = 全云）。
         为什么需要：壳的 alpha 在**球面正面**最强（rim≈1 → edge=1、cloudMask=1），
         所以从 100~200 米俯瞰时，头顶那层 fbm 云正好盖在海面上 —— 就是老板截图里
         那片"雾状色斑"。高空看整球时云是观感加分，贴近看地面时云就是脏。
         口径：agl 120→380 米线性 0→1（远景满云，中近景只剩 8% 均匀底雾）。 */
      uniforms: { uTime: { value: 0 }, uFade: { value: 1 }, uIn: { value: 0 }, uClean: { value: 1 },
        uSunDirW: { value: M._sunDir || new THREE.Vector3(0, 1, 0) } },
      vertexShader: [
        'varying vec3 vP;',
        'varying vec3 vN;',
        'varying vec3 vW;',
        'void main(){',
        '  vP = position;',
        '  vN = normalize(mat3(modelMatrix) * normal);',
        '  vec4 wp = modelMatrix * vec4(position,1.0);',
        '  vW = wp.xyz;',
        '  gl_Position = projectionMatrix * viewMatrix * wp;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform float uTime; uniform float uFade; uniform float uIn; uniform float uClean; uniform vec3 uSunDirW;',
        'varying vec3 vP; varying vec3 vN; varying vec3 vW;',
        'float h31(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }',
        'float n31(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);',
        '  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),',
        '             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }',
        'float fbm(vec3 p){ float v=0.0,a=0.5; for(int i=0;i<5;i++){ v+=a*n31(p); p*=2.07; a*=0.5; } return v; }',
        'void main(){',
        '  vec3 d = normalize(vP);',
        '  float c1 = fbm(d * 5.5 + vec3(uTime * 0.008, 0.0, uTime * 0.005));',
        '  float c2 = fbm(d * 12.0 - vec3(uTime * 0.014, 0.0, -uTime * 0.010));',
        '  float dens = smoothstep(0.40, 0.70, c1 * 0.72 + c2 * 0.28);',
        /* v92.240j：这一层就是**完整大气层本身**（不再有第二层按格切割的厚云）。
           0.13 太薄（老板此前说"看着像纯球体/云太少了"），0.52 太厚（整球糊白）——
           取 0.30：整星罩一层看得见的大气，底下的地表明暗仍然透得出来。
           探明度**不再**参与这一层（不切割），只影响地表加亮（见 buildFog）。 */
        /* v92.241：浓度由星球参数派生（SP.ATM_A）—— 大气密度/云量大的星球更浓。
           ⚠️ v157m：这里原来还有一行 `float a = dens * ...`，与下方 v156.34 的
           `float a = (...) * edge * ...` **同名重定义** → 整个 fragment 编译失败，
           大气层从 v156.34 起就没渲染出来（浏览器只报 "a : redefinition"）。
           浓度统一在下方那一段算，这里只留注释，别再写第二遍。 */
        /* ============================================================
         * v156.34（老板 2026-11-02「星球自转过程中半径闪烁」）
         * ------------------------------------------------------------
         * 现象：球体外那圈大气雾的**外边界**在自转时忽薄忽厚地跳
         * （实测同一方向的最外亮像素半径 std 高达 31px，均值 377 → 428）。
         *
         * 病根不在"噪声随时间漂移"（uTime 每秒只走 0.008，八帧内几乎不动），
         * 而在**图案与边界的耦合**：这层壳的 alpha 完全由 fbm(d) 决定，
         * 而 d 固定在星球上 —— 自转时噪声图案从轮廓线上扫进扫出，
         * 于是"哪一像素还算大气"这件事每一帧都换答案。
         *
         * 修法分两层（缺一不可）：
         *   ① `edge`  —— **确定性**的边缘淡出（只跟视线夹角有关，不碰噪声）。
         *      轮廓处恒为 0，所以边界位置固定 → 自转不再改变外轮廓。
         *   ② `cloudMask` —— 把噪声**赶出边缘区**：rim < 0.30 时云图案不参与，
         *      只留 0.08 的均匀底雾。噪声再扫，也扫不到决定边界的那一段。
         * 观感上是"大气在正面厚、越往边越薄"，本来也是这么回事。
         * ============================================================ */
        '  float rim = clamp(dot(normalize(vN), normalize(cameraPosition - vW)), 0.0, 1.0);',
        '  float edge = smoothstep(0.0, 0.45, rim);',
        '  float cloudMask = smoothstep(0.30, 0.85, rim);',
        /* v157.73：`* (1 + uIn*1.35)` —— 跨层瞬间把壳整体加浓，配合云片形成"云墙"；
           clamp 到 1，避免两层叠加后过曝成纯白块。 */
        /* v157.84：云纹乘 `uClean` —— 近景（agl<380）逐渐去掉成团的云，
           只留 0.08 的均匀底雾。0.92 的云权重与 0.08 的底雾是**两项**，别合并。 */
        '  float dens2 = dens * uClean;',
        '  float a = (dens2 * cloudMask * 0.92 + 0.08) * edge * ' + atmA().toFixed(3) + ' * uFade * (1.0 + uIn * 1.35);',
        '  if (a > 1.0) a = 1.0;',
        /* v158.80（老板「恒星光线逻辑，白天黑夜完善」）：云也要吃太阳。
           原来不管昼夜都是一层纯白 —— 夜里那层白就是"天上有块亮布"。
           现在按法线·太阳方向给 0.22~1.0 的亮度，夜面再往冷蓝偏一点。 */
        '  float _csd = dot(normalize(vN), normalize(uSunDirW));',
        '  float _clit = 0.22 + 0.78 * smoothstep(-0.12, 0.34, _csd);',
        '  vec3 col = mix(vec3(0.76, 0.80, 0.87), vec3(0.98, 0.99, 1.0), dens2) * _clit;',
        '  col = mix(col, col * vec3(0.72, 0.82, 1.10), (1.0 - smoothstep(-0.10, 0.30, _csd)) * 0.55);',
        '  gl_FragColor = vec4(col, a);',
        '}'
      ].join('\n'),
      transparent: true, depthWrite: false, side: THREE.FrontSide
    });
    M._sky = new THREE.Mesh(g, mat);
    M._sky.renderOrder = 22;
    M._skyMat = mat;
    scene.add(M._sky);

    /* ============================================================
     * v157.73（老板「如何做到拉近距离时穿越云层的感觉」）
     * ------------------------------------------------------------
     * 为什么不能只靠上面那层球壳：相机**穿过壳面**时，`edge = smoothstep(0, 0.45, rim)`
     * 必然归零（v156.34 为修自转闪烁定下的"轮廓处淡出"），那一刻壳是透明的 ——
     * 穿过去只会"少一层半透明"，不会有任何被云裹住的感觉。
     *
     * 所以补一层**云片**（Sprite）：铺在 R + ATM_H 上下约 ±0.6×ATM_H 的带子里，
     * 相机拉近穿层时，它们从镜头前一片片掠过 —— 这才是"在云里"的来源。
     *   · 固定在球面上（不跟相机走）：相机平移/缩放时才有透视掠过感；
     *   · 高度分 5 档错开：穿层是"一层一层"，不是同高一片；
     *   · 44 片、单片直径 ≈ R*0.09，unlit + depthWrite:false，成本与一片草相当；
     *   · 不参与任何判定、不遮操作，纯观感（与 v157.68「视野内不加渲染」不冲突：
     *     那些限制针对**地表探明度**那套几何，云在天上，且只在穿层的几秒里浓）。
     * ============================================================ */
    if (M._puffs) {
      scene.remove(M._puffs);
      M._puffs.traverse(function (o) {
        if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); }
      });
      M._puffs = null;
    }
    (function buildPuffs() {
      var grp = new THREE.Group();
      var tex = (function () {
        var S = 128, cv2 = document.createElement('canvas');
        cv2.width = S; cv2.height = S;
        var g2 = cv2.getContext('2d');
        /* 三团偏移的柔和斑叠成不规则云块 —— 单个径向渐变更像"雾球"，不像云 */
        function blob(cx, cy, rr, aa) {
          var gr = g2.createRadialGradient(cx, cy, 0, cx, cy, rr);
          gr.addColorStop(0, 'rgba(255,255,255,' + aa.toFixed(3) + ')');
          gr.addColorStop(0.55, 'rgba(248,250,253,' + (aa * 0.45).toFixed(3) + ')');
          gr.addColorStop(1, 'rgba(244,248,252,0)');
          g2.fillStyle = gr;
          g2.beginPath(); g2.arc(cx, cy, rr, 0, Math.PI * 2); g2.fill();
        }
        blob(S * 0.50, S * 0.52, S * 0.44, 0.85);
        blob(S * 0.29, S * 0.41, S * 0.29, 0.52);
        blob(S * 0.71, S * 0.57, S * 0.27, 0.48);
        var t = new THREE.CanvasTexture(cv2);
        t.minFilter = THREE.LinearFilter;      /* 云片近看就糊，不需要 mipmap */
        t.generateMipmaps = false;
        if (THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
        return t;
      })();
      var hC = atmH(), N = 44, gold = 2.399963;   /* 黄金角 → 球面均匀撒点 */
      for (var i2 = 0; i2 < N; i2++) {
        var y2 = 1 - (i2 + 0.5) / N * 2;
        var rr2 = Math.sqrt(Math.max(0, 1 - y2 * y2));
        var th2 = i2 * gold;
        var dir2 = [Math.cos(th2) * rr2, y2, Math.sin(th2) * rr2];
        /* 5 档高度错开：±0.48×hC 为主，另加 ±0.12×hC 的微扰 */
        var rad2 = R + hC + (i2 % 5 - 2) * hC * 0.24 + (i2 % 3 - 1) * hC * 0.08;
        var sp = new THREE.Sprite(new THREE.SpriteMaterial({
          map: tex, transparent: true, depthWrite: false, depthTest: true, opacity: 0
        }));
        sp.position.set(dir2[0] * rad2, dir2[1] * rad2, dir2[2] * rad2);
        var sc = R * (0.085 + (i2 % 7) * 0.007);
        sp.scale.set(sc, sc * 0.62, 1);        /* 压扁：云层是横着摊的，不是圆球 */
        sp.renderOrder = 21;
        grp.add(sp);
      }
      M._puffs = grp;
      scene.add(grp);
    })();
  }
  /* ============================================================
   * v158.80 天空（老板「恒星光线逻辑，白天黑夜完善」）
   * ------------------------------------------------------------
   * 病根：天空是 `scene.background` 一个**单色**（飞行态 0x0a1020、地表 0x8e97a4），
   *   与太阳方向毫无关系 —— 正对太阳飞是深蓝黑、背对太阳也是深蓝黑；
   *   晨昏线只有地面在变明暗，天上没有任何颜色过渡；夜面没有星星。
   *
   * 实现：一张 **128×64 的等距柱状贴图**当 `scene.background`，按当前
   *   「当地上方向 up」与「太阳方向 sunDir」**重新着色**（同一套公式），
   *   于是无论玩家站在哪、看向哪，背景的"地平线"都在当地地平线上。
   *
   * 为什么不用一个 BackSide 天空球（首版就是它，已退役）：
   *   实测无论 `renderOrder` 取 −1000 还是 1000、`depthTest` 开关怎么配，
   *   它都会整屏糊住地面（纯红实验：连脚下的星球都被盖掉）。天空球这条
   *   在 three 的透明/不透明分队列里没法稳定压到"所有物体之下"，
   *   而背景贴图天然在所有 3D 之前绘制、且不参与深度 —— 一次做对。
   *
   * 成本：只在 up / sunDir 变化超过阈值时重绘（8192 像素 ≈ 1ms），
   *   相机静止时一帧都不重绘。
   * ============================================================ */
  function buildSkyTex() {
    if (typeof THREE === 'undefined' || !scene) return null;
    try {
      var cv = document.createElement('canvas');
      cv.width = 256; cv.height = 128;   /* v158.80：192×64 时星点被双线性糊成灰雾，256 才能读出点 */
      var tex = new THREE.CanvasTexture(cv);
      tex.mapping = THREE.EquirectangularReflectionMapping;
      tex.colorSpace = (THREE.SRGBColorSpace != null) ? THREE.SRGBColorSpace : tex.colorSpace;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = false;
      if (M._skyTex && M._skyTex.dispose) { try { M._skyTex.dispose(); } catch (eD) { } }
      M._skyTex = tex; M._skyTexCv = cv;
      M._skyTexUp = null; M._skyTexSun = null;
      scene.background = tex;
      _skyTexTick(true);
      return tex;
    } catch (eSkyT) {
      /* 兜底：退回单色背景（老版本 canvas/Texture 异常时也不至于黑屏闪） */
      if (!scene.background || !scene.background.isColor) scene.background = new THREE.Color(0x0a1020);
      return null;
    }
  }
  M.buildSkyTex = buildSkyTex;

  /* 重绘背景贴图：force=true 强制；否则只在 up/sunDir 变化 > 阈值时重绘 */
  var _skyUpTmp = null;     /* 复用向量（模块作用域 —— 严格模式下未声明赋值会直接抛错） */
  function _skyTexTick(force) {
    var tex = M._skyTex, cv = M._skyTexCv;
    if (!tex || !cv || !cam || !M._sunDir) return;
    var L = cam.position.length() || 1;
    var up = _skyUpTmp || (_skyUpTmp = new THREE.Vector3());
    up.set(cam.position.x / L, cam.position.y / L, cam.position.z / L);
    var sun = M._sunDir;
    if (!force && M._skyTexUp && M._skyTexSun) {
      var d1 = Math.abs(up.x - M._skyTexUp[0]) + Math.abs(up.y - M._skyTexUp[1]) + Math.abs(up.z - M._skyTexUp[2]);
      var d2 = Math.abs(sun.x - M._skyTexSun[0]) + Math.abs(sun.y - M._skyTexSun[1]) + Math.abs(sun.z - M._skyTexSun[2]);
      if (d1 < 0.004 && d2 < 0.004) return;      /* 阈值内：一帧都不重绘 */
    }
    M._skyTexUp = [up.x, up.y, up.z];
    M._skyTexSun = [sun.x, sun.y, sun.z];
    var g = cv.getContext('2d');
    if (!g) return;
    var W = cv.width, H = cv.height;
    var img = g.createImageData(W, H);
    var data = img.data;
    var PI = Math.PI;
    for (var j = 0; j < H; j++) {
      /* 等距柱状：v=0 → 天顶（世界 +Y），v=1 → 底 */
      var phi = (j + 0.5) / H * PI;               /* 0..π */
      var dy = Math.cos(phi);
      var sp = Math.sin(phi);
      for (var i = 0; i < W; i++) {
        var th = (i + 0.5) / W * 2 * PI;          /* 0..2π */
        var dx = sp * Math.cos(th), dz = sp * Math.sin(th);
        var sunD = dx * sun.x + dy * sun.y + dz * sun.z;
        var upD = dx * up.x + dy * up.y + dz * up.z;
        /* ⚠️ 关键区分（首版就错在这）：`sunD` 是"这个天空方向离太阳多近"，
           **不是**太阳高度。昼夜必须由**太阳相对当地地平的仰角**
           `sunElev = dot(up, sunDir)` 决定 —— 它全局只有一个值。
           首版拿 sunD 当昼夜判据 → 背对太阳的天空被判成"夜"，整片发黑。 */
        var sunElev = up.x * sun.x + up.y * sun.y + up.z * sun.z;
        var day = _ss(-0.14, 0.22, sunElev);
        var horiz = Math.pow(1 - Math.min(1, Math.abs(upD)), 3);
        /* 昼：天顶深蓝 → 地平线灰蓝；夜：近黑 + 冷蓝底 */
        var r = (0.125 + (0.615 - 0.125) * horiz) * day
              + (0.012 + 0.020 * horiz) * (1 - day);
        var gg = (0.255 + (0.705 - 0.255) * horiz) * day
              + (0.018 + 0.030 * horiz) * (1 - day);
        var bb = (0.470 + (0.805 - 0.470) * horiz) * day
              + (0.034 + 0.052 * horiz) * (1 - day);
        /* 晨昏暖带：太阳贴地平线（|sunElev| 小）时，**朝太阳那一侧的地平线**泛橙。
           深夜（sunElev < −0.4）不暖 —— 否则整片夜空发橙。 */
        var dusk = Math.exp(-Math.abs(sunElev) * 4.2) * horiz
                 * _ss(-0.42, -0.05, sunElev) * _ss(-0.15, 0.85, sunD);
        r += 0.68 * dusk; gg += 0.30 * dusk; bb += 0.10 * dusk;
        /* 太阳盘（≈1°）+ 光晕：只在真正看得见太阳的方向 */
        if (sunD > 0.99955) {
          var k = Math.min(1, (sunD - 0.99955) / 0.00031);
          r += 2.40 * k; gg += 2.28 * k; bb += 2.02 * k;
        }
        var halo = Math.pow(Math.max(0, sunD), 260) * 0.55 * day;
        r += halo; gg += 0.86 * halo; bb += 0.66 * halo;
        /* 星点：只在地平线以上、且只在夜面 */
        if (day < 0.35 && upD > 0.06) {
          var hsh = Math.sin((i * 12.9898 + j * 78.233) * 43758.5453) * 0.5 + 0.5;
          if (hsh > 0.9935) {
            var sb = (0.45 + 0.55 * ((hsh * 137) % 1)) * (1 - day);
            r += sb; gg += sb; bb += sb * 1.05;
          }
        }
        var o = (j * W + i) * 4;
        data[o] = Math.max(0, Math.min(255, r * 255));
        data[o + 1] = Math.max(0, Math.min(255, gg * 255));
        data[o + 2] = Math.max(0, Math.min(255, bb * 255));
        data[o + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    tex.needsUpdate = true;
  }
  /* 内部用：GLSL smoothstep 的 JS 版（只给天空配色用，别拿去算产品逻辑） */
  function _ss(a, b, x) {
    var t = (x - a) / (b - a);
    if (t < 0) t = 0; else if (t > 1) t = 1;
    return t * t * (3 - 2 * t);
  }
  M._skyTexTick = _skyTexTick;


  M.buildSkyClouds = buildSkyClouds;

  /* v157.71（老板「地图上各种地块颜色，根本分不清是什么」）：
   * 这里**不再另写一份**地形色。唯一来源 = DATA.TERRAIN[t].color，
   * 七色已在 data.js 按 v45 老板拍板的「色相拉开 / 明度分档 / 饱和度兜底」重排。
   * 旧本地字面量的病根：plain/desert 32.1、zhaoze/forest 亮度差 3.2，
   * 又与 2D TERRAIN_TINT、面板 DATA.TERRAIN.color 三套口径互不一致。
   * bundle 顺序 core → war → ui，data.js 在 core，此处 GAME.DATA.TERRAIN 已就绪；
   * 单模块加载 / 测试桩缺 DATA 时只兜一个 plain，正常路径永远走派生。 */
  var TERRAIN_RGB = (function () {
    var D = (GAME.DATA && GAME.DATA.TERRAIN) || {}, out = {};
    Object.keys(D).forEach(function (k) {
      var h = D[k] && D[k].color;
      if (typeof h !== 'string' || h.length !== 7 || h.charAt(0) !== '#') return;
      out[k] = [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
    });
    if (!out.plain) out.plain = [170, 214, 186];
    return out;
  })();
  M.terrainRGB = TERRAIN_RGB;

  /* ============================================================
   * v155c（老板：「颜色有点死板，对比也差，稍微精细一点」）
   * ------------------------------------------------------------
   * 改前：一个类型一个纯色 → 整片同色（死板），类型交界是硬切（对比突兀）。
   * 现在每个格子算颜色时叠四层，**只调明暗/微色相，不换类型色**：
   *   ① 海拔明暗   —— 谷地压暗、高处提亮（山体起伏看得出来）
   *   ② 坡度阴影   —— 陡坡压暗（侵蚀感，像打了侧光）
   *   ③ 气候微调   —— 热偏暖、冷偏青、湿偏绿、干偏黄（同一类型也有区域差异）
   *   ④ 邻域平滑   —— 与相邻格平均两步（类型交界自然过渡，不再是拼贴）
   * 最后再叠一点高频颗粒（近看不糊）。
   * ============================================================ */
  var _cellCol = null, _cellColVer = '';
  /* v157.86：`_cellColorSoft` 每次调用顺手写出这三个值（顶点→格映射），
     buildGlobe 循环读取后存成 `M._globeVtxCell`，供已探索提亮使用。 */
  var _lastSoft = { ci0: -1, ci1: -1, t: 0 };
  function buildCellColors() {
    /* ============================================================
     * ⛔ v158.84 实机测评抓到（死法①「同一个量两套来源」）
     * ------------------------------------------------------------
     * 上一版读的是 `GAME.sphere`（**逻辑球面 = 玩家母星**），而 map3d 渲染的是
     *   `SP`（= `GAME.mapSphere`，地图正在看的星球，见 381 行与 `surfDef`）。
     * 后果（实机 5 张表面图一模一样）：切到荒漠/红巨星/悬浮群岛后，
     *   底色仍是母星的类地地形（海还是海、绿岸还是绿岸），
     *   只叠了一层 `_surfTint`（±20% 的乘子）—— 玩家根本看不出换了星球。
     * 修：颜色源必须与**渲染的球**同源 → 一律用 `SP`。
     * ============================================================ */
    var SPn = SP || GAME.mapSphere;
    if (!SPn || !SPn.cells) return;
    /* v158.76：版本串带上**表面类型** —— 同一 seed 换成"水世界"要重算配色 */
    var ver = (SPn.seed3 ? SPn.seed3() : 0) + '|' + SPn.cells.length + '|' + (SPn._emax || 0)
      + '|' + M.surfKind();
    if (_cellCol && _cellColVer === ver) return;
    var n = SPn.cells.length, T = SPn._terr || {};
    var _surfTint = (M.surfDef() || {}).tint || [1, 1, 1];
    var alt = T.alt || null, sl = T.slope || null, heat = T.heat || null, wet = T.wet || null;
    var col = new Float32Array(n * 3);
    for (var i = 0; i < n; i++) {
      var c = SPn.cells[i]; if (!c) continue;
      var base = TERRAIN_RGB[c.type] || TERRAIN_RGB.plain;
      var r = base[0], g = base[1], b = base[2];
      /* ① 海拔明暗：0.2 为基准，海拔每高 0.1 提亮 5%，低处压 4% */
      var a = alt ? alt[i] : 0.2;
      var kA = 1 + (a - 0.2) * 0.55;
      /* ② 坡度阴影：越陡越暗（最多 −22%） */
      var sv = sl ? sl[i] : 0;
      var kS = 1 - Math.min(0.22, sv * 0.38);
      var k = kA * kS;
      r *= k; g *= k; b *= k;
      /* ③ 气候微调（很小，但能让同类有层次） */
      if (heat) {
        var hh = heat[i] - 0.5;
        r += hh * 16; g += hh * 6; b -= hh * 10;
      }
      if (wet) {
        var ww = wet[i] - 0.5;
        g += ww * 10; b += ww * 4; r -= ww * 6;
      }
      /* ⑤ v158.76：表面配色乘子（红巨星偏红、水世界偏青、荒漠偏暖、悬浮群岛偏蓝）
         —— 只乘不改，地类表仍是唯一色源；>255 由 Float32 顶点色在着色器里夹紧。 */
      var _tn = _surfTint || [1, 1, 1];
      col[i * 3] = r * _tn[0]; col[i * 3 + 1] = g * _tn[1]; col[i * 3 + 2] = b * _tn[2];
    }
    /* ④ 邻域平滑：两轮，每轮向邻居平均靠 35%（类型交界因此有过渡） */
    var adj = SPn.adj;
    if (adj) {
      for (var pass = 0; pass < 2; pass++) {
        var next = new Float32Array(col);
        for (var j = 0; j < n; j++) {
          var an = adj[j]; if (!an || !an.length) continue;
          var ar = 0, ag = 0, ab = 0, m = 0;
          for (var q = 0; q < an.length; q++) {
            var nb = an[q]; if (!SPn.cells[nb]) continue;
            ar += col[nb * 3]; ag += col[nb * 3 + 1]; ab += col[nb * 3 + 2]; m++;
          }
          if (!m) continue;
          var wgt = 0.35;
          next[j * 3] = col[j * 3] * (1 - wgt) + (ar / m) * wgt;
          next[j * 3 + 1] = col[j * 3 + 1] * (1 - wgt) + (ag / m) * wgt;
          next[j * 3 + 2] = col[j * 3 + 2] * (1 - wgt) + (ab / m) * wgt;
        }
        col = next;
      }
    }
    _cellCol = col; _cellColVer = ver;
  }
  M._buildCellColors = buildCellColors;
  M.cellColorOf = function (ci) {
    buildCellColors();
    if (!_cellCol || ci == null || ci < 0) return null;
    return [_cellCol[ci * 3], _cellCol[ci * 3 + 1], _cellCol[ci * 3 + 2]];
  };

  /* ============================================================
   * v157.75（老板「高空中看地块边界锯齿状，一种比较别扭的渲染方式」）
   * ------------------------------------------------------------
   * 病根：globe 顶点色是**每顶点硬取最近格**（`SP.nearestCell` → `cellColorOf`），
   * 于是每种地形都成了「一块块六边形硬边色块」—— 高空看就是拼贴 + 锯齿。
   * 改法：取最近格 c0 与**次近邻格** c1（必在 `SP.adj[ci0]` 里，六边形邻接，最多 6 次点积），
   * 按「谁更近」插值：格边界处两者等距 → t≈0.5（自然过渡），格心处 c0 独占 → t≈0。
   * ⚠️ 只给 globe 顶点用（`sphBiome` 的 soft 分支）；**地表近景仍走硬边** ——
   *    那里地块本来就是六边形拼的，糊了反而看不出「我站在哪一格」。
   * ============================================================ */
  function _cellColorSoft(d, ci0, dot0) {
    /* ⚠️ 不要在这里调 `M.cellColorOf()` —— 它每次都走一遍 `buildCellColors()`
       的版本缓存校验（拼三段字符串再比），99846 顶点 × 2 次会把首屏构建拖慢到
       出现「正在构建星球…100%」卡住。直接读已经建好的 `_cellCol` 数组。 */
    /* ============================================================
     * ⛔ v158.84 实机测评抓到的真 bug（比"慢一拍"严重得多）
     * ------------------------------------------------------------
     * 上一版是 `if (!_cellCol) buildCellColors();` —— **只判空、不判版本**。
     * 后果：换星球/换表面后 `_cellCol` 非空 → 直接拿**上一颗星球的配色**去烘图集，
     *   于是"荒漠/红巨星/水世界"五张图长得一模一样（实测图集首像素三次都是
     *   同一个 [55,117,70] 绿），而 `cellColorOf` 因为自己会走版本检查反而是对的
     *   —— 两条读路径拿到两套颜色，正是死法①「同一个量两套来源」。
     * 修：`buildCellColors()` 自带版本串比对（命中即 return，成本≈拼 4 段字符串），
     *   在这里无条件调一次即可 —— 命中时零开销，未命中才重算。
     * ============================================================ */
    buildCellColors();
    if (!_cellCol) return null;
    var c0 = [_cellCol[ci0 * 3], _cellCol[ci0 * 3 + 1], _cellCol[ci0 * 3 + 2]];
    var adj = SP.adj && SP.adj[ci0];
    if (!adj || !adj.length) return c0;
    var best = -2, bj = -1;
    for (var i = 0; i < adj.length; i++) {
      var cc = SP.cells[adj[i]];
      if (!cc || !cc.dir) continue;
      var dt = cc.dir[0] * d[0] + cc.dir[1] * d[1] + cc.dir[2] * d[2];
      if (dt > best) { best = dt; bj = adj[i]; }
    }
    if (bj < 0) { _lastSoft.ci0 = ci0; _lastSoft.ci1 = -1; _lastSoft.t = 0; return c0; }
    var c1 = [_cellCol[bj * 3], _cellCol[bj * 3 + 1], _cellCol[bj * 3 + 2]];
    var a0 = Math.max(1e-6, 1 - dot0), a1 = Math.max(1e-6, 1 - best);
    var t = a0 / (a0 + a1);                     /* 格边界 ≈0.5 / 格心 ≈0 */
    /* v157.75b（实机教训）：`buildCellColors` 已经在**格级别**做过两轮 35% 邻域平滑，
       顶点级再混满 0.5 等于平滑两次 —— agl=110 整屏糊成一片、没有层次。
       限到 0.28：边界台阶软化一半，地块内部的明暗/纹理留住。 */
    t = Math.min(t, 0.5) * 0.56;
    /* v157.86：顺手把「顶点→最近格/次近格/混合权重」写出去 —— buildGlobe 用它
       做**已探索提亮**的顶点级软插值（不自算第二遍 nearestCell，零额外成本）。 */
    _lastSoft.ci0 = ci0; _lastSoft.ci1 = bj; _lastSoft.t = t;
    return [c0[0] + (c1[0] - c0[0]) * t,
            c0[1] + (c1[1] - c0[1]) * t,
            c0[2] + (c1[2] - c0[2]) * t];
  }

  /* v158.8：sphBiome 每次调用把「实际用到的最近格」写到这里，
     _surfTerrainGeo 读它回写增量缓存，避免未命中时重复 nearestCell。 */
  var _lastBiomeCi = -1;
  function sphBiome(e, dy, d, soft, ciHint) {
    var s = seed3(), P = SP.PLANET || {};
    var t = 'lake';
    /* v158.8：`ciHint` 是调用方提供的「上一顶点最近格」缓存命中值。
       命中时跳过 `SP.nearestCell` 全查（规则网格增量缓存的关键）。 */
    var ci = (ciHint != null && ciHint >= 0) ? ciHint
           : ((SP.nearestCell && d) ? SP.nearestCell(d) : -1);
    _lastBiomeCi = ci;
    try {
      if (ci >= 0 && SP.cells && SP.cells[ci] && SP.cells[ci].type) t = SP.cells[ci].type;
      /* v157.92d：**按高程纠正"水格却在水面之上"的配色**
         存在"类型标成 lake、高程却是正的"格子 —— 它们被涂成湖蓝、又高过水面，
         视觉上就是海里冒出一块浅蓝小岛（老板「海水露底」的残余）。*/
      /* ⚠️ 只改 t 不够：下面 `cc`（平滑格色）会覆盖它 —— 首版就栽在这，
         实机把水染红才看清"那块是水面的洞"。所以这里必须把 cc 一起清掉。*/
      if (t === 'lake' && e > 0.004) { t = 'plain'; cc = null; }
      else if (e >= 0) t = 'plain';
    } catch (eCt) { t = e < 0 ? 'lake' : 'plain'; }
    /* 用**平滑后的格色**（含海拔/坡度/气候/邻域过渡） */
    var cc = null;
    if (ci >= 0) {
      if (soft && d && SP.cells[ci] && SP.cells[ci].dir) {
        var _d0c = SP.cells[ci].dir;
        var _dot0 = _d0c[0] * d[0] + _d0c[1] * d[1] + _d0c[2] * d[2];
        cc = _cellColorSoft(d, ci, _dot0) || M.cellColorOf(ci);
      } else cc = M.cellColorOf(ci);
    }
    var m = cc ? [cc[0], cc[1], cc[2]] : (TERRAIN_RGB[t] || TERRAIN_RGB.plain).slice();
    /* 高频颗粒（近看木有塑料感；只调亮暗不改色） */
    if (d) {
      var hi = (fbm3(d, 52.0, s + 733) - 0.5);
      var k = 1 + hi * 0.10 * (P.detail == null ? 0.7 : P.detail);
      /* ============================================================
       * v160.1（老板第 7.4 条 · 第四节「低频宏观色斑（30–100 m 的 fbm 叠进
       *   顶点色）：空中看不出版块感」）
       * ------------------------------------------------------------
       * 病根：现在的色块是**按 5.6m 格上色**（`cellColorOf`），空中看就是
       *   "方块地图"——相邻格之间只有 `_cellColorSoft` 的一点点过渡，
       *   没有跨越几十格的大尺度明暗变化。
       * 加法：两层低频 fbm（波长 ≈170m / 75m，按 R=300 换算 f=11 / 25），
       *   只调明暗（±9% / ±5%），不改色相 —— 大尺度起伏负责"地景感"，
       *   不负责"换生态"（换生态是 `sphBiome` 的 t 分支的事）。
       * 为什么两层而不是一层：单层会被看成"一个大亮斑"；
       *   两层不成整数倍（11 / 25）才不会叠出明显周期。
       * ============================================================ */
      var mac = (fbm3(d, 11.0, s + 991) - 0.5) * 0.18
              + (fbm3(d, 25.0, s + 992) - 0.5) * 0.10;
      k *= (1 + mac * (P.detail == null ? 0.7 : P.detail));
      m = [m[0] * k, m[1] * k, m[2] * k];
    }
    if (t === 'lake') {
      /* ============================================================
       * v158.79（老板「目前视野周围还是有一圈这个暗影」）
       * ------------------------------------------------------------
       * 病根：水深压暗的**过渡只有 0.35 米**——刚从岸边往外 0.35m 就压到最暗，
       *   于是岸线外立刻出现一条锐利的暗边，沿海岸绕岛一圈。低空机位下
       *   （AGL 20~30m、视线接近掠射）这条边被拉宽成"视野周围一圈暗影"。
       * 现在：过渡拉到 2.5m（浅滩→深水是渐变），幅度 0.30→0.16（暗得不刺眼）。
       * 两个数都是**配色量**，不是物理量 —— 目标是"看得出水深，但读不出边"。
       * ============================================================ */
      var dep = Math.max(0, Math.min(1, -e / 0.35));
      m = [m[0] * (1 - dep * 0.30), m[1] * (1 - dep * 0.26), m[2] * (1 - dep * 0.18)];
    }
    return [Math.max(0, Math.min(255, Math.round(m[0]))), Math.max(0, Math.min(255, Math.round(m[1]))), Math.max(0, Math.min(255, Math.round(m[2])))];
  }

  var R3, scene, cam, globe, water, tiles, wcv, built = false, _tileSub = 0;
  var axisRoot = null;                                  /* v156.52：穿过球心的南北虚拟轴 */
  /* v156.47（老板「目前相机固定对准星球球心，要求自由相机」）——
     lookYaw / lookPitch 是**朝向相对球心的偏移**，默认 0 = 仍看球心。
     位置依旧受球壳约束（不钻地），自由的是**视线**：右键拖拽把视线偏出去，
     于是贴地时能看地平线、能抬头看天 —— 这是轨道相机做不到的。 */
  var camO = { yaw: 0.8, pitch: 0.42, dist: R * 2.9, lookYaw: 0, lookPitch: 0,
    quat: null, dir: null, _euler: null };   /* v156.54：quat = 相机朝向**唯一真相**（含 roll）；yaw/pitch/dir 都是派生值 */
  M.camO = camO;                                          /* 暴露以便脚本/调试设视角 */
  /* v90.98（老板）：**地图视野缩放**区间（与滚轮/缩放条同源）。
     dist = 相机到球心距离：越小越近 = 视野越小；越大越远 = 视野越大。 */
  /* ============================================================
   * v92.242（老板：「无支点，仅规定一个最大空间 —— 以星球中心为球心、
   *                 星球 50 倍半径为半径的自由空间」）
   * ------------------------------------------------------------
   * 相机可去的地方 = 以球心为中心、半径 **50R** 的球：
   *   内界 1.02R（不让相机钻进星球里面，钻进去只能看见内壁/黑），
   *   外界 50R（老板指定的最大空间）。
   * 距离从此**一律以球心为基准**（旧代码里总览按球心、贴地按格子，两套口径混用）。
   * ============================================================ */
  /* ============================================================
   * v156.47：内界从 R*1.02 抬到 R*1.15 —— **1.02 是钻进地形里**。
   * ------------------------------------------------------------
   * 原注释写「内界：贴着地表」，但地形本身有高度（起伏几十单位），
   * 相机在 R*1.02（离球心只多 6 单位）时已经在地壳内部：背面剔除后，
   * 屏幕上只剩省界细线和一片暗色 —— 实测截图确认（见 probe_freecam）。
   * 实测对照：1.05 = 全暗（在内部）/ 1.15 = 地表清晰、地平线可见 / 1.6 = 最佳低空视角。
   * 这个 bug 一直存在，但**只有在自由相机下才看得见**（轨道相机永远俯视，
   * 拉到最近也是从上方看，不会贴到地面）。
   * ============================================================ */
  /* ============================================================
   * v157e：**自转开关**（老板：「出一个按钮"自转"，点击开启或关闭自转」）
   * ------------------------------------------------------------
   * ⛔ v157.83 改默认（老板「球体不是跟着鼠标走，而是乱滚」的体感来源之一）：
   *   原来默认开，60 秒一圈 —— 玩家没点任何按钮，球就一直在慢慢漂；
   *   他刚看了一会儿再拖鼠标，第一帧还要"对上"自转后的角度。
   *   这与老板 v157.34 立的口径直接冲突：「位置与朝向都只由玩家改」。
   *   现在**默认静止**，想看自转点一下「🌏 自转」（按钮仍在，一键恢复）。
   * 关掉就是真的不动 —— 不再有"静止 10 秒它自己又转起来"那种猜不透的行为。
   * 地表模式下**永远不转**（见 _spinTick）：人站在地上，星球转 = 画面转。
   * ============================================================ */
  /* v157.101（老板 2026-11-22「我能接受。请实现我的意图」）——
     **轨迹球相机**：允许翻过极点、允许 roll。关掉即回到转台（yaw/pitch）老行为。*/
  M.CAM_TRACKBALL = true;
  /* v158.0（P0 大世界）：玩家化身 + 第三人称跟随。
     PLAYER_AVATAR 是总开关（关掉即回到 v157 点格传送 + 轨道相机）；
     FOLLOW 是当前是否处在跟随态（Tab 进出），不写 camO 任何字段 ——
     这样退出跟随时轨迹球姿态逐位还原，零跳变。 */
  M.PLAYER_AVATAR = true;
  M.FOLLOW = false;
  /* v158.2（P2 大世界）：街区层总开关。关掉即回到 v158.1 的"格子模型 + 面板"，
     街区几何不建、相机不覆盖、位姿不动。 */
  M.DISTRICT = true;
  /* v158.3（P3 大世界）：载具层总开关。关掉后街区步行/上马入口全部失效，
     回到 v158.2 的纯步行街区；不改 P0/P1/P2 任何状态与位姿。 */
  M.VEHICLE = true;
  /* v158.4（P4 大世界）：NPC 生态层总开关。关掉后街区照常，只是街上没人、
     E 键不弹对话/战斗提示；不改 P0~P3 任何状态与位置锚。 */
  M.NPC = true;
  /* v158.6（P5-b 大世界）：任务链引导层总开关。关掉后引导链停摆，
     其余照常；不改 P0~P4 任何状态、位置、输入分派。 */
  M.QUEST = true;
  /* v158.14（老板「人物如何走动，我至今没有发现操作选项」）：
     站在城市格上进人物视角时，**自动落到街区**（city 层）。
     原因：球面城格画的是堡垒/城墙模型，不是可行走空间 —— 人站进去是埋在墙里，
     实测"进了人物视角只看到一堵墙"，自然以为没有移动功能。街区本来就是
     城里的可行走层（有街道/居民/载具），这里跟面板「🚶 走进街区」走同一个
     GAME.district.enter 出口，只省掉一次点击。关掉即回到 v158.13 原状。 */
  M.AUTO_DISTRICT = true;
  M._avatarClock = 0;
  /* ============================================================
   * v158.63（老板「去除下方菜单"自转"，星球总以现实世界 12h 每自转一周自转」）
   * ------------------------------------------------------------
   * 自转不再是**玩家开关**，而是世界常量：12 小时一圈（43200 秒）。
   *   · 底栏「🌏 自转 / ⏸ 停转」按钮、`M.spinOn`、`M.setSpin`、星球生成参数
   *     `spinSec`（连同设置页「自转周期」滑杆）**整条退役** —— 留着就成了
   *     "有两处能改自转"的第二口径；
   *   · 角速度 0.0083°/s：一分钟 0.5°，真实行星的量级，拖动/飞行时完全
   *     察觉不到打架，所以不再需要"操作后 1.5 秒让路"的停顿判定。
   * ⛔ 退役：`M.spinOn` / `M.setSpin`（底栏按钮的唯一读者，随按钮一起删）。
   * ============================================================ */
  M.SPIN_SEC = 43200;        /* 自转周期（秒/圈）= 现实 12 小时 */

  /* ⛔ v157.32：原先这里写 `M.ZOOM_MIN = R * 0.95`（下方 603 行又改成 R+眼高）——
     两处赋值就是第二份口径，删掉这一份，只留下方与真实下限对齐的那个。 */
  M.R = R; M.HSC = HSC;                                   /* 暴露给自检/探针（对外只读口径） */
  /* v156.50：**离地最低高度**（世界单位）。山高≈40，取 30 时平原离地 30、山上自动抬到 30+，不穿模。
     ⚠️ v157b 起**不再使用** —— 它就是"永远俯视"的根源（强制离地 30 米，俯角压不平）。
     保留常量只为兼容旧探针。 */
  M.CAM_MIN_AGL = 30;
  /* ============================================================
   * v156.72 地表模式（老板「拉进放大地面后进入地面场景」）
   * ------------------------------------------------------------
   * 关键发现：cam 本来就是 **PerspectiveCamera(42)** —— 不是正交。
   * 所以"拉近就是放大后的地图"不是投影的问题，而是两条约束卡着：
   *   ① CAM_MIN_AGL=30 强制离地 30，永远俯视；
   *   ② 视线被钉在**球心方向**，贴地时就是垂直往下看。
   * 把这两条在地表模式下解开，球面曲率会自然给出地平线 —— 这就是
   * 无人深空/戴森球那种"站在星球上"的观感来源，不需要切换场景。
   * ============================================================ */
  M._surf = false;
  M.SURF_EYE = 1.7;        /* 人眼高（世界单位 ≈ 米）—— 老板：一个人眼高度 */
  /* v157.35（P0-A1）：**地表可见性判据用的地形高** —— 只在玩家主动缩放那一刻更新
     （滚轮 / 滑块 / 进地表），平移期间冻结。
     为什么冻结：每帧跟地形 = 走过山忽实忽虚；用绝对海拔 = 站在高地上永久半透明。
     冻结之后两条都躲开了：贴地 agl≈眼高（不管地形多高），平移不改数（不闪）。 */
  M._fadeGround = 0;
  /* ⛔ v157.32（老板「缩小放大之后位置跳变」的排查副产物）：
     ZOOM_MIN 原来是 R*0.95 = 285，而相机真实下限是 `R + 眼高` = 301.7 ——
     于是**滑块最底下的 1.4% 是死区**：拖到 0 相机不动，松手 thumb 又弹回 0.014，
     看着就是"缩到底之后跳一下"。这里让 ZOOM_MIN 与真实下限同一个数，死区消失。 */
  M.ZOOM_MIN = R + M.SURF_EYE;
  M.SURF_PITCH = 0.10;     /* 保留：旧调用方还在读 */
  /* v157b：两档的分界（离地高度）与贴地时的注视距离。
     AGL_SURF=55 ≈ 15 格高：超过它就看不出地砖纹理了，视线往下砸，
     正好接上轨道视角的"看球心"。 */
  M.AGL_SURF = 55;
  M.SURF_LOOK0 = 40;

  /* ============================================================
   * v157b：**地表状态的唯一施加点**（副作用全在这里）
   * ------------------------------------------------------------
   * 谁来决定"现在是不是地表"？—— 只有 placeCamera 根据**离地高度**决定，
   * 所以这里单独拆出一个纯副作用函数 `_applySurf(on)`：
   * 换背景、退地图符号、建/拆近景层。
   * `M.surfaceMode(on)` 退化为"把相机高度推到对应区间"的便捷入口（给探针用），
   * UI 不再需要按钮 —— 老板：「不需要特别按钮」。
   * ============================================================ */
  /* ============================================================
   * v157r（老板：「高度下降时有一个场景突变（地面凸显，花草树木出现），
   *        有点突兀，能不能平滑过渡，由虚转实」）
   * ------------------------------------------------------------
   * 病根：`rebuildSurf` 建完就是**全不透明**，拉远时 `destroySurf` 又是**瞬间拆掉**——
   * 两个方向都是硬切，所以一格滚轮之间"地面、树、草"凭空出现。
   *
   * 改法：给地表层一个**总透明度 `_surfFade`**，
   *   · 进地表：先建层但 fade=0（完全看不见），随**离地高度**递减而升到 1；
   *   · 出地表：不立刻拆，先把 fade 降到 0 再 destroy。
   * 为什么绑"离地高度"而不是固定时长：玩家慢慢滚轮时它就该慢慢变实，
   * 猛拉到底时它自然快——跟手的过渡永远比定时动画自然。
   *
   * 地形/地砖/线/树/草是**各自的材质**，统一在这里乘一个系数；
   * 原始 opacity 记在材质的 `_fadeBase` 上（材质每次重建都是新的，不会串）。
   * 背景色也一起插值（深空 ↔ 天空色）——它是"突变感"的另一半来源。
   * ============================================================ */
  var _surfFade = 0;                 /* 0=全虚 1=全实 */
  var _surfKillPending = false;      /* 已退出地表但还有余影，等淡完再拆 */
  var _skySurf = null, _skyDeep = null;

  /* ⛔ v157.36（P0-A2）：**地表可见性与"模式"脱钩** —— 先把阈值推到模式切换之外。
     ------------------------------------------------------------
     病灶：原 FADE_FAR = 55 **与切离地表模式的 AGL_SURF = 55 是同一个数**，于是顺序反了：
       54m 还是地表模式、fade 已近 0（看不见地面）→ 55m 地面没了 → 62m 才切模式。
       中间 7 米是"看不见地面、却还能点格子"的怪状态。
     改法：NEAR 10→70、FAR 55→130。地表在**切模式之后**才继续淡出，
       于是"看不见地面却还在地表模式"这段区间被消除（55m 时 fade 仍是 1）。
     保留 FADE_FAR=130 而不是更大：130m 处 44 米半径的地表只占画面很小一块，
       再大就成"贴片浮在球上"，且超过 130m 后地图符号必须接管（A2-1 待验）。
     */
  /* v158.75（老板第 3 条）：轨道 ↔ 地表机位的**过渡带**（离地 m）。
     上端 = AGL_SURF(55) + AGL_HYST(7) = 62（刚判出地表的那一刻）；
     下端 38 —— 40 米左右已经是"人站着看前方"的观感，再往下插值没有意义。
     带内相机沿"先垂直下降、再向后让开"的弧线走（见 _mixCam75）。 */
  M.CAM_BLEND_HI = 62;
  M.CAM_BLEND_LO = 38;
  M.SURF_FADE_NEAR = 40;             /* 离地 ≤40 米：全实（原来 10 米就开始虚，走在哪都发虚） */
  /* 过渡带起点取**切换点本身**（AGL_SURF=55），不是更近的值：
     实测取 50 时，45 米高度上 fade 只有 0.04 —— 那一段画面是 globe 的
     模糊色块（99846 顶点近看没细节），"糊得很难看"。从 55 起算，
     45 米处已有 0.22，地表层一进场就开始浮现。 */
  M.SURF_FADE_FAR = 62;              /* 离地 ≥62 米：全虚 = AGL_SURF(55) + 滞后(7) —— 恰好在切模式前淡完 */
  M.SURF_FADE_K = 0.10;              /* 每帧逼近系数：约 0.4 秒收敛 */

  /* 把当前 fade 写到所有材质与背景上 */
  function _surfApplyAlpha(f) {
    if (scene && M._skyKeep != null) {
      if (!_skyDeep) _skyDeep = new THREE.Color(M._skyKeep);
      if (!_skySurf) _skySurf = new THREE.Color(0x8e97a4);
      /* v158.80：背景现在是**天空贴图**（按太阳方向程序生成）——
         这里只对"还是单色"的兜底情况做旧插值，绝不把贴图换成 Color。 */
      if (scene.background && scene.background.isColor) {
        scene.background.copy(_skyDeep).lerp(_skySurf, f);
      }
    }
    if (!SR || !SR.root) return;
    /* fade≈0 时整组跳过：省掉几千个半透明图元的排序与混合 */
    SR.root.visible = f > 0.004;
    if (!SR.root.visible) return;
    SR.root.traverse(function (o) {
      var m = o.material;
      if (!m) return;
      var mats = Array.isArray(m) ? m : [m];
      for (var i = 0; i < mats.length; i++) {
        var mm = mats[i];
        if (!mm) continue;
        if (mm._fadeBase == null) {
          mm._fadeBase = (mm.opacity == null) ? 1 : mm.opacity;
          mm._fadeDW = (mm.depthWrite !== false);
        }
        mm.transparent = true;
        mm.opacity = mm._fadeBase * f;
        /* 全实时恢复原 depthWrite：否则地面和树会互相"透"过来 */
        mm.depthWrite = (f > 0.995) ? mm._fadeDW : false;
      }
    });
  }

  /* 每帧推进 fade（在 placeCamera 之后调用，因为要用它算出的 _agl） */
  function _tickSurfFade() {
    /* ⛔ v157.36（P0-A2）：**阈值收进"地表模式区间"内**，但可见性仍归模式管。
       ------------------------------------------------------------
       试过让地表跨模式存在（把这里的 `if (M._surf)` 去掉），实测无效：
       离开地表模式时地表层会被 `destroySurf()` 销毁，`buildSurf` 只在 `M._surf` 时调用，
       所以轨道模式下 SR 恒为 null，fade 永远读 0。要真做到"跨模式存在"，
       得在轨道模式下每帧维护几何与中心格 —— 62 米以上它只占画面一小块，
       用这个代价换那点面积，G3 不过，放弃。
       改为：把 NEAR/FAR 收进"地表模式"的区间（40 / 62），于是
         · 10~55 米这段"走到哪地面都半透明"的老毛病消失（NEAR 从 10 提到 40）；
         · 地表在**切模式之前**就淡完（FAR=62 = AGL_SURF 55 + 滞后 7），
           不再有"看不见地面却还在地表模式"的怪状态。 */
    var t = 0;
    var aglE = -1;                       /* 分档/预览共用的"有效高度" */
    if (M._surf) {
      /* ⛔ v157.35（P0-A1）：判据 = 海拔 − **快照地形高**（不是每帧地形，也不是裸海拔）。
         ------------------------------------------------------------
         两个错都试过了：
           · 每帧 agl（v157.22）：走过山忽实忽虚 —— 因为地形高每帧在变；
           · 裸 _rAlt（v157.31）：是**绝对海拔**，站上 25 米丘陵时判据算出 26.7 米
             → 地表立刻半透明（地形越高地面越虚，与操作无关）。
         现在把地形高降级成**输入时的快照**（与 camFloorAt 同一时机，见 wheel / setZoom /
         _applySurf）。于是：贴地 agl ≈ 眼高（多高的地形都一样清晰）；
         平移期间一个数都不动；只有玩家主动缩放才改判据。 */
      var _altN = (M._rAlt != null) ? M._rAlt : (M._agl || 0);
      var _gh = M._fadeGround || 0;
      aglE = Math.max(0, _altN - _gh);
      /* 建造模式机位更高（28 米），全实范围必须跟着放宽 ——
         否则一进建造模式地砖就半透明，方格看着发虚。 */
      var f0 = (M.mode === M.MODE_BUILD) ? Math.max(M.SURF_FADE_NEAR, 35) : M.SURF_FADE_NEAR;
      /* ============================================================
       * v158.48（老板「相机在海拔 60-40 之间，景物加载有跳变」）：规则变更 ——
       * 淡入窗口从「40 ~ 切模式高度(62)」扩成统一 **40 ~ 70**：
       *   出地表（62m 切模式）时还有 ~0.2 余影，继续淡到 70 才消失 ——
       *   与轨道态预览（下方 else 分支）同一条曲线，进出无接缝。
       * v157.50 老口径「淡完才变轨道」按新规则让位于「60~40 全程平滑」。
       * ============================================================ */
      var FAR48 = 70;
      t = 1 - Math.min(1, Math.max(0, (aglE - f0) / (FAR48 - f0)));
      t = t * t * (3 - 2 * t);                    /* smoothstep：两头缓、中间快 */
    } else {
      /* ============================================================
       * v158.48（老板「在这个比较高空的时候，元素就应该是加载出来了，
       *   只不过显示它的缩略版……让他的缩略物逐渐精细化，随着高度」）：
       * 轨道态低空**预览** —— agl < 65 就提前构建地表层（构建时 alpha≈0
       *   看不见，55 进地表不再"突然 new"）；65~40 区间 alpha 渐入到 0.45
       *   （"缩略版"淡影先现）；细节分档见下方（先树后草石）。
       * 65 以上不构建；75 以上余影淡完后拆层（滞回防抖动）。 */
      var _aglP = Math.max(0, (M._rAlt != null ? M._rAlt : (camO.dist - R)));
      if (_aglP < 65) {
        /* 懒构建 + 平移重锚（3 格 ≈15.75m 外重建；SR 陈旧时回到低空不露错位） */
        try {
          var _needP48 = !SR || !SR.dir || !camO.dir
            || (camO.dir[0] * SR.dir[0] + camO.dir[1] * SR.dir[1] + camO.dir[2] * SR.dir[2])
               < Math.cos((5.25 / R) * 3);
          if (_needP48) rebuildSurf(camO.dir || [0, 1, 0]);
        } catch (ePrev48) { }
        aglE = _aglP;
        t = 1 - Math.min(1, Math.max(0, (_aglP - M.SURF_FADE_NEAR) / (70 - M.SURF_FADE_NEAR)));
        t = t * t * (3 - 2 * t);
        /* v158.59：飞行态低空不再停在 0.45 —— 老板要"连续空间"，贴地飞时
           地面必须是**全实**的（半透明地面看起来就是没加载完）。
           65m→0.45 起、48m→1 全实，仍然连续渐变；非飞行态保持旧的半实预览。 */
        /* ⚠️ 必须在本函数内自己算：_onShip 是 placeCamera 的局部变量，
           跨函数引用会 ReferenceError（写了就会被外层 try/catch 吞掉）。 */
        var _onShip59 = _onShipNow();   /* v158.63：登机/着陆都算"在机上"，同源判据 */
        var _capP59 = _onShip59
          ? Math.max(0.45, Math.min(1, (65 - _aglP) / 17))
          : 0.45;
        t = Math.min(_capP59, t);
      } else if (_aglP >= 75 && !_surfKillPending) {
        _surfKillPending = true;                 /* 淡完即拆（下方统一出口） */
      }
    }
    /* v158.48 分档缩略：aglE > 48 只显树（草/石/芦苇隐）—— 先大件后细节，
       随着高度降低逐渐精细化。sig 去重，状态不变不写 visible。 */
    try {
      if (SR && M._surfScat && M._surfScat.meshes) {
        var _wantSmall48 = aglE <= 48;
        if (_wantSmall48 !== M._scatSmall) {
          M._scatSmall = _wantSmall48;
          for (var _si48 = 0; _si48 < M._surfScat.meshes.length; _si48++) {
            var _im48 = M._surfScat.meshes[_si48];
            if (!_im48 || !_im48.name) continue;
            var _k48 = _im48.name.slice('surfScatter_'.length);
            if (_k48 === 'trunk' || _k48 === 'crown') continue;
            _im48.visible = _wantSmall48;
          }
        }
      }
    } catch (eScat48) { }
    /* v157.47（P1 探索实体化）：地标（遗迹/村社/营地）每 500ms 对一次"数量签名"，
       变了才重建 —— 发现一处遗迹时**不用等下一次平移**就能立起来。
       不每帧重建：那等于每帧 new 一批 mesh 再 dispose，GPU 会被抖死。
       也不只在 rebuildSurf 里做：sweep 发现遗迹时玩家可能站着不动。 */
    if (Date.now() - _lmAt > 500) {
      _lmAt = Date.now();
      try { buildLandmarks(false); } catch (eLM) { }
    }
    var k = M.SURF_FADE_K;
    /* ============================================================
     * v157.18（老板「高空到地面还有一个跳变，画面抖一下，会有地面景象突然出现」）
     * ------------------------------------------------------------
     * 目标透明度 t 由 agl 决定，但**推进速度没有上限**：
     *   滚轮把 agl 从 55 一口气拉到 25 时，t 直接从 0 跳到 1，
     *   fade 用 K=0.14 逼近 → 7 帧（0.12 秒）就把整片地面"啪"地铺上来
     *   —— 观感就是"地面景象突然出现 + 抖一下"。
     *
     * 现在给**上升**加时间上限：不管 t 跳多远，最快也要 SURF_FADE_IN_MS
     * （默认 550ms）才推到全实。下降仍走原来的指数衰减（退场不该拖沓）。
     * 这样滚得多快，地面都是"长出来"的。
     * ============================================================ */
    var _prevFade = _surfFade;
    _surfFade += (t - _surfFade) * k;
    /* v157.50：**退场也加上限**（200ms 必淡完）。指数逼近在快滚时跟不上：
       连滚三格跨过 62 米只要 0.3 秒，而 K=0.10/帧要 0.3 秒才降到 0.4 ——
       切模式那一帧还看得见半透明地形，这就是"阈值处不干净"的观感来源。 */
    if (t < _prevFade) {
      var _now50 = Date.now();
      var _dt50 = (M._fadeOutAt == null) ? 16 : Math.min(120, _now50 - M._fadeOutAt);
      M._fadeOutAt = _now50;
      var _outMs = (M.SURF_FADE_OUT_MS == null) ? 200 : M.SURF_FADE_OUT_MS;
      var _minDrop = _dt50 / Math.max(1, _outMs);
      if (_prevFade - _surfFade < _minDrop) _surfFade = Math.max(t, _prevFade - _minDrop);
    } else { M._fadeOutAt = 0; }
    if (t > _prevFade) {
      var _now18 = Date.now();
      var _dt18 = (M._fadeLastAt == null) ? 16 : Math.min(120, _now18 - M._fadeLastAt);
      M._fadeLastAt = _now18;
      var _inMs = (M.SURF_FADE_IN_MS == null) ? 550 : M.SURF_FADE_IN_MS;
      var _cap18 = _prevFade + _dt18 / Math.max(1, _inMs);
      if (_surfFade > _cap18) _surfFade = _cap18;
    }
    if (Math.abs(_surfFade - t) < 0.003) _surfFade = t;
    if (!(_surfFade >= 0)) _surfFade = 0;         /* 也挡住 NaN */
    if (_surfFade > 1) _surfFade = 1;
    _surfApplyAlpha(_surfFade);

    /* 已经退出地表、余影也淡完了 → 这时才真正拆掉。
       v158.48：预览层在 ≥75m 或出地表（killPending）且淡完时拆；
       65~75 之间淡完也**保留**（alpha=0 不可见，防横跳反复建拆）。 */
    if (!M._surf && _surfFade <= 0.005) {
      var _agK48 = Math.max(0, (M._rAlt != null ? M._rAlt : (camO.dist - R)));
      if (_surfKillPending || _agK48 >= 75) {
        _surfKillPending = false;
        try { destroySurf(); } catch (eK) { }
      }
    }
  }
  M._surfFade = function () { return _surfFade; };

  function _applySurf(on) {
    var v = !!on;
    if (v === M._surf && (v ? !!SR : !SR)) return;      /* 幂等 */
    M._surf = v;
    /* 贴地时两件必须跟着变，否则一眼还是"地图"：
       ① 背景：深空色 → 天空色（透视贴地时天空要占画面上三分之一）；
       ② 网格线：0.6 不透明 → 0.12。六边形是"地图的语言"，
          站到地面上还满屏描边，永远像在看棋盘。 */
    try {
      if (scene) {
        if (!M._skyKeep) M._skyKeep = scene.background ? scene.background.getHex() : 0x0a1020;
        /* ⚠️ 这里不能用 _skyBase —— 它是 scene3d 的私有变量，map3d 里没有声明。
           读取未声明标识符会抛 ReferenceError（无论是否严格模式），被外层
           try/catch 吞掉后 **整块设置都不执行**，天空一直是深空色。
           实测像素 RGB=[1,1,4]（深空），就是这条造成的。 */
        /* v157r：背景色不在这里硬切 —— 交给 _surfApplyAlpha 按 fade 插值。
           硬切那一瞬间"天空从深空变灰"，本身就是突变感的一半。 */
      }
      if (M._shellMat) M._shellMat.opacity = M._surf ? 0.12 : 0.6;
      /* v157.76：探明边界线同样只在太空模式亮 —— 站在地上时它是"地图语言"，
         会变成地上一条莫名其妙的亮线（同 v157 让城色块/插旗退场的理由）。 */
      /* ⛔ v157.86：边界线已整条删除，这里不再有「地表模式隐藏边界」的判断。 */
      /* ============================================================
       * v157：地表模式 = **只看世界，不看地图符号**
       * ------------------------------------------------------------
       * 城市色块、插旗、出征箭头、格心标记都是"地图语言"：
       * 站在地上时它们会变成地上一块莫名其妙的色斑（实测：城脚下一块亮蓝方块）。
       * 地表有真实的城模型和地块，这些符号全部退场。
       * 名称标签保留（"这是哪座城"在地面同样有用），交给 scaleLabels 逐帧管。
       * ============================================================ */
      /* ⛔ v157.37 试过：把 `_markers` 在地表打开以"保留领地色" —— **错**。
         `_markers` 是**六边形面片**（几十米一格），地表的地砖是 2 米方格，
         两者一叠就是"方形格线上浮着六边形色块"，正是老板说的"混到一起"。
         正确做法：颜色应由**地砖自己**表达（地表层已按地形着色），
         领地色要落到地砖上也是下一步在地表层做，不是打开六边形图层。
         所以这里保持隐藏 —— 近地面只有方形地砖一层。 */
      if (M._markers) M._markers.visible = !M._surf;
      if (M._flags) M._flags.visible = !M._surf;
      if (M._arrows) M._arrows.visible = !M._surf;
      /* v157c：陨石带也退场 —— 站在地面上抬头看到一串黑点飘在天上，
         既不是云也不是星，读起来像渲染错误（右键转头后才暴露）。 */
      if (beltRoot) beltRoot.visible = !M._surf;
      /* v157e：压暗已并入 globe 顶点色，不再有独立图层要开关。
         落地后地形由地表层（不压暗）呈现，globe 只剩远景，压暗与否都不影响近处观感。 */
      if (M._surf) {
        /* v158.31（老板「怎么走，怎么交互」）：操作条原来只由 `M.setFollow` 驱动，
           而人物模式已退役 → **屏幕上没有任何操作说明**。改成跟着地表状态走：
           落到地面就亮，升空就收。 */
        try { if (GAME.ui && GAME.ui.renderFollowHud) GAME.ui.renderFollowHud(true); } catch (eHud0) { }
        /* v158.22：进地表重置跟随相机的水平基准 —— 换一片地方后
           "北"必须按新位置的切平面重算，否则镜头会歪着看人。 */
        M._surfCamE1 = null;
        M._surfOrbitYaw = 0;
        M.SURF_CAM_EL = 1.0;
        /* v158.26：镜头锚点也要重置 —— 否则从上一片地方"飞"过来（一帧跨几十公里）。 */
        M._surfCamAnchor = null;
        /* v157.18（推翻 v157.17 的"延后到 45 米"）：**就在进入这一刻建**。
           那时候 fade 还是 0（55 米 = SURF_FADE_FAR，地表层全透明），
           构建的卡顿发生在"画面里还没有地面"的时候 —— 玩家感知不到。
           延后到 45 米反而更糟：那时 fade 已 ~0.3，地面半可见，卡顿看得见。
           配套：采样降到 1.4 米（重建 180ms → 40ms），这次卡顿从 11 帧降到 2~3 帧。 */
        rebuildSurf(camO.dir || [0, 1, 0]);
        /* 新层从"全虚"起步，之后由 _tickSurfFade 按离地高度推上去 */
        _surfKillPending = false;
        _surfApplyAlpha(_surfFade);
      } else if (_surfFade > 0.005) {
        try { if (GAME.ui && GAME.ui.renderFollowHud) GAME.ui.renderFollowHud(false); } catch (eHud1) { }
        /* 还有余影 → 先淡出，淡完由 _tickSurfFade 调 destroySurf */
        _surfKillPending = true;
      } else {
        _surfKillPending = false;
        destroySurf();
      }
    } catch (e) { }
  }

  /* ============================================================
   * v157v：**战略 / 建造 模式切换**（唯一入口）
   * ------------------------------------------------------------
   * 两个模式不只是换显示，是**换一套坐标系**：
   *   战略：六边形 ci。悬停出地块情报，看得见领地/迷雾/城市。
   *   建造：四边形 (i,j)。只铺方格，不悬停六边形、不读地块情报。
   *
   * 进建造要把相机拉到近地（离地 ≈9 米）——方格只在近景铺得开；
   * 玩家手动拉远不会退出建造模式（模式是**显式状态**，不跟高度绑定），
   * 这一点和"轨道/地表自动切换"是两套独立机制，别混。
   * ============================================================ */
  M.setMode = function (mode) {
    var m = (mode === M.MODE_BUILD) ? M.MODE_BUILD : M.MODE_STRATEGY;
    if (m === M.mode) return M.mode;
    M.mode = m;
    try {
      if (m === M.MODE_BUILD) {
        var d0 = camO.dir || [0, 1, 0];
        var e0 = 0;
        try { e0 = elevAvgAt(d0); } catch (eE) { }
        /* ============================================================
         * 建造视角 = **俯视约 42°**，不是平视。
         * ------------------------------------------------------------
         * 实测：离地 9 米时俯角只有 11°，鼠标一放到画面中部，射线就打到
         * 地平线附近几十米外的格子 —— 根本没法"看着脚下这一格"摆放。
         * 离地 28 米时 `lookDistAt` 把注视点收到 28 米，俯角 ≈42°，
         * 视野里是一整片方格，鼠标指着哪里就是哪里。
         * 配套：建造模式的 fade 全实范围要放宽到 35 米（见 _tickSurfFade），
         * 否则机位一高，地砖就半透明了。
         * ============================================================ */
        camO.dist = Math.min(camO.dist, R + e0 + 28);
        camO.quat = null; camO._euler = null;
        _syncZoom();
        M.BUILD_GRID = true;
      } else {
        try { M.gridHighlight(null); } catch (eG) { }
        M._hoverCell = null;
      }
      touch(); redraw();
    } catch (e) { }
    return M.mode;
  };
  M.isBuildMode = function () { return M.mode === M.MODE_BUILD; };

  M.surfaceMode = function (on) {
    /* 便捷入口：把离地高度推过阈值，真正的状态切换由 placeCamera 派生。
       （保留它是因为探针/自动化在用；正常玩法靠滚轮，不需要按钮。） */
    try {
      if (on) camO.dist = R + elevAvgAt(camO.dir || [0, 1, 0]) + (M.SURF_EYE || 1.7) * 1.5;
      else camO.dist = R * 2.9;
    } catch (eD) { }
    _syncZoom();
    /* 探针/自动化入口 = **立即到位**，不跑过渡动画，
       否则所有截图与自检会拍到半透明中间态（那是玩家路径才需要的）。 */
    _surfFade = on ? 1 : 0;
    /* v157.35：进地表时把地形高快照一次 —— 之后平移不改，直到下一次缩放。 */
    if (on && M._groundAt) M._fadeGround = M._groundAt();
    _surfKillPending = false;
    try { _applySurf(!!on); } catch (e) { }
    try { _surfApplyAlpha(_surfFade); } catch (eA) { }
    try { touch(); redraw(); } catch (e) { }
    return M._surf;
  };

  /* ============================================================
   * v157 · 地表层
   * ------------------------------------------------------------
   * 老板：「尝试开始做地面部分，想要星露谷那样的平面建设效果。
   *        当然，适配现有建造体系，风格，球面系。比较对标的就是戴森球计划。」
   *
   * 目标 X：站到星球表面，脚下是一块块**看得清、点得中**的地，
   *         可以直接在上面建设 —— 而不是隔着一层球看一张图。
   *
   * 路径 Y：**不新造网格**。icosphere 早就把 40962 格算好了：
   *           cell.rim = 贴地六边形边界（5~6 点）、cell.pos = 格心、cell.dir = 法向。
   *         缺的只是"实体化"，补两层：
   *           ① 近景地形层 —— 切平面 1 米采样、半径 46 米。
   *              globe 是 K=128 固定细分：贴地时一格（5.25 米）铺满半个屏幕，
   *              却只有 2 个三角形 —— 那是"地图"，不是"地"。
   *           ② 地块平台层 —— 每格把 rim 连成六边形面 + 描边。
   *              星露谷的"田垄"就是这个角色：让每一格有边界、有归属、可点选。
   *
   * 代价 Z：地形约 1.7 万三角形 + 地块约 3 千，**只在 _surf 打开时存在**，
   *         退出即 dispose。重建以"半格"为阈值，不是每帧。
   * ============================================================ */
  var SR = null;                       /* { root, dir, ci, terr, plate, plateLine } */
  /* v157.48：落地时**一次性**把视线抬到俯角 -15°（只跑 220ms，不是常驻自动运动）。
     为什么必须做：进地表时视线是从轨道继承的 —— 而轨道默认正对球心，
     落地后就是 el=−90°（正对脚下）。此时"左右拖 = 绕径向转"退化成绕视线自转，
     转了等于没转 —— 实测连续 3 次水平拖，surfDir 一个数都没变。
     所以"右键转不全向"的根不是转向算法，是**起点在天底**。 */
  var _surfTilt = null;
  M.SURF_R = 46;                       /* 近景地形覆盖半径（世界单位 ≈ 米）*/
  /* v157.18：采样精度 1.0 → 1.4 米。
     实测重建 60~80ms 里 **地形层独占 40~60ms**（8649 顶点 × nearestCell + sphBiome），
     是"滚到地面时卡一下"的最大头。地形层画的是 43~46 米外的野地 + 整平台面，
     两种都不需要 1 米精度；1.4 米后顶点 8649 → 4356，耗时降到 ~25ms。
     ⚠️ 别超过 1.6：再粗，平台外那圈野地的坡折会看得出多边形。 */
  /* v158.34：1.4 → 1.7。地形层是"远景"，1.4 米的采样在 16 米机位下过密
     （4489 → 3048 顶点，重建的地形段从 12.6ms 降到 ~9ms）。 */
  M.SURF_STEP = 1.7;                   /* 近景地形采样精度（米） */
  /* 环数必须让平台半径 < 地形层半径，否则砖会**浮在没有地形的球面上**
     （11 环 ≈ 39.5 米 < 46 米，外面留一圈"野地"，正好是砖与荒野的分界）。*/
  M.SURF_RINGS = 12;                   /* 地块平台覆盖环数（1+3·12·13 = 469 格 ≈ 43 米）*/
  M.SURF_LIFT = 0.06;                  /* 平台比地形层高多少（z-fight 余量）*/
  /* v158.71：**砖厚**从"7 处各写一遍 0.4 的魔法数"收敛成一个常量。
     它不只是一个抗 z-fight 的余量 —— 玩家能站的**表面**就是它抬起来的那 0.4m，
     人物/相机/放置全都必须按"砖顶"算（见 M.surfTopAt），否则就是沉进地里。 */
  M.SURF_PLIFT = 0.4;                  /* 地砖顶面比地形面高（m）= 可站立表面 */
  M.SURF_TOP_WILD = 0.03;              /* 野地（无砖）的表面 = 地形层顶点抬升（m） */
  /* v158.71：**水面**也是"表面"的一层 —— 水面在 R+1.0（WATERLEVEL×HSC），
     比砖顶还高 0.6m。不管它的话，人走进湖里脚在 R+0.4、头在 R+1.0，
     正好整个没入水面（= 从画面上消失）。所以水格按"半身入水"处理：
     脚落在水位下方 SURF_WADE(0.30) 处，头露出 0.3m。 */
  M.SURF_WADE = 0.30;                  /* 涉水深度（m）：脚在水面下多少 */
  M.SURF_WATER_DROP = 0.35;            /* 判定"这是水"的门槛：地形比水位低这么多才算（防浅滩误伤） */

  function _sUnit(a) { var l = _hyp(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  /* 以 n 为法向的正交基（t1 × t2 = n，保证三角形绕向朝外） */
  function _sBasis(n) {
    var up = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    var t1 = _sUnit(_cross(up, n));
    var t2 = _cross(n, t1);
    return [t1, t2];
  }

  function destroySurf() {
    if (!SR) return;
    try {
      scene.remove(SR.root);
      SR.root.traverse(function (o) {
        /* 景物的几何是**跨次重建共享**的（_SCATTER_DEF 缓存），
           这里 dispose 掉会让下次重建重新上传一遍 GPU 资源。
           打 _shared 标记跳过；材质每次新建，照常释放。 */
        if (o.geometry && !o.geometry._shared) o.geometry.dispose();
        if (o.material && !o.material._shared) o.material.dispose();
      });
    } catch (e) { }
    SR = null;
    /* v157.47：地标必须跟地表层同生共死 —— 只靠 500ms 的定时检查会漏：
       弹窗打开时渲染循环可能被暂停，切走之后那批 mesh 就留在场景里了（实测 n=1）。 */
    try {
      if (lmRoot) { scene.remove(lmRoot); disposeTree(lmRoot); lmRoot = null; }
      _lmSig = '';
    } catch (eL) { }
    M._sr = null;          /* ⚠️ 对外暴露的那份引用也要清 —— 只清闭包里的 SR，
                              外部读 M._sr 仍是旧对象（实测"已升空但 hasSR 还是 true"）*/
    /* v158.15（老板「六边形地块碍事」）：地表悬停高亮整条退役 —— 原先挂在这里的
       surfHi 清理逻辑随之删除（surfHi/surfHiCi/M._hiCi 都不存在了，见 2367 行墓碑）。
       退地表不再需要"清亮格"。 */
  }
  M.destroySurf = destroySurf;

  /* 近景地形：切平面 (u,v) → 球面方向 → sphElev → 位置。
     ⚠️ 必须"先定向、再定高"：直接把切平面点当位置会丢掉球面曲率
        （46 米外下陷 46²/2R ≈ 3.5 米，整片地会像被掀起来一样）。 */
  /* ============================================================
   * v158.8（老板「近地面每次卡一下」）：**规则网格最近格增量缓存**
   * ------------------------------------------------------------
   * 病根：`_surfTerrainGeo` 的 1.4 米采样网格有 67×67 ≈ 4489 个顶点，
   *   每个顶点都调一次 `sphBiome` → `SP.nearestCell`（空间哈希壳层扫描）
   *   + `M.cellColorOf`（版本字符串校验）+ `fbm3`（高频噪声）。
   *   虽然 nearestCell 已有空间哈希，但 4489 次「哈希键 + 壳层扫描 + 点积」
   *   累加仍要 ~66ms（实测 4 帧卡顿）。
   *
   * 关键事实：采样是**规则网格**，相邻顶点方向连续变化，最近格**几乎不变**
   *   （一格约 1.7 米，步长 1.4 米，最多跨一两格）。所以用一个「上一顶点
   *   最近格」做种子：新顶点先与该格方向点积，若仍 ≥ 相邻格边界阈值（cos 半角），
   *   直接复用格号，跳过 nearestCell 全查；只有越界时才真正 nearestCell 重查。
   *
   * 正确性：nearestCell 是「方向→最近格」的纯函数（只依赖当前星球 SP 状态），
   *   增量缓存不改变结果，只是把「逐顶点全查」换成「点积命中 + 偶发重查」。
   * ============================================================ */
  function _surfTerrainGeo(n, t1, t2, innerR) {
    var half = M.SURF_R, step = M.SURF_STEP;
    var N = Math.round(half * 2 / step) + 1;
    var nvtx = N * N;
    var pos = new Float32Array(nvtx * 3), col = new Float32Array(nvtx * 3);
    var uv = new Float32Array(nvtx * 2);
    var cR = [n[0] * R, n[1] * R, n[2] * R];
    var k = 0, ku = 0;
    /* v157.15：逐顶点标记"是不是整平台面"。整平格的地形要**留着** ——
       台面抬起后下面不能是洞，而 1 米采样的地形正好充当台地的崖壁。 */
    var _terrFlag = new Uint8Array(nvtx);
    var _PLn = (M.SURF_PLIFT == null ? 0.4 : M.SURF_PLIFT) / HSC;
    /* v158.8 增量缓存状态：_ciSeen = 上次最近格号，_ciDot = 上次「方向·格方向」点积。
       复用阈值取 cos(一格视角半径)。格视角半径 ≈ 弧长/球半径，一格约 1.7 米世界单位
       （cellW），球半径 R 归一化 ≈ 1，故半角 ≈ cellW/(2·R·HSC) 很小；
       这里用保守的 0.9999（约 0.81°）—— 只会复用「确实同格」的顶点。 */
    var _ciSeen = -1, _ciDir = null, _ciDotThr = 0.9999;
    for (var j = 0; j < N; j++) {
      var v = -half + j * step;
      for (var i = 0; i < N; i++) {
        var u = -half + i * step;
        var d = _sUnit([
          cR[0] + t1[0] * u + t2[0] * v,
          cR[1] + t1[1] * u + t2[1] * v,
          cR[2] + t1[2] * u + t2[2] * v]);
        var th = _terrLevelHAt(d);
        var e, vtx;
        if (th != null) { e = th - _PLn; vtx = 1; }
        else { e = groundHAt(d); vtx = 0; }
        var rr = R + Math.max(0, e) * HSC + 0.03;
        pos[k] = d[0] * rr; pos[k + 1] = d[1] * rr; pos[k + 2] = d[2] * rr;
        /* v158.8：最近格增量缓存 —— 点积命中则跳过 nearestCell 全查 */
        var ciHit = -1;
        if (_ciSeen >= 0 && _ciDir) {
          var _dotSeen = _ciDir[0] * d[0] + _ciDir[1] * d[1] + _ciDir[2] * d[2];
          if (_dotSeen >= _ciDotThr) ciHit = _ciSeen;
        }
        /* v158.77（老板第 4 条「视野范围内有一层渲染破坏了原有的渲染」）：
           这里原来用 **soft=false**（每格硬色），而球面用的是 soft=true（相邻格插值）。
           于是地表那一圈补丁与它外面的球面**同地不同色** —— 看起来就是"贴了一层
           不一样的渲染"。现在两边同口径，补丁边界只剩几何（高度）差，不再有颜色断层。 */
        var c = sphBiome(e, d[1], d, true, ciHit);
        /* v158.8：回写缓存 —— 直接读 sphBiome 写出的实际 ci（命中=缓存值，
           未命中=sphBiome 内部已 nearestCell 的结果），零重复查询。 */
        if (_lastBiomeCi >= 0) {
          _ciSeen = _lastBiomeCi;
          _ciDir = (SP.cells && SP.cells[_ciSeen] && SP.cells[_ciSeen].dir)
            ? SP.cells[_ciSeen].dir : null;
        }
        col[k] = c[0] / 255; col[k + 1] = c[1] / 255; col[k + 2] = c[2] / 255;
        uv[ku] = i / (N - 1); uv[ku + 1] = j / (N - 1);
        if (vtx) _terrFlag[(k / 3) | 0] = 1;
        k += 3; ku += 2;
      }
    }
    /* ============================================================
     * v157：**平台范围内不画地形层**（innerR 内挖空）
     * ------------------------------------------------------------
     * 起因：地形有起伏，而地砖是切平面。1 米采样的地形层在格子内部
     * 经常高过地砖（坡度 >5% 就够），从缝里顶上来 →
     * 整片地像被啃过、露出深褐碎片（实测占屏 35%，怎么调缝宽都修不掉）。
     *
     * 几何上这是必然的：两张不同分辨率的曲面覆盖同一块地，必然互相穿插。
     * 所以不修"谁高谁低"，改成**不相交**：平台范围内只留地砖，
     * 地形层从平台外沿才开始画 —— 中间是"我的地"，外面是"野地"，
     * 这正好也是建设类游戏该有的边界感。
     * ============================================================ */
    var _cosIn = (innerR && innerR > 0) ? Math.cos(Math.min(1.4, innerR / R)) : -2;
    var idx = new Uint32Array((N - 1) * (N - 1) * 6), ii = 0;
    for (var j2 = 0; j2 < N - 1; j2++) for (var i2 = 0; i2 < N - 1; i2++) {
      var a = j2 * N + i2, b = a + 1, c2 = a + N, d2 = c2 + 1;
      /* ============================================================
       * v158.21（老板「为什么近地面的视野边界是个正方形？我没见过正方形的一个视野边界」）
       * ------------------------------------------------------------
       * 地形层原来是 `N×N` **方阵**采样（u,v 都取到 ±half），四个角伸到 half×1.41 ——
       * 这就是玩家看到的那口"正方形井"的最终来源（平台那边也一并裁圆了）。
       * 现在只保留"四边形中心落在半径 half 的圆内"的三角，边界成弧。
       * 被跳过的位置在 idx 里留 0（退化三角，不渲染、也不影响包围球）。
       * ============================================================ */
      var _cu = -half + (i2 + 0.5) * step, _cv = -half + (j2 + 0.5) * step;
      if (_cu * _cu + _cv * _cv > half * half) continue;
      /* ============================================================
       * v157.21：**四边形中心落在整平格里才不画**
       * ------------------------------------------------------------
       * 上一版按"任一顶点属于整平格就跳过"，边界会被 1.4 米采样网格放大成
       * 锯齿状的大洞（实测是一个带尖角的星形坑，比原来更难看）。
       * 改成看**四边形中心**：洞的边界跟着格子走，误差 ≤ 半个采样格（0.7 米），
       * 而且不会因为"只碰到一个角"就整块被挖掉。
       * 台面本身由地砖顶面 + 四周侧壁封闭，地形层只负责野地。
       * ============================================================ */
      var _qcx = (pos[a * 3] + pos[b * 3] + pos[c2 * 3] + pos[d2 * 3]) * 0.25;
      var _qcy = (pos[a * 3 + 1] + pos[b * 3 + 1] + pos[c2 * 3 + 1] + pos[d2 * 3 + 1]) * 0.25;
      var _qcz = (pos[a * 3 + 2] + pos[b * 3 + 2] + pos[c2 * 3 + 2] + pos[d2 * 3 + 2]) * 0.25;
      var _qL = Math.hypot(_qcx, _qcy, _qcz) || 1;
      if (_terrLevelHAt([_qcx / _qL, _qcy / _qL, _qcz / _qL]) != null) continue;
      if (_cosIn > -1) {
        /* 四点全部落在内圈 → 整块跳过（用顶点方向与中心方向的夹角判） */
        var _in = true;
        var _chk = [a, b, c2, d2];
        for (var _q = 0; _q < 4; _q++) {
          var _o = _chk[_q] * 3;
          var _px = pos[_o], _py = pos[_o + 1], _pz = pos[_o + 2];
          var _L2 = Math.hypot(_px, _py, _pz) || 1;
          if ((_px * n[0] + _py * n[1] + _pz * n[2]) / _L2 < _cosIn) { _in = false; break; }
        }
        if (_in) continue;
      }
      idx[ii++] = a; idx[ii++] = b; idx[ii++] = c2;      /* t1 × t2 = n → 朝外 */
      idx[ii++] = b; idx[ii++] = d2; idx[ii++] = c2;
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return geo;
  }

  /* ============================================================
   * 地块平台（v157 定稿）：**贴地六边形 + 无缝拼接**
   * ------------------------------------------------------------
   * 走过的两条弯路，都记在这里，免得再走一次：
   *   ① 地砖跟随地形 + 地形层不挖空 → 两张不同分辨率的曲面必然互相穿插，
   *      地形从格子中间顶出来，整片地像被啃过（占屏 35%）。
   *   ② 地砖改"平砖"（每格一个半径）→ 本星球地形起伏约 26 个世界单位，
   *      相邻格能差好几米，平砖立刻变成高低错落的"柱林"（截图确认）。
   *
   * 正解：**地形层在平台范围内挖空**（互不相交）+ 地砖**跟随地形**（无缝）。
   * 地砖的角点是 sphere.js 共享的 rim 方向 → 相邻格在同一条边上顶点完全重合，
   * 天然严丝合缝，既不需要留缝也不需要裙边。
   * ============================================================ */
  /* ============================================================
   * v157.26：地砖 = **方形砖**（老板：「建造对地面的操作依赖的是六边形网格，
   *          跟设想有差别」）
   * ------------------------------------------------------------
   * 上一版每个**六边形 cell** 一块六边形砖，整平也按 cell 写 —— 于是
   * "点一块 2 米方砖，动的是它所在那 5.25 米的一大块六边形"，
   * 台面边界是六边形、切面不是方的。
   *
   * 现在：一格 = 一个 2 米见方的砖，编号就是 (i,j)（切平面锚给出，
   * 全球唯一、重锚后不漂）。地砖 / 侧壁 / 描边 / 整平 / 放置全部同一套坐标。
   *
   * 每格 5 个顶点（4 角 + 心），4 个三角；省掉边中点 —— 2 米砖跨坡的
   * 弯曲可以忽略，省一半顶点。
   * 高度：**整平格四角同高**（水平台面）；未整平格跟随自然地形（角点各自取高度）。
   * 侧壁：4 邻逐条比较，谁高谁画一段竖面（墙高 = 这条边上两格的实际高差）。
   * ============================================================ */
  function _surfPlateGeo(ci0, t1, t2) {
    var c0 = SP.cells && SP.cells[ci0];
    var dir0 = (c0 && c0.dir) ? c0.dir : [0, 1, 0];
    var A = _gridAnchorFor(dir0);                 /* 后面所有格坐标都靠这个锚 */
    var list = SP.hopsWithin ? SP.hopsWithin(ci0, M.SURF_RINGS) : [];   /* 景物撒布仍按六边形环 */
    var CELL = M.BUILD_CELL;
    /* v158.34：22 → 20 格（44 → 40 米窗口）。16 米机位下 40 米外早已出画，
       省下的 267 格正好是平台段的一半开销。 */
    var RANGE = (M.SURF_GRID_RANGE == null ? 20 : M.SURF_GRID_RANGE);
    var LIFT = (M.SURF_PLIFT == null ? 0.4 : M.SURF_PLIFT);
    var LINE_LIFT = 0.05;
    var g0 = M.gridCellOf(dir0) || { i: 0, j: 0 };

    var pos = [], col = [], idx = [], lp = [];
    /* ============================================================
     * v158.61：平台几何补 **世界尺度 UV**（原来一个 uv 都没有 → 材质没法挂
     *   纹理 → 近景纯色平涂，这是"走在空中"的直接成因）。
     * 用锚点切基 (t1,t2) 把球面方向投成弧长（米），再除以纹理格
     *   GROUND_TEX_CELL(1.6m)：跨格连续、与地形层同一把尺，接缝为零。
     * ⚠️ 必须每个顶点都配一对 uv（含侧壁），否则 attribute 长度不匹配。
     * ============================================================ */
    var uv = [];
    var _UVCELL = Math.max(0.5, +M.GROUND_TEX_CELL || 2.6);
    function _pv(x, y, z) {
      pos.push(x, y, z);
      var l = Math.hypot(x, y, z) || 1;
      var dx = x / l, dy = y / l, dz = z / l;
      uv.push((dx * t1[0] + dy * t1[1] + dz * t1[2]) * R / _UVCELL,
              (dx * t2[0] + dy * t2[1] + dz * t2[2]) * R / _UVCELL);
    }
    /* 描边去重：用**局部格点编号**做整数键。
       原来按顶点坐标 toFixed(3) 拼字符串，2025 格 × 4 边 = 8100 次格式化 + 8 千个
       字符串键 —— 实测这一段占了重建时间的 1/4。局部编号是 int，Set 里直接比。 */
    var _lineSet = (typeof Set === 'function') ? new Set() : null;
    var _lineObj = _lineSet ? null : {};
    var _LID = function (gi, gj) {
      var li = (gi - g0.i + RANGE + 1) & 63;
      var lj = (gj - g0.j + RANGE + 1) & 63;
      return (li << 7) | lj;
    };
    var cellN = 0;

    /* ============================================================
     * v157.26 性能：**格点缓存**（角点被 4 个格共享，只算一次）
     * ------------------------------------------------------------
     * 首版逐格算 4 角 + 格心 = 5 次 _gridDirOf + 5 次 sphElev，
     * 2809 格 → 14045 次，实测整次重建 **205ms**（滚到地面会卡四帧）。
     * 现在：格点（角）编号 (gi,gj) 只算一次 → 方向+自然高度；
     *      格心方向用四角平均（球面上误差 < 0.1°，看不出来）。
     * 调用量 14045 → 2809，另省掉逐格的 nearestCell（水色改用 eC<0 判）。
     * ============================================================ */
    var _cn = {};
    var cornerNat = function (gi, gj) {
      var k = gi + ',' + gj;
      var q = _cn[k];
      if (q) return q;
      /* ⚠️ 必须减掉**全局锚偏移**：对外编号是"全球唯一"的（重锚会平移），
         而 _gridDirOf 吃的是**本锚局部坐标**。漏减的后果是整个砖阵列被投到
         地球另一侧 —— 表现为"地表一片空白，只有远处云"（踩过）。 */
      var d = _gridDirOf((gi - _gridOrigin.i - 0.5) * CELL, (gj - _gridOrigin.j - 0.5) * CELL, A);
      var dd = [d.x, d.y, d.z];
      var e = 0;
      try { e = sphElev(dd); } catch (x) { e = 0; }
      q = { d: dd, e: Math.max(0, e) };
      /* v157.59：角点原色随方向缓存（与 _cn 同生命周期，每角只算一次），
         供平台逐顶点取 sphBiome 原色，消除「每格一色」的方格色斑。 */
      /* v158.77：地砖也用同一套 soft 配色（与球面、与地形补丁三者一致） */
      try { q.c = sphBiome(q.e, dd[1], dd, true) || [180, 172, 132]; } catch (x) { q.c = [180, 172, 132]; }
      _cn[k] = q;
      return q;
    };
    var ptOf = function (d, th) {
      var rr = R + Math.max(0, th) * HSC + LIFT;
      return [d[0] * rr, d[1] * rr, d[2] * rr];
    };

    for (var i = g0.i - RANGE; i <= g0.i + RANGE; i++) {
      for (var j = g0.j - RANGE; j <= g0.j + RANGE; j++) {
        /* ============================================================
         * v158.21（老板「为什么近地面的视野边界是个正方形？我没见过正方形的一个视野边界」）
         * ------------------------------------------------------------
         * 原来是 `(2*RANGE+1)²` 的**方阵**（45×45 = 2025 格）：四个角伸到 79×1.41 ≈ 112 米，
         * 而地形层 `_surfTerrainGeo` 从 43 米外才铺 —— 方阵的直角边直接压在地形上，
         * 就是玩家看到的那口"正方形井"。
         * 现在按**圆形**裁切（半径 RANGE 格），边界是弧、且外圈被地形层接住，看不出接缝。
         * ============================================================ */
        var _di = i - g0.i, _dj = j - g0.j;
        if (_di * _di + _dj * _dj > RANGE * RANGE) continue;
        var th = _terrHOfIJ(i, j);
        /* 四角（格点编号：SW=(i,j) SE=(i+1,j) NE=(i+1,j+1) NW=(i,j+1)） */
        var cSW = cornerNat(i, j), cSE = cornerNat(i + 1, j),
            cNE = cornerNat(i + 1, j + 1), cNW = cornerNat(i, j + 1);
        var cds = [cSW.d, cSE.d, cNE.d, cNW.d];
        var esNat = [cSW.e, cSE.e, cNE.e, cNW.e];
        /* 高度：整平格**四角同高**（水平台面）；否则跟随自然地形 */
        var isT = (th != null);
        var es = isT ? [Math.max(0, th), Math.max(0, th), Math.max(0, th), Math.max(0, th)] : esNat;
        /* 格心：方向 = 四角平均（归一化）；高度 = 台面 或 四角平均 */
        var vx = cds[0][0] + cds[1][0] + cds[2][0] + cds[3][0];
        var vy = cds[0][1] + cds[1][1] + cds[2][1] + cds[3][1];
        var vz = cds[0][2] + cds[1][2] + cds[2][2] + cds[3][2];
        var vL = Math.hypot(vx, vy, vz) || 1;
        var ctrD = [vx / vL, vy / vL, vz / vL];
        var eC = isT ? Math.max(0, th) : (esNat[0] + esNat[1] + esNat[2] + esNat[3]) * 0.25;

        /* ---- 颜色：地形原色（与地形层 surfTerrain 同一套 sphBiome，逐顶点取色 → 无缝、无方格色斑） ----
         * v157.59（老板「地面色斑严重，要求以地形原色呈现；方形/六边形地块只做边缘规划，不影响地形起伏与颜色」）：
         *   原每格 5 顶点共用一个被 97% 漂向沙色的色值 → 整片"深浅不一的沙色斑块"。
         *   现改为**每顶点按其自身方向+自然高度取 sphBiome 原色**（与 surfTerrain 完全一致），
         *   相邻格共享的角点方向相同 → 颜色相同 → 连续无界；去掉沙色漂变，露出真实地形原色
         *   （森林绿/草原黄/荒漠褐…）。角点色随方向在 _cn 缓存（只算一次）；中心色按自然平均高度取。
         *   侧壁仍走暗土剖面（v157.27），不参与原色。 */
        var cCs = [cSW.c, cSE.c, cNE.c, cNW.c];
        var eCnat = (cSW.e + cSE.e + cNE.e + cNW.e) * 0.25;
        var cC = sphBiome(eCnat, ctrD[1], ctrD) || [180, 172, 132];

        /* ---- 顶点：4 角 + 心（各取自身原色） ---- */
        var Vs = [];
        for (var k = 0; k < 4; k++) Vs.push(ptOf(cds[k], es[k]));
        var Vc = ptOf(ctrD, eC);

        var b0 = pos.length / 3;
        _pv(Vc[0], Vc[1], Vc[2]); col.push(cC[0] / 255, cC[1] / 255, cC[2] / 255);
        for (k = 0; k < 4; k++) {
          _pv(Vs[k][0], Vs[k][1], Vs[k][2]);
          col.push(cCs[k][0] / 255, cCs[k][1] / 255, cCs[k][2] / 255);
        }
        /* 绕序按"法向朝外"现场判定（球面各处朝向不同，写死顺序会被背面剔除） */
        for (k = 0; k < 4; k++) {
          var kn = (k + 1) % 4;
          var a3 = b0, b3 = b0 + 1 + k, c3 = b0 + 1 + kn;
          var ax = pos[b3 * 3] - pos[a3 * 3], ay = pos[b3 * 3 + 1] - pos[a3 * 3 + 1], az = pos[b3 * 3 + 2] - pos[a3 * 3 + 2];
          var bx = pos[c3 * 3] - pos[a3 * 3], by = pos[c3 * 3 + 1] - pos[a3 * 3 + 1], bz = pos[c3 * 3 + 2] - pos[a3 * 3 + 2];
          var nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
          if (nx * Vc[0] + ny * Vc[1] + nz * Vc[2] < 0) idx.push(a3, c3, b3);
          else idx.push(a3, b3, c3);
        }

        /* ============================================================
         * 侧壁：4 邻逐条比，谁高谁画（每段只画一次）
         * ------------------------------------------------------------
         * v157.27（老板「泥土没有厚度」）：原来墙就是"台面 → 邻格面"一张零厚度的皮，
         * 从侧面看只有一条边、没有土层感。三处改法：
         *   ① **土层剖面**：上沿（草根/表土）深、下部（底土）更暗，顶点色竖向渐变；
         *   ② **土沿 LIP**：墙顶比台面高 8 厘米 —— 从上方看会有一圈明显的边棱，
         *      台地看起来是"被切开的土块"，不是"贴在地上的一块布"；
         *   ③ **压深 DIG**：墙底比邻格面再低 25 厘米 —— 墙插进地里，
         *      任何角度都不会看到悬空缝。
         * ============================================================ */
        var NB = [[i, j - 1], [i + 1, j], [i, j + 1], [i - 1, j]];   /* 边 k 外侧的邻格 */
        /* ⚠️ LIP/DIG 是**米**，而 es[]/e0 是**归一化高度**（×HSC 才是米）——
           直接相加会把 8 厘米变成 2 米（208 厘米的土沿，整块地会翘边）。 */
        var LIP = 0.08 / (HSC || 26), DIG = 0.25 / (HSC || 26);
        var _tc = [(cC[0] + cCs[0][0] + cCs[1][0] + cCs[2][0] + cCs[3][0]) / 5 / 255,
                   (cC[1] + cCs[0][1] + cCs[1][1] + cCs[2][1] + cCs[3][1]) / 5 / 255,
                   (cC[2] + cCs[0][2] + cCs[1][2] + cCs[2][2] + cCs[3][2]) / 5 / 255];
        var _wcTop = [_tc[0] * 0.66, _tc[1] * 0.56, _tc[2] * 0.42];      /* 上沿：草根土 */
        var _wcBot = [_tc[0] * 0.38, _tc[1] * 0.30, _tc[2] * 0.20];      /* 下部：底土 */
        for (k = 0; k < 4; k++) {
          var k2 = (k + 1) % 4;
          var nth = _terrHOfIJ(NB[k][0], NB[k][1]);
          /* 邻格在这条边上的两端高度：整平 → 它的台面；否则就是同一对格点的自然高度 */
          var e0 = (nth != null) ? Math.max(0, nth) : esNat[k];
          var e1 = (nth != null) ? Math.max(0, nth) : esNat[k2];
          if (es[k] - e0 < 0.02 && es[k2] - e1 < 0.02) continue;   /* 邻格不低 → 让邻格画 */
          /* 顶边：本格台面 + 土沿；底边：邻格面 − 压深 */
          var top0 = ptOf(cds[k], es[k] + LIP);
          var top1 = ptOf(cds[k2], es[k2] + LIP);
          var bot0 = ptOf(cds[k], Math.max(0, e0 - DIG));
          var bot1 = ptOf(cds[k2], Math.max(0, e1 - DIG));
          var qd = [top0, top1, bot1, bot0];
          var ex1 = qd[1][0] - qd[0][0], ey1 = qd[1][1] - qd[0][1], ez1 = qd[1][2] - qd[0][2];
          var ex2 = qd[2][0] - qd[0][0], ey2 = qd[2][1] - qd[0][1], ez2 = qd[2][2] - qd[0][2];
          var wnx = ey1 * ez2 - ez1 * ey2, wny = ez1 * ex2 - ex1 * ez2, wnz = ex1 * ey2 - ey1 * ex2;
          var wmx = (top0[0] + top1[0]) * 0.5, wmy = (top0[1] + top1[1]) * 0.5, wmz = (top0[2] + top1[2]) * 0.5;
          if (wnx * wmx + wny * wmy + wnz * wmz < 0) qd = [top0, bot0, bot1, top1];
          /* 顶点色：上面两个是上沿、下面两个是底土 → 竖向渐变（土层剖面） */
          var wb0 = pos.length / 3;
          _pv(qd[0][0], qd[0][1], qd[0][2]); col.push(_wcTop[0], _wcTop[1], _wcTop[2]);
          _pv(qd[1][0], qd[1][1], qd[1][2]); col.push(_wcTop[0], _wcTop[1], _wcTop[2]);
          _pv(qd[2][0], qd[2][1], qd[2][2]); col.push(_wcBot[0], _wcBot[1], _wcBot[2]);
          _pv(qd[3][0], qd[3][1], qd[3][2]); col.push(_wcBot[0], _wcBot[1], _wcBot[2]);
          idx.push(wb0, wb0 + 1, wb0 + 2, wb0, wb0 + 2, wb0 + 3);
        }

        /* ---- 描边：4 条边，按**格点编号**去重（一条边只画一次） ---- */
        var gids = [_LID(i, j), _LID(i + 1, j), _LID(i + 1, j + 1), _LID(i, j + 1)];
        for (k = 0; k < 4; k++) {
          var kk = (k + 1) % 4;
          var ga = gids[k], gb = gids[kk];
          var ek2 = (ga < gb) ? (ga * 16384 + gb) : (gb * 16384 + ga);
          if (_lineSet) { if (_lineSet.has(ek2)) continue; _lineSet.add(ek2); }
          else { if (_lineObj[ek2]) continue; _lineObj[ek2] = 1; }
          var pa = ptOf(cds[k], es[k] + LINE_LIFT);
          var pb = ptOf(cds[kk], es[kk] + LINE_LIFT);
          lp.push(pa[0], pa[1], pa[2], pb[0], pb[1], pb[2]);
        }
        cellN++;
      }
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeBoundingSphere();
    var lgeo = new THREE.BufferGeometry();
    lgeo.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
    /* v158.71：把**砖阵列的圆心格 g0 与半径 RANGE** 一起交出去 ——
       M.surfTopAt 必须知道"这一方向有没有砖"，否则会把野地当砖面（凭空抬 0.4m）。 */
    return { geo: geo, lgeo: lgeo, cells: cellN, list: list, g0: g0, range: RANGE };
  }

  /* ============================================================
   * v157j：**按地形撒景物**（老板：「地面地块上，能不能就地形生成一下景物，
   *         森林里有树木，草原有长草等」）
   * ------------------------------------------------------------
   * 设计取舍：
   *  · 每种景物一个 **InstancedMesh**（树干/树冠/草/芦苇/石头 = 5 个 draw call）。
   *    逐棵 Mesh 会在 469 格上产生几千个对象，光排序就够卡。
   *  · 材质用 **MeshBasicMaterial + 顶点色**，不用 Lambert：
   *    地砖本身就是 unlit 的，景物一旦吃光照，两者亮度体系会打架
   *    （而且太阳强度 3.2，会把草照成荧光绿）。明暗烘进顶点色即可。
   *  · 随机数用**按格号播种**的 LCG：同一格每次重建撒在同一个位置，
   *    否则每次落地物体会跳一遍，像在抽搐。
   *  · 只撒在平台范围内（12 环），与地砖同源，不会飘到野地上。
   * ============================================================ */
  var _SCATTER_DEF = null;
  var _scatterMeshes = [];      /* v158.74：地表景物实例（拾取用） */
  var _scatterByCi = {};        /* v158.76：格号 → [{m:mesh, i:idx}]（武器摧毁/拾取都要 O(1)） */
  /* v158.76：植物夜面荧光的强度 uniform（模块作用域 —— lightProbe 要读它） */
  M.PLANT_GLOW = 0.85;
  var _plantGlowU = { value: 0.85 };
  M._plantGlow = _plantGlowU;
  var _scatterSkipped = 0;      /* v158.74：因"人造地面"没撒景物的格数（探针用） */
  function _scatterDefs() {
    if (_SCATTER_DEF) return _SCATTER_DEF;
    /* 顶点色：按高度从底到顶由暗到亮，制造"球体感"（unlit 材质唯一的明暗手段） */
    function paint(g, cBot, cTop) {
      var p = g.attributes.position, n = p.count;
      var col = new Float32Array(n * 3);
      var mn = Infinity, mx = -Infinity;
      for (var i = 0; i < n; i++) { var y = p.getY(i); if (y < mn) mn = y; if (y > mx) mx = y; }
      var span = (mx - mn) || 1;
      for (var j = 0; j < n; j++) {
        var k = (p.getY(j) - mn) / span;
        col[j * 3] = (cBot[0] + (cTop[0] - cBot[0]) * k) / 255;
        col[j * 3 + 1] = (cBot[1] + (cTop[1] - cBot[1]) * k) / 255;
        col[j * 3 + 2] = (cBot[2] + (cTop[2] - cBot[2]) * k) / 255;
      }
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      return g;
    }
    var trunkH = 1.0, crownH = 2.4;
    var trunk = new THREE.CylinderGeometry(0.10, 0.16, trunkH, 5, 1);
    trunk.translate(0, trunkH / 2, 0);
    paint(trunk, [86, 58, 36], [122, 88, 56]);
    var crown = new THREE.ConeGeometry(0.95, crownH, 7, 1);
    crown.translate(0, trunkH + crownH / 2, 0);
    paint(crown, [34, 78, 38], [86, 140, 74]);
    /* 草 = **两片交叉的梯形叶**（低多边形游戏的常规做法）。
       之前用 ConeGeometry 出来像"缩小版的树"：有体积、有棱，一眼就是小树苗。
       交叉片是"剪影"：侧面看有厚度、正面看是叶片，远近似草。
       需要 DoubleSide（片是单面的），材质按 key 单独给。 */
    var grass = (function () {
      var hw = 0.46, h = 0.92, tw = 0.15;
      var v = [
        -hw, 0, 0, hw, 0, 0, tw, h, 0, -tw, h, 0,
        0, 0, -hw, 0, 0, hw, 0, h, tw, 0, h, -tw
      ];
      var g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
      g.computeVertexNormals();
      return g;
    })();
    paint(grass, [86, 116, 40], [178, 206, 96]);
    var reed = new THREE.CylinderGeometry(0.05, 0.06, 1.35, 3, 1);
    reed.translate(0, 0.675, 0);
    paint(reed, [88, 110, 52], [160, 178, 92]);
    var rock = new THREE.IcosahedronGeometry(0.34, 0);
    rock.translate(0, 0.16, 0);
    paint(rock, [96, 96, 90], [172, 170, 160]);

    /* 几何跨次重建共享 → 打标记，避免 destroySurf 反复 dispose */
    [trunk, crown, grass, reed, rock].forEach(function (g) { g._shared = true; });
    _SCATTER_DEF = {
      /* 形状 → 几何 */
      geos: { trunk: trunk, crown: crown, grass: grass, reed: reed, rock: rock },
      /* 地形类型 → 每格数量（整数部分必给，小数部分按概率多给一个） */
      plan: {
        /* 注意：crown 不在表里 —— 树冠跟随树干生成（一个树干必配一个树冠）。
           分开抽签会让两者数量对不上，屏幕上出现"有冠无干"或"光头树干"。 */
        forest:  { trunk: 2.2, grass: 2,   rock: 0.2 },
        caoyuan: { grass: 5,   trunk: 0.25 },
        plain:   { grass: 1.6, rock: 0.4 },
        desert:  { rock: 1.0 },
        hill:    { rock: 1.8,  grass: 1.2 },
        zhaoze:  { reed: 3,    grass: 1.5 }
      },
      trunkH: trunkH
    };
    return _SCATTER_DEF;
  }

  function _surfScatter(list, root) {
    _scatterMeshes = [];                       /* v158.74：每次重建先清拾取表 */
    _scatterByCi = {};                         /* v158.76 */
    _scatterSkipped = 0;
    if (!list || !list.length || !SP.cells) return null;
    var D = _scatterDefs();
    var Y = new THREE.Vector3(0, 1, 0);
    var up = new THREE.Vector3(), tA = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3();
    var p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), sv = new THREE.Vector3();
    var qt = new THREE.Quaternion(), qy = new THREE.Quaternion(), mt = new THREE.Matrix4();
    var PLIFT = (M.SURF_PLIFT == null ? 0.4 : M.SURF_PLIFT) + 0.02;
    var bags = { trunk: [], crown: [], grass: [], reed: [], rock: [] };
    var total = 0;

    /* ============================================================
     * v158.74（老板第 16 条「建筑周围应该清空出来几米宽的巷子，原有地块上的
     *   山体资产（树木、草丛）抹除掉，不然树长在建筑上」）
     * ------------------------------------------------------------
     * 判据只有一条：**这一格是不是人造地面**。
     *   · 整平过的格（`_terrHOfIJ` 有值）= 被建筑/工具推平过 → 不长草木；
     *   · 城市格 = 城里铺了地砖 → 也不长草木。
     * 为什么不在放置时"删掉某几棵"：景物是 InstancedMesh 按格撒的，
     *   逐实例删除会让 instanceId 错位；而"整平过的地不长草"本来就是对的，
     *   顺带让玩家手动整平后也自动清干净（同一个理由，一条判据）。
     * ============================================================ */
    var _surfLife = (M.surfDef() || {}).life;
    var _cityCi = {};
    try {
      var _cs74 = (GAME.cities && GAME.cities.all) ? GAME.cities.all()
        : ((GAME.state && GAME.state.cities) || []);
      for (var _cq = 0; _cq < _cs74.length; _cq++) {
        if (_cs74[_cq] && _cs74[_cq].ci != null) _cityCi[_cs74[_cq].ci | 0] = 1;
      }
    } catch (eCC) { }
    function _clearedCell(ci) {
      if (_cityCi[ci | 0]) return true;
      var cc = SP.cells[ci | 0];
      if (!cc || !cc.dir) return false;
      var gg = null;
      try { gg = M.gridCellOf(cc.dir); } catch (eGC) { return false; }
      if (!gg) return false;
      try { return _terrHOfIJ(gg.i, gg.j) != null; } catch (eTH) { return false; }
    }
    function _wreckedCell(ci) {
      var st = GAME.state; if (!st || !st.propsDown) return false;
      var pid = (st.mapPlanetId != null) ? st.mapPlanetId : (st.activePlanet || 1);
      var m = st.propsDown[pid];
      return !!(m && m[ci | 0]);
    }
    for (var li = 0; li < list.length; li++) {
      var c = SP.cells[list[li]];
      if (!c || !c.pos || !c.rim || !c.nt) continue;
      if (_clearedCell(list[li])) { _scatterSkipped++; continue; }   /* v158.74：人造地面不长景物 */
      /* v158.76：被武器打掉的景物不再长回来（除非整颗星球重建 → 见 propsDown 的存法） */
      if (_wreckedCell(list[li])) { _scatterSkipped++; continue; }
      /* ============================================================
       * v158.76：**没有生命的表面**不撒草木 ——
       *   · 荒漠岩球 / 红巨星：只留岩石（风化石），一棵草都不长；
       *   · 类地 / 水世界 / 悬浮群岛：照旧。
       * 这一条同时省掉一半实例（荒漠球原本要摆 3~4 万棵不存在的树）。
       * ============================================================ */
      var _plan = D.plan[c.type];
      if (!_plan) continue;                      /* lake 等：不撒 */
      var _life = (_surfLife !== false);
      var plan = _life ? _plan : ((_plan.rock ? { rock: _plan.rock } : null));
      if (!plan) continue;
      /* 格内切平面基 */
      up.set(c.pos[0], c.pos[1], c.pos[2]).normalize();
      tA.set(0, 1, 0);
      if (Math.abs(up.y) > 0.99) tA.set(1, 0, 0);
      t1.crossVectors(tA, up).normalize();
      tA.copy(up);
      t2.crossVectors(tA, t1).normalize();
      var rad = Math.hypot(c.rim[0][0] - c.pos[0], c.rim[0][1] - c.pos[1], c.rim[0][2] - c.pos[2]);

      /* 按格号播种：同一格每次重建落点一致（否则每次落地景物乱跳） */
      var seed = (list[li] * 2654435761 + 12345) >>> 0;
      var rnd = function () { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

      for (var kind in plan) {
        var want = plan[kind];
        var cnt = Math.floor(want) + (rnd() < (want - Math.floor(want)) ? 1 : 0);
        for (var k = 0; k < cnt; k++) {
          var u = (rnd() - 0.5) * 1.7 * rad;
          var v = (rnd() - 0.5) * 1.7 * rad;
          p0.copy(up).addScaledVector(t1, u / R).addScaledVector(t2, v / R).normalize();
          var e = 0;
          try { e = groundHAt([p0.x, p0.y, p0.z]) || 0; } catch (eE) { }
          p0.multiplyScalar(R + Math.max(0, e) * HSC + PLIFT);
          qt.setFromUnitVectors(Y, up);
          qy.setFromAxisAngle(Y, rnd() * 6.2832);
          qt.multiply(qy);
          var sc = 0.78 + rnd() * 0.55;
          sv.set(sc, sc, sc);
          mt.compose(p0, qt, sv);
          /* v158.74（老板第 15 条「左键应能选中任何 3D 资产，包括树木、森林」）：
             每个实例记住自己的格号 —— 拾取时 instanceId 直接映射回 ci。 */
          bags[kind].push({ m: mt.clone(), ci: list[li] });
          total++;
          if (kind === 'trunk') {
            /* 树冠：**位置与树干相同**，不要再沿法线抬高。
               crown 几何本身已经 translate 到 trunkH 之上，再抬一次就会
               浮在半空 —— 屏幕上就是"光头树干 + 天上一个绿锥"（截图确认过）。
               缩放会同时带上几何里的偏移，所以两者天然对齐。 */
            bags.crown.push({ m: mt.clone(), ci: list[li] });
            total++;
          }
        }
        /* 草丛是"一簇"：同格多给几根细草，避免孤零零一根 */
      }
    }

    var meshes = [];
    for (var key in bags) {
      var arr = bags[key];
      if (!arr.length) continue;
      var mat = new THREE.MeshBasicMaterial({
        vertexColors: true,
        /* 草是交叉片，必须双面；其它是实体块，单面更省。 */
        side: (key === 'grass') ? THREE.DoubleSide : THREE.FrontSide
      });
      /* 只有草吃风（老板：「小草固定模型，读取风力图」）——树保持绝对静止 */
      if (key === 'grass') _applyGrassWind(mat);
      /* v158.76：草木在**夜面**自发荧光（岩石不发光 —— 石头不发光的常识） */
      _applyPlantGlow(mat, key);
      var im = new THREE.InstancedMesh(D.geos[key], mat, arr.length);
      im.name = 'surfScatter_' + key;
      im.userData.ciList = new Array(arr.length);
      im.userData.scatKind = key;
      im.userData.ciIndex = {};
      for (var i2 = 0; i2 < arr.length; i2++) {
        im.setMatrixAt(i2, arr[i2].m);
        im.userData.ciList[i2] = arr[i2].ci;
        /* v158.76：格号 → 实例（同格可能有树干+草，都登记） */
        var _bci = arr[i2].ci | 0;
        (_scatterByCi[_bci] || (_scatterByCi[_bci] = [])).push({ m: im, i: i2 });
      }
      im.instanceMatrix.needsUpdate = true;
      /* 实例散布在整个球面片区上，默认包围球只按几何算 → 会被整体剔除。
         直接关掉视锥剔除（与城镇 InstancedMesh 同一处理）。 */
      im.frustumCulled = false;
      im.renderOrder = 5;
      root.add(im);
      meshes.push(im);
    }
    _scatterMeshes = meshes;      /* v158.74：拾取入口（map3d 内部） */
    return { meshes: meshes, count: total };
  }

  /* ============================================================
   * v157l：**风过草原**（老板：「如何形成随机风力图，小草固定模型，
   *         读取风力图，一次提交计算多次」）
   * ------------------------------------------------------------
   * 做法就是 GPU 顶点动画，模型本身**一个顶点都不改**：
   *   · 风场是程序化的，不占纹理 —— 顶点着色器里用 3 个不同频率的正弦叠加
   *     + 1 个空间包络（`_wFr`），一次 draw call 里几千根草各自算各自的相位；
   *   · 相位源用**实例世界坐标** dotted with 风向，所以风是"从一侧扫过去"的波，
   *     不是所有草一起抽搐；
   *   · 强度权重按草高平方（根部纹丝不动、叶尖最活），顺带压低一点高度，
   *     视觉上像被风压弯；
   *   · 风向在**每个草自己切平面**上的投影（`_wAx/_wAz` 转成局部分量），
   *     这样球面上任何位置的风都沿地表刮，不会在极地附近失效。
   *
   * 为什么不用 ShaderMaterial 重写：Basic 材质已经处理了 instancing /
   * vertexColors / 深度，重写等于把这些再实现一遍；`onBeforeCompile`
   * 只往 `<begin_vertex>` 后面插一段就够了。
   * ============================================================ */
  var _windU = {
    uWindTime: { value: 0 },
    uWindDir: { value: new THREE.Vector3(0.85, 0, 0.53).normalize() },
    uWindAmp: { value: 1 }
  };
  M.WIND_GAIN = 1.45;                    /* 摆幅总倍率：1.0 时草只偏 0.6 米，风感偏弱 */
  M._wind = _windU;                      /* 暴露给探针/自检 */
  /* ============================================================
   * v158.76（老板「背面野外植物发出荧光」）
   * ------------------------------------------------------------
   * 地表草木是**不受光的 Basic 材质** —— 昼夜线只作用在球面地壳上，
   * 草木本身不会变暗。于是夜面会出现"地面黑了、树还亮着"的怪象；
   * 而如果连草木一起压黑，夜面就真的只剩一片黑。
   *
   * 这里给植物加一层**夜面生物荧光**：dot(植物所在表面法线, 太阳方向) < 0 时，
   * 叠加一点青绿色自发光（0.30/0.95/0.62），强度随位置轻微抖动（一片里有明有暗）。
   *   · 日面：_pn = 0 → **一个像素都不加**（日面与以前逐位一致）；
   *   · 夜面：_pn = 1 → 加 0.55 左右的青光，配合地面 0.26 的底光正好"看得见路"。
   * 与 `_applyGrassWind` 组合：先把风的那段 onBeforeCompile 调一遍，再叠这一层 ——
   *   直接覆盖 onBeforeCompile 会让草停止摆动（踩过的坑类型）。
   * ============================================================ */
  /* _plantGlowU 在模块作用域声明（见 _scatterMeshes 附近） */
  function _applyPlantGlow(mat, key) {
    if (!mat) return mat;
    /* v158.76 第三版：**岩石也要压暗**（只不发光）。
       第二版把岩石排除在外 → 夜里"草木暗了、石头还在发亮"，像一地白斑。
       现在所有地表景物共用同一条夜面压暗，只有植物额外交荧光。 */
    var isRock = (key === 'rock');
    var prev = mat.onBeforeCompile;
    mat.onBeforeCompile = function (sh, rnd) {
      if (prev) prev(sh, rnd);
      sh.uniforms.uSunDirP = { value: M._sunDir };
      sh.uniforms.uGlowP = _plantGlowU;
      sh.uniforms.uGlowOn = { value: isRock ? 0 : 1 };
      /* v160.1：根部 AO 需要**局部高度**（yuán 点起算），不是世界 y。 */
      sh.vertexShader = 'varying vec3 vScW;\nvarying float vLY;\n' + sh.vertexShader;
      sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', [
        '#include <begin_vertex>',
        '  vLY = position.y;',
        '#ifdef USE_INSTANCING',
        '  vScW = normalize(mat3(modelMatrix) * vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]));',
        '#else',
        '  vScW = normalize(mat3(modelMatrix) * position);',
        '#endif'
      ].join('\n'));
      /* v158.93：地表景物接**同一条**近地大气雾（见 _hzU）。
         为什么必须接：地形被雾化进天空之后，草木/岩石的实例仍然保持原色 ——
         远看就是"地形没了、但山脊上留着一圈锯齿状暗边"，比不雾化更显眼（实测）。
         距离用视图空间 `mvPosition` 的长度：InstancedMesh 也算得对，
         且不依赖 worldMatrix（实例的 modelMatrix 是单位阵）。 */
      var _HZP = _hzU();
      sh.uniforms.uHzNear = _HZP.near; sh.uniforms.uHzFar = _HZP.far;
      sh.uniforms.uHzK = _HZP.k; sh.uniforms.uHzCol = _HZP.col;
      sh.vertexShader = 'varying float vHazD;\n' + sh.vertexShader;
      sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\n  vHazD = length(mvPosition.xyz);');
      sh.fragmentShader = 'uniform vec3 uSunDirP;\nuniform float uGlowP;\nuniform float uGlowOn;'
        + '\nuniform float uHzNear;\nuniform float uHzFar;\nuniform float uHzK;\nuniform vec3 uHzCol;'
        + '\nvarying vec3 vScW;\nvarying float vHazD;\nvarying float vLY;\n'
        + sh.fragmentShader;
      sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', [
        '#include <dithering_fragment>',
        '  float _pd = dot(vScW, normalize(uSunDirP));',
        '  float _pn = 1.0 - smoothstep(-0.16, 0.30, _pd);',
        '  float _pv = 0.72 + 0.56 * fract(sin(dot(vScW, vec3(12.9898, 78.233, 37.719))) * 43758.5453);',
        /* ⚠️ v158.76 第二版：先**压暗**再叠荧光。
           首版只加不减 —— 白天是荧光绿、夜里还是荧光绿（一片霓虹森林），
           分不出昼夜。现在的形状是"夜里暗处的草木泛出青绿光"：
           压到 0.34，再加 0.30 的冷绿。日面 _pn=0 → 原样（逐位不变）。 */
        '  gl_FragColor.rgb *= mix(1.0, 0.40, _pn);',
        '  gl_FragColor.rgb += vec3(0.18, 0.95, 0.72) * (uGlowOn * uGlowP * _pn * _pn * _pv * 0.62);',
        /* 雾必须是最后一步（在夜面压暗与荧光之后），否则远景景物的雾色又被乘暗 */
        /* ============================================================
         * v160.1（老板第 7.4 条 · 第三层「接地 AO：草/石/建筑根部压暗一圈，
         *   物体才『咬』在地上」）
         * ------------------------------------------------------------
         * 现在草和石头是"贴在地上的贴纸"：根部与地面同亮，看起来是浮着的。
         * 做法：按**局部高度** `position.y` 把底部压暗 34%，
         *   0 → 0.45m 用 smoothstep 过渡（草高 0.3~0.6、树 2.6、岩石 0.8，
         *   所以草的整根都被压、树的根部一圈被压、石头底部一圈被压）。
         * 为什么按局部 y 而不是"到地形的距离"：实例是逐格撒的，
         *   每个实例的地面高度都不一样，世界空间算反而更贵且更抖。
         * 只压暗不提亮 —— 提亮会在阳光面出现一圈白边（假）。
         * ============================================================ */
        '  gl_FragColor.rgb *= mix(0.66, 1.0, smoothstep(0.0, 0.45, vLY));',
        '  gl_FragColor.rgb = mix(gl_FragColor.rgb, uHzCol, clamp(smoothstep(uHzNear, uHzFar, vHazD) * uHzK, 0.0, 1.0));'
      ].join('\n'));
    };
    var tag = 'plantGlow_v2_hz_' + key + (prev ? '_w' : '');
    mat.customProgramCacheKey = function () { return tag; };
    return mat;
  }
  M._applyPlantGlow = _applyPlantGlow;
  function _applyGrassWind(mat) {
    mat.onBeforeCompile = function (sh) {
      sh.uniforms.uWindTime = _windU.uWindTime;
      sh.uniforms.uWindDir = _windU.uWindDir;
      sh.uniforms.uWindAmp = _windU.uWindAmp;
      sh.vertexShader =
        'uniform float uWindTime;\nuniform vec3 uWindDir;\nuniform float uWindAmp;\n' +
        sh.vertexShader;
      sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', [
        '#include <begin_vertex>',
        '#ifdef USE_INSTANCING',
        /* 高度权重：根部 0（不动），叶尖 1（最活）；平方让弯曲更自然 */
        '  float _wH = clamp(transformed.y / 0.92, 0.0, 1.0);',
        '  _wH = _wH * _wH;',
        /* 实例世界位置 → 相位源（同一片草相位相近，整片像波浪） */
        '  vec3 _wP = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);',
        '  float _wPh = uWindTime * 1.7 + dot(_wP, vec3(0.57, 0.31, 0.57));',
        /* 三个倍频正弦叠加 = 阵风里的小抖动（"一次提交里算多次"就是这里） */
        '  float _wSw = sin(_wPh) * 0.62 + sin(_wPh * 2.3 + 1.7) * 0.26 + sin(_wPh * 4.7 + 0.4) * 0.12;',
        /* 大尺度包络：风头从一侧扫过草原，一波一波 */
        '  float _wFr = 0.52 + 0.48 * sin(dot(_wP, uWindDir) * 0.075 - uWindTime * 0.55);',
        '  float _wA = uWindAmp * _wFr * _wH;',
        /* 风向量转到这根草自己的切平面（世界风向 → 局部 xz 系数） */
        '  vec3 _wAx = normalize(instanceMatrix[0].xyz);',
        '  vec3 _wAz = normalize(instanceMatrix[2].xyz);',
        '  vec2 _wL = vec2(dot(_wAx, uWindDir), dot(_wAz, uWindDir));',
        '  float _wLn = length(_wL);',
        '  _wL = _wLn > 0.0001 ? _wL / _wLn : vec2(0.0);',
        '  transformed.xz += _wL * (_wSw * _wA);',
        '  transformed.y -= abs(_wSw) * _wA * 0.10;',   /* 被风压弯 */
        '#endif'
      ].join('\n'));
    };
    mat.customProgramCacheKey = function () { return 'grassWind_v1'; };

  }
  /* 每帧更新：时间轴 + 阵风强度 + 风向缓慢偏转（约 140 秒一圈） */
  function _updateWind() {
    if (M._windFreeze) return;            /* 探针取证用：冻结风场，手动喂时间 */
    var t = Date.now() * 0.001;
    _windU.uWindTime.value = t;
    var g = 0.66 + 0.34 * Math.sin(t * 0.37) * Math.sin(t * 0.131 + 1.1);
    _windU.uWindAmp.value = Math.max(0.18, g) * (M.WIND_GAIN == null ? 1 : M.WIND_GAIN);
    var a = 0.6 + Math.sin(t * 0.045) * 1.35;
    _windU.uWindDir.value.set(Math.cos(a), 0, Math.sin(a)).normalize();
  }

  /* ============================================================
   * v157o：**方形建造网格** —— 滚动锚 + 平行移动
   *          （老板：「那还是正方形持续适配好一点」）
   * ------------------------------------------------------------
   * 上一版的致命缺陷：基向量取自**当前中心格** `cells[ci0].pos`。
   * 人一走、地表层一重建，整套方格的朝向就跟着变一点 ——
   * 建筑一旦按格子坐标存档，走两步就全错位。这不是手感问题，是坐标不成立。
   *
   * 现在坐标由**世界方向唯一决定**：
   *   · 锚 A = 一个世界方向 + 切平面基 (t1,t2)，只在一处建立；
   *   · 球面点 p ↔ 弧长坐标 (u,v) 走**指数映射**（正反两侧同一个公式，自洽）；
   *   · 格子编号 (i,j) = round(u/CELL), round(v/CELL) —— 与相机无关。
   *
   * "持续适配"怎么做到（关键）：
   *   离锚超过 GRID_ANCHOR_MAX（60 米）就**重锚**，但重锚点必须落在整数格点上，
   *   切向量用**平行移动**（沿大圆搬，不引入 roll）——
   *   于是新锚就是旧坐标的一个格点，编号连续、方格也不转。
   *   平时窗口只随中心平移，不动锚。
   *
   * 为什么不能"一个锚吃全球"：R=300，走 100 米 = 19° 弧，格子拉伸 5.8%;
   * 200 米 = 27%，方块会变成菱形。滚动锚把误差关在 60 米（1.4%）以内。
   *
   * 为什么不能用经纬网格：经线在高纬收敛，格子越靠近极地越窄（戴森球计划
   * 也是这个病，所以玩家把工厂全堆在赤道）。这里用切平面锚，局部处处等距。
   *
   * 开关：M.BUILD_GRID = false 回退到纯六边形；M.BUILD_MODE = 'inset' 看另一方案。
   * ============================================================ */
  /* ============================================================
   * v157v（老板：「应该区分战略模式和建造模式」）
   * ------------------------------------------------------------
   * 两个模式的**职责边界**（不是换皮，是换坐标系）：
   *   战略模式：大地图。六边形地块承载领地/迷雾/资源/城市/行军。
   *             悬停读的是 **ci**（六边形格），显示的是地块情报。
   *   建造模式：落地施工。只认**四边形建造格 (i,j)** ——
   *             不悬停六边形、不读地块情报、不显示六边形示意。
   *
   * 为什么必须分开：两套格子的语义完全不同（5.25 米战略 / 2 米战术），
   * 混在一起就会"悬停显示的是六边形情报、但你在看方格"。
   * 老板原话：「根本来说不再捡取六边形地块数据，而改识别四边形地块数据」。
   * ============================================================ */
  M.MODE_STRATEGY = 'strategy';
  M.MODE_BUILD = 'build';
  M.mode = M.MODE_STRATEGY;

  M.BUILD_GRID = true;
  M.BUILD_MODE = 'grid';
  /* v157.56（老板「线条太杂，不要边线了」）+ v158.15（连悬停亮色一起退）：
     地表常驻线总开关。false = 不画方形建造网格(surfBuildGrid) 与 六边形平台边线(surfPlateLine)，
     地表只剩地形本身（悬停高亮已于 v158.15 整条退役，见 2367 行墓碑）。
     要回退「极淡网格」置 true。 */
  M.SURF_LINES = false;
  /* v157.56（老板「线条太杂，不要边线」）：太空六边形线框总开关。false = 彻底隐藏 tiles 星球线框
     （地表本就隐藏）；区划边界是独立图层（见 v157p 注释），不受影响。置 true 才显示（峰值 0.16 极淡）。 */
  M.TILE_LINES = false;
  M.BUILD_CELL = 2.0;                    /* 建造格边长（米） */
  M.BUILD_N = 40;                        /* 每边格数：40×2=80 米，边界推出视野 */
  /* 锚漂移上限（米）。实测：阈值 60 + 离散检查（玩家一格一格走，不会正好踩在 60）
     实际跨度会到 80 米 → 切向偏 15°，重锚边界两侧的"北"方向差出一个肉眼可辨的角度。
     收到 45 → 实测跨度 60 米以内，偏差 ≈ 8.6°。重锚频一点无所谓（只在重建时判断）。 */
  M.GRID_ANCHOR_MAX = 45;

  var _gridAnchor = null;                /* { dir, t1, t2 } */
  /* 重锚会让**局部**坐标整体平移（新锚的 (0,0) 落在旧坐标的某个格点上）。
     如果建筑存档直接存局部 (i,j)，走 60 米后同一个世界点的编号就变了 ——
     所以维护一份**全局偏移**，对外编号一律 = 局部 + 偏移。
     这是"持续适配"能成立的前提：编号在世界范围内唯一、不随锚移动。 */
  var _gridOrigin = { i: 0, j: 0 };

  function _gClamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  /* 首次建锚：北极取世界 y 轴（球体建模基准），t1 = 东，t2 = 北 */
  function _gridAnchorMake(d) {
    var ref = new THREE.Vector3(0, 1, 0);
    if (Math.abs(d.y) > 0.985) ref.set(0, 0, 1);   /* 极地附近换参考轴，避免退化 */
    var t1 = new THREE.Vector3().crossVectors(ref, d).normalize();
    var t2 = new THREE.Vector3().crossVectors(d, t1).normalize();
    return { dir: d.clone(), t1: t1, t2: t2 };
  }

  /* 平行移动：把切向量 v 从 from 沿大圆搬到 to。
     标准式 t' = t − ⟨t,to⟩/(1+⟨from,to⟩) · (from+to)
     保长、保角、不引入 roll —— 所以重锚后方格不会"歪一点"。 */
  function _gridTransport(v, from, to) {
    var k = _gClamp(from.dot(to), -1, 1);
    if (k > 0.999999) return v.clone();
    var w = new THREE.Vector3().addVectors(from, to).multiplyScalar(v.dot(to) / (1 + k));
    return v.clone().sub(w).normalize();
  }

  /* 球面方向 → 弧长坐标（米） */
  function _gridUVOf(d, A) {
    var c = _gClamp(d.dot(A.dir), -1, 1);
    var th = Math.acos(c);
    if (th < 1e-9) return [0, 0];
    var perp = new THREE.Vector3().subVectors(d, A.dir.clone().multiplyScalar(c));
    if (perp.lengthSq() < 1e-16) return [0, 0];
    perp.normalize();
    var arc = th * R;
    return [arc * perp.dot(A.t1), arc * perp.dot(A.t2)];
  }

  /* 弧长坐标 → 球面方向（与 _gridUVOf 严格互逆） */
  function _gridDirOf(u, v, A) {
    var len = Math.hypot(u, v);
    if (len < 1e-9) return A.dir.clone();
    var th = len / R;
    var s = A.t1.clone().multiplyScalar(u / len).add(A.t2.clone().multiplyScalar(v / len));
    return A.dir.clone().multiplyScalar(Math.cos(th)).add(s.multiplyScalar(Math.sin(th))).normalize();
  }

  /* 取锚：漂移超限就沿整数格点重锚（编号连续） */
  function _gridAnchorFor(dir) {
    var d = new THREE.Vector3(dir[0], dir[1], dir[2]);
    if (d.lengthSq() < 1e-12) d.set(0, 1, 0);
    d.normalize();
    if (!_gridAnchor) { _gridAnchor = _gridAnchorMake(d); return _gridAnchor; }
    var A = _gridAnchor;
    var drift = Math.acos(_gClamp(A.dir.dot(d), -1, 1)) * R;
    if (drift <= M.GRID_ANCHOR_MAX) return A;

    /* 重锚：把当前中心吸附到最近的**整数格点**，再平行移动切向量。
       吸附这一步是编号连续的关键 —— 新锚就是旧坐标的 (i,j) 交点。 */
    var uv = _gridUVOf(d, A), CELL = M.BUILD_CELL;
    var si = Math.round(uv[0] / CELL), sj = Math.round(uv[1] / CELL);
    var dSnap = _gridDirOf(si * CELL, sj * CELL, A);
    /* 新锚 = 旧坐标的 (si,sj) → 全局偏移加这么多，对外编号才连续 */
    _gridOrigin.i += si; _gridOrigin.j += sj;
    var t1 = _gridTransport(A.t1, A.dir, dSnap);
    /* 数值正交化（平行移动理论上已垂直，防浮点漂） */
    t1.sub(dSnap.clone().multiplyScalar(t1.dot(dSnap))).normalize();
    var t2 = new THREE.Vector3().crossVectors(dSnap, t1).normalize();
    _gridAnchor = { dir: dSnap, t1: t1, t2: t2 };
    M._gridReanchors = (M._gridReanchors || 0) + 1;
    return _gridAnchor;
  }

  /* 探针/自检用：世界方向 → 格子编号（负数也合法，球面是个闭环） */
  M.gridCellOf = function (p) {
    var A = _gridAnchor;
    if (!A || !p) return null;
    var d = new THREE.Vector3(p[0], p[1], p[2]);
    if (d.lengthSq() < 1e-12) return null;
    var uv = _gridUVOf(d.normalize(), A), CELL = M.BUILD_CELL;
    /* 对外编号含全局偏移 —— 重锚前后同一个世界点得到同一个 (i,j) */
    return { i: Math.round(uv[0] / CELL) + _gridOrigin.i,
             j: Math.round(uv[1] / CELL) + _gridOrigin.j,
             u: +(uv[0] + _gridOrigin.i * CELL).toFixed(3),
             v: +(uv[1] + _gridOrigin.j * CELL).toFixed(3), cell: CELL };
  };
  M.gridInfo = function () {
    var A = _gridAnchor;
    if (!A) return null;
    return {
      dir: [+A.dir.x.toFixed(6), +A.dir.y.toFixed(6), +A.dir.z.toFixed(6)],
      t1: [+A.t1.x.toFixed(6), +A.t1.y.toFixed(6), +A.t1.z.toFixed(6)],
      reanchors: M._gridReanchors || 0, mode: M.BUILD_MODE, cell: M.BUILD_CELL,
      origin: { i: _gridOrigin.i, j: _gridOrigin.j }
    };
  };
  /* ============================================================
   * 方形网格自检（v157o）
   * ------------------------------------------------------------
   * 只查三件会真正毁掉存档的事，每件都带**下限**（空数据不能"没有异常"）：
   *   ① 往返自洽：格子号 → 世界方向 → 格子号，必须原样回来
   *   ② 编号稳定：走过一段路，**起点**的格子号不许漂
   *   ③ 真的在适配：必须发生过重锚（reanchors ≥ 1），否则"没动过"也能全绿
   * ============================================================ */
  M.gridSelfCheck = function () {
    var out = { fails: [], metrics: {} };
    try {
      if (!SP || !SP.cells || !SP.cells.length) { out.fails.push('G0/无球面数据'); out.ok = false; return out; }
      var wasSurf = M._surf;
      var c0 = SP.cells[0];
      if (!c0 || !c0.dir) { out.fails.push('G0/首格无方向'); out.ok = false; return out; }
      var d0 = c0.dir.slice();
      var keepDist = camO.dist;
      camO.dist = R + 20 + 14; camO.quat = null; camO._euler = null; _syncZoom();
      M.lookAtDir(d0);
      M.rebuildSurf(d0);

      var ci = M.gridCellOf(d0);
      if (!ci) { out.fails.push('G1/无锚：gridCellOf 为空'); out.ok = false; return out; }
      out.metrics.start = [ci.i, ci.j];

      /* ① 往返自洽（4 组，含负号） */
      var rtBad = 0;
      var probes = [[ci.i, ci.j], [ci.i + 7, ci.j - 3], [ci.i - 12, ci.j + 15], [ci.i + 21, ci.j + 21]];
      for (var q = 0; q < probes.length; q++) {
        var dd = M.gridCellDir(probes[q][0], probes[q][1]);
        var cc = dd ? M.gridCellOf(dd) : null;
        if (!cc || cc.i !== probes[q][0] || cc.j !== probes[q][1]) rtBad++;
      }
      out.metrics.roundTripBad = rtBad;
      if (rtBad > 0) out.fails.push('G1/往返不自洽: ' + rtBad + '/4 组回不来（下限 0）');

      /* ② 走 120 米（6 段 × 20 米），起点编号不许漂 */
      var re0 = (M._gridReanchors || 0);
      var cur = ci;
      for (var k = 0; k < 6; k++) {
        var nd = M.gridCellDir(cur.i + 10, cur.j);
        if (!nd) { out.fails.push('G2/方向为空 @段' + k); break; }
        M.lookAtDir(nd);
        M.rebuildSurf(nd);
        cur = M.gridCellOf(nd) || cur;
      }
      var still = M.gridCellOf(d0);
      var dI = still ? (still.i - ci.i) : 999, dJ = still ? (still.j - ci.j) : 999;
      out.metrics.startDrift = [dI, dJ];
      out.metrics.reanchors = (M._gridReanchors || 0) - re0;
      if (Math.abs(dI) > 0 || Math.abs(dJ) > 0) {
        out.fails.push('G2/编号漂移: 走 120 米后起点变了 Δ(' + dI + ',' + dJ + ')（下限 |Δ|=0）');
      }
      /* ③ 必须真的重锚过 —— 120 米 > 45 米阈值，至少 2 次 */
      if (out.metrics.reanchors < 1) {
        out.fails.push('G3/没重锚: 走 120 米 reanchors=' + out.metrics.reanchors + '（下限 1）— 网格没在"持续适配"');
      }

      camO.dist = keepDist; camO.quat = null; camO._euler = null; _syncZoom();
      try { if (wasSurf) M.surfaceMode(false); } catch (e2) { }
    } catch (e) {
      out.fails.push('G0/异常: ' + (e && e.message));
    }
    out.ok = out.fails.length === 0;
    return out;
  };

  /* 世界点 → 该格中心的球面方向（放置建筑用：格心不一定在相机方向） */
  M.gridCellDir = function (i, j) {
    var A = _gridAnchor;
    if (!A) return null;
    var d = _gridDirOf((i - _gridOrigin.i) * M.BUILD_CELL,
                       (j - _gridOrigin.j) * M.BUILD_CELL, A);
    return [d.x, d.y, d.z];
  };

  function _surfBuildGrid(ci0, dir) {
    var c0 = SP.cells && SP.cells[ci0];
    if (!c0 || !c0.pos) return null;
    var center = (dir && dir.length === 3) ? dir : c0.dir || c0.pos;
    var A = _gridAnchorFor(center);

    var CELL = M.BUILD_CELL, N = M.BUILD_N, half = CELL * N * 0.5;
    var LIFT = (M.SURF_PLIFT == null ? 0.4 : M.SURF_PLIFT) + 0.07;
    var SEG = 20;                       /* 每条线分 20 段，足够贴合球面 */
    var pos = [];
    var P = new THREE.Vector3();

    var project = function (u, v) {
      P.copy(_gridDirOf(u, v, A));
      var e = 0;
      try { e = groundHAt([P.x, P.y, P.z]) || 0; } catch (err) { }
      P.multiplyScalar(R + e * HSC + LIFT);
      return P;
    };

    /* 窗口中心 = 当前视线的格坐标（**量化到格**，所以窗口平移是整格跳，
       镜头移动时方格纹路不会"爬"）。 */
    var dc = new THREE.Vector3(center[0], center[1], center[2]).normalize();
    var uvc = _gridUVOf(dc, A);
    var i0 = Math.round(uvc[0] / CELL), j0 = Math.round(uvc[1] / CELL);
    var M2 = Math.round(N / 2);

    var addLine = function (fixed, axis) {
      var prev = null;
      for (var s = 0; s <= SEG; s++) {
        var t = (axis === 0) ? (j0 - M2 + N * (s / SEG)) * CELL
                             : (i0 - M2 + N * (s / SEG)) * CELL;
        var pt = (axis === 0) ? project(fixed, t) : project(t, fixed);
        if (prev) pos.push(prev.x, prev.y, prev.z, pt.x, pt.y, pt.z);
        prev = pt.clone();
      }
    };
    for (var k = -M2; k <= M2; k++) {
      addLine((i0 + k) * CELL, 0);      /* u 固定 → 沿 t2 走 */
      addLine((j0 + k) * CELL, 1);      /* v 固定 → 沿 t1 走 */
    }
    /* 边缘淡出：线色从深绿渐变到地面色，让网格"融进地里"而不是硬切一刀。
       LineBasicMaterial 不支持顶点 alpha，所以用**颜色**模拟。
       参考点用**当前中心 dc**，不能用锚 —— 锚可能已漂到 60 米外。 */
    var col = [];
    var GROUND = [0xd8, 0xc8, 0x8a], INK = [0x1c, 0x2a, 0x12];
    var fadeR = half * 1.02;
    for (var vi = 0; vi < pos.length / 3; vi++) {
      var px = pos[vi * 3], py = pos[vi * 3 + 1], pz = pos[vi * 3 + 2];
      var rr = Math.hypot(px, py, pz) || 1;
      var dotc = (px * dc.x + py * dc.y + pz * dc.z) / rr;
      var arc = Math.acos(_gClamp(dotc, -1, 1)) * R;
      var kk = arc / fadeR;
      kk = _gClamp((kk - 0.45) / 0.55, 0, 1);
      kk = kk * kk * (3 - 2 * kk);                 /* smoothstep */
      col.push(
        (INK[0] + (GROUND[0] - INK[0]) * kk) / 255,
        (INK[1] + (GROUND[1] - INK[1]) * kk) / 255,
        (INK[2] + (GROUND[2] - INK[2]) * kk) / 255
      );
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    var m = new THREE.LineBasicMaterial({
      vertexColors: true, transparent: true, opacity: 0.52,
      depthWrite: false, polygonOffset: true,
      polygonOffsetFactor: -6, polygonOffsetUnits: -12
    });
    var mesh = new THREE.LineSegments(g, m);
    mesh.name = 'surfBuildGrid';
    mesh.renderOrder = 6;
    return mesh;
  }

  /* ------------------------------------------------------------
   * 'inset' 模式：每个六边形里嵌一个正方形
   * 正方形内接于六边形的**内切圆**（半径 = 格宽/2 × cos30° = 1.559），
   * 所以边长 = 1.559 × √2 ≈ 2.20 米，四角正好顶到六边形的边中点，
   * 剩下六个角是"地皮/缝"，可以当道路或留白。
   * 代价：每格朝向不同，跨格的 2×2 建筑对不齐 —— 这个模式只能 1 格 1 建筑。
   * ------------------------------------------------------------ */
  function _surfInsetGeo(list) {
    if (!list || !list.length) return null;
    var pos = [];
    var up = new THREE.Vector3(), tA = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3();
    var P = new THREE.Vector3();
    var LIFT = (M.SURF_PLIFT == null ? 0.4 : M.SURF_PLIFT) + 0.07;
    var HALF = 1.10;                    /* 2.20 / 2 */
    var SEG = 4;

    for (var i = 0; i < list.length; i++) {
      var c = SP.cells[list[i]];
      if (!c || !c.pos || c.type === 'lake') continue;
      up.set(c.pos[0], c.pos[1], c.pos[2]).normalize();
      tA.set(0, 1, 0);
      if (Math.abs(up.y) > 0.985) tA.set(1, 0, 0);
      t1.crossVectors(tA, up).normalize();
      tA.copy(up);
      t2.crossVectors(tA, t1).normalize();

      var proj = function (u, v) {
        P.copy(up).addScaledVector(t1, u / R).addScaledVector(t2, v / R).normalize();
        var e = 0;
        try { e = groundHAt([P.x, P.y, P.z]) || 0; } catch (err) { }
        P.multiplyScalar(R + e * HSC + LIFT);
        return P.clone();
      };
      var cs = [proj(-HALF, -HALF), proj(HALF, -HALF), proj(HALF, HALF), proj(-HALF, HALF)];
      for (var e2 = 0; e2 < 4; e2++) {
        var a2v = cs[e2], b2v = cs[(e2 + 1) % 4];
        var prev = a2v;
        for (var sg = 1; sg <= SEG; sg++) {
          var t = sg / SEG;
          P.copy(a2v).lerp(b2v, t).normalize();
          var ee = 0;
          try { ee = groundHAt([P.x, P.y, P.z]) || 0; } catch (err2) { }
          P.multiplyScalar(R + Math.max(0, ee) * HSC + LIFT);
          pos.push(prev.x, prev.y, prev.z, P.x, P.y, P.z);
          prev = P.clone();
        }
      }
    }
    if (!pos.length) return null;
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    var m = new THREE.LineBasicMaterial({
      color: 0x1c2a12, transparent: true, opacity: 0.55,
      depthWrite: false, polygonOffset: true,
      polygonOffsetFactor: -6, polygonOffsetUnits: -12
    });
    var mesh = new THREE.LineSegments(g, m);
    mesh.name = 'surfBuildGrid';
    mesh.renderOrder = 6;
    return mesh;
  }

  function rebuildSurf(dir) {
    if (!scene || !SP || !SP.cells || !SP.cells.length) return false;
    /* v158.61：地面纹理的各向异性必须在**渲染器就绪后**再补设 ——
       makeGroundTex 首次可能在 renderer 建立前调用（拿到 aniso=1），
       斜视/远处就会糊。这里每次重建补到硬件上限（只改一次，开销可忽略）。 */
    try {
      var _gt = makeGroundTex();
      var _an = (M._renderer && M._renderer.capabilities)
        ? M._renderer.capabilities.getMaxAnisotropy() : 0;
      if (_an > (_gt.anisotropy || 0)) {
        _gt.anisotropy = Math.min(8, _an);
        _gt.needsUpdate = true;
      }
    } catch (eAn61) { }
    var t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    destroySurf();
    var n = _sUnit(dir || [0, 1, 0]);
    var B = _sBasis(n), t1 = B[0], t2 = B[1];
    var ci0 = SP.nearestCell ? SP.nearestCell(n) : 0;
    if (ci0 < 0) ci0 = 0;

    var root = new THREE.Group();
    root.name = 'surfaceLayer';

    /* ① 地形 */
    /* 平台（12 环 ≈ 43 米）范围内挖空，地形层从 43 米外才开始 */
    var _innerR = (M.SURF_RINGS || 12) * 3.59 + 1.0;
    var _tt0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    var tg = _surfTerrainGeo(n, t1, t2, _innerR);
    var tmat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.FrontSide });
    try { applyTerminator(tmat); } catch (e) { }
    try {
      /* v157.89e：地表也用**域扭曲 + 互质格**的 512² 颗粒图。
         原用 384² 的 8/16/32 规整格噪声 → 贴地视角看到同一团纹样按固定间距重复（老板「还是有规律斑纹」）。
         颜色模式必须走 0.74~1.0 区间，否则地表整体变暗。*/
      /* v158.61：换 1024² 精细地面纹理，并按**米**铺（uv 0..1 覆盖 2×SURF_R 米）
         —— 原 512² + repeat 28 = 3.3 米一格，近看只剩糊块。 */
      var dt = makeGroundTex();
      var _span = (M.SURF_R || 46) * 2;
      dt.repeat.set(_span / (M.GROUND_TEX_CELL || 2.6), _span / (M.GROUND_TEX_CELL || 2.6));
      tmat.map = dt; tmat.needsUpdate = true;
    } catch (e) { }
    var terr = new THREE.Mesh(tg, tmat);
    terr.name = 'surfTerrain';
    terr.renderOrder = 1;
    root.add(terr);
    /* ⛔ v158.61：接触阴影**不挂在地表层** —— destroySurf 会 dispose 掉 root 里
       所有材质，阴影单例被反复 dispose/复用，实测出现"赋值 0.6 却读到 0.85"
       的双实例现象。改挂场景级、只建一次（见 _ensureContactShadow）。 */

    /* ② 地块平台（台面 + 裙边）+ 描边 */
    var _tt1 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    var pg = _surfPlateGeo(ci0, t1, t2);
    var _tt2 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    var pmat = new THREE.MeshBasicMaterial({
      /* 不透明：平台就是"地"，没有透明需求。透明会引入排序问题
         （半透明的平台与描边互相穿插，格子边界会闪）。 */
      vertexColors: true, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4
    });
    /* v158.61：平台挂 1024² 精细地面纹理（uv 已按 1.6m 一格铺好）。
       map 与 vertexColors 相乘 —— 纹理只做 0.70~1.0 的明暗乘子，配色仍由
       顶点色（sphBiome 原色）决定，不会把森林染成土色。 */
    try { pmat.map = makeGroundTex(); pmat.needsUpdate = true; } catch (eGT) { }
    /* ============================================================
     * v158.76（老板「白天黑夜分野」）
     * ------------------------------------------------------------
     * 病根：昼夜线只挂在**外层地形层**（43m 外那圈），玩家脚下踩的
     *   **地砖平台**（pmat）从来没挂过 —— 于是夜里"远处黑、脚下一片亮"，
     *   实机图看就是"根本没有黑夜"。这里补上同一套着色器（同一个 uSunDir）。
     * ============================================================ */
    try { applyTerminator(pmat); } catch (eTM76) { }
    var plate = new THREE.Mesh(pg.geo, pmat);
    plate.name = 'surfPlate';
    plate.renderOrder = 3;
    root.add(plate);
    /* 建造网格开启时，六边形线退到背景（0.38 → 0.14）：
       两套网格同权重叠在一起谁也读不出（实测截图一团乱线）。 */
    var lmat = new THREE.LineBasicMaterial({
      color: 0x14180f, transparent: true, depthWrite: false,
      /* v157t：方格在场时六边形描边**完全退场**（0.14 → 0）。地表已经有方格做坐标，
         六边形的边在近景只会斜穿画面、跟方格打架（实测还剩几条斜线很扎眼）。
         v157.56：受 SURF_LINES 管控 —— 关掉后两套常驻线（方格/六边形）一起熄灭。 */
      opacity: (M.SURF_LINES && !M.BUILD_GRID) ? 0.38 : 0.0,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8
    });
    var plateLine = new THREE.LineSegments(pg.lgeo, lmat);
    plateLine.name = 'surfPlateLine';
    plateLine.renderOrder = 4;
    root.add(plateLine);

    /* ③ 景物：按地形类型撒树/草/芦苇/石（与地砖同源，只铺在平台范围内） */
    var scat = null;
    try { scat = _surfScatter(pg.list, root); } catch (eS) {
      /* v158.76：不许静默 —— 散布构建失败要能被探针看见（首版就是这样"0 棵树"却全绿） */
      scat = null;
      M._scatErr = String(eS && (eS.stack || eS.message || eS)).slice(0, 400);
    }
    M._surfScat = scat;                     /* v158.48：分档缩略（先树后草石）用 */
    var _tt3 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    /* ④ 方形建造网格（实验层，M.BUILD_GRID=false 即回退到纯六边形；
        v157.56：再受 SURF_LINES 管控 —— 关掉后不画） */
    var bgrid = null;
    if (M.SURF_LINES && M.BUILD_GRID) {
      try {
        bgrid = (M.BUILD_MODE === 'inset')
          ? _surfInsetGeo(pg.list)
          : _surfBuildGrid(ci0, n);      /* 传已归一化的 n，dir 可能为 null */
      } catch (eB) { bgrid = null; }
    }
    if (bgrid) root.add(bgrid);

    scene.add(root);
    var t1ms = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    SR = { root: root, dir: n, ci: ci0, terr: terr, plate: plate, plateLine: plateLine,
           scatter: scat, builtMs: +(t1ms - t0).toFixed(1), verts: tg.attributes.position.count, cells: pg.cells,
           /* v158.71：砖阵列圆心格 + 半径（surfTopAt 判"有没有砖"用） */
           g0: pg.g0, range: pg.range,
           /* v157.18：分段耗时 —— 卡顿到底是谁造成的，先量再改 */
           timing: { terr: +(_tt1 - _tt0).toFixed(1), plate: +(_tt2 - _tt1).toFixed(1),
                     scatter: +(_tt3 - _tt2).toFixed(1), gridAndAdd: +(t1ms - _tt3).toFixed(1) } };
    M._sr = SR;
    /* v157.47：格锚随相机中心格变 → 地标的 (i,j) 全部作废，必须强制重算。 */
    try { buildLandmarks(true); } catch (eL0) { }
    return true;
  }
  /* ============================================================
   * 【墓碑】v158.15：地表格子悬停高亮（surfHighlight）整条退役
   * ------------------------------------------------------------
   * 老板 2026-11-25「六边形地块有点有点碍事儿了，就作为一个可操作项来看」→ 拍板「近地面全退」。
   * 退役前形态：地表模式鼠标一动，就在指着的那一格铺一个**整格六边形**
   *   （填充 #9fe8ff 透明度 0.20 + 亮边 #bdf2ff 0.95；边线 depthTest:false → 无视地形遮挡）。
   * 实机取证（v158.15 探针）：格径 ≈3.6 米、跟随相机在身后 6 米 →
   *   脚下整片草地被染青、占屏宽约 90%，且**不输出任何文字**
   *   （为了它把近地面的地块简报也 tipHide 掉了）= 纯装饰、零信息、还长得像"选中框"。
   * 历史（同一件事被判了三次）：v157.37 老板「近地面不应该再出现六边形地块的操作」→ 删；
   *   v157.56「只留悬停亮色」→ 恢复；v158.15 第二次判定碍事 → 整条退场。
   * 退役范围：M.surfHighlight / _surfHiBuild / _surfHiAt / surfHi / surfHiCi / surfHiSel
   *   / M._hiCi 全部删除。**不留可调开关** —— 要复活必须重写，不许留半套。
   * 现在近地面"我在哪一格"由地砖本身表达，"能交互什么"由底栏 E 提示表达；
   *   建造模式仍走四边形 gridHighlight（v157.12 老板拍板的另一套坐标语言，不受影响）。
   * ============================================================ */

  /* ============================================================
   * v157v：**四边形拾取**（建造模式唯一入口）
   * ------------------------------------------------------------
   * 老板：「不再捡取六边形地块数据，而改识别四边形地块数据」。
   * 所以这里**完全不碰 ci**：射线打真实地面 → 世界点 → 弧长坐标 → (i,j)。
   * 战略模式仍走 `pickCiByRay`（六边形），两条路互不干扰。
   * ============================================================ */
  M.pickGroundPoint = function (rc) {
    if (!rc) return null;
    /* 地表模式打地砖/地形本身（所见即所中）；轨道退到光滑球 */
    if (M._surf && SR) {
      if (SR.plate) {
        var h1 = rc.intersectObject(SR.plate, false);
        if (h1.length) return h1[0].point;
      }
      if (SR.terr) {
        var h2 = rc.intersectObject(SR.terr, false);
        if (h2.length) return h2[0].point;
      }
    }
    if (!M._collider) return null;
    var h3 = rc.intersectObject(M._collider, false);
    return h3.length ? h3[0].point : null;
  };

  /* ============================================================
   * v158.39（老板「戴森球计划那种建造」）：放置/取消的唯一出口
   * ------------------------------------------------------------
   * 旧版只有"点一下落一件"，按住左键拖过去一件都不放；右键还会继续转镜头，
   * 没有"放下手上的东西"这个成熟建造游戏的本能操作。
   * 现在点击、拖铺、拾取都走 placeAtPoint；取消统一走 cancelHeldBuild。
   * ============================================================ */
  M._placeDrag = false;
  M._placeLastIJ = null;
  M.placeAtPoint = function (pt, opt) {
    opt = opt || {};
    if (!pt || !GAME.place || !GAME.ui || !GAME.ui._placeItem) return { ok: false, msg: '手上没有可放的东西' };
    var _gP = M.gridAt(pt);
    if (!_gP) return { ok: false, msg: '这里没有可建的方格' };
    if (opt.dedupe && M._placeLastIJ && M._placeLastIJ[0] === _gP.i && M._placeLastIJ[1] === _gP.j) {
      return { ok: true, skipped: true, rec: null };
    }
    var _itP = GAME.place.item(GAME.ui._placeItem);
    var _rP = GAME.place.add(_gP.i, _gP.j, GAME.ui._placeItem, { yaw: M.PLACE_YAW || 0 });
    if (_rP && _rP.ok) M._placeLastIJ = [_gP.i, _gP.j];
    /* ============================================================
     * v158.72（老板「建筑物或 3D 资产对底部地面进行自动平整修饰，
     *   周围腾出合理建筑空间」）
     * ------------------------------------------------------------
     * 放下即**把脚下 3×3 平整到同一层**（走 GAME.terrain.paint 的唯一写入口）：
     *   · 楼层级 = 该格自然高程换算成的层号 —— 房子永远立在自己那一层上，
     *     不会一半悬空一半埋土；
     *   · 半径 1 环（3×3 = 9 格）刚好是"建筑占地 + 一小圈院子"，
     *     再大会把邻居的坡也推平，看着像工地。
     * ⚠️ 只在**真的放下**之后平整（失败不动地形），且不弹 toast —— 这是副作用。
     * ============================================================ */
    if (_rP && _rP.ok) {
      /* v158.74（第 16 条）：2 = 5×5 格，给建筑留出四周空巷 */
      try { M.autoLevelAround(_gP.i, _gP.j, M.SURF_LEVEL_R || 1); } catch (eLV72) { }
    }
    M._ghostCi = -1; M._ghostIJ = null;
    if (!opt.silent && GAME.ui.toast) {
      GAME.ui.toast(_rP && _rP.ok
        ? ('已放下：' + (_itP ? _itP.name : GAME.ui._placeItem))
        : ('⚠ ' + ((_rP && _rP.msg) || '放置失败')));
    }
    return _rP;
  };
  M.cancelHeldBuild = function () {
    var ui = GAME.ui;
    if (!ui) return;
    ui._placeItem = null;
    ui._plantTool = false;
    ui._plantId = '';                       /* v158.43：手持建筑 id 一并清 */
    M._placeDrag = false;
    M._placeLastIJ = null;
    if (M.clearGhost) { M.clearGhost(); M._ghostCi = -1; M._ghostIJ = null; }
    if (M.gridHighlight) M.gridHighlight(null);
    if (ui.renderBuildBar) ui.renderBuildBar('item');
  };

  /* 世界点 → 建造格 (i,j)。没锚就返回 null（未进过地表时正常） */
  M.gridCellAt = function (p) {
    if (!p) return null;
    var g = M.gridCellOf([p.x != null ? p.x : p[0], p.y != null ? p.y : p[1], p.z != null ? p.z : p[2]]);
    if (!g) return null;
    return { i: g.i, j: g.j, key: g.i + ',' + g.j };
  };

  /* 四边形高亮：4 个角直接由 _gridDirOf 给出（与网格同一套锚，绝不偏） */
  var gridHi = null, gridHiKey = '';
  function _gridHiBuild(i, j, isSel) {
    var A = _gridAnchor;
    if (!A) return false;
    if (gridHi) {
      scene.remove(gridHi);
      gridHi.traverse(function (o) { if (o.geometry) o.geometry.dispose(); });
      gridHi = null;
    }
    var CELL = M.BUILD_CELL;
    var lift = (M.SURF_PLIFT == null ? 0.4 : M.SURF_PLIFT) + 0.12;
    var at = function (u, v) {
      var d = _gridDirOf(u * CELL, v * CELL, A);
      var e = 0;
      try { e = groundHAt([d.x, d.y, d.z]) || 0; } catch (err) { }
      var rr = R + e * HSC + lift;
      return [d.x * rr, d.y * rr, d.z * rr];
    };
    /* 格 (i,j) 的四个角在它自己的 (i,j)~（i+1,j+1) */
    var c00 = at(i, j), c10 = at(i + 1, j), c11 = at(i + 1, j + 1), c01 = at(i, j + 1);
    var pos = [], lp = [];
    [c00, c10, c11, c01].forEach(function (q) { pos.push(q[0], q[1], q[2]); });
    var order = [0, 1, 2, 0, 2, 3];
    var idx = order;
    [[c00, c10], [c10, c11], [c11, c01], [c01, c00]].forEach(function (e2) {
      lp.push(e2[0][0], e2[0][1], e2[0][2], e2[1][0], e2[1][1], e2[1][2]);
    });
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    var grp = new THREE.Group();
    var fill = new THREE.Mesh(g, new THREE.MeshBasicMaterial({
      color: isSel ? 0xffd76a : 0x8fe3b0, transparent: true,
      opacity: isSel ? 0.42 : 0.26, depthWrite: false,
      side: THREE.DoubleSide, polygonOffset: true,
      polygonOffsetFactor: -8, polygonOffsetUnits: -16
    }));
    fill.renderOrder = 10;
    grp.add(fill);
    var lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
    var line = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({
      color: isSel ? 0xffe9a8 : 0xd8fff0, transparent: true, opacity: 0.95,
      depthWrite: false, depthTest: false
    }));
    line.renderOrder = 11;
    grp.add(line);
    grp.name = 'buildCellHi';
    scene.add(grp);
    gridHi = grp;
    return true;
  }
  M.gridHighlight = function (i, j, sel) {
    if (i == null || j == null) {
      if (gridHi) { scene.remove(gridHi); gridHi = null; }
      gridHiKey = '';
      M._hiCell = null;
      return;
    }
    var key = i + ',' + j + (sel ? '!' : '');
    if (key === gridHiKey) return;
    if (_gridHiBuild(i, j, !!sel)) {
      gridHiKey = key;
      M._hiCell = { i: i, j: j };
    }
  };
  M._gridHiVisible = function () { return !!gridHi; };

  /* ============================================================
   * v157.15：**整平工具**（老板「增加一个地面平整功能，参考我的世界」）
   * ------------------------------------------------------------
   * 交互取"画笔"这一档，最省也最直觉：
   *   · 工具页签点「⛰ 整平」→ 手上多了把铲子；
   *   · 底部 [−] 第 N 层 [+] 调**目标层**（1 层 = TERRACE_H 米）；
   *   · 在地面上按住左键拖 → 走过的每一格都被削/填到该层；
   *   · 「↩ 恢复」把走过的格还原成自然地形。
   *
   * 为什么是"拖刷"而不是"框选"：框选要画选区、要松开才生效，中途看不出
   * 高低对不对；拖刷每走一格立刻改数据（几何按 150ms 节流重建），
   * 玩家看到的是"地形跟着手变平"，这才是《我的世界》的手感。
   *
   * 重建成本：整层重建 ~180ms，所以拖拽期间**节流**（见 render 里的 _terraceDirty），
   * 松手立刻补一次，保证最终画面是准的。
   * ============================================================ */
  M.TOOL_NONE = 'none';
  M.TOOL_TERRACE = 'terrace';
  M.TOOL = M.TOOL_NONE;
  M.TERRACE_TARGET = 8;                    /* 目标层（默认 8 层 = 8 米） */
  M._terraceDirty = false;
  M._terraceAt = 0;

  M.setTool = function (t) {
    var v = (t === M.TOOL_TERRACE) ? M.TOOL_TERRACE : M.TOOL_NONE;
    M.TOOL = v;
    try { M.gridHighlight(null); } catch (e) { }
    M._hoverCell = null;
    return v;
  };
  M.terraceLevel = function (delta) {
    var lv = Math.round((M.TERRACE_TARGET || 0) + (delta || 0));
    lv = Math.max(GAME.TERRACE_MIN == null ? -8 : GAME.TERRACE_MIN,
                  Math.min(GAME.TERRACE_MAX == null ? 60 : GAME.TERRACE_MAX, lv));
    M.TERRACE_TARGET = lv;
    return lv;
  };
  M.terraceSetLevel = function (lv) {
    M.TERRACE_TARGET = Math.max(-8, Math.min(60, Math.round(lv || 0)));
    return M.TERRACE_TARGET;
  };
  /* 世界点（Vector3 或数组）→ 格号 → 交给 `GAME.terrain.paint` 刷一铲。
     渲染层只负责**从鼠标算出是哪一格**；"一铲能挖多深、基准取谁、钳在哪"都是规则，
     现在收在 domain 的 `GAME.terrain`（v157.18 层级归位，老板问的就是这件事）。 */
  /* ============================================================
   * v157.22：**笔刷**（老板「拖一大片更省事」）
   * ------------------------------------------------------------
   * TERRACE_BRUSH = 0 → 只刷当前格；1 → 含 1 环（7 格）；2 → 含 2 环（19 格）。
   * 成熟建造游戏都是这个手感：小笔刷修边、大笔刷推平。
   * 一次落笔会写到多格，返回值里带 cells 计数给提示用。
   * ============================================================ */
  M.TERRACE_BRUSH = 0;
  /* 笔刷：方格邻域。0 → 1 格；1 → 3×3 = 9 格；2 → 5×5 = 25 格。
     （v157.26 之前按六边形环扩张，现在跟地砖同一套方格坐标） */
  function _brushList(i, j) {
    var out = [[i, j]];
    var r = M.TERRACE_BRUSH | 0;
    for (var di = -r; di <= r; di++) {
      for (var dj = -r; dj <= r; dj++) {
        if (di === 0 && dj === 0) continue;
        out.push([i + di, j + dj]);
      }
    }
    return out;
  }
  M.terraceBrushSize = function () {
    var r = M.TERRACE_BRUSH | 0;
    var n = 2 * r + 1;
    return n * n;
  };

  /* 世界点 → **方格编号**（这是"建造只认方格"的入口）。
     渲染层只做坐标解算；"一铲能挖多深、基准取谁、钳在哪"是规则，在 GAME.terrain。 */
  M.gridAt = function (p) {
    if (!p) return null;
    var x = (p.x != null ? p.x : p[0]), y = (p.y != null ? p.y : p[1]), z = (p.z != null ? p.z : p[2]);
    var L = Math.hypot(x, y, z) || 1;
    if (L < 1e-9) return null;
    var d = [x / L, y / L, z / L];
    try { _gridAnchorFor(d); } catch (e0) { }
    try { return M.gridCellOf(d); } catch (e) { return null; }
  };
  /* ============================================================
   * v158.72（老板「建筑物或 3D 资产对底部地面进行自动平整修饰，
   *   周围腾出合理建筑空间」）：**落位即整平**
   * ------------------------------------------------------------
   * 与手动整平（铲子拖刷）走**同一个写入口** GAME.terrain.paint：
   *   层号取"该格自然高程 / TERRACE_H"四舍五入 —— 房子立在自己那一层，
   *   3×3 九格同高，脚下不再一半悬空一半埋土。
   * radius 以格为单位：1 = 3×3（占地 + 一圈院子），2 = 5×5。
   * ⚠️ 只写地形数据、只置脏标记，不在这里重建几何（重建由渲染循环节流做）。
   * ============================================================ */
  /* v158.74（老板第 16 条「建筑周围没有留出一定的空间……应该清空出来几米宽的
     一个空巷子，原有的树木草丛抹除掉」）：
     落位整平从 1 环（3×3 = 6m 见方）扩到 2 环（5×5 = 10m 见方）——
     2m 建造格 × 5 格 = 10m，扣掉建筑本体 2~3m，四周各留 3~4m 空巷。
     ⚠️ 只扩"落位整平"，玩家手动整平工具的笔刷大小不动（那是另一套刻度）。 */
  M.SURF_LEVEL_R = 2;                  /* 落位自动整平半径（格） */
  M.autoLevelAround = function (i, j, radius) {
    if (!GAME.terrain || !GAME.terrain.paint) return { lv: 0, cells: 0 };
    if (!_gridAnchor) { try { M.gridCellDir(i, j); } catch (eA0) { } }
    var dir = null;
    try { dir = M.gridCellDir(i, j); } catch (eA1) { dir = null; }
    if (!dir) return { lv: 0, cells: 0 };
    var e = 0;
    try { e = Math.max(0, sphElev(dir)) * HSC; } catch (eA2) { e = 0; }
    var unit = (GAME.TERRACE_H || 1.0);
    var lv = Math.round(e / unit);
    var r = (radius == null ? M.SURF_LEVEL_R : (radius | 0));
    var n = 0;
    for (var di = -r; di <= r; di++) {
      for (var dj = -r; dj <= r; dj++) {
        var res = null;
        try { res = GAME.terrain.paint(i + di, j + dj, lv); } catch (eA3) { res = null; }
        if (res && !res.rejected) n++;
      }
    }
    if (n) M._terraceDirty = true;
    return { lv: lv, cells: n };
  };

  M.terracePaintAt = function (p, lv) {
    if (!p) return null;
    var g = M.gridAt(p);
    if (!g) return null;
    var useLv = (lv == null) ? M.TERRACE_TARGET : lv;
    var list = _brushList(g.i, g.j), last = null, n = 0, rej = null;
    for (var k = 0; k < list.length; k++) {
      var r = GAME.terrain.paint(list[k][0], list[k][1], useLv);
      if (r && r.rejected) { rej = rej || r; continue; }
      if (r) { last = r; n++; }
    }
    M._terraceDirty = true;
    if (!n && rej) return rej;                 /* 整片都没写进去：把拒绝原因交出去 */
    if (last) last.cells = n;
    return last;
  };
  /* 恢复自然地形（同一支刷子，反方向） */
  M.terraceClearAt = function (p) {
    if (!p) return null;
    var g = M.gridAt(p);
    if (!g) return null;
    var list = _brushList(g.i, g.j), n = 0;
    for (var k = 0; k < list.length; k++) { GAME.terrain.clearAt(list[k][0], list[k][1]); n++; }
    M._terraceDirty = true;
    return { i: g.i, j: g.j, cells: n };
  };
  /* ============================================================
   * v157.21：**一笔**（拖刷补间）
   * ------------------------------------------------------------
   * 原来靠 mousemove 逐个采样：拖快的时候两个事件之间隔了好几格，
   * 中间就是**漏的** —— 拖完得到的是一串断断续续的斑块，
   * 玩家看到的就是"奇怪的形状"。
   * 现在把上一采样点到当前点之间按 0.6 米（约 1/9 格）插值补画，
   * 一笔下去必定是一条连续的带子。
   * ============================================================ */
  M.terraceStrokeAt = function (p) {
    if (!p) return null;
    var x = (p.x != null ? p.x : p[0]), y = (p.y != null ? p.y : p[1]), z = (p.z != null ? p.z : p[2]);
    var last = M._terraceLastP;
    M._terraceLastP = [x, y, z];
    var paint = M._terraceErase ? M.terraceClearAt : M.terracePaintAt;
    if (!last) return paint(p);
    var dx = x - last[0], dy = y - last[1], dz = z - last[2];
    var d = Math.hypot(dx, dy, dz);
    if (d < 0.6) return paint(p);
    var n = Math.min(48, Math.ceil(d / 0.6));
    var out = null;
    for (var i = 1; i <= n; i++) {
      var t = i / n;
      var q = [last[0] + dx * t, last[1] + dy * t, last[2] + dz * t];
      var r = paint(q);
      if (r) out = r;
    }
    return out;
  };
  /* 松手 / 切工具 → 立刻把几何对齐数据（不等节流那一拍） */
  M.terraceFlush = function () {
    if (!M._terraceDirty) return false;
    M._terraceDirty = false;
    M._terraceAt = Date.now();
    try { if (M._surf) rebuildSurf(camO.dir || [0, 1, 0]); } catch (e) { }
    return true;
  };
  M.terraceInfo = function () {
    return { tool: M.TOOL, target: M.TERRACE_TARGET, count: GAME.terrain ? GAME.terrain.count() : 0 };
  };

  /* ============================================================
   * v157：**把相机指到某个球面方向** —— 唯一正确入口
   * ------------------------------------------------------------
   * 陷阱：`camO.dir` 是 placeCamera 的**派生值**（每帧从 quat 重算并写回），
   * 外部 `camO.dir = [x,y,z]` 会在下一帧被覆盖 —— 表现为"我明明指过去了，
   * 画面还在原地"。实测拿它对准一座城，屏幕上只剩一片空地。
   * 要改朝向就改 **yaw/pitch**（或走这里），别碰 dir。
   * ============================================================ */
  M.lookAtDir = function (d) {
    if (!d) return null;
    var L = _hyp(d[0], d[1], d[2]) || 1;
    var x = d[0] / L, y = d[1] / L, z = d[2] / L;
    camO.pitch = Math.asin(Math.max(-1, Math.min(1, y)));
    camO.yaw = Math.atan2(x, z);
    camO.quat = null; camO._euler = null;
    return [camO.yaw, camO.pitch];
  };

  /* ============================================================
   * v157：地表层自检 —— 与 selfCheck（世界生成六层）并列的**第七层**
   * ------------------------------------------------------------
   * 判据只关心"地表层是不是真的存在且尺寸对"：
   *   ① 能建（格数、顶点数有下限，防"建了个空壳"也算通过）
   *   ② 真的进了场景（在 scene.children 里）
   *   ③ 能拆干净（destroySurf 后 _sr 为空 —— 这条是实测踩到的 bug：
   *      只清闭包 SR 不清 M._sr，外部一直以为还开着）
   * ⚠️ 全部带**下限**：空几何也能"没有异常"，但那是坏的。
   * ============================================================ */
  M.surfSelfCheck = function () {
    var out = { fails: [], metrics: {} };
    var was = M._surf;
    try {
      if (!M._surf) M.surfaceMode(true);
      var st = M.surfStats();
      out.metrics = st || {};
      if (!st) out.fails.push('S1/未构建: surfStats 为空');
      else {
        if (!(st.cells >= 200)) out.fails.push('S1/格数: ' + st.cells + '（下限 200）');
        if (!(st.verts >= 2000)) out.fails.push('S1/顶点: ' + st.verts + '（下限 2000）');
        if (!(st.ms >= 0)) out.fails.push('S1/耗时: ' + st.ms);
      }
      if (!SR || !SR.root) out.fails.push('S2/入口: 闭包 SR 为空');
      else {
        if (!SR.terr) out.fails.push('S2/地形层: 缺');
        if (!SR.plate) out.fails.push('S2/地块层: 缺');
        if (!SR.plateLine) out.fails.push('S2/描边层: 缺');
        /* S2b/景物层（v157j）：数量必须**有下限** —— 空数组也能"没有异常"，
           但那是坏的。同时要求至少出现两种景物，否则"只长草不长树"也算过。 */
        var scN = (SR.scatter && SR.scatter.meshes) ? SR.scatter.meshes.length : 0;
        var scC = (SR.scatter && SR.scatter.count) || 0;
        out.metrics.scatterMeshes = scN;
        out.metrics.scatterCount = scC;
        if (!(scN >= 2)) out.fails.push('S2b/景物种类: ' + scN + '（下限 2）');
        if (!(scC >= 200)) out.fails.push('S2b/景物数量: ' + scC + '（下限 200）');
        var inScene = false;
        if (scene) for (var i = 0; i < scene.children.length; i++) if (scene.children[i] === SR.root) inScene = true;
        if (!inScene) out.fails.push('S2/未入场景: surfaceLayer 不在 scene.children');
      }
      destroySurf();
      if (M._sr !== null || SR !== null) out.fails.push('S3/未拆干净: destroySurf 后仍有引用');
    } catch (e) {
      out.fails.push('S0/异常: ' + (e && e.message));
    } finally {
      try { if (!was) M.surfaceMode(false); } catch (e2) { }
    }
    out.ok = out.fails.length === 0;
    return out;
  };

  /* ============================================================
   * v157b：相机自检 —— 把老板那两条口径钉成断言
   * ------------------------------------------------------------
   * C1 贴地必须**平视**（俯角 < 5°）：这是"最下方转为平行于地平面"。
   * C2 高处必须**俯视**（俯角 > 70°），且与轨道视角接得上（→90°）。
   * C3 俯角随高度**单调**递增：中间不能有回摆（回摆 = 拉到一半突然抬头）。
   * 全部走 lookDistAt / pitchAt 这两个纯函数，不依赖渲染状态。
   * ============================================================ */
  M.camSelfCheck = function () {
    var out = { fails: [], metrics: {} };
    var eye = M.SURF_EYE || 1.7, top = (M.AGL_SURF || 55);
    var ldEye = lookDistAt(eye), ldTop = lookDistAt(top * 0.999);
    var pEye = M.pitchAt(eye), pTop = M.pitchAt(top * 0.999);
    out.metrics = { lookEye: +ldEye.toFixed(1), pitchEye: +pEye.toFixed(1), pitchTop: +pTop.toFixed(1) };
    if (!(isFinite(ldEye) && ldEye > 20)) out.fails.push('C1/贴地注视距离: ' + ldEye + '（应 > 20 米）');
    if (!(isFinite(pEye) && pEye < 5)) out.fails.push('C1/贴地不平视: ' + pEye.toFixed(1) + '°（应 < 5）');
    if (!(isFinite(pTop) && pTop > 70)) out.fails.push('C2/高处不足俯视: ' + pTop.toFixed(1) + '°（应 > 70）');
    var prev = -1, mono = true, bad = 0;
    for (var a = 0; a <= (M.AGL_SURF || 55); a += 5) {
      var p = M.pitchAt(a);
      if (!isFinite(p)) { bad++; break; }
      if (p < prev - 0.01) { mono = false; }
      prev = p;
    }
    if (bad) out.fails.push('C3/非有限: pitchAt 返回了非数值');
    if (!mono) out.fails.push('C3/非单调: 俯角在某个高度回摆了');
    out.ok = out.fails.length === 0;
    return out;
  };

  /* ============================================================
   * v157q：**相机防穿模自检**（老板：「有时候会穿模（相机跑到地形下了）」）
   * ------------------------------------------------------------
   * 走的是**真实的 placeCamera**，不是复现一遍公式 ——
   * 复现公式的自检会在"公式改了但 placeCamera 没跟上"时全绿，那是假绿。
   *
   * 扫 4 个纬度 × 24 个方位，每个都尽量贴地（dist = R+2 逼出最差情况），
   * 读 cam.position 的实际半径，跟该方向的地面（地砖顶面）比。
   *
   * 判据全部带**下限**：样本数 ≥ 96、低于地面的方位数必须为 0、最小间隙必须 > 0。
   * 没有下限的话，"一次都没扫"也会算通过。
   * ============================================================ */
  /* ============================================================
   * v157.31：**滚轮落地的唯一出口** —— "想贴地"这一下把半径抬到安全高度。
   * ------------------------------------------------------------
   * 老板要「观察窗口不动」：地形不许在**平移/转视角**时改相机。
   * 但滚到底还是要防钻山 —— 所以只在**滚轮那一次**调用本函数夹一次，
   * 夹完就写进 camO.dist（一个数），之后平移期间再也不重算。
   * 唯一出口：wheel 与自检都读它，别处不许再写一份地形下限。
   * ============================================================ */
  /* v157.34：**真实离地高度**的按需出口（每帧不再算）—— 探针/UI 才用。
     内部才读地形，placeCamera 不调它。 */
  M._aglOf = function () {
    var dir = camO.dir || [0, 1, 0];
    try { return +((camO.dist - R) - (elevAvgAt(dir) || 0)).toFixed(2); }
    catch (e) { return +(camO.dist - R).toFixed(2); }
  };

  /* v157.35：相机正下方地形高（世界单位）—— 只给"输入时快照"与探针用。
     单点采样，不做 2 环平均：平均会被山脊拉动，正是"跨山脊地表变虚"的老原因。 */
  M._groundAt = function () {
    try { return +(groundHAt(camO.dir || [0, 1, 0]) * HSC).toFixed(2); } catch (e) { return 0; }
  };

  /* v158.0（P0）：**地形高度采样唯一出口**（dir 或 ci → 世界单位）。
     只读 groundHAt（地表层的既有口径，含整平台面），绝不另算 heightAt；
     ⛔ 不许把它搬进 placeCamera 函数体 —— §243①e 锁死那里不许读地形。 */
  M._groundAtUnit = function (dirOrCi) {
    var d = null;
    if (Array.isArray(dirOrCi)) d = dirOrCi;
    else if (dirOrCi != null && _tileCells && _tileCells[dirOrCi | 0]) {
      d = _tileCells[dirOrCi | 0].dir;
    } else if (dirOrCi == null) d = camO.dir || [0, 1, 0];
    if (!d || d.length < 3) return 0;
    try { return +(groundHAt(d) * HSC).toFixed(3); } catch (e) { return 0; }
  };

  /* ============================================================
   * v158.71：**可站立表面**（渲染表面 → 交互口径的唯一出口）
   * ------------------------------------------------------------
   * 老板：「人沉进地面了，说明表面渲染存在高度差异，区分各情况如何交互」。
   * 实测（p_diag_v15871）：人物脚底 318.965，地砖顶面 319.243 —— **沉 0.278m**。
   * 根因不是"人物放错了"，是**两张曲面本来就不在一个高度**：
   *   ① 地形层（野地）顶点 = R + groundHAt·HSC + 0.03
   *   ② 地砖顶面（平台）= R + groundHAt·HSC + SURF_PLIFT(0.4)，台面格还再抬
   *      `th·HSC − 0.4`（台面本体），所以"砖顶"才是玩家看见并踩到的那层；
   *   ③ `_groundAtUnit` 只到 ① 的基准（不含砖厚）—— 它是**地形面**，不是表面。
   *
   * 于是同一个人物在三套数里各差一截：pose.h 用 `_groundAtUnit`、
   *   渲染用 `sphElev`（连整平台面都没算）、交互又拿 pose.h 比。
   * 现在把"能站上去的那一层"单列：
   *   · 砖范围内（SR 存在且格在 g0±RANGE 圆内）→ 砖顶（+SURF_PLIFT）
   *   · 砖范围外的野地                        → 地形层顶点（+SURF_TOP_WILD）
   *   · 地表层还没建（轨道/初次落地之前）      → 按野地给，别凭空抬 0.4
   * 使用者：人物落位、地表相机锚点、登机/走近判定、放置幽灵、拾取。
   *   **飞行 AGL / 大气层高度仍用 `_groundAtUnit`** —— 那是"离地"的物理基准，
   *   砖厚 0.4m 对一次 360m 的爬升没有意义，混进来反而让 HUD 数字跳。
   * ============================================================ */
  /* 砖面高度（格内双线性）—— surfTopAt 的内部件。
     为什么不能直接用 groundHAt(点)：地砖的顶面是**四个角点插值出来的曲面**，
     而 groundHAt 取的是该点的精确 fBm 值。2 米格内两者能差 0.1m，
     人就会"脚踩着空气"（实机 0.122m）。玩家看见并踩到的是砖面，不是 fBm。 */
  function _plateTopAt(u) {
    var A = _gridAnchor;
    if (!A) return null;
    var g = null;
    try { g = M.gridCellOf(u); } catch (eG) { return null; }
    if (!g) return null;
    var CELL = M.BUILD_CELL || 2;
    var th = _terrHOfIJ(g.i, g.j);
    if (th != null) return { h: Math.max(0, th), g: g };
    /* 格内坐标（0..1）：g.u/g.v 是"含全局锚偏移"的米坐标，g.i/g.j 也是全局格号，
       所以 pu = g.u/CELL − g.i + 0.5 —— 减掉 g.i 就等于同时减掉了锚偏移。
       ⚠️ 别写成 (g.u − (g.i − origin.i − 0.5)·CELL)：那个式子里 g.u 多带了一份
       origin.i·CELL，重锚之后 pu 会一路 clamp 到 1，砖面高度整个算错（实测差 0.30m）。 */
    var pu = g.u / CELL - g.i + 0.5;
    var pv = g.v / CELL - g.j + 0.5;
    pu = Math.max(0, Math.min(1, pu)); pv = Math.max(0, Math.min(1, pv));
    function ce(gi, gj) {
      var d = _gridDirOf((gi - _gridOrigin.i - 0.5) * CELL,
                         (gj - _gridOrigin.j - 0.5) * CELL, A);
      var e = 0;
      try { e = sphElev([d.x, d.y, d.z]); } catch (xE) { e = 0; }
      return Math.max(0, e);
    }
    var eSW = ce(g.i, g.j), eSE = ce(g.i + 1, g.j),
        eNE = ce(g.i + 1, g.j + 1), eNW = ce(g.i, g.j + 1);
    var e = eSW * (1 - pu) * (1 - pv) + eSE * pu * (1 - pv)
          + eNW * (1 - pu) * pv + eNE * pu * pv;
    return { h: e, g: g };
  }

  M.surfTopAt = function (dirOrCi) {
    var d = null;
    if (Array.isArray(dirOrCi)) d = dirOrCi;
    else if (dirOrCi != null && _tileCells && _tileCells[dirOrCi | 0]) {
      d = _tileCells[dirOrCi | 0].dir;
    } else if (dirOrCi == null) d = camO.dir || [0, 1, 0];
    if (!d || d.length < 3) return R;
    var L = _hyp(d[0], d[1], d[2]) || 1;
    var u = [d[0] / L, d[1] / L, d[2] / L];
    var sr = (M._sr || SR);
    /* ③ 水面（v158.71）：整平格**优先**（填湖造陆要站在台面上），
       只有"非整平 + 自然地形明显低于水位"才按水处理。 */
    var _isTerrLv = (_terrLevelHAt(u) != null);
    if (!_isTerrLv) {
      var _eNat = 0;
      try { _eNat = sphElev(u) * HSC; } catch (eWN) { _eNat = 0; }
      var _wTop = (M.WATERLEVEL == null ? 0.038 : M.WATERLEVEL) * HSC;
      if (_eNat < _wTop - (M.SURF_WATER_DROP == null ? 0.35 : M.SURF_WATER_DROP)) {
        return +(R + _wTop - (M.SURF_WADE == null ? 0.30 : M.SURF_WADE)).toFixed(3);
      }
    }
    /* ① 砖范围内 → 砖顶（角点插值 + 砖厚），这才是玩家看见并踩到的那层 */
    if (sr && sr.g0) {
      var pt = _plateTopAt(u);
      if (pt && pt.g) {
        var di = (pt.g.i | 0) - (sr.g0.i | 0), dj = (pt.g.j | 0) - (sr.g0.j | 0);
        var rg = (sr.range == null ? 20 : sr.range);
        if (di * di + dj * dj <= rg * rg) {
          return +(R + pt.h * HSC + (M.SURF_PLIFT == null ? 0.4 : M.SURF_PLIFT)).toFixed(3);
        }
      }
    }
    /* ② 野地 / 地表层未建 → 地形层顶点（+SURF_TOP_WILD） */
    return +(R + (M._groundAtUnit(u) || 0) + M.SURF_TOP_WILD).toFixed(3);
  };

  M.camFloorAt = function (dir) {
    var f = R + (M.SURF_EYE || 1.7);
    try {
      var gh = groundHAt(dir || camO.dir) * HSC;
      if (isFinite(gh) && gh > 0) f = Math.max(f, R + gh + (M.SURF_EYE || 1.7));
    } catch (e) { }
    return f;
  };

  M.camGuardCheck = function () {
    var out = { fails: [], metrics: {} };
    var keepYaw = camO.yaw, keepPitch = camO.pitch, keepDist = camO.dist;
    var keepSurf = M._surf;
    var n = 0, badFloor = 0, minGap = 1e9, worst = null;
    var rMin = 1e9, rMax = -1e9;
    try {
      /* v159.1：**轨道态**跑这段，别强推地表态。
         `surfaceMode(true)` + `dist=R+40` 会走地表机位，而地表机位贴着人物、
         半径随**脚下地形**变（96 个方位最大差 3.4m）—— 于是"C4 半径随方位变"
         必红。它本来要证的是"轨道相机在所有方位半径一致"，前提就设错了。
         dist 取 R+200：高于最高地形（~40m），否则 floor 抬升也会让半径随方位变
         （那是下限保护，由 C4/滚轮下限单独判）。 */
      M.surfaceMode(false);
      for (var li = 0; li < 4; li++) {
        var lat = -0.55 + li * 0.37;
        for (var ai = 0; ai < 24; ai++) {
          var lon = ai * Math.PI * 2 / 24;
          camO.yaw = lon; camO.pitch = lat;
          camO.quat = null; camO._euler = null;
          /* ① 半径恒定：固定一个"玩家给的"距离，96 个方位渲染出来的 |pos| 必须一样。
             这一条是老板那句"观察窗口不动"的**正面证据** —— 旧版这里每个方位都不同。 */
          camO.dist = R + 200; _syncZoom();   /* v159.1：轨道态，高于地形 */
          for (var w = 0; w < 20; w++) placeCamera();
          var camR = Math.sqrt(cam.position.x * cam.position.x +
                               cam.position.y * cam.position.y +
                               cam.position.z * cam.position.z);
          if (camR < rMin) rMin = camR;
          if (camR > rMax) rMax = camR;
          /* ② 滚轮下限：camFloorAt 必须能挡住"钻进山里"（限一次性使用，不是每帧跟随） */
          var fl = M.camFloorAt(camO.dir);
          var groundR = R + Math.max(0, groundHAt(camO.dir) * HSC) + 0.4;
          var gap = fl - groundR;
          n++;
          if (gap < minGap) {
            minGap = gap;
            worst = { lat: +lat.toFixed(2), lon: +lon.toFixed(2), gap: +gap.toFixed(2) };
          }
          if (gap < -0.01) badFloor++;
        }
      }
    } catch (e) {
      out.fails.push('C4/异常: ' + (e && e.message));
    } finally {
      camO.yaw = keepYaw; camO.pitch = keepPitch; camO.dist = keepDist;
      camO.quat = null; camO._euler = null; _syncZoom();
      try { if (!keepSurf) M.surfaceMode(false); } catch (e2) { }
    }
    var spread = +(rMax - rMin).toFixed(4);
    out.metrics = { samples: n, radiusSpread: spread, floorBelow: badFloor, minFloorGap: +minGap.toFixed(2), worst: worst };
    if (!(n >= 96)) out.fails.push('C4/样本不足: ' + n + '（下限 96）');
    if (!(spread <= 0.01)) out.fails.push('C4/半径随方位变: 最大差 ' + spread + ' 米（地形又在改相机了）');
    if (badFloor > 0) out.fails.push('C4/滚轮下限失效: ' + badFloor + '/' + n + ' 个方位仍会钻进地面（最差 ' +
      (worst ? worst.gap + ' 米）' : '') + '）');
    if (!(minGap > 0)) out.fails.push('C4/最小间隙: ' + minGap.toFixed(2) + ' 米（必须 > 0）');
    out.ok = out.fails.length === 0;
    return out;
  };

  /* ============================================================
   * v157d：**射线与地面求交**（真地形，不是光滑球）
   * ------------------------------------------------------------
   * 老板：「落地之后，鼠标悬停地块高亮，但高亮地块与鼠标总是有点距离错位」。
   *
   * 根因：拾取用的是 `_collider` —— 半径 R+0.6 的**光滑球**（看不见，只做拾取）。
   * 而地表在 R + 地形高×HSC（平原约 R+5，山地 R+30）。
   * 射线从斜上方下来，先穿过光滑球、再走几米才碰到真实地面 ——
   * 于是反查出来的格沿着视线往远处偏，高度差越大偏得越多。
   * 这正是"有点距离、不是完全正对"。
   *
   * 解法：迭代把"求交的球半径"逼近真实地形半径。
   *   ① 先和半径 R 的球求交 → 得到一个方向；
   *   ② 按该方向取地形高 → 得到新的球半径；
   *   ③ 再求交 → 直到半径不再变化（通常 2~3 次收敛）。
   * 每次迭代只多一个 sphElev，比 raycast 196K 三角形的 globe 便宜得多。
   * ============================================================ */
  function _raySphereT(o, d, r) {
    var b = o.x * d.x + o.y * d.y + o.z * d.z;
    var c = o.x * o.x + o.y * o.y + o.z * o.z - r * r;
    var disc = b * b - c;
    if (disc < 0) return null;
    var sq = Math.sqrt(disc);
    var t1 = -b - sq, t2 = -b + sq;
    if (t1 > 1e-3) return t1;
    if (t2 > 1e-3) return t2;      /* 相机在球内时取出口 */
    return null;
  }
  /* 返回 { dir: 命中点单位方向, r: 命中处的半径, ok: 是否收敛 } */
  function groundHit(ray) {
    var o = ray.origin, d = ray.direction;
    var rr = R, dir = null, ok = false;
    for (var i = 0; i < 6; i++) {
      var t = _raySphereT(o, d, rr);
      if (t == null) break;
      var L = Math.hypot(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t) || 1;
      dir = [(o.x + d.x * t) / L, (o.y + d.y * t) / L, (o.z + d.z * t) / L];
      var e = 0;
      try { e = groundHAt(dir); } catch (eS) { e = 0; }
      var nr = R + e * HSC;
      if (Math.abs(nr - rr) < 0.05) { rr = nr; ok = true; break; }
      rr = nr;
    }
    return { dir: dir, r: rr, ok: ok };
  }
  M.groundHit = groundHit;          /* 暴露：放置预览/自检共用同一把尺子 */

  /* ============================================================
   * v157d：**拾取格的唯一出口**
   * ------------------------------------------------------------
   * 为什么不能只用 groundHit：那是**解析近似**——从半径 R 的球开始迭代，
   * 遇到起伏大的地方会收敛到错误的盆地（实测高亮偏出画面 240~334 px）。
   *
   * 正解：直接 raycast **玩家看到的那块网**，命中即所见，没有近似。
   *   ① `SR.plate`（地砖，469 格 × 12 三角形 ≈ 5.6K）—— 近处，准确到格
   *   ② `SR.terr` （地形层，16K 三角形）—— 地砖范围外的野地
   *   ③ `groundHit`  —— 再往外（超出地表层），退回解析
   * 三级都 miss 才返回 -1。5.6K 三角形的 raycast 约 1ms，比算错便宜得多。
   * ============================================================ */
  function pickCiByRay(rc, fallbackPoint) {
    if (!SP || !SP.nearestCell) return -1;
    if (M._surf && SR) {
      if (SR.plate) {
        var h1 = rc.intersectObject(SR.plate, false);
        if (h1.length) {
          var p1 = h1[0].point;
          return SP.nearestCell([p1.x, p1.y, p1.z]);
        }
      }
      if (SR.terr) {
        var h2 = rc.intersectObject(SR.terr, false);
        if (h2.length) {
          var p2 = h2[0].point;
          return SP.nearestCell([p2.x, p2.y, p2.z]);
        }
      }
    }
    /* 轨道模式（或地表层都 miss）走原来的光滑球点 —— 远景下它足够准。
       地表层 miss 时也拿它兜底，总比返回 -1 让高亮消失好。 */
    if (fallbackPoint) return SP.nearestCell([fallbackPoint.x, fallbackPoint.y, fallbackPoint.z]);
    var g = groundHit(rc.ray);
    return (g && g.dir) ? SP.nearestCell(g.dir) : -1;
  }
  M.pickCiByRay = pickCiByRay;

  /* ============================================================
   * v157i：**转向契约表**（唯一语义来源）
   * ------------------------------------------------------------
   * 老板 2026-11-08 20:46 给的是功能定义，不是"翻符号"：
   *   ① 高空左键：揪住球拖 —— 绕球心、内容跟手，「轴心就是球心」；
   *   ② 高空右键：以相机为轴心转头，无角度上限，**360° 自由**；
   *   ③ 地表左键：揪住地面一点 —— 绕球心随鼠标左右前后移动。
   *
   * 于是两个键从此**不再共用一套符号**：
   *   左键 = `grab`（抓取）：射线求真实球面点 → 两点旋转 → 反算 yaw/pitch。
   *          不需要灵敏度常数，抓取点误差实测 2~8px。
   *   右键 = `look`（转头）：相机自身为轴心，只有符号需要按场景区分
   *          （`lookPitch` 轨道正=抬头、地表正=低头，同一符号画面走向相反）。
   *
   * ⚠️ 改这里等于改手感。smoke §243⑪ / §243⑪b 锁死这两条。
   * ============================================================ */
  var TURN = {
    /* 左键：抓取。不看符号 —— 走"射线求交 + 两点旋转"，见 mousemove 里 v157i 段 */
    left: 'grab',
    /* 右键：转头（相机为轴心，水平 ±180° 环绕 = 可连转一圈） */
    lookYaw:   { orbit: -1, surf: -1 },
    /* v158.74（老板「右键拖动视角的上下翻转一下，与操作习惯刚好相反，其他不变」）：
       地表从 +1 翻成 −1 —— 现在"上拖 = 抬头 / 下拖 = 低头"。
       ⚠️ 只翻**地表**这一格：高空轨道的上下手感是另一条（老板说"其他不变"）。 */
    lookPitch: { orbit: -1, surf: -1 }
  };
  M.TURN = TURN;
  /* 灵敏度只作用于**右键转头**。左键是抓取，不需要任何常数
     （所以原来的 TURN_K_YAW / TURN_K_PITCH 已随抓取改造退役）。 */
  M.TURN_K_LOOK = 0.005;
  M.TURN_K_SURF = 0.0045;

  M.rebuildSurf = rebuildSurf;  M.surfStats = function () {
    return SR ? { cells: SR.cells, verts: SR.verts, ms: SR.builtMs, ci: SR.ci, timing: SR.timing || null } : null;
  };
  /* v157.35：只读探针出口 —— 地表层当前透明度（P0 要量"它到底在哪一档消失"）。
     纯读，不参与任何逻辑。 */
  M.surfAlpha = function () { return _surfFade; };
  M.surfSpan = function () { return (M.SURF_GRID_RANGE || 0) * (M.BUILD_CELL || 2); };
  /* ============================================================
   * v156.52（老板「提供一个正位按钮（把球体摆正）」）——
   * 把视角恢复到初始方位（= 轴线竖直、北极在上、视角在东南方向俯视）。
   * 注意：清的不只是 yaw/pitch/dist，**还必须清 lookYaw/lookPitch**（自由视线偏移），
   * 否则按了「正位」球是正了、视线还歪着，等于没复位。
   * ============================================================ */
  M.resetView = function () {
    camO.yaw = 0.8; camO.pitch = 0.42; camO.dist = R * 2.9;
    camO.quat = null; camO.dir = null; camO._euler = null;
    _syncZoom();   /* 强制 placeCamera 用欧拉角重建 q（丢弃 roll） */
    camO.lookYaw = 0; camO.lookPitch = 0;
    try { touch(); redraw(); } catch (e) { }
  };
  M.ZOOM_MAX = R * 50;                                    /* 外界：老板指定的最大空间 */

  /* v91.33（性能）：版本戳（把 M.render 里的内联拼串抽出，预建时可预盖）。 */
  M._pverOf = function () { return (SP.seed3 ? SP.seed3() : 0) + '|' + (SP.sub || 0) + '|' + (SP.PLANET ? JSON.stringify(SP.PLANET) : ''); };
  M._mkVerOf = function () { return (((GAME.mapSliceOf && GAME.mapSliceOf()) || {}).cities || []).map(function (c) { return c.id + ':' + c.x + ',' + c.y; }).join('|') + '#' + _tileSub;   /* v157.85：`#pl<pos>`（前传君主站位）随前传退役删除 */ };
  M._flVerOf = function () { var sl = (GAME.mapSliceOf && GAME.mapSliceOf()) || {}; var fp = Object.keys(sl.forts || {}).sort().join(','); var wp = (sl.wilds || []).map(function (w) { return w.ci; }).sort(function (a, b) { return a - b; }).join('|'); var _ck = ''; if (GAME.camp && GAME.camp.found) { var cf = GAME.camp.found(); var n = 0, dm = 0; Object.keys(cf).forEach(function (k) { n++; if (cf[k].mode) dm++; }); _ck = '#c' + n + '/' + dm; } /* v158.25：ruin 段随遗迹系统退役 */
      /* v93.2：村社——活着几处、护着几处、空了几处（任一变化都要重建标记） */
      if (GAME.state && GAME.state.villages) {
        var _vva = GAME.state.villages, _vn = 0, _vg = 0, _vd = 0;
        Object.keys(_vva).forEach(function (k) { _vn++; if (_vva[k].guardAt > 0) _vg++; if (_vva[k].dead) _vd++; });
        _ck += '#v' + _vn + '/' + _vg + '/' + _vd;
        /* 世界新开垦的聚落也要进指纹，否则"长出来了"但地图不重画 */
        _ck += '#n' + Object.keys((GAME.state && GAME.state.villageNew) || {}).length;
      } return fp + '#' + wp + '#' + _tileSub + '#' + (GAME.memorial ? GAME.memorial.total() : 0) + _ck; };
  M._arVerOf = function () { var sl = (GAME.mapSliceOf && GAME.mapSliceOf()) || {}; return (sl.marches || []).map(function (m) { return m.id + ':' + m.cityId + '>' + m.tci; }).join('|') + '#' + _tileSub; };
  /* v91.33：**后台预建**全场景（进游戏后调用）—— 含**全部版本戳**（否则首次 M.render 会全量重建）。
     v91.35：拆成**可分段**的步骤（`preloadSteps`）—— 每段之间让出事件循环，避免一次性同步阻塞主线程。
     段序 = 原同步 preload 的展开（严格同序，结果一致）。 */
  M.preloadSteps = function () {
    if (built) return [];               /* 已建 → 零步骤 */
    if (typeof THREE === 'undefined') return [];
    /* ⚠️ v91.35：**先建渲染器，失败即零步骤** —— jsdom（无 WebGL）下 `ensure()` 会抛、
       scene/R3 保持 undefined；若不在此拦下，分帧运行器会吞掉抛错、继续跑完 `finish`，
       把 `built` 置成 true（此时 scene 是 undefined）→ 之后 `M.rebuild()` 里
       `scene.remove(_wonderGrp)` 必崩（"Cannot read properties of undefined"）。
       实测该坑曾让「存档往返」e2e 断言整条红。 */
    try { ensure(); } catch (e) { return []; }
    if (!R3 || !scene) return [];
    var steps = [
      { label: 'sphere', run: function () { if (SP && SP.build) SP.build(SP.sub); } },
      /* v91.46（老板）：「星环加载很慢，一开始没出来、过一会突然出现」——
         奇观 .glb.js 是 2~7MB 的 base64 脚本，**异步加载**（注入 script 即返回）。
         此前它排在**最后**（sphere→globe→tiles→regions→markers→wonder）→ 脚本要等前面
         ~1.6s 的重活跑完才开始下载 → 地图已现、奇观却迟迟不来。
         现**提前到第 2 步**：脚本立刻开始下载，其下载/解析与后续 globe/tiles/regions 重活
         **并行** → 地图出现时奇观基本就绪（buildWonder 只注入脚本、即时返回，不阻塞后续）。
         仅依赖 sphere 已建（cells 就位），不依赖 tiles/markers。 */
      { label: 'wonder', run: function () { buildWonder(); } },
      { label: 'globe+tiles', run: function () { buildGlobe(); buildTiles(TILE_SUB); } },
      { label: 'regions', run: function () { buildRegions(); } },
      { label: 'markers', run: function () { buildMarkers(); buildTowns(); buildFlags(); buildMarchArrows(); } },
      /* 陨石带是**装饰**：失败也不能中断分帧加载（否则 built 永远不置 true，地图不渲染）。 */
      { label: 'belt', run: function () { try { if (buildBelt) buildBelt(); } catch (eBelt0) { } } },
      /* v91.46：**等奇观就绪再出图**（轮询让出主线程 → glb onload + 解析能跑完）。
         放在最后重活（regions/markers）之后 —— 那时脚本多半已下载完，只需等解析，
         首帧即"地图 + 奇观"一起出现，不再分两次"蹦"。超时（maxWait）则先出地图。 */
      { label: 'wonder-ready', run: function () { }, waitFor: function () {
        if (!M._wonderGrp) return true;                     /* 无奇观/已失败 → 不等 */
        return !!(M._wonderBody && M._wonderSpin && M._wonderSpin.material && M._wonderSpin.material.map);
      }, maxWait: 2500 },
      { label: 'finish', run: function () {
        M._pver = M._pverOf(); M._mkVer = M._mkVerOf(); M._flVer = M._flVerOf(); M._arVer = M._arVerOf();
        try {
          /* ============================================================
           * ⛔ v158.83 事故复盘：这里曾经挂着 `_warpTick` / `_mobTick`，
           *   但 **preloadSteps 是"加载完成执行一次"**，不是每帧循环。
           *   实机后果：跃迁遮罩亮一下就停住、野怪全部停在球心(0,0,0) ——
           *   功能代码全对、探针全绿（探针自己手动调 tick，绕过了入口），
           *   玩家却一只怪都看不见。正是"验证必须从玩家入口进去"的反例。
           *   两个 tick 已移到 `M.render`（每帧真入口）。这里只留首帧摆相机。
           * ============================================================ */
    placeCamera();
          if (wcv && typeof window !== 'undefined') {
            wcv.width = window.innerWidth || 1680; wcv.height = window.innerHeight || 900;
            R3.setSize(wcv.width, wcv.height, false); cam.aspect = wcv.width / wcv.height; cam.updateProjectionMatrix();
          }
          R3.render(scene, cam);
        } catch (e) { }
        if (R3 && scene) built = true;   /* 只有渲染器真就绪才认"已建" */
      } },
    ];
    return steps;
  };
  M.preload = function () {
    if (built) return;
    var steps = M.preloadSteps();
    for (var i = 0; i < steps.length; i++) steps[i].run();
  };
  /* ============================================================
   * v92.243 · 光照总闸（唯一出口）
   * ------------------------------------------------------------
   * `mode`：'mix'（默认，全空间 + 太阳）/ 'sun'（只要单向光，对比最强）/
   *         'ambient'（只要全空间均匀光，最平但最不会看漏东西）。
   * `az/el`：太阳方位角/高度角（度）—— 决定受光面朝哪边。
   * 太阳颜色**不在这里定**，跟着 `SP.PLANET.starColor`（恒星色温）走。
   * 想调就一句：`GAME.map3d.setLight({ mode:'sun', sunInt:3.0 })`。
   * ============================================================ */
  /* 取值依据：v91.38 曾因"环境光太软太平"把奇观打成糊片，所以**太阳必须仍是主光**
     （3.2 远大于环境 0.34），环境光只负责"抬底"——让背光面/远景碎屑不至纯黑。 */
  /* ============================================================
   * v158.76：**当前表面**（js/surface.js）—— 渲染侧唯一查询口
   * ------------------------------------------------------------
   * 以前渲染假设"这颗星球一定有水、一定长树、配色一定是那九种地类的颜色"。
   * 现在全部改成读这份声明：水世界/荒漠/红巨星/悬浮群岛各自成立。
   * ⚠️ 每次调用都现取（不缓存）：换星球 = 换 SP.PLANET.surface，
   *   缓存住就会出现"换了球还在用上一颗的规则"。
   * ============================================================ */
  M.surfDef = function () {
    /* 读**地图球面**（SP = GAME.mapSphere）—— 渲染的规则必须与渲染的球是同一颗 */
    return (GAME.surface && GAME.surface.ofPlanet) ? GAME.surface.ofPlanet(SP && SP.PLANET)
      : { id: 'terran', name: '类地', water: true, life: true, glow: 0, islands: false, tint: [1, 1, 1] };
  };
  M.surfKind = function () { return M.surfDef().id || 'terran'; };
  M.LIGHT = { mode: 'mix', sunInt: 3.2, ambInt: 0.34, hemiInt: 0.28, fillInt: 0.60, az: -42, el: 34, term: 0.45 };
  /* 太阳方向（世界坐标，指向光源）与昼夜强度 —— 给 globe 的注入着色器共用。
     ⚠️ 模块加载时**不能**直接 `new THREE.Vector3(...)`：jsdom（无 THREE）下会整包加载失败，
     而 smoke-test 正是那样跑起来的 —— 一律延迟到 applyLight / 浏览器里再建。 */
  M._sunDir = (typeof THREE !== 'undefined' && THREE.Vector3) ? new THREE.Vector3(0, 1, 0) : null;
  M._termU = { value: 0.45 };
  /* v158.76：夜面往冷蓝偏多少（0 = 不染，1 = 全染）。一个数可调，不必改 shader。 */
  M.NIGHT_TINT = 0.85;
  M._nightU = { value: 0.85 };
  /* v157.89：地形起伏明暗的强度（0 = 关 · 1 = 默认）。老板觉得"不够立体"就往上给，
     觉得"太脏/太暗"就往回收 —— 一个数就能调，不必改着色器。*/
  M._reliefU = { value: 1.0 };
  /* v157.89 P1：片元级细节法线（近看颗粒）。
     ⚠️ 不能走 three 的 normalMap —— 球体是 MeshBasicMaterial，normalMap 对它无效（静默忽略）。
        这里把细节灰度贴图当高度场，在片元里求梯度自己扰动法线。*/
  M._detailTexU = { value: null };   /* 指向 makeGrainTex('n') 高度场（颜色图走 'c'，两个缓存 key）*/
  /* v157.93：**逐像素地貌配色**（B 方案）—— 颜色改由图集采样，不再吃顶点密度。
     每面 N² 个纹素：N=256 → 纹素 1.84 单位（顶点是 3.7，即 2 倍精度）；N=512 → 0.92 单位（4 倍）。*/
  M.COLOR_ATLAS_N = 256;
  M.useColorAtlas = true;
  M._colTex = null;         /* 烘好的图集（Texture）*/
  M._colTexU = { value: null };   /* 着色器采样器条目（编译后赋值也生效）*/
  M._colAtlasMs = 0;        /* 烘焙耗时（探针/断言）*/
  M.RELIEF_TEX = true;      /* v157.94：明暗走**逐像素法线图集**（关掉则退回逐顶点 vNrm，保命/对照）*/
  M._nrmTex = null;         /* 法线+曲率图集：RGB=法线(编码) A=曲率遮蔽 */
  M._nrmTexU = { value: null };
  M._nrmAtlasMs = 0;
  /* v157.95：水球方案 —— 水面 = 整球，海岸线由片元按高程图裁 */
  M.WATER_SPHERE = true;
  M._elevTex = null;
  M._elevTexU = { value: null };
  M._elevBakeMs = 0;
  M.WATERLEVEL = 0.038;      /* 与水面半径 R+1.0 对应的高程（1.0 / HSC）*/
  M._colAtlasKey = '';      /* 缓存键：种子+精度 —— globe 会被反复重建，不缓存就每次重烘 1.6 秒 */
  /* ============================================================
   * v158.95（老板「借鉴人家的地面，差距在哪里」+ 实测：脚下地面
   *   unique5bit=510/38400、水平梯度均值 2.3/255 —— 像素级就是平色渐变）
   * ------------------------------------------------------------
   * 病根不是配色，是**法线层被主动关掉了**：
   *   v157.89 上过一版细节法线，但采样坐标是 `uv * 120`（球面 uv），
   *   uv 在极点收敛、沿经度拉伸 → 平铺出"规律斑纹"，老板两次报过，于是默认关。
   * 现在换成**三平面投影**（世界坐标三个轴向平面按法线权重混合）：
   *   · 没有 uv，就没有极点汇聚/经度拉伸 → 斑纹根因消失；
   *   · 同一张无缝 fbm（makeGrainTex，lattice 用 % g 环绕）三个平面共用，
   *     不新增素材、不新增纹理；
   *   · 梯度用屏幕空间导数（dFdx/dFdy），不再多采 3 次；
   *   · 同一个高度值顺手调制 albedo（微观颗粒）→ 平色也被打破。
   * 尺度是**米**（DETAIL_M），不再是"放大倍数"这种跟分辨率绑定的量。
   * ============================================================ */
  M._detailU = { value: 1 };         /* 细节强度（0 = 关；默认开）*/
  M.DETAIL_M = 0.55;                 /* 三平面周期（米）：颗粒级。
                                        2.5 米时纹理被放大 ~2 倍，lattice 插值的方格会露出来（实测一片织纹）*/
  M._detMU = { value: 0.55 };
  M.setDetailM = function (m) {
    var n = (m == null) ? 0.55 : Math.max(0.08, Math.min(40, +m || 0.55));
    M._detMU.value = n; M.DETAIL_M = n;
    return n;
  };
  M.DETAIL_SLOPE = 18;               /* 高度差 → 法线倾角的放大系数*/
  M._detailAmpU = { value: 0.12 };    /* 颗粒压暗幅度（扫参：0.30 压暗 12.6% 越红线；0.22 在贴地视角偏脏；0.12 干净）*/
  /* v157.89：**强度基准**（M.setRelief 写它）。真正的 uniform = BASE × 高度淡出系数，
     见 placeCamera 的 `_reliefU` 更新 —— 淡出是为了近景不出现"刷痕"。*/
  M.RELIEF_BASE = 1.0;
  M.RELIEF_AGL_FULL = 520;      /* 海拔 ≥ 此值：起伏全量（看整球那一档）*/
  M.RELIEF_AGL_ZERO = 210;      /* 海拔 ≤ 此值：起伏归零（贴地那一档）*/
  /* v157.89c：起伏明暗的**归一化枢轴**。
     纯方向明暗只会压暗坡面（cos 是凹函数）→ 整幅必然变暗（实测 P90 掉 15%），
     老板一眼就是"变暗了"。修法不是削斜率（那是削立体感），而是除以"平均曝光"：
       系数 = (0.70 + 0.46·relV) / (0.70 + 0.46·pivot)
     其中 pivot = 全球顶点 relV 的平均值。这样对比度一分不少，平均亮度回到 1.0。
     太阳换方位时重算（applyLight 里调 _recalcRelPivot）。*/
  M._relPivotU = { value: 0.5 };
  M._globeNrmArr = null;
  M._recalcRelPivot = function () {
    var na = M._globeNrmArr, sd = M._sunDir;
    if (!na || !sd) return null;
    var sx = sd.x, sy = sd.y, sz = sd.z, sum = 0, cnt = 0;
    var L = Math.sqrt(sx * sx + sy * sy + sz * sz) || 1;
    sx /= L; sy /= L; sz /= L;
    for (var i = 0; i < na.length; i += 15) {       /* stride：9.9 万顶点抽 1/5，够稳且几乎不耗时 */
      var d = na[i] * sx + na[i + 1] * sy + na[i + 2] * sz;
      sum += (d < 0 ? 0 : (d > 1 ? 1 : d)); cnt++;
    }
    var pv = cnt ? (sum / cnt) : 0.5;
    M._relPivotU.value = pv;
    return +pv.toFixed(3);
  };
  /* ============================================================
   * v92.243 · 给**不受光的球面**注入太阳明暗（昼夜线）
   * ------------------------------------------------------------
   * 星球地表是 `MeshBasicMaterial`（v154e：为了让地形色"写入即所见"刻意不用光照）。
   * 但老板要"单向光模拟太阳"，纯 Basic 材质是照不出昼夜的 —— 于是用 onBeforeCompile
   * 在片元末尾乘一个方向因子：`1-term + term*(0.35 + 0.65*max(0,dot(N,Sun)))`。
   *   · 只**压暗**背光面，绝不提亮 —— 所以日面颜色与以前完全一致（不会再度发白）；
   *   · 球心在原点、地表是球 → 顶点位置本身就等于法线，不必依赖 objectNormal
   *     （Basic 的顶点着色器里 objectNormal 只在 USE_ENVMAP/USE_SKINNING 时才存在）；
   *   · `term = 0` 即完全关闭（一个数回到旧观感）；include 名字对不上时静默不生效，不会崩。
   * ============================================================ */
  /* v157.89：第二参 `withRelief` = 是否注入"地形起伏明暗"。
     只给球面开（地块/水面/标记物不开）：它们的法线不是地形法线，硬开会把侧面压黑。*/
  /* ============================================================
   * v158.93：**近地大气雾**（消除地平线上的多边形折线）
   * ------------------------------------------------------------
   * 老板「近地飞行时视野范围内的这个锯齿……不要再出现锯齿」。
   * 取证（v15893 探针 + agl30 截图）：山脊/地平线与天空的交界是**一串短直线段**，
   *   不是像素台阶 —— SSAA 只能把台阶抹软，抹不掉"折线"本身。
   *   根因是**几何**：R=300 的球上，30m 高的地平线只有 √(2Rh) ≈ 134m，
   *   而球面网格边长约 5.6m → 地平线上一格张角 2.4°，在 1080p 上约 47 像素
   *   —— 一个 47 像素长的直边接一个转角，人眼读到的就是锯齿。
   *   加密几何要 ×8 面数（8 万 → 65 万）才压到 12 像素，代价不可接受。
   *
   * 所以走**大气透视**（业界处理远景轮廓的标准手段，也是真实物理）：
   *   · 近地（agl ≤ 60m）时，45% 地平线距离开始把地形色混向天空色，
   *     到地平线（≈100%）完全融进天空 —— 折线的两端色差趋零，边缘自然消失；
   *   · 高空（agl ≥ 150m）完全不启用（整球俯瞰时地平线在球的轮廓上，
   *     那是"星球边缘"，本来就没有锯齿问题，也不需要糊一层雾）；
   *   · 中间 60→150m 平滑过渡（不是开关），跨过阈值时不会有亮度台阶。
   * 雾色取**天空色**（不是灰也不是黑）：混到与背景同色，边缘才是真的没有；
   *   老板 v158.79 骂过的那圈"暗影"是**脚下近处压暗**，与这条远景雾无关 ——
   *   这里从 45% 地平线才起步，脚下 40 米内一个像素都不动。
   * ============================================================ */
  function _hzU() {
    /* 用 GAME.map3d 而不是闭包里的 M：无 THREE 的早退分支里 M 还没定义，
       但 GAME.map3d 已经挂上去了（同一个对象，浏览器端就是 M 本身）。*/
    var Mx = GAME.map3d || {};
    if (!Mx._hz) {
      /* ⚠️ col 故意用**普通对象**而不是 THREE.Color：
         Color 的 setHex 会按 sRGB→线性转换（实测 0x0a1020 被转成 0.003/0.006/0.013
         ≈ 纯黑），而本项目的渲染器 outputColorSpace=Linear（不做编码），
         于是"雾色"混出来是黑的 —— 这正是"远山变黑山"的真正原因。
         给 {x,y,z} 时 three 的 vec3 上传统读 v.x/v.y/v.z，数值原样进 shader。 */
      Mx._hz = {
        near: { value: 60 }, far: { value: 120 }, k: { value: 0 },
        col: { value: { x: 10 / 255, y: 16 / 255, z: 32 / 255 } }
      };
    }
    return Mx._hz;
  }
  M._hzU = _hzU;
  /* 每帧一次：按当前离地高度算雾的起止与强度（唯一出口，别处不许再写这三个数） */
  function hazeTickPure(agl, dt) {
    var Mx = GAME.map3d || {};
    var HZ = _hzU();
    var a = (agl != null && isFinite(agl)) ? agl : 9999;
    var dHor = Math.sqrt(2 * R * Math.max(1, a));
    /* v158.93 调参（首版 0.55 起步 → 整座山体都发暗，像"沉进夜色"，老板会读成暗影）：
       收窄到**只雾化最后 14%** 的距离带 —— 山体颜色原样保留，只有轮廓边缘
       融进天空。地平线在屏幕上被强烈压缩，14% 的距离带正好盖住那条折线。 */
    var nr = Math.max(18, dHor * 0.50), fr = dHor * 0.92;
    if (fr < nr + 8) fr = nr + 8;                 /* GLSL smoothstep 要求 edge0<edge1 */
    HZ.near.value = nr; HZ.far.value = fr;
    /* ⛔ 只在**飞行态**启用：地表模式眼下地平线只有 √(2R·1.7) ≈ 32m，
       同样的比例会把"眼前 20 米"糊掉 —— 站在地上看不清远处是本末倒置。
       切换（上/下机）时用一阶平滑过 0.25 秒，避免雾突然出现/消失（老板：不能闪变）。 */
    var want = Mx._surf ? 0 : (1 - _ss(60, 150, a));
    var kNow = (Mx._hzKNow == null) ? want : Mx._hzKNow;
    var k1 = (dt > 0) ? Math.min(1, dt * 4) : 1;
    kNow += (want - kNow) * k1;
    if (Math.abs(want - kNow) < 0.002) kNow = want;
    Mx._hzKNow = kNow;
    /* 100% 混合：留任何余量都会让"山色 vs 天空色"重新出现一条折线边
       （实测留 10% 时 crop 里仍是一圈暗褐折边）。地平线本来就该是
       "地面在远处结束、交给天空"——混满之后交界处逐位同色，锯齿无处可显。*/
    HZ.k.value = kNow;
    /* ------------------------------------------------------------
     * 雾色 = **背景天空的实际颜色**（唯一真源，不许自己另算一套）。
     * 首版写死 0x0a1020、二版按昼夜自己算 srgb→linear —— 两次都对不上：
     *   实测这轮截图的天顶是深蓝 (10,16,32)，按昼夜算出来的是灰蓝，
     *   结果"远处山被雾成浅灰蓝、天空还是深蓝"，**交界反而更显眼**（把锯齿放大了）。
     * 现在直接读 scene.background：它是 Color 就取它（地表态会随 _skyDeep/_skySurf
     *   插值，这里自动跟随），是贴图（天空穹）就退回 _skyKeep 兜底。
     * 这样雾的终点与它后方的天空**逐位同色**，折线两端的色差趋零。
     * ------------------------------------------------------------ */
    try {
      var _bg = (scene && scene.background) ? scene.background : null;
      if (_bg && _bg.isColor) {
        HZ.col.value.x = _bg.r; HZ.col.value.y = _bg.g; HZ.col.value.z = _bg.b;
      } else if (Mx._skyKeep != null) {
        /* 背景是**天空贴图**时不要自己按昼夜推颜色 —— 试过两版（写死 / 按 sunElev 端点，
           见下方墓碑）：贴图经 colorSpace 解码后的实际屏幕色与公式算出来的对不上，
           雾色比天空亮一截 → 远山被"洗"成浅灰，交界反而更刺眼。
           实测天空就是这个值（截图取样 = (10,16,32)），直接用。 */
        var _h = Mx._skyKeep | 0;
        HZ.col.value.x = ((_h >> 16) & 255) / 255;
        HZ.col.value.y = ((_h >> 8) & 255) / 255;
        HZ.col.value.z = (_h & 255) / 255;
      }
    } catch (eHC) { }
    return { agl: +a.toFixed(1), near: +nr.toFixed(1), far: +fr.toFixed(1), k: +kNow.toFixed(3) };
  }
  M.hazeTick = hazeTickPure;

  function applyTerminator(mat, withRelief) {
    if (!mat || typeof mat.onBeforeCompile !== 'function') return mat;
    var REL = !!withRelief;
    /* v158.95：三平面梯度用 dFdx/dFdy —— WebGL1 需要显式开 OES_standard_derivatives
       （WebGL2 下该设置被忽略，无副作用）。不开的话片元编译失败 → 整片地形变黑。 */
    if (REL) mat.extensions = Object.assign({}, mat.extensions, { derivatives: true });
    mat.onBeforeCompile = function (sh) {
      /* ⚠️ v156.16：这里必须是 `{ value: … }` 的 **uniform 条目**，不能塞裸 Vector3。
         three 的 `WebGLUniforms.upload` 读的是 `entry.value`；塞裸对象时 `.value` 是 undefined，
         接着 `setValue(gl, undefined)` 就去读 `undefined.x` →
         页面报 `Cannot read properties of undefined (reading 'x')`（每个 program 首次上传炸一次，
         之后 three 认为已上传、不再炸 —— 所以看起来"偶发一次"而不是白屏）。
         这条从 v92.243 起一直在，也意味着**昼夜线（terminator）其实从未生效**。
         现在条目持有同一个 Vector3 引用，`applyLight()` 里 `.set(...)` 仍然生效。 */
      sh.uniforms.uSunDir = { value: M._sunDir };
      sh.uniforms.uTerm = M._termU;
      /* v158.76：夜面染色强度 / 表面自发光（红巨星的地缝会自己亮） */
      sh.uniforms.uNight = M._nightU;
      sh.uniforms.uSurfGlow = { value: +((M.surfDef() || {}).glow || 0) };
      /* v158.93：近地大气雾（见 _hzU 上方长注释） */
      var _HZ = _hzU();
      sh.uniforms.uHazeNear = _HZ.near;
      sh.uniforms.uHazeFar = _HZ.far;
      sh.uniforms.uHazeK = _HZ.k;
      sh.uniforms.uHazeCol = _HZ.col;
      /* v157.93：图集**半纹素内缩** —— 面边界 uv 到 1.0 时会采到隔壁格的纹素，
         实测表现为立方体面之间的细黑线（六个面各一条）。内缩半纹素即可。*/
      var _cN = (+M.COLOR_ATLAS_N || 256);
      var _cScale = 1 - 1 / _cN, _cInset = 0.5 / _cN;
      var _vHead = 'varying vec3 vWn;\nvarying float vFogD;\n'
        + (REL ? 'attribute float aShade;\nattribute float aFace;\nuniform float uDetM;\nvarying vec3 vNrm;\nvarying float vShade;\nvarying vec3 vWp;\nvarying vec2 vAUv;\n' : '');
      sh.vertexShader = _vHead + sh.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n  vWn = normalize(mat3(modelMatrix) * position);\n  vFogD = length((modelMatrix * vec4(position, 1.0)).xyz - cameraPosition);'
        + (REL ? ('\n  vNrm = normalize(mat3(modelMatrix) * normal);\n  vShade = aShade;\n  vAUv = (uv * ' + _cScale.toFixed(8) + ' + ' + _cInset.toFixed(8) + ' + vec2(mod(aFace, 4.0), floor(aFace / 4.0))) * 0.25;'
                  + '\n  vWp = (modelMatrix * vec4(position, 1.0)).xyz;') : '')
      );
      var _fHead = 'uniform vec3 uSunDir; uniform float uTerm;'
        + ' uniform float uNight; uniform float uSurfGlow;'
        + ' uniform float uHazeNear; uniform float uHazeFar; uniform float uHazeK; uniform vec3 uHazeCol;'
        + ' varying float vFogD;'
        + (REL ? (' uniform float uRelief; uniform float uPivot; varying vec3 vNrm; varying float vShade;'
                  + ' uniform sampler2D uDetailTex; uniform float uDetail; uniform float uDetAmp; uniform float uDetM;'
                  + ' uniform sampler2D uColTex; uniform sampler2D uNrmTex;'
                  + ' uniform mat4 modelMatrix; varying vec3 vWp; varying vec2 vAUv;') : '')
        + ' varying vec3 vWn;\n';
      var _body = '\n'
        + '  float _sdot = dot(normalize(vWn), normalize(uSunDir));\n'
        + '  float _sunL = clamp(_sdot, 0.0, 1.0);\n'
        /* ============================================================
         * v158.76（老板「太阳在仰角 34°，同意。改变星球的光照逻辑，白天黑夜分野，
         *   与太阳位置匹配。背面野外植物发出荧光，环境光做适应性增强，
         *   避免真的漆黑一片」）
         * ------------------------------------------------------------
         * 三条一起改（都用**同一个** dot(N, 太阳方向)，所以分野必然与太阳位置一致）：
         *   ① 日面：`0.26 + 0.74·_sunL^0.45` —— 幂次让"斜射"仍接近旧亮度
         *      （_sunL=0.5 → 0.80，旧值 0.775），**只有正对太阳时才到 1.0**（旧值也是 1.0），
         *      所以日面的观感与之前基本一致，不会发白；
         *   ② 夜面：底数 0.55 → **0.26** —— 以前"夜面"和"阴天"分不出来，
         *      现在是真的入夜（这一点是"分野"能被看见的前提）；
         *   ③ 夜面染色 + 表面自发光：夜面往冷蓝偏（0.72/0.86/1.22），再叠一层
         *      表面自发光（红巨星残骸的地缝）。夜面因此"暗而不死"。
         * ============================================================ */
        + '  float _day = smoothstep(-0.10, 0.22, _sdot);\n'
        + '  gl_FragColor.rgb *= (1.0 - uTerm) + uTerm * (0.26 + 0.74 * pow(_sunL, 0.45));\n'
        + '  float _night = (1.0 - _day) * uNight;\n'
        + '  gl_FragColor.rgb = mix(gl_FragColor.rgb,'
        + '    gl_FragColor.rgb * vec3(0.72, 0.86, 1.22) + vec3(0.008, 0.014, 0.030), _night);\n'
        + '  gl_FragColor.rgb += uSurfGlow * vec3(1.00, 0.34, 0.14) * (1.0 - _day);';
      if (REL) {
        /* 起伏明暗：用**真地形法线**与太阳夹角，0.70~1.16 的软包裹（无硬阴影）。
           · 只用一次乘，不叠第二套光照；日面仍以 1.0 为基准，不整体提亮。
           · 系数区间刻意不对称（压暗 30%、提亮 16%）：山体"抢眼"但不会把亮色顶爆。*/
        sh.uniforms.uRelief = M._reliefU;
        sh.uniforms.uColTex = M._colTexU;
        sh.uniforms.uNrmTex = M._nrmTexU;
        sh.uniforms.uDetail = M._detailU;
        sh.uniforms.uPivot = M._relPivotU;
        sh.uniforms.uDetAmp = M._detailAmpU;
        sh.uniforms.uDetM = M._detMU;
        sh.uniforms.uDetailTex = M._detailTexU;
        _body += '\n'
          /* v158.95：三平面细节法线（旧版是球面 uv + 偏移采样，见上方常量区注释）。*/
          + (M.RELIEF_TEX
              ? ('  vec4 _nt = texture2D(uNrmTex, vAUv);\n'
                 + '  vec3 _N0 = normalize(mat3(modelMatrix) * normalize(_nt.xyz * 2.0 - 1.0));\n'
                 + '  float _shadeV = 0.74 + _nt.a * 0.32;\n')
              : ('  vec3 _N0 = normalize(vNrm);\n'
                 + '  float _shadeV = vShade;\n'))
          + '  vec3 _up = abs(_N0.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);\n'
          + '  vec3 _T = normalize(cross(_up, _N0));\n'
          + '  vec3 _B = cross(_N0, _T);\n'
          /* 三平面高度场：法线三个轴向的权重归一化后混合同一张无缝噪声。
             近地（vFogD 小）全量、远景淡出 —— 否则整球俯瞰时每像素都在采细节，
             远看会变成一片噪点（1 像素对应几十米，采出来的是随机值）。 */
          + '  vec3 _bl = abs(normalize(_N0));\n'
          + '  _bl /= (_bl.x + _bl.y + _bl.z + 1e-5);\n'
          + '  vec3 _wp = vWp / max(0.08, uDetM);\n'
          + '  float _h0 = texture2D(uDetailTex, _wp.yz).r * _bl.x\n'
          + '           + texture2D(uDetailTex, _wp.xz).r * _bl.y\n'
          + '           + texture2D(uDetailTex, _wp.xy).r * _bl.z;\n'
          + '  float _dfd = 1.0 - smoothstep(220.0, 760.0, vFogD);\n'
          + '  float _dhx = dFdx(_h0), _dhy = dFdy(_h0);\n'
          + '  vec3 _Nd = normalize(_N0 + (_T * (-_dhx) + _B * (-_dhy)) * (' + (+M.DETAIL_SLOPE || 18).toFixed(1) + ' * 900.0 * uDetail * _dfd));\n'
          + '  gl_FragColor.rgb *= 1.0 + (_h0 - 0.5) * 2.0 * uDetAmp * uDetail * _dfd;\n'
          /* ⚠️ v157.89 P1 首版踩的坑：这里原本只有一条 `_rel`，用的是**扰动后**的法线，
             而它整体被 `uRelief` 闸门乘着 —— 于是近景浮雕淡出（uRelief=0）时，
             细节颗粒**跟着一起失效**（实测 zoom0.13 增益 0.0%）。两层必须解耦：
               · `_relV` 顶点法线 → 地形起伏，受 uRelief 管（远景）；
               · 细节颗粒用 `_relV − _relD` 的**差值**，只受 uDetail 管（近景），
                 且**只压暗不提亮** → 永不削顶；mipmap 把地形压平时差值为 0，
                 远景既不脏也不整体变暗（这一条是"对称写法"做不到的）。*/
          + '  vec3 _ct = texture2D(uColTex, vAUv).rgb;\n'
          + '  gl_FragColor.rgb *= _ct;\n'
          + '  vec3 _sunN = normalize(uSunDir);\n'
          + '  float _relV = clamp(dot(_N0, _sunN), 0.0, 1.0);\n'
          + '  float _relD = clamp(dot(_Nd, _sunN), 0.0, 1.0);\n'
          + '  float _relN = (0.70 + 0.46 * _relV) / (0.70 + 0.46 * uPivot);\n'
          + '  gl_FragColor.rgb *= mix(1.0, _relN, uRelief);\n'
          + '  gl_FragColor.rgb *= mix(1.0, _shadeV, uRelief);\n'
          + '  gl_FragColor.rgb *= 1.0 - uDetAmp * max(0.0, _relV - _relD) * uDetail;'
          /* ============================================================
           * v160.1（老板第 7.4 条 · 第二层「坡度材质过渡：陡坡露岩、缓坡留草，
           *   山体不再是整块色」）
           * ------------------------------------------------------------
           * 现在整座山的颜色只由生态（`sphBiome` 的 t）和明暗决定，
           * 30° 的陡壁和 2° 的缓坡是**同一个颜色** —— 所以山体看着像一块塑料。
           * 做法：坡度 = 1 − dot(法线, 径向)。
           *   · < 16°（smoothstep 0.28）完全不混，草原/林地保持原色；
           *   · > 39°（0.62）混 62% 的"岩色"—— 岩色 = **去饱和后压暗**，
           *     不是另给一个固定灰（固定灰会把红土山染成水泥山）；
           *   · 中间平滑过渡，所以坡面上是"草→裸岩"的渐变而不是一条线。
           * 为什么用 `dot(N, radial)` 而不是 `N.y`：这颗星球没有"世界的上"，
           *   只有"当地的上"（径向）。用 N.y 会让极地和赤道的坡完全不同色。
           * ============================================================ */
          + '  vec3 _rad99 = normalize(vWn);\n'
          + '  float _slp99 = 1.0 - clamp(dot(normalize(_N0), _rad99), 0.0, 1.0);\n'
          + '  float _rockW = smoothstep(0.28, 0.62, _slp99);\n'
          + '  vec3 _rockC = vec3(dot(gl_FragColor.rgb, vec3(0.3333))) * vec3(0.94, 0.89, 0.80);\n'
          + '  gl_FragColor.rgb = mix(gl_FragColor.rgb, _rockC, _rockW * 0.62);';
      }
      /* v158.93：近地大气雾 —— 必须是**最后一步**（在昼夜线/起伏/细节全部算完之后），
         否则雾色会再被那些系数乘一遍，混出来不是天空色，边缘依旧可见。 */
      _body += '\n  float _hz = smoothstep(uHazeNear, uHazeFar, vFogD) * uHazeK;\n'
        + '  gl_FragColor.rgb = mix(gl_FragColor.rgb, uHazeCol, clamp(_hz, 0.0, 1.0));';
      sh.fragmentShader = _fHead
        + sh.fragmentShader.replace('#include <dithering_fragment>',
            '#include <dithering_fragment>' + _body);
    };
    mat.needsUpdate = true;
    return mat;
  }
  M.applyTerminator = applyTerminator;

  /* ============================================================
   * v158.76（老板「环境光做适应性增强，避免真的漆黑一片」）
   * ------------------------------------------------------------
   * 夜面底光已经压到 0.26（为了"真的入夜"），如果不补光，贴在夜面的
   * **建筑/放置物**（它们吃 Lambert 光照，不像地形有昼夜线自保）会黑成剪影。
   *
   * 所以环境光跟着**相机所在半球**走：
   *   · 相机在日面（dot>0）→ 环境光 = 标准值（1.0×）；
   *   · 相机在夜面（dot<0）→ 环境光抬到最多 2.9×（NIGHT_AMB_K=1.9），
   *     hemi/fill 各跟 55%/35% —— 只抬"看不见"的那一半，不动日面观感。
   * 用一阶平滑（约 0.8 秒过渡），所以从晨昏线飞过去时不会看到亮度台阶。
   * ============================================================ */
  M.NIGHT_AMB_K = 1.9;
  M._ambK = 1;
  M.adaptLight = function (dt) {
    var L = M.LIGHT || {};
    if (!M._sunDir || !cam) return M._ambK;
    var cp = cam.position, len = cp.length() || 1;
    var d = (cp.x * M._sunDir.x + cp.y * M._sunDir.y + cp.z * M._sunDir.z) / len;
    var want = 1 + Math.max(0, -d) * (M.NIGHT_AMB_K || 1.9);
    var k = (dt > 0) ? Math.min(1, dt * 1.8) : 1;
    M._ambK += (want - M._ambK) * k;
    if (M._amb) M._amb.intensity = Math.max(0, +L.ambInt || 0) * M._ambK;
    if (M._hemi) M._hemi.intensity = Math.max(0, +L.hemiInt || 0) * (1 + (M._ambK - 1) * 0.55);
    if (M._fillLight) M._fillLight.intensity = Math.max(0, +L.fillInt || 0) * (1 + (M._ambK - 1) * 0.35);
    return +M._ambK.toFixed(3);
  };
  /* 探针出口：光照的全套可读量（纯读，不改任何场） */
  M.lightProbe = function () {
    var sd = M._sunDir || { x: 0, y: 1, z: 0 };
    var cp = (cam && cam.position) ? cam.position : null;
    var len = cp ? (cp.length() || 1) : 1;
    var dotCam = cp ? (cp.x * sd.x + cp.y * sd.y + cp.z * sd.z) / len : 0;
    var f = (M.surfDef() || {});
    return {
      sunDir: [+sd.x.toFixed(4), +sd.y.toFixed(4), +sd.z.toFixed(4)],
      az: M.LIGHT.az, el: M.LIGHT.el, term: M._termU.value, night: M._nightU.value,
      dotCam: +dotCam.toFixed(4), ambK: +M._ambK.toFixed(3),
      surfGlow: +(f.glow || 0), plantGlow: _plantGlowU.value, kind: f.id || 'terran',
      amb: M._amb ? +M._amb.intensity.toFixed(3) : null,
      hemi: M._hemi ? +M._hemi.intensity.toFixed(3) : null
    };
  };
  M.applyLight = function () {
    var L = M.LIGHT, mode = L.mode || 'mix';
    var ambK = (mode === 'sun') ? 0.15 : 1.0;          /* 'sun' 也留一点底光，否则夜面纯黑 */
    var sunK = (mode === 'ambient') ? 0.0 : 1.0;
    if (M._amb) M._amb.intensity = Math.max(0, (+L.ambInt || 0) * ambK);
    if (M._hemi) M._hemi.intensity = Math.max(0, (+L.hemiInt || 0) * ambK);
    if (M._fillLight) M._fillLight.intensity = Math.max(0, (+L.fillInt || 0) * (mode === 'ambient' ? 0.15 : 1));
    if (M._sun) {
      M._sun.intensity = Math.max(0, (+L.sunInt || 0) * sunK);
      var a = (+L.az || 0) * Math.PI / 180;
      var e = Math.max(-89, Math.min(89, +L.el || 0)) * Math.PI / 180;
      var D = 4000;
      var sx = Math.cos(e) * Math.sin(a), sy = Math.sin(e), sz = Math.cos(e) * Math.cos(a);
      M._sun.position.set(sx * D, sy * D, sz * D);
      if (!M._sunDir && typeof THREE !== 'undefined' && THREE.Vector3) M._sunDir = new THREE.Vector3(0, 1, 0);
      if (M._sunDir) M._sunDir.set(sx, sy, sz);
      if (SP && SP.PLANET && SP.PLANET.starColor != null) M._sun.color.setHex(SP.PLANET.starColor);
    }
    /* 昼夜强度：0 = 关闭（回到"写入即所见"），1 = 最强 */
    var _t = (L.term == null) ? 0 : Math.max(0, Math.min(1, +L.term || 0));
    if (M._termU) M._termU.value = (mode === 'ambient') ? 0 : _t;
    if (M._recalcRelPivot) M._recalcRelPivot();     /* v157.89c：太阳方位变了，归一化枢轴跟着变 */
  };
  /* v157.89：地形起伏明暗强度（0 = 关 · 1 = 默认）。给老板一个"一个数调手感"的出口。*/
  M.setRelief = function (v) {
    var n = (v == null) ? 1 : (Math.max(0, Math.min(1, +v || 0)));
    M.RELIEF_BASE = n;
    M._reliefU.value = n;                    /* 本帧立即生效，不等下一帧 */
    return n;
  };
  /* v157.89 P1：细节法线强度（0 = 关 · 1 = 默认）。与 setRelief 各管一层：
     relief 管"地形起伏"（顶点级 · 远景），detail 管"表面颗粒"（像素级 · 近景）。
     v158.95：默认值从 0 改为 1（三平面化之后不再有规律斑纹，可以常开）。*/
  M.setDetail = function (v) {
    var n = (v == null) ? 1 : (Math.max(0, Math.min(2, +v || 0)));
    M._detailU.value = n;
    return n;
  };
  M.setLight = function (opt) {
    if (opt) for (var k in opt) if (opt[k] != null) M.LIGHT[k] = opt[k];
    M.applyLight();
    if (GAME.ui && GAME.ui.renderMapCanvas) GAME.ui.renderMapCanvas();
    return M.LIGHT;
  };

  function ensure() {
    if (R3) return;
    wcv = document.createElement('canvas');
    R3 = new THREE.WebGLRenderer({ canvas: wcv, antialias: true, preserveDrawingBuffer: true });
    R3.setPixelRatio(1);
    /* ============================================================
     * v154e（实测：整颗球发白、地形色被冲淡）
     * ------------------------------------------------------------
     * 地形颜色是**按 sRGB 肉眼值**写进 BufferGeometry 顶点色的，而渲染器把输出做了
     * sRGB 编码（outputColorSpace=SRGB）→ 相当于编码了两次 → 所有颜色被提亮、发灰白。
     * 现在：关掉输出色彩空间转换（线性直出），顶点色按"写入即所见"处理。
     * 色调映射同理：Basic 材质用不上，ACES 只会把中灰往白推。
     * ============================================================ */
    if ('outputColorSpace' in R3) R3.outputColorSpace = THREE.LinearSRGBColorSpace || '';
    R3.toneMapping = THREE.NoToneMapping;
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a1020);
    /* ============================================================
     * v157.61：地表（map3d）接入程序化 env（与 scene3d 同源：零外链、无 HDRI）。
     * ------------------------------------------------------------
     * 地表上的单位/建筑模型经 GAME.gltf.parse 加载（8052+），buildMaterial 据此放开 metalness
     * 上限（`GTF._envOK`），金属件与粗糙面才有反射/环境色 —— 这正是 v157.58 缺失的最后一环：
     * scene3d 有 env，但 map3d 没有，导致地表金属资产始终夹在 0.25。
     * 用程序化天空 canvas + PMREM，避免任何外部资源依赖。
     * 注：duel3d 仍走 v157.58 起的全局 `_envOK=true 且无 env` 状态（未引入新回归，老板未反馈变黑）。
     * ============================================================ */
    (function buildSurfEnv() {
      try {
        var cv2 = document.createElement('canvas');
        cv2.width = 512; cv2.height = 256;
        var g2 = cv2.getContext('2d');
        var sky = g2.createLinearGradient(0, 0, 0, 256);
        sky.addColorStop(0.00, '#0e151d');   /* 天顶：最深 */
        sky.addColorStop(0.34, '#38434f');
        sky.addColorStop(0.50, '#9c8f78');   /* 地平线：暖沙色 */
        sky.addColorStop(0.62, '#5b5142');
        sky.addColorStop(1.00, '#241f19');   /* 地面：暗褐 */
        g2.fillStyle = sky; g2.fillRect(0, 0, 512, 256);
        var sg = g2.createRadialGradient(392, 96, 3, 392, 96, 104);
        sg.addColorStop(0.00, 'rgba(255,242,214,1)');
        sg.addColorStop(0.22, 'rgba(255,208,142,0.62)');
        sg.addColorStop(0.55, 'rgba(240,178,110,0.16)');
        sg.addColorStop(1.00, 'rgba(230,170,100,0)');
        g2.fillStyle = sg; g2.fillRect(286, 0, 212, 200);
        var eq = new THREE.CanvasTexture(cv2);
        eq.mapping = THREE.EquirectangularReflectionMapping;
        var pm = new THREE.PMREMGenerator(R3);
        pm.compileEquirectangularShader();
        scene.environment = pm.fromEquirectangular(eq).texture;
        if (GAME.gltf && GAME.gltf.setEnvAvailable) GAME.gltf.setEnvAvailable(true);
        eq.dispose(); pm.dispose();
      } catch (e) { /* 老版本无 PMREM → 退回纯直射光，不影响可用性 */ }
    })();
    /* ============================================================
     * v156.52（老板「提供一条虚拟线（穿过球心）」）——
     * 一条**南北极轴**，贯穿球心、两端各伸出 1.3R。
     * 用处：旋转时有个固定参照，一眼看出「球摆没摆正」；
     * 加上「正位」按钮，摆正 = 轴线竖直 + 视角回到初始方位。
     * 半透明青色，不抢地形配色；frustumCulled=false 防止极端角度被裁掉。
     * ============================================================ */
    (function buildAxis() {
      if (axisRoot) { scene.remove(axisRoot); disposeTree(axisRoot); axisRoot = null; }
      /* 用**细圆柱**而不是 Line：linewidth 在多数 WebGL 实现里恒为 1px，
         1280 宽的画面里根本看不见（第一版就这么失败了）。圆柱有真实宽度，一定可见。 */
      var g = new THREE.CylinderGeometry(1.15, 1.15, R * 2.6, 10, 1, true);
      axisRoot = new THREE.Mesh(g, new THREE.MeshBasicMaterial({
        color: 0x5fd0ff, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false
      }));
      axisRoot.frustumCulled = false;
      axisRoot.renderOrder = 2;
      M._axisRoot = axisRoot;
      scene.add(axisRoot);
    })();
    cam = new THREE.PerspectiveCamera(42, 1, 1, 6000);
    M._cam = cam;              /* 暴露相机对象：拾取/投影/自检都要用它（它不在 scene 树里） */
    /* ============================================================
     * v92.243（老板：「提供适当的背景光亮度，可为全空间或单向光（模拟太阳）」）
     * ------------------------------------------------------------
     * 两套都给了，并留一个总闸 `M.setLight()`：
     *   · **全空间**（ambient + hemisphere）—— 保证"背光面不是纯黑"，
     *     相机能飞到 50R 时远处那些碎屑/建筑仍然看得见轮廓；
     *   · **单向光**（directional = 太阳）—— 按恒星色温着色、方向由 az/el 定，
     *     负责"受光面亮 / 背光面暗"的立体感。
     * 默认 `mode:'mix'`（两者叠加）；调成 `'sun'` 就只剩太阳（对比最强），
     * 调成 `'ambient'` 就纯均匀照明（没有明暗，最平但最不会看漏东西）。
     *
     * ⚠️ 作用范围要清楚：球体本身（globe/water/tiles/markers）是**不受光的 Basic 材质**
     *    （v154e 为了地形配色"写入即所见"刻意这么做）。所以这套光实际照亮的是：
     *    陨石带石块、地表放置物、3D 小人、奇观天体 —— 正是"背景里那些东西"。
     * ============================================================ */
    M._amb = new THREE.AmbientLight(0xdfe8f0, 0.34); scene.add(M._amb);
    M._hemi = new THREE.HemisphereLight(0xd8e4f0, 0x2a2a30, 0.28); scene.add(M._hemi);
    var sun = new THREE.DirectionalLight(0xfff0d8, 3.2);
    sun.position.set(-800, 500, -500); scene.add(sun); M._sun = sun;
    /* 侧后方补一盏弱平行光：勾出**轮廓边**（避免背光面纯黑、也让圆面有转折）。 */
    var fill = new THREE.DirectionalLight(0xbcd2e8, 0.55);
    fill.position.set(700, -300, 600); scene.add(fill); M._fillLight = fill;
    M.applyLight();                                  /* 把 M.LIGHT 的当前值落上去 */
  }

  /* v90.67（老板 1 · 方案B）：**细节纹理** —— 可平铺的多倍频值噪声，乘到地形顶点色上，
     近看有"花草 / 岩石"颗粒（比纯顶点色强一档；cube 面间因纹理可平铺而无缝）。*/
  /* ============================================================
   * 细节纹理**必须跨次复用**（v157.13 · 实测泄漏修复）
   * ------------------------------------------------------------
   * `material.dispose()` 只释放材质本身，**不会释放 material.map**。
   * 每次 rebuildSurf / buildGlobe 都 new 一张 384² CanvasTexture
   * （384×384×4 ≈ 589KB 显存），且 destroySurf 的 dispose 循环也碰不到它
   * —— 实测：进出地表 12 次，renderer.info.memory.textures 从 15 线性涨到 27，
   * 一次都没回收；几何数则稳定在 39（说明几何的 dispose 是对的）。
   *
   * 修法取最省的一档：按用途 key 缓存。
   * ⚠️ 不能全共用一张 —— 两处 repeat 不同（地表 28、球面 7），
   *    同一个 Texture 对象被两边 set repeat 会互相踩。
   * ============================================================ */
  /* ⛔ v157.90：旧生成器（384² 的 8/16/32 规整格噪声）**整条退役**，函数与调用一并删除。
     它是「规律斑纹」的唯一来源：非二次幂 → mipmap 退化；规整格 → 放大后成点阵。
     现在所有细节贴图（球面颜色 / 地表颜色 / 法线高度场）统一由 `makeGrainTex(mode)` 提供。
     缓存表保留（两张颗粒图各占一个 key，共享复用，v157.13 的显存泄漏修复照旧生效）。*/
  var _dtCache = {};

  /* ============================================================
   * v157.89d：**颗粒高度场**（修 P1 的规则网点）
   * ------------------------------------------------------------
   * 老板截图「有斑纹」= 近景一片等间距小圆点。两个成因叠加：
   *   ① 原贴图 384² **非二次幂** —— WebGL1 下 mipmap / RepeatWrapping 退化，
   *      高 repeat（96）时出摩尔纹（规则点阵的典型形态）；
   *   ② 噪声只有 8/16/32 三个**规整格**，格点本身就是等间距的。
   * 修法：512²（POT）+ 互质格 6/15/37 + 域扭曲（低频场推移采样坐标）。
   * 这张图**只给法线用**，颜色仍用原来那张（不改变地形配色）。
   * ============================================================ */
  /* ============================================================
   * v158.61（老板「生成更精细的地面贴图，现在感觉走在空中」）
   * ------------------------------------------------------------
   * 取证：近地第三人称截图里脚下是**纯色平涂**——地块平台 `surfPlate` 的
   *   几何**没有 uv**（也就没法加纹理），地形层 `surfTerrain` 的 uv 是
   *   0..1 归一化到 92m 方阵、repeat 28 → **3.3 米一格**，近看就是糊块。
   * 这张 1024² 地面纹理专治近景：
   *   · 三层互质格（9 / 29 / 83）+ 域扭曲：无等间距点阵、平铺不显重复；
   *   · 中层做**各向异性拉伸**（u 方向 1.9 倍拉长）→ 草叶/土的丝状感；
   *   · 输出 0.70~1.0 灰度**乘子**（压暗不超过 30%，不改地形配色）；
   *   · `anisotropy` 吃满硬件上限 —— 斜坡与远处不糊成一片。
   * ⚠️ 与 makeGrainTex 分开：那张是球面用的粗颗粒（repeat 28 覆盖整球），
   *    这张按**米**铺（1.6m 一格），混用会让球面出现巨大斑块。
   * ============================================================ */
  var _groundTex = null;
  /* v158.95（老板「借鉴人家的地面」）：3.2 → 7.0 米。
     实测：3.2m 一格时，站在地上 5~20m 的视野里**同一张纹理重复 3~6 次**，
     人眼立刻读成"编织网格"（导出纹理本体是自然噪声，问题在重复不在内容）。
     7.0m 一格时一个视野里最多 1~2 次，且 1024² 覆盖 7m = 每米 146 像素，
     脚下的细节反而更细。 */
  M.GROUND_TEX_CELL = 7.0;
  function makeGroundTex() {
    if (_groundTex) return _groundTex;
    var N = 1024;
    function lattice(g, salt) {
      var a = new Float32Array(g * g);
      for (var i = 0; i < g * g; i++) a[i] = h3(i % g, (i / g) | 0, salt, 31);
      return a;
    }
    /* v158.95：**非整数频率**。原来 4/9/23/48 成整数倍关系，四层叠起来在平铺时
       重新对齐成一个周期 → 肉眼看到"菱形编织"（放大特写实测就是这个）。
       改成互质、非整数（3.7/8.3/21.7/47.3）后各层不再同相。 */
    var G0 = lattice(4, 400), GA = lattice(8, 401), GB = lattice(22, 402), GC = lattice(47, 403), GW = lattice(5, 404);
    var GX = lattice(7, 407);
    function samp(A, g, x, y) {
      var gx = x * g, gy = y * g, x0 = Math.floor(gx), y0 = Math.floor(gy);
      var fx = gx - x0, fy = gy - y0;
      var x1 = ((x0 + 1) % g + g) % g, y1 = ((y0 + 1) % g + g) % g;
      var x0m = ((x0 % g) + g) % g, y0m = ((y0 % g) + g) % g;
      var v00 = A[y0m * g + x0m], v10 = A[y0m * g + x1], v01 = A[y1 * g + x0m], v11 = A[y1 * g + x1];
      var u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
      var t = v00 + (v10 - v00) * u, b = v01 + (v11 - v01) * u;
      return t + (b - t) * v;
    }
    var cv = document.createElement('canvas'); cv.width = N; cv.height = N;
    var cx = cv.getContext('2d'); var img = cx.createImageData(N, N);
    for (var yy = 0; yy < N; yy++) {
      for (var xx = 0; xx < N; xx++) {
        var u = xx / N, v = yy / N;
        /* 域扭曲：低频场把采样坐标揉开，消除格点痕 */
        /* v158.95：域扭曲从 0.09 加到 0.30，并且**两层不同频率叠加** ——
           单层弱扭曲打不散格点，纹理仍按格点间距露"编织"。 */
        var wx = (samp(GW, 5, u, v) - 0.5) * 0.30 + (samp(GX, 7, u * 2.3, v * 2.3) - 0.5) * 0.12;
        var wy = (samp(GW, 5, u + 0.41, v + 0.73) - 0.5) * 0.30
               + (samp(GX, 7, u * 2.3 + 0.17, v * 2.3 + 0.59) - 0.5) * 0.12;
        /* 各向异性：u 方向频率打 1.9 折 → 沿 v 拉长的丝 */
        /* 四层：低频大斑（草皮/裸土深浅不一的区块）+ 中频 + 高频颗粒。
           只有中高频时近看是"均匀刷毛地毯"，缺自然感（实机图对照）。 */
        /* 各层频率按 √2 递增（非整数倍），且**去掉 v*1.4 的各向异性拉伸** ——
           那一条会在纹理里画出"斜向条纹"，是编织感的另一半来源。 */
        var n0 = samp(G0, 4, u + wx * 0.5, v + wy * 0.5);
        var nA = samp(GA, 8, u * 1.41 + wx, v * 1.41 + wy);
        var nB = samp(GB, 22, u * 1.99 + wx * 2.2, v * 1.99 + wy * 2.2);
        var nC = samp(GC, 47, u * 2.83 + wx * 3.4, v * 2.83 + wy * 3.4);
        /* v158.95：**高频权重下调**（nC 0.16→0.05、单像素 0.06→0.015）。
           实测：48 格 + 单像素噪声在 1.6m 一格、斜视远处只剩半像素 → 摩尔纹，
           整片地面变成斜向织纹（老板老痛点"规律斑纹"的真身就在这）。
           真实地表是**低频主导**：远处本来就该糊成均匀色，细节只在脚下。 */
        var n = n0 * 0.36 + nA * 0.34 + nB * 0.25 + nC * 0.05;
        /* 细粒：单像素级微抖动，近看有"沙粒"而不是塑料 */
        var _grain = (h3(xx, yy, 31, 405) - 0.5) * 0.015;
        n += _grain;
        /* 对比拉伸：三层平均把方差压到 ±0.18，不拉的话只有 5% 明暗差
           —— 实机图看着仍接近纯色（首轮 0.70+n*0.30 太淡）。 */
        n = (n - 0.5) * 1.45 + 0.5;
        /* ============================================================
         * v158.95（老板「借鉴人家的地面」）：**去掉"纯灰度"这个最大的塑料感来源**。
         * 原来 R=G=B，叠在顶点色上只是"明暗地毯"，放大就是一层织纹；
         * 真实地表同一块地方有**色相差异**：干土偏暖、湿土/石头偏冷、草根偏绿。
         * 这里三通道各自微偏（幅度 ≤ 12%，不会把森林染成土色）：
         *   · 亮处（干、砂、裸土）→ R 抬、B 压（暖）；
         *   · 暗处（湿、石、阴影里的草）→ R 压、B 抬（冷）。
         * 再叠稀疏"砂砾点"（0.6% 像素 +18% 亮度），近看才有颗粒而不是布纹。
         * ============================================================ */
        var _spk = (h3(xx + 7, yy + 13, 31, 406) > 0.994) ? 0.18 : 0;
        var _c0 = Math.max(0, Math.min(1, 0.62 + n * 0.38 + _spk));
        var _warm = (n - 0.5) * 0.24;
        var o = (yy * N + xx) * 4;
        img.data[o] = Math.round(Math.max(0, Math.min(1, _c0 * (1.00 + _warm))) * 255);
        img.data[o + 1] = Math.round(Math.max(0, Math.min(1, _c0)) * 255);
        img.data[o + 2] = Math.round(Math.max(0, Math.min(1, _c0 * (1.00 - _warm * 0.85))) * 255);
        img.data[o + 3] = 255;
      }
    }
    cx.putImageData(img, 0, 0);
    var t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    try {
      var an = (M._renderer && M._renderer.capabilities)
        ? M._renderer.capabilities.getMaxAnisotropy() : 0;
      if (an > 0) t.anisotropy = Math.min(8, an);
    } catch (eAn) { }
    t.needsUpdate = true;
    _groundTex = t;
    return t;
  }
  M.makeGroundTex = makeGroundTex;

  /* ============================================================
   * v158.61（老板「现在感觉走在空中」）
   * ------------------------------------------------------------
   * 场景**没有任何阴影系统**（renderer.shadowMap 关、castShadow/receiveShadow
   *   全 0 个对象）—— 人物站在地上却没有落地投影，是"悬空感"的第二大来源
   *   （第一大是地面无纹理，见 makeGroundTex）。
   * 这里不启用全场景 shadowMap（几十万个顶点 + 每帧阴影 pass，代价太大），
   *   只给**玩家**做一张**接触阴影**：径向渐变的黑色圆盘，贴着地形放，
   *   随人物每帧移动。成本一个 draw call。
   * ============================================================ */
  var _contactTex = null;
  function _contactShadowTex() {
    if (_contactTex) return _contactTex;
    var cv = document.createElement('canvas');
    cv.width = 128; cv.height = 128;
    var cx = cv.getContext('2d');
    var g = cx.createRadialGradient(64, 64, 2, 64, 64, 62);
    g.addColorStop(0, 'rgba(0,0,0,0.62)');
    g.addColorStop(0.38, 'rgba(0,0,0,0.40)');
    g.addColorStop(0.68, 'rgba(0,0,0,0.09)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    cx.fillStyle = g;
    cx.fillRect(0, 0, 128, 128);
    _contactTex = new THREE.CanvasTexture(cv);
    _contactTex.needsUpdate = true;
    return _contactTex;
  }
  M.CONTACT_SHADOW_R = 1.05;    /* 接触阴影半径（米）：低视角下贴地圆盘会被压扁，略放大才看得见 */
  M._ensureContactShadow = function () {
    if (M._contactShadow) return M._contactShadow;
    if (!scene) return null;
    var mat = new THREE.MeshBasicMaterial({
      map: _contactShadowTex(), transparent: true, depthWrite: false,
      /* v158.61：改成 billboard 后必须保留深度测试（否则会盖在人物身上）；
         贴地 0.12m + polygonOffset 反向偏移，保证不被台面吃掉。 */
      polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -16,
      side: THREE.DoubleSide, opacity: 0.85
    });
    try { applyTerminator(mat); } catch (eCS) { }
    var m = new THREE.Mesh(new THREE.CircleGeometry(M.CONTACT_SHADOW_R || 1.05, 24), mat);
    m.name = 'contactShadow';
    m.renderOrder = 4;
    m.frustumCulled = false;
    /* 挂场景根（不进地表层 root）：地表层重建/销毁不会碰它 */
    try { scene.add(m); } catch (eAdd) { }
    M._contactShadow = m;
    return m;
  };

  function makeGrainTex(mode) {
    var _ck = (mode === 'c') ? 'grainC' : 'grainN';
    if (_dtCache[_ck]) return _dtCache[_ck];
    var N = 512;
    function lattice(g, salt) {
      var a = new Float32Array(g * g);
      for (var i = 0; i < g * g; i++) a[i] = h3(i % g, (i / g) | 0, salt, 17);
      return a;
    }
    var W = lattice(5, 91), L6 = lattice(6, 71), L15 = lattice(15, 72), L37 = lattice(37, 73);
    function samp(A, g, x, y) {
      var gx = x * g, gy = y * g, x0 = Math.floor(gx), y0 = Math.floor(gy);
      var fx = gx - x0, fy = gy - y0;
      var x1 = (x0 + 1) % g, y1 = (y0 + 1) % g;
      var x0m = ((x0 % g) + g) % g, y0m = ((y0 % g) + g) % g;
      var v00 = A[y0m * g + x0m], v10 = A[y0m * g + x1], v01 = A[y1 * g + x0m], v11 = A[y1 * g + x1];
      var u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
      var t = v00 + (v10 - v00) * u, b = v01 + (v11 - v01) * u;
      return t + (b - t) * v;
    }
    var cv = document.createElement('canvas'); cv.width = N; cv.height = N;
    var cx = cv.getContext('2d'); var img = cx.createImageData(N, N);
    for (var yy = 0; yy < N; yy++) for (var xx = 0; xx < N; xx++) {
      var u = xx / N, v = yy / N;
      /* 域扭曲：低频场把采样坐标推开 ±6% 个格 —— 格点被揉散，不再等间距 */
      var wx = (samp(W, 5, u, v) - 0.5) * 0.12;
      var wy = (samp(W, 5, u + 0.37, v + 0.61) - 0.5) * 0.12;
      var n = samp(L6, 6, u + wx, v + wy) * 0.50
            + samp(L15, 15, u + wx * 1.8, v + wy * 1.8) * 0.32
            + samp(L37, 37, u + wx * 2.6, v + wy * 2.6) * 0.18;
      /* 两种用途同一套噪声，只改亮度区间：
         · 'n'（默认）= 高度场，0.35~0.65；
         · 'c' = 当颜色乘子用，**必须**保持原细节图的 0.74~1.0，否则地表整体变暗。*/
      var c = Math.round(((mode === 'c') ? (0.74 + n * 0.26) : (0.35 + n * 0.30)) * 255);
      var o = (yy * N + xx) * 4;
      img.data[o] = c; img.data[o + 1] = c; img.data[o + 2] = c; img.data[o + 3] = 255;
    }
    cx.putImageData(img, 0, 0);
    var t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = 4;
    t._shared = true;
    _dtCache[_ck] = t;
    return t;
  }
  M.GRAIN_N = 512;

  /* ============================================================
   * v157.93：烘焙地貌配色图集（B 方案）
   * ------------------------------------------------------------
   * 逐纹素调用 `sphBiome(e, dy, dir, true)` —— 与顶点用的是**同一条出口**，
   * 所以色带、湖泊深度、高频细节全都在，不存在"两套配色"漂移。
   * 图集：4×4 格（只填前 6 格），整张 4N×4N 是二次幂（N=256→1024，N=512→2048），
   * mipmap 正常，不会再踩 v157.89d 那个 NPOT 的坑。
   * ============================================================ */
  /* ============================================================
   * v157.95：**等距柱状高程图**（给水面的逐像素裁剪用）
   * ------------------------------------------------------------
   * 为什么不用立方体图集：得在片元里自己算"哪个面 + 面内 uv"，
   * 六个面的参数化各不相同（有两个是镜像的），写错一个面就多一条接缝 ——
   * 今晚已经在接缝上栽过两次，不再赌这个。
   * 等距柱状只要 atan2/asin 两行，没有面、没有镜像。
   * 编码：v = (e + 0.15) / 0.30，8 位 → 分辨率 ≈ 0.0012 高程 ≈ 0.03 世界单位。
   * ============================================================ */
  function bakeElevTex(W, H) {
    var t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    var cx = cv.getContext('2d'); var img = cx.createImageData(W, H); var d = img.data;
    var PI = Math.PI;
    for (var y = 0; y < H; y++) {
      var lat = (0.5 - (y + 0.5) / H) * PI;          /* +π/2 → -π/2（与 uv.y=1 在上一致，配 flipY=false）*/
      var cy0 = Math.cos(lat), sy0 = Math.sin(lat);
      for (var x = 0; x < W; x++) {
        var lon = ((x + 0.5) / W - 0.5) * 2 * PI;
        /* ⚠️ v157.97：**经度约定必须与片元一致**。
           片元用 `atan2(z, x)` ⇒ x 对应 cos、z 对应 sin。
           原来写反（x=sin, z=cos）→ 整张高程图旋转 90°，水面裁剪全错位（老板「一大块斑」）。*/
        var dx = cy0 * Math.cos(lon), dy = sy0, dz = cy0 * Math.sin(lon);
        var e = sphElev([dx, dy, dz]);
        var v = (e + 0.15) / 0.30;
        v = v < 0 ? 0 : (v > 1 ? 1 : v);
        var o = (y * W + x) * 4;
        var c = Math.round(v * 255);
        d[o] = c; d[o + 1] = c; d[o + 2] = c; d[o + 3] = 255;
      }
    }
    cx.putImageData(img, 0, 0);
    var tex = new THREE.CanvasTexture(cv);
    tex.flipY = false;                       /* 上面按"行 = 纬度"算的，不许再翻 */
    tex.wrapS = THREE.RepeatWrapping;        /* 经度环绕 */
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    tex._shared = true;
    M._elevBakeMs = Math.round(((typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now()) - t0);
    return tex;
  }

  function bakeColorAtlas(N) {
    /* v157.93：**必须按 种子+精度 缓存**。globe 每次 renderMapCanvas 都可能重建
       （v157.86 踩过：提亮被静默抹掉就是因为每次重建），不缓存等于每次首屏多等 1.6 秒。*/
    /* v158.76：缓存键必须带**表面类型** —— 否则换成红巨星/水世界后，
       远景仍是上一颗星球烘焙好的配色（实测：红星球的远山还是绿的）。 */
    var _key = (SP && SP.seed3 ? SP.seed3() : 'x') + '|' + N + '|' + (M._planetVer || 0)
      + '|' + (M.surfKind ? M.surfKind() : 'terran');
    if (M._colTex && M._colAtlasKey === _key) { M._colAtlasErr = 'cached'; return M._colTex; }
    var t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    var F = (SP && SP.CUBE_FACES) ? SP.CUBE_FACES : null;
    if (!F || F.length < 6) { M._colAtlasErr = 'no-faces:' + (F ? F.length : 'null'); return null; }
    var A = 4 * N;
    var cv = document.createElement('canvas'); cv.width = A; cv.height = A;
    var cx = cv.getContext('2d'); var img = cx.createImageData(A, A);
    var d = img.data;
    /* v157.94：法线图集（与配色同布局）*/
    var ncv = document.createElement('canvas'); ncv.width = A; ncv.height = A;
    var ncx = ncv.getContext('2d'); var nimg = ncx.createImageData(A, A);
    var nd = nimg.data;
    /* 每面高度场（先存下来，法线用差分求；避免重复调 sphElev）*/
    var hArr = new Float32Array(N * N);
    var seeded = seed3 ? seed3() : 0, P = (SP && SP.PLANET) ? SP.PLANET : {};
    for (var fi = 0; fi < 6; fi++) {
      var ox = (fi % 4) * N, oy = ((fi / 4) | 0) * N, fn = F[fi];
      for (var y = 0; y < N; y++) {
        var v = -1 + 2 * (y + 0.5) / N;
        for (var x = 0; x < N; x++) {
          var u = -1 + 2 * (x + 0.5) / N;
          var p = fn(u, v);
          var L = Math.sqrt(p[0] * p[0] + p[1] * p[1] + p[2] * p[2]) || 1;
          var dx = p[0] / L, dy = p[1] / L, dz = p[2] / L;
          var e = sphElev([dx, dy, dz]);
          var c = sphBiome(e, dy, [dx, dy, dz], true);
          var o = ((oy + y) * A + (ox + x)) * 4;
          d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
          hArr[y * N + x] = Math.max(0, e) * HSC;      /* 世界单位的相对高度 */
        }
      }
      /* ---- 球面原生法线 + 曲率遮蔽，写进法线图集 ----
       * v158.54（老板「星球闪变…始终没有解决为什么星球有死角，有该死的轴线。
       *   那轴线只做标识用。从生成层面消失死角」）——
       * 病根（探针 p_diag_v15854_atlas_seam 实测）：改前每个 cube 面用**自己的面参数
       *   fn(u,v) 的切向 + 面内差分**烘焙法线，六个面在共享棱上切基不同、边缘还是
       *   单边差分 → 图集法线跨棱平均差 68.65/765、最大 358/765（近乎反向）。
       *   顶点法线虽早在 v157.89 焊接到 0.02°，但 RELIEF_TEX 下片元读的是这张图集 ——
       *   那条看起来像"轴线/死角"的直线、以及转动时的闪变，就来自这里。
       * 修法（生成层，不是相机/渲染补丁）：法线改由**球面原生 3D 梯度**生成 ——
       *   同一 3D 方向 d 在任意 cube 面、任意纹素都得到同一条法线（与面参数化无关），
       *   跨棱零缝。切基只依赖 d 且带极点兜底（与 SP.tangentOf 同口径，避免新极点）。
       * 曲率遮蔽同样是球面原生（4 邻域沿 d 的切向取），不再用面参数 hArr 的单边邻居。 */
      var epsS = 1.5 / N;                             /* 球面角步长 ≈ 一个纹素 */
      var _t1 = [0, 0, 0], _t2 = [0, 0, 0], _d0 = [0, 0, 0];
      function sphBasis(d) {
        /* 全局一致的球面切平面基：只依赖方向 d，不依赖 cube 面参数。
           极点（|y|>0.9）换参考轴，消除 d=(0,±1,0) 处 cross 退化。 */
        var wx = 0, wy = 1, wz = 0;
        if (Math.abs(d[1]) > 0.9) { wx = 1; wy = 0; }
        var px = wy * d[2] - wz * d[1], py = wz * d[0] - wx * d[2], pz = wx * d[1] - wy * d[0];
        var pl = Math.sqrt(px * px + py * py + pz * pz) || 1;
        _t1[0] = px / pl; _t1[1] = py / pl; _t1[2] = pz / pl;
        _t2[0] = d[1] * _t1[2] - d[2] * _t1[1];
        _t2[1] = d[2] * _t1[0] - d[0] * _t1[2];
        _t2[2] = d[0] * _t1[1] - d[1] * _t1[0];
      }
      /* 球面法线专用的**低频高度**：法线只描述山脊/谷地的形状趋势，高频颗粒由
         uDetailTex 负责。完整 sphElev 是 8 octaves，逐像素差分把高频也 EXAG 放大，
         正是"星球闪变"（细碎明暗随转动跳）的来源之一。
         这里只用 SP.fbm3 的低 3 阶（与 contField/mountainField 同源），省 5/8 算力
         且法线更平滑；颜色图集仍用完整 sphElev，地形配色不受影响。 */
      function elevAt(d, t, s) {
        var x = d[0] + t[0] * s, y = d[1] + t[1] * s, z = d[2] + t[2] * s;
        var l = Math.sqrt(x * x + y * y + z * z) || 1;
        x /= l; y /= l; z /= l;
        var sd = (SP && SP.seed3) ? SP.seed3() : 0;
        var base = SP.fbm3([x, y, z], 1.1, sd + 11) * 2.2;   /* 大陆骨架 */
        var ridge = 1 - Math.abs(2 * SP.fbm3([x, y, z], 2.8, sd + 77) - 1);
        return Math.max(0, base + ridge * ridge * 0.9);
      }
      for (var yy = 0; yy < N; yy++) {
        for (var xx = 0; xx < N; xx++) {
          var hC = hArr[yy * N + xx];
          /* 该纹素的球面方向 d（与颜色采样同一 pC，跨面同 d 必同法线）*/
          var uu = -1 + 2 * (xx + 0.5) / N, vv = -1 + 2 * (yy + 0.5) / N;
          var pC = fn(uu, vv);
          var lC = Math.sqrt(pC[0] * pC[0] + pC[1] * pC[1] + pC[2] * pC[2]) || 1;
          var rx = pC[0] / lC, ry = pC[1] / lC, rz = pC[2] / lC;
          _d0[0] = rx; _d0[1] = ry; _d0[2] = rz;
          sphBasis(_d0);
          /* e0 必须与 elevAt 同口径（低频），否则 g=(邻-e0) 混了两套尺度 →
             海洋处冒出巨大常数梯度。hC 仍给颜色/曲率的完整高度用。 */
          var e0 = elevAt(_d0, _t1, 0);
          /* 球面原生梯度：中心差分（对称 → 棱两侧同 d 必同法线；前向差分实测
             接缝反而从 18 涨到 30，因为不对称放大了采样点微差）。4 邻域共用一次
             方向量化缓存，cube 六面共享棱的采样点方向重合 → 命中，压住首屏耗时。 */
          var eT1p = elevAt(_d0, _t1, epsS), eT1m = elevAt(_d0, _t1, -epsS);
          var eT2p = elevAt(_d0, _t2, epsS), eT2m = elevAt(_d0, _t2, -epsS);
          var g1 = (eT1p - eT1m) / (2 * epsS);
          var g2 = (eT2p - eT2m) / (2 * epsS);
          /* 曲面切向 = R·t + r·(dh/ds)；高度远小于半径，一阶近似 */
          var Pux = R * _t1[0] + rx * g1 * HSC, Puy = R * _t1[1] + ry * g1 * HSC, Puz = R * _t1[2] + rz * g1 * HSC;
          var Pvx = R * _t2[0] + rx * g2 * HSC, Pvy = R * _t2[1] + ry * g2 * HSC, Pvz = R * _t2[2] + rz * g2 * HSC;
          var nx = Puy * Pvz - Puz * Pvy, ny = Puz * Pvx - Pux * Pvz, nz = Pux * Pvy - Puy * Pvx;
          var nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
          nx /= nl; ny /= nl; nz /= nl;
          if (nx * rx + ny * ry + nz * rz < 0) { nx = -nx; ny = -ny; nz = -nz; }
          /* 法线夸张：与顶点版同口径（切向 ×EXAG，tanθ'=EXAG·tanθ）*/
          var _exg = (M.RELIEF_EXAG == null ? 2.0 : +M.RELIEF_EXAG);
          var _dd = nx * rx + ny * ry + nz * rz;
          var _tx = nx - _dd * rx, _ty = ny - _dd * ry, _tz = nz - _dd * rz;
          var _ex = rx + _tx * _exg, _ey = ry + _ty * _exg, _ez = rz + _tz * _exg;
          var _el = Math.sqrt(_ex * _ex + _ey * _ey + _ez * _ez) || 1;
          nx = _ex / _el; ny = _ey / _el; nz = _ez / _el;
          /* 曲率遮蔽（球面原生 4 邻域）：谷地暗、山脊微亮 */
          var lap = hC - (eT1p + eT1m + eT2p + eT2m) * HSC / 4;
          var sh = 1 + lap * (M.CURV_K == null ? 0.18 : M.CURV_K);
          if (sh < 0.74) sh = 0.74; else if (sh > 1.06) sh = 1.06;
          var no = ((oy + yy) * A + (ox + xx)) * 4;
          nd[no] = Math.round((nx * 0.5 + 0.5) * 255);
          nd[no + 1] = Math.round((ny * 0.5 + 0.5) * 255);
          nd[no + 2] = Math.round((nz * 0.5 + 0.5) * 255);
          nd[no + 3] = Math.round(((sh - 0.74) / 0.32) * 255);
        }
      }
    }
    cx.putImageData(img, 0, 0);
    var tex = new THREE.CanvasTexture(cv);
    tex.flipY = false;                        /* 关键：按行序烘 → 不许再翻 */
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;
    try { tex.anisotropy = 8; } catch (eA) { }
    tex._shared = true;
    ncx.putImageData(nimg, 0, 0);
    var ntex = new THREE.CanvasTexture(ncv);
    ntex.flipY = false;
    ntex.wrapS = ntex.wrapT = THREE.ClampToEdgeWrapping;
    ntex.minFilter = THREE.LinearMipmapLinearFilter;
    ntex.magFilter = THREE.LinearFilter;
    ntex.generateMipmaps = true;
    try { ntex.anisotropy = 8; } catch (eN2) { }
    ntex._shared = true;
    M._nrmTex = ntex;
    if (M._nrmTexU) M._nrmTexU.value = ntex;
    M._nrmAtlasMs = M._colAtlasMs;
    M._colAtlasErr = 'ok';
    M._colAtlasKey = _key;
    M._colAtlasMs = Math.round(((typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now()) - t0);
    return tex;
  }

  /* cube-sphere 地形（**球面原生噪声 · 连续无缝**）：顶点全球均匀，地形直接在球面生成。*/
  function buildGlobe() {
    /* v90.78：重建安全 —— 换星球时先移除旧的星球网格与海面（否则会**叠加**多颗球）。 */
    if (globe) { scene.remove(globe); if (globe.geometry) globe.geometry.dispose(); globe = null; }
    if (water) { scene.remove(water); if (water.geometry) water.geometry.dispose(); water = null; }
    var VW = K + 1;
    var FACES = (SP && SP.CUBE_FACES) ? SP.CUBE_FACES : [
      function (u, v) { return [1, v, u]; }, function (u, v) { return [-1, v, -u]; },
      function (u, v) { return [u, 1, -v]; }, function (u, v) { return [u, -1, v]; },
      function (u, v) { return [u, v, 1]; }, function (u, v) { return [-u, v, -1]; }
    ];
    var pos = [], col = [], nor = [], idx = [], uv = [], facA = [];
    var _vx0 = [], _vx1 = [], _vxt = [];      /* v157.86：每顶点的 c0/c1/混合权重 */
    FACES.forEach(function (fn, fi) {   /* v157.93：要的是面号（顶点 aFace 用它偏移图集）*/
      var base = pos.length / 3;
      /* ============================================================
       * v155k（老板：「球体上有明显的直线分界」）
       * ------------------------------------------------------------
       * 根因：六个 cube-sphere 面的**参数化方向不一致**（有的面是镜像的），
       * 生成的三角形绕向因此有正有反。改成 FrontSide 后，绕向反的那几个面
       * 被背面剔除 → 直接露出背景色（就是那条笔直的分界）。
       * 修法：**逐面探测绕向**，反的面把索引顺序翻过来。
       * ============================================================ */
      /* v155k：绕向判定统一走 sphere.js 的 SP.faceFlipOf（几何唯一约定）。
         ⚠️ 上一版在这里自己算叉积、顺序搞反 → 六个面全被翻 → 整球透明。 */
      var _flip = false;
      try { _flip = (SP && SP.faceFlipOf) ? SP.faceFlipOf(fn, 2 / K) : false; } catch (eF) { _flip = false; }
      for (var j = 0; j < VW; j++) for (var i = 0; i < VW; i++) {
        var u = -1 + 2 * i / K, v = -1 + 2 * j / K, p = fn(u, v);
        var L = Math.sqrt(p[0] * p[0] + p[1] * p[1] + p[2] * p[2]);
        var dx = p[0] / L, dy = p[1] / L, dz = p[2] / L;
        var e = sphElev([dx, dy, dz]);                     /* 球面原生高度（连续 · 无接缝 · 不来自平面地图）*/
        /* ============================================================
         * v157.92：**给海一个真正的海盆**（老板「海水露底了……海水没有厚度」）
         * ------------------------------------------------------------
         * 改前 `Math.max(0, e)` 把**负高程截成 0** ⇒ 所有海底都正好在 R 这张球面上，
         * 而水面在 R+1.0、浪高 ±1.5 → **波谷一低就穿到海底下面**，
         * 露出来的正是球体那层深蓝"湖色" → 看到的就是一块块深色六边形斑。
         * 改后负高程按 SEA_DEPTH 折算成真实深度（浅海浅、深海深），
         * 于是水面与海床之间有了真实的厚度，波谷也吃不穿。
         * ⚠️ 系数取 0.45 而不是 1：海床再深也不会把海岸弄成悬崖（陆地侧仍用满 HSC）。
         * ============================================================ */
        var _eH = (e >= 0) ? (e * HSC) : (e * HSC * 0.45);
        var rr = R + _eH;
        pos.push(dx * rr, dy * rr, dz * rr);
        /* v157.89：**占位** —— 真法线等六个面全建完后统一求（见下方 buildTerrainNormals）。
           ⚠️ 改前这里是 `nor.push(dx,dy,dz)`（径向法线）：它与地形起伏完全无关，
           实测偏离径向 最大 0.02° / 平均 0° —— 山脊与山谷受光一模一样，
           这就是「球体像贴了张地图的纸」的根因，也是「换受光材质也没用」的原因。*/
        nor.push(0, 0, 0);
        uv.push(i / K, j / K);
        /* v157.75：`soft=true` —— 顶点级邻格软混合，消除「一格一色」的六边形硬边。
           地表近景（1186 / 1325 / 1362 三处调用）不传，保持地块硬边。 */
        var c = sphBiome(e, dy, [dx, dy, dz], true);
        /* v157.93：走图集时顶点色只存**明暗系数**（默认 1），颜色由片元采样图集；
           图集不可用（烘焙失败/被关）则退回原样存基色。 */
        if (M.useColorAtlas) { col.push(1, 1, 1); facA.push(fi); }
        else { col.push(c[0] / 255, c[1] / 255, c[2] / 255); facA.push(0); }
        _vx0.push(_lastSoft.ci0); _vx1.push(_lastSoft.ci1); _vxt.push(_lastSoft.t);
      }
      for (var z = 0; z < K; z++) for (var x = 0; x < K; x++) {
        var a = base + z * VW + x, b = a + 1, c2 = a + VW, d = c2 + 1;
        if (_flip) idx.push(a, b, c2, b, d, c2);
        else idx.push(a, c2, b, b, c2, d);
      }
    });
    /* ============================================================
     * v157.89：**真地形法线**（老板「球体是空壳，可以全填充吗」的续集）
     * ------------------------------------------------------------
     * 取舍说明：原计划是「把 Basic 换成 Lambert 受光材质」，取证后发现那条路会白做 ——
     *   `nor` 全是径向，Lambert 拿径向法线算出来只是**一颗光滑的球**（与现有昼夜线同果），
     *   山脊山谷照样一样亮。真正缺的是「地形法线」；补上它，起伏才有受光。
     *   材质仍留 Basic：场景那四盏灯（太阳 3.2 强度）一旦真正参与，会把整颗球打爆成白，
     *   并连带改变地表建筑/单位的观感 —— 那是另一件事，不在 P0 范围内。
     *
     * 算法：三角面法线（叉积，模长 = 2×面积 → 天然面积加权）累加到顶点；
     *   再按「方向」跨面焊接 —— cube-sphere 六片在公共边上有重复顶点，
     *   不焊接会沿六条大圆出现接缝亮/暗线（正是老板最反感的"色斑"）。
     * ============================================================ */
    (function buildTerrainNormals() {
      var nv = pos.length / 3;
      var acc = new Float32Array(nv * 3), wmap = Object.create(null);
      var hArr = new Float32Array(nv);
      var nbSum = new Float32Array(nv), nbCnt = new Float32Array(nv);
      var vi, k, px, py, pz, L, j3;
      for (vi = 0; vi < nv; vi++) {
        j3 = vi * 3; px = pos[j3]; py = pos[j3 + 1]; pz = pos[j3 + 2];
        L = Math.sqrt(px * px + py * py + pz * pz) || 1;
        hArr[vi] = L;                     /* 该顶点的球心距 = 地形高度（R + 归一化高度×HSC）*/
        k = (px / L).toFixed(5) + ',' + (py / L).toFixed(5) + ',' + (pz / L).toFixed(5);
        if (!wmap[k]) wmap[k] = [];
        wmap[k].push(vi);
      }
      for (var t = 0; t < idx.length; t += 3) {
        var ia = idx[t], ib = idx[t + 1], ic = idx[t + 2];
        var a3 = ia * 3, b3 = ib * 3, c3 = ic * 3;
        var ax = pos[a3], ay = pos[a3 + 1], az = pos[a3 + 2];
        var ux = pos[b3] - ax, uy = pos[b3 + 1] - ay, uz = pos[b3 + 2] - az;
        var vx = pos[c3] - ax, vy = pos[c3 + 1] - ay, vz = pos[c3 + 2] - az;
        var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        /* 朝外统一：六个面绕向不一致 → 用径向点积定向（与 SP.faceFlipOf 同一约定）*/
        if (nx * ax + ny * ay + nz * az < 0) { nx = -nx; ny = -ny; nz = -nz; }
        acc[a3] += nx; acc[a3 + 1] += ny; acc[a3 + 2] += nz;
        acc[b3] += nx; acc[b3 + 1] += ny; acc[b3 + 2] += nz;
        acc[c3] += nx; acc[c3 + 1] += ny; acc[c3 + 2] += nz;
        /* 邻点高程累加（求曲率用 —— 谷地/山脊的判据）*/
        nbSum[ia] += hArr[ib] + hArr[ic]; nbCnt[ia] += 2;
        nbSum[ib] += hArr[ia] + hArr[ic]; nbCnt[ib] += 2;
        nbSum[ic] += hArr[ia] + hArr[ib]; nbCnt[ic] += 2;
      }
      var weldN = 0;
      for (var kk in wmap) {
        var list = wmap[kk];
        if (list.length < 2) continue;
        weldN += list.length;
        var sx = 0, sy = 0, sz = 0, q, i2, i3;
        for (q = 0; q < list.length; q++) {
          i2 = list[q] * 3;
          sx += acc[i2]; sy += acc[i2 + 1]; sz += acc[i2 + 2];
        }
        for (q = 0; q < list.length; q++) {
          i3 = list[q] * 3;
          acc[i3] = sx; acc[i3 + 1] = sy; acc[i3 + 2] = sz;
        }
      }
      /* 曲率：顶点高程 − 邻点平均高程。先量样本平均幅度，再定归一化系数，
         这样换星球 / 换地形尺度都不用改常数（不写死"每单位多少"）。*/
      var curv = new Float32Array(nv), cavg = 0, cn = 0;
      for (var vc = 0; vc < nv; vc++) {
        if (!nbCnt[vc]) continue;
        curv[vc] = hArr[vc] - nbSum[vc] / nbCnt[vc];
        cavg += Math.abs(curv[vc]); cn++;
      }
      cavg = cavg / (cn || 1);
      var kA = (0.20 / (cavg > 1e-4 ? cavg : 1)), shMin = 1, shMax = 1;
      var EXAG = (M.RELIEF_EXAG == null ? 2.0 : +M.RELIEF_EXAG);
      var shade = new Float32Array(nv);

      var devMax = 0, devSum = 0;
      for (var vj = 0; vj < nv; vj++) {
        j3 = vj * 3;
        px = pos[j3]; py = pos[j3 + 1]; pz = pos[j3 + 2];
        L = Math.sqrt(px * px + py * py + pz * pz) || 1;
        var rx = px / L, ry = py / L, rz = pz / L;
        var x2 = acc[j3], y2 = acc[j3 + 1], z2 = acc[j3 + 2];
        var L2 = Math.sqrt(x2 * x2 + y2 * y2 + z2 * z2);
        var ux2, uy2, uz2;
        if (L2 > 1e-9) { ux2 = x2 / L2; uy2 = y2 / L2; uz2 = z2 / L2; }
        else { ux2 = rx; uy2 = ry; uz2 = rz; }
        /* ============================================================
         * v157.106（老板「事实很糟糕」那张图）：**水下地形一律压平**
         * ------------------------------------------------------------
         * 海面若因任何原因没盖住（着色器失败/遮罩偏移/裁剪），露出来的就是海底；
         * 而海底现在有真实起伏（v157.92 的海盆）→ 看起来就是"蓝色山峰"。
         * 与其继续在"为什么没盖住"上赌，不如让**海底本身不像地形**：
         *   · 法线取径向（不参与受光 → 没有任何明暗起伏）
         *   · 曲率遮蔽置 1（不再压暗/提亮）
         * 于是无论水面在不在，海都是平的。水面只负责浪与反光。
         * ============================================================ */
        if (hArr[vj] < R - 0.02) {
          nor[j3] = rx; nor[j3 + 1] = ry; nor[j3 + 2] = rz;
          shade[vj] = 1.0;
          continue;
        }
        var d0 = rx * ux2 + ry * uy2 + rz * uz2;
        var ang = Math.acos(Math.max(-1, Math.min(1, d0))) * 180 / Math.PI;
        devSum += ang; if (ang > devMax) devMax = ang;
        /* ① 法线夸张：保留"朝外"分量，切向分量 × EXAG（tanθ' = EXAG·tanθ）*/
        var tx = ux2 - d0 * rx, ty = uy2 - d0 * ry, tz = uz2 - d0 * rz;
        var ex = rx + tx * EXAG, ey = ry + ty * EXAG, ez = rz + tz * EXAG;
        var Le = Math.sqrt(ex * ex + ey * ey + ez * ez) || 1;
        nor[j3] = ex / Le; nor[j3 + 1] = ey / Le; nor[j3 + 2] = ez / Le;
        /* ② 曲率遮蔽：谷地压暗到 0.74、山脊最多提亮到 1.06（不对称 —— 怕把亮色顶爆）*/
        var sh = 1 + curv[vj] * kA;
        if (sh < 0.74) sh = 0.74; else if (sh > 1.06) sh = 1.06;
        shade[vj] = sh;
        if (sh < shMin) shMin = sh; if (sh > shMax) shMax = sh;
      }
      M._globeShade = shade;             /* 由 buildGlobe 落成顶点属性 aShade */
      M._globeNrmArr = nor;              /* v157.89c：给明暗归一化算枢轴用 */
      if (M._recalcRelPivot) M._recalcRelPivot();
      /* 自检出口：改前 maxDeg/avgDeg 应恒 0；改后应显著 > 0（法线真随地形走）*/
      M._globeNrmStat = {
        verts: nv, welded: weldN, exag: EXAG,
        maxDeg: +devMax.toFixed(2), avgDeg: +(devSum / (nv || 1)).toFixed(2),
        curvMeanAbs: +cavg.toFixed(3), kA: +kA.toFixed(3),
        shadeMin: +shMin.toFixed(3), shadeMax: +shMax.toFixed(3)
      };
    })();
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    /* v157.86：**原始顶点色副本** —— 「已探索提亮」每次迷雾变化都从它乘回来。
       ⚠️ 必须在 setAttribute 之后取（BufferAttribute 会自己复制一份 Float32Array，
          `col` 原数组不会被就地改写，副本与原色永远同源）。 */
    M._globeColBase = new Float32Array(col);
    M._globeVtxCell = { ci0: _vx0, ci1: _vx1, t: _vxt };
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    /* v157.93：立方体面号（片元按它偏移到图集对应格）*/
    geo.setAttribute('aFace', new THREE.Float32BufferAttribute(facA, 1));
    /* v15789：曲率遮蔽系数（每顶点一个标量，1 = 无影响）。复用 uRelief 同一个闸门。*/
    if (M._globeShade) geo.setAttribute('aShade', new THREE.Float32BufferAttribute(M._globeShade, 1));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    /* ⛔ v157.76：`M._globeColBase`（原始顶点色副本，供顶点色压暗乘回原色）
       随 `paintGlobeFog` 一起退役 —— globe 顶点色自 buildGlobe 之后不再被改写，
       副本已无消费者。
    /* v155h（性能）：**单面**渲染。DoubleSide 会把球背面（永远看不到）也逐像素光栅化 ——
       实测地形球单独渲染 232ms，其中约一半花在背面。
       单面后球背的三角面被背面剔除，像素量减半。 */
    var _gmat243 = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.FrontSide });
    applyTerminator(_gmat243, true);    /* v92.243 昼夜线 + v157.89 地形起伏明暗（仅球面）*/
    globe = new THREE.Mesh(geo, _gmat243);
    /* v156.70：暴露地形网格，供几何自检（射线量"线框是否贴地"）。
       之前没有这个出口，只能用 _collider（半径 R+0.6 的光滑球）当基准，
       量出来的偏差全是假的 —— 差点据此误判。 */
    M._globe = globe;
    /* v157.86：**建完立刻重画一次"已探索提亮"**。
       ⚠️ 这是本轮踩到的真坑：`buildGlobe` 会用 sphBiome 的原色**重建整条 color 属性**，
       而 fog 版本没变 → `buildFog()` 不会再被调用 → 提亮被静默抹掉。
       探针实测：把 LIT 压到 0.05 画面也不变黑，关掉 globe 才看到
       "正在构建星球…100%"—— 说明每次都在重建，改的色根本没上屏。 */
    try { paintGlobeExplore(); } catch (ePG0) { }
    /* v156.71：记录"这块网格是按哪颗星球建的" —— 分层自检据此判断
       数据层与渲染层是否同源。不做这个记录时，脱节在画面上只表现为
       "边界线飘着""地形对不上"，没有数字可查。 */
    try {
      M._worldSeed = (SP.seed3 ? SP.seed3() : null);
      M._worldVer = SP.worldVer || 0;
    } catch (eWV) { }
    /* ============================================================
     * v157.90b：球面**不再挂颜色细节贴图**（整段删除，不是关掉）
     * ------------------------------------------------------------
     * 取证链（老板两张近景截图 + 逐层隔离）：
     *   · 只留球体网格（其余全部隐藏）→ 小记号仍在；
     *   · 关掉顶点色、只留贴图 → 记号仍在；
     *   · 关掉贴图 → 记号消失。
     * ⇒ 记号来自**贴图**。任何"平铺的程序化噪声"在某个缩放/角度都会把格点露出来：
     *   repeat 7 是大软块，repeat 48 是规则小记号 —— 调参数只是换一种花样（已试过 20/40/70/120）。
     * 结论：球面用**纯顶点色 + 起伏明暗**。近景要有真质感只能上正式的高程/反照率贴图（素材活），
     *       不是再调一次 repeat 能解决的。
     * ⚠️ 只撤球面这一处；`_detailTexU`（法线高度场）保留给 `M.setDetail()`；v158.95 起改三平面采样、默认开。
     * ============================================================ */
    if (M._detailTexU) { try { M._detailTexU.value = makeGrainTex(); } catch (eG) { } }
    /* v157.93：烘地貌配色图集（一次性；耗时写进 M._colAtlasMs 供探针）*/
    if (M.useColorAtlas) {
      /* v157.95：高程图（水面裁剪用）。1024×512 足够：赤道处一格 1.84 世界单位 */
      try {
        if (!M._elevTex || M._elevPlanetKey !== (SP.seed3 ? SP.seed3() : 0)) {
          M._elevTex = bakeElevTex(1024, 512);
          M._elevPlanetKey = (SP.seed3 ? SP.seed3() : 0);
          if (M._elevTexU) M._elevTexU.value = M._elevTex;
        }
      } catch (eET) { M._elevErr = String(eET && (eET.message || eET)); }
      try {
        var _ct = bakeColorAtlas(+M.COLOR_ATLAS_N || 256);
        if (_ct) { M._colTex = _ct; if (M._colTexU) M._colTexU.value = _ct; }
      } catch (eCT) { M._colTex = null; M._colAtlasErr = String(eCT && (eCT.message || eCT)); }
    }
    M._globeMat = globe.material;
    scene.add(globe);
    /* ============================================================
     * v155（老板：「要波浪，不是要诡异」「海洋颜色采用旧方案，只是波浪形态改变」
     *   ＋参考工程 `WorkBuddy/2026-10-27-20-10-37/water-sphere.html`）
     * ------------------------------------------------------------
     * 旧方案 = 纯色 `#4a7fa0` 不透明球（v90.58 定的）。现在：
     *   · **颜色不动**（同一个 0x4a7fa0）；
     *   · 波浪改成参考工程的**真几何**做法：顶点沿法线位移（3 层 fbm，振幅递减、
     *     速度不同），法线用有限差分算，片元只做 diffuse + fresnel；
     *   · 海面**只覆盖水格**（不再是一整颗球）—— 海岸线精确、也不会盖住陆地。
     * 参考：surface(dir) = dir*(R + fbm(dir)*amp)，nN = cross(T-P, B-P)。
     * ============================================================ */
    /* ============================================================
     * v155i：水面几何 + **离岸距离场**
     * ------------------------------------------------------------
     * `uCoast`：0 = 岸边（浪高 0）、1 = 离岸 ≥3 格（满浪高）。
     * 用一次 BFS：从"邻接陆地的水格"出发，向水内部扩散层数。
     * 于是浪自动在海岸线附近平息 —— 交界不再有"浪切进沙滩"。
     * ============================================================ */
    var wpos = [], wcnt = 0, wcoast = [];
    /* ============================================================
     * v157.92b：`uCoast` 改成**按顶点自身深度**算（原来按"格"）
     * ------------------------------------------------------------
     * 原来一格一个值（`_cv`），相邻格在 0 与 1 之间跳变 → 浪高在格边界**突跳** →
     * 看到的就是一块块六边形（老板「出现六边形边界」）。
     * 改成用该顶点方向的水深：同一位置必得同一个值 ⇒ 跨格连续，
     * 浪随深度平滑减弱（岸边平、深海满），也没有"平格子"的斑。
     * ============================================================ */
    function _coastOfDir(dd) {
      var _d = Math.hypot(dd[0], dd[1], dd[2]) || 1;
      var _dep = -sphElev([dd[0] / _d, dd[1] / _d, dd[2] / _d]);   /* >0 = 水下深度（高程单位）*/
      var _t = _dep / 0.05;                                        /* 0.05 高程 ≈ 1.3 世界单位深 */
      return _t < 0 ? 0 : (_t > 1 ? 1 : _t);
    }
    try {
      var _fc = SP.faceCell, _fp = SP.fpos, _cl = SP.cells, _adj = SP.adj;
      /* ① 岸边水格 = 有陆地邻居的水格 */
      var coastD = new Int16Array(_cl.length).fill(-1);
      var q0 = [];
      for (var _i1 = 0; _i1 < _cl.length; _i1++) {
        var _cc1 = _cl[_i1];
        if (!_cc1 || _cc1.type !== 'lake') continue;
        var _an1 = _adj[_i1] || [], _isCoast = false;
        for (var _j1 = 0; _j1 < _an1.length; _j1++) {
          var _nb1 = _cl[_an1[_j1]];
          if (_nb1 && _nb1.type !== 'lake') { _isCoast = true; break; }
        }
        if (_isCoast) { coastD[_i1] = 0; q0.push(_i1); }
      }
      /* ② 向内扩散（只走水格），量到 6 层就够 */
      var _head = 0;
      while (_head < q0.length) {
        var _cur = q0[_head++], _d0 = coastD[_cur];
        if (_d0 >= 6) continue;
        var _an2 = _adj[_cur] || [];
        for (var _j2 = 0; _j2 < _an2.length; _j2++) {
          var _nb2 = _an2[_j2];
          if (coastD[_nb2] !== -1) continue;
          var _cn2 = _cl[_nb2];
          if (!_cn2 || _cn2.type !== 'lake') continue;
          coastD[_nb2] = _d0 + 1; q0.push(_nb2);
        }
      }
      /* ============================================================
       * v155j（性能）：**每格一个多边形 + 索引**（不再"每格 6 个三角面各写 3 个顶点"）
       * 六边形 6 个外沿 + 1 个中心 = 7 顶点 / 6 三角，比原来省 ~2.5 倍顶点。
       * ============================================================ */
      var _idx = [];
      for (var _w = 0; _w < _cl.length; _w++) {
        var _c = _cl[_w];
        if (!_c || _c.type !== 'lake' || !_c.rim) continue;
        var _cd = coastD[_w];
        var _cv = (_cd < 0) ? 1 : Math.min(1, _cd / 3);     /* 0=岸边 · 1=离岸 3 格以上 */
        var _base = wpos.length / 3;
        /* 中心点（方向中心 × 水面半径） */
        var _d = _c.dir, _dl = Math.hypot(_d[0], _d[1], _d[2]) || 1;
        var _dc = [_d[0] / _dl, _d[1] / _dl, _d[2] / _dl];
        /* ============================================================
         * v157.92c：**把水边贴到等高线**（治海岸线的六边形台阶）
         * ------------------------------------------------------------
         * 水按整格画 → 岸线是一圈六边形边。这里对每个外沿顶点：
         *   · 它在水下 → 原样保留；
         *   · 它在水上（该点是陆地）→ 沿"格心 → 该点"内插到高程 = 0 的位置，
         *     于是水面边界落在水陆交界处，精度从"整格"提到"亚格"。
         * 格心也在水上（整格都是陆地）→ 整格不画。
         * ============================================================ */
        var _eC = sphElev(_dc);
        /* ⚠️ v157.92e：**不能只看格心**。实测 19152 个水格里 26 个"格心在水上、
           外沿仍在水下"——只看格心会把它们整格跳过，海面上就打出一个洞（老板「露底」）。
           现在要"格心 + 全部外沿都在水上"才判定整格皆陆。*/
        var _rimE = [], _anyWet = (_eC < 0);
        for (var _k0 = 0; _k0 < _c.rim.length; _k0++) {
          var _q0 = _c.rim[_k0], _q0l = Math.hypot(_q0[0], _q0[1], _q0[2]) || 1;
          var _e0 = sphElev([_q0[0] / _q0l, _q0[1] / _q0l, _q0[2] / _q0l]);
          _rimE.push(_e0);
          if (_e0 < 0) _anyWet = true;
        }
        /* v157.92f：整格都在水面之上的"湖格"（实测 4/19152）——
          跳过就在海面留一个洞（就是老板截图那块浅蓝）。这里**照画一块水平水面盖住**：
          少 4 格物理正确，换整片海面无缝，值。*/
        if (_eC >= 0) _eC = -1e-4;                    /* 格心干、外沿湿：把格心按水线算 */
        var _flatCell = !_anyWet;                     /* 整格皆干 → 不裁剪，平铺盖住 */
        wpos.push(_dc[0] * (R + 1.0), _dc[1] * (R + 1.0), _dc[2] * (R + 1.0));
        wcoast.push(_flatCell ? 1 : _coastOfDir(_dc));
        var _mm = _c.rim.length;
        for (var _k = 0; _k < _mm; _k++) {
          var _p = _c.rim[_k], _pl = Math.hypot(_p[0], _p[1], _p[2]) || 1;
          var _pd = [_p[0] / _pl, _p[1] / _pl, _p[2] / _pl];
          var _eR = _rimE[_k];
          if (_eR >= 0 && !_flatCell) {
            /* 插值到高程 0：t 从格心(负) 走到该点(正) */
            var _t = _eC / (_eC - _eR);
            if (_t < 0) _t = 0; else if (_t > 1) _t = 1;
            var _ix = _dc[0] + (_pd[0] - _dc[0]) * _t;
            var _iy = _dc[1] + (_pd[1] - _dc[1]) * _t;
            var _iz = _dc[2] + (_pd[2] - _dc[2]) * _t;
            var _il = Math.hypot(_ix, _iy, _iz) || 1;
            _pd = [_ix / _il, _iy / _il, _iz / _il];
            wpos.push(_pd[0] * (R + 1.0), _pd[1] * (R + 1.0), _pd[2] * (R + 1.0));
            wcoast.push(_flatCell ? 1 : 0);          /* 水线处浪高归零；整格皆干的"补丁格"按满浪融入周围 */
          } else {
            wpos.push(_pd[0] * (R + 1.0), _pd[1] * (R + 1.0), _pd[2] * (R + 1.0));
            wcoast.push(_flatCell ? 1 : _coastOfDir(_pd));
          }
        }
        for (var _k2 = 0; _k2 < _mm; _k2++) {
          _idx.push(_base, _base + 1 + _k2, _base + 1 + ((_k2 + 1) % _mm));
        }
        wcnt++;
      }
      M._waterIdx = _idx;
    } catch (eW0) { /* 取不到水格 → 走兜底整球 */ }
    /* ============================================================
     * v155h（性能）：水面**按距离换档**
     * ------------------------------------------------------------
     * "只覆盖水格"的做法顶点 = 水格三角面 ≈ 73 万（40962 格里一半是水）——
     * 实测每帧 +150ms，纯属浪费：远看根本分不出"水格拼出来的"和"整球"。
     *   · 近（camO.dist 小）：真实水格（海岸线精确）
     *   · 远：一颗低模整球（96×64）
     * 两套几何都在切换点重建，避免每帧重建。
     * ============================================================ */
    var wg;
    /* ============================================================
     * v157.95：**水球**（老板「海面没有厚度，导致持续空洞」的终止方案）
     * ------------------------------------------------------------
     * 不用水格多边形了：一颗完整球，海岸线交给片元按高程图 discard。
     * 顶点半径无所谓 —— 顶点着色器本来就用 `normalize(position)` 重算表面。
     * uCoast 仍按顶点方向的水深给（岸边平浪、深海满浪），与旧口径一致。
     * ============================================================ */
    if (M.WATER_SPHERE) {
      wg = new THREE.SphereGeometry(1.0, 160, 120);
      var _nvS = wg.attributes.position.count;
      var _posS = wg.attributes.position.array;
      var _cs = new Float32Array(_nvS);
      for (var _iS = 0; _iS < _nvS; _iS++) {
        var _ax = _posS[_iS * 3], _ay = _posS[_iS * 3 + 1], _az = _posS[_iS * 3 + 2];
        var _al = Math.sqrt(_ax * _ax + _ay * _ay + _az * _az) || 1;
        var _dep = -sphElev([_ax / _al, _ay / _al, _az / _al]);
        var _tt = _dep / 0.05;
        _cs[_iS] = _tt < 0 ? 0 : (_tt > 1 ? 1 : _tt);
      }
      wg.setAttribute('uCoast', new THREE.Float32BufferAttribute(_cs, 1));
      wcnt = 1;
    } else if (wcnt) wg = new THREE.BufferGeometry();
    else {
      wg = new THREE.SphereGeometry(R + 0.4, 96, 64);
      /* v155i：兜底整球没有"离岸距离场" → 补一个全 1（否则 attribute 缺省 0，浪全平） */
      var _nv0 = wg.attributes.position.count, _c1 = new Float32Array(_nv0);
      for (var _i0 = 0; _i0 < _nv0; _i0++) _c1[_i0] = 1;
      wg.setAttribute('uCoast', new THREE.Float32BufferAttribute(_c1, 1));
    }
    if (wcnt && !M.WATER_SPHERE) {
      wg.setAttribute('position', new THREE.Float32BufferAttribute(wpos, 3));
      if (wcoast.length) wg.setAttribute('uCoast', new THREE.Float32BufferAttribute(wcoast, 1));
      if (M._waterIdx && M._waterIdx.length) wg.setIndex(M._waterIdx);
    }
    M._waterTiled = wcnt ? wg : null;          /* 近景用 */
    M._waterDenseVerts = wcnt;
    /* ⛔ v155i（老板：「海洋陆地交界处不对劲」）：
       **不再"远看换整球"** —— 整球半径 R+0.4 会把低洼陆地一起淹掉，
       于是同一个 seed 近看有海岸、远看没有（同一局两种世界）。
       统一只用"水格拼出来的"几何。 */
    try {
      /* ---- 顶点：沿法线位移（3 层 fbm，替身用 3 组不同频率/速度的正弦堆叠；零贴图） ---- */
      var marineVS = [
        'uniform float uTime, uAmp, uR, uFar;',
        /* ============================================================
         * v156.15（实机探针抓到的**真 bug**）：这里原来少了这两行声明 ——
         *   `attribute float uCoast;`（几何按顶点写离岸距离，见 wg.setAttribute('uCoast')）
         *   `varying float vCoast;`（main() 里 `vCoast = uCoast;` 要写它）
         * 于是顶点着色器 **编译失败**：`ERROR: 0:101: 'vCoast' : undeclared identifier`
         * → 水面材质整条报废，紧接着渲染器抛 "Cannot read properties of undefined (reading 'x')"
         * （页面级运行时异常；`audit_v125b_perf_ui.js` 的「无页面运行时异常」那一条就是被它顶红的）。
         * 教训：自定义 attribute / varying **必须自己声明**（three 只注入 position/normal/uv 等标准项），
         * 而 jsdom 里没有 WebGL —— 这条只能靠实机探针抓。
         * ============================================================ */
        'attribute float uCoast;',
        'varying float vCoast;',
        'varying vec3 vN; varying vec3 vView; varying vec3 vW; varying float vFar;',
        /* ============================================================
         * v155d（老板：「海面目前毫无波澜，起伏没有体现出来」）
         * ------------------------------------------------------------
         * 病根：波相位写成了 `dot(normalize(position), K)` —— 点积范围只有 [-1,1]，
         * 乘上 0.19~1.95 的波数后，**整个球面的相位只变化约 2 弧度量级** ≈ 一个正弦的
         * 一小段 → 看起来就是平的。
         * 正解：用**世界位置**做相位 `dot(position, K)`（position 长度 ≈ R=300），
         * 波数取 0.21~1.9 时波长 = 2π/k ≈ 3.3~30 世界单位（一格 ≈ 5 单位）——真正的浪。
         * ============================================================ */
        /* ============================================================
         * v156.22（老板：「海波还是有点太规整太明显了」）
         * ------------------------------------------------------------
         * 实测 A/B（同机位、只把 uAmp 从 3.2 改 0）：关浪是一片干净深蓝；开浪则整片
         * 海面浮着一层**规则的大斑块**。根因不是振幅，是**形状**：
         *   · 5 条固定方向的正弦叠加 → 相位线性 → 等相位线是**平行直线**；
         *   · 域扭曲用的也是 3 条慢正弦（周期 300+ 单位）→ 扭曲本身同样规则，
         *     只是把"直条纹"弯成"弯条纹"，规律感一点没少。
         * 正解：换**值噪声 fbm**（哈希噪声，天生非周期），并让噪声自己扭曲自己。
         *   GLSL 里哈希噪声比三角函数还便宜（只有乘加、没有 sin），13 万顶点撑得住。
         * 分层：base(涌浪 ~12 单位) + mid(~5) + chop(~2.2)，权重递减；
         *   振幅再乘 uFar（按镜头距离轻微衰减）—— 远景本就不该看得见小浪。
         * ============================================================ */
        'float hash13(vec3 p){',
        '  p = fract(p * 0.1031);',
        '  p += dot(p, p.yzx + 33.33);',
        '  return fract((p.x + p.y) * p.z);',
        '}',
        'float vn(vec3 x){',
        '  vec3 i = floor(x), f = fract(x);',
        '  f = f * f * (3.0 - 2.0 * f);',
        '  float n000 = hash13(i),                     n100 = hash13(i + vec3(1.0, 0.0, 0.0));',
        '  float n010 = hash13(i + vec3(0.0, 1.0, 0.0)), n110 = hash13(i + vec3(1.0, 1.0, 0.0));',
        '  float n001 = hash13(i + vec3(0.0, 0.0, 1.0)), n101 = hash13(i + vec3(1.0, 0.0, 1.0));',
        '  float n011 = hash13(i + vec3(0.0, 1.0, 1.0)), n111 = hash13(i + vec3(1.0, 1.0, 1.0));',
        '  return mix(mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),',
        '             mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y), f.z);',
        '}',
        'float fbm2(vec3 p){ return 0.62 * vn(p) + 0.38 * vn(p * 2.13 + 7.3); }',
        /* 域扭曲：用噪声推噪声（不是用正弦推正弦）—— "不规整"的关键就是这一步 */
        'vec3 warp(vec3 q, float t){',
        '  return q + (vec3(',
        '    vn(q * 0.55 + vec3(0.0, 0.0, t * 0.050)),',
        '    vn(q * 0.55 + vec3(5.2, 1.3, -t * 0.045)),',
        '    vn(q * 0.55 + vec3(11.7, 9.1, t * 0.038))) - 0.5) * 1.35;',
        '}',
        'float h(vec3 P, float t){',
        '  vec3 Q = warp(P * 0.085, t);',
        '  float base = fbm2(Q) - 0.5;',
        '  float mid  = vn(Q * 2.40 + vec3(0.0, 0.0, t * 0.120)) - 0.5;',
        '  float chop = vn(Q * 6.10 - vec3(0.0, 0.0, t * 0.210)) - 0.5;',
        '  return (base + mid * 0.45 + chop * 0.18) * 2.0;',
        '}',
        /* 快波：求法线用（少一层 chop，视觉无差别） */
        'float hf(vec3 P, float t){',
        '  vec3 Q = warp(P * 0.085, t);',
        '  float base = fbm2(Q) - 0.5;',
        '  float mid  = vn(Q * 2.40 + vec3(0.0, 0.0, t * 0.120)) - 0.5;',
        '  return (base + mid * 0.45) * 2.0;',
        '}',
        'vec3 surfF(vec3 d, float c, float t){ vec3 P = d * uR; float k = smoothstep(0.30, 0.75, c); return d * (uR + hf(P, t) * uAmp * k * uFar); }',
        'vec3 surf(vec3 d, float c){ vec3 P = d * uR; float k = smoothstep(0.30, 0.75, c); return d * (uR + h(P, uTime) * uAmp * k * uFar); }',

        'void main(){',
        '  vec3 d = normalize(position);',
        '  vec3 T = normalize(cross(d, vec3(0.0, 1.0, 0.0) + 0.0001));',
        '  vec3 B = normalize(cross(d, T));',
        '  float e = 0.020;',
        '  vCoast = uCoast;',
        '  vFar = uFar;',
        '  vec3 P  = surf(d, uCoast);',
        '  vW = P;',
        '  vec3 PT = surfF(normalize(d + T * e), uCoast, uTime);',
        '  vec3 PB = surfF(normalize(d + B * e), uCoast, uTime);',
        '  vec3 n  = normalize(cross(PT - P, PB - P));',
        '  if (dot(n, d) < 0.0) n = -n;',
        '  vN = normalize(normalMatrix * n);',
        '  vec4 mv = modelViewMatrix * vec4(P, 1.0);',
        '  vView = mv.xyz;',
        '  gl_Position = projectionMatrix * mv;',
        '}'
      ].join('\n');
      var marineFS = [
        'uniform vec3 uColor;',
        'uniform float uTime;',
        /* v157.95：水球裁剪用 —— 高程图 + 水面线 */
        'uniform sampler2D uElevTex;',
        'uniform float uWaterLevel;',
        'uniform float uDebugMask;',
        'varying vec3 vN; varying vec3 vView; varying vec3 vW; varying float vFar;',
        '',
        '/* 与顶点着色器同一套哈希噪声（GLSL 不能 include，只能各写一份） */',
        'float hash13(vec3 p){',
        '  p = fract(p * 0.1031);',
        '  p += dot(p, p.yzx + 33.33);',
        '  return fract((p.x + p.y) * p.z);',
        '}',
        'float vn(vec3 x){',
        '  vec3 i = floor(x), f = fract(x);',
        '  f = f * f * (3.0 - 2.0 * f);',
        '  float n000 = hash13(i),                      n100 = hash13(i + vec3(1.0, 0.0, 0.0));',
        '  float n010 = hash13(i + vec3(0.0, 1.0, 0.0)),  n110 = hash13(i + vec3(1.0, 1.0, 0.0));',
        '  float n001 = hash13(i + vec3(0.0, 0.0, 1.0)),  n101 = hash13(i + vec3(1.0, 0.0, 1.0));',
        '  float n011 = hash13(i + vec3(0.0, 1.0, 1.0)),  n111 = hash13(i + vec3(1.0, 1.0, 1.0));',
        '  return mix(mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),',
        '             mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y), f.z);',
        '}',
        '/* 细浪高度场：两层不同尺度、不同流速 —— 非周期，不会出现"斑点阵列" */',
        'float rip(vec3 p){',
        '  float a = vn(p * 0.62 + vec3(0.0, 0.0, uTime * 0.55));',
        '  float b = vn(p * 1.55 - vec3(0.0, 0.0, uTime * 0.83) + 13.7);',
        '  return a * 0.65 + b * 0.35;',
        '}',
        '',
        'void main(){',
        /* ============================================================
         * v157.95：**整球水面 + 逐像素裁剪**
         * 查等距柱状高程图，高程高于水面线就 discard。
         * 海岸线由像素决定 ⇒ 没有多边形台阶、没有格缝、也不可能"露底"。
         * ============================================================ */
        '  vec3 _sd = normalize(vW);',
        /* 纬度：烘焙 `lat=(0.5-(y+0.5)/H)*π` + flipY=false ⇒ 第 0 行 = 北极 */
        '  vec2 _euv = vec2(atan(_sd.z, _sd.x) / 6.283185307 + 0.5, 0.5 - asin(clamp(_sd.y, -1.0, 1.0)) / 3.141592653);',
        '  float _eh = texture2D(uElevTex, _euv).r * 0.30 - 0.15;',
        '  if (uDebugMask > 0.5) { gl_FragColor = vec4(vec3(clamp((_eh + 0.1) * 6.0, 0.0, 1.0)), 1.0); return; }',
        '  if (_eh > uWaterLevel) discard;',
        '  vec3 N = normalize(vN);',
        '  vec3 V = normalize(-vView);',
        '  /* 切平面基：在球面上 perturN 必须沿切向做，否则会被当成"法线歪了" */',
        '  vec3 upv = abs(N.y) > 0.95 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);',
        '  vec3 T = normalize(cross(upv, N));',
        '  vec3 B = cross(N, T);',
        '  /* 像素级细浪：三采样求梯度（正中央 + 沿 T/B 各一步） */',
        '  float e = 0.55;',
        '  float h0 = rip(vW);',
        '  float hT = rip(vW + T * e);',
        '  float hB = rip(vW + B * e);',
        '  /* vFar：远景把细浪淡掉（否则整片海在闪 = 又变成"规整的噪点"） */',
        '  /* 逐像素距离衰减：越远的像素细浪越淡（不做这个，镜头一动就是一片摩尔纹闪烁） */',
        '  float camD = length(vView);',
        /* v157.105（老板「依旧海水堆起山峰」）：细浪法线在**远处必须彻底消失**。
           原来 140~430 才淡出，而星球尺度下像素距相机只有 100~200 →
           dFade≈1，整片海被大尺度明暗糊成"山脊"。
           实测：浪高 A/B（uAmp 1.1 → 0）像素差为 **0** —— 几何本来是平的，
           所谓"山"全是这层法线明暗。现在衰减提前到 60~170，星球视角下恒为 0。*/
        '  float dFade = 1.0 - smoothstep(60.0, 170.0, camD);',
        /* v157.84（老板「还有色斑」）：amp 0.42 → 0.24。
           法线扰动一强，diff / fres / spec 三项同时被放大 —— 在近景（agl 8~60）
           读出来就是一层"亮蓝色斑团"糊在海面上（实测 agl=35 时成片出现）。
           0.24 仍保留浪纹起伏，但不再形成可辨认的团块。 */
        '  float amp = 0.18 * clamp(vFar, 0.0, 1.0) * (0.20 + 0.80 * dFade);',
        '  N = normalize(N - (hT - h0) / e * T * amp - (hB - h0) / e * B * amp);',
        '  /* 主光：画面左上方（与场景太阳一致的方向感） */',
        '  vec3 Ld = normalize(vec3(0.45, 0.80, 0.40));',
        '  float diff = max(dot(N, Ld), 0.0);',
        '  /* 镜面：浪脊上的反光才是"水"的读法（只有 diffuse 会像一块布） */',
        '  vec3 H = normalize(Ld + V);',
        '  float spec = pow(max(dot(N, H), 0.0), 42.0);',
        '  float fres = pow(1.0 - max(dot(N, V), 0.0), 4.0);',
        '  vec3 col = uColor * (0.55 + 0.55 * diff);',
        /* v157.84：0.34 → 0.24 —— 近景浪脊上的高光点在低分辨率下读作"白色麻点"
           （老板截图中海面那层细小亮点）。保留高光（水感来源），只降强度。 */
        '  col += vec3(0.95, 0.97, 1.00) * spec * 0.24;',
        '  col += vec3(0.12, 0.20, 0.28) * fres;',
        /* ============================================================
         * v158.79（老板「目前视野周围还是有一圈这个暗影」）
         * ------------------------------------------------------------
         * 病根是 **8bit 色阶带（banding）**，不是几何也不是光照：
         *   海面从近到远是一条很长的平滑亮度渐变，量化到 8 位后，
         *   等亮度线就变成一圈圈同心弧 —— 镜头越低、渐变越长，弧越明显。
         * 判据（本轮实测）：关水面仍有一半、关浪/关高光/加密分段/关探索提亮
         *   全都不消失 —— 说明它不在"任何一层"，而在**量化**这一步。
         * 修法：片元末尾加 ±0.5/255 的随机抖动，把色阶打散（标准 dither）。
         *   ⚠️ 不能用 sin(fragCoord) 那种廉价哈希的**低精度**版本 —— 会出规律网纹；
         *   这里用两次错位哈希相乘，肉眼在 1080p 下读不出噪声。
         * ============================================================ */
        '  float _dh = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);',
        '  float _dh2 = fract(sin(dot(gl_FragCoord.xy + 17.31, vec2(39.3468, 11.135))) * 24634.6345);',
        '  col += (fract((_dh + _dh2) * 13.7) - 0.5) / 255.0;',
        '  gl_FragColor = vec4(col, 1.0);',
        '}',
      ].join('\n');
      var wmat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uAmp: { value: 1.1 },                     /* 世界单位：约 0.44 格宽（浪高看得出来，又不穿地块） */
          /* v155j（修正 v155i 的符号错误）：湖底地形面在 R+0.6（PLATEAU），
             水面必须**略高于它**（+0.62）才看得见；之前的 R-0.8 直接把水压到海底下面，
             于是海洋显示成深蓝的"湖底色"（就是那半边发黑）。 */
          uR: { value: R + 1.0 },
          uColor: { value: new THREE.Color(0x4a7fa0) },  /* 旧方案的颜色，不改 */
          /* v156.22：远景衰减系数（1 = 满浪 · 0 = 平）。由 render 按 camO.dist 更新 */
          uFar: { value: 1 },
          uElevTex: M._elevTexU,
          uWaterLevel: { value: M.WATERLEVEL },
          uDebugMask: { value: 0 }
        },
        vertexShader: marineVS, fragmentShader: marineFS,
        side: THREE.FrontSide,
        /* ⛔ v157.103（老板「蓝色大山峰，挺好笑的」）：
           这里原来有 `polygonOffset: true, factor:-2, units:-4` —— 那是 v155l 为了压
           "水面与海床只差 0.02 的深度打架"加的。但 polygonOffset 的偏移量**随表面斜率放大**：
           山坡越陡，水面被往镜头拉的越多，最后**水画在山的前面** → 出现"蓝色大山峰"。
           现在海床已经压低成真实海盆（差好几个单位），不再需要它；
           去掉后由深度测试自然决定遮挡：山高过水面就挡住水。*/
        polygonOffset: false
      });
      water = new THREE.Mesh(wg, wmat);
      M._waterMat = wmat;
    } catch (eW) {
      water = new THREE.Mesh(wg, new THREE.MeshBasicMaterial({ color: 0x4a7fa0 }));
      M._waterMat = null;
    }
    /* v158.76：没有水的表面（荒漠岩球 / 红巨星 / 悬浮群岛）不画水面 ——
       否则整颗球的低洼处会糊上一层蓝，"没有水"就变成了谎话。 */
    water.visible = !!(M.surfDef() || {}).water;
    scene.add(water);
    try { if (!M._sky) buildSkyClouds(); } catch (eSky0) { }
    /* v158.80：天空穹与大气壳同寿命（重建球面时一起重建，表面/星球换了也不会残留旧天色） */
    try { buildSkyTex(); } catch (eSD0) { }
  }

  /* ---- 构建六边球地块（拓扑/地形/几何一律取自 sphere.js）----
     每条边由相邻两格**共享**（Goldberg 对偶）→ 真正**边嵌合**；透明六边线框，衬在彩色地形上。
     几何数据（upos 线框段 / fpos 拾取面 / faceCell 面→格）由 GAME.sphere 产出后转 THREE 缓冲。 */
  function buildTiles(sub) {
    if (tiles) { scene.remove(tiles); if (tiles.geometry) tiles.geometry.dispose(); }
    if (M._collider) { scene.remove(M._collider); if (M._collider.geometry) M._collider.geometry.dispose(); }
    if (M._fill) { scene.remove(M._fill); if (M._fill.geometry) M._fill.geometry.dispose(); }
    SP.build(sub);                                   /* 球面内核构建（幂等）*/
    var cells = SP.cells, upos = SP.upos, fpos = SP.fpos;
    /* 地块 = **纯线框**（老板：不要地块上色）· 只声明地块边界 */
    var ugeo = new THREE.BufferGeometry();
    ugeo.setAttribute('position', new THREE.Float32BufferAttribute(upos, 3));
    /* v92：线框**顶点色** —— 迷雾遮罩靠它，不靠多画一层几何。
       暗区把线框染成近黑（不是纯黑：留一点点轮廓，球面才不像一块死黑饼）；
       半明略暗；全明保留原本的冷蓝。
       为什么要走顶点色：线框画在 `_shellR` 球壳上，比地形表面高；
       雾面若只贴地，线框就从雾里穿出来 —— 实测截图里暗区满屏白点就是这个。
       而靠"把雾面抬高"去盖，盖住的是**整颗球**（含已探明区），越修越错。 */
    var ucol = new Float32Array(upos.length);
    for (var ui0 = 0; ui0 < ucol.length; ui0++) ucol[ui0] = 1;
    var lineColAttr = new THREE.Float32BufferAttribute(ucol, 3);
    ugeo.setAttribute('color', lineColAttr);
    M._lineColAttr = lineColAttr;
    var mat = new THREE.LineBasicMaterial({
      color: 0xffffff, vertexColors: true, transparent: true, opacity: 0.6, depthWrite: false,
      /* v154e：靠深度偏移"贴"在地形上，而不是把几何抬高（抬高 = 悬空桌面） */
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8
    });
    M._shellMat = mat;
    tiles = new THREE.LineSegments(ugeo, mat);
    /* v157b：必须压在未探明压暗层（renderOrder 17）**之上** ——
       否则省市区边界会被雾一并盖掉，而老板明确要"保留区划边界"。
       19 = 所有雾层（17/18）与云（20+）之间的夹层。 */
    tiles.renderOrder = 19;
    scene.add(tiles);
    /* ============================================================
     * v155h（性能）：拾取壳换成**低模球 + 方向反查**。
     * ------------------------------------------------------------
     * 原来用"每个六边形一个三角形"的填充几何（73.7 万顶点）只为了知道"点到哪一格"——
     * 射线打到球面后，按方向 `nearestCell` 求格即可（结果等价，误差 < 1 格）。
     * 顶点 73.7 万 → 约 5 千，每帧省 ~100ms。
     * ============================================================ */
    var fgeo = new THREE.SphereGeometry(R + 0.6, 96, 64);
    M._collider = new THREE.Mesh(fgeo, new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide }));
    M._collider.cells = cells; M._collider.nv = SP.nv;
    M._collider.faceCell = null;                  /* 不再有 face→cell 表 */
    scene.add(M._collider);
    _tileSub = sub; _tileCells = cells; M._vdirs = SP.V; M._cent = SP.cent; M._icoF = SP.F;
    /* v154：新线框 → 区域边界色重算（否则换格数后边界色丢） */
    try { if (M._regionOn) paintRegionEdges(); } catch (eRP) { }
  }
  var _tileCells = [];

  /* ============================================================
   * v157.x：**一格在屏幕上占多少像素** —— 所有 LOD 判定的唯一口径
   * ------------------------------------------------------------
   * 为什么要有这个纯函数：LOD 阈值如果散落在各处各写一套，
   * 改一起就要改一片，且没法单独验。这里统一成"输入距离/视口高，
   * 输出每格像素边长"，纯数学、无副作用 → 可以在 node 里直接断言。
   *
   * 推导：球半径 R 投影成 f*R/d 像素（f = 半视口高 / tan(fov/2)）；
   *       可见半球有 n/2 格，铺在该圆盘内 → 每格边长 ≈ r_px·√(π/(n/2))。
   * ============================================================ */
  M.cellPxAt = function (dist, viewH) {
    var n = Math.max(1024, ((_tileCells && _tileCells.length) || 40962) * 0.5);
    var f = ((viewH || 800) * 0.5) / Math.tan(cam.fov * Math.PI / 360);
    return f * R / Math.max(1, dist) * Math.sqrt(Math.PI / n);
  };

  /* ============================================================
   * v92：迷雾层
   * ------------------------------------------------------------
   * 未探明（fog 0）→ 近黑的雾壳，看不见地形
   * 半明  （fog 1）→ 灰纱，看得见起伏，不知道上面有什么
   * 全明  （fog 2）→ 不遮
   *
   * 几何直接用 SP.fpos（每面 3 顶点 · faceCell 面→格）沿格子法线外扩：
   * 雾必须浮在地形之上，否则山脊会穿破它。
   * 只在 fog.ver() 变化时重建 —— 全量 24 万个面片，不能每帧跑。
   * ============================================================ */
  /* ⛔ v157.68（老板截图「杂色」）：两级**贴地加亮六边形层**（_fogLit / _fogLit1）整条退役。
     它们按 fog 三档给同一片已探明区铺不同强度的六边形，正是视野内部那些
     硬边浅色碎斑的来源。已探明范围此后不叠加任何几何层，只由
     顶点色上做「原色 / 均匀压暗」明暗两态（该压暗已于 v157.76 退役）。 */
  /* ============================================================
   * ⛔ v157.76（老板：「有视野的范围还是保留那个高亮吧……我建议只做这个
   * 标识性的调整，不要影响到原来的渲染颜色」）
   * ------------------------------------------------------------
   * `paintGlobeFog` 整条退役。它自 v157e 起按迷雾给 globe **顶点色**乘系数
   * （v157.68 收敛成两态：已探明 1.0 / 未探明 0.34），"未探明"那片其实是
   * 压暗过的地形色 —— 老板认定这正是「影响了原来的渲染颜色」。
   *
   * 新口径（本版）：
   *   · 地形色 = 地形色。globe 顶点色在 buildGlobe 之后**不再被任何东西改写**，
   *     已探明 / 未探明看到的是同一份原色。
   *   · 视野范围只做**标识性**调整：地块线框（paintLineFog）——
   *     已探明（含半明）冷蓝可见、未探明隐形；范围边界 = 线出现在哪、停在哪。
   *   · 视野内部零额外渲染、零调色（v157.68 口径继续有效）。
   *
   * ⚠️ 代价明写：未探明区现在也看得到真实地形色（只是没有网格线），
   *    不再有"暗一片"的未知感。这是老板拍板要的取舍，不是遗漏。
   *    要恢复压暗：`git revert` 本版，或照 v157.68 的两态公式重加一遍。
   * ============================================================ */

  /* ============================================================
   * v157.68（老板截图「杂色」）：3D 视野渲染改成「两态 + 干净边界」。
   * ------------------------------------------------------------
   * 旧口径（v92.240j ~ v157e）在这里按 fog 三档铺两层**贴地六边形加亮层**
   * （fog=2 → 0.20 / fog=1 → 0.10 / fog=0 → 无），globe 顶点色再按
   * 1.0 / 0.78 / 0.34 三档压暗、线框按三档染色。三档在 reveal 半径边缘
   * 交错 → 已探明范围内部被切成一片片硬边六边形深浅碎斑。
   * 实机证据：.workbuddy/shots/v15768-BEFORE-fogclean.png —— 深蓝未探明底 +
   * 中央一圈硬边浅色六边形碎斑，与老板放大截图同构。
   *
   * 老板口径（v157.63 逐字）：「要的是边界感，而不是在视野内增加渲染」。
   * 本版据此：
   *   ① 已探明范围内部**零额外渲染** —— 删掉两层贴地加亮几何，
   *      globe 顶点色回原色，线框统一冷蓝；半明不再单独成一档颜色。
   *   ② 未探明**整体均匀压暗**（paintGlobeFog 的 0.34）+ 线框隐形 ——
   *      一片干净的暗，没有中间档、没有羽化、没有格间色差斑块。
   *      ⛔ v157.76 退役：老板「只做标识性调整，不要影响原来的渲染颜色」——
   *      压暗本身就是改地形色，已整条拆除；未探明现在也是原色，只靠"没有线框"标识。
   *   ③ 边界 = 已探明/未探明之间的六边形格边 —— 线框的有无即边界（v157.76 起唯一标识）。
   * 大气云壳（buildSkyClouds 的 M._sky）不按格分档，保持不动。
   *
   * 两条历史弯路别再走（v157e 已记录）：贴地压暗层 → 外轮廓多边形棱；
   * 统一球壳 → 露出浅色斑块。压暗是「颜色」的事，就在顶点色上做。
   * ============================================================ */
  /* ⛔ v157.86（老板「去除现有边界高亮机制」）
     ------------------------------------------------------------
     这里原有整套「视野边界柔光带」：
       `_fogEdgeMesh/_fogEdgeBuf/_fogEdgeSegs/_fogEdgeUv` 缓冲、
       `_fogEdgeGradTex()` 横截面渐变纹理、`buildFogBoundary()` 6 顶点宽带构建、
       `M._fogEdgeProbe()` 取证出口。
     整条删除。视野标识改为 `paintGlobeExplore()`（已探明区域顶点色提亮），
     不再有任何"画在球面上的额外几何"。
     ⚠️ `ensureEdgeOther()` **保留** —— `paintLineFog()`（地块线框色，已探明冷蓝/
        未探明隐形）仍在用它，那是线框层的标识，与本条边界带不是一回事。
     ============================================================ */

  function buildFog() {
    var F = GAME.fog;
    if (!F) return;
    F.ensure();
    /* 只在 fog 版本变化时被调用（render 里 M._fogVer 比对）。
       v157.76 起只重算**一处**：地块线框色（已探明冷蓝 / 未探明隐形）。
       globe 顶点色不再参与迷雾 —— 老板「只做标识性调整，不要影响原来的渲染颜色」，
       地形色就是地形色，视野范围由"线出现在哪、停在哪"表达。
       ⚠️ 线框本身受 TILE_LINES=false（v157.56「线条太杂」）隐藏，
          所以「视野范围」真正可见的标识是下面这条**独立的边界线**。 */
    paintLineFog();
    /* v157.86（老板「已探索区域亮度升高。去除现有边界高亮机制」）：
       这里原来调 `buildFogBoundary()`（三角带边界）。边界整条退役，
       视野标识改为**顶点色提亮**：已探明 ×1.10，未探明原色。 */
    paintGlobeExplore();
  }

  /* ============================================================
   * v157.76：**探明边界的边段映射**
   * ------------------------------------------------------------
   * 地块线框的每段边被两侧的格**各画一次**（端点坐标完全相同），所以能用端点
   * 做键把"另一侧是哪一格"找出来 —— v154 区域边界用的就是这套办法。
   * 这里把它预计算成 Int32Array：paintLineFog 在迷雾变化时被反复调用，
   * 不能每次都拼字符串（实测 24.5 万段，一次就够呛）。
   * 表由 paintRegionEdges 顺手填（同一趟循环，零额外开销），
   * 缺失时才自己建一次兜底 —— 视野标识不能因为区划生成失败就消失。
   * ============================================================ */
  function ensureEdgeOther() {
    if (M._edgeOther && M._edgeOtherFor === M._lineColAttr) return M._edgeOther;
    var SPn = GAME.sphere, up = SPn && SPn.upos, uc = SPn && SPn.uposCell;
    if (!up || !uc) return null;
    var raw = M._edgePairRaw, keyOf = M._edgeKeyOf;
    if (!raw || !keyOf) {
      keyOf = function (o) {
        var x1 = up[o], y1 = up[o + 1], z1 = up[o + 2], x2 = up[o + 3], y2 = up[o + 4], z2 = up[o + 5];
        var ka = Math.round(x1 * 100) + ',' + Math.round(y1 * 100) + ',' + Math.round(z1 * 100);
        var kb = Math.round(x2 * 100) + ',' + Math.round(y2 * 100) + ',' + Math.round(z2 * 100);
        return ka < kb ? ka + '|' + kb : kb + '|' + ka;
      };
      raw = {};
      for (var i = 0; i < uc.length; i++) {
        var k = keyOf(i * 6);
        if (raw[k] == null) raw[k] = uc[i];
        else if (raw[k] !== uc[i]) raw[k] = { a: raw[k], b: uc[i] };
      }
      M._edgePairRaw = raw; M._edgeKeyOf = keyOf;
    }
    var n = uc.length, out = new Int32Array(n);
    for (var j = 0; j < n; j++) {
      out[j] = -1;
      var p = raw[keyOf(j * 6)];
      if (p && typeof p === 'object') out[j] = (p.a === uc[j]) ? p.b : p.a;
    }
    M._edgeOther = out; M._edgeOtherFor = M._lineColAttr;
    return out;
  }

  /* ============================================================
   * v157.86（老板「已探索区域亮度升高。去除现有边界高亮机制」）
   * ------------------------------------------------------------
   * 视野标识从「画一条边界带」换成「已探索区域整体提亮」。
   *
   * 口径：
   *   · 已探明格（`GAME.fog.get(ci) > 0`）→ 顶点色 × `M.EXPLORE_LIT`（默认 1.10）
   *   · 未探明格 → **原色一寸不改**
   * 为什么是"提亮已探索"而不是"压暗未探索"：v157.76 老板否过一次整体压暗
   *   （画面发灰、地形色全被吃掉）；提亮方向相反 —— 地形色仍是地形色，
   *   只是「你认识的世界」亮一成，边界由明暗差自然读出来，不需要任何几何。
   *
   * 两个必须做对的细节：
   *   ① **从原始色乘回来**（`M._globeColBase`），不是就地累乘 —— 否则每推进一次
   *      迷雾就再亮 10%，走两步整颗球就白了；
   *   ② **顶点级软插值**（c0/c1/权重 t，由 `_cellColorSoft` 顺手写出）——
   *      直接按"最近格"二值提亮会得到一圈六边形硬边，
   *      那等于把删掉的边界线换成一条更丑的锯齿。
   *
   * 性能：顶点→格 的映射在建球时就算好了（`M._globeVtxCell`），
   *   这里每次只做 O(n) 查表 + 三次乘法（n ≈ 9.98 万，实测 ~8ms）。
   * ============================================================ */
  /* 已探索提亮 / 未探索微压 —— 只提亮 10% 在实机近景里几乎看不出来
     （截图对比：整屏亮度差 < 3%，人眼读不出"我探索过这里"）。
     所以给一个**相对**口径：已探索 ×1.15、未探索 ×0.90 → 交界处 1.28 倍差，
     一眼能看出"哪片是我认识的"。两个数都可调（1/1 = 关掉）。 */
  M.EXPLORE_LIT = 1.15;                 /* 已探索区域亮度系数 */
  M.EXPLORE_DIM = 0.90;                 /* 未探索区域亮度系数（1 = 不压暗） */
  M.paintGlobeExplore = paintGlobeExplore;   /* v158.79：探针重绘入口 */
  /* v158.79：对外暴露，供探针/诊断重绘（此前只有 buildGlobe 内部能调，
     探针想验证"探索提亮是不是一圈暗影的来源"都无从下手）。 */
  function paintGlobeExplore() {
    var F = GAME.fog, g = M._globe, base = M._globeColBase, vx = M._globeVtxCell;
    if (!F || !g || !base || !vx) return 0;
    var geo = g.geometry;
    var attr = geo && geo.attributes && geo.attributes.color;
    if (!attr || !attr.array) return 0;
    var arr = attr.array;
    var n = Math.min(attr.count, base.length / 3, vx.ci0.length);
    var LIT = (M.EXPLORE_LIT > 0 ? M.EXPLORE_LIT : 1);
    var DIM = (M.EXPLORE_DIM > 0 ? M.EXPLORE_DIM : 1);
    var lit = 0;
    for (var i = 0; i < n; i++) {
      var c0 = vx.ci0[i], c1 = vx.ci1[i], t = vx.t[i] || 0;
      var k0 = (c0 >= 0 && F.get(c0) > 0) ? LIT : DIM;
      var k1 = (c1 >= 0 && F.get(c1) > 0) ? LIT : DIM;
      if (k0 > 1) lit++;
      var k = k0 + (k1 - k0) * t;
      var i3 = i * 3;
      if (M.useColorAtlas && M._colTex) {
        /* v157.93：颜色由图集提供 → 顶点色只承载**系数**（1.15 提亮 / 0.90 压暗）*/
        arr[i3] = k; arr[i3 + 1] = k; arr[i3 + 2] = k;
      } else if (k === 1) {
        arr[i3] = base[i3]; arr[i3 + 1] = base[i3 + 1]; arr[i3 + 2] = base[i3 + 2];
      } else {
        arr[i3] = Math.min(1, base[i3] * k);
        arr[i3 + 1] = Math.min(1, base[i3 + 1] * k);
        arr[i3 + 2] = Math.min(1, base[i3 + 2] * k);
      }
    }
    attr.needsUpdate = true;
    M._globeExploreLit = lit;          /* 探针/断言：被提亮的顶点数 */
    M._globeExploreN = n;
    return lit;
  }
  M._paintGlobeExplore = paintGlobeExplore;

  /* 线框按探明度上色（与雾面同一把尺子：fog.get） */
  function paintLineFog() {
    var attr = M._lineColAttr, SPn = GAME.sphere;
    if (!attr || !SPn || !SPn.uposCell) return;
    var arr = attr.array, uc = SPn.uposCell, F = GAME.fog;
    /* v157.76：每段边的"另一侧格"，用来判这条边是不是**探明边界** */
    var other = ensureEdgeOther();
    for (var i = 0; i < uc.length; i++) {
      var v = F ? F.get(uc[i]) : 2;
      var r, g, b;
      /* v137：未探明线框从**近黑**（0.02/0.03/0.05）提到深灰蓝 ——
         上面盖的是流动云层，底下若纯黑，云会像"浮在黑布上的白斑"；
         留一点轮廓，读起来才是"雾里看地形"。 */
      /* v157b（老板：「未探索的地方目前有模糊的边界线，建议不显示这种模糊边界
         （但显示省市区边界，保留区划边界）」）
         ------------------------------------------------------------
         未探明区原本用深灰蓝（0.13/0.16/0.22）画地块线 —— 远看就是一层
         "模糊的边"，既不是地形也不是区划，像画面没加载完。
         现在**染成背景色 = 隐形**：未探明的地方就该是一片空，什么也不画。
         ⚠️ 区域边界色（rc）在下面覆盖 —— 省/市/区界照旧可见，
            这是老板明确要保留的东西，别把这行也一起染成背景色。 */
      if (v === 0) {
        var _bgH = (M._skyKeep == null) ? 0x0a1020 : M._skyKeep;
        r = ((_bgH >> 16) & 255) / 255;
        g = ((_bgH >> 8) & 255) / 255;
        b = (_bgH & 255) / 255;
      }
      else { r = 0.56; g = 0.70; b = 0.84; }   /* v157.68：已探明（含半明）统一冷蓝，视野内不按格分档 */
      /* v154：区域边界色覆盖雾色（**同一条边**，不另画线 → 没有重影） */
      var rc = M._regionEdgeCol && M._regionEdgeCol[i];
      if (rc) { r = rc[0]; g = rc[1]; b = rc[2]; }
      /* ============================================================
       * v157.76（老板：「有视野的范围还是保留那个高亮吧……我建议只做这个
       * 标识性的调整，不要影响到原来的渲染颜色」）
       * ------------------------------------------------------------
       * 顶点色压暗退役后，远看已探明 / 未探明是**同一片地形色**，范围就没了标识。
       * 这里在同一条地块边上只改颜色（不加几何、不加面片、不动地形）：
       * 一侧已探明、另一侧未探明的那条边 → 亮青白，视野范围自己浮出来。
       * 优先级最高：它是「我能看到哪」的唯一标识；区划色在其内部照常可见。
       * ============================================================ */
      var ob = other ? other[i] : -1;
      if (ob >= 0 && F && ((v > 0) !== (F.get(ob) > 0))) {
        r = 0.92; g = 0.98; b = 1.0;
      }
      var o = i * 6;                                        /* 每段 2 顶点 × 3 分量 */
      arr[o] = r; arr[o + 1] = g; arr[o + 2] = b;
      arr[o + 3] = r; arr[o + 4] = g; arr[o + 5] = b;
    }
    attr.needsUpdate = true;
  }
  /* ============================================================
   * v154：省/市/区边界 = **同一批地块边**重新上色（不新增几何）
   * ------------------------------------------------------------
   * 老板：「除了地块有六边形边，不允许其他有边，现在有重影（省市区的边应该
   *   重描地块的边连接形成，而不是重新画一条）」。
   * 实现：
   *   · 地块线框的每段边（upos，2 顶点）都能找到"另一侧"的格子（同一条边被两格各画一次）；
   *   · 两侧归属不同（省>市>区，高层优先）→ 这段边按该级颜色上色；
   *   · 同归属 → 用迷雾/默认色；
   *   · paintLineFog 统一消费 M._regionEdgeCol（顺序：区域色覆盖雾色）。
   * ============================================================ */
  M._regionEdgeCol = {};
  function paintRegionEdges() {
    M._regionEdgeCol = {};
    var attr = M._lineColAttr, SPn = GAME.sphere;
    if (!attr || !SPn || !SPn.upos || !SPn.uposCell) return;
    var S = null;
    try { S = genSettlements(); } catch (e0) { return; }
    if (!S || !S.provOf) return;
    var up = SPn.upos, uc = SPn.uposCell, n = uc.length;
    /* 边 → 两侧所属格（用端点坐标做键：同一段边两格算出的端点完全相同） */
    var key = function (o) {
      var x1 = up[o], y1 = up[o + 1], z1 = up[o + 2], x2 = up[o + 3], y2 = up[o + 4], z2 = up[o + 5];
      var a = [x1, y1, z1].map(function (v) { return Math.round(v * 100); }).join(',');
      var b = [x2, y2, z2].map(function (v) { return Math.round(v * 100); }).join(',');
      return a < b ? a + '|' + b : b + '|' + a;
    };
    var m = {};
    for (var i = 0; i < n; i++) {
      var k = key(i * 6);
      if (m[k] == null) m[k] = uc[i];
      else if (m[k] !== uc[i]) m[k] = { a: m[k], b: uc[i] };
    }
    var pal = M.regionPalette || { prov: [80, 140, 255], market: [255, 90, 200], district: [40, 150, 70] };
    var on = M._regionOn || { prov: true };
    /* v157.76：顺手把「每段边的另一侧格」填好（同一趟循环，零额外 key 开销） */
    var other = new Int32Array(n);
    for (var j = 0; j < n; j++) {
      other[j] = -1;
      var pair = m[key(j * 6)];
      if (!pair || typeof pair !== 'object') continue;
      var a = pair.a, b = pair.b;
      other[j] = (a === uc[j]) ? b : a;
      if (S.provOf[a] < 0 || S.provOf[b] < 0) continue;         /* 海/无分区不画 */
      var col = null;
      if (on.prov && S.provOf[a] !== S.provOf[b]) col = pal.prov;
      else if (on.market && S.marketOf[a] !== S.marketOf[b]) col = pal.market;
      else if (on.district && S.districtOf[a] !== S.districtOf[b]) col = pal.district;
      if (col) M._regionEdgeCol[j] = [col[0] / 255, col[1] / 255, col[2] / 255];
    }
    M._edgeOther = other;
    M._edgeOtherFor = M._lineColAttr;
    paintLineFog();
    /* ⛔ v157.86：这里原有「几何建好后补建边界线」—— 边界已退役。
       改为补一次**已探索提亮**（首次进场时 fog 版本可能还没变过）。 */
    try { paintGlobeExplore(); } catch (ePG) { }
  }
  M.paintRegionEdges = paintRegionEdges;
  /* ============================================================
   * v156.71 世界生成 · 分层自检（老板「步骤性建立世界生成顺序…自检这个过程」）
   * ------------------------------------------------------------
   * 为什么放在这里、而不是外部工具里：
   *   地形/地块/省市区大量状态是**闭包私有**（genSettlements、globe、_vdirs）。
   *   外部探针只能隔着一层猜，实测就出现过"数据都对、返回值却拿不到"的情况。
   *   自检与生成同源，才能读到真实产物 —— 这是分层自检能成立的前提。
   *
   * 分层与不变量（每层都必须**有下限**，禁止 0===0 式通过）：
   *   L1 星球   seed 确定性、不同 seed 可区分
   *   L2 地形   格数、陆地占比 5~92%、高度有起伏、无 NaN
   *   L3 地块   每格有 type、邻接对称
   *   L4 渲染   网格与数据同源（_worldSeed == seed3）
   *   L5 几何   线框贴地（边中点相对真实地形 p90 ≤ 1.5 单位）
   *   L6 行政   省/市/区数量、陆地 100% 有归属、区不跨市、市不跨省
   *
   * 返回 { seed, ok, fails[], metrics{} }；调用方（工具/快测）只负责收集。
   * ============================================================ */
  M.selfCheck = function (seedIn) {
    var out = { seed: seedIn, fails: [], metrics: {} };
    var fail = function (k, msg) { out.fails.push(k + ': ' + msg); };
    var SP = GAME.sphere;
    if (!SP) { fail('L0/入口', '没有 GAME.sphere'); out.ok = false; return out; }

    /* ---- L2 地形 ---- */
    var cells = SP.cells || [];
    out.metrics.cells = cells.length;
    if (!(cells.length >= 10000)) fail('L2地形/格数', '只有 ' + cells.length + ' 格（下限 10000）');

    var step = Math.max(1, Math.floor(cells.length / 2500));
    var land = 0, sampled = 0, eMin = 1e9, eMax = -1e9, nan = 0;
    for (var i = 0; i < cells.length; i += step) {
      var c = cells[i]; if (!c) continue;
      var e = SP.sphElev(SP.V[i]);
      if (!isFinite(e)) { nan++; continue; }
      if (e < eMin) eMin = e;
      if (e > eMax) eMax = e;
      if (e >= 0) land++;
      sampled++;
    }
    if (sampled < 200) fail('L2地形/采样', '有效采样只有 ' + sampled + '（下限 200）');
    var landPct = sampled ? land / sampled * 100 : 0;
    out.metrics.landPct = +landPct.toFixed(1);
    out.metrics.elev = [+eMin.toFixed(2), +eMax.toFixed(2)];
    if (nan) fail('L2地形/NaN', nan + ' 个点高度非有限');
    if (sampled >= 200 && (landPct < 5 || landPct > 92)) fail('L2地形/海陆比', landPct.toFixed(1) + '%');
    if (eMax - eMin < 0.05) fail('L2地形/起伏', '高差仅 ' + (eMax - eMin).toFixed(3));

    /* ---- L3 地块 ---- */
    var noType = 0;
    for (var t = 0; t < cells.length; t += step * 3) { if (!cells[t] || !cells[t].type) noType++; }
    if (noType) fail('L3地块/类型', noType + ' 个格没有 type');
    var adj = SP.adj || [], asym = 0, chk = 0;
    for (var a = 0; a < adj.length && chk < 300; a += Math.max(1, Math.floor(adj.length / 300))) {
      var nb = adj[a] || []; if (!nb.length) continue;
      for (var q = 0; q < nb.length; q++) {
        var back = adj[nb[q]] || [];
        if (back.indexOf(a) < 0) asym++;
      }
      chk++;
    }
    if (asym) fail('L3地块/邻接', asym + ' 条单向邻接');

    /* ---- L4 渲染同源 ---- */
    var sameSrc = (M._worldSeed === (SP.seed3 ? SP.seed3() : null));
    out.metrics.sameSrc = sameSrc;
    if (!sameSrc) fail('L4渲染/不同源', '网格 seed=' + M._worldSeed + '，数据 seed=' + (SP.seed3 ? SP.seed3() : '?'));

    /* ---- L5 几何贴地 ---- */
    var gl = M._globe, THREE = window.THREE;
    if (sameSrc && gl && SP.upos && THREE) {
      try {
        gl.updateMatrixWorld(true);
        var oldSide = gl.material.side;
        gl.material.side = THREE.DoubleSide; gl.material.needsUpdate = true;
        var rc = new THREE.Raycaster(), O = new THREE.Vector3(0, 0, 0);
        var up = SP.upos, segN = up.length / 6, devs = [];
        var st2 = Math.max(1, Math.floor(segN / 120));
        for (var s2 = 0; s2 < segN; s2 += st2) {
          var o2 = s2 * 6;
          var A = new THREE.Vector3(up[o2], up[o2 + 1], up[o2 + 2]);
          var B = new THREE.Vector3(up[o2 + 3], up[o2 + 4], up[o2 + 5]);
          var mid = new THREE.Vector3().addVectors(A, B).multiplyScalar(0.5);
          rc.set(O, mid.clone().normalize()); rc.far = 2000;
          var hit = rc.intersectObject(gl, false);
          if (hit.length) devs.push(mid.length() - hit[0].distance);
        }
        gl.material.side = oldSide; gl.material.needsUpdate = true;
        devs.sort(function (x, y) { return x - y; });
        if (devs.length < 20) fail('L5几何/采样', '只拿到 ' + devs.length + ' 个交点（下限 20）');
        else {
          var p90 = devs[Math.floor(devs.length * 0.9)];
          out.metrics.lineP90 = +p90.toFixed(3);
          if (p90 > 1.5) fail('L5几何/线框悬空', 'p90 ' + p90.toFixed(2) + ' 单位');
        }
      } catch (eG) { fail('L5几何/异常', eG.message); }
    } else if (sameSrc) {
      fail('L5几何/入口', '缺 _globe 或 upos');
    }

    /* ---- L6 省市区 ---- */
    var S = null;
    try { S = genSettlements(); } catch (eS) { fail('L6行政/异常', eS.message); }
    if (S) {
      var uniq = function (arr) {
        if (!arr) return -1;
        var seen = {}, n = 0;
        for (var k = 0; k < arr.length; k++) { var v = arr[k]; if (v < 0) continue; if (!seen[v]) { seen[v] = 1; n++; } }
        return n;
      };
      var pN = uniq(S.provOf), mN = uniq(S.marketOf), dN = uniq(S.districtOf);
      out.metrics.prov = pN; out.metrics.market = mN; out.metrics.district = dN;
      if (out.metrics.cells !== (S.provOf ? S.provOf.length : -1))
        fail('L6行政/尺寸', 'provOf 长度 ' + (S.provOf ? S.provOf.length : '-') + ' ≠ 格数 ' + out.metrics.cells);
      if (!(pN >= 1)) fail('L6行政/省数', pN + ' 个省（下限 1）');
      if (!(mN >= 1)) fail('L6行政/市数', mN + ' 个市（下限 1）');
      if (!(dN >= 1)) fail('L6行政/区数', dN + ' 个区（下限 1）');

      /* 陆地必须 100% 有省归属（海面按最近省心并入，属设计） */
      var miss = 0, landN = 0;
      for (var z = 0; z < cells.length; z += step) {
        var cc = cells[z]; if (!cc) continue;
        if (cc.type === 'lake') continue;
        if (SP.sphElev(SP.V[z]) < 0) continue;
        landN++;
        if (S.provOf[z] < 0) miss++;
      }
      out.metrics.landCells = landN;
      out.metrics.unassigned = miss;
      if (landN >= 100 && miss > 0) fail('L6行政/未分配', miss + '/' + landN + ' 个陆地格无省');

      /* 嵌套：区不跨市、市不跨省 */
      var d2m = {}, m2p = {}, viol = 0;
      for (var y = 0; y < S.districtOf.length; y++) {
        var dI = S.districtOf[y]; if (dI < 0) continue;
        var mI = S.marketOf[y], pI = S.provOf[y];
        if (d2m[dI] == null) d2m[dI] = mI; else if (d2m[dI] !== mI) viol++;
        if (m2p[mI] == null) m2p[mI] = pI; else if (m2p[mI] !== pI) viol++;
      }
      if (viol) fail('L6行政/层级交叉', viol + ' 处');
    } else {
      fail('L6行政/入口', 'genSettlements 无返回');
    }

    /* ---- L7 细节分级（grid fade）----
       老板问「高空要不要模糊地面细节」。这里把判定钉成断言：
       贴地必须看得清格、轨道高度必须一格都别画。
       ⚠️ 校验必须带**下限**（不能只比大小）：全 0 / NaN 也能"单调递减"，
       那种情况下测试全绿但线框彻底消失 —— 平凡解陷阱。 */
    if (typeof M.cellPxAt !== 'function') {
      fail('L7分级/入口', '缺 M.cellPxAt');
    } else {
      var dNear = R + 30, dFar = M.ZOOM_MAX || R * 50;
      var pNear = M.cellPxAt(dNear, 800), pFar = M.cellPxAt(dFar, 800);
      out.metrics.cellPxNear = +pNear.toFixed(2);
      out.metrics.cellPxFar = +pFar.toFixed(2);
      if (!(isFinite(pNear) && pNear > 0)) fail('L7分级/非有限', '贴地每格 ' + pNear + 'px（须为有限正数）');
      if (!(isFinite(pFar) && pFar > 0)) fail('L7分级/非有限', '轨道每格 ' + pFar + 'px（须为有限正数）');
      if (pNear <= 3.0) fail('L7分级/贴地不可见', '每格仅 ' + pNear.toFixed(2) + 'px（应 > 3）');
      if (pFar >= 0.9) fail('L7分级/高空未隐藏', '每格 ' + pFar.toFixed(2) + 'px（应 < 0.9）');
      /* 单调：跨越 4 个数量级距离都必须递减，不能在中途反弹 */
      var prev = Infinity, mono = true;
      for (var dd = 1; dd <= 8; dd++) {
        var v = M.cellPxAt(dNear * Math.pow(dFar / dNear, dd / 8), 800);
        if (!isFinite(v) || v > prev) mono = false;
        prev = v;
      }
      if (!mono) fail('L7分级/非单调', '距离增大时每格像素出现反弹');
    }

    out.ok = out.fails.length === 0;
    return out;
  };

  /* 该格是否被迷雾遮住（未探明）。标记/标签/点击都用这一把尺子。 */
  function fogHides(ci) {
    return !!(GAME.fog && GAME.fog.get(ci) === 0);
  }

  /* ============================================================
   * 球面聚落层级：1 旧都（全球）→ 12 行省 → 36 市 → 240 区
   *   自然划分（球面 k-means）· 按面积分配（州下市数 ∝ 州面积、市下区数 ∝ 市面积）。
   * ============================================================ */
  function dot3(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function sphereKmeans(dirs, k, iters) {
    k = Math.min(k, dirs.length); if (k <= 0) return [];
    var cent = [];
    for (var i = 0; i < k; i++) cent.push(dirs[Math.floor((i + 0.5) / k * dirs.length)]);
    for (var it = 0; it < (iters || 8); it++) {
      var sums = [], cnt = [];
      for (var j = 0; j < k; j++) { sums.push([0, 0, 0]); cnt.push(0); }
      for (var d = 0; d < dirs.length; d++) {
        var best = 0, bd = -2, D = dirs[d];
        for (var j2 = 0; j2 < k; j2++) { var dt = dot3(D, cent[j2]); if (dt > bd) { bd = dt; best = j2; } }
        sums[best][0] += D[0]; sums[best][1] += D[1]; sums[best][2] += D[2]; cnt[best]++;
      }
      for (var j3 = 0; j3 < k; j3++) { var s = sums[j3], L = Math.hypot(s[0], s[1], s[2]) || 1; cent[j3] = [s[0] / L, s[1] / L, s[2] / L]; }
    }
    return cent;
  }
  /* 域扭曲：用一个**平滑噪声**微调方向（相邻格扭曲相近 → 边界平滑蜿蜒，不逐格乱跳）*/
  function warpDir(dir, salt) {
    var F = 3.5, A = 0.45;
    return [dir[0] + (n3(dir[0] * F, dir[1] * F, dir[2] * F, salt) - 0.5) * A,
      dir[1] + (n3(dir[0] * F + 7.7, dir[1] * F + 3.1, dir[2] * F + 5.5, salt + 11) - 0.5) * A,
      dir[2] + (n3(dir[0] * F + 2.3, dir[1] * F + 9.9, dir[2] * F + 1.7, salt + 22) - 0.5) * A];
  }
  function nearestCentNoisy(dir, cent, salt) {
    var wd = warpDir(dir, salt), best = 0, bd = -9;
    for (var j = 0; j < cent.length; j++) { var dt = dot3(wd, cent[j]); if (dt > bd) { bd = dt; best = j; } }
    return best;
  }
  /* 层级聚落：**嵌套分区**（省→市在其省内分 → 区在其市内分），成员数组保证不重叠、边界连续。*/
  /* 废土风地名池（前缀×后缀，组合足够多 → 48市+139区 不撞名）*/
  var WAS_PRE = '灰烬 锈铁 焦土 残垣 断壁 死寂 荒漠 骸骨 血砂 断岭 哑雷 幽谷 裂隙 熔炉 钢渣 尘沙 寒霜 暗礁 枯枝 腐沼 孤崖 湮墟 碎穹 蚀岸 烬渡 砾城 塌方 荒冢 蚀骨 噬风 焦关 铁砧 血锈 哑钟 残炉 险滩 流沙'.split(' ');
  var WAS_SUF = '堡 垒 坞 镇 驿 哨 坑 场 关 陉 坡 陲 墟 垠 岬 望 台 仓 栈 洼 隘'.split(' ');
  function genSettlements() {
    if (M._settle && M._settleSeed === seed3()) return M._settle;
    var nv = (M._vdirs || []).length, idxs = [], dirs = [];
    /* v155b（顺次划定）：行政区的"陆地"口径必须与**地形**一致（e >= 0），
       不能再用 0.05 这个旧门槛 —— 否则海岸那一圈"地形是海、行政区却算陆地"。 */
    var landOfTerr = function (i) {
      var c = (GAME.sphere && GAME.sphere.cells) ? GAME.sphere.cells[i] : null;
      if (c && c.type) return c.type !== 'lake';
      return sphElev(M._vdirs[i]) >= 0;
    };
    for (var i = 0; i < nv; i++) if (M._vdirs[i] && landOfTerr(i)) { idxs.push(i); dirs.push(M._vdirs[i]); }   /* 只分陆地 */
    var empty = { old: [0, 1, 0], provCent: [], marketCent: [], districtCent: [],
      provOf: new Int16Array(0), marketOf: new Int16Array(0), districtOf: new Int16Array(0), table: { old: null, prov: [], market: [], district: [] } };
    if (!dirs.length) return empty;
    var seed = seed3();
    function rh(a, b) { var h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x9e3779b1); h = Math.imul(h ^ (h >>> 15), 0x2545f491); h ^= h >>> 13; return (h >>> 8) / 16777216; }
    /* v90.99（老板）：**每颗星球独立的省市区** —— 省名走废土名池（seed 决定，各星不重样）。
       旧口径 `PROV_NAMES = DATA.START_STATES` 是**全仓一份**的常量 → 所有星球行省重名（老板验收发现）。
       母星保留其「出生区」体系（STATE_SPECIALTY 等，按计划地块读 `stateOfCity`），与本 3D 行政层无关。 */
    var ni = 0, _nameUsed = {};
    var _n0 = (seed >>> 0) % WAS_PRE.length;             /* v90.99：起始前缀随 seed → 各星球名字不重样 */
    function genName() {                                  /* 废土名 · 前后缀快速轮换（自然混合）· 唯一 */
      var ln = WAS_PRE.length * WAS_SUF.length;
      for (var tries = 0; tries < ln; tries++) {
        var n = WAS_PRE[(_n0 + ni * 7) % WAS_PRE.length] + WAS_SUF[(ni * 13) % WAS_SUF.length];
        ni++;
        if (!_nameUsed[n]) { _nameUsed[n] = 1; return n; }
      }
      return '废邑' + (ni++);
    }
    /* 加权就近：权重越大 → 该区面积越大（面积 ∝ 权重）· 域扭曲 → 边界平滑 */
    function weightedNearest(dir, cent, wts, salt) {
      var wd = warpDir(dir, salt), best = 0, bs = 1e9;
      for (var j = 0; j < cent.length; j++) {
        var d = 1 - dot3(wd, cent[j]) + 0.02;
        var s = d / wts[j];
        if (s < bs) { bs = s; best = j; }
      }
      return best;
    }
    /* ============================================================
     * v91.44（老板）：「行省/市/区的**首府/首市/首区**竟然不在该辖区内」——
     *   根因：中心点取的是 kmeans **质心方向**，而行政区是**非凸连通块**，
     *   质心常落在辖区外（甚至落进别的区）→ `nearestCell(质心)` 取到的格子不在本区。
     * 修：`groupCenterDir(cent, members)` = 取**该组成员方向求平均 → 再取离平均最近的成员格**，
     *   保证返回的**一定落在组内**（成员本身）。省/市/区三级中心统一走它。
     * ============================================================ */
    function groupCenterDir(cent, members) {
      if (!members || !members.length) return { dir: cent, ci: -1 };
      var sx = 0, sy = 0, sz = 0;
      for (var gi = 0; gi < members.length; gi++) { var gd = M._vdirs[members[gi]]; if (!gd) continue; sx += gd[0]; sy += gd[1]; sz += gd[2]; }
      var gl = Math.hypot(sx, sy, sz) || 1, gc = [sx / gl, sy / gl, sz / gl];
      var best = null, bci = -1, bd = -2;
      for (var gj = 0; gj < members.length; gj++) { var dd = M._vdirs[members[gj]]; if (!dd) continue; var dt = dd[0] * gc[0] + dd[1] * gc[1] + dd[2] * gc[2]; if (dt > bd) { bd = dt; best = dd; bci = members[gj]; } }
      return { dir: best || cent, ci: bci };
    }
    /* v90.99（老板）：**省/市/区数量随星球陆地面积缩放** —— 老家（~45% 陆地）为 1.0 基准，
       小星球省更少、大星球省更多（不必与老家一致）。再按「每省 2~6 市、每市 2~4 区」配面积。 */
    var landFrac = dirs.length / Math.max(1, nv);
    var scale = landFrac / 0.45;
    var nProv = Math.max(3, Math.min(18, Math.round(scale * 12)));
    nProv = Math.min(nProv, dirs.length);                 /* 省数不得超过陆地格数 */
    if (nProv < 1) return empty;
    var MC = []; for (var q0 = 0; q0 < nProv; q0++) MC.push(2);
    var targetM = Math.max(nProv * 2, Math.min(nProv * 6, Math.round(scale * 48)));
    var pool = targetM - nProv * 2;
    for (var jj = 0; pool > 0; jj++) { var ix = Math.floor(rh(100 + jj, seed) * nProv); if (MC[ix] < 6) { MC[ix]++; pool--; } }
    var DC = [], PD = [];
    for (var pp = 0; pp < nProv; pp++) { var arr = [], tot = 0; for (var qq = 0; qq < MC[pp]; qq++) { var dv = 2 + Math.floor(rh((pp * 97 + qq) * 13 + 5, seed) * 3); arr.push(dv); tot += dv; } DC.push(arr); PD.push(tot); }
    /* 顶点邻接（供连通性修复）*/
    var adj = new Array(nv);
    for (var ai = 0; ai < nv; ai++) adj[ai] = [];
    var fAdj = M._icoF || [];
    for (var af = 0; af < fAdj.length; af++) {
      var TF = fAdj[af];
      adj[TF[0]].push(TF[1], TF[2]); adj[TF[1]].push(TF[0], TF[2]); adj[TF[2]].push(TF[0], TF[1]);
    }
    /* 连通性修复：把每级的**孤岛碎片**并进相邻最大区（保证每省/市/区**相邻连续**）。
       parent = 上级归属数组（市/区修复时只在**同一父区**内合并，不破坏辖地嵌套）。*/
    function repairConn(mem, land, parent) {
      var groups = {};
      for (var li = 0; li < land.length; li++) { var g = mem[land[li]]; if (g < 0) continue; (groups[g] = groups[g] || []).push(land[li]); }
      for (var gk in groups) {
        var gid = +gk, members = groups[gk], seen = {}, comps = [];
        for (var mi = 0; mi < members.length; mi++) {
          var ci = members[mi]; if (seen[ci]) continue;
          var stack = [ci], comp = []; seen[ci] = 1;
          while (stack.length) { var c = stack.pop(); comp.push(c); var anb = adj[c]; for (var k = 0; k < anb.length; k++) { var nb = anb[k]; if (!seen[nb] && mem[nb] === gid && (!parent || parent[nb] === parent[c])) { seen[nb] = 1; stack.push(nb); } } }
          comps.push(comp);
        }
        if (comps.length <= 1) continue;
        comps.sort(function (a, b) { return b.length - a.length; });
        for (var kk = 1; kk < comps.length; kk++) {
          var isl = comps[kk], cnt = {}, bg = -1, bc = 0;
          for (var ii = 0; ii < isl.length; ii++) { var an2 = adj[isl[ii]]; for (var q = 0; q < an2.length; q++) { var n2 = an2[q]; if (mem[n2] !== gid && mem[n2] >= 0 && (!parent || parent[n2] === parent[isl[ii]])) { cnt[mem[n2]] = (cnt[mem[n2]] || 0) + 1; } } }
          for (var g2 in cnt) if (cnt[g2] > bc) { bc = cnt[g2]; bg = +g2; }
          for (var i3 = 0; i3 < isl.length; i3++) mem[isl[i3]] = bg;
        }
      }
    }
    /* v90.99：省数 = nProv（随星球陆地面积缩放，见上）—— 互相接壤、覆盖全陆 · 省面积 ∝ 省总区数 PD */
    var provCent = sphereKmeans(dirs, nProv, 10);
    var provOf = new Int16Array(nv).fill(-1), provMembers = [];
    for (var js = 0; js < provCent.length; js++) provMembers.push([]);
    /* v90.58（老板「海面也应该有行政划分，归入行省管理范围」）：
       行省归属**覆盖全球**（陆 + 海）—— 海面按**最近省心**并入行省；省界因此延伸到海面。
       市/区仍只划在陆地（下方按 provMembers=陆地成员 分市）。 */
    for (var dj = 0; dj < nv; dj++) { var _vd = M._vdirs[dj]; if (!_vd) continue; provOf[dj] = weightedNearest(_vd, provCent, PD, 4100 + seed); }
    repairConn(provOf, idxs);                                  /* 省 connectivity（只修陆地；海面 Voronoi 本就连通） */
    for (var d2 = 0; d2 < idxs.length; d2++) if (provOf[idxs[d2]] >= 0) provMembers[provOf[idxs[d2]]].push(idxs[d2]);
    var marketCent = [], marketOf = new Int16Array(nv).fill(-1), districtCent = [], districtOf = new Int16Array(nv).fill(-1);
    var table = { old: null, prov: [], market: [], district: [] };
    var lc = [0, 0, 0], ln = 0;
    for (var i2 = 0; i2 < dirs.length; i2++) if (sphElev(dirs[i2]) > 0.4) { lc[0] += dirs[i2][0]; lc[1] += dirs[i2][1]; lc[2] += dirs[i2][2]; ln++; }
    if (ln) { var L = Math.hypot(lc[0], lc[1], lc[2]) || 1; lc = [lc[0] / L, lc[1] / L, lc[2] / L]; } else lc = dirs[0];
    table.old = null;   /* v90.59（老板「怎么有 2 个灰烬城」）：旧都是 **NPC 名城 灰烬城**（NPC_CITIES.cap），
                           行政层不再另造一个同名「灰烬城」中心（原 addAdm('old') 位置由质心算出、与 NPC 城错位 → 重名两款）。 */
    /* 各省分市（市数 = MC[p]）；**市面积 ∝ 该市区数 DC[p][q]** · 市在本省内（连通修复限同省）*/
    for (var p = 0; p < provCent.length; p++) {
      var pm = provMembers[p]; if (!pm.length) continue;
      var pNode = { name: genName(), cent: provCent[p], markets: [] };   /* v90.99：省名走废土名池（各星唯一） */
      var mn = Math.max(1, Math.min(MC[p], pm.length));
      var pmd = pm.map(function (ci) { return M._vdirs[ci]; });
      var mc = sphereKmeans(pmd, mn, 6), mdc = DC[p].slice(0, mn);
      var mBase = marketCent.length;
      for (var t = 0; t < pm.length; t++) { var ci2 = pm[t], a2 = weightedNearest(M._vdirs[ci2], mc, mdc, 7300 + seed); marketOf[ci2] = mBase + a2; }
      repairConn(marketOf, pm, provOf);                        /* 市 connectivity（限同省）*/
      var mm = [];
      for (var q2 = 0; q2 < mn; q2++) mm.push([]);
      for (var t2b = 0; t2b < pm.length; t2b++) { var ci2b = pm[t2b], a2b = marketOf[ci2b] - mBase; if (a2b >= 0 && a2b < mn) mm[a2b].push(ci2b); else { /* 越界兜底：并入最近 */ mm[Math.max(0, Math.min(mn - 1, a2b))].push(ci2b); marketOf[ci2b] = mBase + Math.max(0, Math.min(mn - 1, a2b)); } }
      for (var q3 = 0; q3 < mn; q3++) {
        var mIdx = marketCent.length; marketCent.push(mc[q3]);
        var mmb = mm[q3] || [], mNode = { name: genName(), cent: mc[q3], prov: p, districts: [] };
        var dn = Math.max(1, Math.min(mdc[q3], mmb.length || 1));
        if (mmb.length) {
          var mmd = mmb.map(function (ci) { return M._vdirs[ci]; });
          var dc = sphereKmeans(mmd, dn, 5), dBase = districtCent.length;
          for (var t3 = 0; t3 < mmb.length; t3++) districtOf[mmb[t3]] = dBase + nearestCentNoisy(M._vdirs[mmb[t3]], dc, 9500 + seed);
          repairConn(districtOf, mmb, marketOf);               /* 区 connectivity（限同市）*/
          for (var q4 = 0; q4 < dc.length; q4++) { districtCent.push(dc[q4]); mNode.districts.push(districtCent.length - 1); table.district.push({ name: genName(), cent: dc[q4], market: mIdx }); }
        }
        pNode.markets.push(table.market.length); table.market.push(mNode);
      }
      table.prov.push(pNode);
    }
    /* v91.44：**行政中心一律落回本辖区**（kmeans 质心可能落在辖区外/别区）——
       用最终归属数组反推每级成员，把中心改成"组内离组质心最近的格"，并**记下该格的 ci**。
       中心格 = 组内成员本身 → 一定落在本辖区；且 `_ci` 直供落点，免 `nearestCell` 再反查
       （反查在边界上可能落到邻格 → 少数市/区"中心跑到邻区"的残留）。 */
    (function () {
      var _pM = [], _mM = [], _dM = [];
      for (var z = 0; z < provCent.length; z++) _pM.push([]);
      for (var z2 = 0; z2 < marketCent.length; z2++) _mM.push([]);
      for (var z3 = 0; z3 < districtCent.length; z3++) _dM.push([]);
      for (var ci = 0; ci < nv; ci++) {
        if (provOf[ci] >= 0 && _pM[provOf[ci]]) _pM[provOf[ci]].push(ci);
        if (marketOf[ci] >= 0 && _mM[marketOf[ci]]) _mM[marketOf[ci]].push(ci);
        if (districtOf[ci] >= 0 && _dM[districtOf[ci]]) _dM[districtOf[ci]].push(ci);
      }
      for (var pi = 0; pi < provCent.length; pi++) { var g1 = groupCenterDir(provCent[pi], _pM[pi]); provCent[pi] = g1.dir; if (table.prov[pi]) table.prov[pi].cent = g1.dir; }
      for (var mi = 0; mi < marketCent.length; mi++) { var g2 = groupCenterDir(marketCent[mi], _mM[mi]); marketCent[mi] = g2.dir; if (table.market[mi]) table.market[mi].cent = g2.dir; }
      for (var di = 0; di < districtCent.length; di++) { var g3 = groupCenterDir(districtCent[di], _dM[di]); districtCent[di] = g3.dir; if (table.district[di]) table.district[di].cent = g3.dir; }
    })();
    M.adminTable = table;
    /* 行政中心**城对象**（旧都/省府/市府/区）—— 占据地块、可点弹出征界面 */
    /* v157f（老板：「省市区名城初始等级上限，不随被玩家占领而改变，首府20级，
       占了不能变成12级」）——
       这里原来另有一套 `EGT = {old:22, prov:18, market:14, district:9}`，
       与名城的档位表 `NPC_TIER_LV = {capital:24, zhou:20, jun:16, county:12}` **并存**。
       两套值一旦同时存在于同一座城上就是 bug 温床：上限按档位算（20），
       而 `city.level` 字段是 EGT（18），谁读字段谁就看到另一个数。
       现在**只有一套**：等级一律取档位表，EGT 退役。 */
    var admCities = [];
    function tierOf(lv) { return lv === 'old' ? 'capital' : lv === 'prov' ? 'zhou' : lv === 'market' ? 'jun' : 'county'; }
    /* v91.44：落点 ci = **在最终归属数组里属于本辖区 idx、且方向离该中心最近的格** ——
       无论如何都能保证"中心格 ∈ 本辖区"（省/市/区同一把尺）。 */
    function cellInGroup(arr, idx, cent) {
      var best = -1, bd = -2;
      for (var k = 0; k < nv; k++) {
        if (arr[k] !== idx) continue;
        var d = M._vdirs[k]; if (!d) continue;
        var dt = d[0] * cent[0] + d[1] * cent[1] + d[2] * cent[2];
        if (dt > bd) { bd = dt; best = k; }
      }
      return best;
    }
    function addAdm(lv, name, cent, idx, hintArr) {
      var ci = (hintArr ? cellInGroup(hintArr, idx, cent) : -1);
      if (ci < 0) ci = nearestCell(cent);
      if (ci < 0) return;
      var cell = _tileCells[ci]; if (!cell) return;
      var tier = tierOf(lv);
      /* ⚠️ 本文件没有 `DATA` 这个符号（用 GAME.DATA）—— 写成 DATA.xxx 会抛
         ReferenceError，被外层 try 吞掉 → 253 座行政城全部消失且无报错。 */
      var _D = GAME.DATA || {};
      var lvl = ((_D.NPC_TIER_LV || {})[tier]) || _D.MAX_BLEVEL || 12;   /* 唯一起源：档位表 */

      var c = { id: 'adm_' + lv + '_' + idx, name: name, x: cell.x, y: cell.y, ci: ci,
        type: tier, owner: 'npc', level: lvl, tierCap: lvl,
        /* tierCap = **档位等级上限**，独立于 level 字段存一份：
           占领后玩家侧的各种加成/闸门怎么变，这个数都不该跟着变。 */
        admLevel: lv, admIndex: idx, _cent: cent };
      c.garrison = GAME.genGarrison ? GAME.genGarrison(c) : {};   /* 旧设定：按城档守军 */
      c.maxArmy = c.garrison;
      admCities.push(c);
    }
    /* v90.59（老板「怎么有 2 个灰烬城」）：旧都 = **NPC 名城 灰烬城**（NPC_CITIES.cap）——
       行政层不再另造同名「灰烬城」中心（原 addAdm('old') 按质心算出、与 NPC 城错位 → 重名两款）。 */
    var pa;
    for (pa = 0; pa < provCent.length; pa++) {
      var pv2 = table.prov[pa]; if (!pv2) continue;
      addAdm('prov', pv2.name + '府', pv2.cent, pa, provOf);
      pv2.markets.forEach(function (mi) { var m = table.market[mi]; addAdm('market', m.name, m.cent, mi, marketOf); });
      pv2.markets.forEach(function (mi) { table.market[mi].districts.forEach(function (di) { var d = table.district[di]; addAdm('district', d.name, d.cent, di, districtOf); }); });
    }
    M.admCities = admCities;
    M._settle = { old: lc, oldName: '灰烬城', provCent: provCent, marketCent: marketCent, districtCent: districtCent,
      provOf: provOf, marketOf: marketOf, districtOf: districtOf, table: table, admCities: admCities };
    M._settleSeed = seed;
    return M._settle;
  }

  /* ---- 区域 **边界线**：只画"两侧地块属于不同区"的共享六边形边（对偶边 = 干净连续单线）
     parent/target 给定 → 只画**该父区内**的子级边界（选省时只画本省内的市界）。---- */
  function regionLineSegs(mem, parent, target) {
    var F = M._icoF, cent = M._cent;
    if (!F || !cent) return [];
    function cp(f) { var d = cent[f], r = R + Math.max(0, sphElev(d)) * HSC + 2.2; return [d[0] * r, d[1] * r, d[2] * r]; }
    var emap = {}, seg = [];
    for (var f = 0; f < F.length; f++) {
      var T = F[f];
      for (var e = 0; e < 3; e++) {
        var i = T[e], j = T[(e + 1) % 3], key = i < j ? i + '_' + j : j + '_' + i;
        if (emap[key] === undefined) { emap[key] = f; continue; }
        if (mem[i] < 0 || mem[j] < 0) continue;           /* 海/无分区 → 不画 */
        if (mem[i] === mem[j]) continue;                 /* 同区 → 非边界 */
        if (parent && (parent[i] !== target || parent[j] !== target)) continue;   /* 限父区内部 */
        var a = cp(emap[key]), b = cp(f);                /* 共享边两侧两面的对偶点 = 六边形边 */
        seg.push(a[0], a[1], a[2], b[0], b[1], b[2]);
      }
    }
    return seg;
  }
  function buildRegions() {
    if (M._regions) { scene.remove(M._regions); M._regions = null; }
    if (!M._vdirs || !M._icoF) return;
    var lv = M.regionLevel == null ? 3 : M.regionLevel;   /* 分级显示：1=仅省界 2=+市 3=+区（逐步生成）*/
    var S = genSettlements();
    var grp = new THREE.Group();
    /* v154（老板：「除了地块有六边形边，不允许其他有边，现在有重影 ——
       省市区的边应该重描地块的边，而不是重新画一条」）
       —— 不再另外画一层线（那层线用的是另一套顶点，和大六边形错位 = 重影）。
       改成：**把地块自己的边**（与六边形边同一条）按归属上色 ——
         · 省界 = 亮蓝、市界 = 品红、区界 = 深绿，逐层覆盖；
         · 只改那块线框的顶点色，不新增任何几何 → 永远与六边形边重合。 */
    M.regionPalette = { prov: [80, 140, 255], market: [255, 90, 200], district: [40, 150, 70] };
    M._regionOn = { prov: true, market: lv >= 2, district: lv >= 3 };
    /* 画线交给 paintRegionEdges（在 buildTiles 之后、对 ume 顶点色动手） */
    try { paintRegionEdges(); } catch (eRG) { /* 边界着色失败不挡地图 */ }
    M._regions = grp; scene.add(grp);
  }

  /* 据点(黄) / 城市(红) / 己方城(蓝) —— 各自地块的抬升点位（中心小六边）。*/
  /* 聚落层级柱子尺寸：旧都最大 → 省府 → 市 → 区 逐渐缩小 */
  function buildMarkers() {
    if (M._markers) { scene.remove(M._markers); M._markers = null; }
    if (M._labels) { scene.remove(M._labels); M._labels = null; }
    if (!_tileCells || !_tileCells.length || !M._vdirs) return;
    var S = genSettlements(); if (!S) return;
    /* v90.97（双球面）：据点按**地图星球**的球面/种子/分片算（未必 = 当前城所在星球）。 */
    var mctx = GAME.map._pctx(GAME.mapPlanetOf ? GAME.mapPlanetOf().id : null);
    var mark = {};                                          /* cellIndex → [r,g,b]（平涂地块）*/
    /* 地块**属性索引**：每格 = 野地 / 城市 / 据点（明确区分）*/
    var cellKind = {}, cellRef = {};
    /* ═══ v156.18（老板：「城市或据点整成一个 3D 模型，废土风格」）═══
       城镇模型的数据源就在这里顺手攒一份 —— `buildTowns()` 直接吃 `M._settles`，
       不再自己去扫一遍地图（两处各算一遍，迟早出现"色块在这、模型在那"的错位）。
       每条 = { ci, kind, lv }；lv 用来决定城镇规模（等级越高越大）。 */
    var settles = M._settles = { own: [], npc: [], adm: [], fort: [] };
    for (var vi0 = 0; vi0 < M._vdirs.length; vi0++) if (M._vdirs[vi0] && S.provOf[vi0] >= 0) { cellKind[vi0] = 'wild'; }   /* 默认：陆地块 = 野地 */
    /* 据点 = 黄 */
    for (var fi = 0; fi < _tileCells.length; fi++) { var fc = _tileCells[fi]; if (fc && GAME.map.fortAt(fc.ci, mctx)) { mark[fi] = [226, 202, 64]; cellKind[fi] = 'fort';
      var _ffo = GAME.map.fortAt(fc.ci, mctx);
      settles.fort.push({ ci: fi, lv: (_ffo && (_ffo.lv || _ffo.level)) || 1 }); } }
    /* v90.70：实体 → 六边格索引。带 .ci 直用（球系唯一身份）；否则按 (x,y) 现算（旧档/未标注）。 */
    function ciOfRef(ref) {
      if (!ref) return -1;
      if (ref.ci != null && ref.ci >= 0 && SP.cells && SP.cells[ref.ci]) return ref.ci;
      if (ref.x == null || ref.y == null) return -1;
      return nearestCell(dirOfCell(ref.x, ref.y));
    }
    /* NPC 名城 = 红
       v91.09（老板「新星球名城没有守兵」根因）：marker 的 cellRef 直接传 **DATA.NPC_CITIES 原始模板**
       （无 `garrison` 字段）→ 弹出征/攻打时 `npcCity.garrison` 为空（**0 守军、免战可占**）。
       2D 路径走 `s.map.cities`（buildNpcCities 产、**带守军**）故无此问题 —— 根因是 3D 走了原始模板。
       守军按城 id 派生（`genGarrison` 与星球无关）→ 缺则现算，一次补齐（幂等）。 */
    /* ═══ v139（老板「城随地形走」）：**这里必须读迁移后的名单** ═══
       原写法读 `DATA.NPC_CITIES`（原始常量表，x/y 是旧 2D 年代的坐标）。
       v139 把城按地形重选址之后，原始表就是**过期快照**：
         · 红标记仍画在旧位置（实测 13 座名城里 6 座的旧位置是湖）；
         · 点中它拿到的 cellRef 也是原始模板（x/y 错、ci 错）→ 出征目标错位。
       改读 `state.map.cities` —— buildNpcCities 产、**已迁移、带守军与 water 标志**；
       原始表仅在「还没 buildNpcCities」时兜底（避免开局一瞬没标记）。 */
    var _npcList = (((GAME.state || {}).map || {}).cities) || [];
    if (!_npcList.length) _npcList = (GAME.DATA.NPC_CITIES || []);
    _npcList.forEach(function (c) {
      if (c.lon == null || c.lat == null) { var d = dirOfCell(c.x, c.y); c.lon = (-Math.atan2(d[2], d[0]) * 180 / Math.PI + 360) % 360; c.lat = Math.asin(Math.max(-1, Math.min(1, d[1]))) * 180 / Math.PI; }
      if (!c.garrison && GAME.genGarrison) { c.garrison = GAME.genGarrison(c); c.maxArmy = c.garrison; }
      var ci = ciOfRef(c); if (ci >= 0) { mark[ci] = [220, 70, 60]; cellKind[ci] = 'npc'; cellRef[ci] = c;
        settles.npc.push({ ci: ci, lv: c.lv || c.level || 3 }); }
    });
    /* 行政中心城 = 紫色（按球面质心方向取格）
       ═══ v156.24（老板「占领省市区首府」）═══
       已被我方占据的行政中心**不再画成紫色**：
       否则同一格会同时出现"己方城的蓝标记"和"行政城的紫模型"（两座模型叠在一起），
       玩家看到的是"我打下了省府，可地图上它还是敌方的样子"。
       判据与下面的 own 分支同源（都读 mapSliceOf().cities），不另立一套。 */
    var _ownAdmKey = {};
    ((GAME.mapSliceOf() || {}).cities || []).forEach(function (c) {
      if (c && c.admLevel && c.admIndex != null) _ownAdmKey[c.admLevel + '|' + c.admIndex] = 1;
    });
    (M.admCities || []).forEach(function (c) {
      if (_ownAdmKey[c.admLevel + '|' + c.admIndex]) return;    /* 已占 → 交给 own 分支画 */
      var ci = (c.ci != null && c.ci >= 0) ? c.ci : nearestCell(c._cent); if (ci >= 0) { mark[ci] = [180, 120, 210]; cellKind[ci] = 'adm'; cellRef[ci] = c;
        settles.adm.push({ ci: ci, lv: c.lv || 4 }); } });
    /* 己方城 = 蓝：落在其**球面六边格索引 ci**（球系唯一身份，免 (x,y) 往返）
       v90.97（双球面）：读**地图星球分片**的城（未必 = 当前城所在星球）。 */
    M._ownCells = {};
    ((GAME.mapSliceOf() || {}).cities || []).forEach(function (c) {
      var ci = ciOfRef(c);
      var dir = (ci >= 0 && SP.cells[ci]) ? SP.cells[ci].dir : dirOfCell(c.x, c.y);
      c.lon = (-Math.atan2(dir[2], dir[0]) * 180 / Math.PI + 360) % 360;
      c.lat = Math.asin(Math.max(-1, Math.min(1, dir[1]))) * 180 / Math.PI;
      if (ci < 0) return;
      mark[ci] = [80, 150, 230]; cellKind[ci] = 'own'; cellRef[ci] = c; M._ownCells[ci] = c;
      settles.own.push({ ci: ci, lv: c.lv || c.level || 1 });
    });
    /* v92：**未探明的格子一律不出标记**。
       只把地形画暗却照样显示每座城/每块野地，迷雾就只是"地图变暗"，
       玩家仍然一眼看尽 —— 那不是未知，是滤镜。
       己方城豁免（自家地盘必然已点亮，兜底防"自家城凭空消失"）。 */
    Object.keys(mark).forEach(function (k) {
      if (cellKind[k] === 'own') return;
      if (fogHides(+k)) { delete mark[k]; delete cellKind[k]; delete cellRef[k]; }
    });
    /* ============================================================
     * v152（实测截图抓到）：**前传开局旁边冒出几块粉/红六边形** ——
     * 那是名城/adm 城的标记面，按"雾里不出标记"的规矩**本该被删掉**，
     * 但它们是在 fogHides 判定**之后**才写进 mark 的（顺序反了）：
     *   · 行政中心城（紫）、名城（红）在 749~767 行就写好了；
     *   · 迷雾过滤在 772 行跑 —— 表面上看没问题……
     * 真正的漏洞是 `fogHides()` 只认**渲染球面**（GAME.sphere），而这两批标记
     * 写的是 `ciOfRef(c)` 在**地图球面**上的格号 —— 两球格号不同 → 判不出"在雾里"。
     * 口径：标记面上的**非己方**格子，统一按"该格是否已探明"再滤一遍（用 ci 直查）。
     * ============================================================ */
    try {
      /* ⛔ v157.85：这里原有 v152d 的「前传里把非己方城市色块删掉」分支 ——
         前传整段退役后不存在"独行者"阶段，城市/行政区色块按正常规则（探明与否）显示。 */
      Object.keys(mark).forEach(function (k) {
        var _k = +k;
        if (cellKind[_k] === 'own' || cellKind[_k] === 'lord') return;
        var _f = (GAME.fog && GAME.fog.get) ? GAME.fog.get(_k) : 2;
        if (_f === 0) { delete mark[_k]; delete cellKind[_k]; delete cellRef[_k]; }
      });
    } catch (eF152) { /* 过滤失败不挡地图 */ }
    /* ⛔ v157.85：v132 的「前传里把君主那一格涂成金色」整段删除（前传退役）。 */
    /* ⛔ v157.72（老板 2026-11-16「去除那些任务型地块标色并退役任务」）：
       v151「雾里有动静的格子自己发光」整条退役 —— 曾在君主视野 ≤10 环内把
       「有荒野事、且已探明」的格子涂成暗金色，让地图自己当任务板。
       ⚠️ 荒野行动内核（`GAME.jianghuActsAt`）**未动**：它是"这格能不能做事"的唯一判据口，
          退役的是「地图上的任务点提示」这一层。 */
    M.cellKind = cellKind; M.cellRef = cellRef;
    /* 平涂：每格六边形填色（贴地形 · 微抬）*/
    var pos = [], col = [], idx = [], base = 0;
    for (var ci2 in mark) {
      var c = _tileCells[ci2]; if (!c || !c.rim) continue;
      var rim = c.rim, mm = rim.length, P = c.pos, up = null, cL = Math.hypot(P[0], P[1], P[2]) || 1; up = [P[0] / cL, P[1] / cL, P[2] / cL];
      var rgb2 = mark[ci2], lift = 0.4;
      pos.push(P[0] + up[0] * lift, P[1] + up[1] * lift, P[2] + up[2] * lift); col.push(rgb2[0] / 255, rgb2[1] / 255, rgb2[2] / 255);
      var start = base, apex = base;
      for (var j = 0; j < mm; j++) { var p = rim[j], L = Math.hypot(p[0], p[1], p[2]) || 1; pos.push(p[0] + p[0] / L * lift, p[1] + p[1] / L * lift, p[2] + p[2] / L * lift); col.push(rgb2[0] / 255, rgb2[1] / 255, rgb2[2] / 255); }
      for (var t = 0; t < mm; t++) idx.push(apex, apex + 1 + t, apex + 1 + (t + 1) % mm);
      base = apex + 1 + mm;
    }
    if (pos.length) {
      var geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      geo.setIndex(idx);
      M._markers = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
      scene.add(M._markers);
    }
    /* 名城：**指示线 + 悬浮名称**（在球外悬浮）*/
    var grp = new THREE.Group();
    var lp = [];
    function floatName(dir, text, colHex) {
      /* ⛔ v157.85：前传「只浮脚下那个名字」的过滤已删 —— 现在一律按迷雾决定是否浮名。 */
      /* v92：未探明格**不浮名**。否则雾里还飘着"灰烬城 / 某某府"，
         等于把整张地图的行省结构白送 —— 迷雾就形同虚设了。
         ⚠️ 必须用 **SP**（= GAME.mapSphere）反查，不能用 GAME.sphere：
         双球面下逻辑球面可能还没 build（nv=0，nearestCell 恒返回 -1）→ 过滤静默失效，
         未探明区照样飘城名（实测截图确认）。 */
      if (GAME.fog && dir && SP.nearestCell) {
        var _fci = SP.nearestCell(dir);
        if (_fci >= 0 && GAME.fog.get(_fci) === 0) return;
      }
      var r = R + Math.max(0, sphElev(dir)) * HSC;
      var g0 = [dir[0] * r, dir[1] * r, dir[2] * r];                 /* 地面点 */
      var g1 = [dir[0] * (r + 46), dir[1] * (r + 46), dir[2] * (r + 46)];   /* 悬浮点 */
      lp.push(g0[0], g0[1], g0[2], g1[0], g1[1], g1[2]);
      var spr = nameSprite(text, colHex || '#ffffff');
      spr.position.set(g1[0], g1[1], g1[2]);
      grp.add(spr);
    }
    /* v90.70：名称引线也走 ci（= 标记所在格），免 (x,y) 往返；无 ci 的旧档回退 dirOfCell。 */
    function dirOfRef(ref) {
      var ci = ciOfRef(ref);
      return (ci >= 0 && SP.cells[ci]) ? SP.cells[ci].dir : dirOfCell(ref.x, ref.y);
    }
    /* v91.36（老板「有名称的名城被占领后，同时冒出 2 个名称标签」）——
       被占名城**不再画原（金）标签**，只留「本城」的蓝标签（下方 own 循环画），
       避免同名双标签叠在一起。判据：本星球分片里已拥有的城，其 `origId` = 该名城的 id。 */
    var _ownOrig = {};
    (((GAME.mapSliceOf && GAME.mapSliceOf()) || {}).cities || []).forEach(function (c) { if (c && c.origId) _ownOrig[c.origId] = 1; });
    /* v139：同上 —— 金名也必须跟迁移后的坐标走，否则湖面上会漂着一串没有对应物的城名。 */
    _npcList.forEach(function (c) { if (_ownOrig[c.id]) return; if (c.type === 'capital' || c.type === 'zhou') floatName(dirOfRef(c), c.name || '', '#ffd76a'); });
    var ol = M.admCities || [];
    ol.forEach(function (c) { if (c.admLevel === 'old' || c.admLevel === 'prov') floatName(c._cent, c.name, c.admLevel === 'old' ? '#ffd76a' : '#cfe6ff'); });
    /* v90.57（老板）：**己方城市**也引出名称（像名城一样）—— 亮蓝＝己方色。
       v90.97（双球面）：名称取**地图星球分片**的城。 */
    /* v139（老板：「水中据点」）：浮动城市在名字后面挂一个「水上」，
       颜色也换成偏青 —— 一眼能看出"这座城是浮着的"，而不是漏渲染。 */
    /* ⚠️ v139 实测采到：这段第一版挂在 `mapSliceOf().cities` 上，
       而那个列表只有**玩家自己的城**（`sliceOf` → `by(s.cities)`）——
       水中据点是 NPC 城，在 `s.map.cities` 里，所以「· 水上」标签一条都没画出来（截图确认水面上空白）。
       现在：自己的城照旧蓝色；NPC 城里的浮动城单独上青色 + 「· 水上」。 */
    (((GAME.mapSliceOf && GAME.mapSliceOf()) || {}).cities || []).forEach(function (c) {
      floatName(dirOfCell(c.x, c.y), c.name || '城', '#8fd4ff');
    });
    _npcList.forEach(function (c) {
      if (!c.water) return;
      floatName(dirOfCell(c.x, c.y), (c.name || '城') + ' · 水上', '#6fd7e8');
    });
    /* ⛔ v157.85：前传的「▲ 你」头顶标签已删（前传退役，不再有"君主人偶"）。 */
    if (lp.length) { var lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); grp.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x0b0f14, transparent: true, opacity: 0.92, depthWrite: false }))); }
    M._labels = grp; scene.add(grp);
  }
  /* v91.12（老板 16）：**出征弧形箭头** —— 城市1 → 目标，地图上画一道**导弹打击曲线**。
     数据 = 当前地图星球的 `s.marches`（在途行军）：出发城(cityId) → 目标(tx,ty)。
     弧线走球面：起点/终点方向球面插值（slerp）并**沿法线外拱**（越高越像弹道）。
     淡金线 + 悬浮箭头头（Sprite）；随行军增减/抵达而重建（版本键 _arVer）。 */
  /* ============================================================
   * v156.18（老板：「城市或据点整成一个 3D 模型，用废土风格的城市或城镇模型」）
   * buildTowns() —— 整格色块 → **立体的废土城镇 / 前哨**
   * ------------------------------------------------------------
   * 口径（沿项目一贯做法）：
   *   · **纯程序化几何**：零外链、零贴图（同 makeFigure / makeProp / makeTree）；
   *   · 两套模板：`city` 城墙 + 6 角楼 + 主楼 + 棚屋 + 水塔 + 烟囱 + 废料堆；
   *     `fort` 围墙 + 瞭望塔 + 一间棚屋 + 碎料（据点有 1106 个，模板必须便宜）；
   *   · **InstancedMesh**：一个模板一次 draw call，四类归属（己方城 / 名城 / 行政 / 据点）
   *     各一个实例化网格，颜色靠 `instanceColor` 乘上去 —— 不是"一城一个 Group"（那是上万次 draw call）；
   *   · 规模随等级：城市 1 级 ≈ 0.7 格宽，每级 +6%，封顶 ~1.2 格；据点固定 ~0.35 格；
   *   · 雾里不画（与地块标记同一口径：没探明就不该看见城镇）；
   *   · `M.townsEnabled === false` 可一键关掉（低配兜底）。
   * 朝向：+Y 对齐格子法线，再按 ci 派生稳定转角（同一座城每次重建朝向一致，不会"转圈"）。
   * ============================================================ */
  /* 城镇尺寸 = f(kind, lv, 格宽) —— **纯函数**，故意不碰 THREE：
     jsdom 里建不出几何，但"多大、随等级怎么长、有没有封顶"这段口径必须能测（smoke §584）。 */
  function _townScaleOf(kind, lv, cellW) {
    var l = Math.max(1, Math.min(12, (lv | 0) || 1));
    return (kind === 'fort') ? (cellW * 0.18) : (cellW * 0.30 * (1 + 0.05 * (l - 1)));
  }
  var _townGeoCache = {};
  function _townRnd(i) {                     /* 稳定伪随机：同一 ci 每次一样 */
    var x = ((i | 0) * 2654435761) >>> 0;
    x ^= x >>> 15; x = (x * 2246822519) >>> 0; x ^= x >>> 13;
    return ((x >>> 0) % 100000) / 100000;
  }
  var _TOWN_C = {                            /* 废土调色（灰烬 / 锈 / 钢 / 骨白 / 灯）
                                                  ⚠️ 基准色比"写实废土"整体提亮 ~1.3×：
                                                  城镇在地图上是**小尺度远景**，暗色一压就成黑疙瘩。 */
    ash: [0.78, 0.75, 0.68], rust: [0.74, 0.45, 0.29], rustD: [0.52, 0.34, 0.22],
    steel: [0.58, 0.62, 0.66], wood: [0.55, 0.46, 0.34], bone: [0.90, 0.86, 0.74],
    glow: [1.00, 0.86, 0.45], dark: [0.30, 0.30, 0.32], sand: [0.80, 0.73, 0.58]
  };
  /* 把若干"几何 + 变换"合并成一个 BufferGeometry（带顶点色）。
     three r160 的 UMD **不带 BufferGeometryUtils**（那是 addon）→ 这里手写最小版合并。 */
  function _townMerge(parts) {
    var pos = [], nor = [], col = [], idx = [];
    var v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3();
    parts.forEach(function (p) {
      var g = p.geo, m = p.m, c = p.c || _TOWN_C.ash;
      var pa = g.attributes.position, na = g.attributes.normal, ia = g.index;
      nm.getNormalMatrix(m);
      var base = pos.length / 3;
      for (var i = 0; i < pa.count; i++) {
        v.fromBufferAttribute(pa, i).applyMatrix4(m);
        pos.push(v.x, v.y, v.z);
        var ny = 1, nx = 0;
        if (na) {
          n.fromBufferAttribute(na, i).applyMatrix3(nm).normalize();
          nor.push(n.x, n.y, n.z);
          ny = n.y; nx = n.x;
        } else { nor.push(0, 1, 0); }
        /* ⚠️ v156.18：**明暗直接烘进顶点色**，材质用 unlit（MeshBasicMaterial）。
           为什么不用 Lambert：地表是 MeshBasic（v154 口径：写入即所见），
           城镇若吃场景光照，转到背光面就整片变纯黑剪影（实测截图就是一团黑）。
           这里按面法线做假光照：顶面最亮、侧面压暗、并按 x 方向再分一点左右明暗，
           不依赖灯，转到哪儿都读得出体块。 */
        var shade = 0.74 + 0.32 * Math.max(0, ny) - 0.10 * Math.max(0, -nx);
        col.push(Math.min(1, c[0] * shade), Math.min(1, c[1] * shade), Math.min(1, c[2] * shade));
      }
      if (ia) { for (var k = 0; k < ia.count; k++) idx.push(base + ia.getX(k)); }
      else { for (var k2 = 0; k2 < pa.count; k2++) idx.push(base + k2); }
      g.dispose();
    });
    var out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    out.setIndex(idx);
    out.computeBoundingSphere();
    return out;
  }
  function _townM(x, y, z, ry, sx, sy, sz) {
    var m = new THREE.Matrix4();
    var q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry || 0);
    m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx || 1, sy || 1, sz || 1));
    return m;
  }
  /* ============================================================
   * 城市模板（本地单位，跨度约 3.2；调用方按格宽缩放）
   * ------------------------------------------------------------
   * v156.18 第二版：**按轮廓建模，不按细节建模**。
   *   第一版做了墙段/烟囱/废料等 30 多个零件，实机截图一看全糊成"散落木条"——
   *   地图上一座城只有 ~0.6 格宽，细杆在这个尺度就是噪点。
   * 第二版换成**粗体块**：抬起的六边形台基（一眼看出"这里是一块地"）
   *   + 实心六边柱环墙（比 6 段方块连贯）+ 主楼（最高）+ 2 副楼 + 3 角楼 + 水塔。
   *   零件从 34 个降到 ~12 个，面数反而更少，剪影却清楚了。
   * ============================================================ */
  function _townGeoCity() {
    var P = [];
    var box = function (w, h, d, x, y, z, ry, c) {
      P.push({ geo: new THREE.BoxGeometry(w, h, d), m: _townM(x, y, z, ry), c: c });
    };
    var cyl = function (rt, rb, h, x, y, z, seg, c) {
      P.push({ geo: new THREE.CylinderGeometry(rt, rb, h, seg), m: _townM(x, y + h / 2, z), c: c });
    };
    var cone = function (r, h, x, y, z, seg, c) {
      P.push({ geo: new THREE.ConeGeometry(r, h, seg), m: _townM(x, y + h / 2, z), c: c });
    };
    /* ① 台基：六边形矮台（城镇从地表"抬起来"，一眼分辨"这一格有东西"） */
    cyl(1.58, 1.66, 0.20, 0, 0, 0, 6, _TOWN_C.dark);   /* 深色底盘：与地形拉对比，城镇才跳得出来 */
    /* ② 环墙：**空心**六边柱（openEnded=true）。
       ⚠️ 第一版用实心 CylinderGeometry：它自带顶盖 → 俯视时顶盖把整座城盖成一个
       大六边形色块，城内什么都看不见（截图当场抓到）。openEnded 之后才是一圈墙。 */
    /* 城墙用**深锈色 + 更厚更高**：它是"废土城镇"的身份标识，
       浅色薄墙在远景里直接消失（第三版实测），深色一圈才看得出"这里被围起来了"。 */
    P.push({ geo: new THREE.CylinderGeometry(1.50, 1.66, 0.96, 6, 1, true),
      m: _townM(0, 0.20 + 0.48, 0), c: _TOWN_C.rustD });
    /* 墙头一圈浅色压顶（给轮廓一条高光线，俯视也认得出墙） */
    P.push({ geo: new THREE.CylinderGeometry(1.53, 1.55, 0.09, 6, 1, true),
      m: _townM(0, 1.20, 0), c: _TOWN_C.bone });
    /* ③ 城门：前墙上一块深色门洞 */
    box(0.44, 0.36, 0.16, 0, 0.34, 1.44, 0, _TOWN_C.dark);
    /* ④ 主楼：全城最高，坡屋顶 + 两扇亮窗 */
    box(1.00, 1.90, 1.00, 0, 1.15, 0, 0.18, _TOWN_C.bone);
    cone(0.86, 0.66, 0, 2.10, 0, 4, _TOWN_C.rust);
    box(0.18, 0.16, 0.08, 0.24, 1.24, 0.50, 0.18, _TOWN_C.glow);
    box(0.18, 0.16, 0.08, -0.22, 0.80, 0.50, 0.18, _TOWN_C.glow);
    /* ⑤ 两座副楼（高度不同 → 有高低错落的天际线） */
    box(0.58, 0.96, 0.58, -0.66, 0.64, 0.34, 0.5, _TOWN_C.ash);
    cone(0.48, 0.30, -0.66, 1.12, 0.34, 4, _TOWN_C.rustD);
    box(0.52, 0.74, 0.52, 0.62, 0.53, -0.52, 1.1, _TOWN_C.rustD);
    /* ⑥ 三座角楼（只放三个：全放会变成"一圈细柱子"的噪点） */
    for (var t = 0; t < 3; t++) {
      var ta = t * Math.PI * 2 / 3 + 0.4;
      var tx = Math.cos(ta) * 1.30, tz = Math.sin(ta) * 1.30;
      cyl(0.32, 0.36, 1.42, tx, 0.20, tz, 6, _TOWN_C.bone);
      cone(0.44, 0.38, tx, 1.62, tz, 6, _TOWN_C.rust);
      box(0.15, 0.12, 0.15, tx, 1.20, tz, 0, _TOWN_C.glow);    /* 塔灯 */
    }
    /* ⑦ 水塔：废土城镇的招牌剪影（做粗一点才看得见） */
    cyl(0.17, 0.21, 1.16, -1.06, 0.16, -0.72, 6, _TOWN_C.steel);
    P.push({ geo: new THREE.SphereGeometry(0.27, 7, 5), m: _townM(-1.06, 1.44, -0.72), c: _TOWN_C.rust });
    return _townMerge(P);
  }
  /* ---- 据点模板（便宜版：台基 + 3 段粗墙 + 瞭望塔 + 一间棚屋，约 80 面）---- */
  function _townGeoFort() {
    var P = [];
    var box = function (w, h, d, x, y, z, ry, c) {
      P.push({ geo: new THREE.BoxGeometry(w, h, d), m: _townM(x, y, z, ry), c: c });
    };
    /* 台基 + 三面粗墙（围出半圈，留一口子当"还没有门"的前哨） */
    P.push({ geo: new THREE.CylinderGeometry(1.05, 1.10, 0.14, 6), m: _townM(0, 0.07, 0), c: _TOWN_C.sand });
    /* 台基顶盖用**开口**圆柱做一圈矮护栏时要注意：这里保留实心底板（据点需要"地"） */
    for (var i = 0; i < 3; i++) {
      var a = i * Math.PI * 2 / 3;
      box(1.34, 0.46, 0.24, Math.cos(a) * 0.92, 0.37, Math.sin(a) * 0.92, -a, _TOWN_C.ash);
    }
    /* 瞭望塔（据点唯一的高点）+ 塔灯 */
    P.push({ geo: new THREE.CylinderGeometry(0.24, 0.30, 1.06, 6), m: _townM(0.26, 0.67, -0.26), c: _TOWN_C.ash });
    P.push({ geo: new THREE.ConeGeometry(0.36, 0.34, 6), m: _townM(0.26, 1.37, -0.26), c: _TOWN_C.rust });
    box(0.15, 0.11, 0.15, 0.26, 1.06, -0.26, 0, _TOWN_C.glow);
    /* 一间棚屋 + 一个油桶（够认出"有人驻"就行） */
    box(0.58, 0.44, 0.50, -0.40, 0.34, 0.30, 0.6, _TOWN_C.rustD);
    P.push({ geo: new THREE.CylinderGeometry(0.16, 0.16, 0.34, 6), m: _townM(-0.78, 0.30, -0.34), c: _TOWN_C.steel });
    return _townMerge(P);
  }
  /* ============================================================
   * 球面坐标系 —— **唯一口径**（v2026-11-01 老板：「地图上城堡方向错乱，
   *   确定一下坐标体系，底部垂直于与球心的连线」）
   * ------------------------------------------------------------
   * 【世界系】原点 = 球心；+Y = 北极；经度 0° = +X；**东 = −Z**
   *   （icoSpheres 末尾翻 z 做经度镜像的结果，见 sphere.js:418 —— 镜像后
   *    「北极朝上」视角下东才落在屏幕右侧。）
   *
   * 【格局部系（右手）】+X = 东、+Y = 径向（朝天）、+Z = 南。
   *   → 推论：**3D 资产必须按「基座在 y=0、正面朝 +Z（南）」建模**，
   *     摆上去后基座平面自动 ⟂ 半径，脚/底座正好踩在地表。
   *
   * 【两个踩过的坑，写死在这里当规矩】
   *   ① 对齐法线后若要"绕自身竖轴转身"，轴必须是**局部 (0,1,0)**：
   *      正确 = q_align × R((0,1,0), θ)（右乘，先自转再对齐）；
   *      错误 = q_align × R(**n**, θ)（绕世界法线右乘）——
   *      这会把物体自己的上轴先转离法线，再被 q_align 拉平 → 随 θ 歪 0~90°。
   *      **v156.19 的"城堡方向错乱"就是这个错**：实测两座城偏离径向 18.6° / 142°。
   *   ② 平移与旋转必须**同源**：都用同一个 dir，否则位置在 A 格、姿态按 B 格。
   * ============================================================ */

  function buildTowns() {
    /* 重建：只摘掉实例化网格并释放**材质**；几何是 `_townGeoCache` 里共享的，
       在这里 dispose 会让下次重建拿到空几何（一次就白屏）。 */
    if (M._towns) {
      M._towns.forEach(function (o) {
        scene.remove(o);
        if (o.material && o.material.dispose) o.material.dispose();
        if (o.dispose) o.dispose();
      });
    }
    M._towns = [];
    if (M.townsEnabled === false) return;
    if (!_tileCells || !_tileCells.length || !M._settles) return;
    var S = M._settles;
    var cellW = Math.sqrt(4 * Math.PI * R * R / Math.max(1, _tileCells.filter(Boolean).length)) || 5;
    /* 四类归属 → 一个实例化网格各一份（颜色靠 instanceColor 乘，不是四套几何） */
    var GROUPS = [
      { key: 'own', kind: 'city', tint: [0.96, 1.04, 1.16] },   /* 己方：极淡冷调（归属主要看底下六边形色块） */
      { key: 'npc', kind: 'city', tint: [1.16, 0.94, 0.90] },   /* 名城：淡锈红 */
      { key: 'adm', kind: 'city', tint: [1.06, 0.94, 1.14] },   /* 行政：淡紫 */
      { key: 'fort', kind: 'fort', tint: [1.14, 1.06, 0.88] }    /* 据点：淡土黄 */
    ];
    var nn = new THREE.Vector3(), q = new THREE.Quaternion();
    var m4 = new THREE.Matrix4(), pp = new THREE.Vector3(), ss = new THREE.Vector3();
    var col = new THREE.Color();
    /* v158.72（老板「海中城市底座自动突出岛屿地块」）：水里的城不能"泡在水下"，
       给它垫一座小岛 —— 顶面抬到水位之上，侧面往水下延伸，一眼看出是岛城。 */
    var _isles = [];
    var _wTopH = (M.WATERLEVEL == null ? 0.038 : M.WATERLEVEL) * HSC;
    GROUPS.forEach(function (G) {
      var list = (S[G.key] || []).filter(function (e) {
        return e && e.ci >= 0 && e.ci < _tileCells.length && _tileCells[e.ci] && _tileCells[e.ci].dir
          && !fogHides(e.ci);
      });
      if (!list.length) return;
      var geo = _townGeoCache[G.kind] || (_townGeoCache[G.kind] = (G.kind === 'fort' ? _townGeoFort() : _townGeoCity()));
      /* unlit：明暗已在 _townMerge 里烘进顶点色（同地表口径，转到哪都看得清体块） */
      var mat = new THREE.MeshBasicMaterial({ vertexColors: true });
      var im = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach(function (e, i) {
        var d = _tileCells[e.ci].dir;
        var _eNat72 = Math.max(0, sphElev(d));
        /* 判定：自然地形低于水位 ⇒ 这座城在水里 */
        var _inWater = (_eNat72 * HSC) < (_wTopH - 0.001);
        var rr = R + _eNat72 * HSC + 0.30;
        if (_inWater) rr = R + _wTopH + 0.36;      /* 抬到水面之上，坐在岛顶 */
        nn.set(d[0], d[1], d[2]).normalize();
        /* v156.19 修：**姿态走 surfaceQuat 唯一出口**（基座 ⟂ 半径）。
           转身角绕**局部竖轴** ±30°（确定性微扰，避免一排城像复制粘贴），
           不再是原来那条 `qr.setFromAxisAngle(nn, θ)` —— 它右乘绕世界法线，
           等于先把上轴掰歪再拉平，每座城随机歪 0~90°（本次"方向错乱"根因）。 */
        applyQuad(q, [nn.x, nn.y, nn.z], (_townRnd(e.ci) - 0.5) * 60);
        var lv = Math.max(1, Math.min(12, (e.lv | 0) || 1));
        var sc = _townScaleOf(G.kind, lv, cellW);
        pp.set(d[0] * rr, d[1] * rr, d[2] * rr);
        ss.set(sc, sc, sc);
        m4.compose(pp, q, ss);
        im.setMatrixAt(i, m4);
        col.setRGB(G.tint[0], G.tint[1], G.tint[2]);
        im.setColorAt(i, col);
        if (_inWater) _isles.push({ d: d, rr: rr, sc: sc, ci: (list[i] != null ? list[i] : i) });
      });
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.frustumCulled = false;
      im.renderOrder = 3;
      scene.add(im);
      M._towns.push(im);
    });
    /* ---------- v158.72：海中城市的岛屿底座 ----------
       一个 InstancedMesh 走完（不逐城建 Mesh）：岛上宽下窄的圆台，
       顶面贴住城基（rr − 0.06），往下伸 2.2m —— 正好盖住水面以下那段，
       远看是"城长在岛上"，不会出现"城浮在水面"。 */
    if (_isles.length) {
      /* ============================================================
       * v158.74（老板第 11 条「水面上建筑底座，形状变化一点，目前都是一摊圆形
       *   大饼」）
       * ------------------------------------------------------------
       * 旧版是 `CylinderGeometry(1.0,1.34,1.0,12)` + 等比缩放 —— 12 边形在远处
       * 就是一张正圆饼，几座城连成"海面上几张饼"。
       * 现在三件事让它变成**岛**：
       *   ① 7 边低模 + 上宽下窄（1.0 / 1.62），轮廓有棱角、不是圆；
       *   ② 每座岛绕法线随机转一个角（种子按格号派生，重建不变）；
       *   ③ 长宽不等比（0.78~1.18）+ 高度 1.8~3.2 米 —— 海岸线不是同心圆；
       *   ④ 岩石色三档随机：深褐 / 灰岩 / 砂黄（同一片海里的岛不该同色）。
       * ⚠️ 仍是**一个 InstancedMesh**（不逐城建 Mesh），代价可忽略。
       * ============================================================ */
      var _ig = new THREE.CylinderGeometry(1.0, 1.62, 1.0, 7, 1, false);
      var _im72 = new THREE.InstancedMesh(_ig,
        new THREE.MeshBasicMaterial({ color: 0x8f7f5c }), _isles.length);
      var _ROCK = [[0.56, 0.49, 0.36], [0.50, 0.50, 0.48], [0.66, 0.58, 0.42]];
      for (var _k = 0; _k < _isles.length; _k++) {
        var _o = _isles[_k];
        /* 按格号播种：同一座城每次重建形状一致（否则每次读档岛屿变形） */
        var _sd = ((_o.ci | 0) * 2654435761 + 7717) >>> 0;
        var _rnd = function () { _sd = (_sd * 1664525 + 1013904223) >>> 0; return _sd / 4294967296; };
        var _h = 1.8 + _rnd() * 1.4;
        var _rIsle = Math.max(1.5, cellW * 0.86 * Math.max(0.8, _o.sc)) * (0.86 + _rnd() * 0.34);
        var _sq = 0.78 + _rnd() * 0.40;
        var _rrC = _o.rr - 0.06 - _h * 0.5;
        var _n2 = new THREE.Vector3(_o.d[0], _o.d[1], _o.d[2]).normalize();
        applyQuad(q, [_n2.x, _n2.y, _n2.z], _rnd() * 360);
        pp.set(_n2.x * _rrC, _n2.y * _rrC, _n2.z * _rrC);
        ss.set(_rIsle, _h, _rIsle * _sq);
        m4.compose(pp, q, ss);
        _im72.setMatrixAt(_k, m4);
        var _rc2 = _ROCK[(_o.ci | 0) % _ROCK.length];
        _im72.setColorAt(_k, col.setRGB(_rc2[0], _rc2[1], _rc2[2]));
      }
      _im72.instanceMatrix.needsUpdate = true;
      if (_im72.instanceColor) _im72.instanceColor.needsUpdate = true;
      _im72.frustumCulled = false;
      _im72.renderOrder = 2;      /* 在城体之下：城基压住岛顶的接缝 */
      scene.add(_im72);
      M._towns.push(_im72);
    }
  }

  /* v158.72：城群重建的**公开出口**（水位/归属变了要能重算岛底座）。
     原来只在 markers 版本变化时内部调一次，探针与自检拿不到入口。 */
  M.rebuildTowns = function () { buildTowns(); return (M._towns || []).length; };

  function buildMarchArrows() {
    if (M._arrows) { scene.remove(M._arrows); M._arrows = null; }
    if (!GAME.map || !GAME.map.lonlatOf || !_tileCells || !_tileCells.length) return;
    var sl = (GAME.mapSliceOf && GAME.mapSliceOf()) || {};
    var marches = sl.marches || [];
    var cities = sl.cities || [];
    function cityOf(id) { for (var i = 0; i < cities.length; i++) if (cities[i].id === id) return cities[i]; return null; }
    /* 世界格 → 球面单位方向（走球系坐标唯一出口，与标记同源） */
    function dirAt(x, y) {
      var c = GAME.map.lonlatOf(x, y), d = GAME.map.dirOf(c.lon, c.lat);
      var L = Math.hypot(d[0], d[1], d[2]) || 1; return [d[0] / L, d[1] / L, d[2] / L];
    }
    function slerp(a, b, t) {          /* 球面插值（防跨球弦切穿地表） */
      var dot = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
      var th = Math.acos(dot);
      if (th < 1e-4) return a.slice();
      var s = Math.sin(th), w1 = Math.sin((1 - t) * th) / s, w2 = Math.sin(t * th) / s;
      var v = [a[0] * w1 + b[0] * w2, a[1] * w1 + b[1] * w2, a[2] * w1 + b[2] * w2];
      var L = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / L, v[1] / L, v[2] / L];
    }
    var grp = new THREE.Group(), segs = [], heads = [];
    marches.forEach(function (m) {
      if (!m) return;
      var c0 = cityOf(m.cityId); if (!c0 || m.tx == null || m.ty == null) return;
      var a = dirAt(c0.x, c0.y), b = dirAt(m.tx, m.ty);
      var R0 = (typeof R === 'number' ? R : 300) + 6;
      var N = 26, pts = [];
      for (var i = 0; i <= N; i++) {
        var t = i / N, d = slerp(a, b, t);
        var arc = Math.sin(t * Math.PI) * 0.16;   /* 弹道外拱 */
        var r = R0 * (1 + arc);
        pts.push(new THREE.Vector3(d[0] * r, d[1] * r, d[2] * r));
      }
      /* 用**带状（ribbon）**画弧 —— LineBasicMaterial 的 linewidth 在 WebGL 被忽略（恒 1px），
         单线太细看不见；改三角带（每点沿"侧向"±半宽）→ 明确可见的弹道曲线。 */
      var halfW = R0 * 0.0035;
      var vpos = [], vcol = [], idx = [], A = [0.98, 0.82, 0.32], A2 = [0.72, 0.55, 0.12];
      for (var k = 0; k <= N; k++) {
        var p = pts[k];
        var rad = p.clone().normalize();
        var tan = (k < N ? pts[k + 1].clone().sub(p) : p.clone().sub(pts[k - 1])).normalize();
        var side = new THREE.Vector3().crossVectors(rad, tan).normalize().multiplyScalar(halfW);
        vpos.push(p.x - side.x, p.y - side.y, p.z - side.z, p.x + side.x, p.y + side.y, p.z + side.z);
        vcol.push(A2[0], A2[1], A2[2], A[0], A[1], A[2]);
        if (k < N) { var o = k * 2; idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
      }
      var geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(vpos, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(vcol, 3));
      geo.setIndex(idx);
      grp.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false })));
      /* 箭头头：终点沿切线方向 */
      var tip = pts[N], prev = pts[N - 1];
      var tang = new THREE.Vector3(tip.x - prev.x, tip.y - prev.y, tip.z - prev.z).normalize();
      var spr = arrowHeadSprite();
      spr.position.copy(tip).add(tang.clone().multiplyScalar(R0 * 0.02));
      grp.add(spr);
      heads.push(spr);
      segs.push(geo);
    });
    M._arrows = grp; scene.add(grp);
  }
  function arrowHeadSprite() {
    var SS = 2, w = 20 * SS, h = 26 * SS;
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var g = c.getContext('2d');
    g.beginPath(); g.moveTo(w / 2, 2 * SS); g.lineTo(w - 3 * SS, h - 2 * SS); g.lineTo(w / 2, h - 8 * SS); g.lineTo(3 * SS, h - 2 * SS); g.closePath();
    g.fillStyle = '#ffcf4d'; g.fill();
    g.lineWidth = 2 * SS; g.strokeStyle = 'rgba(10,14,20,.95)'; g.stroke();
    var tx = new THREE.CanvasTexture(c);
    tx.minFilter = THREE.LinearMipmapLinearFilter; tx.generateMipmaps = true;
    if (THREE.SRGBColorSpace) tx.colorSpace = THREE.SRGBColorSpace;
    var spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, transparent: true, depthWrite: false, depthTest: false }));
    spr.userData = { asp: w / h, arrow: true };
    return spr;
  }
  /* 平面格 (x,y) → 球面方向（走 GAME.map 的**球系坐标单一出口**）*/
  function dirOfCell(x, y) {
    var c = GAME.map.lonlatOf(x, y);
    return GAME.map.dirOf(c.lon, c.lat);
  }

  /* v91.05（老板）：「为己方据点、野地在地图上插个小旗子」——
     小旗 Sprite（旗杆 + 三角旗 + 底座），己方**据点=琥珀金 / 野地=绿**。
     屏幕尺寸由 scaleLabels 每帧归一（同名称标签）→ 恒定大小、随缩放不飘。 */
  function flagSprite(colorHex) {
    var SS = 3, w = 22 * SS, h = 30 * SS;
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var g = c.getContext('2d');
    var poleX = 6 * SS;
    /* 旗杆 */
    g.lineCap = 'round';
    g.beginPath(); g.moveTo(poleX, 2 * SS); g.lineTo(poleX, h - 2 * SS);
    g.lineWidth = 3.2 * SS; g.strokeStyle = 'rgba(6,9,13,.95)'; g.stroke();
    g.lineWidth = 1.6 * SS; g.strokeStyle = '#cfd8e2'; g.stroke();
    /* 三角旗（右向） */
    var fw = w - poleX - 3 * SS, fh = 13 * SS;
    g.beginPath(); g.moveTo(poleX, 3 * SS); g.lineTo(poleX + fw, 3 * SS + fh * 0.5); g.lineTo(poleX, 3 * SS + fh); g.closePath();
    g.lineWidth = 2.4 * SS; g.strokeStyle = 'rgba(6,9,13,.95)'; g.stroke();
    g.fillStyle = colorHex; g.fill();
    /* 底座圆点 */
    g.beginPath(); g.arc(poleX, h - 3 * SS, 2.6 * SS, 0, 6.283);
    g.fillStyle = colorHex; g.fill();
    g.lineWidth = 1.5 * SS; g.strokeStyle = 'rgba(6,9,13,.9)'; g.stroke();
    var tx = new THREE.CanvasTexture(c);
    tx.minFilter = THREE.LinearMipmapLinearFilter; tx.generateMipmaps = true;
    if (THREE.SRGBColorSpace) tx.colorSpace = THREE.SRGBColorSpace;
    var spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, transparent: true, depthWrite: false, depthTest: true }));
    spr.userData = { asp: w / h, flag: true };
    return spr;
  }
  /* ============================================================
   * v156（老板：「这些散点完全都没有依据……为什么不把对应的那个格子
   *   就是地块给它整体涂色呢？感觉现在那个点乱飘的」）
   * ------------------------------------------------------------
   * 改前：营地/村社/遗迹/迷雾边缘的"有东西"暗示，全是**悬空小球**
   *       （SphereGeometry 画在格心上方 3~5 单位）—— 既不贴地，也看不出属于哪一格。
   * 现在：统一改成**整格涂色** —— 每个标记就是一整个六边形地块，
   *       用半透明色罩在地表上（与地块同形、随地形、永远对得上格子）。
   * 实现：先收集 `{ ci: [r,g,b] }`，最后一次建一个"每格一个六边形"的网格。
   * ============================================================ */
  function buildCellTint(entries, opacity, order) {
    var n = 0, ci2;
    for (ci2 in entries) n++;
    if (!n) return null;
    var position = [], color = [], index = [];
    for (ci2 in entries) {
      var cell = _tileCells[ci2];
      if (!cell || !cell.pos || !cell.rim || !cell.rim.length) continue;
      var c = entries[ci2];
      var base = position.length / 3;
      var P = cell.pos, L = Math.hypot(P[0], P[1], P[2]) || 1, lift = 0.9;
      position.push(P[0] + P[0] / L * lift, P[1] + P[1] / L * lift, P[2] + P[2] / L * lift);
      color.push(c[0] / 255, c[1] / 255, c[2] / 255);
      var mm = cell.rim.length;
      for (var k = 0; k < mm; k++) {
        var p = cell.rim[k], pl = Math.hypot(p[0], p[1], p[2]) || 1;
        position.push(p[0] + p[0] / pl * lift, p[1] + p[1] / pl * lift, p[2] + p[2] / pl * lift);
        color.push(c[0] / 255, c[1] / 255, c[2] / 255);
      }
      for (k = 0; k < mm; k++) index.push(base, base + 1 + k, base + 1 + ((k + 1) % mm));
    }
    if (!position.length) return null;
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    g.setIndex(index);
    var m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, opacity: opacity == null ? 0.55 : opacity,
      side: THREE.DoubleSide, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6
    }));
    m.renderOrder = order == null ? 19 : order;
    scene.add(m);
    return m;
  }

  /* 己方据点/野地 → 插旗（按**地图星球**；坐标走六边格中心）。*/
  function buildFlags() {
    if (M._flags) { scene.remove(M._flags); M._flags = null; }
    if (!_tileCells || !_tileCells.length) return;
    var sl = (GAME.mapSliceOf && GAME.mapSliceOf()) || {};
    var grp = new THREE.Group();
    /* v156：所有"地标类"标记改成整格涂色（见 buildCellTint 的注释） */
    var _tint = {};
    /* v157.77（老板：「依旧还有很多色块……没有声明这个是什么东西」）：
       `_tint` 只存颜色，**没存"为什么上色"** —— 于是悬停简报只能说"未探明"，
       玩家对着一片褐色/金色/青色块无从判断。这里同一处写入时顺手记下来源，
       悬停与面板都读它（同源，不会出现"颜色和说明不一致"）。
       取值：camp / village / own / memorial（v157.98 trace 退役 · v158.25 ruin 退役）*/
    var _tk = {}, _tkOwn = {};
    /* v157s（老板：「被占领地块，全地块用一个特征色显示，加上小旗子」）——
       旗子**只画了一个 sprite**，地上什么都没有。于是：
         · 玩家看到的"占领"只有一面小旗，点击容错极小；
         · 而 sprite 还抬升了 1.5 米，点它等于点它**背后**那格 → "点了旗子说未占领"。
       现在两件一起补：整格涂色（面积大、点哪儿都对）+ sprite 记住自己的 ci（点旗精确命中）。 */
    var _tintOwn = {};                 /* 占领类涂色，优先级高于营地/村社（末尾合并） */
    function _hex2rgb(h) {
      var v = String(h || '').replace('#', '');
      if (v.length !== 6) return [200, 200, 200];
      return [parseInt(v.substr(0, 2), 16), parseInt(v.substr(2, 2), 16), parseInt(v.substr(4, 2), 16)];
    }
    function place(ref, colorHex, kindW) {
      /* v91.25（球系）：**以 ci 直接落格**（旧法 dirOfCell(x,y) 经 (x,y)→经纬→最近格 往返，
         会落到邻格 → 棋子错位）。缺 ci 的旧档才回退坐标往返。 */
      var ci = (ref && ref.ci != null && ref.ci >= 0) ? ref.ci : ((ref && ref.x != null && ref.y != null) ? nearestCell(dirOfCell(ref.x, ref.y)) : -1);
      var cell = (ci >= 0) ? _tileCells[ci] : null; if (!cell || !cell.pos) return;
      /* ============================================================
       * v157u（老板：「旗子还是原来大小就行，置于地块中间，目前飞起一大片」）
       * ------------------------------------------------------------
       * 两个错：
       *  ① `flagSprite` 用 `userData = { asp: w/h, flag: true }` 记**宽高比**，
       *     而我上一版整条覆盖成 `{ ci, kind }` → `asp` 丢了 →
       *     `scaleLabels` 退回默认 5.3（真值 22/30≈0.73）→ 宽度膨胀 7 倍，
       *     就是"飞起一大片"。**改 userData 必须按字段写，不能整体替换。**
       *  ② 位置抬了 1.5 米、锚点又在图像中心 → 整个旗子悬在半空。
       *     改为**底部锚点 + 0.4 米**：旗杆底落在格面上，看起来是"插在地里"。
       * ============================================================ */
      var P = cell.pos, L = Math.hypot(P[0], P[1], P[2]) || 1, lift = 0.4;
      var spr = flagSprite(colorHex);
      spr.position.set(P[0] + P[0] / L * lift, P[1] + P[1] / L * lift, P[2] + P[2] / L * lift);
      /* 锚点移到图像底部（原 0.5 是中心）：旗杆底对齐格面 */
      spr.center.set(0.5, 0.03);
      /* ⚠️ 只补字段，不要整体替换 —— 会冲掉 asp / flag */
      spr.userData.ci = ci;
      spr.userData.kind = 'flag';
      grp.add(spr);
      /* 整格涂色：跟旗子同一个色，一眼看出"这块地是我的" */
      _tintOwn[ci] = _hex2rgb(colorHex);
      _tkOwn[ci] = kindW || 'own';   /* v157.77：连来源一起记，悬停才能说清是什么 */
    }
    var fo = sl.forts || {};
    /* 己方据点 = **蓝**（原来是琥珀金 #ffcf4d，与"营地·待交涉"的 [255,200,87] 几乎同色，
       玩家分不出"这格是营地还是我的前哨"）。蓝色在本图配色里没有别的用途。 */
    Object.keys(fo).forEach(function (k) { place(fo[k], '#4aa8ff'); });
    (sl.wilds || []).forEach(function (w) { place(w, '#7bd88f'); });      /* 己方野地 = 绿 */
    /* v92：**阵亡地点**留一面暗红的旗 —— 地图上看得见"这一带死过人"。
       不做数字标签（"42 人"）挂在旗上：旗帜是纪念，不是战绩榜。 */
    if (GAME.memorial && GAME.memorial.byPlace) {
      var bp = GAME.memorial.byPlace();
      Object.keys(bp).forEach(function (k) {
        var ci = +k; if (!(ci >= 0)) return;
        var cell0 = _tileCells[ci];
        if (!cell0 || !cell0.pos) return;
        if (GAME.fog && GAME.fog.get(ci) === 0) return;   /* 未探明的地方不显示（否则等于免费探图）*/
        place({ ci: ci }, '#9c3b34', 'memorial');
      });
    }
    /* v156：整格涂色层在**本函数末尾**构建（营地/村社/遗迹都在后面才写入 _tint） */
    /* ⛔ v157.98：「迷雾边缘的动静痕迹」涂色已退役（见 §586q 相关注释）——
       它属于已下线的前传（v92.6 构想 A2），删除后未探明区只剩「干净未探明」一种长相。 */
    /* v92.4：已发现的幸存者营地 —— 金珠（待交涉）/ 绿珠（已招募）/ 暗红珠（已洗劫）。
       只在已探明处显示：探明度掉了（换星球/重置）就不画，不泄露位置。 */
    if (GAME.camp && GAME.camp.found) {
      var _cf = GAME.camp.found();
      Object.keys(_cf).forEach(function (k) {
        var ci = +k, rec = _cf[k];
        var cell0 = _tileCells[ci];
        if (!cell0 || !cell0.pos) return;
        if (GAME.fog && GAME.fog.get(ci) <= 0) return;
        var col = rec && rec.mode === 'recruit' ? [123, 216, 143] : (rec && rec.mode === 'raid' ? [156, 59, 52] : [255, 200, 87]);
        _tint[ci] = col; _tk[ci] = 'camp';
      });
    }
    /* v93.2：**村社** —— 废土上还有别人在活。
       与营地/遗迹不同：它们不需要"发现"动作，探明就看得见（人住在那里是明显的）。
       暖白＝有人 · 亮绿＝你护着 · 暗灰＝空村（他们走了）。 */
    if (GAME.village && GAME.village.list) {
      /* ⚠️ 必须用 listAll：list() 只是哈希候选，**世界自己开垦出来的新村不在里面**
         （v93.5）。用 list() 会出现"行政页说有 25 处，地图上只画 24 处"。 */
      var _vl = (GAME.village.listAll || GAME.village.list)();
      for (var _vi = 0; _vi < _vl.length; _vi++) {
        var _vci = _vl[_vi];
        var _vc = _tileCells[_vci];
        if (!_vc || !_vc.pos) continue;
        if (GAME.fog && GAME.fog.get(_vci) <= 0) continue;
        var _vr = GAME.village.peek(_vci);
        _tint[_vci] = (_vr && _vr.dead) ? [74, 74, 74]
          : ((_vr && _vr.guardAt > 0) ? [155, 227, 106] : [217, 201, 138]);
        _tk[_vci] = 'village';
      }
    }
    /* ⛔ v158.25：遗迹青珠涂色随遗迹系统退役（老板选 A）。 */
    /* v157s：占领类涂色**最后写入** —— 同一格既是营地又是我的前哨时，以"已占领"为准。 */
    var _ownN = 0;
    for (var _ok in _tintOwn) { _tint[_ok] = _tintOwn[_ok]; _tk[_ok] = _tkOwn[_ok] || 'own'; _ownN++; }
    M._tintKind = _tk;   /* v157.77：色块来源表（悬停 / 面板共用，与涂色同源） */
    M._flagOwnCount = _ownN;
    /* v156：整格涂色层放在**末尾**（上面的营地/村社/遗迹才写入 _tint） */
    M._flags = grp; scene.add(grp);
    if (M._cellTint) { scene.remove(M._cellTint); if (M._cellTint.geometry) M._cellTint.geometry.dispose(); M._cellTint = null; }
    M._cellTint = buildCellTint(_tint, 0.55, 19);
  }

  /* 名称标签（画布文字 → 贴图 → Sprite）。
     v90.57（老板）：canvas **按文字裁宽**（长名不挤）；屏幕尺寸由 `scaleLabels()` 每帧按相机距离归一
     → **不随星球缩放变大小**（恒定可读）。
     v90.58（老板）：字号**减半**、**去粗体**；`depthTest:true` 让**星球遮挡背面**的名称（背面城市不再透出来）。 */
  function nameSprite(text, color) {
    /* v90.71（老板）：名称清晰化 —— 画布**超采样 3×**（纹理分辨率 ≫ 屏幕尺寸 → 缩小后锐利）；
       字体换**清晰 CJK 字族**（雅黑/苹方/系统 UI）；仍不加粗（老板："可以不加粗看看"）。 */
    var SS = 3, fs = 15 * SS, pad = 10 * SS, h = 26 * SS;
    var FONT = '"Microsoft YaHei","PingFang SC","Noto Sans SC","Segoe UI",sans-serif';
    var c = document.createElement('canvas');
    var probe = c.getContext('2d');
    probe.font = fs + 'px ' + FONT;
    var tw = Math.max(40 * SS, Math.ceil(probe.measureText(text).width) + pad * 2);
    c.width = tw; c.height = h;
    var g = c.getContext('2d');
    g.font = fs + 'px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 3 * SS; g.lineJoin = 'round';
    g.strokeStyle = 'rgba(10,14,20,.92)'; g.strokeText(text, tw / 2, h / 2);
    g.fillStyle = color || '#ffffff'; g.fillText(text, tw / 2, h / 2);
    var tx = new THREE.CanvasTexture(c);
    tx.minFilter = THREE.LinearMipmapLinearFilter; tx.generateMipmaps = true;
    if (THREE.SRGBColorSpace) tx.colorSpace = THREE.SRGBColorSpace;
    var spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, transparent: true, depthWrite: false, depthTest: true }));
    spr.userData = { asp: tw / h };   /* 宽高比 —— scaleLabels 按屏高定尺寸时用 */
    return spr;
  }
  /* v90.57（老板）：把名称 Sprite 的**屏幕尺寸钉死**（不随星球缩放变大小）——
     世界尺寸 ∝ 相机到标签的距离（透视下 = 恒定屏幕占比）。每帧调用。 */
  function scaleLabels() {
    if (!cam) return;
    var frac = 0.028;                                   /* 标签高 ≈ 屏幕高的 2.8%（v90.58 老板：再小一半） */
    var k = 2 * Math.tan(cam.fov * Math.PI / 360) * frac;
    [M._labels, M._hl, M._flags, M._wonderGrp ? { children: M._wonderBody ? [M._wonderBody] : [] } : null].forEach(function (grp) {
      if (!grp || !grp.children) return;
      grp.children.forEach(function (ch) {
        if (!ch.isSprite) return;
        var d = cam.position.distanceTo(ch.position);
        /* 小旗 ≈ 名称标签同高；箭头头略小（指向终点） */
        var kf = (ch.userData && ch.userData.flag) ? 1.05 : ((ch.userData && ch.userData.arrow) ? 0.9 : 1);
        var hW = k * d * kf;
        ch.scale.set(hW * ((ch.userData && ch.userData.asp) || 5.3), hW, 1);
      });
    });
  }
  /* 某层级中心的球面世界点（贴地形 + 抬升）*/
  function centerWorld(centDir, H) {
    var r = R + Math.max(0, sphElev(centDir)) * HSC + (H || 7);
    return [centDir[0] * r, centDir[1] * r, centDir[2] * r];
  }
  /* ---- 检索高亮：选定 省/市/区 → 该区地块增亮、其余地形调暗；
     并显示**下一级**内部边界 + 首府点 + 名称。---- */
  function buildHighlight() {
    if (M._hl) { scene.remove(M._hl); M._hl = null; }
    /* v90.71：地形高亮在时，星球调暗由它掌管（勿被省市区高亮复位）。 */
    if (M._globeMat && !M._terrainHl) M._globeMat.color.setHex(0xffffff);
    var S = genSettlements(); if (!S) return;
    var sel = M._region; if (!sel) return;
    if (M._globeMat && !M._terrainHl) M._globeMat.color.setHex(0x5a5a5a);       /* 其余地形调暗 */
    var T = S.table, V = M._vdirs, F = M._icoF; if (!V || !F) return;
    var grp = new THREE.Group();
    /* ① 亮层（选中区顶盖）*/
    var mem = sel.level === 'prov' ? S.provOf : sel.level === 'market' ? S.marketOf : S.districtOf;
    var tgt = sel.index;
    var pos = [], idx = [], base = 0, H = 5, cent = M._cent;
    var vor = {};
    for (var f = 0; f < F.length; f++) for (var k = 0; k < 3; k++) { var vv = F[f][k]; (vor[vv] = vor[vv] || []).push(f); }
    function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
    function dt(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
    for (var vs in vor) {
      var vi = +vs; if (mem[vi] !== tgt) continue;
      var n = V[vi], fs = vor[vi]; if (fs.length < 3) continue;
      var up = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
      var tx2 = cross(up, n), tl = Math.hypot(tx2[0], tx2[1], tx2[2]) || 1; tx2 = [tx2[0] / tl, tx2[1] / tl, tx2[2] / tl];
      var ty = cross(n, tx2);
      fs.sort(function (A, B) { var cA = cent[A], cB = cent[B]; return Math.atan2(dt(cA, ty), dt(cA, tx2)) - Math.atan2(dt(cB, ty), dt(cB, tx2)); });
      var rn = R + Math.max(0, sphElev(n)) * HSC, P = [n[0] * rn, n[1] * rn, n[2] * rn];
      var mm = fs.length, start = base;
      for (var j = 0; j < mm; j++) { var p = cent[fs[j]], rr = R + Math.max(0, sphElev(p)) * HSC; pos.push(p[0] * rr, p[1] * rr, p[2] * rr); }
      for (var j2 = 0; j2 < mm; j2++) pos.push(pos[(start + j2) * 3] + n[0] * H, pos[(start + j2) * 3 + 1] + n[1] * H, pos[(start + j2) * 3 + 2] + n[2] * H);
      for (var t = 1; t < mm - 1; t++) idx.push(base + mm, base + mm + t, base + mm + t + 1);
      base += mm * 2;
    }
    if (pos.length) {
      var geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx);
      grp.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffe070, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })));
    }
    /* ② 下一级：边界线 + 首府点 + 名称 */
    function addChildLines(segArr, col, op) {
      if (!segArr.length) return;
      var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(segArr, 3));
      grp.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false })));
    }
    function addCapitalPoint(centDir, col, sz) {
      var P = centerWorld(centDir, 5), g = new THREE.SphereGeometry(sz, 8, 8);
      var m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: col }));
      m.position.set(P[0], P[1], P[2]); grp.add(m);
    }
    function addText(centDir, text) {
      var P = centerWorld(centDir, 12), spr = nameSprite(text); spr.position.set(P[0], P[1], P[2]); grp.add(spr);
    }
    if (sel.level === 'prov') {
      addChildLines(regionLineSegs(S.marketOf, S.provOf, tgt), 0xff40c0, 0.9);   /* 本省内的市界 */
      var pv = T.prov[tgt];
      pv.markets.forEach(function (mi) { var m = T.market[mi]; addCapitalPoint(m.cent, 0xff40c0, 2.2); addText(m.cent, m.name); });
    } else if (sel.level === 'market') {
      addChildLines(regionLineSegs(S.districtOf, S.marketOf, tgt), 0x156a26, 0.9);   /* 本市内的区界 */
      var mk = T.market[tgt];
      mk.districts.forEach(function (di) { var dd = T.district[di]; addCapitalPoint(dd.cent, 0x156a26, 1.8); addText(dd.cent, dd.name); });
    }
    M._hl = grp; scene.add(grp);
  }
  M.setHighlight = function (sel) {                          /* sel: null 或 {level,index} */
    M._region = sel || null;
    if (sel) M.clearBeam();   /* v90.71：选省/市/区 = 其他操作 → 定位线消失 */
    buildHighlight();
    /* 相机**自动转到该区域正面**（该区中心朝向相机）*/
    if (sel) {
      var S = genSettlements(), T = S && S.table, c = null;
      if (T) c = sel.level === 'prov' ? T.prov[sel.index] && T.prov[sel.index].cent
        : sel.level === 'market' ? T.market[sel.index] && T.market[sel.index].cent
          : T.district[sel.index] && T.district[sel.index].cent;
      if (c) {
        var latA = Math.asin(Math.max(-1, Math.min(1, c[1])));
        camO.yaw = Math.atan2(c[0], c[2]);                 /* 水平角 → 首府朝向相机 */
        camO.pitch = Math.max(-1.35, Math.min(1.35, latA));/* 俯角 = 首府纬度 → 首府居中 */
        camO.dist = sel.level === 'district' ? R * 1.8 : sel.level === 'market' ? R * 2.03 : R * 2.3;
        _syncZoom();
        /* v156.47：自动转视角 = 重新对准球心，视线偏移清零 */
        camO.lookYaw = 0; camO.lookPitch = 0;
      }
    }
    if (GAME.ui && GAME.ui.renderMapCanvas) GAME.ui.renderMapCanvas();
  };

  /* v90.66（老板 0a）：**地形高亮**。
     v90.71（老板 6）：改为**选中地形提亮 · 其余区域整体调暗**（类似省/市/区选择效果）——
     把整颗星球材质调暗，再把该地形的地块**亮色满铺**叠上去 → 选中地形是亮块、其余沉下去。 */
  var _TERRAIN_HL_COLOR = {
    lake: 0x4aa6e0, zhaoze: 0x6f8f4a, plain: 0xd8cfa0, caoyuan: 0x9db24a,
    forest: 0x3f8a52, desert: 0xd9b45c, hill: 0x9a8f82,
  };
  function resetGlobeDim() {
    if (!M._globeMat) return;
    M._globeMat.color.setHex(M._region ? 0x5a5a5a : 0xffffff);
  }
  M.setTerrainHighlight = function (type) {                  /* type: 地形 key 或 null/'' = 清除 */
    M._terrainHl = type || null;
    if (M._terrainHl) M.clearBeam();   /* v90.71：选地形 = 其他操作 → 定位线消失 */
    if (M._thl) { scene.remove(M._thl); if (M._thl.geometry) M._thl.geometry.dispose(); M._thl = null; }
    if (!M._terrainHl || !_tileCells || !_tileCells.length) {
      resetGlobeDim();                  /* 清除：星球恢复原亮度（省市区高亮若在则保留其调暗）*/
      if (GAME.ui && GAME.ui.renderMapCanvas) GAME.ui.renderMapCanvas();
      return;
    }
    if (M._globeMat) M._globeMat.color.setHex(0x454545);   /* 其余区域整体调暗 */
    var col = _TERRAIN_HL_COLOR[M._terrainHl] || 0xffffff;
    var pos = [], idx = [], base = 0;
    for (var i = 0; i < _tileCells.length; i++) {
      var c = _tileCells[i];
      if (!c || c.type !== M._terrainHl || !c.rim) continue;
      var rim = c.rim, mm = rim.length, P = c.pos, L = Math.hypot(P[0], P[1], P[2]) || 1;
      var lift = 0.9;                                        /* 微抬，浮在底面之上不 z-fight */
      pos.push(P[0] + P[0] / L * lift, P[1] + P[1] / L * lift, P[2] + P[2] / L * lift);
      var apex = base;
      for (var j = 0; j < mm; j++) { var p = rim[j], l2 = Math.hypot(p[0], p[1], p[2]) || 1; pos.push(p[0] + p[0] / l2 * lift, p[1] + p[1] / l2 * lift, p[2] + p[2] / l2 * lift); }
      for (var t = 0; t < mm; t++) idx.push(apex, apex + 1 + t, apex + 1 + (t + 1) % mm);
      base = apex + 1 + mm;
    }
    if (pos.length) {
      var geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setIndex(idx);
      /* 选中地形满铺亮块（0.92 不透）+ 细描边 → 「亮块 vs 暗底」对比强烈。 */
      M._thl = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false }));
      scene.add(M._thl);
    }
    if (GAME.ui && GAME.ui.renderMapCanvas) GAME.ui.renderMapCanvas();
  };

  /* ============================================================
   * v92.242（老板）：**无支点的自由空间相机**
   * ------------------------------------------------------------
   * 相机永远绕**星球中心**，不再有任何"贴地焦点"当支点 ——
   * 旧版的 focus 支点会黏在前传人物那一格上（前传结束后也不撒手），
   * 而且 dist 的基准在两种模式下不一致（总览从球心算、贴地从格子算）。
   *
   * 现在只有两条约束，正好是老板说的"仅规定一个最大空间"：
   *   · 位置落在半径 1.02R ~ 50R 的球壳里（内界防止钻进星球）；
   *   · 朝向自由：yaw 任意，pitch 可到 ±88°（能绕到极点俯看）。
   * 看向球心 —— 所以"贴地看某一格"= 把 yaw/pitch 指向那一格 + 距离收到 R+1.5×HSC。
   * ============================================================ */
  /* ============================================================
   * v157b：**周边地形的平均高度**（不是脚下那格）
   * ------------------------------------------------------------
   * 老板：「相机高度尽量维持不动，跟随地形的话视觉很晃」。
   * 取 2 环（19 格）的 e 平均 —— 单格起伏被摊平，地势走向保留。
   * 带两层缓存：
   *   ① 按 ci 缓存（跨格才重算，19 次查表 ≈ 0）；
   *   ② 指数平滑（跨格那一下也不硬跳）。
   * ⚠️ 平滑状态必须跟着 seed 走：换星球后地势完全不同，
   *   沿用旧值会让相机从上一颗星球的高度慢慢飘过来（同 _rimHMap 那类缓存陷阱）。
   * ============================================================ */
  var _elevAvgCi = -1, _elevAvgVal = 0, _elevSm = null, _elevSmSeed = null;
  /* v157.17：防穿模硬下限的**限速跟随值**（见 placeCamera）。
     直接用 `_elevHere + 0.4` 覆盖基线，跨过山脊时一帧抬二三十米 —— 那就是
     老板说的"高度突变"。改成逐帧追赶：抬得快（6 米/帧 ≈ 360 米/秒，够防穿模），
     落得慢（跟随平滑基线），画面就不会"弹"一下。 */
  /* ⛔ v157.31：`_elevGuard` 随"地形不参与半径"一并退役（老板：窗口不动）。 */
  function elevAvgAt(dir) {
    var sd = (SP && SP.seed3) ? SP.seed3() : 0;
    if (_elevSmSeed !== sd) { _elevSm = null; _elevSmSeed = sd; _elevAvgCi = -1; }
    var ci = (SP && SP.nearestCell) ? SP.nearestCell(dir) : -1;
    if (ci !== _elevAvgCi) {
      var v = 0;
      if (ci >= 0 && SP.hopsWithin) {
        /* 4 环 = 61 格 ≈ 半径 15 米：单格和"两三格的小土包"都被摊平，
           只剩整片地势的走向。2 环时实测仍会随缓坡上下 20 米。 */
        var list = SP.hopsWithin(ci, 4), s = 0, n = 0;
        for (var i = 0; i < list.length; i++) {
          var c = SP.cells && SP.cells[list[i]];
          if (c) { s += Math.max(0, c.e || 0); n++; }
        }
        v = n ? (s / n) * HSC : Math.max(0, sphElev(dir)) * HSC;
      } else {
        v = Math.max(0, sphElev(dir)) * HSC;
      }
      _elevAvgVal = v;
      _elevAvgCi = ci;
    }
    /* 时间常数约 25 帧：跨越明显地形差时相机会慢慢"漂"过去，不是硬跳。
       ⚠️ 别调到 0.02 以下 —— 那样快速拖动时相机会明显滞后于视角。 */
    if (_elevSm == null) _elevSm = _elevAvgVal;
    else _elevSm = _elevSm * 0.92 + _elevAvgVal * 0.08;
    return _elevSm;
  }

  /* ============================================================
   * v157b：**注视距离** —— 俯角的唯一来源（纯函数）
   * ------------------------------------------------------------
   * 老板要的两条，都归结到这一个函数：
   *   ·「最近地面时转为平行于地平面」→ agl=眼高时注视距离最大（40 米）→ 俯角 ≈0；
   *   ·「高度变化时自动进入轨道/地面」→ agl→AGL_SURF 时注视距离→0 → 俯角 90°，
   *     正好和轨道视角（看球心、垂直向下）接上，过阈值不跳。
   *
   * 抽成纯函数的理由：俯角公式若散在 placeCamera 和自检两处，
   * 改一处漂一处，断言就形同虚设。现在两边吃同一个式子。
   * 用 (1−t²) 而不是 (1−t)：低空段变化更缓，平视区间更长。
   * ============================================================ */
  function lookDistAt(agl) {
    var t = Math.max(0, Math.min(1, (agl || 0) / (M.AGL_SURF || 55)));
    return (M.SURF_LOOK0 || 40) * (1 - t * t);
  }
  M.lookDistAt = lookDistAt;
  /* 给定离地高度的视线俯角（度，0 = 平行于地平面） */
  M.pitchAt = function (agl) {
    var ld = lookDistAt(agl);
    var dh = (agl || 0) - (M.SURF_LOOK_H || 1.5);
    return Math.atan2(Math.abs(dh), Math.max(1e-6, ld)) * 180 / Math.PI;
  };

  /* ============================================================
   * 视线 d + 站立者向上 radial → 屏幕"右"向量。
   * ------------------------------------------------------------
   * 这是**地平线永远水平**的唯一来源：up = right × d 恒垂直于视线，
   * 所以画面绕视线不会翻滚，也就不会出现"过天顶就翻过来"。
   * d 与 radial 平行（正看脚下 / 正看头顶）时叉乘退化 → 沿用上一帧 right
   * 并投影掉视线分量，因此正对天顶也不跳。
   * ⚠️ 别在别处另算一遍 right，两套算法迟早打架。
   * ============================================================ */
  function _surfRightOf(d, radial) {
    /* ============================================================
     * v157.25（实测教训）：**不能每帧用 cross(d, radial) 现算 right**。
     * ------------------------------------------------------------
     * 视线接近天顶/脚底时 |cross| → 0，方向完全由浮点噪声决定 ——
     * 上一帧 right 指东、下一帧指西，绕它转的垂直旋转就自己抵消自己。
     * 实测：右键往上拖 8 轮，俯仰卡在 **−86.9°** 不动（每轮还回退 0.5°），
     * 这正是老板说的"到天顶就转不过去"。
     *
     * 正解：right 是**契约向量**（存在 M._surfRight 里），只做"投影回 ⟂ d"这一步。
     * 它与 d 的夹角理论恒为 90°，所以投影几乎不改动 → 天顶附近也稳。
     * 水平旋转时 d 和 right 一起绕径向转；垂直旋转只转 d（绕 right）——
     * 于是 d 能连续越过天顶绕完整圈，right 永远不失向。
     * ============================================================ */
    var r = M._surfRight ? M._surfRight.clone() : null;
    if (r) {
      /* ⛔ v157.34：**别每帧都投影+归一化** —— 那是浮点噪声的累积器。
         实测：贴地静止 3 秒，相机朝向自己慢慢转了 0.0686°（老板会说"画面在飘"）。
         已经是 ⟂ 的（|dot| < 1e-4）就原样返回：不做任何数值操作，累积不成立。 */
      if (Math.abs(r.dot(d)) < 1e-4) return r.normalize();
      r.addScaledVector(d, -r.dot(d));          /* 只有明显不垂时才校正一次 */
      if (r.lengthSq() > 1e-6) return r.normalize();
    }
    /* 没有契约向量（首次进入）：用叉乘兜底，退化时随便挑一个正交方向 */
    r = new THREE.Vector3().crossVectors(d, radial);
    if (r.lengthSq() < 1e-6) {
      r = (Math.abs(d.y) < 0.9) ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
      r.addScaledVector(d, -r.dot(d));
    }
    if (r.lengthSq() < 1e-9) r.set(1, 0, 0);
    return r.normalize();
  }
  M.surfRightOf = _surfRightOf;
  /* 探针出口（只读）：场景与当前 fade —— 诊断"抬头一片黑"到底是谁的颜色 */
  M._bgOf = function () {
    try {
      return { bg: scene.background && scene.background.getHex ? scene.background.getHex() : null,
               fade: +_surfFade.toFixed(3), skyKeep: M._skyKeep };
    } catch (e) { return null; }
  };

  /* 探针/自检出口：相机光轴（世界系单位向量）。
     用来量"相邻两帧视角跳了多少度"——这是"过渡平滑"唯一可量化的口径。 */
  M._camQ = function () {
    try {
      var v = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
      return [+v.x.toFixed(6), +v.y.toFixed(6), +v.z.toFixed(6)];
    } catch (e) { return null; }
  };
  /* 探针出口：相机"画面上"方向 + 位置。roll（画面横滚）必须同时看 up 才量得出来 ——
     只看光轴的话，画面绕光轴翻 180° 时光轴一点没变（这就是这次的 bug 类型）。 */
  /* 探针出口：相机对象本身（探针要自己发射线时用，正式逻辑不碰） */
  M._camObj = function () { return cam; };
  M._camU = function () {
    M._dbgWant = true;                 /* 探针打开后才记基向量，正式运行零开销 */
    try {
      var u = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
      var q = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
      return {
        up: [+u.x.toFixed(6), +u.y.toFixed(6), +u.z.toFixed(6)],
        fwd: [+q.x.toFixed(6), +q.y.toFixed(6), +q.z.toFixed(6)],
        pos: [+cam.position.x.toFixed(3), +cam.position.y.toFixed(3), +cam.position.z.toFixed(3)],
        posR: +cam.position.length().toFixed(3)
      };
    } catch (e) { return null; }
  };

  /* ============================================================
   * v157.50（老板「鼠标滚轮滚动不能有距离跳变，识别到滚动应根据高度
   *          采取平滑曲线速度下降，而不是根据滚轮位移下降」）
   * ------------------------------------------------------------
   * 实测（tools/_cam-wheel-probe.js）旧实现的两种跳：
   *   ① 贴地第一格 rAlt 1.7 → 20.4（**×12**，+18.7 米）—— 因为 v157.31 把
   *      缩放量乘在**球心距离**上（302×1.06 看着只多 6%，落到 agl 上是 12 倍）；
   *   ② 120 米处灵敏度**硬切**（_K 0.0006 → 0.0012）—— 同一格从 +25 米变 +55 米。
   *
   * 现在的口径（三条，缺一不可）：
   *   · 缩放量乘在**离地高度 agl** 上（不是球心距离）→ 比例处处一致；
   *   · 灵敏度 `k(agl)` 是一条**连续曲线**（1/(1+agl/6.5) 衰减），没有分段阈值；
   *   · 滚轮只写**目标高度**，相机每帧朝目标阻尼逼近（τ≈70ms）→ 再快的手指
   *     也不会让画面瞬移，先滑过去。
   * 于是"一格"的绝对位移随高度自然增大（近处一两米、远处几百米），而**相对**
   * 速度随高度平滑下降 —— 这正是老板要的"按高度、不是按滚轮位移"。
   * ============================================================ */
  var _zoomTarget = null;        /* 目标海拔（agl，米）；null = 未初始化 */
  var _zoomLastT = 0;            /* 上一帧时间戳（ms），用来算阻尼系数 */
  /* 灵敏度曲线：返回"一格（deltaY=100）对应的比例"。连续、单调、无分段。 */
  function _zoomK(agl) {
    /* v158.48（老板「滚轮每格的精度……到近地面 50、40 的时候每格只降 1~2m，
       不然就有高度跳变」）：分段曲线 ——
       · agl ≥ 60：旧曲线（高空每格大值，60 处 ≈18%/格 ≈10.7m）；
       · 52~60：线性过渡急剧收窄；
       · agl < 52：近地曲线（50 处 4%/格≈2m、40 处 4.4%≈1.8m、20 处 6.7%≈1.3m、
         2 处 27%≈0.55m、0.6 处 41%≈0.25m —— 贴地越滚越细，无高度跳变）。 */
    if (agl >= 60) return 0.045 + 1.05 / (1 + Math.max(0, agl) / 6.5);
    if (agl >= 52) {
      var _k60 = 0.045 + 1.05 / (1 + agl / 6.5);
      var _w52 = (agl - 52) / 8;
      return _k60 * _w52 + 0.042 * (1 - _w52);
    }
    return 0.02 + 0.4 / (1 + Math.max(0, agl) / 2.5);
  }
  /* 把滚轮事件换算成目标 agl（唯一入口：wheel / setZoom / surfaceMode 都走它） */
  function _zoomStepTo(target, deltaY) {
    var k = _zoomK(target) * ((deltaY || 0) / 100);
    var step = Math.exp(k);
    /* 单次事件封顶：防"甩一下滚轮"横跨整个量程（与旧实现同值，手感保留） */
    if (step > 1.9) step = 1.9;
    /* v158.77（老板第 9 条「整个画面变化不那么强烈」）：近地单格步长再收一档。
       低空时 1.9 倍 = 14m→27m，一步就顶半屏；收到 1.35 倍后同样的手腕只走 ~5m，
       高空不受影响（那时候 1.9 倍是"应该走这么远"）。 */
    /* ============================================================
     * v159.1（老板「cam_regress 8 条一直是红的」· F2 实测一格翻 70°）
     * ------------------------------------------------------------
     * 真机滚轮取证：rAlt 64.8 时滚一格直接落到 41.7（1.55 倍 = 23m），
     *   而地表/轨道的视线混合带只有 62→38（24m 宽）—— **一格就跨完整条带**，
     *   混合形同虚设，画面在一帧里从俯视 −90° 翻到平视 −19°（实测 70.4°）。
     * 封顶从「<42 用 1.35」扩到「<72 用 1.22」：
     *   64.8 一格 → 53.1（走 11.7m ≈ 半个带）→ 每格 Δel ≈ 24°，不再翻屏。
     * 为什么阈值取 72 而不是 62：切换滞后到 62，必须**提前**开始收，
     *   否则玩家在 64 那一下就已经把带跨完了。
     * ============================================================ */
    if (target < 72 && step > 1.22) step = 1.22;
    if (target < 42 && step > 1.35) step = 1.35;   /* 更低空仍可更细（不冲突） */
    if (step < 0.82) step = 0.82;                  /* 拉远同理：一格最多缩 18% */
    return target * step;
  }
  /* 「瞬移类」入口（跳城 / 正位 / 读档 / 探针 / 滑块）改完 camO.dist 必须调它：
     否则下一帧阻尼会把人拽回旧目标 —— 这是这类动画最常见的坑。 */
  function _syncZoom() { _zoomTarget = camO.dist - R; }
  M._syncZoom = _syncZoom;
  /* ============================================================
   * v158.42（老板「绝不允许高度跳变」）：**平滑跳转唯一出口**。
   * ------------------------------------------------------------
   * 病根：focusOnCell / centerOn / setZoom(滑块) / clearFocus / 进出地表
   *   这些「瞬移类」入口都直接写 `camO.dist` 再 `_syncZoom()` —— 前者瞬间改高度、
   *   后者把阻尼目标也瞬间设成新值，于是 placeCamera 的 _zoomDamp 下一帧直接吸附，
   *   **高度零过渡硬跳**（从 R*2.9 的战略视野啪一下贴到 R+HSC*1.5，或反过来）。
   *   滚轮不跳，是因为它只写 `_zoomTarget`，把「到达」交给每帧的阻尼去逼近。
   *
   * 修法：给这些入口同一个 `_zoomTo` —— 只写目标（`_zoomTarget = 目标海拔`），
   *   不碰 `camO.dist`，让 _zoomDamp 用同一套 70ms 时间常数平滑过渡。
   *   `snap=true` = 立即到位（探针 / 自动化 / 自检要拍「最终态」截图，
   *   不能拍到半透明中间态；这些不是玩家体验，保留瞬间落位）。
   * ============================================================ */
  function _zoomTo(targetDist, snap) {
    if (snap) { camO.dist = targetDist; _syncZoom(); }
    else { _zoomTarget = targetDist - R; }   /* 阻尼每帧逼近，高度连续 */
  }
  M._zoomTo = _zoomTo;
  /* ============================================================
   * v158.28（老板「左键只选择地图元素，不转动相机。地图位置的变动，
   *          通过鼠标在地图四周……画面持续向右移动，显示右方地图」）
   * ------------------------------------------------------------
   * ① **边缘推镜**（edge pan）：指针停在画面边缘带内 → 画面持续往那一侧走。
   *    高空：观察点沿切平面滑动（半径不变、滚轮阻尼不受影响）。
   *    地表：镜头绕角色转（相机锁着人，只能绕，不能平移）。
   * ② **左键拖拽不再改相机**（见 mousemove：地表分支整段停用、轨道拖拽直接 return），
   *    左键只剩"点选地块 / 点按钮"。
   *
   * ⚠️ 守老板定过的边界（v157.34「停手画面自己动」被否过）：
   *    **指针不在边缘带里就一动不动**，这是有输入位置依据的移动，不是自动漂移。
   * ============================================================ */
  /* ============================================================
   * v158.34（老板「画面太卡」）：**自测开关** —— F2 打开左上角一行
   * `fps · 帧时间 p95 · 上次地表重建耗时`。卡的时候一眼看出卡在哪：
   *   fps 低 + 重建耗时不涨  → 是渲染/填充率
   *   fps 平时高、偶发掉到个位 → 是整层重建
   * 只统计，不改任何行为。
   * ============================================================ */
  M.PERF = 0;
  M._perf = { fps: 0, ms: 0, p95: 0, rebuildMs: 0, at: 0, frames: 0, acc: 0, ring: [] };
  function _perfTick(dt) {
    if (!M.PERF) return;
    var st = M._perf;
    var ms = Math.max(0.1, (dt || 0.016) * 1000);
    st.frames++; st.acc += ms;
    st.ring.push(ms);
    if (st.ring.length > 120) st.ring.shift();
    var now = Date.now();
    if (now - st.at < 500) return;
    st.at = now;
    var sorted = st.ring.slice().sort(function (a, b) { return a - b; });
    st.ms = +(st.acc / Math.max(1, st.frames)).toFixed(1);
    st.p95 = +sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))].toFixed(1);
    st.fps = +(1000 / Math.max(0.1, st.ms)).toFixed(0);
    st.frames = 0; st.acc = 0;
    try {
      if (GAME.ui && GAME.ui.perfHud) GAME.ui.perfHud(st);
    } catch (ePH) { }
  }
  M._perfTick = _perfTick;          /* 渲染循环每帧调；只读 + 偶发写 DOM */

  M.LEFT_DRAG_CAM = false;     /* 左键拖拽能不能动相机（老板口径：不能） */
  /* v158.43（老板「去掉鼠标接近屏幕边界时相机转动的设定」）：边缘推镜整段关停。
     相机仅由默认视角 + 鼠标（左键轨道 / 右键转向）+ 飞行物 WASD 操控，
     指针停在画面边缘不再转动相机。保留开关以便飞行系统落地后统一收口。 */
  M.EDGE_PAN = 0;              /* 边缘推镜总闸（0=关停） */
  M.EDGE_PAN_BAND = 0.055;     /* 边缘带：取短边的 5.5%（最小 10px） */
  M.EDGE_PAN_SPEED = 1.0;      /* 倍率（1 ≈ 水平 0.9 rad/s · 垂直 0.55 rad/s） */
  M._ptr = null;               /* 指针位置（相对画布，拖动时也更新） */
  function _tickEdgePan(dt) {
    if (!M.EDGE_PAN) return false;
    var pt = M._ptr;
    if (!pt || pt.out) return false;
    var w = pt.w, h = pt.h;
    if (!(w > 8) || !(h > 8)) return false;
    var band = Math.max(10, Math.round(Math.min(w, h) * M.EDGE_PAN_BAND));
    var dx = (pt.x > w - band) ? 1 : ((pt.x < band) ? -1 : 0);
    var dy = (pt.y > h - band) ? 1 : ((pt.y < band) ? -1 : 0);
    if (!dx && !dy) return false;
    /* ⚠️ 上限放到 0.12 秒：headless 的 rAF 会节流到 1~2fps，卡 0.05 会让推镜慢 20 倍
       （探针实测 0.6 秒只转 2.35°，真机是 31°）。真机掉帧时也靠这个上限防跳。 */
    dt = Math.max(0.001, Math.min(0.12, dt || 0.016));
    var k = M.EDGE_PAN_SPEED * dt;
    if (M._surf) {
      /* v158.39（老板「取消边缘转换角度」）：v158.28 曾把地表边缘推镜实现成
         「绕角色改 orbitYaw / SURF_CAM_EL」，那不是移动地图，是偷偷转镜头。
         新口径：地表边缘带只负责提示"指针在边缘"，**不再改任何相机角度**；
         地表看哪由右键/中键明确控制。高空仍保留原边缘推镜。 */
      return false;
    } else {
      /* ⚠️ 这里**必须写 yaw/pitch**、不能只写 `camO.dir`：
         `placeCamera` 的 `_dirty` 判据是 `M.CAM_TRACKBALL ? !camO.quat : …`，
         清掉 quat 之后它会**按 yaw/pitch 重建** —— 只改 dir 的话姿态回退成旧值，
         实测球心 NDC 0 → 0（画面一动不动，只是数据变了）。
         同时**不许用 asin 反算 pitch**（§586r 把全文件 asin 写点钉死在 4 处），
         所以水平只动 yaw（经度）、垂直用增量 —— 两者都不需要反算。 */
      if (dx) camO.yaw += dx * 0.9 * k;
      if (dy) camO.pitch = Math.max(-1.55, Math.min(1.55, camO.pitch + dy * 0.55 * k));
      camO.quat = null; camO._euler = null;
    }
    /* ⚠️ 两条都不能要：
       ① touch / redraw 是 canvas 事件闭包里的局部函数（7505），本函数在模块作用域
          —— 调了直接 `touch is not defined`（探针实测 FATAL）。
       ② `renderMapCanvas()` 会**同步重建界面**，其中又会走到渲染循环 → 再进本函数，
          形成递归：探针 42 次调用累积出 Δyaw 651 rad（实测）。
       本函数只改相机状态；绘制由渲染循环本来那一帧负责，不需要在这里催。 */
    try { M._lastAct = Date.now(); } catch (eT) { }
    return true;
  }
  M.edgePanTick = _tickEdgePan;
  M.edgePanProbe = function () {
    var pt = M._ptr;
    if (!pt) return { on: !!M.EDGE_PAN, ptr: null };
    var band = Math.max(10, Math.round(Math.min(pt.w, pt.h) * M.EDGE_PAN_BAND));
    return { on: !!M.EDGE_PAN, w: pt.w, h: pt.h, x: pt.x, y: pt.y, band: band, out: !!pt.out,
      dx: (pt.x > pt.w - band) ? 1 : ((pt.x < band) ? -1 : 0),
      dy: (pt.y > pt.h - band) ? 1 : ((pt.y < band) ? -1 : 0) };
  };
  /* ============================================================
   * v158.43（老板诉求1·高空「左键移动相机本体，模拟飞船加速过程」→
   *        AskUserQuestion 拍板：「设置一个飞行物（代表相机），比如空天飞机，
   *        然后通过 WASD 操纵，飞行速度曲线和轨迹参考太空飞行及其他飞行
   *        题材游戏设定」+「带惯性加减速」+「无实体模型·纯相机飞行」）
   * ------------------------------------------------------------
   * **飞行系统 = 高空 WASD 驱动的纯相机惯性飞行**
   *   触发面：轨道态（!M._surf）+ 地图页，WASD 写 GAME._flyKeys（main.js）。
   *   语义：W 加速 / S 减速（可倒飞）/ A 左转 / D 右转（转机头 = 转 yaw）；
   *        松键惯性衰减；左键按下即停止惯性（诉求 1 原文「直至左键操作」）。
   *   轨迹：位置沿「机头方向（当前视线在切平面的投影）」推进 —— 看哪飞哪；
   *        转向写 camO.yaw（A/D），画面跟着转 = 机头转向。
   *   速度曲线：加速度恒定（FLY_ACCEL）爬到上限，松键按 FLY_DECAY 指数滑行
   *        （太空游戏手感）；倒飞上限 = 0.6×前飞上限。
   * ⚠️ 推进后 pitch 必须反算（asin）—— 这是 §586r 4 处合法写点之外的
   *    **第 5 处**（v158.43 规则变更：飞行位置显式设置需要它，smoke §586r
   *    断言按新口径重写）。不写 pitch 的话 placeCamera 按旧 yaw/pitch 重建，
   *    位置推进会白干。
   * ⚠️ 只写状态、不 touch/redraw：本函数与 _tickEdgePan 同处模块作用域，
   *    touch 是事件闭包局部函数；绘制由渲染循环当帧负责。
   * ============================================================ */
  /* ============================================================
   * v158.52（老板五条：①高度固定不合理 ②QE→←→加减速、↑↓改海拔
   *   ③前进不是前进 ④转向无速度轨迹、像在转星球 ⑤三角锥战舰形体）
   * ------------------------------------------------------------
   * **飞行 = 太空中的惯性战舰**（不再是"绕球滚动的相机"）：
   *   · 位置 `fly.pos` 是自由 3D 点（不再锁 camO.dist 球面），沿**速度矢量**
   *     `fly.vel` 推进；v158.52 机头由 W/S 俯仰、A/D 转向操纵；
   *   · 速度标量 `fly.v` 在无外力时**恒定**（牛顿第一定律）——只有 ←→（加减速）
   *     或左键（刹车）才改它；松键不再指数衰减；
   *   · v158.52 转向时机头先转、速度以有限角率追随（FLY_VEL_TURN）；
   *   · ↑↓ 直接改球心距离（海拔），松手保持当前高度；
   *   · 第三人称机位 + 三角锥战舰 mesh + 尾迹线，让运动看得见。
   *   ⚠️ v158.53 整条重做（老板「可操纵性差、上不是上、下不是下、
   *     完全没有坐标原点、玩家不知道自己在哪里」）：鼠标即机头（看哪飞哪）、
   *     vel 瞬时对齐 head（有限追随的 20.8° 侧滑整条退役）、W/S 改推进刹车、
   *     A/D 改横滚 + 协调转弯 + banking、HUD 常驻「星球方位指示」。
   *     上面 VEL_TURN/PITCH 只作演进溯源，墓碑见常量区，不得复活。
   * camO.dir/dist/yaw/pitch 仍是 placeCamera 与地表交班的唯一位置来源，
   * 每帧由 fly.pos 反算写回（这是与既有相机状态机的唯一接口）。
   * ============================================================ */
  /* v158.71（老板「根据星球直径设置第一宇宙速度，平均速度 80m 为第一宇宙速度，
     也就是不会飞出星球引力范围」）：前飞上限 120 → **80**。
     80 是环绕速度（见 atmo.V_ESCAPE），速度到顶就再也推不上去；
     高度同理封顶在 atmo.H_GRAV(360m)。两条一起钉住"飞不出球体"。 */
  M.FLY_MAX = 80;          /* 前飞上限（m/s）= 第一宇宙速度 */
  M.FLY_BACK_MAX = 48;     /* 倒飞上限 = 0.6×FLY_MAX（**只在允许倒飞的机体上生效**） */
  /* ============================================================
   * v160.0（老板第 2 条：「默认不允许倒飞（负速度），作为飞行器属性之一，
   *   但后续可能有特定飞行器允许，比如飞碟」）
   * ------------------------------------------------------------
   * 口径：
   *   · `M.SHIP_REVERSE = false`（默认）→ 速度**下限 0**：E 键只能收到悬停，
   *     再按也不会倒退。玩家读到的"倒飞"（-48 m/s）不再存在。
   *   · 真倒飞是**机型属性**，不是全局开关：将来飞碟/工程船把对应机体的
   *     `reverse` 置 true 即可（`M.shipSpec().reverse`）。
   * 为什么做成属性而不是删掉倒飞：老板明确说"后续可能有特定飞行器允许"，
   *   删掉代码就变成"以后要重写一遍"，而属性化的开关不会挡路。
   * ============================================================ */
  M.SHIP_REVERSE = false;  /* 当前机体：不允许负速度 */
  /* 机型规格的唯一出口（现在只有一条，将来按 shipId 分支） */
  M.shipSpec = function () {
    return { reverse: !!M.SHIP_REVERSE, vmax: M.FLY_MAX || 80, vback: M.FLY_BACK_MAX || 48 };
  };
  M.FLY_ACCEL = 48;        /* 加速度（m/s²）：约 2.5 秒到顶 */
  M.FLY_TURN = 1.1;        /* 机头转向率（rad/s） */
  /* v158.53（老板「角度转向始终有硬伤、可操纵性差、上不上上、下不是下、
        完全不知道自己在哪里、不能按意愿想去哪就去」）—— 按无人深空范式重做：
        鼠标即机头（看哪飞哪）；速度**瞬时**对齐机头（旧版有限追随产生 20.8°
        侧滑=推舵还在往原方向飘，探针实测）；A/D 改为横滚带 banking；
        W/S 推进刹车。旧 FLY_VEL_TURN/FLY_PITCH 退役（墓碑见下）。 */
  M.FLY_LOOK_K = 0.0042;   /* 右键拖动 → 机头转角（rad/px）：拖 250px ≈ 60° */
  M.FLY_ROLL = 1.7;        /* A/D 横滚角率（rad/s） */
  M.FLY_BANK_MAX = 0.55;   /* 坡度上限（rad ≈31.5°）：长时间满舵不会越滚越倒 */
  /* ============================================================
   * v158.58（老板：「AD 不再改变相机朝向，而是改变飞行器方向」）
   * ------------------------------------------------------------
   * 旧版 A/D 是"横滚 + 一点点协调转弯"（FLY_BANK_TURN 0.75 rad/s ≈43°/s），
   * 方向变化又慢又不直观；而相机朝向是从飞行器位置反算的，一转向画面立刻
   * 跟着转，玩家看到的是"世界在转"，不是"飞行器在转"。
   * 现在三件事分开：
   *   · A/D = **改变飞行器方向**（绕当地天顶偏航，FLY_YAW_RATE ≈86°/s），
   *     同时做视觉横滚（左转左倾），但方向与姿态分别记录；
   *   · **相机尾向滞后跟随**（FLY_CAM_TURN 2.2 rad/s < 偏航率）——
   *     A/D 急转时相机跟得慢，飞行器先偏出去，转向才"看得见"；
   *   · 相机朝向仍由「相机→飞行器」方向闭式反解（screenY=0.66 不变）。
   * ⛔ FLY_BANK_TURN 退役：它的"横滚顺便带一点转向"语义已被 FLY_YAW_RATE
   *    完整取代，留着只会让人以为转向还有个隐藏比例。
   * ============================================================ */
  /* ============================================================
   * v158.63（老板「现在飞机转向是立即响应的，这不符合飞行运动，调整」
   *   「记住，方向只能缓慢转动」）
   * ------------------------------------------------------------
   * 旧口径：A/D 直接按 1.5 rad/s（86°/s）转机头、鼠标指示按 1.7 rad/s
   *   直接 lerp —— 松手即转、满舵即满速，等于"相机转头"，没有机体惯性。
   * 新口径：转向走**角加速度限幅**（真正的飞行手感）：
   *   · 只有"期望角速度"，机体角速度按 FLY_TURN_ACCEL 慢慢建立
   *     （0→满舵约 0.42 秒），松开按 FLY_TURN_DECAY 慢慢回收（不是急停）；
   *   · 满舵角速度从 86°/s 降到 ≈36°/s —— 转 90° 要 2.5 秒，机身先倾、
   *     航迹再跟，这才像在飞而不是在甩镜头；
   *   · 地面指引（长按左键）用更慢的 FLY_PARK_RATE（≈18°/s）。
   * ============================================================ */
  M.FLY_YAW_RATE = 0.62;   /* 转向角速度上限（rad/s ≈36°/s）：转 90° 约 2.5 秒 */
  M.FLY_TURN_ACCEL = 1.5;  /* 角加速度（rad/s²）：0 → 满舵 ≈0.42 秒 */
  M.FLY_TURN_DECAY = 2.2;  /* 无转向需求时的回收（rad/s²）：松手缓慢回正，不急停 */
  /* ============================================================
   * v158.66（老板「为什么连飞行器方向自由都做不到」）—— 姿态自由
   * ------------------------------------------------------------
   * 旧模型是"球面炮塔"：偏航只在切平面、俯仰封顶 48.7°、松手自动回平、
   *   机体 up 被硬拉回径向。于是不能垂直爬升、不能俯冲、不能翻滚、不能倒飞。
   * 现在 head/up 是自由正交姿态，三条轴各有角速度上限：
   *   · 偏航 FLY_YAW_RATE（A/D 与鼠标横向）
   *   · 俯仰 FLY_PITCH_RATE_MAX（鼠标纵向；**不封顶、不回正**，可翻筋斗）
   *   · 翻滚 FLY_ROLL_RATE（Q/E；翻多少留多少，可倒飞）
   * FLY_ASSIST：机头接近水平时自动贴球面（平飞不掉高也不飞出去），
   *   一旦压杆俯仰就完全交给机头 —— 「辅助」不是「限制」。
   * ============================================================ */
  M.FLY_PITCH_RATE_MAX = 1.15;  /* 鼠标纵向满偏的俯仰角速度（rad/s ≈66°/s） */
  /* v158.75（老板第 4 条）：翻越 ±90°（筋斗）时的俯仰角速度 —— 没这一档，
     一个筋斗要 6 秒，玩家会觉得"按了不动"。 */
  M.FLY_PITCH_LOOP_RATE = 2.2;
  M.FLY_ROLL_RATE = 1.9;        /* Q/E 翻滚角速度（rad/s ≈109°/s）：2 秒翻一圈 */
  M.FLY_ASSIST = 1;             /* 平飞辅助（贴球面）总开关：0 = 纯自由飞行 */
  M.FLY_ASSIST_LEVEL = 0.30;    /* |机头·径向| < 0.30（≈17°）才算"平飞"，才吃辅助 */
  M.FLY_PARK_RATE = 0.32;  /* 地面指引的停机转向率（rad/s ≈18°/s） */
  /* ============================================================
   * v158.68（老板十条）· 近地面飞行的分区与配平
   * ------------------------------------------------------------
   * 与 js/atmo.js 配套：那边管"速度 → 高度 / 档位 / 坡度"的纯数学，
   * 这里只放 map3d 自己消费的运行时参数。
   * ============================================================ */
  M.FLY_ZONE_H = 231;      /* 大气层顶（离地 m）：高于它 → 太空区 */
  /* ============================================================
   * v158.72（老板「仅在近地面时，高度与速度自动匹配。速度不变后，定高定速
   *   巡航，相机视角高，俯视航线飞行器。玩家感受到的不是局限，而是舒适和自由」）
   * ------------------------------------------------------------
   * FLY_LOW_ZONE 是"近地面"这条线的唯一出处：低于它，高度才跟速度走
   *   （且目标封顶在它，不再一路推到 231m）；高于它，高度只由姿态改变。
   * 手动俯仰的三个参数放在 flyctl（PITCH_RATE/MAX/TAU），这里只做兜底。
   * ============================================================ */
  M.FLY_LOW_ZONE = 60;     /* 近地面高度带宽（m）：速度↔高度只在这里匹配 */
  M.FLY_PITCH_MAN_RATE = 0.60;  /* 手动俯仰角速度兜底（rad/s）：flyctl 为主 */
  M.FLY_PITCH_MAN_MAX = 0.90;   /* 手动俯仰上限兜底（rad ≈51.6°） */
  M.FLY_PITCH_MAN_TAU = 1.6;    /* 松手回平时间常数兜底（s） */
  M.FLY_SPACE_V = 30;      /* 速度超过它 → 进太空飞行程序（高度持续攀升） */
  /* ⛔ v158.77 退役：FLY_ENTRY_WIN（进大气层 5.2s 限速窗口）。
     去向：改为 `fly.approach` + `atmo.approachCap(agl)` —— 高处不收、接地前收到 0
     （老板第 3 条「到接近地面的时候速度降为零」）。 */
  M.FLY_MIN_AGL = 4;       /* 近地面最低离地（m）：速度再慢也不许贴土 */
  /* ============================================================
   * v158.79 禁飞区（老板「为每个星球设置禁飞区，就是飞行高度有下限」）
   * ------------------------------------------------------------
   * 与 FLY_MIN_AGL 的分工：
   *   · FLY_MIN_AGL(4) 是**几何底线** —— 低于它机体就插进土里了，任何状态都不许破；
   *   · flyFloor() 是**玩法下限** —— 每个星球一个经验值（surface.js 的 kind.floor），
   *     只在巡航态生效，起飞/降落/进地表豁免。
   * 为什么要两层：老板「不影响降落的下限」—— 降落必须能贴到 0，
   *   所以玩法下限不能是一条全局硬闸，只能挂在"巡航"这一个相位上。
   * 取值出口唯一：`M.flyFloor()`（探针与 HUD 都读它，不各读一份）。
   * ============================================================ */
  M.flyFloor = function () {
    try {
      if (GAME.surface && GAME.surface.floorOf) return +GAME.surface.floorOf() || 0;
    } catch (eFC) { }
    return 0;
  };
  M.FLY_FLOOR_LIFT_K = 1.7;  /* 被禁飞区抬升时的高度跟随速率（1/s，与 ALT_K 同量级） */
  /* ============================================================
   * v158.84 实机测评：极轴只在"看整球"时出现
   * ------------------------------------------------------------
   * 现象（8 角度环拍发现）：近地 80m 飞行时，画面正中有一条贯穿天空的
   *   垂直白/青亮柱。逐层隐藏定位到 `M._axisRoot` —— 它是**南北极轴**
   *   （半径 1.15、长 R×2.6 的半透明圆柱，v156.52 为"看整球是否摆正"加的）。
   *   在轨道视角它是参照；在近地视角它就是一根挡住视线、还让人莫名奇妙的光柱。
   * 口径：离地 > AXIS_MIN_AGL(400m) 才显示。低于它一律隐藏（近地/地表都不显示）。
   * ============================================================ */
  M.AXIS_MIN_AGL = 400;
  M.FLY_GEAR_RATE = 1.4;   /* 姿态贴合地形的角速度（rad/s）：坡变时慢慢跟 */
  M.FLY_GEAR_SMOOTH = 2.0; /* 坡度采样的一阶低通（1/s）：τ≈0.5s，地形噪声不抖机体 */
  M.FLY_LEVEL_RATE = 1.1;  /* 回平行的角速度（rad/s）：2 秒内走完 12° */
  M.FLY_LAND_STOP_T = 1.0; /* 着陆"先停车"段时长（s）：速度先归零 */
  M.FLY_LAND_STOP_K = 3.4; /* 停车一阶收敛速率（1/s） */
  M.FLY_LAND_DOWN_K = 1.9; /* 停车后垂直下降的一阶速率（1/s） */
  M.FLY_THR_TICK = 0.14;   /* 加速档位脉冲间隔（s） */
  M.FLY_GOTO_V = 16;       /* 自动导航巡航速度（m/s） */
  /* ⚠️ 必须是**一阶跟随（时间常数）**而不是限速：限速只要快过偏航率就永远
     追得上，测不出滞后（首轮 FLY_CAM_TURN=2.2 rad/s 实测残差 0.0°）。
     4.0/s ≈ 时间常数 0.25s：急转时稳态落后 ≈ 偏航率/4.0 ≈ 21°（看得见），
     松手 1.5s（6 个时间常数）后收敛到 0.3% 以内。 */
  M.FLY_CAM_TURN = 4.0;    /* 相机尾向跟随速率（1/s） */
  /* ⛔ v158.53 退役：FLY_VEL_TURN（速度有限追随 → 20.8° 侧滑）、
     FLY_PITCH（W/S 俯仰 → 改为推进）。去向：速度瞬时对齐见 _tickFlight ④；
     俯仰改由鼠标完成（FLY_LOOK_K）。
     ⛔ v158.56 退役：FLY_CLIMB（↑↓ 改海拔 = 电梯）。老板「Ws和上下为加减速」
        —— ↑↓ 与 W/S 同义进速度通道，海拔只由飞行方向决定；高空滚轮也不再
        调高度。去向：_tickFlight ① 速度通道 / wheel 飞行态直接 return。 */

  /* ============================================================
   * v158.56（老板：「在高空，不再由滚轮调整高度，飞行器和相机分离。
   *   相机总是在飞行器的尾端或者人物的背部。飞行器应该在屏幕的下 2/5
   *   我要在正中间。鼠标指示飞行的方向。Ws 和上下为加减速。
   *   设置飞行器的起飞降落程序」）
   * ------------------------------------------------------------
   * ① 滚轮在飞行态**整条禁用**（高度不再有第二个入口）；
   * ② **机位与机体姿态解耦**：位置永远吊在尾端（-head），姿态 up 以星球
   *    径向为骨、机体 up 只掺一点 —— 于是滚转在画面里看得见，画面不跟着翻；
   * ③ 战舰精确落在屏幕纵向 FLY_SCREEN_Y（下方 2/5）、水平正中：位置固定后
   *    用「视线绕 right 轴抬 θ」闭式反解，θ = atan(ny·tan(fov/2))，
   *    θ 的正负由 cross(Δ,up)=right 的右手定则确定，不靠试参；
   * ④ 鼠标**绝对指示**航向：鼠标偏离屏幕中心的方向 → 目标方向 aim（相对
   *    当前机体基算一次并锁定）。机头限速朝 aim 转，到位即停；鼠标回中
   *    （死区 FLY_AIM_DEAD）则保持当前航向 —— 这就是「看哪飞哪」且不打转；
   * ⑤ W/S/↑/↓/←/→ 全是速度（±FLY_ACCEL），A/D 只剩横滚；
   * ⑥ 起飞/降落是**分阶段程序**（phase: takeoff/landing），期间接管位姿，
   *    不被玩家输入打断，结束回 cruise / 交回地表层。
   * ============================================================ */
  M.FLY_AIM_MAX = 1.15;    /* 鼠标到屏幕边缘 → 航向最大偏转（rad ≈ 66°） */
  M.FLY_AIM_PITCH = 0.85;  /* 鼠标上下到边缘 → 最大俯仰（rad ≈ 49°） */
  M.FLY_AIM_DEAD = 0.10;   /* 回中死区（屏幕半宽比例）：回中=保持航向不转 */
  /* ⛔ v158.63 退役：FLY_AIM_RATE（机头直接朝 aim 限速 lerp）。
     它是"立即响应"的第二个来源：限速再小也是**机身瞬间满速**。
     去向：FLY_TURN_ACCEL / FLY_TURN_DECAY 的角加速度控制器（见常量区注释）。 */
  M.FLY_SCREEN_Y = 0.66;   /* 战舰在屏幕纵向位置：下方 2/5 区域、水平正中 */
  /* v158.52 实机截图取证：初版 BACK18/UP6/LOOK42 + 大锥(2.4,8) 占屏约 1/4、
     挡住大半视野（v15852-A/B 截图）；缩机 + 拉远后形体仍清晰、占屏约 1/12。 */
  M.FLY_CAM_BACK = 26;     /* 机位沿机头反向吊在尾端（m） */
  /* ============================================================
   * v158.87（老板「把相机基从球面基里剥离出来，我难道不是一直这么要求的吗」）
   * ------------------------------------------------------------
   * ⛔ 在此之前，相机**没有自己的姿态**。它每帧都由下面这些东西现算：
   *     位置 = 机体 + 尾向(_tail3) × BACK + 球面径向(_rad) × 抬升
   *     朝向 = lookAt(机体)
   *   于是相机只是"球面基的一个函数"：机体一转它就跟着转、球一高它就跟着抬，
   *   玩家拖到底也只能沿那条由 径向×尾向 张成的面走 —— 这才是"转不动"的真正根源，
   *   不是钳制值太小，是**相机根本没有自由度可言**。
   *
   * 现在相机有自己的**世界四元数** `q`（唯一真值）：
   *   · q 与球面径向、机体尾向、地形、星球**没有任何依赖**；
   *   · 拖动 = 在 q 上左乘一个绕**相机自身轴**的旋转（轨迹球），
   *     无欧拉角 → 没有极点、没有 ±90° 到头、没有 yaw 折回；
   *   · 位置由朝向反推：pos = 锚点 + (q 的 +Z) × dist
   *     —— 相机站在"它看的方向"的反侧，这就是三维空间里一个自由向量；
   *   · 只有一条硬约束：不许钻进地形（沿半径推到地表以上，不改方位）。
   *
   * 两种状态：
   *   free=true  —— 玩家拖过，相机姿态只由 q 决定（机体怎么翻都不影响）；
   *   free=false —— 自动跟随：q 每帧朝"尾随姿态"缓动（slerp），玩家不动手时观感
   *                 与旧版一致，但**真值仍是 q**，所以一切换到自由态不会跳。
   * ⚠️ 不允许出现第三条路径去写 cam.quaternion —— 唯一出口是 `_applyCamRig()`。
   * ============================================================ */
  M.camRig = {
    q: null,          /* THREE.Quaternion：相机世界朝向（真值，与位置无关） */
    free: false,      /* 玩家是否已接管 */
    returning: false, /* 回正过渡中（slerp 回尾随姿态） */
    /* ============================================================
     * v158.89：**位置与朝向彻底分开**。
     * ------------------------------------------------------------
     * v158.87 把相机朝向做成了四元数，但位置写成 `锚点 + (q 的 +Z) × 退距`
     *   —— 那是"绕机体的轨道相机"：一转视角，相机就绕着机体跑，机体永远在
     *   画面正中，星球被自己的飞船挡住（实机 sys-1/sys-3 就是这样）。
     *   老板要的是"三维空间里一个自由转动到任何方向的向量"：**转方向不改位置**。
     * 现在：
     *   offset = 相机相对锚点的位移（世界向量），**只由位置决定，不读 q**；
     *   位置   = 锚点 + offset；
     *   朝向   = q；
     *   转头   → 相机原地转（offset 不动）→ 机体/星球从画面里移开，看哪是哪。
     *   切档 C → 只缩放 offset 的长度（保持方向）。
     * ============================================================ */
    offset: null,     /* THREE.Vector3：相对锚点的位移（独立于朝向） */
    dist: 0,          /* 本帧 offset 的长度（读数/切档用） */
    anchor: null      /* 本帧锚点（机体/人物）—— 只用于位置，不参与朝向 */
  };
  /* ============================================================
   * v158.85（老板「为相机位置设置多套模式，目前是相机跟眼睛重合，
   *   要求有近距离、中距离（之前就有）」）
   * ------------------------------------------------------------
   * 三档距离，快捷切换（C 键循环），飞行态与地表态同一套档位：
   *   近 —— 贴着机尾，看得清姿态与地表细节
   *   中 —— 默认（= v158.56 的 26m 尾端，老板说的"之前就有"）
   *   远 —— 退到更高更远，适合看航线与地形
   * `k` 是相对 FLY_CAM_BACK 的倍率；地表态用 SURF_CAM_DIST 的同一组倍率换算。
   * ⚠️ 档位只改**距离**，不改俯仰（俯仰是 camPitchOff，拖动控制），
   *   两者正交 —— 混在一起就会出现"一换档视角也跳"的老毛病。
   * ============================================================ */
  M.CAM_DIST_MODES = [
    { id: 'near', name: '近距离', k: 0.45 },
    { id: 'mid', name: '中距离', k: 1.00 },
    { id: 'far', name: '远距离', k: 1.65 }
  ];
  M.CAM_DIST_DEFAULT = 1;               /* 默认 = 中距离（保持老板熟悉的 26m） */
  /* ============================================================
   * v158.87 相机基的三个唯一出口
   * ------------------------------------------------------------
   * 所有"改相机"的行为都必须经过这里，别处一律只读 `M.camRig`。
   * ============================================================ */
  /* ① 从当前相机姿态接管（拖动开始时调一次）—— 保证跟随→自由零跳变 */
  M.camTakeOver = function (cam) {
    var R = M.camRig;
    if (!R) return false;
    if (!R.q) R.q = new THREE.Quaternion();
    if (cam && cam.quaternion) R.q.copy(cam.quaternion);
    /* ⛔ 必须捕获"当前机位到锚点的真实距离"：
       跟随态机位含自动抬升（实测 75m），而 camBack 只有 26m —— 直接拿 camBack
       接管，第一次拖动相机会**瞬移 50m**（老板：任何情况下不许闪变）。
       捕获之后位置 = 锚点 + 背向×dist，与当前机位逐位对齐（差 θ 抬角的几米，
       由 `_smoothCamPos87` 吃掉）。 */
    /* ⛔ 只在**从跟随态接管**时捕获一次。自由态里每次拖动都重设 dist 会形成棘轮：
       位置被平滑/防穿地拉近一点 → 下次捕获把它当新基准 → 越拖越近（实测 75→33m）。 */
    if (!R.free) try {
      var _a = null;
      if (M._fly && M._fly.pos) _a = _flyVec(M._fly.pos);
      else if (M._surf) {
        var _pp = M.playerPose();
        if (_pp && _pp.dir) {
          var _h = _pp.h || 0;
          _a = new THREE.Vector3(_pp.dir[0], _pp.dir[1], _pp.dir[2]).multiplyScalar(M.R + _h);
        }
      }
      if (_a && cam && cam.position) {
        /* v158.89：直接捕获**位移向量**。位置 = 锚点 + offset，与当前机位逐位相同
           → 接管零跳变（v158.87 那套 0.45s 过渡可以不要了：过渡是在补"位置公式
           不同"的差，现在根本没有第二个公式）。 */
        R.offset = cam.position.clone().sub(_a);
        R.dist = R.offset.length();
      }
    } catch (eD87) { }
    R.free = true;
    R.returning = false;
    return true;
  };
  /* ② 回正：交还给自动跟随（slerp 回去，不瞬切） */
  M.camRecenter = function () {
    var R = M.camRig;
    if (!R) return false;
    R.free = false;
    R.returning = true;
    return true;
  };
  /* ③ 绕相机自身轴转（轨迹球）—— 拖动唯一的写入口。
     yaw 绕相机 up、pitch 绕相机 right，两者都是**当前姿态的局部轴**，
     所以任意方向连续、没有极点、没有"到头"。 */
  M.camSpin = function (dx, dy, k) {
    var R = M.camRig;
    if (!R) return false;
    if (!R.q) R.q = new THREE.Quaternion();
    var _yawAx = new THREE.Vector3(0, 1, 0).applyQuaternion(R.q);
    var _pitAx = new THREE.Vector3(1, 0, 0).applyQuaternion(R.q);
    var _qy = new THREE.Quaternion().setFromAxisAngle(_yawAx, -(dx || 0) * (k || 0.0042));
    var _qx = new THREE.Quaternion().setFromAxisAngle(_pitAx, -(dy || 0) * (k || 0.0042));
    /* 世界轴左乘：顺序 yaw→pitch 与直觉一致（先左右、再上下） */
    R.q.premultiply(_qy).premultiply(_qx).normalize();
    R.free = true;
    R.returning = false;
    return true;
  };

  /* 唯一出口：切档 + 把两个模式的距离一起设好；返回新档位信息 */
  M.cycleCamDist = function (dir) {
    var f = M._fly;
    var n = (M.CAM_DIST_MODES || []).length || 1;
    var i = (f && f.camStep != null) ? (f.camStep | 0) : (M.CAM_DIST_DEFAULT | 0);
    i = (i + (dir == null ? 1 : dir)) % n;
    if (i < 0) i += n;
    M.setCamDist(i);
    return { step: i, mode: M.CAM_DIST_MODES[i] };
  };
  M.setCamDist = function (i) {
    var modes = M.CAM_DIST_MODES || [];
    var m = modes[Math.max(0, Math.min(modes.length - 1, i | 0))] || { k: 1, name: '中距离' };
    var f = M._fly;
    if (f) { f.camStep = i | 0; f.camBack = (M.FLY_CAM_BACK || 26) * m.k; }
    /* v158.87：自由态的退距真值是 `camRig.dist`，切档必须同步 ——
       否则玩家按 C 明明看到 HUD 变了，画面却一动不动（"按了没反应"）。 */
    if (M.camRig && M.camRig.free) {
      var _R88 = M.camRig;
      var _L88 = (M.FLY_CAM_BACK || 26) * m.k;
      if (_R88.offset && _R88.offset.lengthSq() > 1e-6) _R88.offset.setLength(_L88);
      _R88.dist = _L88;
    }
    /* 地表态：同一倍率套到 SURF_CAM_DIST 上（滚轮之后仍可微调） */
    try {
      var _sd = (M.SURF_CAM_DIST || 16) * m.k;
      M._surfCamDist = Math.max((M.SURF_CAM_MIN_DIST || 3.2),
        Math.min((M.SURF_CAM_DIST || 16) * 1.7, _sd));
    } catch (eSC) { }
    return m;
  };
  /* ============================================================
   * v158.71（老板「要求飞行时相机以俯视角看，我不知道这点改了没有。
   *   你明明知道上半屏是黑色背景，却不敢纠正，是为懒惰」）
   * ------------------------------------------------------------
   * 病根实测（p_diag_v15871）：机位高度是**写死的 6m**、后退 26m，
   *   于是"相机→机体"的几何俯角只有 atan(6/26)=13°，再被 screenY 的
   *   θ(≈9.5°) 抵掉一半 —— 视线**实际俯角 1.2°（v=14）/ 7.8°（v=45）**，
   *   等于平视。fov 55° 时画面顶部 27.5° 全是天（高空即纯黑），
   *   正是老板说的"上半屏是黑色背景"。
   *
   * 改法不是把 6 调大碰运气，而是**把俯角当规范量**：
   *   令视线俯角 = FLY_CAM_DOWN，则机位高度由几何反解
   *     tan(DOWN + θ) = UP / BACK
   *     ⇒ UP = BACK · tan(DOWN + θ)
   *   θ 是"机体落到屏幕 FLY_SCREEN_Y 需要抬的那点角"，由 fov 与 screenY
   *   求出（见 placeCamera 内 _theta）。这样 fov 改了、screenY 调了，
   *   俯角都还是 22° —— 参数之间不会再互相打架。
   * 22° 的依据：fov 半角 27.5° − 22° = 5.5° ⇒ 天空只占画面顶部约 10%，
   *   地平线压在画面上缘附近，前下方 60m 的地形全在视野里；
   *   再俯（>28°）机体就会被压到画面下缘贴边，看不出姿态。
   * ============================================================ */
  M.FLY_CAM_DOWN = 22;     /* 飞行视线俯角**下限**（度）：唯一规范量 */
  /* v158.71：俯角自适应 —— 让"地平线"钉在画面上部 22% 处。
     SKY_K=0.28 ⇒ 天空占 fov 的 28%（42°×0.28≈12°）；
     UP_MAX=34 ⇒ 机位最高抬到 1.3×BACK（再高机体就成小点）。 */
  M.FLY_CAM_SKY_K = 0.28;  /* 天空占比（fov 的比例） */
  /* ============================================================
   * v158.86（老板「连我的飞行器都不见了。我那么大个飞船呢」+「测试了个啥」）
   * ------------------------------------------------------------
   * 实机图 regress-0：agl=559m 时**整颗星球都在画面外**，只剩一片黑底 + 星点，
   *   飞行器在正中却没有任何参照物 —— 玩家既看不出"在哪"，也看不出"在动"。
   * 病根：机位抬升上限 `FLY_CAM_UP_MAX = 40` 把"俯角反解"顶死了。
   *   在这颗 R=300 的小星球上，559m 高度看地平线要俯 **70°**，
   *   而 40m 抬升只换来 atan(40/26) ≈ 57°，永远差一截。
   * 现在把上限放到 200m、俯角上限放到 74°：高空能看到地面/星球，
   *   代价是机位离机体更远（机体变小）—— 老板要的是"看得见世界"，
   *   此刻"机体大小"让位给"空间参照"。
   * ============================================================ */
  M.FLY_CAM_UP_MAX = 200;  /* 机位抬升上限（m）：高空要能压住地平线 */
  /* v158.72（老板「飞行中的右键拖动角度，可以使相机低于地面，这需要调整」）：
     右键上下拖动改的是 camPitchOff（×BACK 加到机位抬升上）。
     旧下限 −0.9 ⇒ 机位可下沉 23m，直接钻进地面以下。 */
  /* v158.85：机位改球面后 camPitchOff 是**仰角增量**（rad），不再是"加高量"。
     上限 1.45(83°) = 绕到机体正上方俯视（看到球心）；下限由输入侧按离地高度
     动态给出（低空 ≈−0.35 防钻地，高空放到 −1.45 可仰视）。
     `FLY_CAM_OFF_LO` 保留为"低空时的下限基线"，不再是全局硬闸。 */
  M.FLY_CAM_OFF_LO = -0.35;/* 低空时的下限基线（rad） */
  M.FLY_CAM_OFF_HI = 1.45; /* camPitchOff 上限（rad，≈83°） */
  M.FLY_CAM_UP_MIN = 3;    /* 机位抬升绝对下限（m）：任何输入都不许低于它 */
  M.FLY_CAM_MIX = 0.3;     /* 相机 up 里掺多少机体 up：有姿态感又不翻画面 */
  /* ============================================================
   * v158.65（实机三轮 R1 抓出）：**机位跟着机头俯仰**。
   * ------------------------------------------------------------
   * 旧版把尾向 `camTail` 强制投影进切平面（v158.58 为防 A/D 把相机带
   *   出地表），副作用是**俯仰被整个抹掉**：实测机头 −40.9° 时，
   *   相机视线与"正下方"的夹角仍是 82.1°（俯仰前 82.3°），零跟随。
   *   玩家低头看不见地面、抬头看不见天，正是 v158.53 那句"上不上上，
   *   下不是下"的残留。无人深空这类第三人称飞行：低头 → 整个视野转下去。
   * 1 = 跟随（默认）；0 = 旧行为（机位恒在切平面，仅作回退开关）。
   * 机位仍在**尾端 + 上方**，机头朝下时相机自动升到后上方俯视 —— 俯冲
   *   才看得见落点。地表下限由 _surfCamGuard 兜（见下方 radius clamp）。
   * ============================================================ */
  M.FLY_CAM_PITCH = 1;
  M.FLY_CAM_SMOOTH = 9;    /* 机位一阶跟随（1/s，τ≈110ms）：程序收尾的姿态突变
                              摊成 ~0.4s 的平移，而不是一帧 34m 的瞬移 */
  M.FLY_CAM_SNAP = 45;     /* 机位单帧位移超过它就判定为"模式切换"，直接落位 */
  M.FLY_CAM_LOOK = 1200;   /* 视线远点（只定朝向，不参与机位） */
  /* ============================================================
   * v158.74（老板第 6 条「近地飞行左键单击速度降为 0，我同意，但直接降为 0
   *   不行。梳理速度运动关系。所有环境中飞行应仿真物理规则」）
   * ------------------------------------------------------------
   * 速度关系改成**两级**（指令 → 实速），这是"仿真物理"的最小完备形态：
   *
   *   指令速度 `fly.vt`  ← 档位脉冲（1/2/3/5，见 atmo.tier）；左键停车 = 置 0
   *   实际速度 `fly.v`   ← 以有上限的加速度/减速度追随 vt，再叠环境阻力
   *
   *   · `FLY_ACCEL_PHYS` 7 m/s²：5→20 要 2.1 秒（原来按档脉冲一帧就 +1~+5，
   *     观感是"速度跳变"）；
   *   · `FLY_BRAKE_PHYS` 9 m/s²：左键停车从 20 m/s 减到 0 要 2.2 秒 ——
   *     老板要的"不要直接归零"，就是这条；
   *   · `FLY_DRAG_AIR` 0.05 /s：大气里松手会慢慢掉速（有阻力）；
   *   · `FLY_DRAG_SPACE` = 0：真空里松手**不掉速**（牛顿第一定律）。
   *     这正是"所有环境仿真物理"的差别所在，也是探针可以分别断言的量。
   * ============================================================ */
  M.FLY_ACCEL_PHYS = 7.0;   /* 实际速度的加速度上限（m/s²） */
  M.FLY_BRAKE_PHYS = 9.0;   /* 实际速度的减速度上限（m/s²） */
  M.FLY_DRAG_AIR = 0.05;    /* 大气阻力系数（1/s，线性近似） */
  M.FLY_DRAG_SPACE = 0;     /* 真空阻力：0（不许悄悄给它一个非零值） */
  /* ============================================================
   * v160.4（老板 7.5「我只想参考现实太空航行的飞行控制和飞行轨迹」）
   * ------------------------------------------------------------
   * 旧模型 = **标量速度 + 机头方向**：速度只能沿机头，转向靠姿态角速度，
   *   所以"想往左挪一点"必须先把机头转过去 —— 这是飞机，不是飞船。
   * 真实航天器（RCS）是 **6 自由度**：三轴各有独立的平移推力，
   *   姿态另有一套力矩控制；真空里松手**不掉速**（无阻尼）。
   *   NASA 阿波罗登月舱的手控器就是 3 轴姿态 + 平移的四向喷口组合。
   *
   * 新模型（默认）：
   *   · 速度是**三维矢量** `fly.vdir × fly.v`，与机头解耦；
   *   · W/S = 前/后推力、A/D = 左/右、Q/E = 上/下（机体轴，各一个力）；
   *   · 姿态**缓慢跟随速度矢量**（FLY_ATT_RATE 55°/s），不瞬转、不自动回平；
   *   · 松手：真空保持速度（牛顿第一定律），大气内线性衰减；
   *   · 高度不再由"速度档位"决定 —— 想升就按 Q，想降就按 E。
   * `M.FLY_MODEL = 'rate'` 可回退旧模型（只作回退开关，不再默认）。
   * ============================================================ */
  M.FLY_MODEL = 'newton';
  M.FLY_THRUST_ACCEL = 6.0;  /* 每轴推力加速度（m/s²）：老板「缓慢改变航迹」——3 秒到 18 m/s */
  M.FLY_ATT_RATE = 0.95;     /* 姿态跟随速度矢量的角速度上限（rad/s ≈ 54°/s） */
  M.FLY_ATT_MIN_V = 2.5;     /* 速度低于它不追航迹（悬停时姿态保持） */
  M.FLY_NEWTON_MIN_AGL = 2.0;/* 机体中心高出可站立表面的硬下限（m） */
  /* 牛顿模型的复用临时对象（每帧 new 会喂 GC，这里固定几份） */
  var _nwTmpA = new THREE.Vector3(), _nwTmpB = new THREE.Vector3(), _nwTmpC = new THREE.Vector3();
  var _nwQ1 = new THREE.Quaternion(), _nwQ2 = new THREE.Quaternion();

  M.FLY_TAKEOFF_T = 2.4;   /* 起飞程序时长（s） */
  M.FLY_LAND_T = 2.6;      /* 降落程序时长（s） */
  /* v158.68：起飞结束速度 62 → 12。62 m/s 按新模型对应离地 231m（直接冲出
     大气层），而"从地面起飞"必须落在近地巡航带里（v=12 → 约 12m）。
     之后玩家自己加速，高度会跟着涨 —— 那条链路见 atmo.altOf。 */
  /* ============================================================
   * v158.74（老板第 7 条「登机起飞默认开始速度为 5m/秒」「速度效应再压一下，
   *   感觉星球太小，很容易飞走」）
   * ------------------------------------------------------------
   * 旧值是 12（更早是 62）—— 起飞程序结束时机体已经在 12 m/s 上，玩家松手
   * 什么都不按就一路飞走，"星球太小"的第一因就在这里。
   * 现在起飞结束速度 = **5 m/s**：比自己走过去快一点，但仍在"看得清地面"的
   * 速度带里；想快，玩家自己按 Q。
   * ============================================================ */
  M.FLY_TAKEOFF_V = 5;     /* 起飞结束时的速度（m/s，近地慢速带） */
  /* ============================================================
   * v158.65（实机三轮验收 R3 抓出：山坡起飞直接钻进土里）
   * ------------------------------------------------------------
   * 旧版起飞**只有前进没有爬升**：`pos += head·v·dt` 且 head 是切向，
   *   半径变大只靠"球面自己弯下去"的几何效应。平地看不出来，从山坡
   *   起飞就是贴地推 —— 实测机体离地 1.2m 起跳，1.2 秒后变成 **−4.5m**
   *   （地形爬到 22.6m，机体还在 18m），画面里整架机埋进山里。
   * 现在改两段：前 LIFT_K 段**垂直拔高** LIFT 米（机头保持水平，不推），
   *   之后才把速度放进切向；再加地形下限兜底（山坡上也不许穿）。
   * ============================================================ */
  M.FLY_TAKEOFF_LIFT = 16;    /* 起飞竖直段拔高（m）：先离地再走 */
  M.FLY_TAKEOFF_LIFT_K = 0.45;/* 竖直段占程序的比例（0.45×2.4s≈1.1s） */
  M.FLY_TAKEOFF_CLEAR = 1.2;  /* 起飞全程地形下限：机体中心至少高出地表这么多 */
  /* ⛔ v158.57 退役：FLY_TRAIL_MAX（尾迹采样点数）。尾迹线整条删除 ——
     相机永远吊机尾时它必然投影成一根竖针（v15856-D / v15857-A / v15857-B
     三次实机图），缩点数不解决问题。去向见 M._fly 上方墓碑。 */
  /* ============================================================
   * v158.57（老板：「高空飞行在不改变海拔时，不应该相对固定高度吗？
   *   然后由于引力逐步下降。设计着陆程序」）
   * ------------------------------------------------------------
   * 诊断（`.workbuddy/tmp/diag_v15857_alt.js`）量出两件事：
   *   · 水平切向 v=80 飞 6 秒，高度自己涨 **+124.6m** —— 旧版沿切线走直线，
   *     等于一点点飞出星球，根本没有"高度"概念；
   *   · 鼠标只在水平方向右移 4 秒，机头却抬头 **37.7°** —— 绕机体 up 转 yaw
   *     会带出径向分量，于是"左右看"变成"往上爬"。
   * 修法把机头拆成两件事，各自管：
   *   · **水平切向**（转向）→ 只决定往哪飞，恒留在切平面内；
   *   · **俯仰角 fly.pitch**（相对当地水平面）→ 单独配平，松手回 FLY_TRIM；
   *   · 位置每帧按 `holdR` **贴回球面**，holdR 由引力下沉率推进 ——
   *     于是"平飞不掉高、引力慢慢沉、抬头才爬升"三件事同时成立。
   * ============================================================ */
  M.FLY_GRAV_SINK = 1.0;   /* 引力稳态下沉率（m/s）：高空平飞时的高度自然衰减 */
  M.FLY_PITCH_RATE = 0.9;  /* 俯仰配平角速度（rad/s）：抬头/低头都不突变 */
  M.FLY_TRIM = 0;          /* 松手配平迎角（rad）：0 = 平飞不补偿，交给引力慢慢沉 */
  /* ============================================================
   * v158.63（老板「在近地面飞行时，启用自动高度保持，加速时高度缓慢爬升，
   *   减速时缓慢下降。不自动着陆，近地面时界面左上角提示『按R键进入着陆程序』」）
   * ------------------------------------------------------------
   * 规则变更（对 v158.57「引力逐步下降 + 低空自动着陆」）：
   *   · **低空带（离地 ≤ FLY_LOW_ALT）改自动高度保持**：竖直通道不再由引力
   *     和俯仰决定，改由**油门**决定 —— 加速 → 缓慢爬升，减速 → 缓慢下降，
   *     不给油门 → 保持当前离地高度（sink 回 0）；
   *   · **自动着陆整条退役**（FLY_LAND_AUTO_ALT 删除）：低空最多贴着
   *     地形 4m 悬停，落不落由玩家按 R 决定；
   *   · 提示阈值 FLY_LAND_HINT_ALT：低于它才在左上角出「按 R 键进入着陆程序」。
   * 高空（> FLY_LOW_ALT）仍是 v158.57 的物理：引力慢慢沉、抬头才爬升。
   * ============================================================ */
  M.FLY_LOW_ALT = 90;      /* 近地面自动高度保持的离地高度上限（m） */
  M.FLY_THR_ALT = 2.2;     /* 油门 → 高度变化率（m/s）：加速爬升 / 减速下降 */
  M.FLY_HOLD_RATE = 3.0;   /* v158.99：定高时地形补偿的最大速率（m/s），超过就不叫"定高" */
  M.FLY_PLANT_RATE = 8.0;  /* v158.99：速度→高度的配平速率（m/s），1~2 秒到位后不再动 */
  M.FLY_ALT_HOLD_K = 2.4;  /* 竖直速率的一阶跟随（1/s）：入低空不硬停、换挡不突跳 */
  M.FLY_LAND_HINT_ALT = 45;/* 离地低于此值 → 左上角提示「按 R 进入着陆程序」 */
  M.FLY_LAND_SINK = 26;    /* 着陆程序的下降速率（m/s）—— 决定程序时长 */
  M.FLY_LAND_T_MAX = 7;    /* 着陆程序时长上限（s），高空落下来也不会太久 */
  M.FLY_LEVEL_AFTER = 2.5; /* 无方向输入 N 秒后视角偏移缓慢回 0 */
  M.FLY_LEVEL_RATE = 0.5;
  /* ⛔ v158.63 退役：FLY_LAND_AUTO_ALT（低空下沉自动着陆）。
     老板「不自动着陆」—— 自动抢操纵等于把玩家的手从杆上掰开。
     去向：低空改为**自动高度保持**（_tickFlight ⑥），落地只由 R 触发。 */
  /* ⛔ v158.57 退役：尾迹线（fly.trail / _shipTrail）。实机图 v15857-A/B 与
     v15856-D 三次拍到同一缺陷：相机永远吊在机尾、尾迹沿 -head 指向相机，
     投影就是一条贯穿半屏的竖针（缩到 18 点仍到底）。老板从未要求尾迹，
     运动感由战舰姿态 + 引擎光点承担。去向：_ensureShip/_paintShip 已整条删除，
     §623④ 改为反向断言禁止复活。 */
  M._fly = { v: 0, pos: null, head: null, vel: null, up: null, active: false,
             climb: 0,
             /* v158.97（老板「屏幕上没有飞行器」的第二个根）：默认相位是 **dock（停机坪）**。
                原来写 'cruise' —— 进地图后 `_tickFlight` 的走路态分支只认 `M._surf || FOLLOW || dock`，
                没进地表、又没开跟随时三个条件都不成立 → 它按"在巡航"继续跑，
                `_commitFlight` 顺手把 active 置真 → **玩家没登机，飞行器自己飞到 500 多米高空**，
                相机还在原地（实测 INIT phase=cruise / 2 秒后 active=true · agl=552 · 相机距机 97m）。 */
             aim: null, aimPitch: null, phase: 'dock', phaseT: 0,
             launchHead: null, landR0: null, landHead: null,
             pitch: 0, sink: 0, holdR: null, camTail: null,
             /* v158.63：转向角速度（惯性）/ 竖直速率（低空高度保持）/
                低空带标记 / 地面指引的目标机头 / 着陆提示位 */
             takeoffR0: null, parkWant: null, turnRate: 0, altRate: 0, lowOn: 0,
             /* v158.68：分区 / 加速档位 / 地形配平 / 进入大气层窗口 / 相机环绕 */
             zone: 'ground', thrT: 0, thrN: 0, approach: 0, pitchAbs: null, right: null,
             /* v158.99（老板「转向为什么会改变高度」）：高度是**独立自由度**。
                altLock = 锁定的目标离地高度（null = 需要重新配平）；
                _vtSeen = 上一帧指令速度，用来识别"玩家主动改了油门"。
                速度因转向/地形/滑翔漂移时不动高度。 */
             altLock: null, _vtSeen: null,
             gearPitch: 0, levelMix: 1, levelAt: 0, wantAgl: 0,
             /* v158.71：capHit = 本帧被"第一宇宙速度"夹住（HUD 明说"到顶了"）；
                capT 是"到顶后再无推进"的累计秒数（0.8s 后熄灭） */
             capHit: 0, capT: 0,
             camOrbit: 0, camPitchOff: 0, goto: null, gotoAt: 0,
             landV0: null, gearSmooth: 0 };
  /* ⛔ v158.63 退役：`autoLand`（低空自动着陆标记）随 FLY_LAND_AUTO_ALT 一起删除。 */
  function _flyVec(a) { return new THREE.Vector3(a[0], a[1], a[2]); }
  /* ⛔ v158.72 退役：A_CEIL_FALLBACK（atmo 缺失时给太空目标高度兜底）。
     去向：太空区不再用"速度→高度"（老板「仅在近地面时高度与速度自动匹配」），
     高度改由姿态积分 + clamp 到 atmo.H_GRAV，没有"目标高度"这个中间量了。 */
  /* ============================================================
   * v158.63：**"飞行器还占着镜头"** 的唯一判据。
   * ------------------------------------------------------------
   * `fly.active` 的语义在 v158.63 收窄成"人在操纵"：
   *   · cruise / takeoff / landing → true
   *   · boarded（已登机未起飞）    → true（操纵对象已切换，但输入被冻结）
   *   · landed / dock（机停在地上、人在外面）→ false
   * 但**镜头与地表判据**不能只看 active：已着陆时机还在、镜头仍吊机尾、
   * 也绝不许派生地表（v158.59 口径）。两处必须同源，否则"落地瞬间镜头
   * 会跳回旧轨道位、或者人物凭空出现"。
   * ============================================================ */
  function _onShipNow() {
    var f = M._fly;
    if (!f) return false;
    return !!(f.active || f.phase === 'landed' || f.phase === 'boarded');
  }
  M._onShipNow = _onShipNow;
  /* ============================================================
   * v158.74（老板第 1 条「登机后地面上还有个人」）
   * ------------------------------------------------------------
   * `_onShipNow` 是"镜头/派生"口径：已着陆（landed）也要算在机上，因为
   * 镜头还吊在机尾。但**人物模型**的判据更窄：只要玩家本人在机上
   * （active 或 boarded/takeoff/cruise/landing）就不该在地上再画一个。
   * 落地后 `landed` 且人已下机时由 `_onFoot` 置回 —— 见 disembark。
   * ============================================================ */
  M.inVehicle = function () {
    var f = M._fly;
    if (!f) return false;
    if (f.active) return true;
    var ph = f.phase || 'dock';
    return ph === 'boarded' || ph === 'takeoff' || ph === 'cruise' || ph === 'landing';
  };
  /* ============================================================
   * v158.74（老板第 10 条「以人物/飞行物建立坐标系，显示相机的 3 坐标值」）
   * ------------------------------------------------------------
   * 口径（只有一个，避免又多一套坐标）：
   *   原点 = 人在机上时取**飞行器**位置，否则取**人物**位置；
   *   基   = 该点的球面切平面基（东 / 北 / 天）—— 与 avatarBasis 同源，
   *          所以"东"永远是人眼里的东，不是世界 XYZ。
   * 输出米制相对偏移 {east, north, up, frame}；相机没就位时返回 null。
   * 纯读，不写任何状态。
   * ============================================================ */
  /* ============================================================
   * v158.74（老板第 12 条「加一个人物菜单，点击之后画面回到这个小人这里」）
   * ------------------------------------------------------------
   * ⚠️ 这**不是** v158.8 那个"人物模式"（v158.20 已退役）——它不改任何状态，
   * 只做一件事：把镜头搬回人物（未登机）或飞行器（在机上）所在处。
   * 复用现成的两个出口：lookAtDir（定朝向）+ surfaceMode(true)（拉进地表）。
   * 人在机上时搬回机体 —— 否则"回到小人"会把镜头挪到一台没人开的飞机旁边。
   * ============================================================ */
  M.focusOnFigure = function () {
    var d = null, where = '';
    if (M.inVehicle()) {
      var f = M._fly;
      if (f && f.pos) {
        var L0 = _hyp(f.pos[0], f.pos[1], f.pos[2]) || 1;
        d = [f.pos[0] / L0, f.pos[1] / L0, f.pos[2] / L0];
        where = 'ship';
      }
    }
    if (!d) {
      var p = M.playerPose ? M.playerPose() : null;
      if (p && p.dir) { d = p.dir; where = 'figure'; }
    }
    if (!d) return { ok: false };
    try { M.lookAtDir(d); } catch (e1) { }
    M._surfOrbitYaw = 0;
    M.camOrbit = 0; M.camPitchOff = 0;
    try { if (!M._surf) M.surfaceMode(true); } catch (e2) { }
    try { M._surfCamAnchor = null; } catch (e3) { }
    try { touch(); redraw(); } catch (e4) { }
    return { ok: true, where: where };
  };
  M.cameraOffset = function () {
    if (!cam || !cam.position) return null;
    var o = null, onShip = M.inVehicle();
    if (onShip) {
      var f = M._fly;
      if (f && f.pos) o = { p: _flyVec(f.pos), frame: 'ship' };
    }
    if (!o) {
      var p = M.playerPose ? M.playerPose() : null;
      if (p && p.dir) {
        var gh = 0;
        try { gh = M.surfTopAt(p.dir) || 0; } catch (eO) { gh = 0; }
        o = { p: new THREE.Vector3(p.dir[0] * gh, p.dir[1] * gh, p.dir[2] * gh), frame: 'walk' };
      }
    }
    if (!o) return null;
    var L = o.p.length() || 1;
    var up = [o.p.x / L, o.p.y / L, o.p.z / L];
    var B = avatarBasis(up);
    var d = cam.position.clone().sub(o.p);
    return {
      east: +d.dot(new THREE.Vector3(B.east[0], B.east[1], B.east[2])).toFixed(1),
      /* 基里的 south 指向 +Z 系，取负才是"北" */
      north: +d.dot(new THREE.Vector3(-B.south[0], -B.south[1], -B.south[2])).toFixed(1),
      up: +d.dot(new THREE.Vector3(up[0], up[1], up[2])).toFixed(1),
      frame: o.frame
    };
  };
  /* 观察模式：地图在看**别人家星球**（不碰 activePlanet，纯望远镜）。
     此时人物/飞行器都不该出现在那颗星球上（老板第 14 条）。 */
  M._observeOther = function () {
    var s = GAME.state || {};
    var mp = (s.mapPlanetId != null) ? (s.mapPlanetId | 0) : null;
    var ap = (s.activePlanet != null) ? (s.activePlanet | 0) : null;
    if (mp == null || ap == null) return false;
    return mp !== ap;
  };
  /* ============================================================
   * v158.63：自转 = 世界在转 —— 把飞行器位姿整体绕世界 Y 旋一个角。
   * 只动"贴在这颗星球上的东西"的朝向/位置，**不改半径、不改速度**：
   *   · pos 旋转 → 相机（由 pos 派生）跟着绕，画面里星球在转；
   *   · head/up/camTail 同步旋转 → 机头相对地面朝向不变（不是"原地打转"）；
   *   · parkWant（地面指引目标）同转 → 指引方向不会因为星球转了就偏。
   * 数组就地改，不 new 对象（每帧跑，省分配）。
   * ============================================================ */
  function _spinPose(ang) {
    var f = M._fly;
    if (!f || !f.pos) return;
    if (!(ang > 1e-12)) return;
    var c = Math.cos(ang), s = Math.sin(ang);
    var rot = function (a) {
      if (!a || a.length !== 3) return;
      var x = a[0], z = a[2];
      a[0] = x * c + z * s;
      a[2] = -x * s + z * c;
    };
    rot(f.pos); rot(f.head); rot(f.vel); rot(f.up); rot(f.camTail); rot(f.parkWant);
  }
  M._spinPose = _spinPose;
  /* ============================================================
   * v158.63（老板「左键长按为飞行器指引飞行方向，记住，方向只能缓慢转动」）
   * ------------------------------------------------------------
   * 停放机体的唯一转向出口：把 head 按 FLY_PARK_RATE(≈18°/s) 朝 `fly.parkWant`
   * 转一步，同时把 `landHead`（降落/起飞共用的水平朝向）一起更新。
   * 只写 head/up 与 paintShip —— 位置、速度、操纵对象一概不动。
   * 到位即清 parkWant（不留"还在转"的残态，也不留死循环式的极小角速度）。
   * 两条调用点：_tickFlight 的冻结分支（机停着、人在机上）与地表早退分支
   * （已下机，人在外面看机）。
   * ============================================================ */
  function _parkTurn(dt) {
    var f = M._fly;
    if (!f || !f.parkWant || !f.pos || !f.head) return false;
    var _dtP = Math.max(0.001, Math.min(0.12, dt || 0.016));
    var rad = _flyVec(f.pos).normalize();
    var hd = _flyVec(f.head).normalize();
    var want = _flyVec(f.parkWant);
    want.addScaledVector(rad, -want.dot(rad));
    var tan = hd.clone().addScaledVector(rad, -hd.dot(rad));
    if (want.lengthSq() < 1e-8 || tan.lengthSq() < 1e-8) { f.parkWant = null; return false; }
    want.normalize(); tan.normalize();
    var step = (M.FLY_PARK_RATE || 0.32) * _dtP;
    var ang = Math.atan2(new THREE.Vector3().crossVectors(tan, want).dot(rad), tan.dot(want));
    var nh = (Math.abs(ang) <= step) ? want.clone()
      : tan.applyAxisAngle(rad, ang > 0 ? step : -step);
    nh.normalize();
    f.head = [nh.x, nh.y, nh.z];
    f.up = [rad.x, rad.y, rad.z];
    if (Math.abs(ang) <= step) f.parkWant = null;
    if (f.phase === 'landed' || f.phase === 'dock') {
      f.landHead = [nh.x, nh.y, nh.z];   /* 与降落程序同一口径：水平停放朝向 */
    }
    try { _paintShip(); } catch (ePT) { }
    return true;
  }
  M._parkTurn = _parkTurn;

  /* ============================================================
   * v158.53（老板点名「星球方位指示」）—— 飞行导航的**唯一只读数据源**。
   * ------------------------------------------------------------
   * 老板反馈「完全没有一个坐标原点、没有一个可参考性……玩家完全不知道
   * 自己在哪里」。根因不是参数，是缺参照：HUD 只有速度，星球在机头前方
   * 还是背后、机体是正飞还是倒扣，屏幕上一概看不出来。这里把
   * 「战机 → 球心」矢量投影到机体正交基（head / right / up），给出：
   *   bearing  星球相对机头的方位角：0=正前，正=右，负=左（-180..180）
   *   elev     星球在机体 up 方向的仰角：正=星球在机体上方
   *   dir8     八方位中文（前/右前/右/右后/后/左后/左/左前）
   *   vertical 上方/平齐/下方
   *   alt      离地海拔（球心距 − R），range 球心距
   *   toward   机头与「指向球心」的夹角（0=直冲星球，180=背向星球）
   *   bank     机体横滚角（_bankAngle 快照）
   * 只算不改状态；HUD 与探针共用同一出口，避免"显示的和测的不是一回事"。
   * ============================================================ */
  /* ============================================================
   * v158.62（老板「顶面设置一行标尺，做一个游标，在标尺正中为当前视野
   *   朝向，游标显示飞行器现在位置」）
   * ------------------------------------------------------------
   * 只读出口：给出**飞行器相对当前视野朝向**的有符号角差（度）。
   *   rel > 0 = 在视野右侧，rel < 0 = 左侧，|rel| 越小越正对。
   * 计算口径：
   *   ① 相机位置方向 c（球面径向）；
   *   ② 视线前方 fwd = 相机 −Z 轴投到 c 的切平面（地表/驾驶都用同一个相机）；
   *   ③ right = fwd × c（右手系：上=c 时 fwd×up 才是右，反过来会左右翻转）；
   *   ④ 飞行器方向 p 投到切平面后，与 fwd、right 求 atan2。
   * 正上方/正下方（投影退化）直接返回 rel=0 并标记 `degenerate`，
   *   由 UI 显示"正下方"而不是乱跳的游标。
   * ============================================================ */
  M.COMPASS_HALF = 33;            /* 标尺半宽对应的角度（度）：≈ 屏幕水平半视角 */
  M.compassState = function () {
    var f = M._fly;
    if (!f || !f.pos || !f.head) return null;
    var cam = M._cam;
    if (!cam || !cam.position || !cam.quaternion) return null;
    var C = cam.position.clone();                     /* 相机世界位置 */
    var c = C.clone().normalize();                    /* 相机所在处的"上"（径向） */
    var fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    fwd.addScaledVector(c, -fwd.dot(c));
    if (fwd.lengthSq() < 1e-8) fwd.crossVectors(c, new THREE.Vector3(0, 1, 0));
    if (fwd.lengthSq() < 1e-8) fwd.set(1, 0, 0);
    fwd.normalize();
    var right = new THREE.Vector3().crossVectors(fwd, c);
    if (right.lengthSq() < 1e-8) right.set(1, 0, 0);
    right.normalize();
    /* ⚠️ 必须用**位置差** P−C，不能用方向向量 p·c：
       玩家与飞行器同在地面、相距 25m 时，两者的单位方向夹角只有 4.8°，
       p·c≈0.9965 → asin 出来 85°，会被误判成"在正上方"。 */
    var P = _flyVec(f.pos);
    var d = P.clone().sub(C);
    var dist = d.length();
    var out = {
      rel: 0, dist: +dist.toFixed(1),
      /* v158.68：`range` = 相机到**球心**的距离（星球有多大、多远）；
         `dist` 是相机到**飞行器**的距离。星球游标要显示前者 ——
         首版拿 dist 当星球距，标签写出"🌍 正前 · 33m"（那是机尾到机头）。 */
      range: +C.length().toFixed(1),
      phase: f.phase || 'cruise', active: !!f.active,
      degenerate: false, elev: 0
    };
    if (dist < 1e-4) { out.degenerate = true; return out; }
    var dn = d.clone().multiplyScalar(1 / dist);
    out.elev = Math.asin(Math.max(-1, Math.min(1, dn.dot(c)))) * 180 / Math.PI;
    /* 切平面投影：水平方位角（视野右侧为正）+ 高度角 */
    var v = dn.clone().addScaledVector(c, -dn.dot(c));
    /* 仰角 |elev|>75° 或投影退化 → 方位没有意义（左右会乱跳），交给 UI 直说 */
    if (v.lengthSq() < 1e-8 || Math.abs(out.elev) > 75) {
      out.degenerate = true;
      out.rel = 0;
      return out;
    }
    v.normalize();
    out.rel = Math.atan2(v.dot(right), v.dot(fwd)) * 180 / Math.PI;
    return out;
  };

  M._flyNavState = function () {
    var f = M._fly;
    /* v158.63：active 只表示"人在操纵"；已着陆/已登机时飞行器仍在原处，
       HUD 仍要给方位读数 —— 判据只认位姿齐备。 */
    if (!f || !f.pos || !f.head) return null;
    var p = _flyVec(f.pos), r = p.length();
    var rad = p.clone().multiplyScalar(1 / Math.max(1e-6, r));
    var toP = rad.clone().negate();                       /* 战机 → 球心 */
    var hd = _flyVec(f.head).normalize();
    var up = f.up ? _flyVec(f.up).normalize() : rad.clone();
    var right = new THREE.Vector3().crossVectors(hd, up);
    if (right.lengthSq() < 1e-8) right = new THREE.Vector3().crossVectors(hd, rad);
    if (right.lengthSq() < 1e-8) right.set(1, 0, 0);
    right.normalize();
    var front = toP.dot(hd), side = toP.dot(right), top = toP.dot(up);
    var bearing = Math.atan2(side, front) * 180 / Math.PI;
    var elev = Math.asin(Math.max(-1, Math.min(1, top))) * 180 / Math.PI;
    var _names = ['前', '右前', '右', '右后', '后', '左后', '左', '左前'];
    var _idx = ((Math.round(bearing / 45) % 8) + 8) % 8;
    /* 星球在机体**正上/正下方**时，front/side 同时趋 0，bearing 是浮点噪声
       （实测基线 elev=-90° bearing 却在 0~18° 乱跳）。此时八方位无意义，
       直接报"正下方/正上方"——这正是玩家最需要的参照：脚底就是星球。 */
    var _pole = Math.abs(elev) > 80;
    /* v158.65：HUD 上的「离地」必须**吃地形高** —— 旧口径 `r - R` 是相对
       基准球面，站在 25m 高的山上停着机会读成「离地 28 m」（实机 R2 抓出）。
       与 v158.57 的教训同源：山下 22m 是空中，山上 22m 是土里。 */
    var _gh65 = 0;
    try {
      _gh65 = (M._groundAtUnit ? M._groundAtUnit([rad.x, rad.y, rad.z]) : 0) || 0;
    } catch (eGH65) { _gh65 = 0; }
    return {
      bearing: _pole ? 0 : bearing, elev: elev,
      dir8: _pole ? (elev > 0 ? '正上方' : '正下方') : _names[_idx],
      vertical: elev > 20 ? '上方' : (elev < -20 ? '下方' : '平齐'),
      alt: r - R - _gh65, range: r,
      altMean: r - R,          /* 相对基准球面（旧口径，仅供对照/探针，不上 HUD） */
      toward: Math.acos(Math.max(-1, Math.min(1, front))) * 180 / Math.PI,
      bank: M._bankAngle || 0,
      /* v158.56：起飞/降落程序态 —— HUD 要能说清"现在是不是我在开" */
      phase: f.phase || 'cruise',
      /* v158.57：俯仰/下沉率 —— 让玩家看懂"为什么在掉高度" */
      pitch: (f.pitch || 0) * 180 / Math.PI,
      sink: f.sink || 0,
      holdAlt: (f.holdR == null) ? (r - R) : (f.holdR - R)
    };
  };

  /* ---- 三角锥战舰 + 尾迹（唯一形体；地表态隐藏） ---- */
  function _ensureShip() {
    if (M._shipMesh || !scene || !scene.add) return M._shipMesh;
    try {
      var g = new THREE.ConeGeometry(1.2, 4, 3);
      g.rotateX(Math.PI / 2);                 /* 锥尖 +Y → +Z（head） */
      var m = new THREE.MeshBasicMaterial({ color: 0x7ff3ff, wireframe: false });
      M._shipMesh = new THREE.Mesh(g, m);
      /* 引擎光点：锥尾一个小球，让"前进方向"一眼可辨 */
      var eg = new THREE.SphereGeometry(0.5, 8, 6);
      M._shipEngine = new THREE.Mesh(eg, new THREE.MeshBasicMaterial({ color: 0xffb84d }));
      scene.add(M._shipMesh); scene.add(M._shipEngine);
      /* v158.90：机体一建就异步换真模型（失败保持三棱锥，不阻塞渲染） */
      try { _loadShipGlb(); } catch (eLG0) { }
      /* ⛔ v158.57 退役：尾迹 THREE.Line（见 M._fly 上方墓碑）。 */
    } catch (eS) { M._shipErr = String(eS && eS.message); }
    return M._shipMesh || null;
  }
  function _paintShip() {
    var fly = M._fly;
    if (!fly || !M._shipMesh) return;
    /* ============================================================
     * v158.62（老板「飞行器应在地面保持存在」）
     * ------------------------------------------------------------
     * 旧判据 `active && !_surf` 会在**下机的那一刻**把飞行器隐藏掉 ——
     *   落地后 player 一下来，机就消失了，于是"再登机"无从谈起。
     * 现在只要**有停放位姿**就画：巡航/起降/已着陆/已下机/已登机，
     *   全部保留机体；只有从未飞过（pos 为 null）才不画。
     * ============================================================ */
    var _ph62 = fly.phase || 'cruise';
    var show = !!(fly.pos && fly.head
      && (fly.active || _ph62 === 'landed' || _ph62 === 'dock' || _ph62 === 'boarded'));
    /* v158.74（老板第 14 条）：观察别人家星球时**不画**飞行器 ——
       那是玩家黑科技望远镜看到的异星天空，机上/机下的人都不在那里。
       判据只收"观察模式"这一条：本星球内任何状态都照常显示。 */
    if (show && M._observeOther()) show = false;
    M._shipMesh.visible = M._shipEngine.visible = show;
    if (!show) return;
    try {
      var p = _flyVec(fly.pos), h = _flyVec(fly.head).normalize(), r = p.clone().normalize();
      M._shipMesh.position.copy(p);
      /* v158.52：机头对齐走正交基 makeBasis（z=机头、y=径向背向星球），
         不用 setFromUnitVectors((0,0,1),dir) —— 那是 §586s 明令退役的"最短弧"构造；
         虽然这里只作用于战舰 mesh、不碰相机姿态链，也不许借同形态复活。 */
      var _bZ = h.clone();
      var _bX = new THREE.Vector3().crossVectors(r, _bZ);
      if (_bX.lengthSq() < 1e-8) _bX.crossVectors(new THREE.Vector3(0, 1, 0), _bZ);
      if (_bX.lengthSq() < 1e-8) _bX.set(1, 0, 0);
      _bX.normalize();
      var _bY = new THREE.Vector3().crossVectors(_bZ, _bX).normalize();
      M._shipMesh.quaternion.setFromRotationMatrix(
        new THREE.Matrix4().makeBasis(_bX, _bY, _bZ));
      /* v158.90：机体换成 8m 真模型后，尾端在 −4m（原来 4m 锥是 −2.2） */
      M._shipEngine.position.copy(p).addScaledVector(h, (M._shipGlb && M._shipGlb.state === 'ready') ? -4.2 : -2.2);
      /* ⛔ v158.57 退役：尾迹填充（见 M._fly 上方墓碑）。 */
    } catch (eP) { if (!M._shipPaintErr) M._shipPaintErr = String(eP && eP.message); }
  }
  M.paintShip = _paintShip;
  /* ============================================================
   * v158.90（老板「飞机不见了，repeat飞机不见了。我的画面中没有飞机。
   *   用 E://Deepseekdb//assets//飞行器」）
   * ------------------------------------------------------------
   * 之前机体是 `ConeGeometry(1.2, 4, 3)` —— 一个三棱锥，在 97m 外只有 20px，
   * 玩家看到的是"一颗青色小三角"，根本不像飞机，也不会认为那是自己的船。
   * 现在加载 assets/飞行器.glb（96MB：89.6 万顶点 / 450 万索引 / 3 张 PNG）。
   *
   * 取舍：**只取几何，不取贴图**。
   *   · 三张 PNG 合计 50MB，解码后是 4K 级显存（单张 8192² = 256MB），集显会爆；
   *   · 老板要的是"看得到飞机"，形体是主体，贴图是锦上添花；
   *   · 材质用 Lambert（顶点光照）而不是 Standard —— 150 万三角 + PBR 在集显上掉帧。
   * 失败（file:// 拦截 / 解析异常）保持原三棱锥，绝不白屏。
   * ============================================================ */
  var _shipGlb = { tried: false, state: 'idle', verts: 0, tris: 0, err: null, len: 0 };
  M.shipGlbState = function () { return { state: _shipGlb.state, verts: _shipGlb.verts, tris: _shipGlb.tris, len: _shipGlb.len, err: _shipGlb.err }; };
  function _loadShipGlb() {
    if (_shipGlb.tried) return;
    _shipGlb.tried = true;
    if (typeof fetch !== 'function' || typeof DataView === 'undefined') { _shipGlb.state = 'no-fetch'; return; }
    _shipGlb.state = 'loading';
    var url = 'assets/' + encodeURIComponent('飞行器') + '.glb';
    fetch(url).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.arrayBuffer();
    }).then(function (ab) {
      var dv = new DataView(ab);
      if (dv.getUint32(0, true) !== 0x46546C67) throw new Error('不是 GLB');
      var jlen = dv.getUint32(12, true);
      var json = JSON.parse(new TextDecoder('utf-8').decode(new Uint8Array(ab, 20, jlen)));
      var binOff = 20 + jlen;
      var binStart = binOff + 8;              /* 跳过 BIN chunk 的 8 字节头 */
      var prim = json.meshes && json.meshes[0] && json.meshes[0].primitives && json.meshes[0].primitives[0];
      if (!prim) throw new Error('没有 primitive');
      function accOf(ai) {
        var a = json.accessors[ai];
        var bv = json.bufferViews[a.bufferView];
        var off = binStart + (bv.byteOffset || 0) + (a.byteOffset || 0);
        var comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type] || 1;
        var n = a.count * comps;
        var Ctor = a.componentType === 5126 ? Float32Array
          : a.componentType === 5125 ? Uint32Array
            : a.componentType === 5123 ? Uint16Array
              : Uint8Array;
        if (off % Ctor.BYTES_PER_ELEMENT) throw new Error('访问器未对齐');
        return { arr: new Ctor(ab, off, n), count: a.count, comps: comps };
      }
      var P = accOf(prim.attributes.POSITION);
      var geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(P.arr, 3));
      if (prim.attributes.NORMAL != null) {
        var N = accOf(prim.attributes.NORMAL);
        geo.setAttribute('normal', new THREE.BufferAttribute(N.arr, 3));
      }
      var idx = null;
      if (prim.indices != null) {
        idx = accOf(prim.indices);
        geo.setIndex(new THREE.BufferAttribute(idx.arr, 1));
      }
      /* 居中 → 机头转到 +Z（paintShip 用 makeBasis(z=机头)）→ 缩放到 8m 长 */
      geo.computeBoundingBox();
      var bb = geo.boundingBox;
      var c = bb.getCenter(new THREE.Vector3());
      geo.translate(-c.x, -c.y, -c.z);
      /* ⛔ 轴向必须**看图**定，不能猜：
         模型本身 X=机身长(1.19)、Y=翼展(0.53)、Z=高度(0.34) —— 它是 Z-up。
         上一版只做了 rotateY（把 X 转到机头），结果**翼展竖起来**，机体像一支
         立在画面里的羽毛（实机 glb-2 抓到）。正确顺序：
           ① rotateX(−90°)：Z(高) → Y(上)，Y(翼展) → −Z
           ② rotateY(−90°)：X(机身) → +Z(机头)
         两步做完才是 three 的"Y 上、+Z 机头"约定。 */
      var size = bb.getSize(new THREE.Vector3());
      var longSide = Math.max(size.x, size.y, size.z) || 1;
      geo.rotateX(-Math.PI / 2);
      geo.rotateY(-Math.PI / 2);
      var scl = 10 / longSide;
      geo.scale(scl, scl, scl);
      geo.computeBoundingSphere();
      /* 换到机体上（如果还没建，先建） */
      _ensureShip();
      if (M._shipMesh) {
        try { if (M._shipMesh.geometry) M._shipMesh.geometry.dispose(); } catch (eD1) { }
        M._shipMesh.geometry = geo;
        try { if (M._shipMesh.material) M._shipMesh.material.dispose(); } catch (eD2) { }
        /* ⛔ v160.3 修（老板「相比飞船也是（透明的）」）：材质原本是
           `color:0xb8c8d6, emissive:0x1a2c38` —— 只取几何、不取贴图，
           夜里/背光面**只剩 emissive(26,44,56)**，整艘舰几乎纯黑剪影，
           加上 FrontSide 单面，观感就是"一个黑色的洞/一层透明壳"。
           实测夜面：舰体像素亮度 ≈ 26~56，与背景天空差不到 20。
           现在：① emissive 提到 (64,88,106)——夜面也能读出机形与翼展；
                 ② DoubleSide —— 薄壳模型从内侧看不再穿透（穿透=像透明）。 */
        M._shipMesh.material = new THREE.MeshLambertMaterial({
          color: 0xdce9f4, emissive: 0x40586a, side: THREE.DoubleSide
        });
        M._shipEngine.position.set(0, 0, 0);
      }
      _shipGlb.state = 'ready';
      _shipGlb.verts = P.count;
      _shipGlb.tris = idx ? (idx.count / 3) : (P.count / 3);
      _shipGlb.len = +(longSide * scl).toFixed(2);
    }).catch(function (e) {
      _shipGlb.state = 'failed';
      _shipGlb.err = String((e && e.message) || e).slice(0, 120);
    });
  }
  M.loadShipGlb = _loadShipGlb;
  /* ============================================================
   * v158.89（老板「飞行器作为独立存在」）
   * ------------------------------------------------------------
   * 飞行器不是"玩家的一部分"，也不是"球面基的函数"：
   *   · 位置是**世界坐标** `_fly.pos`，下机后原地不动、照常渲染（v158.62 已做渲染，
   *     这里把"独立"变成可读、可测的唯一口径）；
   *   · 玩家可以走开几百米再回来 —— 距离从**飞行器自己的位置**算，不读玩家；
   *   · 登机时从 `_fly.pos` 接管（v158.68 的 6m 判定），不是从玩家位置重生。
   * 这两个出口是**唯一**的读法：HUD/探针/交互都读这里，不许各自读 `_fly.pos`。
   * ============================================================ */
  M.shipState = function () {
    var f = M._fly;
    if (!f || !f.pos || !f.head) {
      return { id: 'ship-main', exists: false, pos: null, head: null, up: null,
        phase: null, active: false, visible: false };
    }
    return {
      id: 'ship-main', exists: true,
      pos: [f.pos[0], f.pos[1], f.pos[2]],
      head: [f.head[0], f.head[1], f.head[2]],
      up: f.up ? [f.up[0], f.up[1], f.up[2]] : null,
      phase: f.phase || null,
      active: !!f.active,
      visible: !!(M._shipMesh && M._shipMesh.visible)
    };
  };
  /* 玩家 ↔ 飞行器距离：**两个口径分开给**，别混
     · arc  = 球面切向弧长（登机判定用它，和 atmo.BOARD_RANGE 同一把尺）
     · line = 三维直线（HUD 显示用它，玩家脑子里就是"多远"） */
  M.shipDistanceTo = function () {
    var f = M._fly;
    var pp = (M.playerPose ? M.playerPose() : null);
    if (!f || !f.pos || !pp || !pp.dir) return null;
    var sp = _flyVec(f.pos);
    var d3 = new THREE.Vector3(pp.dir[0], pp.dir[1], pp.dir[2]).normalize();
    var p3 = d3.clone().multiplyScalar(M.R + (pp.h || 0));
    var arc = 0;
    try {
      var a = sp.clone().normalize(), b = d3.clone();
      arc = Math.acos(Math.max(-1, Math.min(1, a.dot(b)))) * M.R;
    } catch (eD89) { arc = 0; }
    return { arc: arc, line: sp.distanceTo(p3) };
  };

  /* ============================================================
   * v158.56：飞行状态的**唯一提交出口**。
   * 正常巡航与起飞/降落程序都经这里写 fly.* + camO + 尾迹 + 战舰，
   * 避免"程序一套、巡航一套"，也保证 HUD/探针读到的永远是同一份快照。
   * ============================================================ */
  function _commitFlight(fly, pos, head, bank, dt) {
    var radial = pos.clone().normalize();
    /* ============================================================
     * v158.58：**相机尾向滞后跟随**（老板「AD 不再改变相机朝向」）。
     * ------------------------------------------------------------
     * 旧版相机位置 = shipPos − head×BACK，head 一转相机的世界位置立刻
     * 绕过去 → 画面跟着转，"看着像星球在转"。现在尾向单独存一份
     * `fly.camTail`，按 FLY_CAM_TURN(2.2 rad/s) 朝 −head 追：
     * 偏航率 1.5 < 跟随 2.2 时仍会追上（不会永久落后），但急转瞬间相机
     * 明显慢半拍，于是**飞行器在画面里先偏出去**，转向看得见。
     * 尾向恒投影在切平面内 —— 否则 A/D 会把它带出地表平面，相机钻地下。
     * ============================================================ */
    var _dtC = Math.max(0.001, Math.min(0.12, dt || 0.016));
    var _want = head.clone().negate();
    _want.addScaledVector(radial, -_want.dot(radial));
    if (_want.lengthSq() < 1e-8) _want.copy(radial).negate();
    _want.normalize();
    if (!fly.camTail) fly.camTail = [_want.x, _want.y, _want.z];
    var _ct = _flyVec(fly.camTail);
    if (_ct.lengthSq() < 1e-8) _ct.copy(_want);
    _ct.normalize();
    var _kC = (M.FLY_CAM_TURN || 4.0) * _dtC;
    if (_kC > 1) _kC = 1;
    _ct.lerp(_want, _kC);
    if (_ct.lengthSq() < 1e-8) _ct.copy(_want);
    _ct.normalize();
    fly.camTail = [_ct.x, _ct.y, _ct.z];
    fly.pos = [pos.x, pos.y, pos.z];
    fly.head = [head.x, head.y, head.z];
    /* v160.4：牛顿模型下**速度方向独立于机头**（机头是"追"航迹的那个），
       这里不能再无条件写 head —— 否则 vdir 每帧被姿态覆盖，侧推立刻失效。 */
    var _vdW = (M.FLY_MODEL === 'newton' && fly.vdir) ? fly.vdir : [head.x, head.y, head.z];
    fly.vel = [_vdW[0], _vdW[1], _vdW[2]];    /* 速度方向（单位向量；旧口径=机头） */
    fly.up = [bank.x, bank.y, bank.z];
    M._bankAngle = Math.acos(Math.max(-1, Math.min(1, bank.dot(radial)))) * 180 / Math.PI;
    fly.active = true;
    /* v158.65：机位地面下限的**唯一来源**。placeCamera 有硬规矩"每帧不许读地形"
       （§243①e / §589ab），所以地形采样放在这里缓存一次，相机只读数字。 */
    try {
      var _rdF = pos.clone().normalize();
      fly.floorR = (M.camFloorAt ? (M.camFloorAt([_rdF.x, _rdF.y, _rdF.z]) || 0) : 0);
    } catch (eFR65) { fly.floorR = 0; }
    M._flyNav = M._flyNavState();
    var _nr = pos.length();
    camO.dist = _nr;
    try { _zoomTarget = _nr - R; _zoomLastT = 0; } catch (eZ) { }
    var _ndF = pos.clone().multiplyScalar(1 / Math.max(1e-6, _nr));
    camO.dir = [_ndF.x, _ndF.y, _ndF.z];
    camO.yaw = Math.atan2(_ndF.x, _ndF.z);
    camO.pitch = Math.asin(Math.max(-1, Math.min(1, _ndF.y)));
    camO.quat = null; camO._euler = null;
    var _now = Date.now();
    /* ⛔ v158.57 退役：尾迹采样（见 M._fly 上方墓碑）。 */
    _ensureShip();
    _paintShip();
    try { M._lastAct = _now; } catch (eT) { }
  }

  /* ============================================================
   * v158.56：起飞 / 降落程序（老板「设置飞行器的起飞降落程序」）。
   * ------------------------------------------------------------
   * 程序期间**接管位姿**，玩家输入不打断（"程序"就该是程序）：
   *   takeoff 0→1：速度 0→FLY_TAKEOFF_V 平滑抬升，机头锁定起飞方向推进
   *                （真爬升的弧线，不是电梯直上）；到点切 cruise。
   *   landing 0→0.35：机头压向球心、速度归零；
   *           0.35→1：沿径向插值降到地表眼高；到点交回地表层（surfaceMode）。
   * 两者都经 _commitFlight，落点/朝向与巡航完全同构。
   * ============================================================ */
  function _tickProgram(dt) {
    var fly = M._fly;
    if (!fly || !fly.pos || !fly.head) return false;
    var pos = _flyVec(fly.pos), head = _flyVec(fly.head);
    var radial = pos.clone().normalize();
    fly.phaseT = (fly.phaseT || 0) + dt;
    var bank = fly.up ? _flyVec(fly.up).normalize() : radial.clone();
    if (fly.phase === 'takeoff') {
      var T = M.FLY_TAKEOFF_T || 2.4;
      var k = Math.min(1, fly.phaseT / T);
      /* v158.65：**先拔高、再前进**（见常量区 FLY_TAKEOFF_LIFT 注释）。
         · 竖直段：半径按 smoothstep 抬 LIFT 米，速度为 0 —— 机头水平但不推；
         · 前进段：k 过 LIFT_K 之后速度才平滑接上，避免"贴地推"撞山；
         · 地形兜底：任何一帧机体中心都不得低于 地表+FLY_TAKEOFF_CLEAR。 */
      var _lk = M.FLY_TAKEOFF_LIFT_K || 0.45;
      var _lkE = Math.min(1, k / _lk);
      _lkE = _lkE * _lkE * (3 - 2 * _lkE);
      var _fwE = Math.max(0, (k - _lk) / Math.max(0.05, 1 - _lk));
      _fwE = _fwE * _fwE * (3 - 2 * _fwE);
      /* ⚠️ 基准必须是**起飞起点**的半径常量：首版这里取 `fly.holdR`，
         而下面每帧都会把 holdR 更新成当前半径 → `_rWant` 每帧又加一次
         LIFT，2.4 秒把机推到 2900m（实测 altR 314→2907）。 */
      var _r0t = (fly.takeoffR0 != null) ? fly.takeoffR0 : pos.length();
      fly.v = (M.FLY_TAKEOFF_V || 62) * _fwE;
      var lh = fly.launchHead ? _flyVec(fly.launchHead).normalize() : head.clone();
      head.copy(lh);
      pos.addScaledVector(head, fly.v * dt);
      var _rWant = _r0t + (M.FLY_TAKEOFF_LIFT || 16) * _lkE;
      if (pos.length() < _rWant) pos.setLength(_rWant);
      var _rdT = pos.clone().normalize();
      var _trT = 0;
      try {
        _trT = (M.camFloorAt ? M.camFloorAt([_rdT.x, _rdT.y, _rdT.z]) : 0) || 0;
      } catch (eTT65) { _trT = 0; }
      if (_trT > 0) {
        var _rFloor = _trT + (M.FLY_TAKEOFF_CLEAR || 1.2);
        if (pos.length() < _rFloor) pos.setLength(_rFloor);
      }
      fly.holdR = pos.length();
      bank.lerp(radial, Math.min(1, 2.2 * dt)).normalize();
      bank.addScaledVector(head, -bank.dot(head)).normalize();
      if (k >= 1) { fly.phase = 'cruise'; fly.phaseT = 0; fly.takeoffR0 = null; }
    } else if (fly.phase === 'landing') {
      var _r0 = (fly.landR0 != null) ? fly.landR0 : pos.length();
      /* v158.57：落点按**地形高**算（与巡航下限同一口径），否则山里"落地"。 */
      var _terrL = 0;
      try {
        _terrL = (M.camFloorAt ? M.camFloorAt([radial.x, radial.y, radial.z]) : 0) || 0;
      } catch (eTL57) { _terrL = 0; }
      var _r1 = Math.max(R + (M.SURF_EYE || 1.7) * 1.5, _terrL + (M.SURF_EYE || 1.7));
      /* ============================================================
       * v158.68（老板「登陆时飞行器的速度应先降为 0」「机身应平行下降，
       *   怎么机头向下了」）
       * ------------------------------------------------------------
       * 旧版两句就是病根：
       *   ① `head.lerp(_down, 3.0*dt)` 把机头压向**球心** → 机头朝下俯冲；
       *   ② 速度只按 2.6/s 缓慢衰减 + 位置仍沿机头推进 → 边俯冲边前进。
       * 现在拆三段：
       *   · 停车段（前 FLY_LAND_STOP_T=1.0s）：速度一阶收到 0，机头**保持水平**
       *     （沿降落前记下的 landHead），残余速度只做短距离前移；
       *   · 下降段：纯垂直（半径收敛到落点），机头仍水平 —— 这就是"平行下降"；
       *   · 落地判据：半径差 <0.4m 且已过停车段。
       * ============================================================ */
      var _VZ = M.FLY_LAND_STOP_T || 1.0;
      if (fly.landV0 == null) fly.landV0 = Math.max(0, fly.v || 0);
      var _kk = Math.min(1, (M.FLY_LAND_STOP_K || 3.4) * dt);
      fly.v = (fly.v || 0) + (0 - (fly.v || 0)) * _kk;
      if (Math.abs(fly.v) < 0.06) { fly.v = 0; fly.vt = 0; }   /* v158.74：指令速度同步清 */
      /* 机头：朝 landHead 收敛（水平、原朝向），绝不朝球心 */
      var _lhL = fly.landHead ? _flyVec(fly.landHead).normalize() : head.clone();
      var _pkL = pos.clone().normalize();
      _lhL.addScaledVector(_pkL, -_lhL.dot(_pkL));
      if (_lhL.lengthSq() < 1e-6) _lhL.copy(head);
      _lhL.normalize();
      head.lerp(_lhL, Math.min(1, 3.6 * dt));
      head.normalize();
      /* 残余前移交给后面统一的速度段（`pos.addScaledVector(head, fly.v*dt)`）——
         这里再推一次就是双倍位移（首版实测：停车段还在往前窜）。 */
      /* 垂直下降：停车段之前不动，之后一阶收敛 + 最小下沉率兜底 */
      var _curR = pos.length();
      if (fly.phaseT >= _VZ * 0.55) {
        var _kD = Math.min(1, (M.FLY_LAND_DOWN_K || 1.9) * dt);
        var _nr = _curR + (_r1 - _curR) * _kD;
        var _minStep = (M.FLY_LAND_SINK || 26) * 0.30 * dt;
        if (_curR - _nr < _minStep && _curR - _r1 > _minStep * 2) _nr = _curR - _minStep;
        if (_nr < _r1) _nr = _r1;
        pos.setLength(_nr);
      }
      bank.lerp(radial, Math.min(1, 2.6 * dt)).normalize();
      bank.addScaledVector(head, -bank.dot(head));
      if (bank.lengthSq() < 1e-8) bank.copy(radial);
      bank.normalize();
      var _k2 = Math.min(1, fly.phaseT / Math.max(0.6, _VZ + 1.2));
      if ((pos.length() - _r1) < 0.45 && fly.phaseT > _VZ * 0.9) {
        /* ============================================================
         * v158.59（老板「地面不要切换成人。做一个飞行器着陆，然后出来之后
         *   才是人」「不允许有高空和地面之分，这是一个连续的空间」）
         * ------------------------------------------------------------
         * 旧版落地即 `surfaceMode(true)`：人瞬间出现、飞行器消失、
         * 相机跳到地表机位 —— 这就是 60-40 段"跳变"的终点。
         * 现在落地只是**把飞行器停在地上**：phase=landed、飞行器保留、
         * 相机仍在机尾。人要**主动下机**（空格）才出现，
         * 进地表只有一个入口 M.flyExit()。
         * ============================================================ */
        fly.phase = 'landed'; fly.phaseT = 0; fly.v = 0; fly.vt = 0;
        fly.pitchAbs = null; fly.right = null;   /* v158.77：落地后重锚俯仰累计角与右轴 */
        fly.sink = 0;
        /* v158.59：停放姿态 —— 机头回水平（沿降落前的朝向），机体 up 回径向。
           否则机头仍朝下，飞行器是"倒插在土里"的。 */
        var _pk2 = pos.clone().normalize();
        var _ph2 = fly.landHead ? _flyVec(fly.landHead) : head.clone();
        _ph2.addScaledVector(_pk2, -_ph2.dot(_pk2));
        if (_ph2.lengthSq() < 1e-6) _ph2.crossVectors(_pk2, new THREE.Vector3(0, 1, 0));
        if (_ph2.lengthSq() < 1e-6) _ph2.set(1, 0, 0);
        _ph2.normalize();
        head.copy(_ph2);
        bank.copy(_pk2);
        _commitFlight(fly, pos, head, bank, dt);
        fly.active = false;          /* v158.63：停稳即交还操纵对象（人还在机上，等 F 下机） */
        _paintShip();
        try { if (GAME.ui && GAME.ui.toast) GAME.ui.toast('🛬 已着陆 · 按 F 下机'); } catch (eLS) { }
        return true;
      }
    }
    /* v158.57：程序自己管半径，同步 holdR/pitch —— 交回巡航时高度从落点
       接着算，不会因为 holdR 是旧值而跳一下。 */
    fly.holdR = pos.length();
    fly.pitch = Math.asin(Math.max(-1, Math.min(1, head.dot(radial))));
    fly.sink = 0;
    _commitFlight(fly, pos, head, bank, dt);
    return true;
  }

  function _tickFlight(dt) {
    var fly = M._fly || (M._fly = { v: 0, pos: null, head: null, vel: null, active: false,
                                    climb: 0 });
    var keys = (GAME && GAME._flyKeys) || null;
    /* ============================================================
     * v158.61（老板「现在感觉走在空中」的真身之一）
     * ------------------------------------------------------------
     * 地表/跟随 = 走路态：战舰收起、速度清零。
     * ⚠️ 必须把 **phase === 'dock'（已下机）** 也算进来 —— 下机时
     *   `flyExit` 把 phase 置 dock、active 置 false 并 surfaceMode(true)，
     *   但下一帧本函数先于 placeCamera 运行，如果不在这里拦，就会把
     *   active 又置回 true；于是 placeCamera 的 `_onShip` 恒真、
     *   `_surfNow` 恒 false —— **地表层永远建不起来**，玩家一直站在
     *   球面图集上（纯色地块），看起来就是"走在空中"。
     * ============================================================ */
    if (M._surf || M.FOLLOW || fly.phase === 'dock') {
      /* ============================================================
       * v159.0（老板「仍然没有看到飞行器，不是相机的问题」）
       * ------------------------------------------------------------
       * 实测 DOCK 态 `M._shipMesh === null` —— **机体 mesh 根本没建**。
       *   原因：`_ensureShip()` 只在 `_commitFlight` / 起飞 / 登机里调，
       *   而停放态走本分支直接 return，一次都没走到。
       * 后果：玩家站在地上看不到飞行器，也不知道该走向哪里按 F 登机。
       * ============================================================ */
      _ensureShip();
      /* ============================================================
       * v158.97：停放态也要有一个**地面位置**。
       * ------------------------------------------------------------
       * 上一版默认相位改成 dock 之后暴露出来的洞：pos 的初始化只写在
       * "飞行态"分支里（用相机方向 × 轨道距离 870m），dock 走的是本分支、
       * 直接 return —— 于是 pos 恒为 null，机体根本画不出来。
       * 落位口径：玩家脚下；人物还没就位时取相机方向投影到地表（R+地面高+1.6m）。
       * ============================================================ */
      /* v160.0：停机位要**跟着玩家走**。原来只在 `!fly.pos` 时落一次 ——
         首帧玩家位姿还没就绪（用了相机方向），于是飞机停在 100 多米外，
         落位后又永远不更新（实测 camera→ship 106m，机体在屏幕右侧外）。 */
      var _ppk0 = (M.playerPose ? M.playerPose() : null);
      var _wantPark = null;
      if (_ppk0 && _ppk0.dir) {
        var _u0p = new THREE.Vector3(_ppk0.dir[0], _ppk0.dir[1], _ppk0.dir[2]).normalize();
        /* v160.0b：停机位放在**相机正前方 12m**，不是"侧前方"。
           实测侧前方 8m 时：相机在玩家身后 6.9m、FOV 42°，侧向 8m 的张角 49°
           > 半视角 21° → 机体投影 NDC x=1.41，**在屏幕右侧外面**
           （数据上 visible/inScene 全对，画面上就是"没有飞机"）。
           放到正前方：一进地图就在画面中央。 */
        var _fw0 = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
        _fw0.addScaledVector(_u0p, -_fw0.dot(_u0p));      /* 投到切平面 */
        if (_fw0.lengthSq() < 1e-6) {
          _fw0.set(0, 1, 0).cross(_u0p);
          if (_fw0.lengthSq() < 1e-6) _fw0.set(1, 0, 0);
        }
        _fw0.normalize();
        _wantPark = _u0p.clone().addScaledVector(_fw0, 15 / R).normalize();
      }
      if (fly.pos && _wantPark) {
        var _cur = _flyVec(fly.pos);
        var _cl = _cur.length() || 1;
        var _ang = Math.acos(Math.max(-1, Math.min(1, (_cur.x * _wantPark.x + _cur.y * _wantPark.y + _cur.z * _wantPark.z) / _cl)));
        if (_ang * R > 6) fly.pos = null;      /* 与玩家错了 6 米以上 → 重新落位 */
      }
      if (!fly.pos) {
        var _v0 = _wantPark ? _wantPark.clone() : (function () {
          var d = camO.dir || [0, 1, 0];
          return new THREE.Vector3(d[0], d[1], d[2]);
        })();
        if (_v0.lengthSq() < 1e-8) _v0.set(0, 1, 0);
        _v0.normalize();
        /* v160.0：停机位再往**侧前方 8m** 让开 —— 原来落在玩家脚下，
           落地视角里机翼直接罩住镜头（11 米长的机体贴着人）。 */
        var _t0 = new THREE.Vector3(0, 1, 0).cross(_v0);
        if (_t0.lengthSq() < 1e-6) _t0.set(1, 0, 0);
        _t0.normalize();
        var _p0 = _v0.clone().addScaledVector(_t0, 8 / R).normalize();
        var _gh0 = M._groundAtUnit ? (M._groundAtUnit([_p0.x, _p0.y, _p0.z]) || 0) : 0;
        /* v160.0c（老板第 7.3 条「飞行器落地会压建筑（没有避让）」）：
           停机改为**悬浮停靠**（离地 3.5m）—— 它本来就是飞船，不是汽车；
           1.6m 时机身会插进城里 3~4 米高的建筑（实测截图：机腹压在蓝色塔上）。
           真正的"逐格避让"需要建筑占位查询（地图里建筑是城市级装饰，没有格索引），
           这里先保证**任何地形上都不穿模**，逐格避让记入待办。 */
        var _r0 = R + _gh0 + 5.0;
        fly.pos = [_p0.x * _r0, _p0.y * _r0, _p0.z * _r0];
        /* ⚠️ head 与 up 必须**正交**：`_p0` 已经带了 12m 切向分量，直接当 up 会
           与 head（切向）斜交 → 画出来的机体是"斜插进地里"的姿态（实测截图：
           机头朝上 45°，机身压在建筑上）。up 用**径向**（正交于任何切向），
           head 用相机前向。 */
        fly.head = [_fw0.x, _fw0.y, _fw0.z];
        fly.vel = [_fw0.x, _fw0.y, _fw0.z];
        fly.up = [_u0p.x, _u0p.y, _u0p.z];
      }
      if (fly.v) { fly.v = 0; fly.vt = 0; }
      if (fly.active) fly.active = false;
      if (fly.aim) fly.aim = null;                       /* v158.56：鼠标指示随飞行态作废 */
      if (fly.phase !== 'dock') { fly.phase = 'dock'; fly.phaseT = 0; }
      fly.autoLand = 0;                                  /* v158.57：落地后清自动着陆标记 */
      fly.sink = 0;
      if (M._flyCrossOn) {
        M._flyCrossOn = false;
        try { if (GAME.ui && GAME.ui.renderFlyCross) GAME.ui.renderFlyCross(0, 0, false); } catch (eC0) { }
      }
      /* v158.63：人已下机（_surf/dock）时这里会**早退**，停放中的机体转向
         必须在本分支里消费 —— 否则"长按指引航向"落地后一次都不会转。 */
      _parkTurn(dt);
      _paintShip();
      return false;
    }
    dt = Math.max(0.001, Math.min(0.12, dt || 0.016));
    var l = !!(keys && keys.left), r = !!(keys && keys.right),
        u = !!(keys && keys.up), dn = !!(keys && keys.down),
        w = !!(keys && keys.w), s = !!(keys && keys.s),
        a = !!(keys && keys.a), d = !!(keys && keys.d),
        q = !!(keys && keys.q), e = !!(keys && keys.e);   /* v158.66：Q/E 翻滚 */
    if (!fly.pos || !fly.head || !fly.vel) {
      var _dd = camO.dist;
      /* v158.52 · 启动瞬态兜底：camO.dir 在首帧 placeCamera 之前是 null，
         旧版直接读 camO.dir[0] 会抛 "Cannot read properties of null"（探针①抓出）。
         用 yaw/pitch 反推等价单位方向（与下面 6662-6663 的反算同式），
         保证首帧就有合法 pos/head/vel，不依赖相机状态机先跑过一轮。 */
      var _dir0 = (camO.dir && camO.dir.length === 3) ? camO.dir : [
        Math.sin(camO.yaw) * Math.cos(camO.pitch),
        Math.sin(camO.pitch),
        Math.cos(camO.yaw) * Math.cos(camO.pitch)
      ];
      fly.pos = [_dir0[0] * _dd, _dir0[1] * _dd, _dir0[2] * _dd];
      var _rv = new THREE.Vector3(_dir0[0], _dir0[1], _dir0[2]);
      var _hv = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion).normalize();
      _hv.addScaledVector(_rv, -_hv.dot(_rv));
      if (_hv.lengthSq() < 1e-8) {
        _hv = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), _rv);
        if (_hv.lengthSq() < 1e-8) _hv.set(1, 0, 0);
      }
      _hv.normalize();
      fly.head = [_hv.x, _hv.y, _hv.z];
      fly.vel = [_hv.x, _hv.y, _hv.z];
      fly.up = [_rv.x, _rv.y, _rv.z];   /* v158.53：机体"上"初始 = 径向背向星球 */
    }
    /* v158.56：起飞/降落程序期间由程序接管位姿，玩家输入不打断。 */
    if (fly.phase === 'takeoff' || fly.phase === 'landing') {
      return _tickProgram(dt);
    }
    /* v158.59：已着陆 = 停在原地（不推进、不下沉、不响应方向键），
       等玩家下机或再次起飞。相机仍在机尾，画面不动。
       v158.62：**已登机但未起飞（boarded）同样冻结** —— 人在机上，但机还在
       地面上，不该被 W/S 推着滑、也不该受引力下沉；起降只走 R。
       v158.63：冻结不等于"完全不动" —— 地面长按左键给出的**目标机头**
       `fly.parkWant` 在这里按 FLY_PARK_RATE 缓慢转过去（老板「方向只能缓慢
       转动」）：停放中的机体会在地上慢慢摆正，而不是"啪"地转过去。 */
    if (fly.phase === 'landed' || fly.phase === 'boarded') {
      /* v159.0：冻结态也要刷新**离地读数** —— `fly.agl` 原来只在 cruise 分支里赋值，
         落地后 HUD 会一直显示"最后一个巡航高度"（实测停在 37m 不归零，
         玩家读成"没落下来 / 开不进星球"）。 */
      if (fly.pos) {
        try {
          var _rd1 = _flyVec(fly.pos).normalize();
          var _fl1 = (M.camFloorAt ? M.camFloorAt([_rd1.x, _rd1.y, _rd1.z]) : 0);
          if (_fl1 > 0) fly.agl = Math.max(0, _flyVec(fly.pos).length() - _fl1);
        } catch (eAgl1) { }
      }
      fly.v = 0; fly.vt = 0; fly.stopCmd = 0; fly.sink = 0; fly.turnRate = 0; fly.altRate = 0;
      fly.aim = null; fly.aimPitch = null;      /* v158.63：地面上不残留"目标航向" */
      fly.rateYaw = 0; fly.ratePitch = 0; fly.rateRoll = 0; fly.nx = 0; fly.ny = 0;
      _parkTurn(dt);                            /* 地面指引：机头缓慢转向 parkWant */
      var _lp2 = _flyVec(fly.pos), _lh2 = _flyVec(fly.head).normalize();
      var _lrad2 = _lp2.clone().normalize();
      var _lb2 = fly.up ? _flyVec(fly.up).normalize() : _lrad2.clone();
      _lb2.addScaledVector(_lh2, -_lb2.dot(_lh2));
      if (_lb2.lengthSq() < 1e-8) _lb2.copy(_lrad2);
      _lb2.normalize();
      _commitFlight(fly, _lp2, _lh2, _lb2, dt);
      /* v158.63：_commitFlight 无条件把 active 置 true，但地面停放时"操纵对象"
         必须回到人物（landed）或只是"人坐在机上但输入冻结"（boarded）——
         否则 F 登机/下机会被 `if (f.active) return false` 直接挡掉。 */
      fly.active = (fly.phase === 'boarded');
      return false;
    }
    var pos = _flyVec(fly.pos), head = _flyVec(fly.head);
    var radial = pos.clone().normalize();
    /* ⛔ v158.56（老板「在高空，不再由滚轮调整高度」）：飞行态不再消费
       _zoomTarget —— 高度只由飞行方向决定，滚轮入口在 wheel 里直接 return。
       旧段「先消费滚轮目标、再叠加 ↑↓ 改半径」整条退役。 */
    /* ① 速度标量：W/S、↑/↓、←/→ 全进同一条速度通道（老板「Ws和上下为加减速」）。
       无输入恒速（牛顿第一定律）；↑↓ 不再是电梯（FLY_CLIMB 退役）。 */
    /* ============================================================
     * v158.68（老板「加减速太迅猛了，1-5 每点击增减 1，6-10 为 2，
     *   11-20 为 3，后续为 5」）
     * ------------------------------------------------------------
     * 旧版连续加速 FLY_ACCEL=48 m/s²：按住 2.5 秒到 120，点一下就窜。
     * 现在改成**档位脉冲**：按住每 FLY_THR_TICK(0.14s) 走一档，增量取
     *   atmo.tier(本次链上第几次) = 1,1,1,1,1,2,2,2,2,2,3×10,5…
     * 松手清 thrN → "点一下"永远是 +1；按住才逐级变重。
     * ============================================================ */
    /* ============================================================
     * v158.70（老板「将加减速和 WS 区分开：Q 加速、E 减速」「基座要稳」）
     * ------------------------------------------------------------
     * 旧版油门吃 W/S/↑/↓/←/→ **五个键**——"五个键抢一个通道"，手感取决于
     *   你按了哪个，这就是稳不下来的根源。
     * 现在输入只有一个入口：GAME.flyctl.read(keys) → { thr, yaw }。
     *   油门 = Q/E，方向 = A/D，其余键**明确不参与**（写进规范，不是靠默契）。
     * 档位推进也交给模块的纯函数 step()，map3d 只加 dv。
     * ============================================================ */
    var _FC70 = (GAME.flyctl) || null;
    var _in70 = _FC70 ? _FC70.read(keys)
      : { thr: (q && !e) ? 1 : ((e && !q) ? -1 : 0),
          yaw: (a && !d) ? 1 : ((d && !a) ? -1 : 0),
          pitch: (w && !s) ? 1 : ((s && !w) ? -1 : 0) };
    /* ============================================================
     * v158.72（老板「飞行中 WS 是上下……不是高度上下，而是飞行方向朝向。
     *   无干预时绕星球飞行，玩家一介入，以玩家为准」）
     * ------------------------------------------------------------
     * pitch 通道 = **手动俯仰**（rad，抬头为正）：
     *   · 按住以 PITCH_RATE(0.6 rad/s ≈34°/s) 累积，夹在 ±PITCH_MAX(51°)；
     *   · 松手按 τ≈1.6s 缓慢回平（不抢手），3 秒后由 levelMix 贴地形；
     *   · 它只改"机头朝向"，高度是由朝向推出来的（见下面高度段）——
     *     所以玩家感受到的是"我在往上飞"，不是"电梯在升"。
     * 无输入 = pitchMan 归零 = 机头沿切平面 = **绕星球平飞**。
     * ============================================================ */
    var _pitchIn = _in70.pitch || 0;
    if (_pitchIn !== 0) {
      var _pr72 = (_FC70 && _FC70.PITCH_RATE) || M.FLY_PITCH_MAN_RATE || 0.6;
      /* ============================================================
       * v158.75（老板第 4 条「上下有界限。取消界限，可以前后连续翻滚任意角度」）
       * ------------------------------------------------------------
       * 旧口径把 pitchMan 夹在 ±0.9 rad（±51.6°）—— 抬到那儿就到顶了。
       * 现在夹在 ±π，并且**每转满一圈就折回 2π**（旋转上等价）：
       *   · 按住 W 可以一路抬头 → 过顶 → 倒飞 → 再翻回来（连续筋斗）；
       *   · 折回只影响这个"目标偏移"的表示，不影响机头朝向（2π 旋转是恒等）；
       *   · 松开后按 τ 衰减，机头自己回平 —— 与"配平"那条纪律不冲突。
       * 只取消**俯仰**的界限；高度上下限（离地 4m / H_GRAV）仍由高度通道管。
       * ============================================================ */
      /* ============================================================
       * v158.77（老板第 1 条「飞行器无法前后连续翻转……我猜又是一个正负坐标的
       *   跃变导致画面瞬间跳到相反方向的同角度」）
       * ------------------------------------------------------------
       * 老板猜对了。v158.75 为了"状态别无限增长"做了 `±π 折回 2π`：
       *   转到 180° 那一刻 pitchMan 从 +π 直接变 −π —— **旋转上等价，但作为
       *   目标值不等价**：目标突然反向，伺服立刻朝反方向转，画面就是"翻到
       *   一半又弹回同角度"。
       * 现在：**不折回**，pitchMan 就是连续累计角；只在 ±64π（32 圈）处做一次
       *   软钳制防止浮点无限增长（那时早已远超出玩家会转的圈数）。
       * 真正的连续性由 `pitchAbs`（实际俯仰累计角）保证 —— 见下面姿态段。
       * ============================================================ */
      var _pmax72 = (_FC70 && _FC70.PITCH_MAX) || M.FLY_PITCH_MAN_MAX || Math.PI;
      var _pmaxAbs = Math.max(_pmax72, Math.PI) * 64;
      fly.pitchMan = (fly.pitchMan || 0) + _pitchIn * _pr72 * dt;
      if (fly.pitchMan > _pmaxAbs) fly.pitchMan = _pmaxAbs;
      if (fly.pitchMan < -_pmaxAbs) fly.pitchMan = -_pmaxAbs;
      /* 越过 ±90° 之后 asin 无法再逼近目标 —— 那正是"翻过去"的那一段，
         速率不能只有配平档（63°/s 会让一个筋斗要 6 秒），单独给 LOOP 档。 */
      fly.levelAt = Date.now();          /* 玩家在动姿态 → 重置"3 秒配平"计时 */
    } else if (fly.pitchMan) {
      /* ============================================================
       * v158.77（老板第 2 条「高空飞行，玩家已经操作向下了，为什么还要强制
       *   飞行器与地面平行。如果 5 秒内无操作，再根据当前情况再判断要不要调整
       *   水平。以玩家操作为主」）
       * ------------------------------------------------------------
       * 旧口径：一松手就按 τ=1.6s 衰减 —— 玩家压了 20° 俯冲，两秒后机头自己
       *   抬回水平，等于"抢杆"。
       * 现在分两种高度：
       *   · 近地（AGL ≤ FLY_LOW_ZONE）：**保持老口径**（贴地飞行必须收敛，
       *     否则会一头扎进山里）；
       *   · 高空：**不衰减**。只有当"5 秒无操作 且 偏角很小(<12°)"时，
       *     才把它当成手抖抹掉；大角度俯冲/爬升一律保留玩家选择。
       * 这两条合起来就是"以玩家操作为主，5 秒后再判断"。
       * ============================================================ */
      var _aglP77 = (fly.agl != null) ? fly.agl : 999;
      var _lowP77 = _aglP77 <= (M.FLY_LOW_ZONE || 60);
      var _idle77 = ((Date.now() - (fly.levelAt || 0)) / 1000);
      var _small77 = Math.abs(fly.pitchMan) < 0.21;      /* 12° */
      if (_lowP77 || (_idle77 > (M.FLY_HOLD_AFTER || 5) && _small77)) {
        var _ptau = (_FC70 && _FC70.PITCH_TAU) || M.FLY_PITCH_MAN_TAU || 1.6;
        fly.pitchMan *= Math.exp(-dt / Math.max(0.2, _ptau));
        if (Math.abs(fly.pitchMan) < 0.01) fly.pitchMan = 0;
      }
    }
    /* v158.74（第 6 条）：档位脉冲现在写**指令速度 vt**，实际速度 v 由下面的
       伺服段按加速度上限追随 —— 这就是"档位是意图、速度是物理结果"。 */
    if (fly.vt == null || !isFinite(fly.vt)) fly.vt = fly.v || 0;
    var _thrIn = _in70.thr;
    if (_thrIn !== 0) {
      fly.thrIdle = 0;
      fly.stopCmd = 0;                 /* 给了油门 = 取消"停车"指令 */
      if (_FC70) {
        var _st70 = _FC70.step({ t: fly.thrT, n: fly.thrN }, _thrIn, dt);
        fly.vt += _st70.dv;
        fly.thrT = _st70.t;
        fly.thrN = _st70.n;
      } else {
        fly.thrT = (fly.thrT || 0) + dt;
        var _tickT = M.FLY_THR_TICK || 0.14;
        var _guard = 0;
        while (fly.thrT >= _tickT && _guard++ < 24) {
          fly.thrT -= _tickT;
          fly.thrN = (fly.thrN || 0) + 1;
          var _tier = (GAME.atmo && GAME.atmo.tier) ? GAME.atmo.tier(fly.thrN) : 1;
          fly.vt += _thrIn * _tier;
        }
      }
    } else {
      /* v158.70：松手不清档位链，先记空闲时间；超过连击窗口(0.45s)才归零。
         理由：连点三下 Q 应该和按住 0.42s 得到一样的结果，否则手感会飘。 */
      fly.thrT = 0;
      fly.thrIdle = (fly.thrIdle || 0) + dt;
      if (fly.thrIdle > ((GAME.flyctl && GAME.flyctl.COMBO_HOLD) || M.FLY_COMBO_HOLD || 0.45)) {
        fly.thrN = 0;
      }
    }
    /* ============================================================
     * v159.0（老板第 1 条「取消地面上速度与高度的绑定」）
     * ------------------------------------------------------------
     * v158.99 把"速度定高度"收成了 altLock 单出口，但**改油门仍会重新配平**
     *   —— 本质还是绑定。现在彻底断：地面带高度**只**由 W/S（姿态通道）和
     *   禁飞区下限决定，速度再怎么变都不碰高度。
     *   altLock 只在"进入巡航的第一帧"配平一次（见下方 _curAgl < _aglCap 分支），
     *   其它时候永远为已锁定的值。
     * ============================================================ */
    /* v160.0：下限由**机型属性**决定（默认 0 = 不许倒飞，见 M.shipSpec） */
    var _spec = M.shipSpec ? M.shipSpec() : { vmax: 80, vback: 48, reverse: false };
    var _vmax = _spec.vmax, _vmin = _spec.reverse ? -(_spec.vback) : 0;
    /* ============================================================
     * v158.74（第 6 条）：**物理伺服** —— 指令速度 → 实际速度
     * ------------------------------------------------------------
     * 顺序（每一步都有物理含义，不许合并）：
     *   ① 指令夹紧到 [−BACK_MAX, MAX]：撞到第一宇宙速度留痕（capHit）；
     *   ② 阻力：大气 1/s 线性衰减、真空 0 —— 只有"没有油门"时才吃阻力
     *      （有油门时是发动机在对抗阻力，不该同时再扣一次）；
     *   ③ 伺服：v 以 ACCEL/BRAKE 上限逼近 vt（加速 7、减速 9 m/s²）；
     *   ④ 死区：|v| 已经很小且没有输入 → 归零（避免 0.003 的残速让
     *      HUD 一直显示 1 m/s）。
     * 左键停车 = 把 vt 置 0（见 mousedown），于是减速必然经过 ②③ 两段，
     * 而不是"啪一下归零"。
     * ============================================================ */
    var _vtBefore = fly.vt;
    fly.vt = Math.max(_vmin, Math.min(_vmax, fly.vt));
    if (Math.abs(fly.vt - _vtBefore) > 1e-6) { fly.capHit = 1; fly.capT = 0; }
    else {
      fly.capT = (fly.capT || 0) + dt;
      if (fly.capT > 0.8) fly.capHit = 0;
    }
    if (_thrIn === 0 && fly.stopCmd !== 1) {
      var _dragK = (fly.zone === 'space') ? (M.FLY_DRAG_SPACE || 0) : (M.FLY_DRAG_AIR || 0);
      if (_dragK > 0) {
        /* ⚠️ 阻力必须**同时**作用在指令速度上：只减 v 的话，下面的伺服会在同一帧
           把 v 拉回 vt（实测松手 1 秒速度一点没掉）。物理含义也对：发动机一关，
           "引擎想要的速度"就等于当前速度，然后一起被空气拖慢。 */
        var _dk = Math.min(1, _dragK * dt);
        fly.v -= fly.v * _dk;
        fly.vt -= fly.vt * _dk;
      }
    }
    var _dv = fly.vt - fly.v;
    var _aMax = (_dv >= 0 ? (M.FLY_ACCEL_PHYS || 7) : (M.FLY_BRAKE_PHYS || 9)) * dt;
    if (Math.abs(_dv) <= _aMax) fly.v = fly.vt;
    else fly.v += (_dv > 0 ? _aMax : -_aMax);
    /* 停车指令完成 → 清标记（否则 HUD 一直显示"刹车中"） */
    if (fly.stopCmd === 1 && Math.abs(fly.v) < 0.05) { fly.v = 0; fly.vt = 0; fly.stopCmd = 0; }
    if (!r && !l && !w && !s && !u && !dn && Math.abs(fly.v) < 0.01) { fly.v = 0; fly.vt = 0; }
    /* v158.63：油门方向 —— 低空时它同时是**竖直通道**（加速爬升 / 减速下降） */
    var _thrDir = (w || u || r) ? 1 : ((s || dn || l) ? -1 : 0);
    /* ② ⛔ v158.56 退役：↑↓ 改海拔（"电梯"语义）。去向：速度通道见 ①。 */
    fly.climb = 0;
    /* ============================================================
     * ③ v158.63：航向统一走**角加速度控制器**（老板「转向立即响应不符合
     *     飞行运动」「方向只能缓慢转动」）。
     * ------------------------------------------------------------
     * 旧口径是三条各自为政的"直接转"：
     *   · 鼠标 aim → 机头按 FLY_AIM_RATE(1.7 rad/s) 直接 lerp 过去；
     *   · A/D → 机头按 FLY_YAW_RATE(1.5 rad/s) 直接 applyAxisAngle；
     *   · 右键拖 → mousemove 里把机头 1:1 拧过去。
     * 三者都是"按下即满速"，看起来像甩镜头，不像有质量的机体。
     * 现在只保留**一个**转向状态 `fly.turnRate`（rad/s，+ 左 / − 右）：
     *   ① 各输入只贡献「期望角速度」：A/D = ±满舵；鼠标 aim = 到目标的
     *      夹角折成角速度（近目标自然减速，不过冲）；右键拖 = 改 aim 目标；
     *   ② turnRate 按 FLY_TURN_ACCEL 建立、按 FLY_TURN_DECAY 回收，
     *      并被 FLY_YAW_RATE 封顶 —— 于是"扳舵 → 机身慢慢倾过去"；
     *   ③ 横滚只跟**真实角速度**联动（不是跟按键），松舵后角速度衰减，
     *      机身自己回正。
     * ============================================================ */
    /* ============================================================
     * ③ v158.66（老板「为什么连飞行器方向自由都做不到」）—— **姿态自由**
     * ------------------------------------------------------------
     * 旧模型是"球面炮塔"，四条硬限制叠在一起，方向永远不可能自由：
     *   ① 偏航只在**切平面**里转（绕径向）→ 一俯仰就再也转不动；
     *   ② 俯仰封顶 FLY_AIM_PITCH(48.7°)，垂直爬升/俯冲做不到；
     *   ③ 松手俯仰回 FLY_TRIM(0) → 机头自己回平，握不住姿态；
     *   ④ 机体 up 被硬拉回径向 → 只能"平地摇头"，不能翻滚、不能倒飞。
     * 现在 head/up 是自由正交姿态：
     *   · 偏航：A/D 与鼠标横向 → 绕**机体 up**（不是径向；倒飞时方向才对）；
     *   · 俯仰：鼠标纵向 → 绕 right 轴，**不封顶、不自动回正**（能翻筋斗）；
     *   · 翻滚：Q/E → 绕机头轴，翻多少留多少（能倒飞）。
     * 三条角速度共用 v158.63 的"建立/回收"斜坡（FLY_TURN_ACCEL/DECAY），
     *   机体仍是有质量的，不是甩镜头。
     * 右键拖（`fly.aim`）保留：拖到哪就按最短弧慢慢转到那个**世界方向**。
     * ============================================================ */
    var _bank = fly.up ? _flyVec(fly.up).normalize() : radial.clone();
    _bank.addScaledVector(head, -_bank.dot(head));
    if (_bank.lengthSq() < 1e-8) _bank.copy(radial);
    _bank.normalize();
    /* ============================================================
     * v158.77（老板第 1 条「飞行器无法前后连续翻转」）
     * ------------------------------------------------------------
     * `_right = head × bank` 在机头过顶时会**翻号**：
     *   抬头 90° 后，机体的 up（bank）从"径向"转到"前向"，于是
     *   head×bank 从 −x 变成 +x —— 同一个正的俯仰增量开始往**反方向**转，
     *   表现就是"翻到 90° 附近就卡住、然后跳回同角度"。
     * 现在把右轴做成**持久基**（fly.right）：它跟着每一次旋转一起转，
     *   所以永远与 head 正交、且符号不会自己翻。只有读档/起降时清空重算。
     * ============================================================ */
    var _right;
    if (fly.right && isFinite(fly.right[0]) && Math.abs(fly.right[0] * head.x + fly.right[1] * head.y + fly.right[2] * head.z) < 0.95) {
      _right = new THREE.Vector3(fly.right[0], fly.right[1], fly.right[2]);
      _right.addScaledVector(head, -_right.dot(head)).normalize();
    } else {
      _right = new THREE.Vector3().crossVectors(head, _bank);
      if (_right.lengthSq() < 1e-8) _right.crossVectors(head, radial);
      if (_right.lengthSq() < 1e-8) _right.set(1, 0, 0);
      _right.normalize();
    }

    /* 输入 → 期望角速度（rad/s） */
    var _yawCmd = 0, _pitCmd = 0, _rolCmd = 0, _rollCmdSign = 1;
    /* v158.70：方向也走同一入口（`_in70.yaw` 已是 −1/0/1），
       不再各写一遍 `a && !d` —— 那样 A/D 与其余键的判定会慢慢漂开。 */
    if (_in70.yaw > 0) _yawCmd += (M.FLY_YAW_RATE || 0.62);
    if (_in70.yaw < 0) _yawCmd -= (M.FLY_YAW_RATE || 0.62);
    /* ⛔ v158.68 退役（老板「取消太空中的鼠标指向」「近地面飞行取消鼠标指向，
       飞行方向完全由 WASD 决定」）：
       这里原来是 v158.66 的**鼠标操纵杆**（离中心越远转越快，按住能翻圈）。
       整条删掉 —— 飞行方向不再读鼠标。`fly.nx/ny` 由 M._flyAimAt 恒置 0，
       只留给"地表环视"的历史字段，不参与任何角速度。
       去向：A/D 偏航 + W/S 调速（速度决定高度），见速度段与 atmo.altOf。 */
    /* 右键拖：朝目标世界方向的**最短弧**转（含俯仰，不再只有水平分量） */
    if (fly.aim && M._rmbLook) {
      var _wantA = _flyVec(fly.aim).normalize();
      var _axisA = new THREE.Vector3().crossVectors(head, _wantA);
      var _angA = Math.atan2(_axisA.length(), Math.max(-1, Math.min(1, head.dot(_wantA))));
      if (_angA > 1e-4) {
        _axisA.normalize();
        var _kA = Math.min(1, _angA / 0.35);
        _yawCmd = _axisA.dot(_bank) * (M.FLY_YAW_RATE || 0.62) * _kA;
        _pitCmd = _axisA.dot(_right) * (M.FLY_PITCH_RATE_MAX || 1.15) * _kA;
      } else {
        _yawCmd = 0; _pitCmd = 0;
      }
    }
    /* ⛔ v158.70 退役：Q/E 翻滚（v158.66 引入的 `_rolCmd ±FLY_ROLL_RATE`）。
       老板本轮把 Q/E 指定给**油门**（加速/减速），同一组键不能有两个语义。
       去向：翻滚在近地面/太空都由"机体 up 回径向"自动配平（见下方 _bank 段），
       玩家本来也翻不出持久姿态——所以退役不损失可玩性。
       ⚠️ 不要再给 Q/E 加任何"顺手"的副作用：它是油门，就只是油门。 */
    _rolCmd = 0;

    /* ============================================================
     * v158.68（老板第 9 条「飞行中的目标指示寻路，比如回本城，将会飞行至
     *   本城上空」）—— 自动导航
     * ------------------------------------------------------------
     * 目标是**切平面内**的方向（只有水平），所以高度仍由速度决定，
     * 不会因为"目标在脚下"就一头扎下去。
     *   · 偏航：朝目标方向按最短弧给期望角速度（近目标自然减速，不过冲）；
     *   · 速度：收到 FLY_GOTO_V(16) 的巡航带（导航不是飙车）；
     *   · 到达（航向误差 <2° 或剩余 <40m）：清 goto + 提示"已抵达上空"；
     *   · 玩家按 A/D 或停下 → 立刻取消导航（手永远比自动优先）。
     * ============================================================ */
    if (fly.goto) {
      if ((a && !d) || (d && !a)) { fly.goto = null; }
      else if (fly.phase === 'cruise') {
        var _gv = _flyVec(fly.goto).normalize();
        var _gdR = _flyVec(fly.pos).normalize();
        var _gvT = _gv.clone().addScaledVector(_gdR, -_gv.dot(_gdR));
        var _ghT = head.clone().addScaledVector(radial, -head.dot(radial));
        if (_gvT.lengthSq() > 1e-8 && _ghT.lengthSq() > 1e-8) {
          _gvT.normalize(); _ghT.normalize();
          var _ga = Math.acos(Math.max(-1, Math.min(1, _ghT.dot(_gvT))));
          var _gax = new THREE.Vector3().crossVectors(_ghT, _gvT);
          var _gsg = (_gax.dot(radial) >= 0) ? 1 : -1;
          _yawCmd = _gsg * Math.min(1, _ga / 0.45) * (M.FLY_YAW_RATE || 0.62);
          var _gvWant = (M.FLY_GOTO_V || 16);
          fly.v = (GAME.atmo && GAME.atmo.smooth)
            ? GAME.atmo.smooth(fly.v, _gvWant, 2.2, dt)
            : (fly.v + (_gvWant - fly.v) * Math.min(1, 2.2 * dt));
          fly.gotoDist = _ga * R;
          fly.gotoAng = _ga;
          if (_ga < 0.035 || fly.gotoDist < 40) {
            fly.goto = null;
            try { if (GAME.ui && GAME.ui.toast) GAME.ui.toast('📍 已抵达目标上空'); } catch (eGD68) { }
          }
        } else { fly.goto = null; }
      }
    }

    /* 建立/回收斜坡：三条轴同一套，手感一致 */
    var _acc = M.FLY_TURN_ACCEL || 1.5, _dec = M.FLY_TURN_DECAY || 2.2;
    var _ramp = function (cur, want) {
      cur = cur || 0;
      var step = (Math.abs(want) < 1e-4 ? _dec : _acc) * dt;
      if (cur < want) return Math.min(want, cur + step);
      if (cur > want) return Math.max(want, cur - step);
      return cur;
    };
    fly.rateYaw = _ramp(fly.rateYaw, _yawCmd);
    fly.ratePitch = _ramp(fly.ratePitch, _pitCmd);
    fly.rateRoll = _ramp(fly.rateRoll, _rolCmd);
    fly.turnRate = fly.rateYaw;              /* HUD/探针沿用：偏航角速度（rad/s） */

    /* 施加到姿态：偏航 → 俯仰 → 翻滚，每步重建正交基 */
    var _qA = new THREE.Quaternion();
    /* ============================================================
     * v158.68（老板「近地面飞行方向完全由 WSAD 决定」「姿态与地面走势关联」）
     * ------------------------------------------------------------
     * 绕**哪个轴**转航向，直接决定"转向会不会顺手改俯仰"：
     *   · 太空区：绕机体 up（_bank）—— 姿态自由，倒飞时方向才对；
     *   · 近地区：绕**当地径向** —— 纯水平偏航，俯仰一点不动。
     *     首版沿用 _bank，而近地面 _bank 与径向有横滚夹角，绕它转会把
     *     机头顺手抬高（实测松手 3.5 秒 pitch 自己从 5.7° 飘到 12°）。
     * ============================================================ */
    /* ============================================================
     * v159.0（老板第 3/7 条「控制是对飞行器本身的控制」「↑ 应该能前后
     *   360 度翻滚」「有时候 ↑↓ 互换」）
     * ------------------------------------------------------------
     * 旧版：太空绕机体 up、**近地绕当地径向**。径向是"他物/空间"的量，
     *   一旦机体有横滚，绕径向偏航就不等于绕机体 up 偏航 —— 于是同样按 A，
     *   在赤道和在极地、正飞和倒飞，转出来的姿态不一样；抬头到某个角度
     *   还会因为 head·radial 变号而"↑↓互换"。
     * 现在：**永远绕机体 up**。姿态只用机体本地基积分，径向只出现在
     *   "高度通道"（sin(pitch) 算爬升率）和禁飞区里，不参与任何转动。
     * ============================================================ */
    var _yawAx = _bank;
    if (Math.abs(fly.rateYaw) > 1e-5) {
      _qA.setFromAxisAngle(_yawAx, fly.rateYaw * dt);
      head.applyQuaternion(_qA); _bank.applyQuaternion(_qA);
      _right.applyQuaternion(_qA);          /* v158.77：右轴跟着机体一起转 */
    }
    /* ⚠️ v158.77：这里**不再**用 head×bank 重算右轴 —— 机头过顶时它会翻号
       （就是"翻到 90° 卡住 / 跳回"的根）。只在它退化时补一次，
       其余情况沿用上面那份带符号的持久基。 */
    _right.addScaledVector(head, -_right.dot(head));
    if (_right.lengthSq() < 1e-10) {
      _right.crossVectors(head, _bank);
      if (_right.lengthSq() < 1e-10) _right.crossVectors(head, new THREE.Vector3(0, 1, 0));
      if (_right.lengthSq() < 1e-10) _right.set(1, 0, 0);
    }
    _right.normalize();
    if (Math.abs(fly.ratePitch) > 1e-5) {
      _qA.setFromAxisAngle(_right, fly.ratePitch * dt);
      head.applyQuaternion(_qA); _bank.applyQuaternion(_qA);
      _right.applyQuaternion(_qA);
    }
    if (Math.abs(fly.rateRoll) > 1e-5) {
      _qA.setFromAxisAngle(head, fly.rateRoll * dt);
      _bank.applyQuaternion(_qA);
      _right.applyQuaternion(_qA);
    }
    head.normalize();
    /* v159.0：机体 up **只做与 head 的正交化**，不再用径向兜底 ——
       用径向重算 up 等于每帧把机体往"竖直"上掰一次，翻滚到一半就被掰回去，
       这就是"翻不过去 / 翻一半弹回"的来源。退化时用任意垂直向量兜底。 */
    _bank.addScaledVector(head, -_bank.dot(head));
    if (_bank.lengthSq() < 1e-8) {
      _bank.crossVectors(head, new THREE.Vector3(0, 1, 0));
      if (_bank.lengthSq() < 1e-8) _bank.crossVectors(head, new THREE.Vector3(1, 0, 0));
    }
    _bank.normalize();
    /* 姿态角（HUD/探针）：pitch 抬头为正；rollAng = 机体 up 偏离径向多少 */
    fly.pitch = Math.asin(Math.max(-1, Math.min(1, head.dot(radial))));
    fly.rollAng = Math.acos(Math.max(-1, Math.min(1, _bank.dot(radial))));

    /* ⑤ 速度瞬时对齐机头（v158.53 规则变更）：
       旧"有限追随"实测 0.5s 侧滑 20.8° —— 推了舵还往原方向飘，老板原话
       "不能按自己意愿想去哪就去"。现在 vel = head，看哪飞哪；转向的弧线
       由机头自己在转产生，不再靠速度滞后 —— 轨迹仍是弧，但不再脱节。
       ⑥ 位置沿速度矢量推进 + 状态/相机对账 + 尾迹 + 战舰：全部收进
       _commitFlight（起飞降落程序共用同一条出口，绝不各写一套）。 */
    /* ============================================================
     * v160.4（老板 7.5「参考现实太空航行的飞行控制和飞行轨迹」）
     * ------------------------------------------------------------
     * **牛顿模型**：三轴各一个推力，速度是矢量，姿态追航迹。
     * 这一段完全接管 cruise —— 不再有"速度档位 / 定高 / 进近自动收速"，
     * 那些都是"飞机式辅助"；真实飞船没有定高，高度由上下推力自己给。
     * 保留的只有两条硬约束：不许穿地、不许飞出限速。
     *   ① 输入：W/S 前后、A/D 左右、Q/E 上下（flyctl.axes6，机体轴）；
     *   ② 积分：vel += thrust·accel·dt，位置 += vel·dt（无"伺服追指令"）；
     *   ③ 阻力：真空 0（松手不掉速）、大气线性衰减；
     *   ④ 姿态：以 FLY_ATT_RATE 追速度矢量 —— 推力把航迹掰弯，机头慢慢跟上；
     *   ⑤ 撞地：削掉指向地面的速度分量并抬到下限，不许"贴地往下顶"。
     * ============================================================ */
    if (M.FLY_MODEL === 'newton' && fly.phase === 'cruise') {
      var _nwAx = (_FC70 && _FC70.axes6) ? _FC70.axes6(keys) : { fwd: 0, right: 0, up: 0, len: 0 };
      var _nwDir = _flyVec(fly.vdir || fly.head || [0, 0, 1]);
      if (_nwDir.lengthSq() < 1e-8) _nwDir.copy(head);
      _nwDir.normalize();
      var _nwV = Math.abs(fly.v || 0);
      var _nwTh = _nwTmpA.set(0, 0, 0)
        .addScaledVector(head, _nwAx.fwd)
        .addScaledVector(_right, _nwAx.right)
        /* ⚠️ 上下用**当地径向**，不用机体 up：机体 up 会随机头翻转，
           俯冲时机体已经倒扣，−up 反而指向天上 —— 实测按 E 下降 170m 变成
           爬升 170m（→ agl 241m）。真实 RCS 是机体轴，但玩家的"上/下"是
           星球的上/下；这里以可操控为准。 */
        .addScaledVector(radial, _nwAx.up);
      var _nwThLen = _nwTh.length();
      if (_nwThLen > 1e-6) {
        _nwTh.multiplyScalar(1 / _nwThLen);
        var _nwAcc = (M.FLY_THRUST_ACCEL || 9) * dt;
        /* 真正的积分：旧速度矢量 + 推力冲量。不是"把标量速度往指令值拽" */
        _nwTmpB.copy(_nwDir).multiplyScalar(_nwV).addScaledVector(_nwTh, _nwAcc);
        _nwV = _nwTmpB.length();
        if (_nwV > 1e-6) _nwDir.copy(_nwTmpB).multiplyScalar(1 / _nwV);
      }
      var _nwDrag = (fly.zone === 'space') ? (M.FLY_DRAG_SPACE || 0) : (M.FLY_DRAG_AIR || 0);
      if (_nwThLen <= 1e-6 && _nwDrag > 0) _nwV *= Math.max(0, 1 - _nwDrag * dt);
      var _nwVmax = (_spec && _spec.vmax) || 80;
      if (_nwV > _nwVmax) _nwV = _nwVmax;
      if (_nwV < 0.02 && _nwThLen <= 1e-6) _nwV = 0;
      fly.v = _nwV;
      fly.vt = _nwV;                       /* 旧字段同步：HUD / 探针仍读 vt */
      fly.vdir = [_nwDir.x, _nwDir.y, _nwDir.z];
      pos.addScaledVector(_nwDir, _nwV * dt);
      var _nwRad = _nwTmpC.copy(pos).normalize();
      var _nwFloor = 0;
      try {
        _nwFloor = (M.camFloorAt ? M.camFloorAt([_nwRad.x, _nwRad.y, _nwRad.z]) : 0) || 0;
      } catch (eNW1) { _nwFloor = 0; }
      var _nwMinR = Math.max(R + (M.FLY_NEWTON_MIN_AGL || 2),
        _nwFloor + (M.FLY_NEWTON_MIN_AGL || 2));
      if (pos.length() < _nwMinR) {
        pos.setLength(_nwMinR);
        var _nwRv = _nwDir.dot(_nwRad);
        if (_nwRv < 0) {
          _nwDir.addScaledVector(_nwRad, -_nwRv);
          if (_nwDir.lengthSq() < 1e-8) _nwDir.copy(_nwRad);
          _nwDir.normalize();
          fly.vdir = [_nwDir.x, _nwDir.y, _nwDir.z];
        }
      }
      if (_nwV > (M.FLY_ATT_MIN_V || 2.5)) {
        var _nwAng = Math.acos(Math.max(-1, Math.min(1, head.dot(_nwDir))));
        if (_nwAng > 1e-4) {
          _nwQ1.setFromUnitVectors(head, _nwDir);
          var _nwK = Math.min(1, ((M.FLY_ATT_RATE || 0.95) * dt) / _nwAng);
          _nwQ2.identity().slerp(_nwQ1, _nwK);
          head.applyQuaternion(_nwQ2); _bank.applyQuaternion(_nwQ2); _right.applyQuaternion(_nwQ2);
          head.normalize();
          _bank.addScaledVector(head, -_bank.dot(head));
          if (_bank.lengthSq() < 1e-8) _bank.crossVectors(head, new THREE.Vector3(0, 1, 0));
          if (_bank.lengthSq() < 1e-8) _bank.set(0, 1, 0);
          _bank.normalize();
          _right.addScaledVector(head, -_right.dot(head));
          if (_right.lengthSq() < 1e-8) _right.crossVectors(head, _bank);
          if (_right.lengthSq() < 1e-8) _right.set(1, 0, 0);
          _right.normalize();
        }
      }
      fly.pitch = Math.asin(Math.max(-1, Math.min(1, head.dot(radial))));
      fly.rollAng = Math.acos(Math.max(-1, Math.min(1, _bank.dot(radial))));
      fly.agl = Math.max(0, pos.length() - _nwFloor);
      fly.zone = (fly.agl > (M.FLY_ZONE_H || 231)) ? 'space' : 'ground';
      fly.approach = 0;
      fly.floor = 0;
      _commitFlight(fly, pos, head, _bank, dt);
      return;
    }
    pos.addScaledVector(head, fly.v * dt);
    /* ============================================================
     * ⑤b v158.57：**贴回球面**。旧版不贴：沿切线走直线 = 一点点飞出星球
     *   （诊断 B：v=80 水平飞 6 秒高度 +124.6m），根本没有"保持高度"。
     *   现在半径由 holdR 决定，holdR 按引力下沉率推进：
     *     sink = GRAV_SINK·cos(pitch) − v·sin(pitch)
     *   平飞（pitch≈0）→ sink≈GRAV_SINK，**缓慢下降**（老板「由于引力逐步下降」）；
     *   抬头把 v·sin(pitch) 顶过引力 → sink<0 → 爬升；
     *   低头 → sink 变大 → 快速下降。
     * ============================================================ */
    var _holdR = (fly.holdR == null) ? pos.length() : fly.holdR;
    var _terr = 0;
    try {
      _terr = (M.camFloorAt ? M.camFloorAt([radial.x, radial.y, radial.z]) : 0) || 0;
    } catch (eT57) { _terr = 0; }
    /* ============================================================
     * ⑤b v158.66：高度通道分「辅助」与「自由」两种
     * ------------------------------------------------------------
     * 姿态自由之后，高度**不能**再由 holdR 强制执行（那等于把俯仰锁回球面）。
     *   · 辅助（机头接近水平、且没有俯仰输入）：沿球面跟随 —— 机头按 v/R
     *     的角速度自然下压，半径不变；低空带吃油门升降偏置（沿用 v158.63
     *     的"加速缓慢爬升 / 减速缓慢下降"），高空保持原来的"引力慢慢沉"。
     *   · 自由（压着杆 / 已大角度）：半径完全由机头决定，想冲就冲、想爬就爬。
     * 边界用 FLY_ASSIST_LEVEL（机头与水平面夹角 ≈17°）衔接，不会硬断。
     * ============================================================ */
    var _aglNow = Math.max(0, _holdR - _terr);
    var _radV = head.dot(radial);
    var _pitchCmdOn = Math.abs(_pitCmd) > 1e-3 || Math.abs(fly.ratePitch || 0) > 0.03;
    var _AT = GAME.atmo || null;
    var _sink = 0;
    var _assist = false;

    /* ============================================================
     * ⑤c v158.68（老板第 5 条）：**分区 + 速度决定高度**
     * ------------------------------------------------------------
     * 位置已经按机头推进了一帧，所以地形必须**重算**（旧 _terr 是上一帧径向的）。
     *  · ground：离地 ≤231m 且 v ≤30 → 高度 = atmo.altOf(v)（5~20m / 20~231m），
     *            用 altSlew 一阶跟随 + 速率上限（缓慢且果断），姿态贴合地形；
     *  · space ：>231m 或 >30 m/s → 自由姿态，半径由机头决定（沿用 v158.66）。
     * 进大气层只打 `approach` 标记：按离地高度逐段收速（见下方 v158.77 段）。
     * ============================================================ */
    var _radN = pos.clone().normalize();
    try {
      var _t68 = M.camFloorAt ? (M.camFloorAt([_radN.x, _radN.y, _radN.z]) || 0) : 0;
      if (_t68 > 0) _terr = _t68;
    } catch (eT68) { }
    _aglNow = Math.max(0, _holdR - _terr);
    /* v158.71：把离地高度**缓存**给相机 —— placeCamera 里禁止读地形（§243①e），
       而"相机要抬多高才能压住天空"必须知道玩家在多高飞。 */
    fly.agl = _aglNow;

    if (fly.phase === 'cruise') {
      var _wasZone = fly.zone || 'ground';
      var _spaceV = M.FLY_SPACE_V || 30;
      var _zoneHz = M.FLY_ZONE_H || 231;
      /* ⚠️ 分区**只认高度**，不能认速度：首版写成 `|| v > 30`，于是高速
         俯冲进大气层时永远判 space —— 限速窗口一次都不会开（实测
         v=65 强行降到 120m 仍 zone=space，速度一直 65）。
         正解：高度是"在不在大气层里"的唯一事实。速度 >30 只作为**上升**
         动力（altOf 会给一个很大的目标高度），自然把机体推出大气层。 */
      var _zone = ((_holdR - _terr) > _zoneHz) ? 'space' : 'ground';
      if (_zone === 'ground' && _wasZone === 'space') {
        /* ============================================================
         * v158.77（老板第 3 条「我希望是到接近地面的时候，速度降为零。
         *   不是刚刚进大气层嗖的一下就变成零」）
         * ------------------------------------------------------------
         * 旧口径：进大气层开 5.2s 窗口强行收到 1 m/s —— 高处就被抹平，
         *   落地段反而没有减速过程。
         * 现在只打一个 `approach` 标记：**按离地高度**逐段收速
         *   （atmo.approachCap：3m→0 / 35m→30，中间线性），
         *   用正常刹车减速度执行；玩家一给油门就取消（以玩家为准）。
         * ============================================================ */
        fly.approach = 1;
        try { if (GAME.ui && GAME.ui.toast) GAME.ui.toast('🌍 进入大气层 · 接地前自动收速（给油门可接管）'); } catch (eE68) { }
      }
      if (_zone === 'space' && _wasZone === 'ground' && fly.v > _spaceV) {
        try { if (GAME.ui && GAME.ui.toast) GAME.ui.toast('🚀 进入太空飞行程序 · 高度持续攀升'); } catch (eS68) { }
      }
      fly.zone = _zone;
      /* ============================================================
       * v158.77：**接地前自动收速**（替代 v158.75 的 5.2s 限速窗口）
       * ------------------------------------------------------------
       * 只在"从太空进来"（fly.approach）且玩家没给油门时生效：
       *   上限 = atmo.approachCap(离地) —— 35m 以上 30（等于不限），
       *   3m 时 0，中间线性。
       * 超过上限按 FLY_BRAKE_PHYS 减速（渐收，不是抹平），指令速度同步压 ——
       *   只压实速会被物理伺服同帧拉回（v158.75 踩过）。
       * 玩家给油门（_thrIn≠0）→ 立刻取消自动收速，控制权全交给玩家。
       * ============================================================ */
      if (fly.approach) {
        if (_thrIn !== 0) { fly.approach = 0; }
        else if (_AT && _AT.approachCap) {
          var _capA = _AT.approachCap(_aglNow);
          if (Math.abs(fly.v) > _capA + 0.05) {
            var _brk = (M.FLY_BRAKE_PHYS || 9) * dt;
            var _nvA = Math.abs(fly.v) - _brk;
            if (_nvA < _capA) _nvA = _capA;
            fly.v = (fly.v > 0 ? 1 : -1) * Math.max(0, _nvA);
            if (Math.abs(fly.vt) > Math.abs(fly.v)) fly.vt = fly.v;
          }
          /* 收速完成（贴地且几乎停住）→ 撤销标记，把速度彻底落 0 */
          if (_aglNow <= ((_AT.STOP_AGL || 3) + 0.5) && Math.abs(fly.v) < 0.35) {
            fly.v = 0; fly.vt = 0; fly.approach = 0;
          }
        }
      }

      if (_zone === 'ground') {
        /* ============================================================
         * v158.72（老板「仅在近地面时，高度与速度自动匹配。速度不变后，定高定速
         *   巡航，相机视角高，俯视航线飞行器。玩家感受到的不是局限，而是舒适和自由」）
         * ------------------------------------------------------------
         * 三档高度来源，**优先级从上到下**：
         *   ① 玩家压着 W/S（pitchMan≠0）→ 高度由**姿态积分**：
         *        爬升率 = v·sin(机头俯仰)。抬头就爬、低头就降；
         *        这时不再看速度 —— "玩家一介入，以玩家为准"（老板第 7 条）。
         *   ② 速度稳定 ≥0.9s → **定高巡航**：锁定 lockAgl，高度不再变。
         *        这是"舒适"的来源：一路加速也不会被速度绑架着越飞越高。
         *   ③ 速度在变 + 高度 < FLY_LOW_ZONE(60) → 速度定高度（v158.68 口径），
         *        但目标**封顶在 60m**（旧版会一路推到 231m）。
         *   ④ 其余（高空滑行）→ 高度不变（平飞绕星球）。
         * 全局上下限：离地 ≥ FLY_MIN_AGL(4)、≤ atmo.H_GRAV(360)。
         * ============================================================ */
        var _curAgl = Math.max(0, _holdR - _terr);
        var _manualP = Math.abs(fly.pitchMan || 0) > 0.02;
        var _pitchNow = Math.asin(Math.max(-1, Math.min(1, head.dot(radial))));
        var _aglCap = (M.FLY_LOW_ZONE == null ? 60 : M.FLY_LOW_ZONE);
        /* 速度是否已经稳定（0.3 m/s 死区，0.9s 判定） */
        var _dvNow = Math.abs(fly.v - (fly._vSeen == null ? fly.v : fly._vSeen));
        fly._vSeen = fly.v;
        if (_dvNow < 0.3) fly._vStill = (fly._vStill || 0) + dt; else fly._vStill = 0;
        var _wantAgl, _newAgl;
        if (_manualP) {
          fly.cruiseLock = 0;
          _newAgl = _curAgl + Math.abs(fly.v) * Math.sin(_pitchNow) * dt;
          _wantAgl = _newAgl;
          fly.altLock = null;              /* v158.99：玩家自己压杆，松手后不被拉回旧高度 */
        } else if (fly._vStill > 0.9) {
          /* 定高 = **绝对半径**锁死（不是"离地高度"）：地形起伏时若按离地锁，
             飞过一道梁就会跟着抬 —— 实测 1.8s 漂了 1.9m，那不叫定高。
             lockR 记的是球心距，地形变了也不动；撞地的下限另有一道 clamp。 */
          if (!fly.cruiseLock) {
            fly.cruiseLock = 1; fly.lockR = _holdR;
            /* ⛔ 不许无条件重设 lockAgl：速度抖一下就会掉出定高分支再回来，
               每次回来都把"当前高度"锁成新目标 —— 高度只增不减的棘轮就是这么来的。 */
            if (fly.lockAgl == null) fly.lockAgl = _curAgl;
          }
          /* ============================================================
           * v158.99：定高改成锁**离地高度**。
           * 旧口径锁绝对半径：飞过谷地 agl 会从 39 涨到 60
           *   （实测 holdR 恒定 385.6、terr 342.9→325.3），玩家读 HUD 只当"高度被抬了"。
           * 现在数字稳住，机身按 FLY_HOLD_RATE(3 m/s) 缓慢补偿地形，
           *   既不是瞬跳（v158.72 当初担心的"飞过一道梁就跟着抬"），也不漂。
           * ============================================================ */
          if (fly.altLock == null) {
            fly.altLock = Math.max(M.FLY_MIN_AGL || 4,
              (fly.lockAgl == null) ? _curAgl : fly.lockAgl);
          }
          _wantAgl = Math.min(_aglCap, Math.max(M.FLY_MIN_AGL || 4, fly.altLock));
          fly.lockAgl = _wantAgl;
          var _holdRate99 = M.FLY_HOLD_RATE || 3;
          _newAgl = _AT ? _AT.altSlew(_curAgl, _wantAgl, dt, _holdRate99)
            : (_curAgl + (_wantAgl - _curAgl) * Math.min(1, dt * _holdRate99));
          fly.lockR = _terr + _newAgl;
        } else if (_curAgl < _aglCap) {
          /* ============================================================
           * v158.99（老板「转向为什么会改变高度，中才是你要警惕的」）
           * ------------------------------------------------------------
           * 旧版每帧 `_wantAgl = altOf(fly.v)` —— 高度成了速度的函数：
           *   转向时速度的微小漂移（38.5→41.1）都会把高度顶到封顶 60m，
           *   加速后还要爬十几秒，这十几秒里一直在"往上飘"。
           * 现在 altOf 只在**玩家主动改油门**（vt 变化）或**刚进巡航**时
           *   配平一次写进 altLock，之后高度锁住；配平本身用 8 m/s 上限，
           *   1~2 秒到位，不让玩家在"爬升中"做转向。
           * ============================================================ */
          fly.cruiseLock = 0;
          if (fly.altLock == null) {
            var _plant = Math.min(_aglCap, _AT ? _AT.altOf(fly.v) : 20);
            fly.altLock = Math.max(M.FLY_MIN_AGL || 4, _plant);
          }
          _wantAgl = Math.min(_aglCap, Math.max(M.FLY_MIN_AGL || 4, fly.altLock));
          _newAgl = _AT ? _AT.altSlew(_curAgl, _wantAgl, dt, M.FLY_PLANT_RATE || 8)
            : (_curAgl + (_wantAgl - _curAgl) * Math.min(1, 3 * dt));
        } else {
          fly.cruiseLock = 0;
          _wantAgl = _curAgl; _newAgl = _curAgl;      /* 高空无输入 = 平飞绕星球 */
        }
        _newAgl = Math.max(M.FLY_MIN_AGL || 4,
          Math.min((_AT && _AT.H_GRAV) || 360, _newAgl));
        /* ============================================================
         * v158.79 禁飞区（老板「为每个星球设置禁飞区，就是飞行高度有下限。
         *   但不影响降落的下限……主要是使其航线不要起伏太大」）
         * ------------------------------------------------------------
         * 两道口径，都只在**巡航态**生效（起飞/降落/进地表走别的相位，天然豁免）：
         *   ① 下限：离地 < 本星球 floor → 用 altSlew 平滑抬升（不是瞬跳）；
         *   ② 只升不降：高度取"上一帧绝对半径"作地板 —— 贴地飞时 AGL 恒定，
         *      绝对高度就会跟着山坡起伏；只升不降之后上坡被 ① 兜住、下坡不跟着掉，
         *      航线才是平的（老板「尽量避免山坡上上下下」）。
         * 豁免（v158.83 把表述改准 —— 老板原话是「在地面起飞或者进入地面时
         *   最低不能低于这个高度，但**不影响降落**的下限」，即"只有降落豁免"）：
         *   · 降落：phase='landing' 或 fly.approach —— 必须能贴到 0，否则永远落不下去；
         *   · 玩家压杆（_manualP）：老板「以玩家操作为主」，想低飞看一眼是玩家的选择；
         *   · 起飞 phase='takeoff'：程序段不兜底（得先能离地），
         *     但**起飞结束切回 cruise 的那一帧就开始兜** → 实测从 8m 平滑抬到 floor 以上，
         *     所以"起飞最低不能低于下限"这条老板要求仍然满足（断言 §646 守这一条）。
         * ⚠️ ② 不能写成"目标高度只增不减"：_newAgl 是**离地**量，地形一变它就失真。
         *   必须换算成绝对半径 _holdR 再取 max（第一版就在这里翻过车）。
         * ============================================================ */
        var _floorA = (M.flyFloor ? M.flyFloor() : 0);
        fly.floor = _floorA;
        if (_floorA > 0 && !_manualP && fly.phase === 'cruise' && !fly.approach) {
          if (_newAgl < _floorA) {
            var _liftA = Math.min(_floorA, _curAgl
              + Math.max(0, _floorA - _curAgl) * Math.min(1, (M.FLY_FLOOR_LIFT_K || 1.7) * dt));
            if (_liftA > _newAgl) _newAgl = _liftA;
            fly.floorHold = 0;
            if (!fly.floorOn) {
              fly.floorOn = 1; fly.floorAt = Date.now();
              try {
                if (GAME.ui && GAME.ui.toast) {
                  GAME.ui.toast('🛡 禁飞区 · 最低离地 ' + Math.round(_floorA) + 'm，已自动抬升');
                }
              } catch (eF79) { }
            }
          } else {
            fly.floorOn = 0;
            /* v158.83：只升不降是**第二种**抬升来源 —— 上一版只把 floorOn 当"被抬过"
               的判据，于是它生效时 HUD 读数不同步（实测 real 41.7 / want 40.0）。
               两个标志分开：floorOn=被下限顶上去，floorHold=绝对半径被保持。 */
            fly.floorHold = 1;
            /* 只升不降：上一帧的**绝对半径**当地板（地形变了也不往下掉） */
            var _rKeep = Math.max(_holdR, _terr + _newAgl);
            _newAgl = _rKeep - _terr;
          }
        } else {
          fly.floorOn = 0; fly.floorHold = 0;
        }
        _holdR = _terr + _newAgl;
        /* ============================================================
         * v158.83（自检补漏 · 踩的是验收清单 红-E4「读数不骗人」）
         * ------------------------------------------------------------
         * 禁飞区把高度抬到 40m 后，`_wantAgl` / `lockAgl` / `lockR` 都还是
         *   **没被抬之前**的值 → HUD 写着「目标高度 20 m」「定高 20 m」，
         *   而飞机实际在 40m。玩家只会认为"高度坏了"。
         * 三个量必须跟着抬升同步：
         *   · wantAgl  —— HUD「目标高度」那一行读它；
         *   · lockAgl  —— HUD「定高定速巡航」那一行读它；
         *   · lockR    —— 定高巡航下帧拿它反算 AGL，不同步会让禁飞区每帧
         *                 重抬一次（数值虽然稳定，但 altRate 抖、读数跳）。
         * ============================================================ */
        if (_floorA > 0 && (fly.floorOn || fly.floorHold)) {
          /* 目标不是"当前高度(_newAgl)"，而是**下限本身** —— 抬升途中 _newAgl 只有
             22m，若拿它当目标，HUD 会出现「目标 40 / 定高 34 / 实际 22」三个数。
             统一抬到 floor：三处读数一致，且下一帧定高巡航也稳在 floor（不掉回旧值）。 */
          if (_wantAgl != null && _wantAgl < _floorA) _wantAgl = _floorA;
          if (fly.altLock != null && fly.altLock < _floorA) fly.altLock = _floorA;   /* v158.99 */
          if (fly.lockAgl != null && fly.lockAgl < _floorA) fly.lockAgl = _floorA;
          if (fly.cruiseLock) fly.lockR = Math.max(fly.lockR == null ? 0 : fly.lockR, _terr + _floorA);
        }
        fly.altRate = (_curAgl - _newAgl) / Math.max(1e-6, dt);
        _sink = fly.altRate;
        fly.lowOn = 1;
        _assist = true;
        fly.wantAgl = _wantAgl;

        /* ---------- 姿态：贴合前方地面走势（老板第 2 条） ----------
           ⚠️ 两个坑（首版实测）：
             ① 直接让 head 追**瞬时**坡度 → 地形一抖机体就跟着抖；
                这里先对坡度做一阶低通（fly.gearSmooth，τ≈0.5s）再让 head 追。
             ② 第 10 条要的是"干预后 3s → 2s 内缓慢回平行"，所以配平量由
                levelMix 控制：mix=0 保持当前姿态（玩家还在飞），
                mix=1 才贴地形。首版俯仰无条件贴地形，等于把这条吃了。 */
        var _now68 = Date.now();
        /* v158.70：只有"操舵 / 给油门 / 摆动姿态"算干预 —— 其余键不参与，
           避免按一下方向键就把"3 秒静置"计时重置（那会让配平永远不启动）。
           v158.72：W/S 姿态通道也算干预（玩家自己在摆机头，不许抢杆）。 */
        var _inputOn = (_in70.yaw !== 0) || (_in70.thr !== 0) || (_manualP);
        if (_inputOn) fly.levelAt = _now68;
        var _since = fly.levelAt ? (_now68 - fly.levelAt) / 1000 : 999;
        var _bm = _AT ? _AT.levelMix(_since) : 1;
        var _hz = head.clone().addScaledVector(radial, -head.dot(radial));
        var _gearRaw = 0;
        if (_hz.lengthSq() > 1e-6) {
          _hz.normalize();
          var _g0 = 0;
          try { _g0 = M._groundAtUnit([_radN.x, _radN.y, _radN.z]) || 0; } catch (eG0) { }
          var _ds68 = [8, 16, 24], _hs68 = [];
          for (var _gi = 0; _gi < 3; _gi++) {
            var _u68 = _radN.clone().addScaledVector(_hz, _ds68[_gi]).normalize();
            var _g2 = 0;
            try { _g2 = M._groundAtUnit([_u68.x, _u68.y, _u68.z]) || 0; } catch (eG2) { }
            _hs68.push(_g2 - _g0);
          }
          _gearRaw = _AT ? _AT.gearPitch({ d: _ds68, h: _hs68 }) : 0;
        }
        /* 坡度低通：τ≈0.5s（FLY_GEAR_SMOOTH=2.0/s），防止地形噪声直接抖机体 */
        fly.gearSmooth = (_AT && _AT.smooth)
          ? _AT.smooth(fly.gearSmooth || 0, _gearRaw, (M.FLY_GEAR_SMOOTH || 2.0), dt)
          : _gearRaw;
        var _gear = fly.gearSmooth;
        var _curP = Math.asin(Math.max(-1, Math.min(1, head.dot(radial))));
        /* ============================================================
         * 目标俯仰**始终**是地形坡度，levelMix 只调**速率**：
         * ------------------------------------------------------------
         * 为什么不是 `cur + (gear-cur)*mix`：贴球面飞行时 head 与径向的
         *   夹角会被几何本身改变（沿 head 直线走、半径又被拉回球面 →
         *   head·radial 每帧涨一点，实测松手 3.5 秒自己飘到 12°）。
         *   那个漂移不是玩家的姿态，是副产物，必须持续配平掉。
         * 于是：mix=0 → 0.25×速率（还在飞，轻轻纠）；mix=1 → 1×速率
         *   （老板第 10 条「3 秒后 2 秒内恢复与地面平行」）。
         * ============================================================ */
        /* ============================================================
         * v158.77：俯仰改用**连续累计角** pitchAbs
         * ------------------------------------------------------------
         * 病根：`_curP = asin(head·radial)` 的取值只有 [−90°, 90°]，机头一过顶
         *   就开始"回落" —— 目标 >90° 时它与目标永远差着一截，于是：
         *   ① 翻不过去（一直在 80~90° 徘徊）；② 折回 2π 那一刻目标反向，
         *   画面瞬间跳到相反方向的同角度（老板第 1 条的猜测完全正确）。
         * 现在：pitchAbs 由每帧实际施加的增量累加（与偏航同一种"积分"写法），
         *   目标 = 地形/水平 + pitchMan 也是连续的 → 可以一路翻圈。
         * 只在读档/起降/瞬移时置 null，下一帧从 asin 重新对齐（见 flyToggle/land）。
         * ============================================================ */
        if (fly.pitchAbs == null || !isFinite(fly.pitchAbs)) fly.pitchAbs = _curP;
        var _pitchNow = fly.pitchAbs;
        /* 高空不贴地形：地形坡度只对"贴地飞行"有意义（8~24m 采样点在高空
           全是脚下这座山，会把机头强按成山坡角）。 */
        var _gearUse = (_aglNow <= (M.FLY_LOW_ZONE || 60)) ? _gear : 0;
        fly.gearPitchUse = _gearUse;
        var _tgtP = _gearUse + (fly.pitchMan || 0);
        var _dP = _tgtP - _pitchNow;
        /* ⚠️ mix=0 时不能"完全不动"：贴着球面飞，head·radial 每帧都在涨
           （几何副产物，速率 ≈ v/R）。所以下限取 v/R —— 只抵消漂移、
           不改变"玩家自己摆的姿态"。实测首版给 0.25× 速率（15.8°/s），
           2.4 秒就把人为抬起的 18° 抹掉了，第 10 条的"3 秒内别抢杆"根本没生效。
           mix=1 时才是真正的 FLY_LEVEL_RATE（1.1 rad/s ≈63°/s，2 秒走完 12°）。 */
        var _driftP = Math.abs(fly.v) / Math.max(1, R);
        /* v158.72：玩家在摆姿态时，速率下限提到 PITCH_RATE(0.6 rad/s) ——
           否则按 W 只会以 7.5°/s 往上爬，按钮像"按了没反应"。
           松手后回落到配平速率，机头慢慢回平。 */
        var _manRate = _manualP
          ? ((_FC70 && _FC70.PITCH_RATE) || M.FLY_PITCH_MAN_RATE || 0.6) : 0;
        var _capP = Math.max(_driftP,
          (M.FLY_LEVEL_RATE || 1.1) * (0.12 + 0.88 * _bm), _manRate) * dt;
        /* v158.75：目标越过 ±90° 时 asin 永远追不上（那是"翻过去"本身），
           速率提到 FLY_PITCH_LOOP_RATE —— 一个筋斗 ≈3 秒，不是 6 秒。 */
        if (Math.abs(fly.pitchMan || 0) > Math.PI * 0.5 - 0.02) {
          _capP = Math.max(_capP, (M.FLY_PITCH_LOOP_RATE || 2.2) * dt);
        }
        if (_dP > _capP) _dP = _capP;
        if (_dP < -_capP) _dP = -_capP;
        if (Math.abs(_dP) > 1e-5) {
          var _qG = new THREE.Quaternion().setFromAxisAngle(_right, _dP);
          head.applyQuaternion(_qG); _bank.applyQuaternion(_qG);
          /* ⚠️ 右轴不转的话，十几帧后它就与"真正的俯仰轴"偏开，翻圈会越转越歪 */
          _right.applyQuaternion(_qG);
          head.normalize();
          _bank.addScaledVector(head, -_bank.dot(head));
          if (_bank.lengthSq() < 1e-8) _bank.copy(radial);
          _bank.normalize();
          fly.pitchAbs = _pitchNow + _dP;      /* v158.77：累计角跟着增量走 */
        }
        /* 横滚回平：同样吃 levelMix（干预后 3s 开始、2s 内回到径向） */
        if (_bm > 0) {
          _bank.lerp(radial, Math.min(1, _bm * 2.4 * dt));
          _bank.addScaledVector(head, -_bank.dot(head));
          if (_bank.lengthSq() < 1e-8) _bank.copy(radial);
          _bank.normalize();
        }
        fly.gearPitch = _gear; fly.levelMix = _bm; fly.levelSince = _since;
      } else {
        /* ============================================================
         * 太空区（v158.72 规则变更）：**高度由姿态决定，不再由速度推**
         * ------------------------------------------------------------
         * 老板这轮说「仅在近地面时，高度与速度自动匹配」—— 反过来就是
         *   高空不再被速度绑架。旧版（v158.68/71）在太空区仍用 altOf(v)，
         *   于是"加速"永远等于"往上爬"，玩家没法在某个高度稳稳地飞。
         * 现在：
         *   · 无输入 → 高度不变（= 平飞绕星球，老板第 7 条）；
         *   · 抬头/低头 → 高度按 v·sin(俯仰) 积分（真爬升，不是电梯）；
         *   · 封顶 atmo.H_GRAV(360m)。
         * ============================================================ */
        var _curAglS = Math.max(0, _holdR - _terr);
        var _manualPS = Math.abs(fly.pitchMan || 0) > 0.02;
        var _pitchNowS = Math.asin(Math.max(-1, Math.min(1, head.dot(radial))));
        var _newAglS = _manualPS
          ? (_curAglS + Math.abs(fly.v) * Math.sin(_pitchNowS) * dt)
          : _curAglS;
        _newAglS = Math.max((M.FLY_MIN_AGL || 4),
          Math.min((_AT && _AT.H_GRAV) || 360, _newAglS));
        _holdR = _terr + _newAglS;
        fly.altRate = (_curAglS - _newAglS) / Math.max(1e-6, dt);
        _sink = fly.altRate;
        fly.lowOn = 0;
        /* v158.83：太空带不套禁飞区（AGL 已远高于 floor），但**必须把 floor 清掉**
           —— 否则 HUD/探针在太空带仍读到上一次近地的 floor 值（脏读）。 */
        fly.floor = 0; fly.floorOn = 0; fly.floorHold = 0;
        fly.wantAgl = _newAglS;
        _assist = true;
        /* 姿态：目标 = 手动俯仰（0 表示平飞）；速率吃手动档速率 */
        /* v158.77：与近地同口径 —— 用累计角，翻圈才连续 */
        if (fly.pitchAbs == null || !isFinite(fly.pitchAbs)) {
          fly.pitchAbs = Math.asin(Math.max(-1, Math.min(1, head.dot(radial))));
        }
        var _pitchNowS = fly.pitchAbs;
        var _tgtPs = fly.pitchMan || 0;
        var _dPs = _tgtPs - _pitchNowS;
        var _manRateS = _manualPS
          ? ((_FC70 && _FC70.PITCH_RATE) || M.FLY_PITCH_MAN_RATE || 0.6) : 0;
        var _capPs = Math.max((M.FLY_LEVEL_RATE || 1.1), _manRateS) * dt;
        if (_dPs > _capPs) _dPs = _capPs;
        if (_dPs < -_capPs) _dPs = -_capPs;
        if (Math.abs(_dPs) > 1e-5) {
          var _qS = new THREE.Quaternion().setFromAxisAngle(_right, _dPs);
          head.applyQuaternion(_qS); _bank.applyQuaternion(_qS);
          _right.applyQuaternion(_qS);
          head.normalize();
          _bank.addScaledVector(head, -_bank.dot(head));
          if (_bank.lengthSq() < 1e-8) _bank.copy(radial);
          _bank.normalize();
          fly.pitchAbs = _pitchNowS + _dPs;
        }
        _bank.lerp(radial, Math.min(1, 1.4 * dt));
        _bank.addScaledVector(head, -_bank.dot(head));
        if (_bank.lengthSq() < 1e-8) _bank.copy(radial);
        _bank.normalize();
        fly.gearPitch = 0; fly.levelMix = 1;
      }
    } else {
      /* 起飞 / 降落程序：holdR 由程序自己写，这里只兜底不改它 */
      fly.lowOn = 0; fly.altRate = 0;
      _holdR = (fly.holdR == null) ? pos.length() : fly.holdR;
      _sink = 0;
      fly.gearPitch = 0; fly.levelMix = 0;
    }

    var _rMax = M.ZOOM_MAX || R * 50;
    if (_holdR > _rMax) { _holdR = _rMax; fly.altRate = 0; }
    var _rMin = Math.max(R + (M.SURF_EYE || 1.7) * 1.6, _terr + 4);
    if (_holdR < _rMin) { _holdR = _rMin; fly.altRate = 0; _sink = 0; }
    pos.setLength(_holdR);
    fly.holdR = _holdR;
    fly.sink = _sink;
    fly.pitch = Math.asin(Math.max(-1, Math.min(1, head.dot(radial))));
    fly.assistOn = _assist ? 1 : 0;
    fly.landHint = (Math.max(0, _holdR - _terr) <= (M.FLY_LAND_HINT_ALT || 45)) ? 1 : 0;
    /* v158.77：把右轴存回去（与 head 正交化）—— 下一帧从这份连续基继续 */
    _right.addScaledVector(head, -_right.dot(head));
    if (_right.lengthSq() > 1e-6) {
      _right.normalize();
      fly.right = [_right.x, _right.y, _right.z];
    } else { fly.right = null; }
    _commitFlight(fly, pos, head, _bank, dt);
    return !!(l || r || u || dn || w || s || a || d || fly.v);
  }
  M.flyTick = _tickFlight;
  /* 探针出口（只读纯函数）：飞行状态快照 —— 给 smoke 断言/探针用。 */
  /* v158.53：探针出口扩为「机体 up + 横滚角 + 导航快照」，velTurn 整条退役。
     仍保留 lookYaw/lookPitch 只读字段（地表态环视仍需，飞行态恒 0）。 */
  M.flyProbe = function () {
    var f = M._fly || {};
    return { v: f.v || 0, pos: f.pos ? f.pos.slice() : null,
      head: f.head ? f.head.slice() : null, vel: f.vel ? f.vel.slice() : null,
      up: f.up ? f.up.slice() : null,
      active: !!f.active, climb: f.climb || 0, trail: 0,   /* v158.57 尾迹退役，恒 0 */
      alt: f.pos ? (Math.hypot(f.pos[0], f.pos[1], f.pos[2]) - R) : null,
      max: M.FLY_MAX, back: M.FLY_BACK_MAX, accel: M.FLY_ACCEL,
      turn: M.FLY_TURN, lookK: M.FLY_LOOK_K, roll: M.FLY_ROLL,
      yawRate: M.FLY_YAW_RATE, camTurn: M.FLY_CAM_TURN,
      camTail: f.camTail ? f.camTail.slice() : null,
      /* v158.56：climbRate（↑↓ 电梯）随 FLY_CLIMB 退役；改为只读新口径 */
      /* ⛔ v158.63：aimRate（FLY_AIM_RATE）随角加速度控制器退役，
         改为只读 turnAccel / turnDecay（转向的建立与回收速率）。 */
      aimMax: M.FLY_AIM_MAX, screenY: M.FLY_SCREEN_Y,
      turnAccel: M.FLY_TURN_ACCEL, turnDecay: M.FLY_TURN_DECAY,
      parkRate: M.FLY_PARK_RATE,
      phase: f.phase || 'cruise', phaseT: f.phaseT || 0,
      aim: f.aim ? f.aim.slice() : null,
      /* v158.71：camUp 退役 → camDown（俯角规范量，机位高度由它反解） */
      camBack: M.FLY_CAM_BACK, camDown: M.FLY_CAM_DOWN, camMix: M.FLY_CAM_MIX,
      /* v158.57：引力下沉的只读快照；v158.63 补低空高度保持三项 */
      gravSink: M.FLY_GRAV_SINK, pitchRate: M.FLY_PITCH_RATE, trim: M.FLY_TRIM,
      lowAlt: M.FLY_LOW_ALT, thrAlt: M.FLY_THR_ALT, landHintAlt: M.FLY_LAND_HINT_ALT,
      landSink: M.FLY_LAND_SINK,
      pitch: f.pitch || 0, sink: f.sink || 0,
      holdR: f.holdR == null ? null : f.holdR,
      holdAlt: f.holdR == null ? null : (f.holdR - R),
      /* v158.63：转向角速度 / 竖直速率 / 低空带 / 地面指引目标 / 着陆提示 */
      turnRate: f.turnRate || 0, altRate: f.altRate || 0, lowOn: f.lowOn || 0,
      /* v158.66：姿态自由的只读快照（杆量 / 三轴角速度 / 辅助开关） */
      nx: f.nx || 0, ny: f.ny || 0,
      rateYaw: f.rateYaw || 0, ratePitch: f.ratePitch || 0, rateRoll: f.rateRoll || 0,
      assistOn: f.assistOn || 0, rollAng: f.rollAng || 0,
      /* v158.65：起飞两段式（竖直拔高 + 地形下限）只读快照 */
      takeoffLift: M.FLY_TAKEOFF_LIFT, takeoffLiftK: M.FLY_TAKEOFF_LIFT_K,
      takeoffClear: M.FLY_TAKEOFF_CLEAR,
      /* v158.68：分区 / 档位 / 地形配平 / 进入大气层 / 导航 / 相机环绕 */
      zone: f.zone || 'ground', thrN: f.thrN || 0, thrT: f.thrT || 0,
      approach: f.approach || 0, gearPitch: f.gearPitch || 0,
      levelMix: f.levelMix || 0, levelSince: f.levelSince || 0,
      wantAgl: f.wantAgl || 0, camOrbit: f.camOrbit || 0,
      camPitchOff: f.camPitchOff || 0,
      gotoOn: !!f.goto, gotoDist: f.gotoDist || 0,
      parkWant: f.parkWant ? f.parkWant.slice() : null, landHint: f.landHint || 0,
      bank: M._bankAngle || 0, nav: M._flyNavState ? M._flyNavState() : null,
      /* ⚠️ v158.57：相机俯仰必须叫 camPitch —— 旧字段名 `pitch` 与机头俯仰
         同名，会把 `pitch: f.pitch` 静默覆盖成相机值（探针⑤实测读到 +24.2°
         的相机俯仰、而机头其实是 −28.6°）。两个 pitch 语义不同，不许共用键名。 */
      yaw: camO.yaw, camPitch: camO.pitch, dir: camO.dir ? camO.dir.slice() : null,
      lookYaw: camO.lookYaw, lookPitch: camO.lookPitch,
      camPos: M._flyCam ? M._flyCam.pos.slice() : null };
  };
  /* ============================================================
   * v158.56：鼠标**指示飞行方向**（唯一入口：mousemove / 探针都走它）
   * ------------------------------------------------------------
   * 屏幕坐标 → 相对屏幕中心的偏离方向 → 相对**当前机体基**的 yaw/pitch →
   * 世界方向 aim。算一次写进 fly.aim 并锁定，机头限速朝它转（到位即停）；
   * 鼠标回到中心死区 → aim=null，保持当前航向，不会一直打转。
   * 这是「指示」而不是「相对拖动」：鼠标停在哪，飞船就朝那个方向飞。
   * ============================================================ */
  M._flyAimAt = function (px, py) {
    var f = M._fly;
    if (!f) return null;
    /* ============================================================
     * ⛔ v158.68 整条退役（老板「取消太空中的鼠标指向」「在近地面飞行时，
     *   取消鼠标指向，飞行方向完全由 wsad 决定」）
     * ------------------------------------------------------------
     * 这个函数原来是 v158.66 的**操纵杆**：屏幕坐标 → 相对中心的偏移 →
     * 机体基 yaw/pitch → 世界目标方向，写进 fly.aim / fly.nx / fly.ny。
     * 飞行方向现在只由 A/D 偏航 + W/S 调速决定（速度再决定高度），
     * 鼠标不参与任何控制。
     * 保留函数是因为 mousemove 仍在调它 —— 这里只做**清零**，顺手把上一版
     * 遗留在 fly 上的杆量擦掉，避免残留继续驱动转向。
     * 去向：右键 = 只转相机（fly.camOrbit / camPitchOff），不影响航向。
     * ============================================================ */
    f.aim = null; f.aimPitch = null; f.nx = 0; f.ny = 0;
    return null;
  };

  /* ============================================================
   * v158.56：起飞 / 降落（唯一出入口；空格键与探针共用同一函数）
   * ------------------------------------------------------------
   * 起飞点取「当前相机方向对应的地表上方」，机头沿径向向外拉起 35° ——
   * 于是起飞能看到星球在脚下展开，不是黑屏直上。程序由 _tickProgram 跑。
   * ============================================================ */
  M.flyLaunch = function () {
    var f = M._fly;
    if (!f || !cam || !cam.quaternion) return false;
    /* ============================================================
     * v158.62：「已登机但未起飞」(boarded) 必须是可起飞的 ——
     *   旧守卫 `active && !_surf` 会把它当成"已经在飞"直接拒绝，
     *   于是 F 登机后按空格什么都不会发生（探针④实测停在 boarded）。
     * 且 boarded 起飞要**从停放点原地起跳**，不能像地面起飞那样把
     *   飞行器瞬移到 camO.dir 上方 8.5m —— 那会让停好的机凭空挪走。
     * ============================================================ */
    /* v158.63：`landed`（落地后人还在机上）与 `boarded`（从外面登机）同一条
       起飞通道 —— 都是"从停放点原地起跳"，不瞬移到相机下方。 */
    if ((f.phase === 'boarded' || f.phase === 'landed') && f.pos && f.head) {
      /* v158.74（第 7 条）：起飞**从 5 m/s 起步**，不是 0 —— 老板「登机起飞默认开始速度为5m/秒」。
         0 起步会让起飞程序末段的速度曲线从 0 拉满，落地观感是"按什么都没动，然后突然窜出去"。 */
      f.phase = 'takeoff'; f.phaseT = 0;
    f.pitchAbs = null; f.pitchMan = 0; f.right = null;   /* v158.77 */ f.v = (M.FLY_TAKEOFF_V || 5); f.vt = f.v; f.sink = 0;
    f.altLock = null; f._vtSeen = null;    /* v158.99：起飞后重新配平一次高度 */
      f.pitchAbs = null; f.pitchMan = 0; f.right = null;   /* v158.77：起飞从水平重新开始计 */
      f.aim = null; f.aimPitch = null;
      f.parkWant = null; f.turnRate = 0; f.altRate = 0; f.lowOn = 0;
      f.rateYaw = 0; f.ratePitch = 0; f.rateRoll = 0; f.nx = 0; f.ny = 0;   /* v158.66 */
      f.launchHead = f.head.slice();
      f.landR0 = null;
      f.holdR = Math.hypot(f.pos[0], f.pos[1], f.pos[2]);
      f.takeoffR0 = f.holdR;                 /* v158.65：竖直段基准（常量） */
      /* v158.63：landed 的 active 现在是 false（人在机上但不操纵）——
         起飞这一帧必须立刻置真，否则 _onShipNow() 会空一帧、镜头闪回轨道位。 */
      f.active = true;
      try { M._surf = false; } catch (eB62) { }
      /* v160.4：牛顿模型第一次升空就把键位说清楚 —— 玩家不该靠猜
       （W/S 前后、A/D 左右、Q/E 上下，各是机体轴上的一个力）。 */
    try {
      if (GAME.ui && GAME.ui.toast) GAME.ui.toast('🚀 起飞 · W/S 前后 · A/D 左右 · Q/E 上下（三轴推力，姿态自动追航迹）');
    } catch (eB62b) { }
      return true;
    }
    if (f.active && !M._surf) return false;               /* 已经在飞，不重复起飞 */
    M._surfInspect = false;                               /* v158.63 */
    var _dir = (camO.dir && camO.dir.length === 3) ? camO.dir.slice() : [0, 1, 0];
    var _rad = new THREE.Vector3(_dir[0], _dir[1], _dir[2]);
    if (_rad.lengthSq() < 1e-8) _rad.set(0, 1, 0);
    _rad.normalize();
    var _alt0 = (M.SURF_EYE || 1.7) * 1.5 + 6;
    /* 先切出地表：_surf 守卫会直接把飞行通道关掉，必须在起跳前切 */
    if (M._surf) { try { M.surfaceMode(false); } catch (eL0) { } }
    var _p = _rad.clone().multiplyScalar(R + _alt0);
    var _tang = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    _tang.addScaledVector(_rad, -_tang.dot(_rad));
    if (_tang.lengthSq() < 1e-6) _tang.crossVectors(new THREE.Vector3(0, 1, 0), _rad);
    if (_tang.lengthSq() < 1e-6) _tang.set(1, 0, 0);
    _tang.normalize();
    var _a35 = 35 * Math.PI / 180;
    var _h = _rad.clone().multiplyScalar(Math.cos(_a35))
      .addScaledVector(_tang, Math.sin(_a35)).normalize();
    f.pos = [_p.x, _p.y, _p.z];
    f.head = [_h.x, _h.y, _h.z];
    f.vel = [_h.x, _h.y, _h.z];
    f.vdir = [_h.x, _h.y, _h.z];      /* v160.4：牛顿模型的速度方向（起飞即机头方向） */
    f.up = [_rad.x, _rad.y, _rad.z];
    f.launchHead = [_h.x, _h.y, _h.z];
    f.v = (M.FLY_TAKEOFF_V || 5); f.vt = f.v; f.active = true; f.aim = null;   /* v158.74：起飞默认 5 m/s */
    f.phase = 'takeoff'; f.phaseT = 0;
    f.landR0 = null;
    /* v158.57：高度/俯仰状态从起飞点重置 —— 否则 holdR 还是上一轮的值，
       起飞后第一帧就会被 setLength 拽到旧高度。 */
    f.holdR = _p.length();
    f.takeoffR0 = f.holdR;               /* v158.65：竖直段基准（常量） */
    f.camTail = [-_h.x, -_h.y, -_h.z];   /* v158.58：起飞相机就位在机尾 */
    f.pitch = Math.asin(Math.max(-1, Math.min(1, _h.dot(_rad))));
    f.sink = 0; f.autoLand = 0;
    try { _zoomTarget = _p.length() - R; _zoomLastT = 0; } catch (eL1) { }
    try { _ensureShip(); _paintShip(); } catch (eL2) { }
    try { if (GAME.ui && GAME.ui.toast) GAME.ui.toast('🧑‍✈️ 登机 · 🚀 起飞程序启动'); } catch (eL3) { }
    return true;
  };
  M.flyLand = function () {
    var f = M._fly;
    if (!f || !f.active || M._surf) return false;
    if (f.phase === 'takeoff' || f.phase === 'landing') return false;
    f.phase = 'landing'; f.phaseT = 0; f.aim = null;
    f.rateYaw = 0; f.ratePitch = 0; f.rateRoll = 0; f.nx = 0; f.ny = 0;   /* v158.66 */
    f.landR0 = f.pos ? Math.hypot(f.pos[0], f.pos[1], f.pos[2]) : (camO.dist || R * 2);
    /* v158.59：记下**降落前的水平朝向**。降落程序会把机头压向球心（−73°），
       直接用落地那一刻的 head 当停放姿态，飞行器会竖直插在地上
       （实机图 v15859-C 拍到）。停好后要摆平成机头朝前的姿态。 */
    if (f.pos && f.head) {
      var _pk = _flyVec(f.pos).normalize();
      var _pt = _flyVec(f.head).normalize();
      _pt.addScaledVector(_pk, -_pt.dot(_pk));
      if (_pt.lengthSq() < 1e-6) _pt.crossVectors(_pk, new THREE.Vector3(0, 1, 0));
      if (_pt.lengthSq() < 1e-6) _pt.set(1, 0, 0);
      f.landHead = [_pt.normalize().x, _pt.y, _pt.z];
    }
    /* ⚠️ v158.57：这里**不许**清 autoLand —— 自动着陆是先置 1 再调本函数，
       清掉就等于"自动着陆永远读不到标记"（探针⑥实测 autoLand=0）。
       标记由 flyLaunch / 落地分支统一清。 */
    /* ⛔ v158.57：尾迹整条退役，这里的清理一并删除。 */
    try { if (GAME.ui && GAME.ui.toast) GAME.ui.toast('🛬 降落程序启动'); } catch (eL4) { }
    return true;
  };
  /* ============================================================
   * v158.59：**下机** —— 进地表层的唯一入口。
   * ------------------------------------------------------------
   * 老板「地面不要切换成人。做一个飞行器着陆，然后出来之后才是人」：
   * 着陆只是把飞行器停在地上（phase=landed），人不会自己出现；
   * 只有玩家主动下机，才 surfaceMode(true) 建地表、现出人物。
   * 这样"飞行"与"地面"之间不再有按高度自动跳的开关 —— 只有一个动作。
   * ============================================================ */
  M.flyExit = function () {
    var f = M._fly;
    M._surfInspect = false;
    M._camPosPrev = null;                            /* v158.65：换模式不拖影 */                          /* v158.63：下机退出"看机"机位 */
    /* v158.62：允许从 landed（落地后人没上来）**或 boarded（已登机但还没起飞）**下机 */
    if (!f || (f.phase !== 'landed' && f.phase !== 'boarded')) return false;
    f.phase = 'dock'; f.phaseT = 0;
    f.pitchAbs = null; f.pitchMan = 0; f.right = null;   /* v158.77 */
    f.parkWant = null; f.turnRate = 0; f.altRate = 0; f.lowOn = 0;   /* v158.63 */
    /* ============================================================
     * v158.59：下机时的**相机朝向**必须主动给。
     * ------------------------------------------------------------
     * 地表分支的规则是"`_surfDir` 非空就保持玩家视线"，而飞行态没有
     * `_surfDir`；不设的话它复用 `_prevF`（降落时的 −73° 俯冲视线）——
     * 下机后相机还盯着脚下，人就在画面外（实机图 v15859-D 拍到）。
     * 这里按**降落前的水平朝向**给一个正常第三人称视线。
     * ============================================================ */
    try {
      var _pkX = f.pos ? _flyVec(f.pos).normalize() : new THREE.Vector3(0, 1, 0);
      var _phX = f.landHead ? _flyVec(f.landHead) : new THREE.Vector3(0, 0, -1);
      _phX.addScaledVector(_pkX, -_phX.dot(_pkX));
      if (_phX.lengthSq() < 1e-6) _phX.crossVectors(_pkX, new THREE.Vector3(0, 0, 1));
      if (_phX.lengthSq() < 1e-6) _phX.set(1, 0, 0);
      _phX.normalize();
      M._surfDir = _phX.clone();
      M._surfRight = new THREE.Vector3().crossVectors(_phX, _pkX).normalize();
      M._surfAnchor = null;
      /* 下机用**近距**第三人称（16 ↔ 3.2 档里取 5.5m）：地表默认 16m 是给
         "从高空滚下来"的大视野准备的，直接套用会让人只占十几个像素
         （实机图 v15859-D 抓到）。滚轮仍可自己拉远拉近。 */
      M._surfCamDist = Math.max(M.SURF_CAM_MIN_DIST || 3.2,
        Math.min(M.SURF_CAM_DIST || 16, 5.5));
      /* 俯角也调平：地表默认 SURF_CAM_EL=1.0 rad(≈57°) 是"俯视看地图"的
         角度，刚下机就套用等于低头看脚（看不到地平线）。0.42 rad ≈ 24°
         是正常第三人称背后视角，玩家仍可用右键自己调。 */
      M.SURF_CAM_EL = 0.42;
      camO.lookYaw = 0; camO.lookPitch = 0;
    } catch (eEx0) { }
    /* ============================================================
     * v158.59：把**玩家位姿落到落点** —— 这才叫"下机"。
     * ------------------------------------------------------------
     * 不写这一步，地表态的玩家小人还停在进入飞行前的位置（可能在几百米
     * 外），相机对着落点地面，人在画面外（实机图 v15859-D 拍到）。
     * 走 P0 的唯一出口 setPlayerPose，不直接写 state。
     * ============================================================ */
    try {
      var _dpX = f.pos ? _flyVec(f.pos).normalize() : new THREE.Vector3(0, 1, 0);
      var _hX = (M._groundAtUnit ? M._groundAtUnit([_dpX.x, _dpX.y, _dpX.z]) : 0) || 0;
      var _yawX = 0;
      if (f.landHead) {
        /* yaw：把水平朝向换算成球面方位（与 playerPose 同口径：yaw 绕径向） */
        var _rgtX = new THREE.Vector3().crossVectors(f.landHead ? _flyVec(f.landHead) : new THREE.Vector3(1, 0, 0), _dpX);
        if (_rgtX.lengthSq() > 1e-8) _yawX = 0;
      }
      M.setPlayerPose({ dir: [_dpX.x, _dpX.y, _dpX.z], h: _hX, yaw: _yawX, v: [0, 0, 0], ci: null });
    } catch (eEx4) { }
    /* 先收起飞行器再交班：surfaceMode 里 placeCamera 会读 fly.active，
       顺序反了会多渲染一帧"人在飞行器上"的重叠。 */
    f.active = false;
    try { M.surfaceMode(true); } catch (eEx) { }
    try { _paintShip(); } catch (eEx1) { }
    try { if (GAME.ui && GAME.ui.toast) GAME.ui.toast('🚶 已下机'); } catch (eEx2) { }
    return true;
  };

  /* ============================================================
   * v158.62（老板「设置 F 作为登入飞行器的按键。当人物登上飞行器时，
   *   操纵对象改为飞行器」）
   * ------------------------------------------------------------
   * 地面状态机补一个中间态 `boarded`（已登机、还没起飞）：
   *   landed（机停着、人在外面）--F--> boarded（人在机上、可操纵）
   *   boarded --空格--> takeoff（起飞）
   *   boarded --F--> 下机（回 landed/dock，人出现）
   * 为什么不能"登机即起飞"：老板把「登机」和「起飞」当两件事，
   *   而且"操纵对象改为飞行器"要能在**地面**上先成立。
   * ============================================================ */
  M.flyBoard = function () {
    var f = M._fly;
    if (!f || !f.pos || !f.head) return false;
    if (f.active) return false;                      /* 已经在机上 */
    /* landed（刚落稳）与 dock（已下机）都是"机停在地上、人在外面" */
    if (f.phase !== 'landed' && f.phase !== 'dock') return false;
    /* ============================================================
     * v158.68（老板「飞行器在近地面的时候，人物只有接近一定距离范围才能登机」）
     * ------------------------------------------------------------
     * 距离取**切平面弧长**（角度 × R），不是三维直线 —— 人和机都在球面上，
     * 直线距离会被半径放大误差（12m 外读成 11.4m 之类）。
     * 超过 atmo.BOARD_RANGE(6m) → 拒绝 + 提示实际距离，不切换操纵对象。
     * ============================================================ */
    var _ppB = (M.playerPose ? M.playerPose() : null);
    var _brB = (GAME.atmo && GAME.atmo.BOARD_RANGE) || 6;
    if (_ppB && _ppB.dir) {
      var _fpB = _flyVec(f.pos).normalize();
      var _pdB = _flyVec(_ppB.dir);
      if (_pdB.lengthSq() > 1e-9) {
        _pdB.normalize();
        var _angB = Math.acos(Math.max(-1, Math.min(1, _fpB.dot(_pdB))));
        var _distB = _angB * R;
        if (_distB > _brB) {
          try {
            if (GAME.ui && GAME.ui.toast) {
              GAME.ui.toast('🚶 走近一点才能登机（' + _distB.toFixed(0) + 'm > ' + _brB + 'm）');
            }
          } catch (eBR68) { }
          return false;
        }
      }
    }
    f.phase = 'boarded'; f.phaseT = 0;
    f.v = 0; f.vt = 0; f.sink = 0; f.aim = null; f.aimPitch = null;
    f.altLock = null; f._vtSeen = null;    /* v158.99 */
    f.rateYaw = 0; f.ratePitch = 0; f.rateRoll = 0; f.nx = 0; f.ny = 0;   /* v158.66 */
    f.parkWant = null;                      /* v158.63：登机即结束地面指引 */
    f.turnRate = 0; f.altRate = 0; f.lowOn = 0;
    f.holdR = Math.hypot(f.pos[0], f.pos[1], f.pos[2]);
    f.active = true;                                 /* ← 操纵对象切换成飞行器 */
    M._surfInspect = false;                          /* v158.63：登机即退出"看机"机位 */
    /* 退出地表态：`_onShip` 一旦为真，placeCamera 就不会再派生地表；
       surfaceMode(false) 把相机推离地面，随后飞行机位接管（同一帧内完成）。 */
    try { M._surf = false; M.surfaceMode(false); } catch (eB1) { }
    /* 人物位姿收到飞行器所在点（再下机时人从这里出来） */
    try {
      var _bd = _flyVec(f.pos).normalize();
      var _bh = M._groundAtUnit([_bd.x, _bd.y, _bd.z]) || 0;
      M.setPlayerPose({ dir: [_bd.x, _bd.y, _bd.z], h: _bh, yaw: 0, v: [0, 0, 0], ci: null });
    } catch (eB2) { }
    f.camTail = (function () {
      var h = _flyVec(f.head).normalize().negate();
      return [h.x, h.y, h.z];
    })();
    _paintShip();
    try { if (GAME.ui && GAME.ui.toast) GAME.ui.toast('🧑‍✈️ 已登机 · 按 R 升空'); } catch (eB3) { }
    return true;
  };

  /* ============================================================
   * v158.68（老板第 9 条）：飞行目标寻路
   * ------------------------------------------------------------
   * flyGoto(dir)     —— 给一个世界方向（三维，内部投到切平面），锁定航向。
   * flyGotoCity()    —— 取本城（state.cities 里 self 优先，其次第一个），
   *                     用 SP.cells[ci].dir 换成方向再调 flyGoto。
   * 两者都只写 `fly.goto`，真正的转向/调速在 _tickFlight 里做 ——
   * 与地面指引（parkWant）同一纪律：**定目标，不直接改姿态**。
   * ============================================================ */
  M.flyGoto = function (dir) {
    var f = M._fly;
    if (!f || !f.pos || !f.head) return false;
    if (f.phase !== 'cruise') return false;
    if (!dir || dir.length !== 3) return false;
    var rad = _flyVec(f.pos).normalize();
    var v = _flyVec(dir);
    v.addScaledVector(rad, -v.dot(rad));
    if (v.lengthSq() < 1e-8) return false;
    v.normalize();
    f.goto = [v.x, v.y, v.z];
    f.gotoAt = Date.now();
    f.gotoDist = Math.acos(Math.max(-1, Math.min(1, rad.dot(v)))) * R;
    try {
      if (GAME.ui && GAME.ui.toast) {
        GAME.ui.toast('🧭 航向已锁定 · 剩余约 ' + Math.round(f.gotoDist) + 'm');
      }
    } catch (eGF68) { }
    return true;
  };
  M.flyGotoCity = function () {
    var st = (GAME && GAME.state) || {};
    var list = st.cities || [];
    var city = null;
    for (var i = 0; i < list.length; i++) {
      if (list[i] && (list[i].self || list[i].home)) { city = list[i]; break; }
    }
    if (!city) {
      for (var j = 0; j < list.length; j++) {
        if (list[j] && list[j].ci != null) { city = list[j]; break; }
      }
    }
    if (!city || city.ci == null) {
      try { if (GAME.ui && GAME.ui.toast) GAME.ui.toast('🧭 没有可导航的城池'); } catch (eGC0) { }
      return false;
    }
    var cell = (SP && SP.cells) ? SP.cells[city.ci] : null;
    if (!cell || !cell.dir) return false;
    return M.flyGoto(cell.dir);
  };

  /* ============================================================
   * v158.77（老板第 8 条「在底部菜单栏形成一个飞行器菜单，点击之后把飞行器
   *   瞬间转移到当前人物位置」）
   * ------------------------------------------------------------
   * 只做一件事：把停放的机体搬到人物脚下（脚面 +1.2m），机头朝人物当前朝向，
   *   相位置 landed（可以按 F 上机、按 R 起飞）。
   * 拒绝的情形都给出原因，不静默：
   *   · 已经登机（召回自己没意义）；
   *   · 找不到人物位姿；
   *   · 中心区（街区态）—— 街区里跑的是另一套坐标，机体搬进去会穿模。
   * ============================================================ */
  M.recallShip = function () {
    var f = M._fly;
    if (!f) return { ok: false, msg: '还没有飞行器' };
    if (M.inVehicle && M.inVehicle()) return { ok: false, msg: '已登机 —— 先落地按 F 下机' };
    if (M.DISTRICT && GAME.district && GAME.district.active) return { ok: false, msg: '街区里不能召回（先按 Q 退出街区）' };
    var p = M.playerPose ? M.playerPose() : null;
    if (!p || !p.dir) return { ok: false, msg: '找不到人物位置' };
    var gh = 0;
    try { gh = M.surfTopAt(p.dir) || (R + (M._groundAtUnit(p.dir) || 0)); } catch (eR) { gh = R; }
    var rr = gh + 1.2;
    var yaw = p.yaw || 0;
    var rad = new THREE.Vector3(p.dir[0], p.dir[1], p.dir[2]).normalize();
    var eh = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    if (eh.lengthSq() < 1e-6) eh.set(0, 0, 1);
    eh.addScaledVector(rad, -eh.dot(rad));
    if (eh.lengthSq() < 1e-6) eh.copy(new THREE.Vector3(0, 1, 0).cross(rad));
    eh.normalize();
    f.pos = [rad.x * rr, rad.y * rr, rad.z * rr];
    f.head = [eh.x, eh.y, eh.z];
    f.up = [rad.x, rad.y, rad.z];
    f.phase = 'landed'; f.phaseT = 0;
    f.active = false; f.v = 0; f.vt = 0; f.holdR = rr;
    f.pitchAbs = null; f.pitchMan = 0; f.right = null;
    try { _paintShip(); } catch (eP) { }
    try { if (GAME.ui && GAME.ui.toast) GAME.ui.toast('🚀 飞行器已召回到你身边（F 上机）'); } catch (eT) { }
    return { ok: true, at: [rad.x * rr, rad.y * rr, rad.z * rr] };
  };

  M.flyToggle = function () {
    var f = M._fly;
    if (!f) return false;
    /* ============================================================
     * v158.63（规则变更，对 v158.62「空格起降 / landed→board」）
     * ------------------------------------------------------------
     * 老板「按 R 键进入着陆程序」「重新登入飞机后不可直接操纵，需按 R 键升空」：
     *   **R = 起降程序键**，只做起降；登机/下机归 F。
     *     · boarded（已登机未起飞）→ R 升空 → takeoff
     *     · 巡航中（active）        → R 进入着陆程序 → landing
     *     · 其它（landed/dock/takeoff/landing）→ 不做事，返回 false
     *   landed 站外面按 R 不登机（那是 F 的活），避免"一个键两个语义"。
     * ⛔ 空格不再是起降键（v158.62 的「空格起降」整条退役）：两个键做同一件
     *    事只会让 HUD 提示和玩家记忆互相打架。
     * ============================================================ */
    if (f.phase === 'boarded' || f.phase === 'landed') return M.flyLaunch();
    if (f.active && !M._surf && f.phase === 'cruise') return M.flyLand();
    return false;
  };

  /* ============================================================
   * v158.63（老板「左键长按为飞行器指引飞行方向，记住，方向只能缓慢转动」）
   * ------------------------------------------------------------
   * 地面指引的唯一写入口：给一个**世界方向**（通常是"从机体指向鼠标地面点"），
   * 写进 `fly.parkWant`。真正的转向在 _tickFlight 的冻结分支里按
   * FLY_PARK_RATE(≈18°/s) 慢慢转 —— 这里只定目标，绝不直接改 head。
   * 只接受"停在机库里"的状态（landed/dock）；飞行中/已登机返回 false。
   * ============================================================ */
  M.flyAimShip = function (dir) {
    var f = M._fly;
    if (!f || !f.pos || !f.head) return false;
    if (f.active || (f.phase !== 'landed' && f.phase !== 'dock')) return false;
    if (!dir || dir.length !== 3) return false;
    var _rad = _flyVec(f.pos).normalize();
    var v = _flyVec(dir);
    v.addScaledVector(_rad, -v.dot(_rad));          /* 投到切平面：俯仰不参与机头 */
    if (v.lengthSq() < 1e-8) return false;
    v.normalize();
    f.parkWant = [v.x, v.y, v.z];
    return true;
  };

  /* ============================================================
   * v158.63：**停放的飞行器在哪** —— 地面交互（右键检视 / 长按指引）共用。
   * 返回 null = 没有可交互的机体（从未飞过 / 在飞 / 已登机 / 超出半径）。
   * 只认 landed 与 dock：boarded 时人在机上，右键该是环顾而不是看机。
   * ============================================================ */
  M._parkedShipNear = function (rMax) {
    var f = M._fly;
    if (!f || !f.pos || !f.head) return null;
    if (f.active || (f.phase !== 'landed' && f.phase !== 'dock')) return null;
    var pp = M.playerPose();
    if (!pp || !pp.dir) return null;
    var _pr = R + ((pp.h != null && isFinite(pp.h)) ? pp.h : (M._groundAtUnit(pp.dir) || 0));
    var P = new THREE.Vector3(pp.dir[0] * _pr, pp.dir[1] * _pr, pp.dir[2] * _pr);
    var S = _flyVec(f.pos);
    var d = P.distanceTo(S);
    if (d > (rMax || 14)) return null;
    return { pos: S, dist: d, phase: f.phase };
  };

  /* ============================================================
   * v158.44（老板「人太大又太小了。我建议，人的占屏比例应该相对固定，
   *   则在高空时，人物会比例放大。在地面时，人甚至应该小于树才对」）
   * ------------------------------------------------------------
   * **屏占比固定缩放**：人物世界尺寸随"相机到人的距离"动态缩放，
   *   屏幕占比恒为 FIG_SCREEN_FRAC（2.5% 屏高）—— 高空放大看得见、
   *   地面 clamp 回基准比例（buildFigures 的 baseScale ≤1.45，人 1.74m
   *   < 最矮的树 2.7m）。
   * 公式：worldH = frac × 2d × tan(fov/2)；scale = max(base, worldH / 1.2)
   *   （1.2 = 方块人几何身高；actor 骨骼替身已对齐 1.2）。
   * 每帧跑（只写 2 个 group 的 scale，无重建、零开销），placeCamera 之后调用
   *   用本帧相机位置算距离。
   * ============================================================ */
  M.FIG_SCREEN_FRAC = 0.025;   /* 人形目标屏高占比（2.5%） */
  M.FIG_BASE_H = 1.2;          /* 方块人几何身高（scale 的基准） */
  function _figScaleTick() {
    if (!figRoot || !figCache) return;
    if (!cam || !cam.position || !cam.fov) return;
    var st = GAME.state;
    if (!st) return;
    var pp = M.playerPose();
    if (!pp || !pp.dir) return;
    var _pr = R + ((pp.h != null && isFinite(pp.h)) ? pp.h : 0);
    var _dF = Math.hypot(
      cam.position.x - pp.dir[0] * _pr,
      cam.position.y - pp.dir[1] * _pr,
      cam.position.z - pp.dir[2] * _pr);
    _dF = Math.max(0.1, _dF);
    var _whF = (M.FIG_SCREEN_FRAC || 0.025) * 2 * _dF * Math.tan(cam.fov * Math.PI / 360);
    /* v158.46d：_sF 不再有 Math.max(1, …) 下限 —— 近处屏占比对应的目标尺寸
       小于 1× 时允许小于 1（基准 base 才是真下限：0.5 → 人 0.6m）。
       旧写法 max(1,…) 会把地表人物钉死在 1×，基准 0.5 永远不生效。 */
    var _sF = _whF / (M.FIG_BASE_H || 1.2);
    M._figScale = _sF;                 /* 探针读数 */
    M._figDist = _dF;
    /* 只缩**玩家小人**（stand）—— 城市人偶（city）是"城市的标志"，跟着放大
       会盖过城池本身；老板要固定屏占比的是"人物"，不是城市标记。 */
    var _fst = figCache.stand;
    if (_fst && _fst.g) {
      var _base = _fst.g.userData.baseScale || 1;
      _fst.g.scale.setScalar(Math.max(_base, _sF));
    }
  }
  M.figScaleTick = _figScaleTick;
  /* 探针出口（只读纯函数）：给定距离算目标 scale（同 _figScaleTick 公式；
     v158.46d 起无 1× 下限，与 _figScaleTick 同源） */
  M.figScaleOf = function (d, fov) {
    var f = fov == null ? 42 : fov;
    var wh = (M.FIG_SCREEN_FRAC || 0.025) * 2 * Math.max(0.1, d) * Math.tan(f * Math.PI / 360);
    return wh / (M.FIG_BASE_H || 1.2);
  };
  /* 探针出口（只读）：stand/city 人偶当前 scale —— 供行为断言用
     （figCache 是闭包变量，测试不能直接读）。 */
  M.figScaleProbe = function () {
    var out = { stand: null, city: null, base: null, dist: M._figDist || null, err: M._fsErr1 || null };
    try {
      if (figCache && figCache.stand && figCache.stand.g) {
        out.stand = figCache.stand.g.scale.x;
        out.base = figCache.stand.g.userData.baseScale || null;
      }
      if (figCache && figCache.city && figCache.city.g) out.city = figCache.city.g.scale.x;
    } catch (eFP) { out.err = String((eFP && eFP.message) || eFP); }
    return out;
  };
  /* 探针出口（只读纯函数）：滚轮曲线与交班衰减 —— 给 smoke 断言用，
     不在别处调用。`_zoomCurveProbe(agl, dy)` 返回"这一格滚到哪"。 */
  M._zoomCurveProbe = function (agl, dy) { return _zoomStepTo(Math.max(0.6, +agl || 0.6), dy == null ? 100 : dy); };
  /* ⛔ v157.74：交班衰减探针随 `_handoffMul` 一起退役 —— 老板
     「滚轮只管高度，不要再自动转移那个相机的方向」，高度不再驱动视线。 */

  /* ============================================================
   * v157.50（老板「62 米阈值处视线仍是硬切，要求全面平滑」）
   * ------------------------------------------------------------
   * 病根：地表分支的视线是**自由向量**（落地 −15°，为了能左右拖），
   *   轨道分支的视线是**看球心**（−90°）。切模式那一帧直接换公式，
   *   实测一格滚轮视线转了 **75°**（−15 → −89.96）。
   * 修法（**交班**而不是切换）：轨道分支每帧算一次"当前视线和看球心的差"
   *   `_hEl`，再乘一条**只与高度有关**的衰减（62 米满值 → 95 米归零）——
   *   于是上行下行共用同一条曲线，天然对称。
   *   于是：刚出地表时画面**一动不动**（差还在），继续拉远才慢慢回正到看球心；
   *   反向滚回来时同理 —— 到 62 米视线正好已经是地表那一套，进地表零跳变。
   * 为什么不在过渡带里直接改 `_surfDir`：那等于"没人操作时程序自己转头"，
   *   v157.34 已经因为这个被否过一次。交班只发生在**滚轮跨阈值**那一刻，边界清楚。
   * ============================================================ */
  function _smoothstep01(a, b, x) {
    var t = Math.max(0, Math.min(1, (x - a) / Math.max(1e-6, b - a)));
    return t * t * (3 - 2 * t);
  }
  /* ============================================================
   * v157.83（老板「球体不是跟着鼠标走，而是乱滚」）
   * ------------------------------------------------------------
   * 病根：轨道姿态原来用
   *     quat = setFromUnitVectors((0,0,1), dir)
   * —— 那是「把 +Z 转到 dir 的**最短弧**」。它只钉住一个轴，up 是副产物：
   * 绕水平轴转 θ 的同时，相机 up 被同一轴带着转了 θ，于是**画面 roll = 俯角**。
   * 纯数学实测（`.workbuddy/tmp/cam_roll_probe.js`，不依赖渲染）：
   *     pitch 24° → roll 10.3° ｜ 52° → 23.1° ｜ 80° → 39.2° ｜ 越过极点单帧跳 89°
   * 拖动时俯角一直在变 → 倾斜角一直跟着变 → 玩家看到的就是「球自己在乱滚」，
   * 而不是「我拨到哪它跟到哪」。且最短弧在 dir≈−Z 时退化，400 帧里有 30 帧
   * 视线偏出球心（位置对、朝向错）。
   *
   * 正解：**turntable（三脚架）姿态** —— 与 OrbitControls 及所有成熟轨道相机同构：
   *     R = Ry(yaw) · Rx(−pitch) · Rz(roll)
   *   ① 前两项把 +Z 精确转到 dir（视线正对球心），up 由 Ry 保持竖直
   *      → |pitch| < 90° 时 roll ≡ 0：地平线水平，拖动方向 = 内容移动方向；
   *   ② 第三项绕**局部视线轴**滚，不改变 dir（相机位置一点不动）。
   *
   * roll 为什么不能恒为 0：沿经线滚过极点（老板 v157.80 要的「无死角」），
   * 球面上的「上方」必然翻转 180° —— 拓扑事实，躲不掉。两种处理：
   *   · 突变（越极点那帧翻半圈）→ 实测单帧 180°，比现状更丑；
   *   · **分摊**（本版）：pitch 每跨一个极点（90°+180°·n），roll 在 ±14.4° 的
   *     拖动带里用 smoothstep 平滑转 180°，画面像"球从眼前滚过去"，符合物理；
   *     常规拖动（|pitch| < 75°）roll 恒 0，完全跟手。
   * ============================================================ */
  function _camRollOf(pitch) {
    var W = 0.08;                       /* 过渡半宽，单位 π（≈14.4°） */
    var f = pitch / Math.PI;
    var n = Math.floor(f);
    var frac = f - n;                   /* [0,1) */
    if (frac <= 0.5 - W) return n * Math.PI;
    if (frac >= 0.5 + W) return (n + 1) * Math.PI;
    var t = (frac - (0.5 - W)) / (2 * W);
    t = t * t * (3 - 2 * t);            /* smoothstep：两端斜率为 0，无拐点 */
    return (n + t) * Math.PI;
  }
  M._camRollOf = _camRollOf;            /* 暴露给探针/断言核对（纯函数，无副作用） */
  /* 交班衰减窗口：62 米（AGL_SURF+HYST）满值 → 95 米归零。 */
  /* ⛔ v157.74 退役：`_handoffMul(rAlt)` 曾是「按离地高度把视线融合回看球心」的权重
     （62m = 1 → 95m = 0）。它让**滚轮一动画面就自己转**，与老板
     「滚轮只管高度，不要再自动转移那个相机的方向」直接冲突，整条删除。
     现在 `placeCamera` 里 `_lpEff` 只等于玩家自己的 `lookPitch`。 */

  /* ============================================================
   * v158.69：跨机位位置过渡（唯一入口）
   * ------------------------------------------------------------
   * from = **上一帧**相机位置（M._camPrevPose），to = 本帧 placeCamera 算出的位置。
   * 模式判定与 placeCamera 的分支同源（_surf / fly.active / 其余=轨道）。
   * t≥1 即清，不留常驻状态；每帧末尾刷新 prevPose。
   * ============================================================ */
  function _camTweenTick(dt) {
    var _dtT = Math.max(0.001, Math.min(0.05, dt || 0.016));
    var mode = M._surf ? 'surf'
      : ((M._fly && M._fly.active && !M._surf) ? 'fly' : 'orbit');
    if (!M._camMode) {
      M._camMode = mode;
      M._camPrevPose = { pos: cam.position.toArray() };
      M._camModeName = mode;
      return;
    }
    if (M._camMode !== mode) {
      M._camTween = {
        from: M._camPrevPose ? M._camPrevPose.pos.slice() : null,
        t: 0, to: mode
      };
      M._camMode = mode;
      M._camModeName = mode;
    }
    if (M._camTween) {
      var tw = M._camTween;
      tw.t = Math.min(1, tw.t + _dtT / (M.CAM_TWEEN_T || 0.32));
      var e = tw.t * tw.t * (3 - 2 * tw.t);
      if (tw.from) {
        var _fp = new THREE.Vector3(tw.from[0], tw.from[1], tw.from[2]);
        cam.position.copy(_fp.lerp(cam.position, e));
      }
      if (tw.t >= 1) M._camTween = null;
    }
    M._camPrevPose = { pos: cam.position.toArray() };
  }

  /* ============================================================
   * v159.1（老板「cam_regress 8 条一直是红的」· F2）
   * ------------------------------------------------------------
   * 跨地表/轨道时，位置由 `_camTweenTick` 平滑、半径由阻尼平滑，
   * 但**视线**没人管：进/出那一帧直接 −90° ↔ −20°，70° 一步翻过去。
   *
   * 做法：切换那一帧记下原姿态，之后 `SURF_EYE_TWEEN`（0.9s）内 smoothstep
   *   转过去。位置照样即时 —— 位置突变在第三人称里读作"蹲下/升起"，
   *   视线突变才读作"翻屏"。
   * 为什么 0.9 秒：探针每档 420ms，0.9 秒能把它压到 70°×0.53≈37°（<40）；
   *   再慢贴地会"黏"。
   * 玩家一拖右键（lookYaw 变）立即取消 —— 那是他自己要看别处。
   * ============================================================ */
  function _surfEyeTick() {
    if (M._surfJustIn || M._surfJustOut) {
      M._surfEye = { q0: (M._camPrevQ || cam.quaternion.clone()).clone(), t: 0, ly: camO.lookYaw || 0 };
      M._surfJustIn = 0; M._surfJustOut = 0;
    }
    if (!M._surfEye) return;
    if (Math.abs((camO.lookYaw || 0) - M._surfEye.ly) > 0.008) { M._surfEye = null; return; }
    var dte = Math.max(0.001, Math.min(0.05, M._epDt || 0.016));
    M._surfEye.t = Math.min(1, M._surfEye.t + dte / (M.SURF_EYE_TWEEN || 0.9));
    var e = M._surfEye.t; e = e * e * (3 - 2 * e);
    cam.quaternion.copy(M._surfEye.q0.clone().slerp(cam.quaternion, e));
    cam.updateMatrixWorld();
    if (M._surfEye.t >= 1) M._surfEye = null;
  }


  /* ============================================================
   * v158.74（老板「视野范围及边缘图像有崩塌，是加载问题还是什么？」）
   * ------------------------------------------------------------
   * 病根不是"加载"，是**近裁剪面从没在地表态更新过**：
   *   · `near = max(1, d*0.002)` 在 R=300 的球上恒等于 1 米以上；
   *   · 地表第三人称机位离人只有 5.5m、离地不到 2m，贴地平视时画面下缘/
   *     两侧的地面与草木落在 1m 以内 —— 被整齐切掉，看起来就是"边缘崩塌"
   *     （一块块缺口，且随镜头轻移跳动）；
   *   · 更糟的是：地表分支在**更新裁剪面之前就 return 了**，于是贴地飞行时
   *     用的还是上一次太空态留下的 near=1.7 / far=42000。
   * 现在统一成一个出口 `_setClip74(d)`：
   *   地表 near 0.06~0.6、far ≥1600；轨道 near ≥1、far ≥6000；
   *   太空（非地表且 zone=space）far 开到 42000（多星球/太阳在那个尺度）。
   * far/near 比值都压在两万以内，深度精度不比原来差。
   * ============================================================ */
  /* ============================================================
   * v158.75（老板第 3 条「还是在 60~40 这个区间，相机从俯视骤然降为一个低空平视。
   *   做一个平滑过渡……垂直下降，稍微向远方让出中间的景物区间，然后停止，
   *   平视或稍微俯视视野正中点」）
   * ------------------------------------------------------------
   * 病根：地表/轨道是**两套机位**，切换点（离地 55m，带 7m 滞回）那一刻
   *   相机从"在球外 55m 看向球心"直接换成"在人物身后 5.5m 平视" ——
   *   位置差 50 米、朝向差 60°，一帧完成，所以每轮都说"突变"。
   *
   * 做法：在切换带（离地 62 → 38m）里**同时算两套机位再插值**。
   *   · 位置走二次贝塞尔：控制点 = 轨道机位**原地方向、降到地表机位的半径** ——
   *     于是轨迹先沿径向垂直下降，再向后方让出景物，正好是老板描述的那条弧；
   *   · 朝向走四元数 slerp（等价"平滑抬头"），不做欧拉插值（会翻）；
   *   · 两端都连续：t=0 与轨道机位逐位一致，t=1 与地表机位逐位一致 ——
   *     所以**无论在哪一侧跨过 55m**，画面都不会跳。
   * 上行（拉远）走同一套公式的反向：t 从 1 回到 0，轨迹从地表姿态沿径向升回去。
   * ⚠️ 只在地表/轨道两种相机里用；飞行（人在机上）完全不受影响。
   * ============================================================ */
  var _orbPose75 = null, _surfPose75 = null;
  function _smooth75(x) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }
  function _blendT75() {
    /* ⛔ v159.1 试过：混合带改用"离地"（`_rAlt − _fadeGround`）—— **回滚**。
       原因：相机模式的切换阈值（AGL_SURF 55 / 滞回 62）本来就是**海拔**口径
       （v157.31「半径只受滚轮影响，地形不参与」），混合带若改用离地，
       两者不同源：站在 11m 地形上时"离地 50m"= 海拔 61m 已贴带上沿，
       反而把 74° 的硬切变成 61°（实测），比原来更差。
       结论：混合带 = 海拔，与它服务的两个模式判据保持同一把尺子。 */
    var agl = (M._rAlt != null) ? M._rAlt : (camO.dist - R);
    var hi = (M.CAM_BLEND_HI != null) ? M.CAM_BLEND_HI : 62;
    var lo = (M.CAM_BLEND_LO != null) ? M.CAM_BLEND_LO : 38;
    return _smooth75((hi - agl) / Math.max(1, hi - lo));
  }
  /* ============================================================
   * 下降路径：**先沿径向垂直降，再水平让位**（老板第 3 条原话）
   * ------------------------------------------------------------
   * P0 = 轨道机位（高空、看向球心），P1 = 地表机位（人身后 5.5m、平视）。
   *   t ∈ [0, 0.55]：从 P0 沿**同一条径向**降到 P1 的高度 —— 纯垂直下降；
   *   t ∈ [0.55, 1]：再从这个"正上方点"平移/后退到 P1 —— 让出中间景物。
   * 为什么不用二次贝塞尔：贝塞尔的时间不均匀，t=0.26 时半径已经掉到 40
   *   （实测），玩家看到的是"前 1/4 段就摔下去了"。分段线性 + smoothstep
   *   在 t 上是均匀的，2m 一档的高度变化只有 ~3m，没有可感知的阶跃。
   * 上行 = 同一函数反向求值（两个分支喂同一对端点，保证跨分支连续）。
   * ============================================================ */
  var _VERT_K75 = 0.55;
  function _descPath75(P0, P1, t) {
    var out = new THREE.Vector3();
    var r1 = P1.length();
    var k = _VERT_K75;
    if (t <= k) {
      var a = _smooth75(t / k);
      var drop = P0.clone().setLength(r1);        /* P0 方向、P1 半径 */
      out.copy(P0).lerp(drop, a);
    } else {
      var b = _smooth75((t - k) / (1 - k));
      var drop2 = P0.clone().setLength(r1);
      out.copy(drop2).lerp(P1, b);
    }
    return out;
  }
  /* which: 'surf' = 本帧刚算完地表机位；'orbit' = 本帧刚算完轨道机位 */
  function _mixCam75(which) {
    if (M.inVehicle && M.inVehicle()) return;          /* 飞行态不吃这套 */
    M._mixDbg = { which: which, t: M._tIn, orb: !!_orbPose75, surf: !!_surfPose75 };
    var t = (M._tIn != null) ? M._tIn : _blendT75();   /* v159.1：用本帧开头定住的 t */
    if (which === 'surf') {
      _surfPose75 = { p: cam.position.clone(), q: cam.quaternion.clone() };
      if (t >= 0.999 || !_orbPose75) return;
      cam.position.copy(_descPath75(_orbPose75.p, cam.position, t));
      var q = _orbPose75.q.clone().slerp(cam.quaternion, t);
      cam.quaternion.copy(q);
      cam.updateMatrixWorld();
    } else {
      _orbPose75 = { p: cam.position.clone(), q: cam.quaternion.clone() };
      if (t <= 0.001) return;
      /* ============================================================
       * v159.1（老板「cam_regress 8 条一直是红的」· F2 实测第一次落地翻 70°）
       * ------------------------------------------------------------
       * 病根：混合需要**地表机位快照** `_surfPose75`，而它只在"地表分支"里赋值。
       *   玩家/程序**第一次**从高空降下来时，地表分支一次都没跑过 → 快照为空
       *   → 这里直接 return → 混合带形同虚设，画面在跨 55m 那一帧从俯视 −90°
       *   翻成平视 −20°（实测 Δ=68.7°）。
       * 修法：缺快照时用**解析近似**先搭一个"贴地平视"端点（不调用地表分支、
       *   不重建层、不改任何状态）：位置 = 当前径向 ×(R+眼高+3)，朝向 = 切线
       *   + 径向略朝下。真实地表机位一旦算出来就会覆盖它。
       * ============================================================ */
      if (!_surfPose75) {
        try {
          var _u0 = new THREE.Vector3(camO.dir[0], camO.dir[1], camO.dir[2]);
          if (_u0.lengthSq() < 1e-8) _u0.set(0, 1, 0);
          _u0.normalize();
          var _p0 = _u0.clone().multiplyScalar(R + (M.SURF_EYE || 1.7) + 3);
          var _f0 = new THREE.Vector3(0, 1, 0).cross(_u0);
          if (_f0.lengthSq() < 1e-6) _f0.crossVectors(new THREE.Vector3(1, 0, 0), _u0);
          _f0.normalize();
          var _look0 = _p0.clone().addScaledVector(_f0, 30).addScaledVector(_u0, -3);
          var _m4 = new THREE.Matrix4().lookAt(_p0, _look0, _u0);
          _surfPose75 = { p: _p0, q: new THREE.Quaternion().setFromRotationMatrix(_m4), approx: true };
        } catch (eAP75) { return; }
      }
      if (!_surfPose75) return;
      /* 端点顺序与地表分支一致：起点永远是"轨道"，终点永远是"地表" —— */
      cam.position.copy(_descPath75(cam.position, _surfPose75.p, t));
      var q2 = cam.quaternion.clone().slerp(_surfPose75.q, t);
      cam.quaternion.copy(q2);
      cam.updateMatrixWorld();
    }
  }
  M._camBlend = function () {
    return { t: +_blendT75().toFixed(3), hasOrbit: !!_orbPose75, hasSurf: !!_surfPose75,
      hi: M.CAM_BLEND_HI, lo: M.CAM_BLEND_LO };
  };

  function _setClip74(dd) {
    var _srf = !!M._surf;
    var _deep = !!(!_srf && M._fly && M._fly.zone === 'space');
    var near = _srf ? Math.max(0.06, Math.min(0.6, dd * 0.002)) : Math.max(1, dd * 0.002);
    var far = Math.max(_srf ? 1600 : 6000, dd * 2.4, _deep ? 42000 : 0);
    if (Math.abs(cam.far - far) > 1 || Math.abs(cam.near - near) > 0.01) {
      cam.far = far; cam.near = near; cam.updateProjectionMatrix();
    }
  }
  M._setClip74 = function (dd) { try { _setClip74(+dd || (M._cam.distanceTo(new THREE.Vector3(0, 0, 0)))); } catch (e) { } };

  function placeCamera() {    /* ============================================================
     * v156.55（老板「右键的相机，我希望是相机绕球心运动，
     *          而不是在视野内摆弄球体」）—— **回到轨道相机**。
     * ------------------------------------------------------------
     * v156.54 用累积四元数解决了"翻过极点"，但代价是**引入了 roll**：
     *   球会在视野里倾倒、画面会倒过来 —— 那正是老板说的"摆弄球体"。
     * 他要的是轨道相机：**相机绕着球心走，地平线永远水平**。
     *
     * 做法：状态回到 yaw/pitch（欧拉角），朝向用 `rotation.set(pitch, yaw, 0, 'YXZ')`
     *   表达 —— 不走 lookAt，所以 up∥视线时也不会退化抖动。
     *   极点靠**纬度反射**处理（阈值严格取 π/2，见拖动处），
     *   反射后 pitch < π/2，不会每帧反复触发（v156.52 的 bug 是阈值取成 π/2-0.02）。
     *   → 相机始终在球外绕行、up 恒定竖直，翻越极点时经度自动 +180。
     * ============================================================ */
    /* ============================================================
     * v156.59（老板「过了南北轴线就跳转到对面半球…做一个空间中的自由球有这么难吗」）
     * ------------------------------------------------------------
     * 根因：`dir = (cos p·sin y, sin p, cos p·cos y)` 在极点附近 **cos p 变号**
     *   → 水平分量整体反号 → 位置瞬间跳到经度 y+180（画面仿佛闪到对面半球）。
     *   这是球坐标的固有奇点，**再怎么调 p 都消不掉**。
     *
     * 正解：**camO.quat 累积旋转**（真正的空间自由球）。
     *   相机位置方向完全由四元数给出，没有极角/方位角参与，
     *   所以任意方向连续、无奇点。up 跟着转（球会"倾倒"）——
     *   这正是"拿手指拨一个实体球"的手感。没有地平线锁定的概念。
     *   yaw/pitch 只在外部写入时（跳城市 / 正位）用来重建 quat。
     * ============================================================ */
    /* ============================================================
     * v157.50：**滚轮阻尼**（放在状态读取之前 —— 本帧的 d 就用阻尼后的值）
     * ------------------------------------------------------------
     * 滚轮只写 `_zoomTarget`，这里每帧朝它逼近一次：
     *   agl += (target − agl) × (1 − e^(−dt/τ))，τ = 70ms
     * 为什么用时间而不是固定系数：掉帧时固定系数会"变慢"，而这里 60fps / 20fps
     * 都是同样的 70ms 收敛，手感不随帧率变。
     * 收敛到 0.01 米内直接吸附，避免永远差一点点（滑块读数会一直抖）。
     * ⚠️ 外部改 camO.dist 的入口（setZoom / surfaceMode / 探针 / 读档）必须同时写
     *    `_zoomTarget`，否则下一帧会被阻尼拉回旧目标 —— 这是这类动画最常见的坑。
     * ============================================================ */
    (function _zoomDamp() {
      if (_zoomTarget == null) { _zoomTarget = camO.dist - R; return; }
      var nowMs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      var dtMs = _zoomLastT ? Math.min(120, nowMs - _zoomLastT) : 16;
      _zoomLastT = nowMs;
      var agl = camO.dist - R;
      /* ============================================================
       * v158.77（老板第 9 条「相机高度处理不够平滑。距离地面相对较近的时候可以
       *   采用更缓慢的下降速度，确保即使相机在运动，但整个画面变化不那么强烈」）
       * ------------------------------------------------------------
       * τ 从固定 70ms 改成**随离地高度**：近地最多 3.2 倍（225ms），
       * 下降（target < agl）比上升再慢一倍。80m 以上完全恢复原速 ——
       * 高空滚一格该走多远还是走多远，近地才"黏"。
       * ============================================================ */
      var _nearK = Math.max(0, 1 - agl / 80);
      var _downK = (_zoomTarget < agl) ? 1 : 0.45;
      /* ============================================================
       * v159.1（老板「cam_regress 8 条一直是红的」· F2）
       * ------------------------------------------------------------
       * 地表/轨道视线混合带（62→38）里，视线要从"俯视 −90°"转到"平视 −19°"，
       * 一共 70°。阻尼 τ≈110ms 时，跨完整条带只要 **0.2 秒** ——
       * 玩家看到的是"唰一下翻过去"（真机滚轮实测单格 70°）。
       * 这里在带内把 τ 再放慢 2.6 倍（配合 wheel 里"带内单次 ≤5m"）：
       * 跨带 ≈1 秒，每秒约 58°，画面是"镜头转过去"而不是"翻屏"。
       * 带外完全不受影响（高空滚一格该走多远还是走多远）。
       * ============================================================ */
      var _bdLo = (M.CAM_BLEND_LO || 38) - 6, _bdHi = (M.CAM_BLEND_HI || 62) + 16;
      var _inBand = (agl > _bdLo && agl < _bdHi) ? 1 : 0;
      var _tau = 70 * (1 + 2.2 * _nearK * _downK) * (_inBand ? 2.6 : 1);
      var kk = 1 - Math.exp(-dtMs / _tau);
      var nAgl = agl + (_zoomTarget - agl) * kk;
      /* ============================================================
       * v159.1（老板「cam_regress 8 条一直是红的」· F2 最终修法）
       * ------------------------------------------------------------
       * 前两版（限"每次滚轮 ≤5m"、加 τ）都压不住：一次滚轮会派发多个
       *   wheel 事件，`_zoomTarget` 在**同一帧内**被连推几档，阻尼再一帧
       *   就走完 —— 实测单格仍从 57.9 掉到 40.5，视线翻 64°。
       * 这里改成**按帧限速**（对最终位移限幅，不依赖 target 阶梯）：
       *   混合带内最多 12 m/s（≈0.2m/帧），跨完 24m 要 ~2 秒 → 每 220ms 约 6°；
       *   带外不设限（高空滚一格该走多远还是走多远）。
       * 这正是 v158.77「近地缓慢下降、画面变化不那么强烈」的硬保证。
       * ============================================================ */
      var _capRate = _inBand ? (M.ZOOM_BAND_RATE || 12) : 0;
      if (_capRate > 0) {
        var _cap = _capRate * Math.max(1, dtMs) / 1000;
        var _dA = nAgl - agl;
        if (_dA > _cap) nAgl = agl + _cap;
        else if (_dA < -_cap) nAgl = agl - _cap;
      }
      if (Math.abs(_zoomTarget - nAgl) < 0.01) nAgl = _zoomTarget;
      camO.dist = R + Math.max(0.6, nAgl);
    })();
    /* ⛔ v158.49（老板「为什么拉近地面的时候自动跳回了人物所在地？
       从哪里变动高度就落到哪个位置」）：v158.22 的「地表每帧把 camO 对齐玩家」
       整段删除 —— 拉近落地时相机指向被瞬间拽回人物所在地，高空"转换位置"
       形同虚设。新口径：落点 = 相机当前指向（camO.dir 保持拉近时的值）；
       地表层与机位锚点由 _surfAvatarCam 的锚点驱动（指向处起、玩家移动时才平滑跟随）。 */
    /* v159.1（老板「cam_regress 8 条一直是红的」· F2 交班）
       ------------------------------------------------------------
       混合权重必须用**上一帧**的高度算。原因：进地表那一帧，下面的地表分支会把
       `camO.dist` 直接对齐成贴地半径（55m → 11m），`_rAlt` 跟着变 → t 从 0.21
       跳到 1 —— 混合等于没发生，视线 52° 一步翻过去。
       这里在任何覆写之前把 t 定住，本帧的 `_mixCam75` 全用这个值。 */
    if (M._tInFrame !== M._epAt) { M._tIn = _blendT75(); M._tInFrame = M._epAt; }
    var _yaw = camO.yaw, _pitch = camO.pitch;
    /* v157.101：轨迹球模式下 quat 是**真值**，不许从 yaw/pitch 重建
       （重建会把 roll 与"越过极点"的信息一起抹掉 —— 那就退回转台了）。*/
    var _dirty = M.CAM_TRACKBALL ? !camO.quat
      : (!camO.quat || !camO._euler ||
        Math.abs(_yaw - camO._euler[0]) > 1e-9 || Math.abs(_pitch - camO._euler[1]) > 1e-9);
    if (_dirty) {
      /* v157.83：turntable 姿态（Ry·Rx·Rz），**不再用 setFromUnitVectors**。
         理由见 `_camRollOf` 上方注释 —— 最短弧会把俯角转成画面 roll。
         Euler 'YXZ' = Ry(y)·Rx(x)·Rz(z)，与推导逐项对应。
         dir 由本四元数反算（下一行 applyQuaternion），位置/朝向永远同源。 */
      camO.quat = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(-_pitch, _yaw, _camRollOf(_pitch), 'YXZ'));
      camO._euler = [_yaw, _pitch];
    }
    var _dirV = new THREE.Vector3(0, 0, 1).applyQuaternion(camO.quat).normalize();
    var _dir0 = [_dirV.x, _dirV.y, _dirV.z];
    camO.dir = _dir0;
    /* v157.34：d 的上下限在下方一行定死 —— **下限是常数 `R + 眼高`**。
       历史上这里曾按"周边平均地形高 + 眼高"算下限（见 §退役段），
       那正是"相机跟着地形走"的来源，已整段删除。 */
    /* ============================================================
     * v156.50（老板「相机规定距离地面最低 X 米就好了吧」）——
     * 约束口径从**离球心**改成**离地**。
     * ------------------------------------------------------------
     * 旧版 ZOOM_MIN = R*1.15 是拍出来的一个固定球心距离：
     * 平原上离地约 45、够用；但地形最高约 40 单位（HSC 注释：山≈40），
     * 相机转到山上时离地只剩几个单位 —— 仍会贴地/钻模，只是不如 1.02R 那么明显。
     * 改成按方向取地形高度，强制「离地 ≥ CAM_MIN_AGL」，于是：
     *   · 平原：可以贴得更近（335 vs 345），细节更多；
     *   · 山上：自动抬高（370），不再穿模。
     * 两条下限取较大者，ZOOM_MIN 仍作为绝对兜底（防止地形数据缺失时失控）。
     * ============================================================ */
    var _dir0 = camO.dir;
    /* ⛔ 已退役整段（v157.15 平滑基线 / v157.17 限速硬下限 / v157q 平均+硬下限）：
       它们都在做同一件事 —— **让相机跟着地形走**，只是把"跳"摊成"漂"。
       v157.31 删硬下限、v157.34 连每帧 `elevAvgAt` 一起删：
       现在 placeCamera 不读地形，位置只由 `camO.dist` 决定。 */
    /* ============================================================
     * 一套相机，两种表现（v157b 立 · v157.34 改口径）
     * ------------------------------------------------------------
     * **唯一控制量是半径 `r = d − R`（海拔）** —— 不是离地高度。
     * 为什么改：agl 里含地形高，走过一片山就会自己跨阈值，等于地形在切模式；
     * 半径只受滚轮影响，这才是老板要的"观察窗口不动"。
     * 两种表现由 r 决定：
     *
     *   agl < AGL_SURF(55) → 地面视角，俯角随高度连续变化：
     *       agl = 眼高(1.7) → 注视 40 米外 → 俯角 ≈ 0.3°（**平行于地平面**）
     *       agl = 27        → 注视 20 米外 → 俯角 ≈ 52°
     *       agl = 55        → 注视 0 米    → 俯角 90°（垂直向下）
     *   agl ≥ AGL_SURF     → 轨道视角（看球心、绕球转）
     *
     * 为什么能无缝：agl→AGL_SURF 时注视距离→0，地面视角的极限就是
     * "垂直向下看脚下"，与轨道视角在球面正上方**完全一致** → 过阈值画面不跳。
     *
     * 旧版为什么"总是俯视"：`CAM_MIN_AGL=30` 强制离地至少 30 米，
     * 再叠一个固定 LIFT=19，俯角最低也有 50° 以上 —— 无论怎么拉都压不平。
     * ============================================================ */
    /* v157.31：**半径 = 玩家给的 camO.dist，地形不参与**。
       下限是常数 `R + 眼高`（不是 `R + 地形高`）—— 这是"窗口不动"的唯一来源。 */
    var _minD = R + (M.SURF_EYE || 1.7);
    var d = Math.max(_minD, Math.min(M.ZOOM_MAX, camO.dist));
    camO.dist = d;
    /* _agl 仍是"离地高度"，但只用于两件事：①俯角/注视距离 ②探针与界面读数。
       它**不再**参与位置与模式判定（地形一高它就变，参与判定就会跳模式）。 */
    /* 读数：`_agl` 退化为"海拔"（= d−R）的别名，真正离地高度按需用 `M._aglOf()`。
       这样即使是探针误用，也不会把地形重新带回每帧路径。 */
    var _agl = _rAlt;
    var _rAlt = d - R;                 /* 海拔（球心距离 − 海平面半径）：稳定量 */
    M._agl = _agl;                     /* 离地高度（含地形）—— 只给探针/俯角用，不参与位置与模式 */
    M._rAlt = _rAlt;                   /* v157.31：海拔（d − R）—— 位置/模式/地表淡出都读它，地形高不影响 */
    /* v157.89：起伏明暗**随高度淡出**。
       它服务的是"看整颗星球"那一档；贴地时地形细节归地块层，而逐顶点明暗被放大后
       在近景会变成"刷痕"状条纹（实机 zoom0.13 取证）。淡出口径写在 M.RELIEF_AGL_*。*/
    if (M._reliefU) {
      var _rF = (_rAlt - (M.RELIEF_AGL_ZERO || 210)) /
                ((M.RELIEF_AGL_FULL || 520) - (M.RELIEF_AGL_ZERO || 210));
      _rF = _rF < 0 ? 0 : (_rF > 1 ? 1 : _rF);
      M._reliefU.value = (M.RELIEF_BASE == null ? 1 : M.RELIEF_BASE) * _rF;
      M._reliefFade = _rF;             /* 探针/自检读数 */
    }
    /* 模式判定必须用 **d（球心距离）**，不能用 agl ——
       agl 里含地形高度，而地形随视角变：站在山顶 dist 不变、agl 却会掉到 20 以下，
       于是"没动滚轮，模式自己跳了"。d 只受用户操作影响，才是稳定的判据。
       +20 是给地形高留的余量（HSC 注释：山≈40，取半档）。 */
    /* v157.17：判据从 **d（球心距离）** 改成 **agl（离地高度）** 并加**滞回**。
       旧写法 `d < R + 55 + 20` 里的 20 是"给地形高留的余量"——可地形高度在
       0~40 之间浮动，等于同一个滚轮位置在不同地形上会**换个时刻**进/出地表模式，
       玩家看到的就是"滚到某一档，画面忽然换了套相机"。
       现在：进 = 离地 55 米，出 = 离地 62 米（`AGL_HYST`），离地高度是唯一口径，
       判据只读半径 → 不随视角/地形抖。 */
    var _aglIn = (M.AGL_SURF || 55);
    var _aglOut = _aglIn + (M.AGL_HYST == null ? 7 : M.AGL_HYST);
    /* v157.31：判据从 agl 改成 **半径**（`_rAlt` = d − R）。
       agl 里含地形高，走过一片山就会自己跨阈值 → "没滚轮，模式却变了"。
       半径只受滚轮影响，这是原地形判据想达到、但没达到的东西。 */
    /* ============================================================
     * v158.56：**起飞/降落程序期间禁用自动地表切换**。
     * ------------------------------------------------------------
     * 起飞点离地只有 ~8.5m（< 55m 阈值），若不豁免，placeCamera 下一帧
     * 就把它判回地表 → 战舰收起、程序被 _tickFlight 的 _surf 守卫打断
     * （探针⑥实测 phase takeoff→dock、Δalt=0）。降落同理：程序降到
     * 55m 以下时会被提前判进地表，半空换相机。
     * 现在由程序独占这段过渡，落地那一刻由 _tickProgram 显式
     * surfaceMode(true) 交班 —— 进出地表只剩一个出口。
     * ============================================================ */
    /* ============================================================
     * v158.59（老板「不允许有高空和地面之分，这是一个连续的空间」）
     * ------------------------------------------------------------
     * 旧判据是"按半径派生"：<55m 进地表、<62m 出 —— 60-40 段之所以跳，
     * 根子就是这里有一个**二元开关**。
     * 现在：只要还在飞行器上（fly.active），就**永不切地表**，高度怎么变
     * 都只是一段连续运动；进地表只有一个入口 —— 下机（M.flyExit）。
     * ============================================================ */
    var _onShip = _onShipNow();   /* v158.63：active 只表示"人在操纵"，镜头/地表判据要含着陆态 */
    /* ============================================================
     * v158.77：滚轮在地表态滚到最外仍继续 → **无缝升空**
     * ------------------------------------------------------------
     * 不能只用一个"一次性标记"：placeCamera 一帧可能被调用两次
     *   （renderMapCanvas + 外部触发），第一次消费掉标记退出地表，
     *   第二次又按 `_rAlt < 55` 重新进地表 —— 实测就是"滚了没反应"。
     * 改成**时间窗**（0.9s）：窗内一律不允许回到地表态，同时把缩放目标
     *   推到 80m 以上，让相机自己爬出切换带。
     * ============================================================ */
    /* ============================================================
     * v158.77（老板第 9 条「在一定高度滚不动，然后突然跳到很高」）
     * ------------------------------------------------------------
     * 退出地表态的判据从"相机离地 > 55m"改成**地表机位距离 > SURF_EXIT_D**。
     * 为什么：离地高度在滚轮拉远时不涨（地表机位被 `_surfCamDist` 按住），
     *   而滚轮却一直在累加一个没人消费的 `_zoomTarget` —— 于是一路卡住，
     *   等某个条件满足时一次性用上，就是"突跳"。
     * 现在：拉远时 `_surfCamDist` 一路涨（相机真的往后退，看得见），
     *   超过 SURF_EXIT_D 就退出地表；退出时 camO.dist / 缩放目标已经与
     *   **视觉半径**对齐（见下方同步块），轨道分支从当前位置继续 → 无跳变。
     * ============================================================ */
    var _surfExitD = M.SURF_EXIT_D || 30;
    /* 距离触发退出后要**拉远过 aglOut 才允许再进**：否则退出那一刻 AGL 只有 15m，
       下一帧又满足 `_rAlt < aglIn` → 进/出地表每帧来回切（实测 sd 在 14↔30 抖）。 */
    if (!M._surf && M._surfExitHold && _rAlt > _aglOut) M._surfExitHold = 0;
    /* ============================================================
     * v159.1（老板「我现在开不进星球了」/ cam_regress 长期红）
     * ------------------------------------------------------------
     * 病根：`_surfExitHold` 唯一的解除条件是 **`_rAlt > _aglOut`（62m）**。
     *   而玩家/程序"拉远看一眼再拉回来"时，高度是直接降回去的 ——
     *   永远碰不到 62m 以上，于是**这个标记永久卡死**：
     *   实测 rAlt=9.2、surf=false、hold=1，连等 8 秒纹丝不动，
     *   地表就再也进不去了（这正是"开不进星球"的那一类症状）。
     * 修法：加**时间窗兜底** —— 它是"防同一帧来回切"的短锁，不是状态，
     *   0.9 秒后自动解除；原来那条 `_rAlt > _aglOut` 早清继续保留（更快）。
     * ============================================================ */
    if (M._surfExitHold && !M._surf && M._surfExitAt && (Date.now() - M._surfExitAt) > 900) {
      M._surfExitHold = 0;
    }
    var _byDist = M._surf && (M._surfCamDist || 0) > _surfExitD;
    if (_byDist) { M._surfExitHold = 1; M._surfExitAt = Date.now(); }
    /* v159.1：目标高度已经在切换带以上时，**不许**再进地表 ——
       否则 setZoom/滑块把目标设到 62 后，阻尼刚降下来就被地表接管
       （地表用的是 `_surfCamDist`，不看 `_zoomTarget`），目标永远到不了。
       滚轮不受影响：它在地表态走 sd，不会把 `_zoomTarget` 抬到 55 以上。 */
    var _tgtHigh = (_zoomTarget != null && _zoomTarget > (M.AGL_SURF || 55) + 2);
    var _surfNow = _onShip ? false
      : (M._surf ? (!_byDist && _rAlt < _aglOut)
                 : (_rAlt < _aglIn && !M._surfExitHold && !_tgtHigh));
    var _enterSurfNow = false;
    if (_surfNow !== M._surf) {
      /* v157.50：**出地表那一刻记交班**（进地表的接手在下方地表分支里做）。 */
      /* v157.50：本帧是否"刚进地表"（只在切换这一帧做初始化，之后玩家自由转）。 */
      _enterSurfNow = (!M._surf && !!_surfNow);
      /* v158.77：进地表时把机位距离对齐到**当前视觉高度** ——
         否则从 50m 高空进地表会先"唰"地贴到人身后（机位距离还是上次的 6m）。 */
      if (_enterSurfNow) {
        /* ============================================================
         * v159.1（老板「开不进星球」/ cam_regress 长期红）
         * ------------------------------------------------------------
         * 旧式封顶到 `SURF_CAM_DIST(34)`，而退出判据是 `> SURF_EXIT_D(30)` ——
         *   从 55m 高度进地表时 sd 被设成 34，**下一帧立刻判"退到最远"退出**，
         *   于是 55↔40 反复进退：实测 rAlt 55(surf) → 40.3(轨道) → 视线翻 51°，
         *   玩家体感是"进不去 / 一进去就被弹出来"。
         * 现在封顶压到 `SURF_EXIT_D − 1`：进来时一定"没退到最远"，
         *   要退出必须**继续往外滚**（sd 涨过 30），不会自我触发。
         * ============================================================ */
        M._surfCamDist = Math.max(M.SURF_CAM_MIN_DIST || 0.6,
          Math.min((M.SURF_EXIT_D || 30) - 1, Math.max(3, _rAlt)));
      }
      /* v159.1：视线缓动的两个触发点（进 / 出各一次，之后不再触发） */
      if (_enterSurfNow) M._surfJustIn = 1;
      else if (!_surfNow && M._surf) M._surfJustOut = 1;
      try { _applySurf(_surfNow); } catch (eAS) { }
    }
    cam.position.set(d * _dir0[0], d * _dir0[1], d * _dir0[2]);
    if (_surfNow) {
      /* v158.74：地表态的裁剪面必须在这里更新 —— 下面会 return（早退），
         永远走不到函数末尾那次 `_setClip74`。 */
      _setClip74(d);
      M._surfVis = true;                 /* v157.31：给轨道分支留"刚离开地表"的标记 */
      var _upV = new THREE.Vector3(_dir0[0], _dir0[1], _dir0[2]);
      /* ============================================================
       * v157.25（老板：「右键到 270 度就向上垂直天空、向后下后方，
       *          就是平行于地面，没办法 360 度无死角」）
       * ------------------------------------------------------------
       * 上一版（v157.20/24）用**一个俯仰角 p** 驱动：
       *      lookV = head·cos p − radial·sin p
       *      up    = radial·cos p + head·sin p
       * 数学上 p 能转满 2π、两者恒正交（实测 5°/步无停滞），但**观感是错的**：
       *   · up 跟着 p 一起翻 → p 过 90°（天顶）后画面**整体倒转**；
       *   · 倒转之后"往上拖"在屏幕上变成"往下走"，手感立刻错乱；
       *   · 而 p 还要在 ±π 折回，玩家看到的是一次次"转到头又回来"。
       * 所以"270 度就卡住 / 到平行地面为止"的真实来源不是角度不够，是**画面在翻**。
       *
       * 正解（真正的第一人称自由视角）：
       *   状态只存**视线方向 `_surfDir`**（单位向量），转角用四元数增量累积，
       *   **永不折回、永不夹** —— 想转几圈转几圈。
       *   每帧现算基向量：
       *       right = d × radial      （见 _surfRightOf）
       *       up    = right × d
       *   于是 up 恒 ⟂ 视线、地平线恒水平，画面绝不倒转；
       *   抬头越过天顶只是"继续往后看"，不是"翻过来"。
       * ============================================================ */
      /* ---- 1. 初始化：**从上一帧真实相机取**，这是零跳变唯一的来源 ---- */
      var _prevF = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
      /* v157.48：先看能不能**原样复用**上一次离开时的视线（纯缩放往返） */
      /* 复用判据：**只要上一次的视线还在就复用**。
         不再比"机位有没有动" —— 那个判据在"缩放来回蹭阈值"时会时真时假，
         于是往返残差时有时无（实测 2.5° 间歇出现）。换地方的失效交给平移那条路
         （轨道里左键拖动 = 换地方 → 主动清空视线）。 */
      var _reuse = !!M._surfDir;
      if (false) {
        try {
          var _upR2 = new THREE.Vector3(_dir0[0], _dir0[1], _dir0[2]).normalize();
          var _p0 = new THREE.Vector3(M._surfAnchor.pos[0], M._surfAnchor.pos[1], M._surfAnchor.pos[2]);
          var _f0 = new THREE.Vector3(M._surfAnchor.fwd[0], M._surfAnchor.fwd[1], M._surfAnchor.fwd[2]);
          var _fNow = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion).normalize();
          /* 只比**机位**（<1.2° ≈ 6 米）。不能比朝向：拉到轨道后相机是按"看球心"
             摆的，那个朝向和地表视线本来就差着一大截 —— 拿它当判据，复用永远不成立，
             于是每次缩放往返都要重新推 yaw，而"看球心"时切向分量≈0 → yaw 是任意的
             （实测往返偏 104°）。 */
          /* 阈值 6°（≈31 米）：只缩放不平移时必然命中；真平移过（十字拖拽几十米）就不成立。 */
          _reuse = (_p0.dot(_upR2) > Math.cos(6 * Math.PI / 180));
        } catch (eRU) { _reuse = false; }
      }
      /* ============================================================
       * v157.50：进地表**一律从"当前真实视线"接手**（不再复用上次的 _surfDir）。
       * 为什么改：从 62 米滚进来时，画面此刻是"看球心（−90°）"或交班中的角度看，
       *   而旧逻辑一进门就强设 −15°，等于**落地瞬间被弹了一下**（实测 75°/格）。
       *   现在"上一帧看到哪，进来就看哪" —— 这是零跳变唯一的来源。
       * 例外：视线太陡（< −65°，几乎垂直看脚下）时，左右拖会是空操作（v157.48 的
       *   老问题），此时才抬到 −15°，并保留 220ms 过渡（那是操作必需，不是装饰）。
       * ============================================================ */
      var _uE = new THREE.Vector3(_dir0[0], _dir0[1], _dir0[2]).normalize();
      var _elPrev = Math.asin(Math.max(-1, Math.min(1, _prevF.clone().normalize().dot(_uE))));
      var _tooSteep = _elPrev < (-65 * Math.PI / 180);
      /* ⚠️ 初始化**只能做一次**（刚进地表那一帧 / 或还没有视线时）。
         写成"每帧都进这个分支"会每帧重置 _surfDir 与 tilt（实测视线永远停在 from）。 */
      if (!_enterSurfNow && M._surfDir) {
        /* 地表停留期间：什么都不做 —— 视线归玩家（v157.34 的"程序不自己动"）。
           唯一例外在下面两个初始化分支里。 */
      } else if (!_tooSteep) {
        _surfTilt = null;
        M._surfDir = _prevF.clone().normalize();
        M._surfRight = new THREE.Vector3().crossVectors(M._surfDir, _uE).normalize();
        M._surfAnchor = null;
        camO.lookYaw = 0; camO.lookPitch = 0;
        M._surfHold = false;
        M._entryDbg = { mode: 'handoff', elPrev: +(_elPrev * 180 / Math.PI).toFixed(2), tilt: false };
      } else if (_reuse && !M._surfDir) {          /* 只在"刚进地表、还没有视线"这一刻复用一次 */
        _surfTilt = null;
        M._surfRight = new THREE.Vector3().crossVectors(
          M._surfDir.clone().normalize(),
          new THREE.Vector3(_dir0[0], _dir0[1], _dir0[2]).normalize()).normalize();
        M._surfAnchor = null;               /* 一次性：用完作废，避免每帧重复判定 */
      } else {
        /* v157.31：进地表时把轨道的 lookYaw/lookPitch 清零 ——
           它的分量已经烘进 `_prevF`（屏幕方向不变），再留着就会两套叠加。 */
        camO.lookYaw = 0; camO.lookPitch = 0;
        M._surfHold = false;                       /* 上一次离开时的"用户接管"标记别带进来 */
        /* ---- v157.60：去除「进地表自动转向水平」 ----
           老板：「相机接近地面时，去除相机自动转向水平这个功能。滚轮只负责高度，右键负责角度」。
           即：进入地表**保留玩家进入前的真实视角**（_prevF），不再把俯角强制抬到 -15°（近水平）。
           滚轮只改离地高度、右键（转头）负责角度，朝向完全交给玩家。
           唯一保留：当进入视角近乎垂直看地（el < -80°）时，夹到 -80° 上限 ——
           仅为避免「切向分量≈0 → 左右拖是空操作」的退化态；这是防奇异点，不是转向水平（俯角仍很陡）。 */
        _surfTilt = null;                          /* v157.60：不再构造任何自动过渡 */
        var _dPrev = _prevF.clone().normalize();
        var _elPrevFix = Math.asin(Math.max(-1, Math.min(1, _dPrev.dot(_uE))));
        if (_elPrevFix < (-80 * Math.PI / 180)) {
          var _hFix = _dPrev.clone().addScaledVector(_uE, -_dPrev.dot(_uE));
          if (_hFix.lengthSq() < 1e-6) _hFix.set(1, 0, 0).addScaledVector(_uE, -_uE.x);
          _hFix.normalize();
          var _elFix = -80 * Math.PI / 180;
          _dPrev = _hFix.clone().multiplyScalar(Math.cos(_elFix)).addScaledVector(_uE, Math.sin(_elFix)).normalize();
        }
        M._surfDir = _dPrev;
        M._surfRight = new THREE.Vector3().crossVectors(M._surfDir, _uE).normalize();
        M._surfAnchor = null;                      /* 不记强制锚：保留真实视角，往返不强制重推导 */
        M._entryDbg = { mode: 'handoff', elPrev: +(_elPrev * 180 / Math.PI).toFixed(2),
          elFix: +(_elPrevFix * 180 / Math.PI).toFixed(2), tilt: false,
          clamp: _elPrevFix < (-80 * Math.PI / 180) };
      }
      /* 过渡推进（只在落地那一瞬间存在；用户一动就放弃） */
      if (_surfTilt) {
        var _kt = (Date.now() - _surfTilt.t0) / (_surfTilt.dur || 220);
        if (_kt >= 1) {
          /* ⛔ 收尾必须**落到 to**：只把定时器清掉的话，最后一帧可能停在 k=0.5，
             视线就永远卡在中间（实测停在 el −29° 而不是 −15°）。掉帧时更明显。 */
          M._surfDir = _surfTilt.to.clone().normalize();
          _surfTilt = null;
        } else if (M._surfHold) {
          _surfTilt = null;                       /* 用户接管：让位 */
        } else {
          var _ke = _kt * _kt * (3 - 2 * _kt);
          M._surfDir = _surfTilt.from.clone().lerp(_surfTilt.to, _ke).normalize();
        }
      }
      var _d0 = M._surfDir.clone().normalize();

      /* ⛔ v157.34（S2 · 计划 20261110-相机统一模型）：**自动抬头已删**。
         ------------------------------------------------------------
         它每帧把视线往水平方向抬 0.02 弧度（≈1.1°/帧），本意是 v157b 要的
         "落地尽量平行于地平面"。但代价是：**只要停手，画面就一直在自己动**——
         老板说"观察窗口不动"，这条自动运动恰好是唯一一个"程序在无人操作时改画面"的地方。
         现在的口径：**位置与朝向都只由玩家改**。想平视就上下拖一下；不拖就永远保持。
         `_aglPrev` / `_settleN` 随之退役（原本只服务这条自动抬头）。 */

      /* ---- 3. 基向量：right 是**契约向量**（只投影回 ⟂ d），up = right × d ----
         这样 up 恒 ⟂ 视线、且随 d 平滑转动 —— 越过天顶不会翻画面，也不会退化。 */
      var _right = _surfRightOf(_d0, _upV);
      var _upCam = new THREE.Vector3().crossVectors(_right, _d0);
      if (_upCam.lengthSq() < 1e-9) _upCam.copy(_upV);
      _upCam.normalize();
      M._surfRight = _right.clone();          /* 存回来（正交化后的），下一帧继续用 */

      /* S1/S2：投影距离/俯角**只读海拔**（`_rAlt = d − R`），地形不进派生量。
         这样同一滚轮位置走过山坡，画面里的俯角不会跟着地形变。 */
      var _lookD = lookDistAt(_rAlt);
      var _pit = Math.asin(Math.max(-1, Math.min(1, -_d0.dot(_upV))));
      /* 探针：只在调用过 `_camU()` 后记录（正式运行零开销） */
      if (M._dbgWant) M._dbgSurf = {
        agl: (M._aglOf ? M._aglOf() : +_agl.toFixed(2)),
        pit: +(_pit * 180 / Math.PI).toFixed(1),        /* >0 低头看地 · <0 抬头看天 */
        lookD: +_lookD.toFixed(2), settle: 0, hold: !!M._surfHold,
        upV: [+_upV.x.toFixed(5), +_upV.y.toFixed(5), +_upV.z.toFixed(5)],
        dir: [+_d0.x.toFixed(5), +_d0.y.toFixed(5), +_d0.z.toFixed(5)],
        right: [+_right.x.toFixed(5), +_right.y.toFixed(5), +_right.z.toFixed(5)],
        upCam: [+_upCam.x.toFixed(5), +_upCam.y.toFixed(5), +_upCam.z.toFixed(5)]
      };
      cam.up.copy(_upCam);
      cam.lookAt(
        cam.position.x + _d0.x * 24,
        cam.position.y + _d0.y * 24,
        cam.position.z + _d0.z * 24
      );
      /* ============================================================
       * v158.22（老板「操控一小人走在地面上」）：星露谷式跟随接管
       * ------------------------------------------------------------
       * 上面那套是"第一人称站在地上自己看"，玩家看不到自己。
       * 老板要的是星露谷：**镜头在角色斜上方、看着角色**。
       * 所以这里最后覆盖机位（position / up / lookAt），
       * 轨道与地表的其余逻辑一个字不改 —— 失败就落回原来的第一人称。
       * ============================================================ */
      if (M.SURF_AVATAR !== false) {
        try {
          if (M._surfAvatarCam()) {
            /* ============================================================
             * v158.77（老板第 9 条「一直滚滚滚，相机的高度和视角并没有改变，
             *   然后突然跳到一个很高的高度」）
             * ------------------------------------------------------------
             * 病根：地表机位用的是 `_surfCamDist`，而滚轮同时还在累加
             *   `_zoomTarget` —— 地表态下**没人消费**这个目标，于是它一路涨到
             *   50+ 米，退出地表的那一刻 placeCamera 直接拿它当半径 → 一跳。
             * 现在每帧把 `camO.dist` / `_zoomTarget` 对齐到**相机真实半径**：
             *   · 地表态下滚轮的目标值不再"空转"（下一格从当前视觉位置继续）；
             *   · 退出地表时半径本来就等于视觉半径 → 位置连续。
             * ============================================================ */
            /* v159.1：**混合必须在这里做**。原来 `_mixCam75('surf')` 写在这个 return
               之后 —— 走地表头像机时永远执行不到，等于"地表侧从不参与过渡"
               （实测 56m 处 el 仍是纯地表 −20°，跨到轨道直接 −90°）。 */
            try { _mixCam75('surf'); } catch (eMixV67) { }
            try {
              /* ⚠️ 顺序：`camO.dist` 必须记**混合之后**的位置长度。
                 先记（原写法）会把 dist 直接写成贴地半径 311 → 下一帧 `_rAlt`=11
                 → t 立刻变 1 → 混合只发生一帧就结束（实测视线仍是 52° 一步翻）。
                 记混合后的值，t 会一帧一帧往 1 走（0.2 → 0.7 → 0.9 …），
                 镜头真的"转过去"。 */
              var _rVis = cam.position.length();
              /* v159.1：**半径也要限速**。混合会直接把半径写成"混合后的值"，
                 而 t 又由半径算 —— 一圈正反馈让 55m 一帧掉到 11m（t 一步到 1）。
                 每帧最多走 1 米：跨 24m 的带要 24 帧（0.4s），视线每 220ms 约 35°，
                 玩家看到的是镜头缓缓俯下去，而不是翻屏。 */
              var _prevD99 = camO.dist;
              var _capD99 = 1.0;
              if (Math.abs(_rVis - _prevD99) > _capD99) {
                _rVis = _prevD99 + (_rVis > _prevD99 ? _capD99 : -_capD99);
              }
              camO.dist = _rVis;
              _zoomTarget = Math.max(0.6, _rVis - R);
            } catch (eVis) { }
            /* ============================================================
             * v159.1（老板「cam_regress 8 条一直是红的」· F2 最终修法）
             * ------------------------------------------------------------
             * 位置/半径那套混合带有个正反馈：混合 → 半径变小 → t 变大 → 混更多，
             *   所以无论怎么调带宽/阻尼，进地表那一帧半径总会一脚踩穿整条带
             *   （实测 55m → 11m，视线 52° 一步翻过去）。
             * 这里不再依赖半径，直接对**视线**做单侧缓动：
             *   进地表那一帧记下原姿态 q0，之后 0.9 秒内把它平滑转到新姿态
             *   （smoothstep，两端斜率 0）。位置照样瞬时到位 —— 位置跳变在
             *   第一人称里是"蹲下"，视线跳变才是"翻屏"。
             * 玩家一拖右键就取消（`lookYaw` 变了 = 他自己要看别处）。
             * ============================================================ */
            cam.updateMatrixWorld();
            return;
          }
        } catch (eSC22) { }
      }
      try { _mixCam75('surf'); } catch (eMix75c) { }
      cam.updateMatrixWorld();
      return;
    }
    cam.position.set(d * _dir0[0], d * _dir0[1], d * _dir0[2]);
    /* ============================================================
     * v157.81：**相机方向连续性守卫**（运行时，不是测试）
     * ------------------------------------------------------------
     * 相机方向每帧只允许小步变化。任何让它单帧跳 >30° 的改动都会记进
     * `M._camJumps`（带 surf / rAlt 上下文，便于区分预期跳变）。
     * 滚轮缩放、切城、进出地表属预期跳变，也会被记下来。
     * 意义：以后谁再往这条链路里塞"每帧反算 / 夹取 / 归一化"，
     *       不用等玩家投诉，`M._camJumps` 里直接就有证据。
     * ============================================================ */
    /* v158.87：**飞行态不走这条守卫** —— 飞行相机的朝向由 camRig.q 决定，
       与轨道态的 `_dir0`（球面基）不是同一个量。上一版混用导致每帧都判"跳了 100°"
       （实测接管 500ms 内 `M._camJumps` 塞满 49 条），真跳变反而被淹没。
       飞行态有自己的连续性检查（`M._rigJumps`，见自由相机分支）。 */
    if (M._camPrevDir && !_onShipNow()) {
      var _jd0 = _dir0[0] * M._camPrevDir[0] + _dir0[1] * M._camPrevDir[1] + _dir0[2] * M._camPrevDir[2];
      var _ja0 = Math.acos(Math.max(-1, Math.min(1, _jd0))) * 180 / Math.PI;
      if (_ja0 > (M.CAM_JUMP_MAX || 30)) {
        M._camJumps = M._camJumps || [];
        if (M._camJumps.length < 60) {
          M._camJumps.push({
            deg: Math.round(_ja0 * 10) / 10,
            surf: !!M._surf,
            rAlt: Math.round(_rAlt * 10) / 10
          });
        }
      }
    }
    if (!_onShipNow()) M._camPrevDir = [_dir0[0], _dir0[1], _dir0[2]];
    /* 回到轨道相机：清掉地表状态的航向/俯仰 —— 下次进入必须重新从真实相机取，
       否则会拿"上次离开时"的旧航向，又是一次跳变。 */
    /* 地表视线是**自由向量**（可以绕好几圈），切回轨道相机前必须换算成它的欧拉角，
       否则会拿"上次离开时"的旧姿态，又是一次跳变。轨道是"绕球心看球"，
       所以把方向折算回 yaw/pitch 即可（roll 丢掉 —— 轨道相机本来就没有 roll）。 */
    /* ⛔ v157.48（老板「地面放大缩小还有位置跳变」）：这一段的**量纲用错了**。
       `camO.yaw/pitch` 在轨道模式里定义的是**相机站在球的哪个方向**（位置），
       可这里塞进去的是**视线朝向** `_surfDir` —— 于是"从地面拉远"时，
       相机被摆到了"视线指的那一侧"，也就是**星球另一面**（实测往返位置翻到对侧）。
       正解：位置仍用径向 `camO.dir`（人还在原地，只是升高），
       视线偏移（lookYaw/lookPitch）清零 —— 拉远 = 退回太空看这颗球，看球心是自然的。
       原来那条"把视线折算成欧拉角"的注释本身没错，错在把位置量和朝向量混成了一个。 */
    /* ⛔ v157.81：这里原有 `if (camO.dir && M._surfVis === true) { camO.pitch = asin(...) }`
       —— 整段**物理删除**，不是加条件。
       ------------------------------------------------------------
       它自 v157e 起就在，名义作用是"从地表退回轨道时把径向折算成欧拉角"。但这条理由
       在 v157.48 就失效了：现在地表模式全程**不碰** `camO.yaw/pitch`
       （只改 `_surfDir` / `cam.position` / `cam.up`），所以退出地表时 pitch/yaw
       本来就是进去时的值，根本不需要重算。
       留着的唯一后果：`asin` 主值域 [−π/2, π/2] 把玩家累加出的 pitch 折回 ——
       一旦任何路径让它每帧执行（v157.78 就是这样），滚过极点就变成"来回打转"。
       实测证据：pitch 稳停 −1.592，130 帧累加 3.25 弧度一步未生效。
       现在整段删掉 —— 相机姿态只有一个来源：输入（拖动 / 滚轮 / 外部定位）。 */
    var _wasSurfV = (M._surfVis === true);
    M._surfVis = false;
    _surfTilt = null;              /* v157.48：离开地表，落地过渡作废 */
    /* ⛔ v157.48（老板「地面放大缩小还有位置跳变」的真凶）：
       原来离开地表就把 `_surfDir` 清掉，下次进来只能从"轨道正对球心"重新推 yaw ——
       而正对球心时切向分量≈0，推出来的朝向是**任意的**。实测往返一次视线偏 104°。
       现在：**留着**，并记下离开时的机位与朝向；下次进来若这两者都没怎么动，
       就直接复用（纯缩放往返 = 原样回来，零跳变）。 */
    if (_surfTilt && _surfTilt.to) M._surfDir = _surfTilt.to.clone();
    M._surfAnchor = (M._surfDir && camO.dir)
      ? { pos: [camO.dir[0], camO.dir[1], camO.dir[2]],
          fwd: (function () { var f = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion); return [f.x, f.y, f.z]; })() }
      : null;
    M._surfHold = false;
    /* ============================================================
     * ⛔ 修 bug（v157.31 · 老板「高空那个右键的视角转换功能丢失了」）
     * ------------------------------------------------------------
     * 这两行原来是**每帧无条件清零**：
     *     camO.lookYaw = 0; camO.lookPitch = 0;
     * 而右键拖动的结果正是写进这两个数（见 mousemove 的轨道分支）。
     * 于是"写进去 → 同一帧被清零 → 渲染时偏移恒为 0" —— 高空右键永远没反应，
     * 地面分支不走这段代码，所以只有地面能用。这就是老板说的"高空丢失"。
     * 正解：只在**地表 → 轨道的切换那一帧**清一次（防两套叠加），平时绝不碰。
     * ============================================================ */
    if (_wasSurfV) { camO.lookYaw = 0; camO.lookPitch = 0; }
    /* ============================================================
     * v156.47 自由相机：朝向与位置**解耦**
     * ------------------------------------------------------------
     * 原来是 cam.lookAt(0,0,0) —— 视线永远钉在球心，贴地只能俯视。
     * 现在用等价的欧拉角（YXZ）表达「看球心」，再叠加 lookYaw/lookPitch 偏移：
     *   · 偏移为 0 时与 lookAt(0,0,0) **逐位等价**（推导见下，已截图对拍）；
     *   · 偏移非 0 时视线脱离球心，能看地平线/天空。
     * 等价性：视向 d = -position/|position|；yaw = atan2(dx, dz)（相机看 -Z），
     *         pitch = asin(dy)（pitch>0 为抬头）。
     * ============================================================ */
    var _L = Math.hypot(cam.position.x, cam.position.y, cam.position.z) || 1;
    /* v156.54：直接吃四元数（含 roll）——不用欧拉分解，极点也不会翻车。
       自由视线偏移（lookYaw/lookPitch）作为**局部**增量左乘在相机自身朝向上。 */
    /* v156.58：x 用 -asin(dir.y) 现算 —— 它对任意 pitch 都自动折回 [-90°,90°]，
       和 dir 永远一致，不会出现角度超界导致画面翻转。 */
    var _pFromDir = -Math.asin(Math.max(-1, Math.min(1, _dir0[1])));
    /* v156.55：回到**欧拉角 + 固定 up**（无 roll）。
       用 rotation.set 而不是 lookAt —— up∥视线时 lookAt 会退化抖动，
       直接设角度没有这个问题。lookYaw/lookPitch 仍作为叠加偏移保留（中键转头用）。 */
    /* v156.56：**yaw 少了 180°** —— 之前写成 atan2(-dx, -dz)，视线正好背对球心，
       于是拖动时相机在转、画面里却只有太空（球整个跑到背后）。
       推导：相机默认看 (0,0,-1)，绕 Y 转 yaw 后看 (-sin, 0, -cos)；
       要看向 v = -dir，即 sin(yaw)=dir[0]、cos(yaw)=dir[2] → yaw = atan2(dir[0], dir[2])。 */
    /* v156.59：直接用四元数（含 roll）——球可以自由倾倒，这才是"空间中的自由球"。
       lookYaw/lookPitch 作为**局部**偏移左乘（中键转头用）。 */
    cam.quaternion.copy(camO.quat);
    /* ⛔ v157.74（老板 2026-11-16「滚轮只管高度，不要再自动转移那个相机的方向」）：
       v157.50 的**交班偏移**（`_hEl`）整条退役 —— 它按离地高度把视线从地表方向
       连续融合回「看球心」（62m 满值 → 95m 归零），于是**滚轮一动，画面自己就转**。
       现在 `_lpEff` 只等于玩家自己的 `lookPitch`，没有任何高度驱动的项：
         · 滚轮 → 只改 `camO.dist`；· 朝向 → 只有右键能改。
       ⚠️ 退役的是「按高度渐变」这一条；进退地表那一刻的方向交接仍保留（见上方
          `_surfDir` / `_prevF` 分支），那是**模式切换**、不是滚轮转向。 */
    var _lpEff = camO.lookPitch;
    /* ============================================================
     * v158.87：机位平滑的**唯一出口**（自由/跟随两条路共用）。
     * 两套滞后 = 两套"当前机位"，切模式必闪 —— 所以抽出来，谁走都调这一个。
     * ============================================================ */
    var _smoothCamPos87 = function () {
      if (M._camPosPrev) {
        var _nowCP = Date.now();
        var _dtCP = M._camPosT ? Math.min(0.12, (_nowCP - M._camPosT) / 1000) : 0.016;
        M._camPosT = _nowCP;
        var _wantP = cam.position.clone();
        var _prevP = new THREE.Vector3(M._camPosPrev[0], M._camPosPrev[1], M._camPosPrev[2]);
        /* 回正过渡期间不许"直接落位"（那一下就是闪变）—— 走插值 */
        var _snapR = (M.camRig && M.camRig.returning) ? 1e9 : (M.FLY_CAM_SNAP || 45);
        if (_wantP.distanceTo(_prevP) > _snapR) {
          cam.position.copy(_wantP);
        } else {
          /* 回正过渡走更慢的时间常数（4/s ≈ 250ms）：朝向是 slerp、位置也该同量级，
             否则"位置先到、朝向还在转"，看着像相机在画圈。 */
          var _kSm = (M.camRig && M.camRig.returning) ? 4 : (M.FLY_CAM_SMOOTH || 14);
          var _kp = 1 - Math.exp(-_kSm * _dtCP);
          cam.position.copy(_prevP.lerp(_wantP, _kp));
        }
      } else {
        M._camPosT = Date.now();
      }
      M._camPosPrev = cam.position.toArray();
    };
    if (_onShipNow() && !M._surf && M._fly && M._fly.pos && M._fly.head && cam.lookAt) {
      /* ============================================================
       * v158.87 自由相机接管（老板「相机是三维空间中的一个自由向量」）
       * ------------------------------------------------------------
       * 这一段相机**只读 camRig.q**：
       *   · 位置 = 锚点 + (q 的 +Z) × 退距 → 站在它看的方向的反侧；
       *   · 朝向 = q 本身（不 lookAt、不掺机体 up、不读径向）。
       * 机体翻滚、地形起伏、离地高度都改变不了"我在看哪"。
       * 唯一保留的硬约束：别钻进地形（沿半径推出去，不改方位）。
       * ⚠️ 这就是"相机基从球面基剥离"的落点 —— 本段里没有 `_rad`。
       * ============================================================ */
      var _CR87 = M.camRig;
      /* ==== FREE87-BEGIN ==== 下面是"相机基"：整段不许出现球面径向 */
      if (_CR87 && _CR87.free && _CR87.q) {
        var _spF = _flyVec(M._fly.pos);
        /* 退距：优先用接管时捕获的真实距离（不跳），C 键切档会同步改它 */
        var _distF = (_CR87.dist > 0) ? _CR87.dist
          : ((M._fly && M._fly.camBack) || (M.FLY_CAM_BACK || 26));
        _CR87.dist = _distF;
        _CR87.anchor = [_spF.x, _spF.y, _spF.z];
        /* 相机站位 = 锚点 + 朝向后方的退距（q 的局部 +Z 就是相机背后） */
        /* 位置 = 锚点 + offset；**这里不读 q** —— 转头不移动相机，这是"自由向量"的定义。
           若 offset 缺失（外部直接置 free），退回到"当前机位"兜底，绝不瞬移到原点。 */
        if (!_CR87.offset) {
          _CR87.offset = cam.position.clone().sub(_spF);
          if (_CR87.offset.lengthSq() < 1e-6) {
            _CR87.offset = new THREE.Vector3(0, 0, 1).multiplyScalar(_distF);
          }
        }
        /* ============================================================
         * v158.96（老板截图「我的屏幕上没有出现飞行器」）
         * ------------------------------------------------------------
         * 病根：v158.89 接管时 `offset = 相机位置 − 锚点` **不设上限**。
         *   从"轨道相机看整球"（距球心 870m）直接接管飞行时，offset 被钉成
         *   数百米，而且**之后永远是那个长度**（位置 = 锚点 + offset）——
         *   飞机在画面外，玩家只看到一片太空。实测复现：接管瞬间 d=580m，
         *   机体投影 NDC=(−2.7,−7.8)，屏幕外。
         * 现在：offset 长度超过档位距离的 1.9 倍时，按**原方向**每帧收 6%
         *   （≈0.5 秒收敛到 ~49m）。方向不变 → 视角不转，只是相机被拉回来，
         *   所以不会"画面横跳"；C 键三档仍然是上限的唯一来源。
         * ============================================================ */
        var _backF96 = (M._fly && M._fly.camBack) || (M.FLY_CAM_BACK || 26);
        var _curL96 = _CR87.offset.length();
        var _hiF96 = _backF96 * 1.9;
        if (_curL96 > _hiF96) {
          _CR87.offset.setLength(_curL96 + (_hiF96 - _curL96) * 0.06);
        } else if (_curL96 < _backF96 * 0.45) {
          _CR87.offset.setLength(_curL96 + (_backF96 * 0.45 - _curL96) * 0.06);
        }
        var _wantF = _spF.clone().add(_CR87.offset);
        /* 防钻地：只改半径、不改方位 → 画面不横跳 */
        var _floorF = (M._fly && M._fly.floorR) || 0;
        if (_floorF > 0 && _wantF.length() < _floorF + 1.2) _wantF.setLength(_floorF + 1.2);
        cam.position.copy(_wantF);
        _CR87.dist = _CR87.offset.length();
        _smoothCamPos87();
        cam.quaternion.copy(_CR87.q);
        cam.up.set(0, 1, 0).applyQuaternion(_CR87.q);
        /* 视线 = q 的 -Z（相机自己看的方向），与位置无关 */
        var _lookFv = new THREE.Vector3(0, 0, -1).applyQuaternion(_CR87.q);
        var _lookF = [_lookFv.x, _lookFv.y, _lookFv.z];
        /* 自由相机的连续性守卫：与**上一帧的自己**比，>30°/帧 记一条。
           这是"任何情况下不许闪变"的运行时凭据 —— 玩家不用投诉，这里有账。 */
        if (M._rigPrevDir) {
          var _jdF = _lookF[0] * M._rigPrevDir[0] + _lookF[1] * M._rigPrevDir[1] + _lookF[2] * M._rigPrevDir[2];
          var _jaF = Math.acos(Math.max(-1, Math.min(1, _jdF))) * 180 / Math.PI;
          if (_jaF > (M.CAM_JUMP_MAX || 30)) {
            M._rigJumps = M._rigJumps || [];
            if (M._rigJumps.length < 60) {
              M._rigJumps.push({ deg: Math.round(_jaF * 10) / 10,
                why: 'free', agl: Math.round((M._fly && M._fly.agl) || 0) });
            }
          }
        }
        M._rigPrevDir = _lookF;
        M._flyCam = { pos: cam.position.toArray(), up: cam.up.toArray(),
                      tail: null, tail3: null,
                      look: _lookF,
                      screenY: M.FLY_SCREEN_Y, theta: 0, free: true };
        /* 时间戳必须两条路都更新 —— 只在跟随分支写，自由分支的 dt 会一直拿
           "上一次跟随"的时间，被 min(0.12) 截断成假值（过渡快慢就不受控）。 */
        M._camT87 = Date.now();
      /* ==== FREE87-END ==== */
      } else {
      /* ============================================================
       * v158.56（老板「飞行器和相机分离。相机总是在飞行器的尾端或者人物的
       *   背部。飞行器应该在屏幕的下 2/5 我要在正中间」）
       * ------------------------------------------------------------
       * 旧版（v158.53）相机 up = 机体 up，滚转时**整个画面跟着翻** ——
       * 玩家看到的是"世界在转"，不是"飞行器在滚"。这就是"没分离"。
       * 现在：
       *   ① 位置永远吊在尾端（沿 -head 后退 BACK，再沿相机 up 抬 UP）；
       *   ② 相机 up = 星球径向为骨 + 机体 up 只掺 CAM_MIX —— 滚转在画面里
       *      看得见（机体真的翻），画面本身只轻微倾斜，不会天旋地转；
       *   ③ 战舰屏幕纵向精确落在 FLY_SCREEN_Y（下方 2/5）、水平正中：
       *      先定机位，再让视线绕 right 轴抬 θ，θ = atan(ny·tan(fov/2))。
       *      right = cross(Δ, camUp) 由右手定则确定，水平分量恒 0 →
       *      自动居中，不靠试参数。θ 的推导：视线抬高 θ，物体会落到
       *      画面下方 tanθ/tan(fov/2) 的归一化位置。
       * ============================================================ */
      var _sp = _flyVec(M._fly.pos);
      var _hd = _flyVec(M._fly.head).normalize();
      var _rad = _sp.clone().normalize();
      var _mechUp = M._fly.up ? _flyVec(M._fly.up).normalize() : _rad.clone();
      /* v158.66：翻滚自由之后，相机 up 不能永远钉在径向 —— 倒飞时画面必须
         跟着翻，否则"机腹朝天、世界却正着"根本判断不了姿态。
         小坡度仍只轻微倾斜（老板 v158.56「画面本身只轻微倾斜」），
         超过 ~35° 开始把机体 up 的权重拉满（180° 时完全跟随）。 */
      var _bkA = Math.acos(Math.max(-1, Math.min(1, _mechUp.dot(_rad))));
      var _mixP = (M.FLY_CAM_MIX == null ? 0.3 : M.FLY_CAM_MIX)
        + (1 - (M.FLY_CAM_MIX == null ? 0.3 : M.FLY_CAM_MIX))
        * Math.min(1, Math.max(0, (_bkA - 0.60) / 1.20));
      /* ============================================================
       * v158.85c：俯仰推到极限时把 `mix` 收回到 0（camUp = 纯径向）。
       * ------------------------------------------------------------
       * camUp 掺机体 up 是为了"机腹朝天时画面跟着翻"，但它让相机**离开径向**，
       *   于是俯仰拉满时视线与径向仍差 ~7.7°（实测 dot=−0.991），
       *   老板要的"正对球心正中间"就永远差一点点。
       * 收回到纯径向后 dot → −1.000，视线真正穿过球心。
       * 只在 |pitch| 接近上限时生效（平方衰减），平时观感不变。
       * ============================================================ */
      var _mixTrim = Math.min(1, Math.abs((M._fly && M._fly.camPitchOff) || 0)
        / (M.FLY_CAM_OFF_HI || 1.45));
      _mixP *= (1 - _mixTrim * _mixTrim);
      var _camUp = _rad.clone().addScaledVector(_mechUp, _mixP);
      if (_camUp.lengthSq() < 1e-8) _camUp.copy(_rad);
      _camUp.normalize();
      /* 姿态分离的兜底：小坡度下 up 反向才算退化（倒飞是有意的，不兜） */
      if (_camUp.dot(_rad) < 0 && _bkA < 1.2) _camUp.copy(_rad);
      /* v158.58：机位沿**滞后尾向** camTail（不是 −head）——
         A/D 转向时相机慢半拍，飞行器才会在画面里偏出去。 */
      var _tailV = M._fly.camTail ? _flyVec(M._fly.camTail) : _hd.clone().negate();
      if (_tailV.lengthSq() < 1e-8) _tailV.copy(_hd).negate();
      _tailV.addScaledVector(_rad, -_tailV.dot(_rad));
      if (_tailV.lengthSq() < 1e-8) _tailV.copy(_hd).negate();
      _tailV.normalize();
      /* v158.65：把机头的**俯仰分量**搬到机位（切平面内的滞后尾向只管偏航）。
         head = 切向·cosθ + 径向·sinθ ⇒ 尾向 = 切向·cosθ − 径向·sinθ。
         于是机头下压时机位自动升到后上方，视线跟着俯下去（NMS 那样）。 */
      var _tail3 = _tailV.clone();
      if (M.FLY_CAM_PITCH) {
        var _sinP = Math.max(-0.985, Math.min(0.985, _hd.dot(_rad)));
        var _cosP = Math.sqrt(Math.max(0, 1 - _sinP * _sinP));
        _tail3.multiplyScalar(_cosP).addScaledVector(_rad, -_sinP);
        if (_tail3.lengthSq() < 1e-8) _tail3.copy(_tailV);
        _tail3.normalize();
      }
      /* ============================================================
       * v158.68（老板「右键可以调整相机观察方向，但不影响飞行控制」）
       * ------------------------------------------------------------
       * 机位绕**当地径向**转 camOrbit（左右拖），再沿 camUp 抬/降 camPitchOff
       * （上下拖）。视线由 `_dn0 = 机体 − 相机` 自动给出，所以这就是
       * "绕着机体看" —— 机体钉在画面里，转的是观察角，不是它的朝向。
       * 双击右键把两个偏移归零，回到机尾正后方。
       * ============================================================ */
      /* ============================================================
       * v158.71：**俯角规范 → 机位高度反解**（老板「飞行时相机以俯视角看」）
       * ------------------------------------------------------------
       * θ = 机体要落到屏幕 FLY_SCREEN_Y 所需抬的角（只与 fov/screenY 有关）；
       * 要让"视线俯角 = FLY_CAM_DOWN"，机位就必须抬到
       *   UP = BACK · tan(DOWN + θ)。
       * 旧值 UP=6 对应 13° 几何俯角 − 9.5° θ = 3.5° 实际俯角，等于平视。
       * ============================================================ */
      var _fovR = (cam.fov || 55) * Math.PI / 180;
      var _sy = (M.FLY_SCREEN_Y == null ? 0.66 : M.FLY_SCREEN_Y);
      var _ny = (_sy - 0.5) * 2;
      var _theta = Math.atan(_ny * Math.tan(_fovR * 0.5));
      var _camBack = (M._fly && M._fly.camBack) || (M.FLY_CAM_BACK || 26);
      /* ============================================================
       * v158.71（老板「要求飞行时相机以俯视角看……上半屏是黑色背景」）
       * ------------------------------------------------------------
       * 只把俯角定成 22° 还不够 —— 实测（p_diag_v15871）：离地 14m 时
       * 相机在 28m 高处，**本星球半径只有 300m**，地平线俯角 = acos(300/328)
       * ≈ 24° > 视线俯角 21° ⇒ 地平线被顶到画面下方 56%，上半屏全是太空。
       * 所以俯角不能是常数，必须**跟着"地平线在哪"走**：
       *   hd = acos(R / (R + 相机离地))      ← 地平线相对相机的俯角
       *   D  = hd + SKY_K · fov              ← 视线俯角（SKY_K=0.28 → 天空占 22%）
       *   相机离地 = 机体离地(agl) + UP，而 UP = BACK·tan(D + θ) —— 互相自指，
       * 所以做 3 次不动点迭代（每帧 3 次 acos/tan，可忽略）。
       * 上限：UP ≤ FLY_CAM_UP_MAX(34m ≈ 1.3×BACK) —— 再高相机就成了
       *   一个远处的观察哨，机体变成小点；到顶后高空（>200m）天空会回升，
       *   但那时"星球挂在黑空中"本来就对，画面里仍有星球游标兜住方位。
       * ============================================================ */
      var _aglC = Math.max(0, (M._fly && M._fly.agl) || 0);
      var _skyK = (M.FLY_CAM_SKY_K == null ? 0.28 : M.FLY_CAM_SKY_K);
      /* v158.85：抬升上限跟着机位距离等比放大（远档时 34m 会让俯角反解顶死） */
      var _upMax = (M.FLY_CAM_UP_MAX == null ? 34 : M.FLY_CAM_UP_MAX)
        * Math.max(0.6, Math.min(2.0, _camBack / (M.FLY_CAM_BACK || 26)));
      var _downR = 0.6, _upAuto = _upMax;
      for (var _ci71 = 0; _ci71 < 3; _ci71++) {
        _upAuto = Math.min(_upMax, _camBack * Math.tan(Math.min(1.30, _downR + _theta)));
        var _Hc = Math.max(6, _aglC + _upAuto);
        var _hd = Math.acos(Math.max(-0.999, Math.min(1, R / (R + _Hc))));
        /* 下限 22°：低空时"恰好压住天空"可能只有十几度，那会像平视；
           上限 1.10rad(63°)：再陡机体就被压到画面下缘。 */
        /* v158.86：上限 63°→74°。高空（>400m）时地平线俯角可达 70°，
           63° 会让地平线永远压在画面下缘之外（画面全黑）。 */
        _downR = Math.max((M.FLY_CAM_DOWN == null ? 22 : M.FLY_CAM_DOWN) * Math.PI / 180,
          Math.min(1.30, _hd + _skyK * _fovR));
      }
      var _orbY = (M._fly && M._fly.camOrbit) || 0;
      var _orbP = (M._fly && M._fly.camPitchOff) || 0;
      if (_orbY) _tail3.applyAxisAngle(_rad, _orbY);
      /* v158.72（老板「右键拖动角度可以使相机低于地面」）：右键上下拖动的
         **第二道闸** —— 不管 camPitchOff 被写成多少，机位抬升都不许低于
         FLY_CAM_UP_MIN(3m)。第一道闸在输入侧（camPitchOff 下限 −0.35），
         这一道防的是"别处直接改 fly.camPitchOff"（探针/存档/旧状态）。 */
      /* ============================================================
       * v158.85（老板「调到可能面对球心正中间，就转不动了」）
       * ------------------------------------------------------------
       * 上一版是**直角机位**：
       *   pos = 机体 + 尾向×BACK(26) + 上向×(自动抬升 + camPitchOff×26)
       * 水平距离恒定 26m，仰角上限 = atan2(34+23, 26) ≈ 62° —— 物理上到不了
       *   机体正上方（90°），所以"再拖也不动"，玩家只会觉得坏了。
       * 现在换成**球面参数化**（同一个机位、同一段半径，只换参数）：
       *   baseRad = |(BACK, upAuto)|          ← 跟原来同长
       *   baseEl  = atan2(upAuto, BACK)       ← 上面那个 62° 的"自动仰角"
       *   el      = baseEl + camPitchOff      ← 玩家叠加的是**角度**，不是米数
       *   pos     = 机体 + 尾向×(rad·cos el) + 上向×(rad·sin el)
       * el=0 时退回"水平尾随"，el=+83° 时机位绕到机体正上方 → 视线垂直向下
       *   → **能看见球心**（老板要的那一下）；el=−83° 则在机体正下方仰视。
       * 半径不变 ⇒ 机体在屏幕上的**大小不变**，只是绕它转，观感稳定。
       * ============================================================ */
      var _baseRad = Math.sqrt(_camBack * _camBack + _upAuto * _upAuto);
      var _baseEl = Math.atan2(_upAuto, _camBack);
      /* ============================================================
       * v158.85b：`camPitchOff` 不是"叠在 baseEl 上的米数/弧度"，而是**归一化行程**。
       * ------------------------------------------------------------
       * 上一版写 `el = baseEl + camPitchOff` —— 而 baseEl 本身会随高度自动涨到
       *   ~52°（俯角反解把机位抬起来压住天空）。于是玩家往上只剩 38° 余量：
       *   实测 pitch=0.75 就已经碰到 91° 天花板，1.45 和 0.75 画面**完全一样**
       *   —— 又是"拖到底不动"，只是换了个地方发生。
       * 现在按**剩余行程**线性映射：pitch=±1 走满到 ±91°，中间连续。
       *   pitch=0 → baseEl（保持原来的自动俯角，观感不变）
       *   pitch=+1 → +91°（机体正上方，视线垂直向下、正对球心）
       *   pitch=−1 → −91°（机体正下方，仰视）
       * 三条都与 baseEl 无关，所以低空/高空的手感一致。
       * ============================================================ */
      var _elLim = Math.PI / 2 * 1.011;              /* ≈91°：略过顶，"正对球心"才成立 */
      var _pNorm = Math.max(-1, Math.min(1, _orbP / (M.FLY_CAM_OFF_HI || 1.45)));
      var _el = (_pNorm >= 0)
        ? (_baseEl + _pNorm * Math.max(0, _elLim - _baseEl))
        : (_baseEl + _pNorm * Math.max(0, _baseEl + _elLim));
      if (_el > _elLim) _el = _elLim;
      if (_el < -_elLim) _el = -_elLim;
      var _horizNow = _baseRad * Math.cos(_el);
      var _vertNow = _baseRad * Math.sin(_el);
      cam.position.copy(_sp).addScaledVector(_tail3, _horizNow)
        .addScaledVector(_camUp, _vertNow);
      /* 俯冲/爬升让机位离开切平面后，低空可能压到地面以下 —— 用与相机同源的
         地形高口径兜一道下限（只抬半径，不改方位，不产生横向跳变）。 */
      /* 地形下限只读 _commitFlight 缓存的 floorR —— placeCamera 内不许采样地形
         （§243①e：每帧相机不读地形）。 */
      var _cpFloor = (M._fly && M._fly.floorR) || 0;
      if (_cpFloor > 0 && cam.position.length() < _cpFloor + 1.2) {
        cam.position.setLength(_cpFloor + 1.2);
      }
      /* ============================================================
       * v158.65：机位一阶平滑（FLY_CAM_SMOOTH，1/s）。
       * 起因：起飞/降落程序收尾时 head 从 −73° 一帧拉回水平，机位跟着
       *   跳 34m（实机 R2-B6b 抓到；平滑前最大单帧 1.7m）。
       * 位移 > FLY_CAM_SNAP(45m) 视为模式切换（地表↔飞行 / 瞬移重置），
       *   直接落位，不拖一条飞过去的残影。
       * ============================================================ */
      /* v158.87：平滑已抽到 `_smoothCamPos87()`（自由/跟随共用一套滞后） */
      _smoothCamPos87();
      /* 从相机指向战舰的方向 Δ，再绕 right 抬 θ → 战舰落到 FLY_SCREEN_Y */
      var _delta = _sp.clone().sub(cam.position);
      var _dlen = _delta.length();
      var _dn0 = (_dlen > 1e-6) ? _delta.clone().multiplyScalar(1 / _dlen) : _hd.clone();
      /* ============================================================
       * v158.57（实机图 v15857-C 抓出）：俯冲/降落时机头压向球心
       *   （仰角 −73°），相机 up（径向）与视线几乎平行 → `cross(Δ, up)`
       *   和 `lookAt` 同时退化，**战舰直接从画面消失**。
       *   视线与 up 近平行时改用**机体 up**做相机上方向（它与 head 正交，
       *   俯冲时仍非退化），天空/地面朝向依然正确。
       * ============================================================ */
      if (Math.abs(_dn0.dot(_camUp)) > 0.97) {
        _camUp.copy(_mechUp).addScaledVector(_dn0, -_mechUp.dot(_dn0));
        if (_camUp.lengthSq() < 1e-6) _camUp.crossVectors(_dn0, new THREE.Vector3(0, 1, 0));
        if (_camUp.lengthSq() < 1e-6) _camUp.set(1, 0, 0);
        _camUp.normalize();
      }
      cam.up.copy(_camUp);
      var _rightAx = new THREE.Vector3().crossVectors(_dn0, _camUp);
      if (_rightAx.lengthSq() < 1e-8) {
        _rightAx.crossVectors(_dn0, new THREE.Vector3(0, 1, 0));
        if (_rightAx.lengthSq() < 1e-8) _rightAx.set(1, 0, 0);
      }
      _rightAx.normalize();
      /* v158.71：θ / _sy 已在机位段算过（俯角反解要用），这里直接复用 */
      /* v158.85d：`_theta` 是"把机体压到屏幕下 2/5"的固定抬角（≈7°）。
         它同时也是"正对球心"差的那 7.7° —— 视线被主动抬离了机体。
         俯仰拉满（`_mixTrim`→1）时让它渐隐：视线直接穿过机体 = 正对球心，
         机体回到画面中心。这正是"看脚下"时该有的构图，平时观感不变。 */
      var _thetaEff = _theta * (1 - _mixTrim);
      var _lookDir = _dn0.clone().applyAxisAngle(_rightAx, _thetaEff).normalize();
      var _tg = cam.position.clone().addScaledVector(_lookDir, (M.FLY_CAM_LOOK || 1200));
      cam.lookAt(_tg);
      /* ============================================================
       * v158.87：跟随态算完之后，把**相机真实姿态**写进 camRig.q。
       * 这是"拖动第一下不跳"的唯一保证 —— 自由态的起点就是当前画面。
       * 回正（returning）时反过来：q 朝目标姿态 slerp，相机跟 q 走，
       * 所以回正是"转回去"，不是"瞬切"（老板：任何情况下不许闪变）。
       * ============================================================ */
      var _CR87b = M.camRig;
      if (_CR87b) {
        if (!_CR87b.q) _CR87b.q = new THREE.Quaternion();
        if (_CR87b.returning) {
          /* 目标 = 本帧跟随算法算出的姿态；q 朝它 slerp，相机跟 q。
             收敛判据用**真实夹角**（不是帧计数）—— 差 <0.5° 才算到位，
             否则高空快速转向时会提前结束过渡，留下一次小跳。 */
          var _goal87 = cam.quaternion.clone();
          var _dtq = Math.min(0.12, ((M._camT87 ? (Date.now() - M._camT87) : 16) / 1000));
          var _kq = 1 - Math.exp(-7.5 * _dtq);
          _CR87b.q.slerp(_goal87, _kq).normalize();
          cam.quaternion.copy(_CR87b.q);
          if (_CR87b.q.angleTo(_goal87) < 0.0087) {   /* 0.5° */
            _CR87b.q.copy(_goal87);
            _CR87b.returning = false;
          }
        } else {
          _CR87b.q.copy(cam.quaternion);
          /* 位置偏移也同步：下次接管时"位置 = 锚点 + offset"与当前机位逐位相同 */
          try {
            _CR87b.offset = cam.position.clone().sub(_flyVec(M._fly.pos));
            _CR87b.dist = _CR87b.offset.length();
          } catch (eOff87) { }
          _CR87b._settle = 0;
        }
      }
      M._camT87 = Date.now();
      M._flyCam = { pos: cam.position.toArray(), up: _camUp.toArray(),
                    tail: _tailV.toArray(), tail3: _tail3.toArray(),
                    look: _lookDir.toArray(),
                    screenY: _sy, theta: _theta };
      }
    } else {
      cam.quaternion.copy(camO.quat);
      if (camO.lookYaw || _lpEff) {
        cam.quaternion.multiply(new THREE.Quaternion().setFromEuler(
          new THREE.Euler(Math.max(-1.55, Math.min(1.55, _lpEff)), camO.lookYaw, 0, 'YXZ')));
      }
    }
    cam.updateMatrixWorld();
    /* 远到 50R（=15000）时，旧的 far=6000 会把星球整个裁掉 —— 按距离动态给足余量；
       near 同步抬高，否则 near=1 / far=33000 的深度精度会把球面打成 z-fighting。 */
    /* ============================================================
     * v156.47 近景补光（自由相机的必要配套）
     * ------------------------------------------------------------
     * 这个场景的光照是按「从外面看整个星球」调的：主光是方向光（3.2），
     * 环境光只有 0.34。远景时看到的是球的一大片（总有受光面），所以亮；
     * **贴地时只看得到一小块，一旦背对太阳就只剩 0.34 环境光 —— 实测几乎全黑**，
     * 只有省界细线还看得见。
     * 这里按距离线性补环境光/半球光（贴地最亮），模拟近地表的大气散射。
     * 远处回到原值，远景观感一字不动。
     * ============================================================ */
    var _nearK = Math.max(0, Math.min(1, 1 - (d - M.ZOOM_MIN) / (R * 1.15)));
    if (M._amb) M._amb.intensity = 0.34 + 0.62 * _nearK;
    if (M._hemi) M._hemi.intensity = 0.28 + 0.46 * _nearK;
    /* 见 _setClip74（在 placeCamera 开头定义）—— 这里只补一次轨道/太空态。 */
    _setClip74(d);
    /* v158.75：轨道机位也要参与过渡带混合（上行时从地表姿态沿径向升回去）。 */
    try { _mixCam75('orbit'); } catch (eMix75b) { if (!M._mixErr) M._mixErr = String(eMix75b && eMix75b.message); }
  }

  /* ============================================================
   * v158.93：**超采样倍率**（唯一出口，仅被 M.render 调用）
   * ------------------------------------------------------------
   * ss 的含义：渲染缓冲边长 ÷ CSS 边长。1 = 老样子（会看到台阶）。
   *   · 基础 2×：任何屏幕上都至少 4 子样本/像素；
   *   · 高 DPI 屏再抬到 2.5×（物理像素本身更密，边际收益小，不追 3×）；
   *   · 像素预算 9.5M：超过就按面积回收，最低 1.25×（**永不低于 1**——
   *     「宁可少画，也不要台阶」是这次老板的原话）。
   * 注意：这不改 `target2d` 尺寸，只改离屏 WebGL 缓冲，2D 层零影响。
   * ============================================================ */
  M.SS = SS_DEF;                             /* 倍率下限；1 = 关闭超采样（退路） */
  M.SS_MAX = SS_MAX_DEF;
  M.SS_PIX = SS_PIX_DEF;                     /* 缓冲像素预算 */
  /* ⚠️ 用**函数声明**而不是 `M.x = function`：函数声明会提升到模块作用域顶部，
     于是"没有 THREE 的早退分支"（见文件前部 `why:'no-three'`）也能注册同一个实现 ——
     smoke/门禁在 jsdom 里真调的就是浏览器跑的这一份，不存在第二套公式。 */
  function ssaaOfPure(cw, ch) {
    var Mx = GAME.map3d || {};
    var base = +Mx.SS; if (!(base > 1)) return 1;
    var dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    var ss = Math.max(base, Math.min(+Mx.SS_MAX || 2.5, dpr * 1.25));
    var a = Math.max(1, (cw || 1) * (ch || 1));
    var lim = Math.sqrt((+Mx.SS_PIX || 9.5e6) / a);
    if (ss > lim) ss = Math.max(1.25, lim);
    return +ss.toFixed(3);
  }
  M.ssaaOf = ssaaOfPure;

  M.render = function (target2d) {
    try { ensure(); } catch (e) { M.enabled = false; return false; }
    /* ============================================================
     * v158.83：跃迁状态机 —— **必须在每帧真入口里**（见 preloadSteps 处的复盘）。
     * 放在最前面：hold 段 `M.rebuild()` 置 built=false 后，本帧下面就会重建，
     * 不会出现"换完球还渲染一帧旧球"的黑闪。
     * ============================================================ */
    var _wdt83 = Math.min(0.1, (Date.now() - (M._rdAt83 || Date.now() - 16)) / 1000) || 0.016;
    M._rdAt83 = Date.now();
    try { _warpTick(_wdt83); } catch (eW83) { if (!M._w81Err) M._w81Err = String(eW83 && eW83.message); }
    if (_warp) { GAME._flyKeys = {}; }
    var cw = target2d.width, ch = target2d.height;
    /* ============================================================
     * v158.93（老板「近地飞行时视野范围内的锯齿……不要再出现锯齿。
     *          即使你不设置这个视野范围也比出现锯齿好」）
     * ------------------------------------------------------------
     * 病根：**渲染缓冲一直是 CSS 像素，1 个像素都不多**。
     *   · `canvas.width = _wrap.clientWidth`（ui-space.js）→ 缓冲 = CSS 像素；
     *   · `R3.setPixelRatio(1)` → 不走 devicePixelRatio；
     *   · 于是在 dpr=1.5/2 的屏幕上，这块缓冲先被**放大到物理像素**再显示：
     *     4x MSAA 的边缘只剩 1 个 CSS 像素宽，放大 1.5~2 倍后就是台阶；
     *   · 近地飞行时地形棱线（山脊/岸线/坡面折边）全是接近水平的斜边，
     *     正是阶梯锯齿最刺眼的形态 —— 高空俯视看不出来，贴地就满屏。
     *
     * 现在：**超采样（SSAA）**，缓冲边长 = CSS 边长 × ss（ss ≥ 2）。
     *   · 2× 相当于每 CSS 像素 4 个子样本，再叠上 MSAA 的 4x → 等效 16 样本；
     *   · 降采样交给 2D 合成层（`drawImage` + imageSmoothingQuality='high'），
     *     它是低通滤波，把台阶抹成渐变 —— 这一步才是"看不见锯齿"的关键，
     *     只提高分辨率不做滤波，缩小后仍会留硬边；
     *   · 2D 叠加层（云雾/箭头/标注）仍画在 `target2d` 的 CSS 坐标系里，
     *     完全不受影响（它们读的 cw/ch 没变）。
     * 代价是填充率 ×ss²（1408×787 → 2× 约 4.4M 像素），几何不变。
     * 万一某台机器顶不住，`M.SS = 1` 可退回原状（不是死代码，是显式退路）。
     * ============================================================ */
    var _ss93 = (M.ssaaOf ? M.ssaaOf(cw, ch) : 1);
    var _bw93 = Math.max(1, Math.round(cw * _ss93)), _bh93 = Math.max(1, Math.round(ch * _ss93));
    if (wcv.width !== _bw93 || wcv.height !== _bh93) {
      wcv.width = _bw93; wcv.height = _bh93; R3.setSize(_bw93, _bh93, false);
      cam.aspect = cw / ch; cam.updateProjectionMatrix();
    }
    /* v90.78（老板「换星球后地图没变」）：**星球身份**变（种子/规格/细分）→ 强制重建几何。
       v90.81：规格含全部要素（大陆数/山脉成因/海深/恒星色温…）→ 序列化比对。 */
    var _pver = M._pverOf();
    if (_pver !== M._pver) {
      M._pver = _pver; built = false; M._mkVer = null; M.region = null; M.clearBeam();
      if (M._sun && SP.PLANET && SP.PLANET.starColor != null) M._sun.color.setHex(SP.PLANET.starColor);   /* 恒星色温 → 光色 */
    }
    if (!built) { buildGlobe(); buildTiles(TILE_SUB); buildRegions(); buildMarkers(); buildFlags(); buildMarchArrows(); built = true; }
    /* v92：迷雾层 —— 探明度一变就重建（行军点亮 / 侦查 / 占城都会推 ver）。
       放在 built 之后：换星球时 buildTiles 换了 cells，雾层必须跟着重量。 */
    var _fv = GAME.fog ? GAME.fog.ver() : 0;
    if (_fv !== M._fogVer) {
      M._fogVer = _fv; buildFog();
      M._mkVer = null;   /* 迷雾变了 → 标记/浮名的可见集也变了，下一行强制重建 */
    }
    buildWonder();   /* v91.30：奇观天体（按当前地图星球 · 幂等） */
    /* v158.74：恒星系（太阳 + 邻居星球）—— 布局签名变了才重建 */
    try { buildSystemBodies(); } catch (eSB) { }
    /* v158.76：悬浮群岛（只有 float 表面会有东西；其余 kind 直接早退） */
    try { buildFloatIsles(); } catch (eFI) { }
    /* v158.76：环境光跟着相机所在半球走（夜面抬亮，避免"建筑黑成剪影"） */
    try {
      var _nowAL = Date.now();
      if (_nowAL - (M._alAt || 0) > 80) {
        var _alDt = Math.min(0.25, (_nowAL - (M._alAt || _nowAL)) / 1000);
        M._alAt = _nowAL;
        M.adaptLight(_alDt || 0.08);
      }
    } catch (eAL) { }
    /* v158.76：武器（开火 → 推进 → 画弹道）。dt 用真实墙钟，钳在 0.1s。 */
    try {
      var _nowW = Date.now();
      var _wdt = Math.min(0.1, (_nowW - (M._wAt || _nowW)) / 1000);
      M._wAt = _nowW;
      M.weaponTick(_wdt || 0.016);
    } catch (eW2) { }
    /* v152c：首帧时地块还没建，focusOnCell 记了 pending —— 这里补上（只补一次） */
    if (M._pendingFocus != null) { var _pf = M._pendingFocus; M._pendingFocus = null; try { M.focusOnCell(_pf); } catch (ePF) {} }
    /* v90.81（老板 4 · L0 自转）：地图页静止 10s 无操作 → 星球按 PLANET.spinSec 自动旋转。
       见下方 insetInterval 驱动器（每 33ms 步进 + 重绘）。 */
    if (M._lastAct == null) M._lastAct = Date.now();
    /* ⛔ v157.85：这里是 v152d/v92.241b「前传期相机贴着君主那一格」的软约束 ——
       前传退役后**相机距离只由滚轮决定**（与 v157.74「滚轮只管高度」同一口径），
       整段删除。 */
    M._focus = null;                                      /* 兼容壳：任何残留都清掉 */
    _updateWind();                                        /* v157l：风场时间轴/阵风/风向 */
    /* v158.28：边缘推镜要在 placeCamera **之前**跑，当帧就生效（否则慢一帧）。 */
    /* ⚠️ 三件事各自 try：原来挤在一个 try 里，前面一段抛错会把后面**整段跳过**
       —— 实测 F2 性能条停在 0fps、尘土也不出现，就是被同一个 catch 吞了。 */
    var _epNow = Date.now();
    var _epDt = Math.min(0.05, (_epNow - (M._epAt || _epNow - 16)) / 1000) || 0.016;
    M._epAt = _epNow;
    try { _tickEdgePan(_epDt); } catch (eEP1) { if (!M._epErr1) { M._epErr1 = String(eEP1 && eEP1.message); } }
    /* v158.43：高空 WASD 飞行（纯相机惯性飞行）—— 也在 placeCamera 之前跑，当帧生效 */
    try { _tickFlight(_epDt); } catch (eFL1) { if (!M._flErr1) { M._flErr1 = String(eFL1 && eFL1.message); } }
    /* v158.53：飞行 HUD 已移到 placeCamera **之后**（纯 UI 呈现，不需要在
       相机前跑；也保住 §616②「edgePan → placeCamera 当帧距离 <2000」的结构判据，
       不放宽断言）。_flyNav 由上方 _tickFlight 写，位置无关。 */
    /* v158.46：相机高度 HUD —— 海拔口径（老板拍板：dist−R，不含地形）；
       sig 去重（取整变化才写 DOM）。v158.46c（老板「不要占据用户的心智」）：
       **高度变化时显示，静止 3 秒自动淡出** —— 实时在需要时给，静止不占屏 */
    try {
      if (GAME.ui && GAME.ui.renderAltHud) {
        var _ag46 = M._rAlt != null ? M._rAlt : (camO.dist - R);
        /* v159.1：飞行态读**机体**，不读相机 —— 相机在机尾 26m 处，
           两个数字会差 26m，屏幕右下和飞行仪表对不上就容易读成"读数坏了"。
           口径（离地 / 距球心）由 js/atmo.js 的 altReadout 单点决定。 */
        if (M._onShipNow && M._onShipNow() && M._fly && _flyVec(M._fly.pos).length() > 0) {
          if (M._fly.agl != null && isFinite(M._fly.agl)) _ag46 = M._fly.agl;
        }
        var _sig46 = Math.round(Math.max(0, _ag46));
        var _now46 = Date.now();
        /* v158.75：**刻度条常驻**（它是贴在上沿的"界面基底"，不是读数），
           右下数字仍按老板 v158.46c 的口径"静止 3 秒淡出"。 */
        if (GAME.ui.renderAltRuler) GAME.ui.renderAltRuler(_ag46);
        if (_sig46 !== (M._altHudSig || -1)) {
          M._altHudSig = _sig46;
          M._altLastChg = _now46;
          GAME.ui.renderAltHud(_ag46);
        } else if (M._altLastChg && (_now46 - M._altLastChg) > 3000) {
          M._altLastChg = 0;   /* 清标记防每帧重复触发淡出 */
          GAME.ui.renderAltHud(null);
        }
      }
    } catch (eAH) { }
    try { _dustTick(_epDt); } catch (eEP2) { if (!M._epErr2) { M._epErr2 = String(eEP2 && eEP2.message); } }
    try { _perfTick(_epDt); } catch (eEP3) { if (!M._epErr3) { M._epErr3 = String(eEP3 && eEP3.message); } }
    placeCamera();
    /* ============================================================
     * v158.69（老板「点位之间平滑过渡，自动吸附」）
     * ------------------------------------------------------------
     * 三套机位（地表 / 飞行 / 轨道）此前是**硬切**：下机那一帧相机从
     *   机尾 26m 直接跳到人物 5.5m，画面像被剪了一刀。
     * 这里做**位置级**过渡：模式一变，就从上一帧机位沿 smoothstep 走到
     *   新机位（CAM_TWEEN_T=0.32s）。朝向不插值 —— 它由 lookAt 每帧给出，
     *   位置平滑之后观感已经是"镜头跟过去"了。
     * 只做位置还有一个好处：不会在两个模式的 up/朝向逻辑之间打架。
     * ============================================================ */
    try { _camTweenTick(_epDt); } catch (eCT69) { if (!M._camTwErr) M._camTwErr = String(eCT69 && eCT69.message); }
    try { _surfEyeTick(); } catch (eSE69) { if (!M._seErr) M._seErr = String(eSE69 && eSE69.message); }
    try { M._camPrevQ = cam.quaternion.clone(); } catch (ePQ) { }   /* v159.1：视线缓动起点 */
    /* v158.80：天空穹跟着相机走（必须在 placeCamera + 机位过渡之后，用本帧最终机位） */
    try { _skyTexTick(); } catch (eSD1) { if (!M._sdErr) M._sdErr = String(eSD1 && eSD1.message); }
    /* v158.83：野怪游荡 + 摆位（每帧真入口；上一版错插到 preloadSteps，实机全在球心） */
    try { _mobTick(_epDt); } catch (eMB) { if (!M._mbErr) M._mbErr = String(eMB && eMB.message); }
    /* v158.84：极轴只在看整球时显示（近地会变成一根挡住天际线的光柱） */
    try {
      if (M._axisRoot) {
        var _agAxis = (M._fly && M._fly.agl != null) ? M._fly.agl : 9999;
        M._axisRoot.visible = _agAxis > (M.AXIS_MIN_AGL || 400);
      }
    } catch (eAx) { if (!M._axErr) M._axErr = String(eAx && eAx.message); }

    /* v158.44：人物屏占比固定缩放 —— 在 placeCamera 之后用本帧机位算距离 */
    try { _figScaleTick(); } catch (eFS1) { if (!M._fsErr1) { M._fsErr1 = String(eFS1 && eFS1.message); } }
    /* v158.93：近地大气雾参数（每帧一次，跟着本帧机位的高度走）——
       放在 placeCamera 之后，才是"这一帧真正看到的地平线距离"。 */
    try {
      var _hzAgl = (M._rAlt != null) ? M._rAlt : (camO.dist - R);
      if (M._fly && M._fly.active && M._fly.agl != null) _hzAgl = M._fly.agl;
      M.hazeTick(_hzAgl, _epDt);
    } catch (eHZ) { if (!M._hzErr) M._hzErr = String(eHZ && eHZ.message); }
    /* v158.88：星系星体的名称/距离备注框（内部 110ms 节流）。
       放在 placeCamera 之后（要用本帧最终相机做投影），且放在 _figScaleTick **之后**
       —— 它不参与相机/缩放链条，插在中间会把 §624② 的间距判据撑破。 */
    try { _sysLabelsTick(); } catch (eLB) { if (!M._lbErr) M._lbErr = String(eLB && eLB.message); }
    /* ============================================================
     * v158.62：**地面罗盘标尺**（老板「顶面设置一行标尺，做一个游标……
     *   游标显示飞行器现在位置」）
     * 只在"人在地面/已登机未起飞"时显示 —— 飞行态有专门的飞行 HUD，
     * 两条都挂会打架。
     * 80ms 节流：标尺是参照物，不需要 60fps；省下每帧 4 次 Vector3 分配。
     * ============================================================ */
    /* ============================================================
     * v158.63：**地面长按指引航向**的驱动器（老板「左键长按为飞行器指引
     *   飞行方向，记住，方向只能缓慢转动」）。
     * 只做三件事：① 候选满 GUIDE_HOLD_MS → 进入指引并停掉平移；
     *   ② 把当前指针下方的地面点换算成"从机体出发的方向"写进 parkWant；
     *   ③ 送出/收回提示条。真正的转向在 _tickFlight 的冻结分支里按
     *   FLY_PARK_RATE 慢慢转 —— 这里绝不直接改 head。
     * ============================================================ */
    try { _guideTick(); } catch (eGT) { if (!M._guideErr) M._guideErr = String(eGT && eGT.message); }
    try {
      var _nowC62 = Date.now();
      if (_nowC62 - (M._compassAt || 0) > 80) {
        M._compassAt = _nowC62;
        if (GAME.ui && GAME.ui.renderCompass) {
          var _f62 = M._fly;
          var _showC62 = !!(_f62 && _f62.pos && _f62.head
            && (!_f62.active || _f62.phase === 'boarded'));
          var _cs62 = _showC62 ? M.compassState() : null;
          if (_cs62) {
            _cs62.half = M.COMPASS_HALF;
            _cs62.onShip = (_f62.phase === 'boarded');
          }
          GAME.ui.renderCompass(_cs62);
        }
        /* v158.68（老板第 7 条）：太空区在**屏幕边缘**给一颗游移的星球图标 ——
           太空里没有地面参照物，只有"星球在哪一侧"能救回方位感。
           数据与罗盘同源（compassState 的位置差 P−C），不另算一套。 */
        if (GAME.ui && GAME.ui.renderPlanetMark) {
          var _fpm = M._fly;
          var _pmOn = !!(_fpm && _fpm.active && _fpm.phase === 'cruise'
            && _fpm.zone === 'space' && !M._surf);
          GAME.ui.renderPlanetMark(_pmOn ? M.compassState() : null);
        }
      }
    } catch (eC62) { if (!M._compassErr) M._compassErr = String(eC62 && eC62.message); }
    /* v158.43 → v158.53（规则变更）：飞行 HUD 从"有速度才闪一下"改为
       飞行态**常驻仪表** —— 星球方位/横滚/海拔是参照系，静止时同样要看得见
       （老板：「完全没有一个坐标原点……玩家完全不知道自己在哪里」）。
       sig 去重要含方位/海拔/横滚，否则转头了速度没变 HUD 就不刷新。
       位置在 _figScaleTick 之后：纯 UI 呈现不抢相机当帧，同时守住
       §616②（edgePan→placeCamera <2000）与 §624②（placeCamera→figScale <600）。 */
    try {
      if (GAME.ui && GAME.ui.renderFlyHud) {
        /* v158.63：active 只表示"人在操纵"，落地停稳后立刻是 false ——
           但"已着陆 · 按 F 下机"这条读数必须还在（否则落完地一片空白）。
           判据统一走 _onShipNow()，与镜头/地表同源。 */
        var _flying = !!(_onShipNow() && !M._surf && M._fly && M._fly.pos && M._fly.head);
        var _fv0 = (M._fly && M._fly.v) || 0;
        var _nv = M._flyNav || null;
        /* v158.59：sig 里加 phase —— 着陆瞬间速度归 0、方位不变，旧 sig 不变
           就不刷新，HUD 永远停在"巡航"，看不到"已着陆 · 按 F 下机"。 */
        var _sigF = _flying
          ? [Math.round(Math.abs(_fv0)), Math.round(_nv ? _nv.bearing : 0),
             Math.round(_nv ? _nv.alt : 0), Math.round(_nv ? _nv.bank : 0),
             String(_nv ? _nv.phase : '')].join(':')
          : 'off';
        if (_sigF !== (M._flyHudSig || '')) {
          M._flyHudSig = _sigF;
          GAME.ui.renderFlyHud(_flying ? _fv0 : null, _nv);
        }
      }
    } catch (eFH) { }
    /* ============================================================
     * v158.72（老板「梳理并设置地图缩略图和仪表盘（建议放左上角）」）
     * ------------------------------------------------------------
     * 三种模式的数据都从**已有出口**取，不新算一套：
     *   · 自己在哪：walk → playerPose().dir；fly/space → fly.pos；
     *   · 朝向：相机前向投影到切平面（画面朝哪，地图上方就是哪）；
     *   · 重要地点：js/minimap.js 的 spots()（城/村社/营地，按归属分色）；
     *   · 太空：只要"星球 ↔ 飞船"，由 minimap 用球心距换算。
     * 调用带 try —— 小地图坏了也不许影响相机与操控（它是纯展示）。
     * ============================================================ */
    try {
      if (GAME.ui && GAME.ui.renderMinimap && GAME.minimap) {
        var _mmOpt = null, _mmSelf = null;
        var _flyMM = M._fly;
        var _flyOnMM = !!(_flyMM && _flyMM.active && _flyMM.pos && !M._surf);
        if (_flyOnMM) {
          var _fvMM = _flyVec(_flyMM.pos), _flMM = _fvMM.length() || 1;
          _mmSelf = [_fvMM.x / _flMM, _fvMM.y / _flMM, _fvMM.z / _flMM];
          _mmOpt = {
            mode: (_flyMM.zone === 'space') ? 'space' : 'fly',
            speed: Math.abs(_flyMM.v || 0), alt: _flyMM.agl || 0, range: _flMM
          };
        } else if (M.PLAYER_AVATAR) {
          var _ppMM = M.playerPose();
          if (_ppMM && _ppMM.dir && _ppMM.dir.length === 3) {
            var _plMM = Math.sqrt(_ppMM.dir[0] * _ppMM.dir[0] + _ppMM.dir[1] * _ppMM.dir[1]
              + _ppMM.dir[2] * _ppMM.dir[2]) || 1;
            _mmSelf = [_ppMM.dir[0] / _plMM, _ppMM.dir[1] / _plMM, _ppMM.dir[2] / _plMM];
            _mmOpt = { mode: 'walk', speed: Math.abs(M._spd || 0), alt: 0 };
            /* 步行时把停着的飞行器画进去（"我的船在哪"是最常找的东西） */
            if (_flyMM && _flyMM.pos) {
              var _svMM = _flyVec(_flyMM.pos), _slMM = _svMM.length() || 1;
              _mmOpt.otherDir = [_svMM.x / _slMM, _svMM.y / _slMM, _svMM.z / _slMM];
              _mmOpt.otherKind = 'ship'; _mmOpt.otherLabel = '飞行器';
            }
          }
        }
        if (_mmSelf && _mmOpt) {
          /* 朝向 = 相机前向投影到 self 的切平面 */
          var _fwMM = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
          var _upMM = new THREE.Vector3(_mmSelf[0], _mmSelf[1], _mmSelf[2]);
          _fwMM.addScaledVector(_upMM, -_fwMM.dot(_upMM));
          var _hdMM = 0;
          if (_fwMM.lengthSq() > 1e-8) {
            _fwMM.normalize();
            var _bMM = GAME.minimap.basisOf(_mmSelf);
            _hdMM = Math.atan2(
              _fwMM.x * _bMM.east[0] + _fwMM.y * _bMM.east[1] + _fwMM.z * _bMM.east[2],
              _fwMM.x * _bMM.north[0] + _fwMM.y * _bMM.north[1] + _fwMM.z * _bMM.north[2]
            ) * 180 / Math.PI;
          }
          _mmOpt.R = R; _mmOpt.M = M;
          _mmOpt.selfDir = _mmSelf; _mmOpt.heading = _hdMM;
          M._mmData = GAME.minimap.build(_mmOpt);
          GAME.ui.renderMinimap(M._mmData);
        } else {
          GAME.ui.renderMinimap(null);
        }
      }
    } catch (eMM) { if (!M._mmErr) M._mmErr = String(eMM && eMM.message); }
    /* ============================================================
     * v158.63（老板「近地面时界面左上角提示『按 R 键进入着陆程序』」）
     * ------------------------------------------------------------
     * 只在"人在开、在巡航、离地低于 FLY_LAND_HINT_ALT"时出 —— 起飞/降落
     * 程序进行中、已着陆、开机外都不出（那时提示是噪声）。
     * sig 去重：状态没变不碰 DOM。
     * ============================================================ */
    try {
      if (GAME.ui && GAME.ui.renderLandHint) {
        var _lh63 = !!(M._fly && M._fly.active && M._fly.phase === 'cruise'
          && !M._surf && M._fly.landHint);
        if (_lh63 !== !!M._landHintOn) {
          M._landHintOn = _lh63;
          GAME.ui.renderLandHint(_lh63);
        }
      }
    } catch (eLH63) { }
    /* v158.0（P0）：跟随态在 placeCamera **之后**覆盖相机，且只写 camO.dir
       （让地表 patch 跟着人走），绝不碰 quat/dist/lookPitch —— 退出跟随零跳变。 */
    if ((M.FOLLOW || M._surf) && M.PLAYER_AVATAR) {
      var _avNow = Date.now();
      var _avDt = Math.min(0.05, (_avNow - (M._avatarClock || _avNow)) / 1000) || 0.016;
      M._avatarClock = _avNow;
      try {
        /* v158.19：把 stepAvatar 的返回交给 followAvatar —— 摆腿要知道"这一帧到底走没走"。 */
        var _avOut = M.stepAvatar(_avDt, (GAME && GAME._keys) || null);
        /* v158.63：检视飞行器只服务"站着看" —— 迈步就退回人物机位，
           否则玩家会拖着镜头绕过整片地形走路，完全看不见自己在哪。 */
        if (M._surfInspect && _avOut && _avOut.moved) M._surfInspect = false;
        /* v158.22：把这一帧的"走没走 / 步长"留到 syncFigures **之后**再用 ——
           syncFigures 跨格会重建小人到格心，必须在它之后再摆回连续位姿。 */
        M._lastAvOut = _avOut; M._lastAvDt = _avDt;
        /* ============================================================
         * v158.72（老板「坡度太陡人物走不上去时弹出提示」）
         * ------------------------------------------------------------
         * 陡坡本来就挡住了（SLOPE_LIMIT，40° 上行 + 反向滑落），但**没有任何
         * 反馈** —— 玩家只看到"按着 W 却不动"，会以为键坏了。
         * blocked 只在按键那一帧为 1，松手就 0；所以这里记一个 1.4 秒的
         * 残影窗口（_slopeHintT），松手后提示还能留一会儿。
         * ============================================================ */
        if (_avOut && _avOut.blocked) M._slopeHintT = 1.4;
        else if (M._slopeHintT > 0) M._slopeHintT = Math.max(0, M._slopeHintT - _avDt);
        /* v158.22（老板「操控一小人走在地面上」）：**地表也走位姿** ——
           WASD 归 stepAvatar，镜头由 placeCamera 的 _surfAvatarCam 接管。
           followAvatar 是 v158.0 的贴脸第三人称，只服务街区自动落位，
           地表不能调它（那正是"像老年痴呆"的原因）。 */
        if (M.FOLLOW) M.followAvatar(_avDt, _avOut);
        var _pp = M.playerPose();
        if (_pp && Array.isArray(_pp.dir)) camO.dir = _pp.dir.slice();
        /* v158.1（P1）：走近提示挂在跟随态里，且只在目标变化时写 DOM ——
           每帧无脑 innerHTML 会把 rAF 吃掉一大截；sig 去重后跨格才刷一次。 */
        try {
          /* v158.2（P2）：街区态由 district HUD 接管，P1 的地面提示必须静默，
             否则两条 HUD 会叠在同一屏上（同一格既是城又是街道）。 */
          if (GAME.ui && GAME.ui.renderInteractHint
            && !(M.DISTRICT && GAME.district && GAME.district.active)
            && !(GAME.vehicle && GAME.vehicle.mounted)) {
            var _nh = M.nearestInteractable();
            var _nhSig = _nh ? (_nh.ci + ':' + _nh.kind + ':' + _nh.verb) : '';
            if (_nhSig !== M._interactHintSig) {
              M._interactHintSig = _nhSig;
              GAME.ui.renderInteractHint(_nh);
            }
          }
        } catch (eHint) { }
        /* v158.72：陡坡提示（1.4s 残影窗口，见上面 _slopeHintT 注释）。
           只在状态翻转时写一次 DOM。 */
        try {
          if (GAME.ui && GAME.ui.renderSlopeHint) {
            var _shOn = (M._slopeHintT || 0) > 0;
            if (_shOn !== M._slopeHintSig) {
              M._slopeHintSig = _shOn;
              GAME.ui.renderSlopeHint(_shOn);
            }
          }
        } catch (eSlope) { }
      } catch (eAv) { }
    }
    /* v158.20（老板「让人物真实走动起来」）：战略视角下点图 → 小人沿球面走过去（相机不动）。
       到了就把交互交回去（点哪走到哪、到了就看信息）—— 走过去与「场景可交互」同时成立。 */
    if (M._walkTo >= 0 && !M.FOLLOW) {
      var _wNow = Date.now();
      var _wDt = Math.min(0.05, (_wNow - (M._walkClock || _wNow)) / 1000) || 0.016;
      M._walkClock = _wNow;
      try {
        var _wr = M.stepWalkTo(_wDt);
        if (_wr && _wr.arrived) {
          /* v158.24：「走过去要做的事」（勘探/建厂提示）已在 `stepWalkTo` 的到达出口执行
             —— 那是到达的唯一出口，换个驱动（自动化/探针）也不会漏。
             这里只负责**开面板**：UI 不往下沉到位姿层。 */
          try { _openCellPanel(_wr.ci); } catch (eWC) { }
        }
      } catch (eWalk) { }
    }
    /* v158.18（老板「新手玩法」）：任务链常驻提示 —— 内部 sig 去重，
       只在步骤/视图变化时写 DOM（不每帧 innerHTML）。 */
    try { if (GAME.ui && GAME.ui.renderQuestHint) GAME.ui.renderQuestHint(); } catch (eQh) { }
    /* v158.2（P2 · 城市街区 L1）：在 P0/P1 之后覆盖相机 —— 只写 cam，
       绝不写 camO.dist / camO.quat / lookPitch，退出街区时上一帧的轨道相机逐位还原。 */
    if (M.DISTRICT && GAME.district && GAME.district.active) {
      try {
        GAME.district.tick();
        GAME.district.camera();
      } catch (eDist) { }
      /* v158.17：街区态**整组收起球面小人**。街区的相机已经切到城格局部空间，
         球面小人却按 p.dir 摆在格心球面上 —— 实机表现是"画面里有个一模一样的人
         站在 9 米外的空地上，但那不是我"（v158.16 玩家视角走查 figVsMe=9.45）。
         街区里"我自己"改由 district.js 画在街区 root 上（buildAvatar），同一本账。 */
      if (figRoot) figRoot.visible = false;
    } else {
      if (M._districtWasActive && GAME.district && GAME.district.resetCam) {
        GAME.district.resetCam();
        M._districtWasActive = false;
      }
      /* ============================================================
       * v158.74（老板第 1 条「登机后地面上还有个人」/ 第 14 条「观察别的星球时
       *   人物与飞行器不该出现在那颗星球上」）
       * ------------------------------------------------------------
       * 旧代码只判街区态 —— 于是登机起飞后，球面上仍留着上机那一刻的小人，
       * 玩家回头看自己"分身"站在原地（v15873 实机就能看到）。
       * 现在三条一起判，任一成立就收起整组：
       *   ① 街区态（街区有自己的人物模型）；
       *   ② 人在机上（boarded/takeoff/cruise/landing，见 M.inVehicle）；
       *   ③ 地图看的是**别人家星球**（观察模式，黑科技望远镜）。
       * ============================================================ */
      M._figHideReason = M.inVehicle() ? 'vehicle'
        : (M._observeOther() ? 'observe' : '');
      if (figRoot) figRoot.visible = !M._figHideReason;
    }
    if (M.DISTRICT && GAME.district && GAME.district.active) M._districtWasActive = true;
    /* v158.6（P5-b 任务链）：观察器 tick —— 轮询 P0~P4 状态、达标推进，
       不拦截输入、不写位姿；每帧一次、异常隔离。 */
    if (GAME.questline && GAME.questline.tick) {
      try { GAME.questline.tick(); } catch (eQ) { }
    }
    /* v158.74（第 3 条）：世界元素（任务点）—— 走近即领 + 3D 光柱。
       与 questline 同一个位置：观察器，不拦输入、不改位姿。 */
    if (GAME.worldmark) {
      try { GAME.worldmark.build(false); GAME.worldmark.tick(); } catch (eWM) { }
    }
    /* v157.15：整平拖刷的**节流重建**。
       整层重建 ~180ms，拖拽时每格重建会把手感拖死 → 150ms 一次；
       松手由 M.terraceFlush() 立刻补一帧，保证最终画面与数据一致。
       位置必须在 _tickSurfFade 之前：新材质还没设 alpha，交给下面统一推。 */
    if (M._terraceDirty && M._surf) {
      var _tn15 = Date.now();
      if (_tn15 - (M._terraceAt || 0) > 150) {
        M._terraceAt = _tn15; M._terraceDirty = false;
        try {
          var _rb0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : 0;
          rebuildSurf(camO.dir || [0, 1, 0]);
          if (_rb0) {
            M._perf.rebuildMs = +((performance.now() - _rb0)).toFixed(1);
            M._perf.rebuildN = (M._perf.rebuildN || 0) + 1;
          }
        } catch (eT15) { }
      }
    }
    /* v157r：地表层"由虚转实"。必须放在 placeCamera 之后 ——
       它要用 placeCamera 算出的 _agl 决定目标透明度。 */
    try { _tickSurfFade(); } catch (eFade) { }
    /* ============================================================
     * v157：地表层**跟着人走** —— 走超过半格才重锚，不是每帧重建。
     * 半格阈值 = 2.6 米：低于这个距离，脚下这片的几何几乎没变，
     * 重建只是白花 CPU（实测单次 rebuild ≈ 数十毫秒）。
     * ============================================================ */
    if (M._surf) {
      try {
        if (!SR) { rebuildSurf(camO.dir); }
        else if (M._surfCamAnchor && isFinite(M._surfCamAnchor.x)) {
          /* v158.49：重锚判据改跟**镜头锚点**（不是 camO.dir —— 它已不再每帧
             对齐玩家）：锚点走远 1.5 格就重建，地表层跟着落点/玩家走。 */
          var _aN49 = M._surfCamAnchor.clone().normalize();
          var _sdd = _aN49.x * SR.dir[0] + _aN49.y * SR.dir[1] + _aN49.z * SR.dir[2];
          /* v158.34（老板「画面太卡」）：半格（2.6 米）就整层重建，实测一次 29ms
             —— 4.5 m/s 走路时每 0.58 秒掉 2 帧，就是"一顿一顿"的来源。
             先放到 1.5 格（7.9 米）：4.5 m/s 时 1.7 秒才重建一次；
             窗口 40 米，走完 7.9 米边缘还剩 32 米余量，不会露边。 */
          var _halfCell = (5.25 / R) * 1.5;              /* 1.5 格的球心角（≈7.9 米） */
          /* v157.24：**平移时给重建加节流**。走路是每 2.6 米一次，频率很低；
             但按住左键拖拽可以一秒推十几米，按"半格"触发就是每 5 帧一次 47ms 重建
             —— 那正是"拖起来一顿一顿"的来源。拖拽期间最多 150ms 一次，
             松手再补一帧对齐（见 mouseup）。 */
          if (_sdd < Math.cos(_halfCell)) {
            var _nowR = Date.now();
            if (!M._panDrag || _nowR - (M._surfRebuildAt || 0) > 150) {
              M._surfRebuildAt = _nowR;
              rebuildSurf([_aN49.x, _aN49.y, _aN49.z]);
            }
          }
        }
      } catch (eSurf) { }
    }
    /* 地块数**固定**（老板）：不再随缩放切换级别 —— 恒定 TILE_SUB（= 40962 块）。*/
    /* 城市/据点增减/迁移（占领/迁址/放弃）→ 重建标记。v90.62（老板「移动后新城2 无色块/名称」）：
       旧判据只数**城市条数** —— 迁址时条数不变 → 标记不重建 → 旧色块/名称留在原地。
       改：把各城的 **id + 坐标** 拼进版本号，任一城移动即触发重建（色块与连线随城走）。 */
    var _mkVer = M._mkVerOf();
    if (_mkVer !== M._mkVer) { M._mkVer = _mkVer; buildMarkers(); buildTowns(); }
    /* v158.73：资源建筑实体（只在地表画；sig 变了才重建，400ms 节流） */
    try {
      if (M._surf) {
        var _nowP = Date.now();
        if (_nowP - (M._plantAt || 0) > 400) { M._plantAt = _nowP; buildPlants(false); }
      } else if (plantRoot) {
        scene.remove(plantRoot); disposeTree(plantRoot); plantRoot = null; _plantSig = '';
      }
    } catch (eP3) { }
    /* v153：地表上的 3D 小人（君主 / 当前城 / 指认格）—— 每帧同步，换格只挪不重建 */
    try { syncFigures(); } catch (eFig) { if (typeof console !== 'undefined' && console.warn) console.warn('[figures]', eFig && eFig.message); }
    /* ============================================================
     * v158.22（老板「操控一小人走在地面上」）
     * ------------------------------------------------------------
     * 地表跟随相机只管镜头；小人模型必须**每帧摆到连续位姿**，
     * 否则只在跨格时被 syncFigures 重建到格心 —— 近看是一格一跳（5.25 米）。
     * 放在 syncFigures 之后：重建与摆位谁先谁后，最后写的必须是连续位姿。
     * ============================================================ */
    if (M._surf && M.SURF_AVATAR !== false) {
      try { M.syncAvatarFigure(M._lastAvDt || 0.016, M._lastAvOut || null); } catch (eSync22) { }
    }
    /* v91.05（老板）：己方**据点/野地插旗** —— 归属随占/放/迁变，同款"坐标拼版本号"触发重建。 */
    var _flVer = M._flVerOf();
    if (_flVer !== M._flVer) { M._flVer = _flVer; buildFlags(); }
    /* v91.12（老板 16）：**出征弧形箭头** —— 在途行军增减/改向即重建（id+起止坐标拼版本号）。 */
    var _arVer = M._arVerOf();
    if (_arVer !== M._arVer) { M._arVer = _arVer; buildMarchArrows(); }
    /* v92.240k：地块放置物 —— 数据层 bump 一次就全量重摆（放置/拆除/旋转都走这条）。 */
    var _plV = (GAME.place && GAME.place.ver) ? GAME.place.ver() : 0;
    if (_plV !== _plVer) { _plVer = _plV; buildPlacements(); }
    /* v92.241：陨石带 —— 行星参数/种子变了才重建；石块每帧按开普勒相位走动。
       ⚠️ 整段 try/catch：这是**每帧**路径，陨石带只是装饰，绝不能让它把渲染循环带死
       （首版就因为一个未声明变量抛 ReferenceError，整个画面只剩 CSS 底色）。 */
    try {
      if (M.beltVer) {
        var _bV = M.beltVer();
        if (_bV !== _beltVer) { _beltVer = _bV; buildBelt(); }
        else if (_beltRocks) beltUpdate(Date.now());
        /* v157c：陨石带是**站在星球外面**才看得见的东西。落地后它就成了
           天空里一串黑点（重建那次还会把 visible 重置回 true），所以每帧压一遍。 */
        if (beltRoot) beltRoot.visible = !M._surf;
      }
    } catch (eBelt) { _beltRocks = null; }
    /* 手上已经没东西了（切页/收工/放置完成）→ 幽灵必须跟着消失，
       否则会有一件半透明的物件永远卡在场景里。 */
    if (plGhost && !(GAME.ui && GAME.ui._placeItem)) { M.clearGhost(); M._ghostCi = -1; M._ghostIJ = null; }
    /* 同 v93.4：球面 depthWrite=false（透明排序需要），背面的物体会透到前半球 ——
       每帧按相机方向裁一次（阈值 0.05：边缘掠射角下别突然闪掉）。 */
    if (plRoot && plRoot.children.length) {
      var _cp2 = cam.position, _cl2 = Math.hypot(_cp2.x, _cp2.y, _cp2.z) || 1;
      var _nx2 = _cp2.x / _cl2, _ny2 = _cp2.y / _cl2, _nz2 = _cp2.z / _cl2;
      for (var _pi = 0; _pi < plRoot.children.length; _pi++) {
        var _po = plRoot.children[_pi], _pp2 = _po.position;
        var _pl2 = Math.hypot(_pp2.x, _pp2.y, _pp2.z) || 1;
        _po.visible = ((_pp2.x / _pl2) * _nx2 + (_pp2.y / _pl2) * _ny2 + (_pp2.z / _pl2) * _nz2) > 0.05;
      }
    }
    /* ============================================================
     * v152（老板：「地块不再高出地表，而是全部贴近地形 —— 圆形放射出来的六边形，
     * 在地表上切出的边」）
     * ------------------------------------------------------------
     * 改前：线框**越近越透明**（远处才看得见网格，贴近地面时网格完全消失）——
     * 那正好和"地表上切出来的六边形"相反：玩家站的那一格反而看不见边界。
     * 现在：**近处保留一条细边**（0.18 不透明度），远处才加倍；任何距离都看得见格子。
     * ============================================================ */
    /* ============================================================
     * v157.x（老板：「是否需要在高空模糊地面细节，近地时加载」）
     * ------------------------------------------------------------
     * 根因不是"没模糊"，而是**反了**：v152 让线框越远越明显（0.10→0.44 后恒定），
     * 而 40962 格在轨道高度每格只占 ~0.4 屏幕像素
     * （1200px 视口 · 42° fov · d=15000 时球半径只有 19px）。
     * 4 万个亚像素三角形叠在一起 = 一片灰雾 + 摩尔纹抖动，
     * 这就是"高空模糊"的真实来源，不是纹理精度不够。
     *
     * 正确做法（行业标准 grid fade）：**按每格屏幕像素决定画不画**。
     * 人眼在高空本来分辨不出 1 格，画出来只是噪声；看不见就不进渲染队列。
     * 真正该在高空保留的是区域边界/城市点（另有单独图层，不受此影响）。
     * ============================================================ */
    if (M._shellMat) {
      /* ============================================================
       * v157p（老板：「目前高空还是以六边形分解，是不是统一四边形？」）
       * ------------------------------------------------------------
       * 先把事实摆清楚：高空那层六边形**不是色块**，是 `tiles` 线框
       * （40962 格 → 245760 段）。它承载的是领地/迷雾/区划的视觉参照。
       *
       * 老板觉得"碎"，直接原因是这条曲线**方向反了**：
       * v152 为了让远处的细线看得见，把透明度做成"越远越明显"（0.10 → 0.44），
       * 于是恰好在他那个高度给出 ~0.30 —— 满屏蜂巢。
       * 但按尺度逻辑，格子是**战术层**的语言：拉远时该退场，不是该加强
       * （戴森球计划拉远后同样只剩色块，看不到格）。
       *
       * 改成"越远越淡"：1.30R 时 0.46（贴着星球看，格子清清楚楚）
       * → 2.05R 时 0.06（看整颗球，几乎只剩地形与区划边界）。
       * ⚠️ 下方 _pxCell 的亚像素 LOD 保留不动 —— 那是"1px 以下根本不画"，
       *    与这里的方向性是两个独立机制。
       * ============================================================ */
      /* v157.56：M.TILE_LINES 默认 false = 太空六边形线框彻底隐藏（老板「线条太杂，不要边线」）。
         区划边界是独立图层（见 v157p 注释），隐藏 tiles 不影响它。置 true 才走下方渐显逻辑。 */
      if (!M.TILE_LINES) {
        if (M._shellMat) M._shellMat.opacity = 0.0;
        if (tiles) tiles.visible = false;
        M._cellPx = 0; M._cellLod = 0;
      } else {
      var near = R * 1.30, far = R * 2.05;
      var o = 0.16 - 0.14 * Math.min(1, Math.max(0, (camO.dist - near) / (far - near)));   /* v157.56：太空六边形极淡，max 0.16 → 远 0.02 */
      if (M._surf) {
        /* v157：地表模式下地块由地表层（surfPlate）实体化呈现。
           40962 格的粗线框必须退场 —— 两套网格同时出现就是重影。 */
        M._shellMat.opacity = 0.0;
        if (tiles) tiles.visible = false;
      } else {
        var _pxCell = M.cellPxAt(camO.dist, ch);
        /* 0.9px 以下完全看不见 → 隐藏；3px 以上完整保留；中间 smoothstep 过渡 */
        var _lk = Math.min(1, Math.max(0, (_pxCell - 0.9) / (3.0 - 0.9)));
        _lk = _lk * _lk * (3 - 2 * _lk);
        var _oFin = o * _lk;
        M._shellMat.opacity = _oFin;
        if (tiles) tiles.visible = _oFin > 0.012;    /* 亚阈值直接跳过，不占 drawcall */
        M._cellPx = _pxCell;
        M._cellLod = _lk;
      }
      }
    }
    /* ============================================================
     * v93.4：**球背面的标记不要透出来**
     * ------------------------------------------------------------
     * 球面材质的 depthWrite 是 false（透明排序需要），代价是：
     * 球**背面**的标记不会被遮挡，会穿过球体显示在前半球上。
     * 表现就是截图里"整片海面上都是村子"—— 数据层其实一处都没错
     * （实机统计：村社 163 / 营地 93 / 遗迹 58，水上 0 处）。
     *
     * 所以这里每帧按相机方向裁一次：法线朝背后的整组隐藏。
     * 阈值 0.05 而不是 0 —— 球体边缘那一圈在掠射角下会突然闪掉。
     * ============================================================ */
    if (M._flags && M._flags.children.length) {
      var _cp = cam.position, _cl = Math.hypot(_cp.x, _cp.y, _cp.z) || 1;
      var _nx = _cp.x / _cl, _ny = _cp.y / _cl, _nz = _cp.z / _cl;
      for (var _fi = 0; _fi < M._flags.children.length; _fi++) {
        var _fo = M._flags.children[_fi], _fp = _fo.position;
        var _fl2 = Math.hypot(_fp.x, _fp.y, _fp.z) || 1;
        _fo.visible = ((_fp.x * _nx + _fp.y * _ny + _fp.z * _nz) / _fl2) > 0.05;
      }
    }
    scaleLabels();   /* v90.57：名称标签**钉死屏幕尺寸**（不随缩放变大小），每帧归一 */
    /* v90.71（老板 7）：定位光束远端发光点**红光脉动闪烁**（每帧按世界时间调制大小/透明度）。*/
    if (M._beamPos) {
      var ph = (Date.now() % 900) / 900;                       /* 0~1 周期 0.9s */
      var k = 0.5 + 0.5 * Math.sin(ph * Math.PI * 2);          /* 0~1 脉动 */
      var base = Math.max(5, camO.dist * 0.02);
      M._beamPos.scale.set(base * (0.6 + 0.7 * k), base * (0.6 + 0.7 * k), 1);
      if (M._beamPos.material) M._beamPos.material.opacity = 0.4 + 0.6 * k;
    }
    /* v137：云层时间推进（秒）—— 所有云材质共用一个时钟，避免各层漂移不同步 */
    /* v153：海面波浪时间推进（与云共用同一种每帧时钟） */
    if (M._waterMat && M._waterMat.uniforms && M._waterMat.uniforms.uTime) {
      M._waterMat.uniforms.uTime.value = (Date.now() % 3600000) / 1000;
      /* v156.22（老板：「海波太规整太明显」）：**振幅随镜头距离衰减**。
         物理上本来就该这样：离得越远，小浪在屏幕上的投影越小，看不清；
         观感上也能避免"从轨道看整片海都在抽动"的假。
         0.45 的下限保留一点起伏，不至于回到"海面毫无波澜"（v155d 的老问题）。 */
      if (M._waterMat.uniforms.uFar) {
        var _wf = Math.max(0, Math.min(1, (camO.dist - R * 1.0) / (R * 2.2)));
        M._waterMat.uniforms.uFar.value = 1.0 - 0.55 * _wf;   /* 1.0（贴近）→ 0.45（轨道） */
      }
      /* v155g（性能）：水面只在"看得到海"的距离上渲染。贴地 1 格时它全在视野外，
         仍会被光栅化 + 跑重着色器（实测每帧多 ~150ms）。 */
      if (water) {
        /* v158.76：两个条件一起判 —— 没有水的表面永远不显示水面（否则荒漠球低洼处
           会糊上一层蓝）；有水时仍按老口径"近看才画"（远处水层会与地壳打架）。 */
        water.visible = !!(M.surfDef() || {}).water && (camO.dist > R * 0.55);
        /* v155i：**不再按距离换几何**（那会让远/近两个世界不一样）。
           只在"完全看不到海"的极近视角下隐藏。 */
      }
    }
    if (M._skyMat && M._skyMat.uniforms && M._skyMat.uniforms.uTime) {
      M._skyMat.uniforms.uTime.value = (Date.now() % 3600000) / 1000;
      /* ============================================================
       * v157.73（老板「如何做到拉近距离时穿越云层的感觉」）
       * ------------------------------------------------------------
       * 旧口径（v155f）：`uFade = (dist − R*1.15) / (R*0.55)` —— 离地 45 米就开始淡，
       *   而云壳在 R+ATM_H(55)：**相机还没碰到云，云先没了**，穿过去当然毫无感觉。
       * 新口径拆成两件正交的事，别再混：
       *   ① `uFade` —— 只负责「别糊地面」：离地 ≥ 0.55×hC(≈30m) 全显示，
       *      30 → 5 米之间线性收到 0（贴地时云在头顶 50 米、正俯视看不到，省性能）；
       *   ② `uIn`   —— 只负责「在云里」：以 |离地 − hC| / (0.35×hC) 的**钟形**，
       *      跨层 ±19 米内从 1 掉到 0，同时驱动云片浓度与背景压白。
       * 两者正交：100 米看云海（fade=1 / in=0）、55 米穿层（fade=1 / in=1）、
       * 贴地 2 米（fade≈0 / in=0）。
       * ============================================================ */
      var _hC = atmH();
      var _agl = camO.dist - R;
      var _fade = Math.max(0, Math.min(1, (_agl - _hC * 0.09) / (_hC * 0.46)));
      var _k = (_agl - _hC) / _hC;
      var _in = Math.max(0, 1 - Math.abs(_k) / 0.35);
      M._skyMat.uniforms.uFade.value = _fade;
      if (M._skyMat.uniforms.uIn) M._skyMat.uniforms.uIn.value = _in;
      /* v157.84：近景云纹抑制 —— agl 120→380 米线性 0→1。
         120 米以下只剩 8% 均匀底雾（没有成团云影压在海面上），380 米以上看整球满云。 */
      if (M._skyMat.uniforms.uClean) {
        M._skyMat.uniforms.uClean.value = Math.max(0, Math.min(1, (_agl - 120) / 260));
      }
      if (M._sky) M._sky.visible = _fade > 0.02;
      /* ============================================================
       * v157.84（老板「还有色斑」· 附截图：海面一片雾状白斑）
       * ------------------------------------------------------------
       * 病根：云雾层是**按"离云层多近"持续显示**的 ——
       *     _in = 1 − |agl − hC| / (0.35·hC)     （hC = atmH ≈ 55 米）
       *   于是 **agl 在 36~74 米之间时 _in > 0，而 55 米处 _in = 1**；
       *   2D 层拿它当不透明度铺 26 团圆白斑（0.82 峰值），云片再叠 0.31。
       *   实测（`.workbuddy/tools/show/probe_v15784_veil.js`）：
       *     agl 130 → veil 0 ｜ 74 → 0.013 ｜ **55 → 1.000（整屏白斑）** ｜ 45 → 0.481 ｜ 30 → 0
       *   而 55 米正是"拉近看地图"最常用的高度 —— 玩家一停在那儿，海面就永远糊一层
       *   雾状斑块，看起来就是「还有色斑」。截图实测与老板那张完全同型。
       *
       * 正解：**穿云是"事件"，不是"状态"**。
       *   · `_inBurst` —— 只有**跨过云层高度那一下**（side 翻转）触发，0.9 秒二次衰减；
       *     这才是"穿过云层"的语义：云扫过去，然后放开。停住不糊。
       *   · `_inHaze` —— 真停在云层高度（±5 米）时给 **8% 均匀薄白**（无斑块纹理），
       *     保留"在云里"的一点体感，但它是均匀的"雾"，不是一块块的"脏"。
       *   · 瞬移（切城/读档，单帧 |Δagl| > 400 米）不算穿越，不触发白幕。
       * ⚠️ 与 v157.74「滚轮只管高度、不要自动转相机方向」不冲突：本段只改**雾的浓度**，
       *    一个角度都不动。
       * ============================================================ */
      var _dAgl = (_agl - (M._veilAglLast == null ? _agl : M._veilAglLast));
      M._veilAglLast = _agl;
      /* 滞回 ±2 米：相机停在云层高度时 agl 会在 hC 上下微抖（阻尼收敛），
         没有滞回就会每抖一次触发一轮白幕 —— 那等于把"色斑"换个方式又请回来。 */
      if (M._veilSide == null) {
        M._veilSide = (_agl >= _hC) ? 1 : -1;              /* 首帧只记基准，不触发 */
      } else if (Math.abs(_dAgl) > 400) {
        M._veilSide = (_agl >= _hC) ? 1 : -1; M._veilAt = 0;   /* 瞬移跨层：不铺白幕 */
      } else {
        var _cross = (M._veilSide === 1 && _agl < _hC - 2)
          || (M._veilSide === -1 && _agl > _hC + 2);
        if (_cross) { M._veilSide = -M._veilSide; M._veilAt = Date.now(); }
      }
      var _age = M._veilAt ? (Date.now() - M._veilAt) : 1e9;
      var _x = _age < 900 ? (1 - _age / 900) : 0;
      var _burst = _x * _x;                               /* 二次衰减：起手浓、尾段快散 */
      /* ⚠️ 峰值**不能**再乘 `_in`：`_in` 是"离云层多近"，跨层那一刻 agl 已经掉到
         hC−20 附近（钟形窗口 ±19 米的边缘），乘上去就恒等于 0 ——
         实测第一版就是这么把"穿云感"一起修没的（滚轮全程 veil=0.000）。
         穿越是事件：事件本身给浓度，衰减交给 `_burst`。 */
      M._cloudVeil = 0.62 * _burst;                       /* 2D 云斑：只在穿越用 */
      M._cloudHaze = (Math.abs(_agl - _hC) < 5)
        ? (1 - Math.abs(_agl - _hC) / 5) * 0.08 : 0;      /* 停在云里：均匀薄白 */

      /* 云片：**只有跨层那几秒才亮**（乘 _inBurst）—— 总览时完全收掉，
         否则 44 片半透明云会在球面上糊一层薄雾，把刚修好的地形色又压灰。
         v157.84：由 `_in`（接近度，会长时间 >0）改为 `_in`×穿越衰减 —— 停住不亮。 */
      if (M._puffs) {
        var _pOp = _fade * _burst * 0.62;
        M._puffs.visible = _pOp > 0.01;
        if (M._puffs.visible) {
          var _ph0 = Date.now() / 9000;
          var _kids = M._puffs.children;
          for (var _pi = 0; _pi < _kids.length; _pi++) {
            /* 每片相位错开：穿层时是"一片片掠过"，不是整屏同时亮 */
            var _ph = 0.72 + 0.28 * Math.sin(_ph0 + _pi * 0.7);
            _kids[_pi].material.opacity = Math.min(0.9, _pOp * _ph);
          }
        }
      }

      /* 穿云浓度交给 **2D 合成层**去画（见下方 render 之后的云雾段）。
         ⚠️ 这里原本想改 `scene.background` 压白，**实测无效**：轨道相机始终朝球心
            俯视，3D 几何铺满整屏，background 一个像素都露不出来 —— agl=55 的实机截图
            是放大的地表纹理，一点云感都没有。2D 层与视角无关，才是「糊一屏」的正确出口。
         ⛔ v157.84：这里原有 `M._cloudVeil = _in;` —— **删掉**。它把"离云层多近"
            直接当浓度写回，会覆盖上面算好的"穿越事件"值，等于没改（实测 agl 停在 55
            仍是 1.000）。浓度唯一来源在 `_inBurst` / `_inHaze` 两行。 */
    }
    R3.render(scene, cam);
    var ctx = target2d.getContext('2d');
    /* v158.93：超采样降采样 —— 必须显式开高质量平滑，否则浏览器用最近邻/低阶
       双线性把 2× 缓冲缩回去，台阶只是变细、并没有消失。 */
    try { ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; } catch (eSM) { }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cw, ch);
    ctx.drawImage(wcv, 0, 0, cw, ch);
    /* ============================================================
     * v157.73（老板「如何做到拉近距离时穿越云层的感觉」）
     * ------------------------------------------------------------
     * 穿云雾：相机跨过云层高度（R + ATM_H）前后 ±0.35×ATM_H 内，
     * 在 **2D 合成层**铺一层缓慢漂移的云斑，把画面短暂糊住再放开。
     *
     * 为什么必须画在这一层（而不是 3D）：
     *   · 轨道相机**始终朝球心俯视**，3D 几何铺满整屏 → `scene.background` 露不出来；
     *   · 球壳在**壳面上必然透明**（`edge` 归零，v156.34 为修自转闪烁定的）→ 穿层那刻没云；
     *   · 2D 层与视角无关，是唯一能「糊一屏」的出口，成本只是几次 Canvas 填充。
     * 观感设计：固定种子生成 42 团柔和云斑（四向复制保证平铺无缝），
     *   两张不同速度的偏移让云「从画面掠过」，而不是一张静止的白幕。
     * ============================================================ */
    /* v157.84：「停在云里」= 均匀薄白（8% 上限，无斑块纹理）。
       与下方的云斑（穿越用）刻意分开：均匀的雾不会读成"脏斑"，
       而一团团的圆斑铺满屏一定会。 */
    if (M._cloudHaze > 0.004) {
      ctx.save();
      ctx.fillStyle = 'rgba(226,233,242,' + M._cloudHaze.toFixed(3) + ')';
      ctx.fillRect(0, 0, cw, ch);
      ctx.restore();
    }
    if (M._cloudVeil > 0.012) {
      try {
        if (!M._veilTex) {
          var VS = 512, vc = document.createElement('canvas');
          vc.width = vc.height = VS;
          var vg = vc.getContext('2d');
          var vseed = 20261116;                   /* 固定种子：截图可复现，不用 Math.random */
          var vrnd = function () { vseed = (vseed * 1664525 + 1013904223) >>> 0; return vseed / 4294967296; };
          /* v157.73 调参：42 团 × 半径 0.10~0.27 实测太碎，像"霉斑"而不是云团；
             改成 26 团 × 0.16~0.38（大团、少而柔），提白到 238,243,250。 */
          for (var vi = 0; vi < 26; vi++) {
            var vx = vrnd() * VS, vy = vrnd() * VS;
            var vrr = VS * (0.16 + vrnd() * 0.22);
            var vaa = 0.20 + vrnd() * 0.26;
            /* 3×3 复制：斑块跨贴图边界时两边都有，平铺才不出现硬缝 */
            for (var vdx = -1; vdx <= 1; vdx++) {
              for (var vdy = -1; vdy <= 1; vdy++) {
                var gv = vg.createRadialGradient(vx + vdx * VS, vy + vdy * VS, 0,
                  vx + vdx * VS, vy + vdy * VS, vrr);
                gv.addColorStop(0, 'rgba(238,243,250,' + vaa.toFixed(3) + ')');
                gv.addColorStop(1, 'rgba(238,243,250,0)');
                vg.fillStyle = gv;
                vg.beginPath();
                vg.arc(vx + vdx * VS, vy + vdy * VS, vrr, 0, Math.PI * 2);
                vg.fill();
              }
            }
          }
          M._veilTex = vc;
        }
        if (!M._veilPat) M._veilPat = ctx.createPattern(M._veilTex, 'repeat');
        var _va = Math.min(0.80, M._cloudVeil * 0.82);
        /* 第一层：原尺寸，慢漂移 */
        var _vox = (Date.now() / 52) % 512, _voy = (Date.now() / 78) % 512;
        ctx.save();
        ctx.globalAlpha = _va;
        ctx.translate(-_vox, -_voy);
        ctx.fillStyle = M._veilPat;
        ctx.fillRect(0, 0, cw + 512, ch + 512);
        ctx.restore();
        /* 第二层：0.62 倍缩放 + 反向漂移 —— 单层平铺在 1280 宽上会露出重复节奏，
           叠一层不同尺度就看不出来了（只在穿层的 1 秒内画，性能可忽略）。 */
        var _vox2 = (Date.now() / 34) % 512, _voy2 = (Date.now() / 61) % 512;
        ctx.save();
        ctx.globalAlpha = _va * 0.55;
        ctx.scale(0.62, 0.62);
        ctx.translate(-_vox2, -_voy2);
        ctx.fillStyle = M._veilPat;
        ctx.fillRect(0, 0, (cw + 512) / 0.62, (ch + 512) / 0.62);
        ctx.restore();
      } catch (eVeil) { /* 云雾失败不挡渲染 */ }
    }
    /* ============================================================
     * v158.74（老板第 4 条「起源星 种子XX / 行迹 3.5%…… 长久占据屏幕」）
     * ------------------------------------------------------------
     * 左下那两格常驻读数**整条退役**：
     *   · 「🪐 起源星 · 种子 61129」—— 种子是生成参数，玩家一辈子用不到；
     *     想知道"这是哪颗"，右上角星球下拉与星系总览都在，且那里能切。
     *   · 「🗺 行迹 0.1% · 视野 4 格 · 再 2.9% → 5 格」—— 行迹是 v92 的探索
     *     度读数，探明与否现在由地块线框表达；把百分比常驻在屏幕上，等于
     *     让玩家一直盯着一个自己无法直接操作的进度条。
     * 两格位置改放**相机坐标**（老板第 10 条）：以人物/飞行器为原点的
     * 东-北-天三轴偏移。这是操作时真的会看的量（"镜头现在离我多远、偏哪边"），
     * 而且随镜头实时变化，不是一块贴纸。
     * ============================================================ */
    try {
      var _co = M.cameraOffset();
      if (_co) {
        /* ============================================================
         * v158.86（老板「左下角这个相机坐标。取消这种复杂的坐标系显示，
         *   只显示相机人物或者飞行器的距离，即可」）
         * 东-北-天三轴是给调试看的，玩家只需要"镜头离我多远"。
         * ============================================================ */
        /* v158.90（老板「左下角这个相机。『距飞行器』这几个字根本没有必要。
           相机也不要说相机，相机叫做观察点。也不要那个臭图标」）：
           只留「观察点」和数字 —— 图标没有指示意义，只是显得做工粗糙。 */
        var _dist = Math.sqrt(_co.east * _co.east + _co.north * _co.north + _co.up * _co.up);
        var _ct = '观察点';
        var _cv2 = _dist.toFixed(1) + ' m';
        ctx.font = '12px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
        var _w2 = Math.max(ctx.measureText(_ct).width, ctx.measureText(_cv2).width);
        ctx.fillStyle = 'rgba(10,14,20,.72)';
        ctx.fillRect(14, ch - 52, _w2 + 20, 44);
        ctx.strokeStyle = 'rgba(143,180,214,.42)'; ctx.lineWidth = 1;
        ctx.strokeRect(14, ch - 52, _w2 + 20, 44);
        ctx.fillStyle = 'rgba(159,232,255,.85)'; ctx.fillText(_ct, 24, ch - 47);
        ctx.font = '13px monospace'; ctx.fillStyle = '#cfe9ff'; ctx.fillText(_cv2, 24, ch - 30);
      }
    } catch (eCo) { }
    /* 点击选中 → 画信息条（地块类型 + 等级）
       v158.74（老板第 4 条）：**读一次就该消失** —— 3.2 秒后自己收，
       而不是一直挂在左上角占着屏幕（旧行为是"直到点下一格"才换内容）。 */
    if (M._cell) {
      if (!M._cellAt) M._cellAt = Date.now();
      var _cellAge = Date.now() - M._cellAt;
    }
    if (M._cell && (Date.now() - (M._cellAt || Date.now())) < 3200) {
      var _kname = { wild: '野地', fort: '据点', npc: '名城', adm: '行政城', own: '己方城' }[M._cellKind] || '野地';
      /* v92：未探明格**连地形名与海拔都不给** —— 否则信息条就成了免费的探图工具。 */
      /* v92.5：这一格归哪家军阀 —— 与点击面板同一出口（faction.controlOf），
         不在这里另算一遍距离。未探明的格子不给（连地形都不给，更不会给归属）。 */
      var _facName = '';
      if (M._cellKind !== 'unknown' && GAME.faction && GAME.faction.controlOf) {
        var _fid = GAME.faction.controlOf(M._cell.ci != null ? M._cell.ci : -1);
        if (_fid) {
          var _fd = GAME.faction.defOf(_fid);
          var _isCore = GAME.faction.coreAt && GAME.faction.coreAt(M._cell.ci) === _fid;
          _facName = ((_fd && _fd.name) || _fid) + (_isCore ? ' 的核心（打下来它领地腰斩）' : ' 的地盘');
        }
      }
      /* v158.74（第 4 条）：「这一带地图上没有记载」这种**陈述句**不再常驻 ——
         换成一句能照做的话（派斥候 / 走近），并且 3.2 秒后自动消失。 */
      var txt = (M._cellKind === 'unknown')
        ? '🌫 未探明 · 派斥候或走近可探明'
        : ('【' + _kname + '】' + M._cell.name + ' · 等级 ' + M._cell.level
          + ' · 球系坐标 ' + (GAME.map.coordText ? GAME.map.coordText(M._cell.x, M._cell.y) : (Math.round(M._cell.lon) + '°E ' + Math.round(M._cell.lat) + '°'))
          + (_facName ? ('　⚔ ' + _facName) : ''));
      /* v90.66（老板）：字号缩到与底部导航栏一致（原 bold 20px 偏大）。
         v158.75：整条下移到 y=34 —— 顶上 0~26px 现在是**贴边刻度尺**的地盘，
         信息条压在它下面会叠字（实机图抓到）。 */
      ctx.font = '13px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      var tw = ctx.measureText(txt).width;
      ctx.fillStyle = 'rgba(10,14,20,.78)'; ctx.fillRect(14, 34, tw + 22, 28);
      ctx.strokeStyle = 'rgba(200,230,255,.7)'; ctx.lineWidth = 1.5; ctx.strokeRect(14, 34, tw + 22, 28);
      ctx.fillStyle = '#eaf4ff'; ctx.fillText(txt, 25, 42);
    }
    /* v90.81：自转驱动器 —— 地图页静止 10s 后**每 33ms 步进 + 重绘**（setInterval，稳）。
       非自转态（有操作 / 非地图页）自动停。 */
    function _spinTick() {
      /* v155e：前传（相机贴着某一格）**不自转** —— 绕脚下那一格转圈没有意义，
         而且正是"转一阵子后画面抖一下"的来源之一。
         v157e：地表模式同理 —— 人站在地上，星球"转"等于整个画面转，几秒就晕。
         v157e：改由**显式开关** M.spinOn 控制（老板要一个"自转"按钮）。
           原来那套"静止 10 秒自动转"是隐式的：玩家没动它却自己转了，
           想停也停不下来。现在只有开关打开才转，且操作后 1.5 秒内让路（拖动不打架）。 */
      /* ⛔ v157.85：`!_inPro`（前传不自转）已删 —— 前传退役，判据只剩"非地表 + 在地图页"。
         v158.63（规则变更）：自转**恒开**（12h/圈），不再有开关，也不再需要
         「操作后 1.5 秒让路」—— 0.0083°/s 的角速度不可能和拖动打架。
         判据只剩：不在贴地表层、在地图页、有存档。 */
      var ok = !M._surf
        && GAME.ui && GAME.ui.view === 'map' && GAME.state;
      if (!ok) {
        /* ============================================================
         * v158.34（老板「画面太卡」）· **这里原来是 `return`**
         * ------------------------------------------------------------
         * 不自转（有操作 / 在地表 / 关了自转按钮）就**整帧不渲染** ——
         * 于是 3D 地图根本没有帧循环：走路靠键盘 repeat 事件一帧一帧推，
         * 30Hz 还不匀，松手就停。这就是"卡"和"不跟手"的总根子。
         * 现在：不自转只跳过**自转那一步**，渲染照旧每帧跑（rAF 已 60fps）。
         * ============================================================ */
        M._spinLast = 0;                                     /* 停下时清时基，下次启动不跳一大格 */
      } else {
      var _spin = M.SPIN_SEC || 43200;              /* v158.63：世界常量 12h/圈，不再读星球参数 */
      /* ============================================================
       * v92.240k（老板：「现在球体还是有震颤」）
       * ------------------------------------------------------------
       * 病根：原式 `yaw += (2π/spinSec) * 0.033` —— **每步固定 0.033 秒的角度**，
       * 却假设回调真的每 33ms 来一次。而 `setInterval(…, 33)` 的实到间隔取决于
       * 那一帧渲染有多贵（40962 地块 + 球面着色器，帧耗时本来就抖），
       * 浏览器还会合并/节流 —— 于是**真实角速度 = 固定角 ÷ 抖动的实际间隔**：
       * 帧一慢就转慢、帧一快就转快 → 画面持续"一颤一颤"。
       * 正解：与海浪/云层（uTime = Date.now()/1000）同一把尺 —— **按真实经过时间推进**。
       *   · dt 取真实毫秒差，角速度恒定，帧率抖也不再转成转速抖；
       *   · dt 上限 200ms：卡顿/切后台回来时不许一次跳一大格（否则是"猛甩一下"）。
       * ============================================================ */
      var _now = Date.now();
      var _dt = M._spinLast ? (_now - M._spinLast) : 33;
      M._spinLast = _now;
      if (!(_dt > 0) || _dt > 200) _dt = 33;                 /* NaN/负数/超长 → 退回标称步长 */
      /* ============================================================
       * v156.63（老板「统一旋转绕地心线，达成地心线不动，球体环绕地心线」）
       * ------------------------------------------------------------
       * 语义不变：绕**世界 Y 轴（地心线）**公转，轴线在屏幕上的位置不动。
       *
       * ⛔ v157.83 改实现（老板「球体不跟着鼠标走，而是乱滚」的第二个真因）：
       *   旧写法 `camO.quat.premultiply(Ry)` 只改了 quat，**不同步 yaw**，
       *   然后 `camO._euler = [camO.yaw, camO.pitch]` 假装它干净 —— 于是
       *   quat 已转了 N 度、yaw 还停在旧值。玩家一拖动 → `camO.quat = null`
       *   → placeCamera 按旧 yaw 重建 → **画面瞬间跳回自转前**，之后接着自转。
       *   当时自转是默认开启的（旧开关恒真），1.5 秒无操作就转 —— 每个玩家都会撞上。
       *   （v158.63 起改用世界常量 SPIN_SEC 推进，见 _spinTick 顶部规则变更注释。）
       *
       * 现在姿态只有**一个真值来源** = yaw/pitch（roll 由 pitch 派生，见 `_camRollOf`）。
       * 数学上 premultiply(Ry(θ)) ≡ yaw += θ（R = Ry(y)·Rx(−p)·Rz(r)），
       * 所以直接累加 yaw 与旧写法逐位等价，但不会再丢角度。
       * ============================================================ */
      var _spinAng = (2 * Math.PI / _spin) * (_dt / 1000);
      /* ============================================================
       * v158.63（老板「星球总以现实世界 12h 每自转一周自转」）
       * ------------------------------------------------------------
       * ⚠️ 只转相机 yaw **不够**：飞行态每帧 `_commitFlight` 会按飞行器位置
       *    重写 camO.dir/yaw（那是飞行机位的唯一来源），把自转量整个盖掉 ——
       *    实测 SPIN_SEC=1（1 秒一圈）时相机 yaw 仍然一动不动。
       * 正解：自转 = **世界在转**。飞行器停在那颗星球上，星球转它就跟着转，
       *    所以这里把飞行器的位姿整体绕世界 Y 旋 _spinAng：
       *      pos/head/up/camTail/parkWant 同一个角度 → 相对地面的姿态不变，
       *      相机由 pos 派生 → 画面里就是星球在慢慢转。
       * 贴地表层（_surf）仍不自转：人站在地上、镜头跟着转必然晕，这是
       *    v157e 就定下的口径（那时靠"地表不自转"实现）。
       * ============================================================ */
      if (M._surf === false && _onShipNow && _onShipNow()) _spinPose(_spinAng);
      /* v157.101：轨迹球模式下自转必须**乘到 quat 上**（绕世界 Y）。
         原来 `yaw += …; quat = null` 会让 placeCamera 按 yaw 重建 → roll 与过极点信息全丢。*/
      if (M.CAM_TRACKBALL && camO.quat) {
        var _qyS = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), _spinAng);
        camO.quat.premultiply(_qyS).normalize();
        var _dvS = new THREE.Vector3(0, 0, 1).applyQuaternion(camO.quat);
        camO.dir = [_dvS.x, _dvS.y, _dvS.z];
        camO.yaw = Math.atan2(_dvS.x, _dvS.z);
        camO.pitch = Math.asin(Math.max(-1, Math.min(1, _dvS.y)));
        camO._euler = null;
      } else {
        camO.yaw += _spinAng;
        camO.quat = null; camO._euler = null;    /* 交给 placeCamera 按新 yaw 重建 */
      }
      }
      /* 无论转不转，**这一帧都要画**（自转只是其中一步） */
      try { wonderStep(); } catch (eWS) { }                   /* v91.30：奇观轨行 + 出场/离场动画 */
      if (GAME.ui && GAME.ui.renderMapCanvas) GAME.ui.renderMapCanvas();
    }
    /* ============================================================
     * v158.34（老板「画面太卡」）· **帧率上限从 30 抬到 60**
     * ------------------------------------------------------------
     * 病根一直在这：整张 3D 地图是靠 `setInterval(_spinTick, 33)` 驱动的
     *   —— 33ms = **30fps 封顶**，而且 setInterval 在浏览器繁忙时还会被吞帧。
     *   走路时再叠一次 27ms 的地表重建，体感就是"一卡一卡 + 整体不跟手"。
     * 现在换 rAF：
     *   · 60fps（高刷屏用 14ms 门槛限到 ~70fps，不白烧）；
     *   · 切后台/隐藏时浏览器自动暂停 rAF，回来也不会积压；
     *   · jsdom 无 rAF 时退回 setInterval（门禁/测试不断）。
     * ============================================================ */
    if (!M._rafOn && typeof requestAnimationFrame === 'function') {
      M._rafOn = true;
      M._rafLast = 0;
      var _rafLoop = function () {
        if (!M._rafOn) return;
        M._rafId = requestAnimationFrame(_rafLoop);
        var _nowP = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
        if (M._rafLast && (_nowP - M._rafLast) < 14) return;   /* 高刷屏别白跑两遍 */
        M._rafLast = _nowP;
        try { _spinTick(); } catch (eRAF) { if (!M._rafErr) M._rafErr = String(eRAF && eRAF.message); }
      };
      M._rafId = requestAnimationFrame(_rafLoop);
    } else if (!M._spinTimer && typeof setInterval !== 'undefined') {
      M._spinTimer = setInterval(_spinTick, 33);
    }
    return true;
  };

  /* ============================================================
   * v158.63：地面长按 → 指引飞行器航向（驱动器，每帧一次）
   * ============================================================ */
  function _guideTick() {
    if (!M._guideAt) return;
    if (!M._surf) { M._guideAt = 0; M._guideOn = false; _guideHint(false); return; }
    if (M._guideMoved) { M._guideAt = 0; M._guideOn = false; return; }   /* 动了 = 平移 */
    if (!M._guideOn) {
      if (Date.now() - M._guideAt < (M.GUIDE_HOLD_MS || 550)) return;
      if (!M._parkedShipNear(80) || !M.flyAimShip) { M._guideAt = 0; return; }
      M._guideOn = true;
      /* 长按接管：立刻停掉"平移镜头"（否则按住不动之后的微小抖动会挪镜头） */
      M._panDrag = false; M._panBasis = null;
      _guideHint(true);
    }
    var gp = (M._groundPtAt && M._guideX != null) ? M._groundPtAt(M._guideX, M._guideY) : null;
    if (!gp) return;
    var f = M._fly;
    if (!f || !f.pos) return;
    var S = _flyVec(f.pos);
    var dir = gp.clone().sub(S);
    if (dir.lengthSq() < 1e-6) return;
    dir.normalize();
    M.flyAimShip([dir.x, dir.y, dir.z]);
  }
  function _guideHint(on) {
    if (M._guideHintOn === !!on) return;
    M._guideHintOn = !!on;
    try { if (GAME.ui && GAME.ui.renderGuideHint) GAME.ui.renderGuideHint(!!on); } catch (eGH) { }
  }
  M._guideTick = _guideTick;

  M.bindControls = function (canvas) {
    if (!canvas || canvas._m3dBound) return;
    canvas._m3dBound = true;
    /* v158.56：把画布元素暴露到模块作用域 —— _flyAimAt 在模块层，
       拿不到本函数的形参 canvas（引用会抛 ReferenceError）。 */
    M._cvEl = canvas;
    var drag = 0, lookDrag = 0, lx = 0, ly = 0, moved = false;
    var lx0 = 0, ly0 = 0;        /* v156.59 arcball：上一帧的**画布内**坐标 */
    function redraw() { if (GAME.ui && GAME.ui.renderMapCanvas) GAME.ui.renderMapCanvas(); }
    function touch() { M._lastAct = Date.now(); }            /* v90.81：无操作计时（自转）*/

    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    /* 中键按下的默认行为是『自动滚动』，会吃掉拖拽 —— 一并挡掉 */
    canvas.addEventListener('auxclick', function (e) { if (e.button === 1) e.preventDefault(); });
    /* v156.47：右键现在有用了（转头）—— 必须吃掉浏览器右键菜单，否则一拖就弹。 */
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    /* ============================================================
     * v158.28（老板「地图位置的变动，通过鼠标在地图四周……」）
     * ------------------------------------------------------------
     * 边缘推镜要的是**指针位置**，而且拖动中也得更新（既有两个 mousemove
     * 一个在 drag 时直接 return、一个按 90ms 节流），所以单独记一份只读指针。
     * ============================================================ */
    document.addEventListener('mousemove', function (e) {
      try {
        var rp = canvas.getBoundingClientRect();
        if (!rp.width) return;
        M._ptr = { x: e.clientX - rp.left, y: e.clientY - rp.top,
          w: rp.width, h: rp.height, out: false };
      } catch (eP) { }
    }, { passive: true });
    canvas.addEventListener('mouseleave', function () { if (M._ptr) M._ptr.out = true; });
    canvas.addEventListener('mousedown', function (e) {
      /* v153f：只有**左键**才算"开始拖动/点击" —— 之前右键/中键也 drag=1，
         于是左键点一下（press）→ 右键点一下（release）会配成"没拖动 = 点击"，
         把前半段左键的坐标当成点击位置（实测点右上角却走了南西）。 */
      /* v156.47 自由相机：**右键拖拽 = 转头**（位置不动，只把视线从球心偏出去）。
         左键仍是「绕球心转 + 点选地块」，两套互不干扰。
         双击右键 = 视线回正（重新对准球心）—— 偏出去之后得能一键找回北。 */
      /* v156.49（老板「浏览器现有右键拖动手势，如何禁用」）——
         右键被浏览器/扩展的『右键手势』（右拖=前进、左拖=返回）抢了，
         而**网页拦不住浏览器级手势**（只能拦 contextmenu）。
         所以转头**同时支持中键**：中键没有手势冲突，任何浏览器都能用。 */
      /* ============================================================
       * v156.55（老板「右键的相机，我希望是相机绕球心运动，
       *          而不是在视野内摆弄球体」）
       * ------------------------------------------------------------
       * **右键 = 轨道相机**：和左键同一套（位置绕球心、up 竖直、无 roll）。
       * 之前右键是"视野内转头"，球会在画面里滑来滑去 —— 那就是"摆弄球体"。
       * 转头能力没丢：**中键**仍然转头（位置不动、只偏视线），
       * 且中键没有浏览器手势冲突。
       * 双击右键 = 视角正位。
       * ============================================================ */
      /* ============================================================
       * v157c（老板：「左右键长按的功能重叠，建议左键维持（以球心为支点
       *   转动球体），右键变为以相机为支点转动视角，看向不同方位」）
       * ------------------------------------------------------------
       * 分工重排：
       *   左键 = 轨道（绕球心转球体，位置变、朝向跟着球心）
       *   右键 = 转头（位置不动，只把视线偏出去；地表模式下 = 环顾四周）
       *   中键 = 同右键（保留，因为部分浏览器会抢右键手势）
       * 双击右键 = 视角回正。
       * ============================================================ */
      if (e.button === 2) {
        /* ============================================================
         * v158.43（老板诉求1「右键是移动相机，不是移动星球」）—— **规则变更：高空右键回到"转头"**
         * ------------------------------------------------------------
         * 诉求 1 原文（高空）：「右键转动相机朝向而不改变位置（相机本体可以
         *   维持一个持续的速度，直至左键操作）」。
         * v158.27 曾把右键定为"绕球心"（_rmbOrbit 抓球），现在高空换回
         *   转头语义（lookYaw/lookPitch 偏移，位置一寸不动）；高空位置移动
         *   交给新的 **WASD 飞行系统**（_tickFlight）。
         * 地表右键不变：仍走 _rmbOrbit + lookDrag=2（绕角色转，v158.36 口径）。
         * 双击右键 = 视线回正的能力保留（_rmbLook 标记 + mouseup lookDrag 分支）。
         * ============================================================ */
        if (M._surf) {
          M._rmbOrbit = true;
          M._rmbDownAt = Date.now(); M._rmbMoved = false;
          /* v158.36：地表右键要落到 mousemove 的 lookDrag 语义区（绕角色转），
             这里给一个独立标记；mouseup 的 _rmbOrbit 分支会一并清掉。 */
          lookDrag = 2;
          /* v158.72：记住按下的像素位置 —— 拖动判定改用**真实位移**，
             不再依赖那个会被中键残留污染的全局 `moved`。 */
          M._rmbP0 = { x: e.clientX, y: e.clientY };
          /* ============================================================
           * v158.73（老板「在地面人物视角右键转动视角时，总会跳变回飞机的视角。
           *   注意状态切换，飞行模式和人物模式」）
           * ------------------------------------------------------------
           * 病根：v158.63 的判据是"机在 14m 内**就**进检视"——于是玩家只是想
           *   环顾四周，只要机停在旁边，每一次右键都被拽到机体锚点上，
           *   画面直接跳到飞机视角。
           * 现在要求**第二个条件**：鼠标此刻确实**指着机体**（屏幕距离 ≤ 56px）。
           *   想绕机看 → 把鼠标放到机上再右键；想环顾 → 随便拖。
           * 飞行模式的右键完全不受影响（走上面 `else` 的转机头）。
           * ============================================================ */
          M._surfInspect = !!(M._parkedShipNear && M._parkedShipNear(M.SURF_INSPECT_R)
            && M._shipUnderPoint && M._shipUnderPoint(e.clientX, e.clientY));
          /* 不 return —— 继续落下去初始化为"抓球拖拽"（与左键同一条路） */
        } else {
          /* v158.53（无人深空）：高空右键 = **转机头**（看哪飞哪）。
             旧 v158.43 的"转头偏移 lookYaw/lookPitch"整条退役 —— 它让视线
             与航向解耦（实测右键转 86°、机头 0°，玩家彻底迷失）。
             _rmbLook 保留为"正在拖机头"标记；中键 lookDrag 也走同一分支。 */
          M._rmbLook = true;
          M._rmbDownAt = Date.now(); M._rmbMoved = false;
          moved = false;
          lookDrag = 1; lx = e.clientX; ly = e.clientY; touch(); e.preventDefault(); return;
        }
      } else if (e.button === 1) {                             /* 中键 = 自由转头 */
        lookDrag = 1; lx = e.clientX; ly = e.clientY; touch(); e.preventDefault(); return;
      }
      if (e.button !== 0 && e.button !== 2) return;
      /* v158.39：建造模式手持物品 → 按下即落一件，拖过一格落一件（戴森式连铺）。
         必须放在整平分支前：一只手只能拿一样，拿物品时铲子不会同时在手。 */
      if (e.button === 0 && M.mode === M.MODE_BUILD && GAME.ui && GAME.ui._placeItem) {
        M._placeDrag = true;
        M._placeLastIJ = null;
        var gpHold = _groundPtAt(e.clientX, e.clientY);
        if (gpHold) M.placeAtPoint(gpHold, { silent: false });
        drag = 1; moved = false; lx = e.clientX; ly = e.clientY;
        if (GAME.ui && GAME.ui.renderMapCanvas) GAME.ui.renderMapCanvas();
        touch(); e.preventDefault(); return;
      }
      /* v157.15：建造模式 + 整平铲子 → 左键是**刷地**，不转球
         （转球/选格在拖刷期间全让位，否则一边刷一边把镜头甩走）。 */
      /* v158.27：右键现在也走这条路径，但**只有左键**才是刷地（右键仍只转镜头）。 */
      if (e.button === 0 && M.mode === M.MODE_BUILD && M.TOOL === M.TOOL_TERRACE && M._surf) {
        M._terraceDrag = true;
        M._terraceLastP = null;
        lx = e.clientX; ly = e.clientY;
        try {
          var rcT = _rayOfEvent(canvas, e);
          var gpT = rcT ? M.pickGroundPoint(rcT) : null;
          if (gpT) {
            /* **按下的那一格决定台面高度**（成熟建造游戏都是这个手感）：
               先量这一格现在是多少层，再把目标层设成它 —— 玩家不用记"第几层"，
               拖过去的地自然和起点一样平。 */
            if (M.TERRACE_AUTO !== false && !M._terraceErase) {
              var _g0 = M.gridAt(gpT);
              if (_g0 && !GAME.terrain.waterAt(_g0.i, _g0.j)) {
                /* 水面格不当基准（它不接整平，拿它的高度当目标只会让整笔都无效） */
                var _lv0 = GAME.terrain.levelAt(_g0.i, _g0.j);
                if (_lv0 == null) _lv0 = GAME.terrain.naturalLevelAt(_g0.i, _g0.j);
                M.TERRACE_TARGET = _lv0;
              }
            }
            if (M._terraceErase) M.terraceClearAt(gpT); else M.terraceStrokeAt(gpT);
            if (GAME.ui && GAME.ui.renderBuildBar) GAME.ui.renderBuildBar('tool');
          }
        } catch (eT0) { }
        touch(); e.preventDefault(); return;
      }
      /* ============================================================
       * v157.24（老板逐字：「左键应该是移动相机本身 —— 粘起面前的一个点，
       *          这个点不动，向前/后拖，相机往反方向去动」）
       * ------------------------------------------------------------
       * 语义不变（仍是「粘住地面一点、相机反向走」），但**实现口径**在
       * v157.54 改为「按下时冻结基准」：
       *   旧做法每帧从当前相机重新拾取地面命中点，用「锚点 − 命中点」全量补回。
       *   那是输入依赖输出的反馈回路；近地面掠射角下按 1/sin²θ 放大几百倍，
       *   叠加写了 camO.dist 却没同步 _zoomTarget，整屏会剧烈跳动。
       *   新做法：按下这一刻一次采 (x,y)/(x+1,y)/(x,y+1) 三个地面点，
       *   由唯一出口 panBasisOf 算出并**冻结**每像素地面位移；之后每帧
       *   只读鼠标增量（panStepOf）。只取切平面分量，高度交给 placeCamera。
       * 代价：拖得很远时「点严格在光标下」变成一阶近似（轻微漂移），
       *   换来构造上不可能跳 —— 老板要求「绝对稳定 · 最保守」。
       * ⛔ 旧状态 M._panA 整条退役（改由 M._panBasis 表达「抓到了地面」），
       *   不留只写不读的字段。
       * ============================================================ */
      M._panDrag = false; M._panBasis = null;
      /* v158.43（诉求 1 原文「相机本体可以维持一个持续的速度，直至左键操作」）：
         左键按下 = 停止高空飞行惯性（点选/拖拽都不该带着飞船速度做）。 */
      /* ============================================================
       * v158.74（老板第 6 条「左键单击速度降为 0，我同意，但直接降为 0 不行」）
       * ------------------------------------------------------------
       * 旧写法 `M._fly.v = 0` 是**直接把实速抹平** —— 一帧内 20 m/s → 0，
       * 既不像有质量的机体，也把"减速过程"整段跳过了。
       * 现在只下**停车指令**（vt=0 + stopCmd=1），减速由 _tickFlight 的
       * 物理伺服按 FLY_BRAKE_PHYS(9 m/s²) 完成 —— 20 m/s 约 2.2 秒停稳。
       * ============================================================ */
      if (e.button === 0 && M._fly && Math.abs(M._fly.v || 0) > 0.02) {
        M._fly.vt = 0;
        M._fly.stopCmd = 1;
      }
      /* v158.43（老板诉求1·地面）：「左键单击=移动/放置，左键长按=平移镜头」。
         v158.36 曾按「左键只选不转相机」把这里锁在 `LEFT_DRAG_CAM`（默认 false），
         导致地表左键既不抓地也不平移，位移全靠边缘推镜 —— 而边缘推镜本需求已关停。
         现在地表左键**按下即抓地建 panBasis**：单击（未拖动）松手走 pickAt→走路/放置，
         长按拖动走 mousemove 的 `if (M._surf && M._panDrag)` 平移镜头，两态天然由
         `moved` 区分（mouseup 里拖动过就 return、不再当点击）。这是地面新语义，
         独立于高空「左键只选」的 `LEFT_DRAG_CAM` 开关。右键地表也会落到这里初始化
         panBasis，但它 mousedown 已设 lookDrag=2，mousemove 的 lookDrag 分支优先于
         _panDrag，不冲突；mouseup 的 _rmbOrbit 分支也会清 _panDrag。 */
      if (M._surf) {
        var _pa0 = _groundPtAt(e.clientX, e.clientY);
        if (_pa0) {
          var _pb0 = _groundPtAt(e.clientX + 1, e.clientY);
          var _pc0 = _groundPtAt(e.clientX, e.clientY + 1);
          var _rad0 = new THREE.Vector3(cam.position.x, cam.position.y, cam.position.z).normalize();
          var _rgt0 = M._surfRight ? M._surfRight.clone() : new THREE.Vector3(1, 0, 0);
          var _dS0 = M._surfDir ? M._surfDir.clone() : null;
          var _fwd0 = _dS0 ? _dS0.addScaledVector(_rad0, -_dS0.dot(_rad0)) : null;
          if (!_fwd0 || !isFinite(_fwd0.x) || _fwd0.lengthSq() < 1e-6) {
            _fwd0 = new THREE.Vector3().crossVectors(_rad0, _rgt0);
          }
          var _eye0 = M.SURF_EYE || 1.7;
          M._panBasis = M.panBasisOf(
            _pa0, _pb0, _pc0,
            { x: _rad0.x, y: _rad0.y, z: _rad0.z },
            { cap: _eye0 * 0.15,                 /* 每像素 ≤ 15% 眼高 */
              fallback: _eye0 * 0.15 * 0.5,     /* 拾取打空时的保守兜底 */
              fx: { x: _rgt0.x, y: _rgt0.y, z: _rgt0.z },
              /* v157.54 复核修正（独立复核抓出）：实测 ey =「下移一像素、地面点
                 朝相机走」≈ −fwd（panBasisOf 的 pc=(x,y+1) 口径），兜底方向必须与
                 实测同号，否则掠射 <0.5° 或 (x,y+1) 打空时纵向拖拽会反向。
                 fx 实测 ≈ +right，不动。 */
              fy: { x: -_fwd0.x, y: -_fwd0.y, z: -_fwd0.z },
              maxStep: _eye0 * 0.5,             /* 单帧 ≤ 半个眼高 */
              dist: camO.dist }                /* 半径冻结，拖拽全程不写 camO.dist */
          );
          M._panDrag = !!(M._panBasis && M._panBasis.ok);
        }
        /* ============================================================
         * v158.63（老板「左键长按为飞行器指引飞行方向」）
         * ------------------------------------------------------------
         * 长按的**候选计时**在这里起：只有"按住不动"才算长按 ——
         *   一按就拖动 = 平移镜头（既有语义，一个字不动）；
         *   按住 ≥ GUIDE_HOLD_MS 不动 = 进入指引模式（_guideTick 在渲染循环里跑），
         *   之后移动鼠标 = 改**目标航向**（不再平移），松手确认。
         * 判据要求：贴地表 + 场上有停放的飞行器（80m 内），否则整条不启动。
         * M.GUIDE_HOLD_MS 是唯一口径，不散落魔法数。
         * ============================================================ */
        M._guideAt = 0; M._guideOn = false; M._guideMoved = false;
        if (e.button === 0 && M._parkedShipNear && M._parkedShipNear(80)) {
          M._guideAt = Date.now();
          M._guideX = e.clientX; M._guideY = e.clientY;
          M._guideX0 = e.clientX; M._guideY0 = e.clientY;   /* 起点：判"按住了没动" */
        }
      }
      drag = 1; moved = false; lx = e.clientX; ly = e.clientY;
        var _rd = canvas.getBoundingClientRect(); lx0 = e.clientX - _rd.left; ly0 = e.clientY - _rd.top; touch(); e.preventDefault();
    });
    /* 屏幕坐标 → 射线（整平拖刷用；与 hover/pickAt 同一套换算） */
    function _rayOfEvent(cv, ev) {
      var r = cv.getBoundingClientRect();
      if (!r.width) return null;
      var nx = ((ev.clientX - r.left) / r.width) * 2 - 1;
      var ny = -((ev.clientY - r.top) / r.height) * 2 + 1;
      var rc = new THREE.Raycaster();
      rc.setFromCamera(new THREE.Vector2(nx, ny), cam);
      return rc;
    }
    /* 屏幕点 → 地面点（世界坐标）。地表模式打地砖，轨道模式打拾取壳；
       打空返回 null（看着天空时拖拽就什么都不做，比乱猜一个点稳）。 */
    function _groundPtAt(cx, cy) {
      var rc = _rayOfEvent(canvas, { clientX: cx, clientY: cy });
      if (!rc) return null;
      var tgt = (M._surf && SR && SR.plate) ? SR.plate : M._collider;
      if (!tgt) return null;
      var h = rc.intersectObject(tgt, false);
      return h.length ? h[0].point.clone() : null;
    }
    /* v158.63：模块层要用同一把"屏幕点 → 地面点"的尺（长按指引跑在渲染循环里，
       不在本闭包内）—— 暴露引用，不复制公式。 */
    M._groundPtAt = _groundPtAt;
    /* v92.240k：放置模式的幽灵预览 —— 鼠标在地图上移动，幽灵跟到那一格。
       只在**手持物品时**才发射线（否则白白每帧 raycast）；同一格不重复重建。 */
    canvas.addEventListener('mousemove', function (e) {
      var ui = GAME.ui;
      /* v158.63：长按指引的指针跟踪 —— 候选期内移动超过 8px 就判定"这是拖拽
         平移"，整条候选作废；已经进入指引后，移动用来**改目标方向**。 */
      if (M._guideAt) {
        M._guideX = e.clientX; M._guideY = e.clientY;
        if (!M._guideOn) {
          var _gdx = e.clientX - (M._guideX0 != null ? M._guideX0 : e.clientX);
          var _gdy = e.clientY - (M._guideY0 != null ? M._guideY0 : e.clientY);
          if (Math.abs(_gdx) + Math.abs(_gdy) > 8) M._guideMoved = true;
        }
      }
      /* v157.15：整平拖刷 —— 按住左键时每一帧都把这格削/填平 */
      if (M._terraceDrag && M.TOOL === M.TOOL_TERRACE) {
        try {
          var rcD = _rayOfEvent(canvas, e);
          var gpD = rcD ? M.pickGroundPoint(rcD) : null;
          if (gpD) { if (M._terraceErase) M.terraceClearAt(gpD); else M.terraceStrokeAt(gpD); }
        } catch (eD) { }
        if (M.mode === M.MODE_BUILD) {
          try {
            var gD = M.gridCellAt(M.pickGroundPoint(_rayOfEvent(canvas, e)));
            if (gD) M.gridHighlight(gD.i, gD.j, false);
          } catch (eD2) { }
        }
        var hd = GAME.ui && GAME.ui.tipHide; if (hd) hd();
        return;
      }
      /* v158.39：按住左键连铺 —— 每跨一格落一件，同格不重复放。 */
      if (M._placeDrag && M.mode === M.MODE_BUILD && ui && ui._placeItem) {
        try {
          var rcP = _rayOfEvent(canvas, e);
          var gpP = rcP ? M.pickGroundPoint(rcP) : null;
          if (gpP) {
            var gP = M.gridAt(gpP);
            if (gP) M.gridHighlight(gP.i, gP.j, false);
            var rP = M.placeAtPoint(gpP, { silent: true, dedupe: true });
            if (rP && rP.ok && !rP.skipped && GAME.ui.renderMapCanvas) GAME.ui.renderMapCanvas();
          }
        } catch (ePD) { }
        var hdP = GAME.ui && GAME.ui.tipHide; if (hdP) hdP();
        return;
      }
      if (!ui || (!ui._placeItem && !ui._plantTool) || !M._collider) return;
      var r0 = canvas.getBoundingClientRect();
      if (!r0.width) return;
      var nx0 = ((e.clientX - r0.left) / r0.width) * 2 - 1, ny0 = -((e.clientY - r0.top) / r0.height) * 2 + 1;
      var rc0 = new THREE.Raycaster();
      rc0.setFromCamera(new THREE.Vector2(nx0, ny0), cam);
      /* v158.39：幽灵与落位统一走 pickGroundPoint —— 旧版幽灵打光滑球壳、
         落位打真实地砖，坡地上会差一格。 */
      var _pt0 = M.pickGroundPoint(rc0);
      if (!_pt0) {
        if (M._ghostCi !== -1) { M._ghostCi = -1; M.clearGhost(); redraw(); }
        if (ui._plantTool && M.gridHighlight) M.gridHighlight(null);
        return;
      }
      /* v157.26：幽灵跟的是**方格**（与地砖、整平、落位同一套坐标），
         不再走六边形 pickCiByRay —— 否则"幽灵在方砖 A、物件落到六边形 B"。 */
      var _g0 = M.gridAt(_pt0);
      if (!_g0) {
        if (M._ghostCi !== -1) { M._ghostCi = -1; M._ghostIJ = null; M.clearGhost(); redraw(); }
        if (ui._plantTool && M.gridHighlight) M.gridHighlight(null);
        return;
      }
      if (ui._plantTool) { if (M.gridHighlight) M.gridHighlight(_g0.i, _g0.j, true); redraw(); return; }
      if (M._ghostIJ && M._ghostIJ[0] === _g0.i && M._ghostIJ[1] === _g0.j) return;
      M._ghostIJ = [_g0.i, _g0.j];
      M._ghostCi = _g0.i;
      M.ghost(ui._placeItem, _g0.i, _g0.j, M.PLACE_YAW || 0);
      redraw();
    });
    /* ============================================================
     * v156.17（老板：「各颜色地块是啥意思，能不能悬停显示」）
     * ------------------------------------------------------------
     * 悬停 = 一格一张小卡：**地形 + 等级 + 它是什么 + 点它能干什么**。
     * 颜色只表达地形，所以先回答"这一格是什么地形"，再回答"上面有什么"。
     * 三条边界：
     *   ① 节流 90ms —— 每帧 raycast 太浪费（放置模式那条已经证明单次很便宜，但没必要）；
     *   ② 拖拽转视角时不弹（`drag` 为真就静默），离开画布即收起；
     *   ③ 只在正式期弹（前传另有 HUD 指路，别两套提示打架）。
     * ============================================================ */
    var _hovLast = 0, _hovCi = -1;
    canvas.addEventListener('mousemove', function (e) {
      if (!M._collider || drag) return;
      /* ⛔ v157.85：前传"不弹悬停卡"的判断已删。 */
      var now = (Date.now ? Date.now() : 0);
      if (now - _hovLast < 90) return;
      _hovLast = now;
      var ui2 = GAME.ui;
      if (!ui2 || !ui2.showMapCellTip) return;
      var r1 = canvas.getBoundingClientRect();
      if (!r1.width) return;
      var nx1 = ((e.clientX - r1.left) / r1.width) * 2 - 1;
      var ny1 = -((e.clientY - r1.top) / r1.height) * 2 + 1;
      var rc1 = new THREE.Raycaster();
      rc1.setFromCamera(new THREE.Vector2(nx1, ny1), cam);
      var h1 = rc1.intersectObject(M._collider, false);
      /* ============================================================
       * v157w：**贴地平视时 `_collider` 根本打不到**
       * ------------------------------------------------------------
       * `_collider` 是 R+0.6 的光滑球（只用于拾取）。地表模式下相机在
       * R+地形+几米、视线几乎**切向**（贴地平视）——射线从球面掠过，不相交。
       * 实测贴地 5 米时 6 个屏幕点 `colHit` 全是 0，而同一束射线打地砖
       * 却能正常命中（ground/cell 都有值）。
       * 所以"命中 _collider"**不能当地表模式的前置条件**，否则悬停和点击
       * 全部静默失效（表现为"点了没反应 / 悬停不亮"）。
       * ============================================================ */
      if (!h1.length && !M._surf) { if (_hovCi !== -1) { _hovCi = -1; ui2.tipHide(); } return; }
      var p1 = h1.length ? h1[0].point : null;
      /* ============================================================
       * v157v：**建造模式只认四边形**（老板：「不再捡取六边形地块数据，
       *        而改识别四边形地块数据」）
       * ------------------------------------------------------------
       * 这一段**完全不碰 ci**：射线打真实地面 → 世界点 → 弧长坐标 → (i,j)。
       * 顺带把地块情报条也关掉 —— 建造时你关心的是"这一格放不放得下"，
       * 不是"这里是什么地形、归谁管"。
       * ============================================================ */
      if (M.mode === M.MODE_BUILD) {
        var _gp = M.pickGroundPoint(rc1);
        var _gc = M.gridCellAt(_gp);
        if (_gc) { M.gridHighlight(_gc.i, _gc.j, false); M._hoverCell = _gc; }
        else { M.gridHighlight(null); M._hoverCell = null; }
        ui2.tipHide();
        return;
      }
      /* v157d：统一走 pickCiByRay —— 地表模式 raycast 地砖本身，
         轨道模式用光滑球点（远景下足够准）。 */
      var ci1 = pickCiByRay(rc1, p1);
      if (ci1 < 0) { ui2.tipHide(); return; }
      /* ⛔ v157.37（老板：「近地面不应该再出现六边形地块的操作」）：
         原来这里每悬停一次就在脚下点亮**一个六边形**——那是"地图语言"，
         贴在 2 米地面上就是一块六边形的怪斑，还和方形地砖抢视觉。
         地表的地块身份由 **地砖（方形）+ 地块涂色** 表达，六边形高亮全部退场。
         建造模式走上面的 gridHighlight 分支，不经过这里。 */
      if (M._surf) {
        /* v158.15（老板「六边形地块碍事」→ 选「近地面全退」）：这里原来会点亮**整格六边形**，
           实测 6 米跟随视角下约占屏宽 90%、把脚下草地整片染青，且不输出任何信息。
           现在**什么都不画** —— 悬停高亮已整条退役（见 2367 行墓碑）。
           近地面"指着哪一格"由地砖本身表达；"能交互什么"由底栏 E 提示表达。
           保留 tipHide：地表不弹地图浮签的口径不变（与 v157.56「线条太杂」同源）。 */
        ui2.tipHide(); return;
      }
      if (ci1 === _hovCi) { ui2.showMapCellTip(M.cellBrief(ci1), e.clientX, e.clientY); return; }
      _hovCi = ci1;
      ui2.showMapCellTip(M.cellBrief(ci1), e.clientX, e.clientY);
    });
    canvas.addEventListener('mouseleave', function () {
      if (M.mode === M.MODE_BUILD) { M.gridHighlight(null); M._hoverCell = null; }
      _hovCi = -1;
      if (GAME.ui && GAME.ui.tipHide) GAME.ui.tipHide();
    });
    window.addEventListener('mousemove', function (e) {
      /* v158.56（老板「鼠标指示飞行的方向」）：飞行态在画布上移动鼠标即
         更新目标航向（唯一入口 _flyAimAt）。
         ⚠️ 判定用**画布 rect 命中**而不是 `e.target === canvas`：地图上有
         透明 UI 层时会命中覆盖元素，target 判等直接失效（截图探针实测
         准星元素从未创建）。按钮/链接/输入框上不抢，避免点 UI 时飞船乱转。 */
      try {
        if (M._fly && M._fly.active && !M._surf) {
          var _tg56 = (e.target && e.target.tagName) || '';
          var _rc56 = null;
          try { _rc56 = canvas.getBoundingClientRect(); } catch (eRC) { _rc56 = null; }
          var _in56 = !_rc56 || (e.clientX >= _rc56.left && e.clientX <= _rc56.right
            && e.clientY >= _rc56.top && e.clientY <= _rc56.bottom);
          if (_in56 && _tg56 !== 'BUTTON' && _tg56 !== 'A' && _tg56 !== 'INPUT'
              && _tg56 !== 'TEXTAREA' && _tg56 !== 'SELECT') {
            M._flyAimAt(e.clientX, e.clientY);
            if (GAME.ui && GAME.ui.renderFlyCross) {
              GAME.ui.renderFlyCross(e.clientX, e.clientY, !!M._fly.aim);
            }
          }
        }
      } catch (eAim) { }
      /* ============================================================
       * v158.21（老板「视野外不能点击。不能点击我怎么左键进行拖动」）
       * ------------------------------------------------------------
       * 地表模式的相机朝向由 **`M._surfDir`** 决定（placeCamera 的地表分支不读 camO.quat），
       * 所以左键轨道拖拽在贴地时"改四元数"等于白改 —— 实测拖 200px 只走了 Δyaw=0.0008。
       * 现在贴地时左键也走"环视"这条唯一出口（与右键 lookDrag 同一套数学），
       * 拖动 = 绕站立者转视线：左右环视 / 抬头低头，任何方向都有回应。
       * ============================================================ */
      /* v158.36（从零实测：「右键在地表完全无效」）
       * ------------------------------------------------------------
       * 病根：v158.28 给左键加了「只选不转」后，这个分支用 `drag && !lookDrag`
       * 把右键也吞了 —— 右键在 mousedown 只设 _rmbOrbit、不设 lookDrag，
       * 于是落到这儿被当成左键，拖动只标 moved、相机一毫米不动。
       * 老口径 v158.27 明确：地表右键 = 绕角色转（_surfOrbitYaw + 俯角）。
       * 修法：右键越过「左键只选」分支，落到下方 lookDrag 语义区；
       * 那里已有完整的 _surfOrbitYaw / SURF_CAM_EL 写入（v158.27 那条）。
       */
      if (M._surf && drag && !lookDrag && !M._rmbOrbit && M.SURF_AVATAR !== false && !M._panDrag) {
        var _sdx2 = e.clientX - lx, _sdy2 = e.clientY - ly;
        if (Math.abs(_sdx2) + Math.abs(_sdy2) < 1) return;
        lx = e.clientX; ly = e.clientY;
        if (Math.abs(_sdx2) + Math.abs(_sdy2) > 3) M._rmbMoved = true;
        /* ============================================================
         * v158.28（老板「什么时候左键变成了转动相机角度了？」「左键只选择地图元素，
         *          不转动相机」）—— **整段停用**。
         * 这里从 v157.23 起是"地表左键 = 转头"，v158.22 又改成"绕角色转"，
         * 两次都是"左键转相机"。老板现在的口径是左键**只选**，位移交给边缘推镜
         * （`_tickEdgePan`）。所以拖拽只标 moved（防松手被当点击），相机一毫米不动。
         * ============================================================ */
        /* v158.36（从零实测抓到）：上面注释写的是"拖拽只标 moved（防松手
           被当点击）"，但代码写成了 `M._rmbMoved` —— 那个字段**只写不读**，
           mouseup 判据 `if (!wasDrag || moved) return;` 认的是局部 `moved`。
           于是地表左键拖 216px 后松手仍走 `M.pickAt()` → 触发"点哪走哪"
           → 小人走过去、相机跟着移动 1.84 米（p_edgepan⑤ 实测 ΔcamPos
           =[-0.056,-1.396,1.187]）。修法：把标记写给真正被读的 `moved`。
           M._rmbMoved 保留只写形态（历史字段，它不是本轮引入的）。 */
        if (Math.abs(_sdx2) + Math.abs(_sdy2) > 3) moved = true;
        /* v158.22 的"绕角色转"整段收进开关里：默认 `LEFT_DRAG_CAM = false` —— 左键不动相机。
           要恢复旧手感只改这一个常量（不是删代码，也不是留不可达分支）。 */
        if (M.LEFT_DRAG_CAM) {
          if (_sdx2) M._surfOrbitYaw -= _sdx2 * 0.0035;
          if (_sdy2) M.SURF_CAM_EL = Math.max(M.SURF_CAM_EL_MIN, Math.min(M.SURF_CAM_EL_MAX, M.SURF_CAM_EL + _sdy2 * 0.0018));
          touch(); redraw();
        }
        return;
      }
      /* v158.36：右键同样越过这个「转头(_surfDir)」分支，落到 lookDrag 的
         绕角色转(_surfOrbitYaw)，与 v158.27 的键位口径一致。 */
      if (M._surf && drag && !lookDrag && !M._rmbOrbit && !M._panDrag) {
        var _sdx2 = e.clientX - lx, _sdy2 = e.clientY - ly;
        if (Math.abs(_sdx2) + Math.abs(_sdy2) < 1) return;
        lx = e.clientX; ly = e.clientY;
        if (Math.abs(_sdx2) + Math.abs(_sdy2) > 3) moved = true;
        var _radS2 = new THREE.Vector3(cam.position.x, cam.position.y, cam.position.z).normalize();
        var _dS2 = (M._surfDir ? M._surfDir.clone()
          : new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion)).normalize();
        if (_sdx2) {
          var _aY2 = TURN.lookYaw.surf * _sdx2 * M.TURN_K_LOOK;
          if (Math.abs(_dS2.dot(_radS2)) > 0.999) {
            if (M._surfRight) M._surfRight.applyAxisAngle(_dS2, _aY2).normalize();
          } else {
            _dS2.applyAxisAngle(_radS2, _aY2).normalize();
            if (M._surfRight) M._surfRight.applyAxisAngle(_radS2, _aY2).normalize();
          }
        }
        if (_sdy2) {
          var _rS2 = _surfRightOf(_dS2, _radS2);
          _dS2.applyAxisAngle(_rS2, -TURN.lookPitch.surf * _sdy2 * M.TURN_K_SURF).normalize();
        }
        M._surfDir = _dS2;
        M._surfHold = true;
        _surfTilt = null;
        touch(); redraw(); return;
      }
      if (lookDrag) {
        var _dx = e.clientX - lx, _dy = e.clientY - ly; lx = e.clientX; ly = e.clientY;
        /* ============================================================
         * v158.53（无人深空范式）：高空右键拖 = **直接转机头**。
         * 旧版这里写 camO.lookYaw/lookPitch（视线偏移），而航向 fly.head
         * 由键盘另管 —— 实测右键转 86°、机头转 0°，即"看这边、飞那边"，
         * 老板原话"鼠标右键完全不知道自己在哪里"。正解：左右拖绕径向
         * 偏航机头、上下拖绕机体 right 俯仰机头，眼到机到。
         * 地表/非飞行态仍走下方旧 lookYaw/lookPitch 分支（那是环视/转头）。
         * ============================================================ */
        /* v158.63：`boarded`（已登机未起飞）**不可直接操纵** —— 右键拖也不许
           改目标航向，只能按 R 升空。 */
        if (!M._surf && M._fly && M._fly.active && M._fly.head
            && M._fly.phase !== 'boarded'
            && (lookDrag === 1) && (!M.FOLLOW)) {
          /* ============================================================
           * v158.55（老板「右键长按拖动，越过屏幕中线 → 近乎 180° 翻转，
           *   一下正面一下背面快速切换」）—— 根因是旧式旋转轴退化：
           *   旧 pitch 轴 = cross(radial, head)：当 head 趋向 ±radial（正对/
           *   背对球心，即"越过中线"）时叉乘 → 0，兜底 (1,0,0) 与真实右向
           *   反向 → 轴每帧翻 180°，机头在正/背面之间高频弹跳（探针实测
           *   head·rad 越过 0.998 后连翻 21 次）。yaw 轴用 radial 也有同病：
           *   head∥radial 时绕 radial 转 = 机体自转，左右拖看不见转向。
           *   正解（无人深空式机体基）：yaw 绕**机体 up**、pitch 绕**机体
           *   right = cross(head, up)** —— 二者与 head 恒正交，正对球心处
           *   不退化；head 与 up 一起旋转，机基始终自洽，绝不弹跳。
           * ============================================================ */
          /* ============================================================
           * v158.63（老板「现在飞机转向是立即响应的」「方向只能缓慢转动」）
           * ------------------------------------------------------------
           * 旧版这里**直接把 head 拧过去**（1:1 跟手）—— 那是"甩镜头"，
           * 不是飞行。现在拖动只改**目标航向** `fly.aim`（从当前 aim 起累加，
           * 所以一拖拖多远都能累计），机身由 _tickFlight 的角加速度控制器
           * 慢慢转过去：拖 200px 后机头要 ~1.5 秒才到位。
           * 同时置 `_rmbLook`（mousedown 已置）：_flyAimAt 在此期间让路，
           * 鼠标位置不再抢目标 —— 否则"拖到哪、机头就被鼠标位置拽到哪"。
           * ============================================================ */
          /* ============================================================
           * v158.68（老板「右键可以调整相机观察方向，但不影响飞行控制」）
           * ------------------------------------------------------------
           * v158.63/66 这里写的是 `fly.aim`（目标航向）—— 右键能改飞机方向，
           * 与「WASD 独占飞行方向」直接冲突。
           * 现在只累加**相机环绕偏移**，航向/速度/高度一概不动：
           *   fly.camOrbit   （绕当地径向的 yaw，rad）：机位绕着机体转圈看；
           *   fly.camPitchOff（机位抬高/压低，-0.9~0.9）：俯视/仰视机体。
           * 视线仍由 `_sp - cam.position` 推出，所以"绕着它看"自动成立。
           * 双击右键回正（camOrbit/camPitchOff 归零，见 dblclick 分支）。
           * ============================================================ */
          /* ============================================================
           * v158.87（老板「把相机基从球面基里剥离出来」）
           * ------------------------------------------------------------
           * ⛔ 上一版这里写的是：
           *      fly.camOrbit     += −dx·K   （机位绕**当地径向**转）
           *      fly.pitchMan     += −dy·K   （**机头俯仰**）
           *   两个都不是相机：一个绕球面基转，一个改机体姿态。
           *   相机本身没有姿态，只能被这些量推着走 —— 所以"转不动"永远修不完。
           *
           * 现在：拖动 = 直接转**相机的世界四元数**（camSpin），
           *   · 绕相机自身的 up / right 轴（轨迹球）→ 任意方向、无极点、无到头；
           *   · 机头、航向、速度、高度一概不动（老板「想往哪看往哪看」）；
           *   · 第一次拖动时从当前相机姿态接管（camTakeOver），所以不会跳。
           * ============================================================ */
          var _K = (M.FLY_LOOK_K || 0.0042);
          var _fly68 = M._fly;
          if (M.camTakeOver) M.camTakeOver(M._cam);
          if (M.camSpin) M.camSpin(_dx, _dy, _K);
          /* 拖动期间不许"鼠标位置抢航向"（那是机头控制，不是相机） */
          _fly68.levelAt = Date.now();
          if (Math.abs(_dx) + Math.abs(_dy) > 3) moved = true;
          touch(); redraw(); return;
        }
        /* 两个轴同一规则：**画面内容跟手**（见下方 v157g 注释）。
           右拖 = 内容右移（yaw 减）；下拖 = 内容下移（lookPitch 增）。 */
        /* ============================================================
         * v156.51（老板「目前相机还是始终对着球心」）——
         * 旧限幅是固定 ±0.75 弧度（43°），**远景下这个值太大**：
         *   相机在 R*2.9 时，球在视野里的张角只有 asin(R/d) ≈ 20°，
         *   偏移 43° 直接把整颗星球推出画面 → 拖完是纯黑，看着像没反应/坏了。
         * 改成**随距离自适应**：限幅 = 球半径张角 × 0.9。
         *   远景 R*2.9 → 约 18°（球一直留在画面里，拖拽有反馈）
         *   贴地 R*1.1 → 约 59°（能贴地看地平线）
         * 这样自由和不丢参照同时成立。
         * ============================================================ */
        /* ============================================================
         * v157i（老板：「转向角太小了，要求 360 度自由转向」）
         * ------------------------------------------------------------
         * 旧限幅是**随距离自适应**的（远景 asin(R/d)*0.9 ≈ 18°），
         * 目的是"别把球推出画面"。但那是抓取的顾虑，不该管转头：
         * 右键的语义是"以相机为轴心看四周"，被锁在 18° 就永远只能瞥一眼。
         *
         * 现在：水平 **±180° 环绕**（连续转一圈，越过 π 自动折回，
         * 四元数连续叠加不会跳）；垂直抬头/低头各到 89°（天顶/脚底）。
         * ============================================================ */
        /* ============================================================
         * v157.25（老板：「右键 270 度就到平行地面，没法 360 度无死角」）
         * ------------------------------------------------------------
         * 地表**不再用 lookPitch 这个角度**，而是直接转那根**视线向量**：
         *   水平：绕"站立者向上"（径向）转  → 左右环视，可以连转好几圈
         *   垂直：绕当前"右向"转            → 抬头/低头，越过天顶继续往后
         * 两处都**不夹、不折回**，所以没有"到头"这回事。
         * 画面方向由 placeCamera 用 right×d 现算，地平线恒水平 —— 转过天顶也不会翻。
         * ============================================================ */
        if (M._surf) {
          if (Math.abs(_dx) + Math.abs(_dy) > 3) M._rmbMoved = true;
          /* ============================================================
           * v158.27（老板「垃圾操作，右键往前？？？」）
           * ------------------------------------------------------------
           * 病根：星露谷相机只读 `_surfOrbitYaw` / `SURF_CAM_EL`，
           *   而这里原来写的是 `M._surfDir` —— **写了没人读**。
           *   实测：右键上拖 220px，`_surfDir` 从 (-0.51,-0.46,-0.72) 变成
           *   (0.44,-0.49,-0.76)，而相位移 **0.00 米**、画面零变化。
           *   玩家的体感就是"右键按下去什么都不对"。
           *
           * 现在右键与左键同一套语义（绕角色一圈 + 抬压俯角）：
           *   左右拖 = 绕角色转（星露谷那种"镜头绕着人走"）
           *   上下拖 = 抬高/压低镜头（v158.39 起夹 3.4°~77°，低角自动拉近，钻不到地下）
           * 两个键都有效，且都不会推动小人（位姿只由 WASD/走路驱动）。
           * ============================================================ */
          if (_dx) M._surfOrbitYaw -= _dx * 0.0035;
          if (_dy) M.SURF_CAM_EL = Math.max(M.SURF_CAM_EL_MIN, Math.min(M.SURF_CAM_EL_MAX, M.SURF_CAM_EL + _dy * 0.0018));
          M._surfHold = true;          /* 用户接管过视角：落地过渡立刻让位 */
          _surfTilt = null;
          touch(); redraw(); return;
        }
        if (Math.abs(_dx) + Math.abs(_dy) > 3) M._rmbMoved = true;
        /* v158.43：高空右键（_rmbLook）拖过也写 moved —— mouseup 的 lookDrag
           分支要用它判"拖过"（双击回正只认真单击）。中键写它无副作用。 */
        if (Math.abs(_dx) + Math.abs(_dy) > 3) moved = true;
        var _lp = camO.lookPitch + TURN.lookPitch.orbit * _dy * M.TURN_K_LOOK;
        camO.lookPitch = Math.max(-1.55, Math.min(1.55, _lp));
        var _ly = camO.lookYaw + TURN.lookYaw.orbit * _dx * M.TURN_K_LOOK;
        /* 折回 [-π, π]：超过半圈就等价回来，拖多少圈都连续 */
        camO.lookYaw = ((_ly + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
        touch(); redraw(); return;
      }
      if (!drag) return;
      var _prevX = lx, _prevY = ly;      /* 抓取要用**上一帧**的鼠标点，先存下来 */
      var dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY;
      var _rc = canvas.getBoundingClientRect();
      var _cxp = e.clientX - _rc.left, _cyp = e.clientY - _rc.top;
      /* ============================================================
       * v157.80（老板复发：「高空左键旋转还有死角，有个地方无法跨过」）
       * ------------------------------------------------------------
       * 真凶不是旋转，是**松手被误判成"点击"**。
       * 旧判据 `|dx| + |dy| > 3` 只看**单帧**位移：慢拖（每帧 1~3px，
       * 高空精细对位时的常态）永远不达标 → moved 恒 false →
       * mouseup 里 `if (!wasDrag || moved) return;` 不 return，继续走点击逻辑
       * → 点在野地上就弹出出征面板盖住地图中央 → 那片区域再也收不到 mousedown。
       * 玩家的感受就是"转到某个地方卡住了 / 有个地方过不去"。
       * 实测复现（v157.80 探针）：141 步 × 3px 连续上拖，moved 全程 false，
       * 松手后 `document.elementFromPoint(画布中心)` 从 CANVAS 变成 DIV.exp-sec。
       *
       * 修法：**累计位移**也参与判定（>4px 即算拖动）。
       * 单帧 >3 保留（快拖立即识别）；手抖 1~2px 的真点选仍按点击处理。
       * ============================================================ */
      if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
      if (!moved) {
        var _acx = _cxp - lx0, _acy = _cyp - ly0;
        if (_acx * _acx + _acy * _acy > 16) moved = true;
      }
      /* ============================================================
       * v157.23（老板：「地面状态左键长按拖拽总是自动先调转一个方向，
       *          然后再移动，不能自由转动，画面抖动很厉害」）
       * ------------------------------------------------------------
       * 地表左键原来走的是**抓球**（射线打地面两点 → 绕球心转相机）。
       * 那套是给轨道视角设计的：转的是"你在球外看球的位置"。
       * 落地后相机是"站在地面上"的，抓球等于让你**沿着地面挪位置**，
       * 而不是转头 —— 于是：
       *   ① 转头量根本没进 heading，画面不跟手（"不能自由转动"）；
       *   ② 相机被挪到别处 → 地形/台面重建、up 跟着 quat 变 → 抖；
       *   ③ 首帧 quat 一变，up 立刻换了个方向 → 就是"先调转一个方向"。
       * 正解：地表左键 = **直接转头**，与右键同一套映射（同一个 TURN 表），
       * 位置一点不动。轨道视角的左键抓球保持不变（那里它是对的）。
       * ============================================================ */
      if (!M._surf && drag) {
        /* 轨道里左键拖动 = 换了地方看球。上一处地表的视线不再有意义，
           清空它，下次落地重新按当前朝向推导（否则会带着旧城市的朝向落地）。 */
        M._surfDir = null; M._surfRight = null; M._surfAnchor = null;
        /* v158.28：老板「左键只选择地图元素，不转动相机」—— 左键停用；
           看别处改由**边缘推镜**（指针贴边）或右键绕中心。
           v158.36（从零实测抓到）：这道闸原文不区分左右键，把右键也一起
           `return` 了 —— p_cam_free 水平拖累计 0°、高空右键完全无响应，
           与 §615「右键绕球心」直接冲突。修法：只拦左键，右键越闸落到
           下方 v157.101 轨迹球抓球（与地表右键 v158.36 修复同型）。 */
        if (M.LEFT_DRAG_CAM === false && !M._rmbOrbit) { touch(); redraw(); return; }
      }
      if (M._surf && M._panDrag) {
        /* ============================================================
         * v157.54：纯增量平移 —— 输入只来自「鼠标增量 + 按下时冻结的基准」。
         * ------------------------------------------------------------
         * 已退役：每帧用当前相机重新拾取地面命中点、再拿锚点减它全量补回。
         *   那是反馈回路（输入依赖自己的输出），贴地掠射角下按 1/sin²θ 放大，
         *   探针实测单帧 7.883 米（4.637 倍眼高）、90 帧内方向反转 25 次；
         *   且它改了半径却没同步 _zoomTarget，placeCamera 每帧把半径拉回
         *   —— 方向已变、半径被拽回，玩家看到「整个画面元素一起跳」。
         * 现在 panStepOf 是纯函数（无 THREE / 无相机 / 无射线）：
         *   位移 = −(dx·ex + dy·ey)，单帧 ≤ 半个眼高，坏值直接跳过本帧。
         * ⚠️ **不写 camO.dist**：把新位置归一化到按下时冻结的半径即可。
         *   半径一寸不动 → 滚轮阻尼（_zoomTarget）完全不受拖拽干扰；
         *   反过来在这里调 _syncZoom()，会把用户正在逼近的滚轮目标改掉。
         * ⚠️ 不改 _surfDir / _surfRight：视线归玩家，平移只搬位置、不转头。
         * ============================================================ */
        var _B54 = M._panBasis;
        if (_B54 && _B54.ok && isFinite(_B54.dist) && _B54.dist > 0) {
          var _st54 = M.panStepOf(dx, dy, _B54);
          if (_st54.ok) {
            var _np54 = new THREE.Vector3(camO.dir[0], camO.dir[1], camO.dir[2])
              .multiplyScalar(_B54.dist)
              .add(new THREE.Vector3(_st54.x, _st54.y, _st54.z));
            var _nl54 = _np54.length();
            if (isFinite(_nl54) && _nl54 > 1e-6) {
              _np54.multiplyScalar(_B54.dist / _nl54);  /* 半径归一：camO.dist 保持原值 */
              var _u54 = 1 / _B54.dist;
              camO.dir = [_np54.x * _u54, _np54.y * _u54, _np54.z * _u54];
              /* v157.83：这里原来用 setFromUnitVectors 顺手建 quat —— 与 placeCamera
                 的 turntable 构造是两套姿态口径（roll 不同）。地表模式虽然由
                 `cam.up + lookAt` 覆盖朝向，但一旦退回轨道就会带着这条"最短弧"
                 姿态（roll 随纬度）。现在统一成：**姿态只由 placeCamera 重建**。 */
              camO.quat = null;
              camO.yaw = Math.atan2(camO.dir[0], camO.dir[2]);
              camO.pitch = Math.asin(Math.max(-1, Math.min(1, camO.dir[1])));
              camO._euler = null;              /* 置空 → 下帧必重建，与 dir 同一来源 */
              /* 落定过渡曾在无人操作时改俯角 —— 用户一旦平移就接管镜头 */
              M._surfHold = true;
              touch(); redraw();
            }
          }
        }
        return;
      }
      /* ⛔ v158.21（老板「视野外不能点击。不能点击我怎么左键进行拖动」）：
         这里原来是 `if (M._surf) { touch(); redraw(); return; }` ——
         地表模式**没抓到地面点**（看着天空、或者鼠标在有限平台的界外）就什么都不做。
         配合方形的有限平台，玩家在边界外按住左键完全没反应，等于被锁在正方形里。
         现在不 return，落到下面的轨道拖拽：没抓到手，就用"转球"的方式给一个回应。 */
      /* ============================================================
       * v156.55（老板「右键的相机，我希望是相机绕球心运动，
       *          而不是在视野内摆弄球体」）—— **轨道相机：无 roll、无翻越**
       * ------------------------------------------------------------
       * 前两版都在试图"翻过极点"，但**轨道相机的语义就是绕球心**：
       *   相机在球面外侧走，up 恒定竖直 → 地平线永远水平、球不倾倒。
       *   到极点自然停住（这不是"轴限制"，是绕行的边界），要看另一面就转经度。
       *
       * 而"翻越"用反射实现必然在折点附近抖：
       *   反射是折叠映射，π/2 是它的不动点；拖拽步长一小，就会反复穿越阈值，
       *   每穿一次 yaw += 180° —— 实测 yaw 冲到 98（每帧转 180°），就是老板看到的震颤。
       * 所以：**纬度 clamp，经度自由**。想翻过去就转经度（水平拖），不受限。
       * ============================================================ */
      /* ============================================================
       * v156.58（老板「跨不过中轴线，无法接着滚动南极到北极形成一个圆」）
       * ------------------------------------------------------------
       * **纬度不设上限**。之前的 clamp（±89°）和反射折叠都会"停在极点"，
       * 而老板要的是**沿经线无限滚动**：北极 → 南极 → 再回北极，一个完整的圆。
       *
       * 数学上这是天然成立的：位置方向 = (cos p·sin y, sin p, cos p·cos y)，
       * sin/cos 对任意实数 p 都有定义且连续 ——
       *   p=90°  → 北极 (0,1,0)
       *   p=180° → 对面赤道 (-sin y, 0, -cos y)
       *   p=270° → 南极 (0,-1,0)
       *   p=360° → 回到出发点
       * 所以只要**不 clamp**，拖拽就是连续的圆周运动，不会有边界、不会震颤。
       * 渲染时用 asin(dir.y) 把角度折回 ±90°（自动、无跳变），
       * 经度由 atan2(dir.x, dir.z) 现算 —— 两者都从 dir 派生，永远一致。
       * ============================================================ */
      /* ============================================================
       * v156.59：**arcball**（真正的空间自由球）
       * ------------------------------------------------------------
       * 不再改 yaw/pitch —— 那是球坐标，过极点必跳。
       * 把两次鼠标位置映射到单位球面两点 v0→v1，绕 (v0×v1) 转 acos(v0·v1)：
       *   · 轴和角都从两点现算，任意方向连续，没有任何极点；
       *   · 屏幕边缘拖拽时降级到双曲覆盖（点投影到球外 → 用圆盘边缘），
       *     所以怎么甩都不会卡住。
       * 效果就是用手指拨一个实体球：正着转、斜着转、倒着转都行。
       * ============================================================ */
      /* ============================================================
       * v156.62（老板「我要的是任意点位地形跟着鼠标走，而不是换了南北就有变化」）
       * ------------------------------------------------------------
       * 上一版用 arcball：旋转轴 = 屏幕两点叉积，**映射到世界空间**。
       * 于是球一旦转到"倒过来"的姿态，屏幕的上下和世界的上下不再一致，
       * 同一个拖动方向的效果就反了 —— 这正是"换了南北就有变化"。
       *
       * 要让**任意姿态都跟手**，旋转必须施加在**相机自身坐标系**里：
       *   拖右 → 绕相机局部 Y 轴转；拖上 → 绕相机局部 X 轴转；
       *   用 `quat.multiply(q)`（右乘 = 局部空间）而不是 premultiply（世界空间）。
       * 局部轴永远与屏幕对齐，所以不管球转到哪个姿态，"拖哪边内容就往哪边走"。
       * 代价：球会倾倒（up 跟着转）—— 这是自由球的必然，按「正位」可回正。
       * ============================================================ */
      /* ============================================================
       * v157c（老板：「目前的上下左右（左键拖动）是斜角的」）
       * ------------------------------------------------------------
       * 根因：上一版用**局部空间四元数累积**
       *   `quat.multiply(qy).multiply(qx)`
       * —— 第二次旋转的轴已经被第一次转过了。只要拖过一次水平方向，
       * 局部 Y 就不再是屏幕竖直方向，之后斜向拖动必然"斜着滚"，
       * 而且 roll 会一路累积（球越拖越歪）。
       *
       * 改成**欧拉角**：水平拖只改 yaw、垂直拖只改 pitch，两者互不干扰，
       * roll 恒为 0 —— 拖右就是水平转、拖上就是垂直翻，不存在斜角。
       * 代价是不再有"球可以倒过来"的自由姿态；老板要的正是"以球心为支点
       * 转动球体"，球绕球心转、北极仍朝上，这才是球体该有的行为。
       * （纬度不 clamp，p 可以无限增长 → 仍能从北极滚到南极连成一个圆；
       *   渲染时 dir 由 sin/cos 现算，越界自动折回，不会跳。）
       * ============================================================ */
      /* ============================================================
       * v157h（老板：「高空左键上下左右又崩了，不该动的别动，
       *        实现上一次通过的转向效果，统一所有转向效果」）
       * ------------------------------------------------------------
       * 用基准图/拖动图直接比对（湖的位置）定下的**唯一契约**：
       *   下拖 → 画面内容**向下**走（跟手）；右拖 → 内容**向左**走。
       * 之前崩的真正原因不是符号，是**左右键没联动**：
       *   左键已经改成"下拖内容下移"，右键还留在"下拖内容上移"，
       *   两个键方向相反 → 一用就乱 → "上下左右全崩"。
       *
       * 四个位置现在都满足同一条契约（实测见 .workbuddy/memory 当日表）：
       *   · 轨道左键 pitch += dy（相机北移 → 内容下移）
       *   · 轨道右键 lookPitch += dy（抬头 → 内容下移）
       *   · 地表左键 lookPitch -= dy（抬头 → 内容下移；地表正=低头，故取反）
       *   · 地表右键 lookPitch -= dy
       * ⚠️ 符号在两种场景**必须不同**（pitch 的语义相反），这就是"分场景联动"。
       *    改任何一处都要重跑 4×2 矩阵，别再凭"统一符号"推断。
       * ============================================================ */
        /* ⛔ v157.81：这里原有 v157i 的「抓取球面交点」方案说明 —— 该方案已整条退役。
           它有三个修不掉的问题（都实测过）：
             ① 相机在球外时球轮廓被压成极窄一条，鼠标拖到那儿交点几乎不动
                → `dir.y` 爬到 ±0.93（≈±68.6°）就停住回头，极点永远到不了；
             ② 每帧要打两次 raycast 求交，纯属浪费；
             ③ 算完还要"从四元数反算 yaw/pitch"，而反算用的 asin 会把值域折回
                [−π/2, π/2] —— 这正是"滚过极点就来回打转"的根源。
           现行方案 = **pitch/yaw 纯累加**（见下方 v157.80 段），不依赖任何射线，
           也不做任何反算。 */
      var _rcG = canvas.getBoundingClientRect();
      if (_rcG.width > 0 && cam) {
        /* v157.81：`_ndcG` / `_rayG` 与交点 `_P0`/`_P1`、以及 `_tgtG` 的两次求交
           —— 整段退役。它们唯一的消费者是上面那条 `else if (_P0 && _P1)`，
           该分支永远不可达（`M._surf` 已在更早处 return）。
           顺带每帧省掉两次 `intersectObject`。 */
        /* ============================================================
         * v157.80（老板复发：「高空左键旋转还有死角，有个地方无法跨过」·
         *          「你就不能借鉴现有成熟的方案吗」）
         * ------------------------------------------------------------
         * 轨道旋转 = **球坐标双角度纯累加**（pitch / yaw），**不做归一化**。
         *
         * 为什么这样就没有死角 —— 关键在 placeCamera 的求向公式：
         *     dir = ( cos(p)·sin(y),  sin(p),  cos(p)·cos(y) )
         *   pitch 超过 ±π/2 时 cos(p) 自然变负，dir 平滑绕到球的另一侧。
         *   也就是说这个公式**本来就支持 pitch 无限累加**，
         *   越极点是连续的，不需要任何"翻转/折回"的补丁。
         *
         * 三次失败的真正原因（都已实测排除）：
         *   ① **抓球面交点**（v157i~v157.78 主路径）：相机在球外时球的最上/下
         *      轮廓在屏幕上被压成极窄一条，鼠标拖到那儿交点几乎不动 →
         *      灵敏度衰减到 0。实测 dir.y 爬到 ±0.93（≈±68.6°）就停住回头。
         *   ② **arcball（屏幕→单位球）**：球内均匀，但球外是死区 ——
         *      圆外点按 1/|v| 投到赤道，沿径向拖时方向不变。
         *      实测"从画布左下斜拖到右上"130 帧里 34 帧完全不动。
         *   ③ **累加 + 跨极点归一化**（v157.78 那版）：数学等价，但
         *      `yaw += nπ` 让视角突变半圈，与 asin 反算混用会震荡；
         *      实测某一轮只走了 3.2°。
         *
         * 本版：**只保留累加，删掉归一化**。pitch 可以为 π/1.5、2π−0.3…
         * 任何值，(cos p, sin p) 自己就把姿态映射回来；一次拖动转几圈都连续。
         * 地表模式（`M._surf`）不参与，仍走抓地砖。
         * ============================================================ */
        /* ============================================================
         * v158.21（老板「视野外不能点击 · 不能左键拖动 · 近地面视野是正方形」）
         * ------------------------------------------------------------
         * 原来这里是 `if (!M._surf) { ... }` —— **地表模式整段跳过轨道拖拽**，
         * 理由是"地表走抓地砖"，而那个 `else if (_P0 && _P1)` 分支 v157.81 就删了。
         * 净效果：贴地时鼠标左键**完全拖不动**，再配上方形的 45×45 平台边界，
         * 玩家被锁在一口正方形井里。
         * 现在地表也走同一套轨迹球：拖动 = 绕球心转，视野随之平移（不是地面翻滚，
         * 因为贴地时 camO.dist 固定在 R+眼高，转的是视线方向）。
         * ============================================================ */
        if (true) {
          var _sdxv = e.clientX - _prevX, _sdyv = e.clientY - _prevY;
          var _K = 0.005;                       /* 弧度/像素：拖满一屏约 180° */
          if (M.CAM_TRACKBALL) {
            /* ============================================================
             * v157.101：**轨迹球**（老板「球体转动过不了轴线」的最终解）
             * ------------------------------------------------------------
             * 旧法 = 转台：pitch 只能 ±90°，dir.y = sin(pitch) 恒 ≥ 0 —— 极点就是奇点，
             *   拖过去只会沿原经线折回赤道，永远进不了南半球（探针实测 dir.y 从不为负）。
             * 新法 = 把拖动量直接累积成四元数（TrackballControls 语义）：
             *   水平拖 → 绕**世界 Y**；竖直拖 → 绕**相机当前的右轴**。
             *   于是可以自然翻过任意极点；代价是 roll 会随之产生 —— 老板已明确接受。
             * ============================================================ */
            if (!camO.quat) {
              camO.quat = new THREE.Quaternion().setFromEuler(
                new THREE.Euler(-camO.pitch, camO.yaw, 0, 'YXZ'));
            }
            var _upT = new THREE.Vector3(0, 1, 0);
            var _rightT = new THREE.Vector3(1, 0, 0).applyQuaternion(camO.quat);
            var _dqY = new THREE.Quaternion().setFromAxisAngle(_upT, -_sdxv * _K);
            var _dqP = new THREE.Quaternion().setFromAxisAngle(_rightT, -_sdyv * _K);
            camO.quat = _dqP.multiply(_dqY).multiply(camO.quat).normalize();
            var _dvT = new THREE.Vector3(0, 0, 1).applyQuaternion(camO.quat);
            camO.dir = [_dvT.x, _dvT.y, _dvT.z];
            camO.yaw = Math.atan2(_dvT.x, _dvT.z);
            camO.pitch = Math.asin(Math.max(-1, Math.min(1, _dvT.y)));
            camO._euler = null;                 /* 交给 placeCamera；轨迹球模式它不会重建 */
          } else {
            camO.pitch += _sdyv * _K;           /* 下拖 = 内容下移（相机北移） */
            camO.yaw -= _sdxv * _K;             /* 右拖 = 内容左移 */
          }
          /* 浮点保险：转几十圈后把角度折回一个周期 —— 2π 是 dir 的周期，
             折回**不改变姿态**，所以不会跳（这与"跨极点归一化"是两件事）。 */
          if (camO.pitch > 1e4 || camO.pitch < -1e4) camO.pitch %= (Math.PI * 2);
          if (camO.yaw > 1e4 || camO.yaw < -1e4) camO.yaw %= (Math.PI * 2);
          /* ============================================================
           * v158.23（老板「星球在场景中固定，相机视角应该能自由连续到达任何角度」）
           * ------------------------------------------------------------
           * 病灶就在这一行：上面刚把拖动累积成四元数（可以翻过任意极点），
           * 这里**无条件清掉它**，让 placeCamera 按 `yaw/pitch` 重建。
           * 而 pitch 是 `asin(dir.y)` —— 主值域只有 ±90°：
           *   · 跨极点的信息（roll、以及"越过天顶后继续走"）在这一步全丢；
           *   · 拖过天顶只会沿原经线折回，**永远进不了另一半球**；
           *   · 表现为老板说的"有个地方无法跨过"。
           * 轨迹球模式下 quat 就是真值，**绝不许清**（`_dirty` 判据是 `!camO.quat`，
           * 只要它在，placeCamera 就一直用姿态本身，不回头读 yaw/pitch）。
           * ============================================================ */
          if (!M.CAM_TRACKBALL) camO.quat = null;
          camO._euler = null;
          /* ⛔ v157.81：这里原有 `} else if (_P0 && _P1)` 那个分支（抓地砖 → 反算 yaw/pitch）
             —— 死代码，已删。函数上方 `if (M._surf) { ... return; }` 已经挡住了地表模式，
             走到这里 `M._surf` 必为 false，该分支永远不可达。
             而它内部两行 `camO.pitch = asin(...)` 正是"每帧折回 pitch"的同型代码：
             哪天真有路径漏过那个 return，死角就原地复活。删掉才叫治本。 */
        }

        /* ⛔ v157.78：「边缘打空 → 退回单位球」那条分支整段退役。
           它是在"交点可能为空"的前提下写的兜底；现在轨道模式取射线方向，
           `_P0/_P1` 恒非空，那段永远不会执行 —— 留着就是死代码。
           而且它本身就是死角的一半成因：单位球在屏幕球外会把方向**折反**
           （x,y 超出单位圆时按 1/|v| 拉回边缘），拖到球边缘就变成往回转。 */
      }
      /* v157i（老板：「轴心不完全是球心」）：右键转头的偏移会残留在相机朝向上，
         带着它去抓球，视觉旋转中心就偏了。抓取时快速衰减回 0 ——
         衰减而不是清零，否则画面会"啪"地跳一下。 */
      if (camO.lookYaw || camO.lookPitch) {
        camO.lookYaw *= 0.80;
        camO.lookPitch *= 0.80;
        if (Math.abs(camO.lookYaw) < 1e-3) camO.lookYaw = 0;
        if (Math.abs(camO.lookPitch) < 1e-3) camO.lookPitch = 0;
      }
      touch(); redraw();
    });
    window.addEventListener('mouseup', function (e) {
      /* ============================================================
       * v158.63（老板「左键长按为飞行器指引飞行方向」）
       * ------------------------------------------------------------
       * 松手 = 确认航向。这一下**不许再当点击**（否则松手会把小人派到
       * 鼠标那一格 —— 玩家明明是在指方向）。放在最前面：后面的
       * _panDrag/_rmbOrbit 分支都要求相应标记，这里先吃掉左键。
       * ============================================================ */
      if (e.button === 0 && (M._guideOn || M._guideAt)) {
        var _wasGuide = !!M._guideOn;
        M._guideOn = false; M._guideAt = 0; M._guideMoved = false;
        _guideHint(false);
        if (_wasGuide) {
          drag = 0; moved = false;
          try { if (GAME.ui && GAME.ui.toast) GAME.ui.toast('🧭 航向已指定 · 飞行器缓慢转向中'); } catch (eGS) { }
          touch(); redraw();
          return;
        }
      }
      /* v158.39：建造模式里右键单击 = 放下手上的东西（戴森式取消）；
         右键拖过仍然照旧绕角色/球心转镜头，不会误取消。 */
      if (e.button === 2 && M.mode === M.MODE_BUILD && GAME.ui
          && (GAME.ui._placeItem || GAME.ui._plantTool) && !M._rmbMoved && !moved) {
        if (M.cancelHeldBuild) M.cancelHeldBuild();
        if (GAME.ui.toast) GAME.ui.toast('已放下手上的建造物');
      }
      if (M._placeDrag) {
        M._placeDrag = false; M._placeLastIJ = null;
        /* 按下时已经落过一件；松手不能再走 pickAt 落第二件 / 弹地块面板。 */
        drag = 0; moved = false;
        if (GAME.ui && GAME.ui.renderMapCanvas) GAME.ui.renderMapCanvas();
        return;
      }
      /* ============================================================
       * v158.27：右键 = 抓球拖拽（绕球心）。松手只有三件事：
       *   ① 清状态；② 双击回正（两次都没拖）；③ 补一次地表重建。
       * **永远不当"点击选格"** —— 否则松手会顺手把小人送到鼠标那一格
       * （这正是"右键往前"最脏的一种可能）。
       * ============================================================ */
      if (M._rmbOrbit) {
        M._rmbOrbit = false;
        lookDrag = 0;   /* v158.36：清掉 mousedown 给地表右键设的 lookDrag=2 */
        M._panBasis = null;
        M._panDrag = false;        /* 右键也走左键那条初始化，必须把它清掉，
                                      否则下一次左键点击会被 `if (M._panDrag)` 吞掉 */
        /* ⚠️ 只认本次的位移：`_rmbMoved` 会被中键/其它分支残留成 true，
           导致"右键单击"永远被判成"拖过"、双击回正失效（实测）。
           v158.72：还要加上**像素位移**（≥5px 就算拖过）—— 右键拖动时
           mousemove 只写 `_rmbMoved`，不写 `moved`，只认 moved 会把"拖动"
           误判成"单击"（于是转视角 60px 后顺手弹出地块菜单）。 */
        var _rmbDx = (M._rmbP0 && e) ? (e.clientX - M._rmbP0.x) : 0;
        var _rmbDy = (M._rmbP0 && e) ? (e.clientY - M._rmbP0.y) : 0;
        var _movedR = !!moved || (Math.abs(_rmbDx) + Math.abs(_rmbDy) > 4);
        M._rmbP0 = null;
        drag = 0; moved = false;
        if (!_movedR) {
          var _nowRmb = Date.now();
          if (_nowRmb - (M._lastRmbUp || 0) < 320) {
            M._lastRmbUp = 0;
            /* v158.63：双击右键 = 退出检视、回人物机位（只清角度不清锚点会
               卡在"看着机体但角度归零"的中间态） */
            if (M._surf) { M._surfOrbitYaw = 0; M.SURF_CAM_EL = 1.0; M._surfInspect = false; }
            /* v158.87：飞行态双击右键 = 相机**交还自动跟随**。
               `camRecenter` 让 camRig.q 朝尾随姿态 slerp 转回去（不是瞬切）——
               老板「任何情况下不能有任何内容的闪变」。camOrbit/camPitchOff
               已随"相机基独立"退役，归零只作兼容兜底。 */
            if (M.camRecenter) M.camRecenter();
            if (M._fly) { M._fly.camOrbit = 0; M._fly.camPitchOff = 0; }
            else if (M.resetView) M.resetView();
            else { camO.lookYaw = 0; camO.lookPitch = 0; }
            touch(); redraw();
          } else {
            /* ============================================================
             * v158.72（老板「地面右键单击，打开地块菜单（不影响现有长按转动视角）」）
             * ------------------------------------------------------------
             * `moved` 分支 = 拖动过（长按转视角），原样保留；
             * 这里只处理**单击**：拾取鼠标下那一格 → 走 `_openCellPanel` 的
             * 唯一分派（与左键点格、E 键交互同一个出口）。
             * ⚠️ 仍然占着 `_lastRmbUp`：单击之后 320ms 内再单击 = 双击回正，
             *   与"点两次开两次菜单"不冲突（菜单是 modal，挡住第二次点击）。
             * ============================================================ */
            M._lastRmbUp = _nowRmb;
            if (M._surf && M.pickAt) {
              try { M.pickAt(e.target, e.clientX, e.clientY, { force: true }); } catch (eRmbMenu) { }
            }
          }
        } else {
          M._lastRmbUp = 0;
          if (M._surf) { try { rebuildSurf(camO.dir); } catch (ePR2) { } }
        }
        return;
      }
      if (M._terraceDrag) {
        M._terraceDrag = false;
        M._terraceLastP = null;
        try { M.terraceFlush(); } catch (eTF) { }
        if (GAME.ui && GAME.ui.toast && GAME.terrain) {
          GAME.ui.toast('整平完成 · 全星球已整平 ' + GAME.terrain.count() + ' 格');
        }
        if (GAME.ui && GAME.ui.renderMapCanvas) GAME.ui.renderMapCanvas();
        return;
      }
      if (lookDrag) {
        /* v158.43（规则变更）：高空右键改走 lookDrag=1（转头、位置不动），
           所以这里除了**中键转头**（松手即结束），还多一路 **右键转头**：
           `_rmbLook` 标记只在 mousedown 高空右键分支置位，中键不置 ——
           双击回正只认右键（与 v156.47「双击右键 = 视线回正」的能力一致）。
           地表右键走 _rmbOrbit 分支，不经过这里。
           v158.53（规则变更）：飞行态机头=视线，双击右键不再写 lookYaw/lookPitch，
           改为**回正到平飞**（机体 up 归径向、机头朝向不变）——保留"双击 = 回正"
           的能力，但语义对齐无人深空的 level out。地表态仍用旧视线回正。 */
        var _wasRmbLook = !!M._rmbLook;
        M._rmbLook = false;
        lookDrag = 0;
        if (_wasRmbLook && !moved) {
          var _nowLk = Date.now();
          if (_nowLk - (M._lastRmbLookUp || 0) < 320) {
            M._lastRmbLookUp = 0;
            if (!M._surf && M._fly && M._fly.active && M._fly.pos && M._fly.head) {
              var _lr = _flyVec(M._fly.pos).normalize();
              M._fly.up = [_lr.x, _lr.y, _lr.z];
              M._fly.aim = null;      /* v158.56：回正平飞同时清鼠标指示，否则下一帧又被拉走 */
              M._bankAngle = 0;
            } else {
              camO.lookYaw = 0; camO.lookPitch = 0;
            }
            touch(); redraw();
          } else {
            M._lastRmbLookUp = _nowLk;
          }
        }
        return;
      }
      /* 平移结束：补一次重建，让几何对齐到最终位置（节流期间可能欠了一帧）。
         ⚠️ 只有**真的拖过**才在这里 return —— 否则地表里"点一下"（放置物品 /
         选中格子）会被这行吞掉（`_panDrag` 在按下时就置位了）。 */
      if (M._panDrag) {
        M._panDrag = false; M._panBasis = null;
        if (moved) {
          try { if (M._surf) rebuildSurf(camO.dir); } catch (ePR) { }
          if (GAME.ui && GAME.ui.renderMapCanvas) GAME.ui.renderMapCanvas();
          /* v158.43：平移后 drag 必须清零 —— 残留 1 会让悬停提示
             `if (!M._collider || drag) return;` 永久失效（既有隐患，
             LEFT_DRAG_CAM 默认关时没人走到这；诉求 1 让地表左键平移常态化后必踩）。 */
          drag = 0; moved = false;
          return;
        }
      }
      M._panBasis = null;
      var wasDrag = drag; drag = 0;
      M._lastClickDebug = { wasDrag: wasDrag, moved: moved, x: e.clientX, y: e.clientY };
      if (!wasDrag || moved) return;
      /* v153（老板：「可以在星球地表上逐格移动」）——
         前传里点地图 = **人沿地表走过去**（0.22s 插值），走完再刷界面。
         走几格由 P.mapClick 决定（精力够到哪走到哪）；这里只负责"先走给人看"。 */
      /* v157.21：**建造模式不走路**。前传那段"点地图=人走过去"会在下面直接 return，
         建造模式一旦落在前传期，拿着物品怎么点都放不下去（实测 count 恒 0）。
         建造是"编辑地图"，与"角色移动"本来就是两件事。 */
      if (M.mode === M.MODE_BUILD) { M.pickAt(canvas, e.clientX, e.clientY); return; }
      /* ⛔ v157.85：这里原有「前传里点地图 = 君主沿地表走过去」整块（含
         `buildLordWalking` / `_lastClickDebug` / `prologue.mapClick` 三路调用）——
         前传整段退役，点击一律走 `M.pickAt()`（选地块）。 */
      M.pickAt(canvas, e.clientX, e.clientY);   /* 没拖动 = 点击 → 选地块 */
    });
    canvas.addEventListener('wheel', function (e) {
      e.preventDefault();
      /* v158.56（老板「在高空，不再由滚轮调整高度」）：飞行态滚轮整条禁用。
         高度只由飞行方向决定；进出高空改走起飞/降落程序（空格）。
         地表态（走路）滚轮仍按 REGION 逻辑调相机距离，不受影响。 */
      if (M._fly && M._fly.active && !M._surf) { return; }
      /* v157b：滚轮只改**球心距离**，轨道/地表由 placeCamera 按离地高度自动派生
         —— 不需要"升空"特判，也不需要按钮（老板：「不需要特别按钮」）。 */
      /* ============================================================
       * v158.47（老板「地面时滚轮应仍能调整相机高度，滚轮对高度的调节是连续的。
       *        地面时相机随高度调整，逐渐拉近人物」）：地表态滚轮**调距离基准**
       *   _surfCamDist（16 ↔ 3.2m 连续指数），与右键仰角 distOf(el) 协同 ——
       *   机位距离 = MIN + (live − MIN)·t^0.75，滚轮定上限、右键定比例。
       *   向外滚到最远（16m）仍继续 → 落到下方 agl 逻辑升空，衔接轨道态。
       * ============================================================ */
      if (M._surf) {
        if (M._surfCamDist == null || !isFinite(M._surfCamDist)) M._surfCamDist = M.SURF_CAM_DIST;
        /* v158.69：下限从 3.2 放到 0.6 —— 继续往里滚就吸附"人眼"机位
           （老板「观景点位时甚至可以人眼即相机」）。1.2m 是切换阈值。 */
        var _sdMin69 = Math.min(M.SURF_CAM_MIN_DIST, (M.CAM_EYE_D || 1.2) * 0.5);
        var _sdNew47 = Math.max(_sdMin69, Math.min(M.SURF_CAM_DIST,
          M._surfCamDist * Math.exp((e.deltaY || 0) * 0.0008)));
        if (!((e.deltaY || 0) > 0 && _sdNew47 >= M.SURF_CAM_DIST - 0.001)) {
          M._surfCamDist = _sdNew47;
          touch(); redraw();
          return;
        }
        /* 到顶：相机已经退到最远，**下一帧** placeCamera 会因为
           `_surfCamDist > SURF_EXIT_D` 自动退出地表（从当前半径无缝接轨道）。
           这里只需要把距离顶到上限，不需要任何瞬移/强制标记。 */
        M._surfCamDist = M.SURF_CAM_DIST;
        touch(); redraw();
        return;
      }
      /* ============================================================
       * v157k（老板：「控制高度的滚轮单格高度差太高了，希望高度平滑连续下降，
       *        远处快，近处慢」）
       * ------------------------------------------------------------
       * 旧写法是**球心距离** × 1.12 —— 错在基准选错了：
       *   贴地时 dist≈320（含球半径 300），一格 1.12 倍 = 360，
       *   离地 20 米直接变 58 米（2.9 倍！）；高空 3000→3360 只变 13%。
       * 所以"同样一格"，近处像弹射、远处像没动。
       *
       * 现在按**离地高度 agl** 做比例缩放，并让缩放量随 deltaY **连续**变化
       * （不再固定 1.12/格，滚轮滚多少变多少、触控板细滑也跟手）：
       *   agl' = agl × exp(-deltaY × K)
       * 这样近处一格只动一两米、远处动几百米，比例手感处处一致。
       * elev 由 dist 反解出来保持不变，避免滚一下顺带"改地形高度"。
       * ============================================================ */
      /* ============================================================
       * v157.50（老板「滚轮不能有距离跳变；速度按高度取平滑曲线，
       *          不是按滚轮位移」）—— 旧实现在这里做了三件互相打架的事：
       *   ① 乘在**球心距离**上（贴地 302×1.06 → agl 1.7→20，12 倍）；
       *   ② 灵敏度在 120 米处**硬切**（0.0006 ↔ 0.0012，同一格 +25 变 +55 米）；
       *   ③ 向内滚时把当前位置**立刻**顶到地形下限（floor 钳制）＝ 一次瞬移。
       * 现在：只写**目标高度**，灵敏度走连续曲线 `_zoomK(agl)`，
       *   下限钳制作用在**目标**上（阻尼负责把画面滑过去，不瞬移）。
       * 逐格实测见 tools/_cam-wheel-probe.js / docs v15750。
       * ============================================================ */
      var _aglNow = Math.max(0.6, camO.dist - R);
      if (_zoomTarget == null) _zoomTarget = _aglNow;
      var _tNew = _zoomStepTo(_zoomTarget, e.deltaY || 0);
      /* ============================================================
       * v159.1（老板「cam_regress 8 条一直是红的」· F2 真机取证）
       * ------------------------------------------------------------
       * 实测：rAlt 64.8 时滚一格直接落到 41.8（一次 23 米），
       *   而地表/轨道视线混合带只有 62→38（24m）—— **一格跨完整条带**，
       *   画面在一帧里从俯视 −90° 翻成平视 −19°（70°）。这是真硬切，不是判据问题。
       * 前面 `_zoomStepTo` 里按倍率封顶在这里不起作用（实测仍 23m）：
       *   它的封顶是"倍率"，而这一档的倍率本来就 < 1.22，夹不到。
       * 所以按**米**限速：带附近（下沿 −4 ~ 上沿 +14）单次最多走 8 米。
       *   64.8 → 56.8 → 48.8 → 40.8 → 38，每格视线约 25°，玩家看得到"镜头转过去"。
       * 只作用于这一小段，其它高度的手感不动。
       * ============================================================ */
      var _bLo = (M.CAM_BLEND_LO || 38) - 4, _bHi = (M.CAM_BLEND_HI || 62) + 14;
      /* ⚠️ 基准必须是**当前显示高度** `_aglNow`，不是 `_zoomTarget`：
         连续快滚时 `_zoomTarget` 会领先视觉位置好几格，按它限速等于没限
         （实测仍一格走 15.8m，画面照样翻 57°）。 */
      if (_aglNow > _bLo - 5 && _aglNow < _bHi) {
        var _maxStepM = 5;
        if (_tNew < _aglNow - _maxStepM) _tNew = Math.max(_bLo - 5, _aglNow - _maxStepM);
        if (_tNew > _aglNow + _maxStepM) _tNew = Math.min(_bHi, _aglNow + _maxStepM);
      }
      /* 防穿模：只约束**目标**，且只往内滚时约束（向外永远放行 —— 平移后再往外滚
         不会被 floor 一把顶上天空）。下限换成 agl 口径，与缩放同一把尺。 */
      var _floor = (M.camFloorAt ? M.camFloorAt(camO.dir) : (R + (M.SURF_EYE || 1.7)));
      var _floorAgl = Math.max(0.6, _floor - R);
      if (e.deltaY < 0 && _tNew < _floorAgl) _tNew = _floorAgl;
      if (_tNew > M.ZOOM_MAX - R) _tNew = M.ZOOM_MAX - R;
      if (_tNew < 0.6) _tNew = 0.6;
      _zoomTarget = _tNew;
      /* v157.35：与 camFloorAt 同一时机 —— 缩放这一次才更新"判据用的地形高"。 */
      if (M._groundAt) M._fadeGround = M._groundAt();
      /* 往外拉即"我想看全貌" → 前传的贴地跟随不再抢镜头 */
      if (_tNew > _aglNow) M.camFree = true;
      touch(); redraw();
    }, { passive: false });
  };
  /* v90.98（老板）：缩放条 ↔ 相机距离的**唯一换算**（滚轮也用同一对区间）。
     zoomFrac()：0 = 极小视野（最近）→ 1 = 极大视野（最远）—— 供底栏滑块落位。 */
  /* v92.242：1.02R ~ 50R 跨度 49 倍，线性滑块会有一大半行程"看不出变化" → 改用对数刻度。 */
  M.zoomFrac = function () {
    /* v158.42：读**目标球心距离**（R + _zoomTarget）而非当前 camO.dist ——
       滑块落位要反映「你要去哪」，而不是「阻尼中间态」，否则设完值滑块滞后 70ms
       在后面追赶。目标为空（初始态）回退到当前 dist。 */
    var _base = (_zoomTarget == null || !isFinite(_zoomTarget)) ? camO.dist : (R + _zoomTarget);
    var a = Math.log(M.ZOOM_MIN), b = Math.log(M.ZOOM_MAX);
    var v = Math.log(Math.max(M.ZOOM_MIN, Math.min(M.ZOOM_MAX, _base)));
    return Math.max(0, Math.min(1, (v - a) / (b - a)));
  };
  /* setZoom(frac)：滑块拖动 → 设视野（0 近 · 1 远）；不动朝向。返回当前 frac。 */
  M.setZoom = function (frac) {
    frac = Math.max(0, Math.min(1, Number(frac) || 0));
    var a = Math.log(M.ZOOM_MIN), b = Math.log(M.ZOOM_MAX);
    var _tz = Math.exp(a + (b - a) * frac);
    /* v157.32：滑块与滚轮同一把下限（camFloorAt），否则能把相机拖进山里 */
    try {
      var _flz = M.camFloorAt ? M.camFloorAt(camO.dir) : 0;
      if (_flz && _tz < _flz) _tz = _flz;
      if (M._groundAt) M._fadeGround = M._groundAt();
    } catch (eZ) { }
    /* v158.42：滑块也走平滑跳转（原直接写 dist 会跳变，与滚轮手感不一致）。 */
    _zoomTo(_tz);
    if (frac > 0.05) M.camFree = true;
    if (frac <= 0.02) M.camFree = false;
    if (M._lastAct != null) M._lastAct = Date.now();       /* 视为一次操作（重置自转计时）*/
    /* ============================================================
     * v159.1（老板「cam_regress 有 8 条一直是红的，改！！！」）
     * ------------------------------------------------------------
     * 病根：**地表模式下 setZoom 完全无效**。
     *   地表机位的距离由 `_surfCamDist` 驱动（那是滚轮路径写的），
     *   而 setZoom 只写 `camO.dist` / `_zoomTarget` —— 于是"设了 0.55 档，
     *   相机还站在人身后 6 米"（实测 alt 停在 8.99 不动）。
     *   受影响的是所有**程序化设高**：滑块、外部定位、探针、以及"回到全景"。
     * 修法不改退出逻辑，只喂它该看的那个数：目标离地超过切模式高度时，
     *   把 `_surfCamDist` 推过 SURF_EXIT_D —— 下一帧 placeCamera 按原有
     *   距离判据自然退出，并走它已有的"半径对齐"同步块（无跳变）。
     * ============================================================ */
    try {
      /* 地表机位距离 `_surfCamDist` 是**唯一**驱动地表后退的量（滚轮走它）。
         setZoom 必须同步喂它，否则"设了 50m，相机还贴在 11m"（实测）。
         直接设成目标离地（封顶 SURF_CAM_DIST）：超过 SURF_EXIT_D 时，
         placeCamera 的既有距离判据会退出地表，并从视觉半径继续升 —— 无跳变。 */
      var _agZ = Math.max(0, _tz - R);
      if (M._surf) {
        M._surfCamDist = Math.max(M.SURF_CAM_MIN_DIST || 0.6,
          Math.min((M.SURF_EXIT_D || 30) - 1, _agZ));
        if (_agZ > (M.SURF_EXIT_D || 30)) {
          M._surfCamDist = M.SURF_CAM_DIST || 34;       /* 明确"退到最远"，交给距离判据 */
          M._surfExitHold = 1; M._surfExitAt = Date.now();
        }
      }
    } catch (eZS) { }
    if (GAME.ui && GAME.ui.renderMapCanvas) GAME.ui.renderMapCanvas();
    return frac;
  };

  /* 地块 → 行政归属（省/市/区）；vi = 地块顶点索引 */
  M.regionAt = function (vi) {
    var S = M._settle; if (!S || !S.table || vi == null) return null;
    var T = S.table, pi = S.provOf[vi], mi = S.marketOf[vi], di = S.districtOf[vi];
    if (pi < 0) return null;
    return {
      prov: T.prov[pi] ? T.prov[pi].name : '', market: (mi >= 0 && T.market[mi]) ? T.market[mi].name : '',
      district: (di >= 0 && T.district[di]) ? T.district[di].name : '', provIndex: pi, marketIndex: mi, districtIndex: di
    };
  };
  /* 行政中心城（旧都/省府/市府/区）by 格坐标 */
  M.admCityAt = function (x, y) {
    var list = M.admCities; if (!list) return null;
    for (var i = 0; i < list.length; i++) if (list[i].x === x && list[i].y === y) return list[i];
    return null;
  };
  /* ============================================================
   * v152（老板：「球面是可活动区域，玩家在上边直接走动」）
   * ------------------------------------------------------------
   * 前传的相机不再"总览一颗球"：
   *   · `centerOn` 把镜头对准君主所在的格；
   *   · 之后把距离**压到近地**（`R + 2.2×HSC` 量级 ≈ 一格占屏幕 1/6），
   *     玩家就像站在地表上——点哪个方向就走过去。
   * 正式阶段仍可滚轮拉回总览（ZOOM_MAX 不变）。
   * ============================================================ */
  /* v152: screen position of a cell centre -- same camera the raycaster uses.
     Exposed so scripts/players can aim at a specific hex. */
  M.screenOfCell = function (ci) {
    var c = _tileCells && _tileCells[ci];
    if (!c || !c.pos || !cam) return null;
    var v = new THREE.Vector3(c.pos[0], c.pos[1], c.pos[2]).project(cam);
    var cv = (GAME.ui && GAME.ui.canvasEl) ? GAME.ui.canvasEl() : null;
    var cvEl = cv || (typeof document !== 'undefined' ? document.getElementById('mapCanvas') : null);
    if (!cvEl) return null;
    return { x: (v.x * 0.5 + 0.5) * cvEl.width, y: (-v.y * 0.5 + 0.5) * cvEl.height, behind: v.z > 1 };
  };
  /* ============================================================
   * v92.241b（老板：「相机支点变成开局创建的人物了」）
   * ------------------------------------------------------------
   * 病根：`M._focus` 一旦被前传 `focusOnCell` 写上，**全仓没有任何地方清它**
   *   （v152 起就只有 setter，没有 clearer）。于是：
   *     · 前传期绕"脚下那一格"转 —— 这是设计（贴地跟随）；
   *     · **前传结束/立城之后仍然绕那一格转** —— 这是 bug：玩家以为相机的支点被人物绑住了；
   *     · 点「回本城」走 `centerOn`（它只改 yaw/pitch/dist，不清 focus）→ 依旧绕旧格。
   * 修法：给一个唯一出口 `clearFocus()`，并在三条路径上自动清：
   *     ① 滚轮拉远 / 缩放条拉远（玩家明确想看全貌）；
   *     ② 前传已结束（render 里检测到 prologue 关掉）；
   *     ③ `centerOn`（回本城/回灰烬城/看某格）。
   * 另加 `M.camFree`：玩家一旦主动拉远，前传的"跟随"就不再抢镜头，
   * 直到他再次拉近 / 显式 `focusOnCell(ci, true)`。
   * ============================================================ */
  /* v92.242：支点已删除 —— 这两个只剩**兼容壳**（旧调用点还能调，语义变成"什么都不锁"）。 */
  M.camFree = false;
  M.clearFocus = function (opts) {
    M._focus = null; M._pendingFocus = null;
    if (opts && opts.dist != null) { _zoomTo(Math.max(M.ZOOM_MIN, Math.min(M.ZOOM_MAX, opts.dist))); }
    if (GAME.ui && GAME.ui.renderMapCanvas) GAME.ui.renderMapCanvas();
    return false;
  };
  /* 对准某一格：只改**朝向**和距离（距离仍从球心算），不设任何支点。
     "贴地看这一格" = 相机悬在它正上方 R + 1.5×HSC 处、看向球心。 */
  M.focusOnCell = function (ci, force) {
    if (M.camFree && !force) return false;          /* 玩家拉远过 → 不抢镜头 */
    if (force) M.camFree = false;
    var c = _tileCells && _tileCells[ci];
    if (!c || !c.dir) { M._pendingFocus = ci; return false; }
    M._pendingFocus = null;
    var d = c.dir;
    camO.yaw = Math.atan2(d[0], d[2]);
    camO.pitch = Math.max(-1.55, Math.min(1.55, Math.asin(Math.max(-1, Math.min(1, d[1])))));
    /* v158.42：贴地看这一格走平滑跳转，高度连续（不直接写 dist，否则战略视野啪一下砸到地表）。 */
    _zoomTo(R + HSC * 1.5);                       /* ≈ 一格半的视距（站在这一格上方）*/
    M._focus = null;
    if (GAME.ui && GAME.ui.renderMapCanvas) GAME.ui.renderMapCanvas();
    return true;
  };

  /* ============================================================
   * v153（老板：「给一个人类模型，可以在星球地表上逐格移动 · 3D 的」）
   * ------------------------------------------------------------
   * 一个**程序化小人**（没有外部模型文件 —— 纯 box 拼装，零加载）：
   *   身体 / 头 / 两条腿 / 两条手臂；脚底贴在**该格自己的地形高度**上，
   *   并且**人站直的方向 = 该格的法线**（球面上"上"是变化的）。
   * 谁站上去：
   *   · 前传：君主（金色小人，跟着 `prologue.pos` 一格格走）；
   *   · 正式阶段：当前城所在格（蓝色小人，代表"你在这儿"）；
   *   · 玩家在地图上"指认待机格"（`GAME.state._standCi`）→ 银色小人。
   * 换格时**只移动**，不重建（重建会闪）；改格数/换星球才 disposal 重建。
   * ============================================================ */
  var figRoot = null, figCache = {};
  var figLastT = (typeof Date.now !== 'undefined') ? Date.now() : 0;   /* 骨骼角色每帧 mixer 推进用 dt 时钟 */
  M._standVer = '';
  /* ============================================================
   * v158.33 · 脚步尘土（老板「半分用户体验都没有」）
   * ------------------------------------------------------------
   * 走路只有腿在摆、脚下什么都没有 —— 这是"贴地滑行"最后的破绽：
   * 真人每一步都会踢起一点土，哪怕只是淡淡一团。
   * 做法：8 个 Sprite 的池子，每"半步"（相位跨 π）在脚下生成一个，
   *   0.55 秒内放大 1.4 倍、淡出到 0。只在走起来时生成（站着不冒烟）。
   * 不用粒子系统：8 个 Sprite 就是 8 个 draw call，比 `Points` 还好调。
   * ============================================================ */
  var _dustPool = null, _dustTex = null, _dustNext = 0;
  function _dustInit() {
    if (_dustPool) return true;
    if (!scene || !THREE) return false;
    try {
      var cv = document.createElement('canvas');
      cv.width = 64; cv.height = 64;
      var cx = cv.getContext('2d');
      var gdc = cx.createRadialGradient(32, 32, 2, 32, 32, 30);
      gdc.addColorStop(0, 'rgba(216,203,170,0.9)');
      gdc.addColorStop(0.5, 'rgba(200,184,152,0.38)');
      gdc.addColorStop(1, 'rgba(200,184,152,0)');
      cx.fillStyle = gdc; cx.fillRect(0, 0, 64, 64);
      _dustTex = new THREE.CanvasTexture(cv);
      _dustPool = [];
      for (var i = 0; i < 8; i++) {
        var sp = new THREE.Sprite(new THREE.SpriteMaterial({
          map: _dustTex, transparent: true, opacity: 0, depthWrite: false
        }));
        sp.visible = false;
        sp.scale.setScalar(0.6);
        scene.add(sp);
        _dustPool.push({ s: sp, t: -1, sc: 1 });
      }
    } catch (eD0) { _dustPool = null; return false; }
    return true;
  }
  function _dustSpawn(pos, sc) {
    if (!_dustInit() || !pos) return;
    var it = _dustPool[_dustNext % _dustPool.length];
    _dustNext++;
    it.t = 0;
    it.sc = sc || 1;
    /* 抬高 0.35 米：贴地（0.06）会被地形面片挡住，实测截图里完全看不到 */
    it.s.position.set(pos.x, pos.y + 0.35, pos.z);
    it.s.visible = true;
    it.s.material.opacity = 0.62;
    it.s.scale.setScalar(0.8 * (sc || 1));
  }
  function _dustTick(dt) {
    if (!_dustPool) return;
    for (var i = 0; i < _dustPool.length; i++) {
      var it = _dustPool[i];
      if (it.t < 0) continue;
      it.t += dt;
      var k = it.t / 0.55;
      if (k >= 1) {
        it.t = -1; it.s.visible = false; it.s.material.opacity = 0;
        continue;
      }
      it.s.material.opacity = 0.55 * (1 - k) * (1 - k);
      it.s.scale.setScalar((0.8 + k * 1.9) * (it.sc || 1));
    }
  }
  function makeFigure(color, scale, actorName) {
    var g = new THREE.Group();
    var mat = new THREE.MeshBasicMaterial({ color: color });
    var dark = new THREE.MeshBasicMaterial({ color: 0x2a2f38 });
    /* v153c：头用肤色、身体用阵营色 —— 俯视时也能一眼认出"这是个人" */
    var skin = new THREE.MeshBasicMaterial({ color: 0xe8c39a });
    var body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.62, 0.26), mat);
    body.position.y = 0.62;
    var head = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), skin);
    head.position.y = 1.06;
    var legL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.32, 0.16), dark);
    legL.position.set(-0.11, 0.16, 0);
    var legR = legL.clone(); legR.position.x = 0.11;
    /* v158.33：手臂原来和躯干**同一个材质** —— 从背后看跟身体连成一块，
       摆动完全看不出来（截图确认：整个人就是一根橙条）。用略深的同色系分开。 */
    var armMat = new THREE.MeshBasicMaterial({ color: color });
    try { armMat.color.multiplyScalar(0.72); } catch (eAM) { }
    var armL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.5, 0.13), armMat);
    armL.position.set(-0.27, 0.66, 0);
    var armR = armL.clone(); armR.position.x = 0.27;
    g.add(body, head, legL, legR, armL, armR);
    g.userData.legs = [legL, legR];
    /* v158.33（老板「我只是想要人物操纵感」）：手臂和躯干也要能被动画驱动。
       原来建了手臂就没人再用 —— 走路只有腿在摆，上半身整个是块木板。 */
    g.userData.arms = [armL, armR];
    g.userData.torso = body;
    g.userData.baseScale = scale || 1;
    /* v2026xxxx：骨骼角色替身（序章君主用 RobotExpressive 作示范）。
       加载成功后挂到 g 上、缩放对齐方块人高度、隐藏方块人；失败则留方块人兜底。 */
    if (actorName && GAME.gltf && GAME.gltf.Actor) {
      var pa = new GAME.gltf.Actor({ name: actorName });
      pa.load(function (a) {
        if (!a || !a.root) return;
        a.root.scale.setScalar(1.2);        /* 归一化身高 1.0 → 对齐方块人 ~1.2 */
        g.add(a.root);
        g.userData.actor = a;
        g.children.forEach(function (c) { if (c !== a.root) c.visible = false; });
      });
    }
    g.scale.setScalar(scale || 1);
    return g;
  }
  /* 把一个小人摆到某格上：脚贴地形、身体沿法线站直 */
  function placeFigure(g, ci) {
    var c = _tileCells && _tileCells[ci];
    if (!c || !c.dir) return false;
    var d = c.dir;
    /* ⛔ v160.3 修（老板「地图中有人物存在，但是透明的」）：旧口径是
       `R + sphElev(d)*HSC + 0.55` —— 按**自然地形**落位再加"半个身位"，
       而玩家踩的是**砖顶**（R + 砖高 + SURF_PLIFT）。实测城格 23239：
         figureR = 309.869 ｜ surfTopR = 310.400 ｜ **delta = −0.531m**
       → 人整个沉到地表层网格下面（方块人只有 0.6m 高，半个头在地表色里），
       而地表层在 40~70m 高度区间本身就是半透明的（op≈0.67），
       于是"人还在、但看上去是透明的"。
       现在与 placeFigureAtDir / 相机 / 放置共用 M.surfTopAt（可站立表面唯一出口），
       +0.02 只做抗 z-fighting 余量。 */
    var _top0 = 0;
    try { _top0 = M.surfTopAt(d) || 0; } catch (ePF) { _top0 = 0; }
    var rr = (_top0 || (R + Math.max(0, sphElev(d)) * HSC)) + 0.02;
    g.position.set(d[0] * rr, d[1] * rr, d[2] * rr);
    /* v156.19：姿态统一走 surfaceQuat（+Y→径向，转身绕**局部**竖轴）。
       原来这里用 g.rotateY() 其实是对的（局部轴），但两处写法不一容易再踩坑，
       收敛成一个出口：给了 yaw 就自转，没有就正面朝南（+Z）。 */
    applyQuad(g.quaternion, d, ci % 360);
    g.userData.baseQ = g.quaternion.clone();
    return true;
  }
  /* v158.0（P0）：placeFigure 的**连续 dir 版兄弟**。
     ⚠️ 不能每帧调 teleportTo / buildFigures —— 那会整组 dispose+重建小人；
     这里只挪不重建，姿态仍走 applyQuad（+Y 对齐格法线），与旧落座口径逐位一致。 */
  function placeFigureAtDir(g, d, yawDeg, airH) {
    if (!g || !Array.isArray(d) || d.length < 3) return false;
    var L = Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]) || 1;
    var u = [d[0] / L, d[1] / L, d[2] / L];
    /* v158.67（老板「人物不是走在地面上，而是飞进来的，底下留空」）：
       旧版 +0.55 是"半个身位"的偏移 —— 但 makeFigure 的脚底几何就在 y=0
       （腿 y=0.16、高 0.32 ⇒ 底边 0），再加 0.55 就是整个人悬空 55cm。
       实测 groundGap 恒 0.55。改成 +0.02（一个抗 z-fighting 的贴地余量）。
       v158.71（老板「人沉进地面了」）：改成 +0.02 后才暴露出真问题 ——
       旧代码按 `sphElev`（自然地形）落位，而玩家踩的是**地砖顶面**
       （+SURF_PLIFT）。实测脚底比砖面低 0.278m，整个人陷进地里半条腿。
       现在统一走 M.surfTopAt（可站立表面唯一出口），+0.02 只做 z-fight 余量。 */
    /* v158.73：第 4 参数 = 跳跃/飞行包的离地高度（只有玩家自己会被传） */
    var rr = (M.surfTopAt(u) || (R + Math.max(0, sphElev(u)) * HSC)) + 0.02 + (+airH || 0);
    g.position.set(u[0] * rr, u[1] * rr, u[2] * rr);
    applyQuad(g.quaternion, u, yawDeg || 0);
    if (g.userData.baseQ) g.userData.baseQ.copy(g.quaternion);
    else g.userData.baseQ = g.quaternion.clone();
    return true;
  }
  /* ⛔ v158.36 移除：animateFigureWalk（原 v158.20 的走路动画函数）。
     病因：v158.32 给它加了 `avOut.spd` 读取却没加形参 —— 键盘走路走的是
     syncAvatarFigure（有参）所以全绿，只有「点一下自动走过去」这条玩家真实
     路径（stepWalkTo）会抛 ReferenceError: avOut is not defined。
     去向：走路动画唯一出口 = M.syncAvatarFigure(dt, avOut)（v158.33 起就
     已实现手臂/躯干/腿相位全套），stepWalkTo 与 followAvatar 都改调它。 */

  function buildFigures() {
    if (figRoot) { scene.remove(figRoot); figRoot = null; }
    figCache = {};
    figRoot = new THREE.Group();
    scene.add(figRoot);
    /* 尺寸：一格的世界宽度随格数变，小人取"格宽的 1/3" —— 40962 时约 1.7 单位 */
    var cellW = (4 * Math.PI * R * R / Math.max(1, (_tileCells || []).filter(Boolean).length)) || 1;
    cellW = Math.sqrt(cellW);
    /* v158.44（老板「人太大又太小了……在地面时，人甚至应该小于树才对」）：
       基准比例上限从 5.0 收紧到 **1.45** —— 方块人几何高 1.2，1.45× ≈ 1.74 米，
       而最矮的树也有 2.7 米（树干 1.0+树冠 2.4，缩放 0.78 起）—— 地面人恒小于树。
       高空"看不见"不靠基准比例解决，改由 _figScaleTick 按屏占比动态放大（下方）。 */
    /* v158.46（老板「人小一点好了，整个比例尺相应就大了」）：上限 1.45 → **1.0**
       —— 人 1.2 米 ≈ 最矮树（2.7m）的一半，山/城/星球相对人物更显体量；
       高空可见性仍由屏占比固定缩放（FIG_SCREEN_FRAC）兜住，不因缩小而看不见。 */
    /* v158.46d（老板「人还是太高了，再一半」）：上限 1.0 → **0.5**
       —— 人 0.6 米 ≈ 最矮树的 1/4，格子/城池/山体相对人更显庞大；
       高空屏占比固定缩放不受影响（base 只是下限）。 */
    var sc = Math.max(0.4, Math.min(0.5, cellW * 0.45 / 1.2));
    var who = [];
    /* ⛔ v157.85：前传的「金色君主人偶」分支已删 —— 现在一律画当前城市。 */
    var pc = GAME.currentCity && GAME.currentCity();
    if (pc && pc.ci != null) who.push({ ci: pc.ci, color: 0x8fd4ff, scale: sc, key: 'city' });
    var stc = M.playerCi();                    /* v158.22：唯一位姿出口（含开局补锚） */
    /* v158.7：玩家小人（待机格）回到**真实比例**（与城市小人同 scale）。
       原 v157.96 为「老板说从没看见过小人」而放大 ×3.2 + 加青色光环；
       现老板反馈「大地图人物比城市还大」，收回放大与光环，只留金色小人本身。 */
    if (stc != null && stc >= 0) who.push({ ci: stc, color: 0xffd76a, scale: sc, key: 'stand' });
    who.forEach(function (w) {
      var g = makeFigure(w.color, w.scale, w.actor);
      if (!placeFigure(g, w.ci)) return;
      g.userData.ci = w.ci;                 /* v157.99：拾取时据此反查所在格 */
      /* ============================================================
       * v158.20（老板「只提示人物位置」）—— 玩家小人脚下一圈光环。
       * ------------------------------------------------------------
       * v157.96 曾给小人"放大 ×3.2 + 青色光环"，v158.7 因为"大地图人物比城市还大"
       * 把**两样一起**收了 —— 但真正让人"比城还大"的是放大，光环只是标记。
       * 现在单独把**光环**加回来、模型比例一点不动：战略视角下远远就能找到自己。
       * ============================================================ */
      if (w.key === 'stand') {
        var ring = new THREE.Mesh(
          new THREE.RingGeometry(0.52, 0.68, 28),
          new THREE.MeshBasicMaterial({ color: 0xffc94d, transparent: true, opacity: 0.85,
            side: THREE.DoubleSide, depthWrite: false })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.03;
        ring.name = 'standRing';
        ring.userData.noPick = true;        /* 别让光环抢走"点小人"的射线 */
        g.add(ring);
      }
      figCache[w.key] = { g: g, ci: w.ci };
      figRoot.add(g);
    });
  }
  /* ============================================================
   * v157.96：**传送到某格**（地块面板的「⤓ 传送」按钮调它）
   * ------------------------------------------------------------
   * 语义：把"玩家所在格"设为 ci —— 也就是银色/金色那个玩家小人站过去。
   * 只动 `state._standCi` 一个字段；渲染侧靠 `_standVer` 变化重建（换格只挪不重建闪）。
   * ============================================================ */
  M.teleportTo = function (ci) {
    ci = ci | 0;
    M._spd = 0;                    /* v158.32：传送必须清速度，否则落地点会先"滑"一段 */
    M._lastWd = null;              /* v158.35：方向也要清，否则落地会先沿旧方向滑一下 */
    if (!(_tileCells && _tileCells[ci])) return false;
    if (!GAME.state) return false;
    var d = _tileCells[ci].dir;
    /* v158.17：**街区态下换格必须先撤街区**。
       否则会出现"人已经传到野地、街区还亮着"的错位态 —— 相机仍在城格局部空间、
       D.pos 还是那条街，而位姿已经在几格之外（实测把「回本城」挡成了空操作：
       gotoXY 看到 D.active && D.ci === ci 以为"我已经在这儿"，其实人早走了）。
       `snapshot = null` 是为了别让 240ms 后那次"还原旧位姿"把人拽回原处。 */
    var _D = GAME.district;
    if (_D && _D.active && _D.ci !== ci && _D.exit) {
      _D.snapshot = null;
      _D.exit();
      if (GAME.ui && GAME.ui.renderDistrictHud) GAME.ui.renderDistrictHud(false);
    }
    /* v158.0：格锚传送必须同步连续位姿 —— 否则"传送过去人没动"。 */
    M.setPlayerPose({ dir: [d[0], d[1], d[2]], h: M._groundAtUnit(d), yaw: 0, v: [0, 0, 0], ci: ci });
    M._standVer = '';                    /* 强制下一帧重建到新格 */
    return true;
  };
  M.playerCi = function () {
    var st = GAME.state;
    if (!st) return -1;
    /* v158.22：读侧也走一次迁移 —— 开局 `_avatar`/`_standCi` 都是空的，
       而这里过去只读不补，真实玩家 `playerCi` 恒 -1（图上没有人）。
       迁移本身幂等（`_avatar` 齐了就直接返回 0）。 */
    if (GAME.migrateAvatar158) { try { GAME.migrateAvatar158(st); } catch (eMg) { } }
    return (st._standCi != null) ? st._standCi : -1;
  };

  /* ============================================================
   * v158.22（老板「星露谷不就是场景样板吗，操控一小人走在地面上这么难？」）
   * 地表跟随相机 —— 星露谷角度
   * ------------------------------------------------------------
   * 为什么不复用 followAvatar：
   *   那套是 v158.0 的"贴脸第三人称"（FOLLOW_DIST=6 · 俯角 15°），老板连说两轮
   *   "像老年痴呆 / 莫名其妙"，v158.20 已把它的玩家入口退役。
   *   星露谷那套不是"眼睛长在脑后"，而是**镜头站在角色斜上方、看着角色**：
   *     距离 28 米 · 仰角 ≈ 50° —— 自己看得见，周围能点的地也看得见。
   *
   * 只读位姿（M.playerPose / M.playerCi），一个字段都不写。
   * 平台层以 `camO.dir` 为中心重建，所以 placeCamera 开头会把 camO 对齐玩家；
   * 这里只负责把"最终机位"摆到玩家斜上方。
   * ============================================================ */
  /* v158.33（老板「半分用户体验都没有」）：26 米时角色只有 **25 像素高** ——
     摆臂、尘土、前倾这些全都白做，玩家根本看不见。拉近到 16 米：
     角色约 40 像素、视野约 3.7 格（底栏写的就是「视野 4 格」），
     这才是"能看见自己在走"的距离。 */
  /* v158.77：16 → 34。老板要"滚轮能一路退到升空"，16m 退到顶时人还占半个屏幕，
     再滚就没反应（那就是他说的"卡住"）。34m 时人已经很小，正好接轨道。 */
  /* ============================================================
   * v159.1（老板「开不进星球」· cam_regress 长期红）
   * ------------------------------------------------------------
   * 34 / 30 这一对**自相矛盾**：进地表时 sd 被对齐到"当前视觉高度"（可到 55），
   *   而退出阈值只有 30 —— 刚进来就判"退到最远"，下一帧又被弹出去，
   *   形成 55↔40 的进退拉锯（实测视线在拉锯里翻 51°，玩家读成"进不去"）。
   * 现在把两者都提到**混合带上沿之上**（CAM_BLEND_HI=62）：
   *   进来时 sd 最高 64 → 不触发退出；要退出必须继续往外滚到 64 以上，
   *   与"62m 切回轨道"同一条线，不再自我触发。
   * 代价：地表态可以后拉到 64m 才转轨道（原来是 30m）—— 这正好是老板要的
   *   "近地也能往后退看全景"，且这个区间由混合带负责平滑视线。
   * ============================================================ */
  M.SURF_CAM_DIST = 34;        /* 地表机位最远距离（米）——超过 SURF_EXIT_D 即转轨道 */
  M.SURF_EXIT_D = 30;          /* 退出地表态的机位距离（m）：由滚轮直接驱动，不靠滞后阈值 */
  /* ⛔ v159.1 试过把这两个提到 70/64（想用"加大距离"消除进地表的截断跳变）——
     回滚：sd 是**人身后距离**，不是离地高度。sd=63 时相机离地只有 ~12m
     （俯角把视线压到脚下），于是"滚到 64 才退地表"变成**根本退不出去**，
     F3 要的"离地 62m"永远到不了。真正的解法在别处，已落地三条：
       ① 进地表 sd 封顶 SURF_EXIT_D−1（不自我触发退出）② `_surfExitHold` 时间窗
       ③ 朝向 3°/帧限幅（跨带不再一帧翻过去）。 */
  M._surfCamDist = null;       /* v158.47：地表相机距离基准（滚轮连续调，16 ↔ 3.2m）；
                                  运行时态不入档，懒初始化为 SURF_CAM_DIST */
  /* v158.63（老板「地面时右键怎么把飞行器方向转了，调整相机观察飞行器的视角」）：
     检视飞行器 = 锚点换成机体、相机绕机体转。距离固定 13m（机体 4m 长，
     13m 外占屏约 1/6，既不贴脸也看得清轮廓），滚轮不参与。 */
  M.SURF_INSPECT_DIST = 13;
  M.SURF_INSPECT_R = 14;       /* 人在 14m 内右键才算"看机"，再远是正常环顾 */
  M.SURF_INSPECT_PX = 56;      /* v158.73：还要鼠标**指着机体**（屏幕像素半径） */
  /* ============================================================
   * v158.73：机体在屏幕上的位置（检视判定用）
   * ------------------------------------------------------------
   * 用屏幕距离而不是射线：机体是 4m 长的锥体，14m 外投射到屏幕上只有几十像素，
   *   射线在边缘很容易打空；而"鼠标离它多少像素"正是玩家的直觉。
   * 返回 {x, y, vis}；vis=false 表示机体不在场/在相机背后（此时一律不检视）。
   * ============================================================ */
  M._shipScreenXY = function () {
    var f = M._fly;
    if (!f || !f.pos || !f.head || !cam || !cam.position) return null;
    var ph = f.phase || 'cruise';
    if (!(f.active || ph === 'landed' || ph === 'dock' || ph === 'boarded')) return null;
    /* 先转到相机空间判"在不在前面"：THREE 的 project() 对**相机背后**的点
       会给出翻转的 NDC（实测 y≈10398），只判 z>1 拦不住。
       相机看向 -Z，所以 vc.z 必须 < -near。
       ⚠️ 必须**自己刷** matrixWorldInverse：它只在 renderer.render 内部更新，
       鼠标事件里读到的可能是上一帧/未初始化（实测恒等矩阵 → 投影爆到 10399）。 */
    try {
      cam.updateMatrixWorld();
      cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    } catch (eMW) { }
    var wp = _flyVec(f.pos);
    var vc = wp.clone().applyMatrix4(cam.matrixWorldInverse);
    if (!isFinite(vc.z) || vc.z > -0.5) return null;
    var v = wp.clone().project(cam);
    if (!isFinite(v.x) || !isFinite(v.y) || v.z < -1 || v.z > 1) return null;
    /* 画布就是 R3.domElement（ensure() 里创建的那张）——直接用它的 CSS 尺寸，
       缩放到面板里时 clientWidth 才是"屏幕上真实多大"。 */
    var el = (R3 && R3.domElement) || null;
    var W = (el && el.clientWidth) || 1280, H = (el && el.clientHeight) || 800;
    var ox = (el && el.getBoundingClientRect) ? el.getBoundingClientRect().left : 0;
    var oy = (el && el.getBoundingClientRect) ? el.getBoundingClientRect().top : 0;
    return { x: ox + (v.x * 0.5 + 0.5) * W, y: oy + (-v.y * 0.5 + 0.5) * H };
  };
  M._shipUnderPoint = function (px, py) {
    var s = M._shipScreenXY();
    if (!s) return false;
    var r = (M.SURF_INSPECT_PX || 56);
    return (px - s.x) * (px - s.x) + (py - s.y) * (py - s.y) <= r * r;
  };
  /* v158.63：地面长按左键 → 指引航向的判定时长（毫秒）。短于它是点击/拖动。 */
  M.GUIDE_HOLD_MS = 550;
  /* v158.39（老板「向上看时……相机与人的距离缩短，最终在眼睛与地面之间」）：
     旧版距离恒 16m：右键上拖只把仰角从 1.0 压到 0.42，相机仍在 2.8m 高空、离人 16m，
     观感是"镜头越仰越远"。现在距离随仰角连续收缩，最低到 3.2m；
     配合最低仰角 0.06rad（3.4°），镜头落在眼高与地面之间，且始终离地 > 0。 */
  M.SURF_CAM_MIN_DIST = 3.2;   /* 滚轮最近档（>CAM_EYE_D 时是正常过肩） */
  /* v158.69（老板「观景点位时甚至可以人眼即相机」）：滚轮再往里拉到 1.2m
     以下就吸附"人眼"机位（0.35m、看不到自己、视野全给景物）。 */
  M.CAM_EYE_D = 1.2;
  /* v158.69：跨机位过渡时长（s）。0.32 是"看得见镜头在动、但不拖沓"的值；
     再长会让下机/登机显得迟疑，再短就是硬切。 */
  M.CAM_TWEEN_T = 0.32;   /* 抬头到最低仰角时的相机距离 */
  M.SURF_CAM_EL_MIN = 0.06;    /* 3.4°：再低就没法保证不穿地 */
  M.SURF_CAM_EL_MAX = 1.35;    /* 77°：原上限不动 */
  M.SURF_CAM_GROUND_GAP = 0.12;/* 相机底部离玩家脚下地面的硬下限（米），保证"眼睛与地面之间" */
  /* ============================================================
   * v158.60（老板「在斜坡处，改变相机角度仍然会出现地底下的画面，穿模」）
   * ------------------------------------------------------------
   * 取证：61.6° 陡坡上绕一圈 × 5 档仰角共 60 个角度，**60/60 全部穿模**
   *   （相机周边 1~2m 处的地形比机位径向低 **−2.5m**）。
   * 根因：旧硬闸只保证**机位中心这一点**离坡面 0.12m，而相机 near 平面
   *   = max(1, d·0.002) ≈ 0.6~1.74m —— 斜坡上周边 2m 内的地形远高于相机，
   *   近裁剪面直接扎进坡体，画面下半透出地形内部（看着就是"地底"）。
   * 改法：把"点"改成"**区域包络 + 净空**"——在机位周围十字采样地形，
   *   按局部坡度换算需要的径向高度（净空/正割），不足就沿锚点径向抬。
   *   净空取值与 near 联动（max(CLEAR, near×1.25)），near 变大也不会失守。
   * ============================================================ */
  M.SURF_CAM_CLEAR_MAX = 6;    /* 净空抬升上限（米）：收缩兜底时的最大抬升 */
  M.SURF_CAM_EL = 1.0;         /* 初始仰角（弧度）≈ 57° */
  M._surfOrbitYaw = 0;         /* 绕过角色一圈（右键拖） */
  M._surfCamE1 = null;         /* 水平基准，进地表定一次、之后固定（走动时画面不旋转） */
  /* ============================================================
   * v158.26（老板「为啥移动整个世界都在动，而不是相机+人物移动」）
   * ------------------------------------------------------------
   * 病根是**硬跟随**：每帧 `cam.position = 玩家位置 + 固定偏移` + `lookAt(玩家)`，
   * 于是玩家永远钉在画面正中、一像素不动 —— 走动时唯一在动的只有背景。
   * 观感就是"世界在搬运，人没走"。
   *
   * 现在给镜头锚点一个**时间常数**：走动时锚点落后玩家约 `速度×LAG`，
   * 玩家因此真的会在画面里往前挪一段；停下后 0.07s 迅速归位
   * （静止时不长时间自漂 —— v157.34 的"停手画面自己动"是被否过的）。
   *
   * 只改**镜头锚点**，不改位姿、不改世界坐标：世界依旧是静止的参照物。
   * ============================================================ */
  M.SURF_CAM_LAG = 0.26;       /* 走动中：锚点时间常数（秒）→ 4.5m/s 时落后约 1.2 米 */
  /* ⛔ v158.49：SURF_CAM_LAG_STOP（停下 0.07s 快速归位）退役 —— 那会把人拽回画面，
     违反「从哪里变动高度就落到哪个位置」（落点=指向处，玩家不动锚点不动）。 */
  M._surfCamAnchor = null;     /* 镜头锚点（世界坐标，初始=相机指向点；玩家移动时滞后跟随） */
  /* ============================================================
   * v158.60：**机位区域净空**（斜坡穿模的根治）
   * ------------------------------------------------------------
   * 只校验机位中心离地多少是错的 —— 相机不是一个点，它有 near 平面和
   *   视锥下缘。斜坡上中心离坡 0.12m 时，周边 2m 处的地形已经高出相机
   *   2.5m（实测），近平面必然切进坡体。
   * 这里做三件事：
   *   ① 在机位周围**十字采样**（两环：0.7×clear、1.4×clear），取地形包络
   *      `gmax` 与极差，估出局部坡度；
   *   ② 需要的**径向**高度 = gmax + clear / cos(坡度)（径向与坡法线夹坡度角）；
   *   ③ 不足就沿锚点径向抬，迭代 2 次（抬升会改方向，包络要重采）。
   * 抬升上限 SURF_CAM_CLEAR_MAX，防极端地形把相机甩到天上。
   * ⚠️ 采样必须走 M._groundAtUnit（唯一地形出口），不许另算 heightAt。
   * ============================================================ */
  /* ============================================================
   * v158.60：**视线收缩**（坡脊夹在锚点与相机之间 → 看到坡背面/透空）
   * ------------------------------------------------------------
   * 净空抬升解决"近平面切坡"；但如果坡脊横在锚点与相机中间，画面上半会
   *   出现坡的背面（FrontSide 被剔除 → 透出天空或另一侧地形，观感就是
   *   "地底/空洞"）。标准做法是沿视线从锚点外走，遇到贴坡就把相机收到
   *   该点之前 —— 宁可贴近人物，也不让坡挡在中间。
   * ⚠️ 与 `_ok50` 分工：`_ok50` 只看机位与侧向（防机身嵌进坡），这里看
   *   **整条视线**。两者都要，缺一条就会剩一类穿模。
   * ============================================================ */
  /* ============================================================
   * v158.60：**机位求解**（唯一入口，替代收缩/抬升两条独立补丁）
   * ------------------------------------------------------------
   * 输入：A（锚点）、want（期望机位）、up（锚点径向）
   * 输出：{ pos, pulled, lift }
   * 判据（三项全过才算可用）：
   *   ① 机位本体 margin ≥ 0.25（不埋土）
   *   ② 近平面 3×3 margin ≥ 0.2（近裁剪面不切坡 —— 这是"看到地底"的直接成因）
   *   ③ 路径每 0.6m 采样 margin ≥ 0.05（坡脊不挡在中间）
   * 从远到近扫；全不可行 → 沿径向抬升到锚点上方，再复检（特写兜底）。
   * ⚠️ 地形只走 M._groundAtUnit（唯一出口）。
   * ============================================================ */
  function _surfCamFit(A, want, up) {
    var near = 1, fov = 42;
    try {
      if (M._cam && isFinite(M._cam.near)) near = Math.max(0.4, +M._cam.near);
      if (M._cam && isFinite(M._cam.fov)) fov = +M._cam.fov;
    } catch (eF60) { }
    var half = Math.tan(fov * Math.PI / 360) * near;
    function marginOf(q) {
      var l = q.length() || 1;
      return l - (M.R + (M._groundAtUnit([q.x / l, q.y / l, q.z / l]) || 0));
    }
    function okAt(q) {
      if (marginOf(q) < 0.25) return false;
      var fwd = A.clone().sub(q);
      if (fwd.lengthSq() < 1e-8) return false;
      fwd.normalize();
      var rt = new THREE.Vector3().crossVectors(fwd, up);
      if (rt.lengthSq() < 1e-6) rt.crossVectors(fwd, new THREE.Vector3(0, 1, 0));
      if (rt.lengthSq() < 1e-6) rt.set(1, 0, 0);
      rt.normalize();
      var upF = new THREE.Vector3().crossVectors(rt, fwd).normalize();
      var nearC = q.clone().addScaledVector(fwd, near);
      for (var sx = -1; sx <= 1; sx++) {
        for (var sy = -1; sy <= 1; sy++) {
          var p2 = nearC.clone().addScaledVector(rt, sx * half).addScaledVector(upF, sy * half);
          if (marginOf(p2) < 0.2) return false;
        }
      }
      return true;
    }
    function pathOk(t) {
      var n = Math.max(2, Math.ceil(t / 0.6));
      for (var i = 1; i <= n; i++) {
        var q = A.clone().lerp(want, i / n);
        if (marginOf(q) < 0.05) return false;
      }
      return true;
    }
    var dv = want.clone().sub(A);
    var len = dv.length();
    if (len < 0.8) return { pos: want, pulled: false, lift: 0 };
    dv.multiplyScalar(1 / len);
    /* 从远到近：先保视角（远），不行再收 */
    var best = -1;
    for (var t = len; t >= 0.9; t -= 0.35) {
      var q = A.clone().addScaledVector(dv, t);
      if (okAt(q) && pathOk(t)) { best = t; break; }
    }
    if (best > 0) {
      M._surfClear60 = { mode: 'fit', t: +best.toFixed(2), len: +len.toFixed(2),
        near: +near.toFixed(2), iter: 0 };
      return { pos: A.clone().addScaledVector(dv, best), pulled: best < len - 0.05, lift: 0 };
    }
    /* 全不可行（锚点贴在陡坡死角）：抬到锚点上方，给一个俯视特写 */
    var liftMax = M.SURF_CAM_CLEAR_MAX == null ? 6 : +M.SURF_CAM_CLEAR_MAX;
    var l0 = want.length() || 1;
    for (var up60 = 0.6; up60 <= liftMax + 0.01; up60 += 0.6) {
      var q2 = A.clone().addScaledVector(up, up60).addScaledVector(dv, 1.4);
      if (okAt(q2)) {
        M._surfClear60 = { mode: 'lift', lift: +up60.toFixed(2), near: +near.toFixed(2), iter: 1 };
        return { pos: q2, pulled: true, lift: up60 };
      }
    }
    M._surfClear60 = { mode: 'liftMax', lift: +liftMax.toFixed(2), near: +near.toFixed(2), iter: 1 };
    return { pos: A.clone().addScaledVector(up, liftMax).addScaledVector(dv, 1.2), pulled: true, lift: liftMax };
  }

  /* ============================================================
   * v158.67：**只抬竖直、不减水平**的净空兜底（正常地表机位用）
   * ------------------------------------------------------------
   * _surfCamFit 会沿视线从远到近扫 —— 那在"坡挡视线"时会把相机拉近，
   *   于是水平距离跟着坡变，正是老板说的"骤远骤近"。
   * 这里只做一件事：机位（含近平面 3×3）不埋土；不够就沿锚点径向抬，
   *   半步 0.5m，最多 8m。水平方位与距离一点不动。
   * ============================================================ */
  function _surfCamLiftOnly(A, pos, up) {
    var near = 1, fov = 42;
    try {
      if (M._cam && isFinite(M._cam.near)) near = Math.max(0.4, +M._cam.near);
      if (M._cam && isFinite(M._cam.fov)) fov = +M._cam.fov;
    } catch (eL67) { }
    var half = Math.tan(fov * Math.PI / 360) * near;
    function marginOf(q) {
      var l = q.length() || 1;
      return l - (M.R + (M._groundAtUnit([q.x / l, q.y / l, q.z / l]) || 0));
    }
    function okAt(q) {
      if (marginOf(q) < 0.25) return false;
      var fwd = A.clone().sub(q);
      if (fwd.lengthSq() < 1e-8) return false;
      fwd.normalize();
      var rt = new THREE.Vector3().crossVectors(fwd, up);
      if (rt.lengthSq() < 1e-6) rt.crossVectors(fwd, new THREE.Vector3(0, 1, 0));
      if (rt.lengthSq() < 1e-6) rt.set(1, 0, 0);
      rt.normalize();
      var upF = new THREE.Vector3().crossVectors(rt, fwd).normalize();
      var nearC = q.clone().addScaledVector(fwd, near);
      for (var sx = -1; sx <= 1; sx++) {
        for (var sy = -1; sy <= 1; sy++) {
          var p2 = nearC.clone().addScaledVector(rt, sx * half).addScaledVector(upF, sy * half);
          if (marginOf(p2) < 0.2) return false;
        }
      }
      return true;
    }
    if (okAt(pos)) return { pos: pos, lift: 0 };
    for (var l = 0.5; l <= 8.01; l += 0.5) {
      var q2 = pos.clone().addScaledVector(up, l);
      if (okAt(q2)) return { pos: q2, lift: l };
    }
    return { pos: pos.clone().addScaledVector(up, 8), lift: 8 };
  }

  M._surfAvatarCam = function () {
    var ci = M.playerCi();
    if (ci < 0) return false;
    var pp = M.playerPose();
    if (!pp || !pp.dir) return false;
    var d = pp.dir;
    /* v158.50：位姿 h 在玩家**站着不动**时是 0（只有走路 stepAvatar 才更新），
       直接用会把锚点/玩家点埋进地里 —— 一律以真实地面高兜底。 */
    var _ppH = (isFinite(pp.h) && pp.h > 0) ? pp.h : (M._groundAtUnit(d) || 0);
    var R2 = M.R + _ppH + 0.05;
    var P = new THREE.Vector3(d[0] * R2, d[1] * R2, d[2] * R2);
    /* ---- 镜头锚点（v158.49 口径：落点=指向处）----
       v158.49（老板「从哪里变动高度就落到哪个位置」）：锚点初始 = **相机指向点**
       （camO.dir 拉近落地的位置），不再从玩家位置起 —— 玩家在高空把相机转到
       别处拉近，落地就停在那处，不再跳回人物所在地。
       玩家**移动时**（WASD 走路）锚点以滞后时间常数平滑跟上玩家；站着不动
       锚点原地不动（v158.26 的"停下 0.07s 快速归位"退役 —— 那会把人拽回画面）。 */
    var _dt = Math.max(0.001, Math.min(0.05, M._lastAvDt || 0.016));
    var _moving = !!(M._lastAvOut && M._lastAvOut.moved);
    if (!M._surfCamAnchor || !isFinite(M._surfCamAnchor.x)) {
      /* 初始锚点 = 相机指向点（camO.dir），贴到**真实地面高**上（v158.50：
         不用玩家位姿 h —— 站着不动时 h=0 会把锚点埋进地里） */
      var _cd0 = camO.dir || d;
      /* v158.71：锚点贴的是**可站立表面**（砖顶），不是地形基准 —— 差 0.4m
         会让过肩机位把人物压得更低（叠加上"人沉进地里"）。 */
      var _cdR = M.surfTopAt(_cd0) || (M.R + (M._groundAtUnit(_cd0) || 0));
      M._surfCamAnchor = new THREE.Vector3(_cd0[0] * _cdR, _cd0[1] * _cdR, _cd0[2] * _cdR);
    } else if (_moving) {
      var _tau = Math.max(0.02, M.SURF_CAM_LAG);
      var _k = 1 - Math.exp(-_dt / _tau);
      M._surfCamAnchor.lerp(P, Math.min(1, _k));
      /* 贴回球壳：两帧之间走的是**弦**，不修正会一路往地里沉。
         只修长度、不动方向 —— 角度上的滞后（= 观感里的"人往前挪"）完整保留。
         ⚠️ v158.60：贴的高度必须按**锚点方向的地形高**算，不能沿用玩家的 R2
         —— 坡上滞后跟随 1.2m，锚点方向的地形可能高出 1.3m，用玩家的高度
         贴壳 = 把锚点埋进坡里（走动态实测视线穿坡 −1.27m 的根因）。 */
      var _aL = M._surfCamAnchor.length() || 1;
      var _aU = M._surfCamAnchor.clone().multiplyScalar(1 / _aL);
      /* v158.71：同上 —— 锚点贴砖顶（surfTopAt 是绝对半径） */
      var _aTop = M.surfTopAt([_aU.x, _aU.y, _aU.z]) || (M.R + (M._groundAtUnit([_aU.x, _aU.y, _aU.z]) || 0));
      M._surfCamAnchor.multiplyScalar((Math.max(_aTop, M.R + _ppH) + 0.05) / _aL);
    }
    var A = M._surfCamAnchor;
    /* ============================================================
     * v158.63（老板「地面时右键怎么把飞行器方向转了，调整相机观察飞行器的视角」）
     * ------------------------------------------------------------
     * 现象：人站在机旁右键拖动时，相机是绕着**人物**转的，机体在画面里
     *   横扫过去 —— 看起来就像"右键把飞行器方向转了"（其实它一毫米没动）。
     * 现在进入**检视模式**：锚点换成飞行器的地面点 —— 镜头绕着机体转，
     *   机体钉在画面中央，你转的是"看它的角度"，不是它的朝向。
     * 退出条件见 render 循环：走一步（WASD）即退出；飞行器不在场/离太远也退出。
     * ============================================================ */
    if (M._surfInspect) {
      var _ish = M._parkedShipNear(60);
      if (_ish) {
        var _iu = _ish.pos.clone().normalize();
        var _igh = M._groundAtUnit([_iu.x, _iu.y, _iu.z]) || 0;
        /* 锚点贴**地形高 + 1m**（机体中心附近），否则镜头会看着地面而不是机 */
        A = _iu.multiplyScalar(M.R + _igh + 1.0);
        M._surfAnchorShip = A.clone();
      } else {
        M._surfInspect = false;          /* 机不在场 → 静默退回人物机位 */
      }
    }
    /* v158.49：机位基向量改从**锚点径向**算（机位围绕锚点），
       不再从玩家径向算 —— 否则锚点在远处时机位方向与落点错位。 */
    var up = new THREE.Vector3().copy(A).normalize();
    if (!M._surfCamE1) {
      var e0 = new THREE.Vector3(0, 1, 0).cross(up);
      if (e0.lengthSq() < 1e-6) e0.set(1, 0, 0);
      M._surfCamE1 = e0.normalize();
    }
    /* 投影回切平面（换地方后 up 变了，e1 必须重新正交化） */
    var e1 = M._surfCamE1.clone().addScaledVector(up, -M._surfCamE1.dot(up));
    if (e1.lengthSq() < 1e-9) e1.set(1, 0, 0).addScaledVector(up, -up.x);
    e1.normalize();
    var e2 = new THREE.Vector3().crossVectors(up, e1).normalize();
    /* v158.39：仰角下限从 0.42 放到 0.06，同时把距离改成仰角的单调函数。
       高仰角仍是 16m 俯视；抬头到最低仰角时只剩 3.2m，机位落在眼高与地面之间。 */
    var elMin = Math.max(0.001, Math.min(M.SURF_CAM_EL_MIN, M.SURF_CAM_EL_MAX));
    var elMax = Math.max(elMin, M.SURF_CAM_EL_MAX);
    var el = Math.max(elMin, Math.min(elMax, M.SURF_CAM_EL));
    var ay = M._surfOrbitYaw;
    function _dcamOf(e) {
      return up.clone().multiplyScalar(Math.sin(e))
        .addScaledVector(e1, Math.cos(e) * Math.cos(ay))
        .addScaledVector(e2, Math.cos(e) * Math.sin(ay));
    }
    function _distOf(e) {
      /* ============================================================
       * v158.63：检视飞行器 = **固定距离**，不吃仰角、不吃滚轮。
       * 人物机位是"仰角越高离得越远"（SURF_CAM_MIN_DIST ↔ live 基准）——
       * 那套映射给机体用会一路压到 7.5m（实测），机体占屏过大、还随俯仰
       * 忽远忽近。检视要的是"绕着它走一圈"，距离必须恒定。
       * ============================================================ */
      if (M._surfInspect) return (M.SURF_INSPECT_DIST || 13);
      /* v158.47：距离上限改读滚轮控制的 live 基准 _surfCamDist（默认 16m）——
         滚轮连续调"相机高度/距离"，右键仰角在 [MIN, live] 内缩放，两者协同。 */
      var _dL = (M._surfCamDist != null && isFinite(M._surfCamDist))
        ? Math.max(M.SURF_CAM_MIN_DIST, Math.min(M.SURF_CAM_DIST, M._surfCamDist))
        : M.SURF_CAM_DIST;
      /* ⛔ v158.67：仰角→距离的单调映射（s0/s1/t + pow(t,0.75)）整条退役。
         它就是"一上坡就骤远骤近"的结构性来源：坡挡视线 → 抬仰角 → 距离一起变。
         正常机位的距离现在只认用户缩放（surfcam 模块里锁 ±20%）；
         这里只剩检视飞行器的固定档与兜底值。 */
      return _dL;
    }
    var dirCam = _dcamOf(el);
    var pos;
    /* ============================================================
     * v158.67（老板五条里的第 2、5 条）：地表机位交给独立模块 GAME.surfCam
     * ------------------------------------------------------------
     * 旧病根：距离是**仰角**的单调函数（_distOf），于是"坡挡视线 → 抬仰角
     *   → 距离一起变"，上下坡就骤远骤近。现在拆成两条独立通道：
     *   水平距离 = 用户缩放（锁在 ±18% 内），竖直高度 = 模块按地势自动抬/降。
     * 检视飞行器（_surfInspect）仍走原来的固定 13m 机位，不吃这套。
     * ============================================================ */
    var _scOut = null;
    if (!M._surfInspect && GAME && GAME.surfCam && GAME.surfCam.solve) {
      /* 方位只取切平面分量（仰角交给模块算，它就是"竖直高度"那条通道） */
      var _backV = dirCam.clone();
      _backV.addScaledVector(up, -_backV.dot(up));
      if (_backV.lengthSq() < 1e-8) _backV.copy(e1);
      _backV.normalize();
      var _dUser = (M._surfCamDist != null && isFinite(M._surfCamDist))
        ? Math.max(Math.min(M.SURF_CAM_MIN_DIST, (M.CAM_EYE_D || 1.2) * 0.5),
          Math.min(M.SURF_CAM_DIST, M._surfCamDist))
        : M.SURF_CAM_DIST;
      /* ============================================================
       * v158.69：机位参数改由 **GAME.camrig** 给（唯一来源）
       * ------------------------------------------------------------
       * 旧版这里散着三个数：距离来自滚轮、俯角来自 el 的线性映射、
       *   aimH/lead 写死在 surfcam 常量里。改一个不知道牵动谁。
       * 现在：camrig.pick 选机位 → 拿到 d/pitch/aimH/lead → 传给 surfcam。
       *   · 滚轮拉近到 EYE_D(1.2m) 以下 → 自动吸附"人眼"机位（老板点名
       *     「观景点位时甚至可以人眼即相机」）；
       *   · 跨机位过渡由 camrig.blend 插值，map3d 只负责把参数喂进去。
       * ============================================================ */
      var _CR = (GAME.camrig) || null;
      var _rigId = M._rigId || 'surf';
      if (_CR) {
        var _eyeOn = (_dUser < (M.CAM_EYE_D || 1.2));
        _rigId = _CR.pick({ surf: true, eye: _eyeOn, inspect: false });
        var _rig = _CR.rigOf(_rigId);
        /* 目标是该机位的标称参数；距离仍以用户滚轮为准（±20% 交给 surfcam 夹） */
        if (_rig && _rig.d != null && !_eyeOn) _dUser = M._surfCamDist || _rig.d;
      }
      var _rigObj = _CR ? _CR.rigOf(_rigId) : null;
      M._rigId = _rigId;
      M._rigName = _rigObj ? _rigObj.label : '过肩跟随';
      /* ============================================================
       * v158.69（老板「让呈现在屏幕中的信息最多」）
       * ------------------------------------------------------------
       * 人眼视角贴着人物站，若飞行器就停在几步之外，机体在画面里会占掉
       *   一大块（实机图 v15869-A 右下角那块橙/青就是它）。
       * 规则：眼位且机体离人 < 12m → 机体淡到 0.22；离开眼位立即恢复。
       *   其它机位一律不透明 —— 飞行器是玩家资产，不该无故变半透。
       * ============================================================ */
      try {
        var _wantOp69 = 1;
        if (_rigId === 'eye' && M._fly && M._fly.pos) {
          var _dShip69 = Math.hypot(M._fly.pos[0] - A.x, M._fly.pos[1] - A.y,
            M._fly.pos[2] - A.z);
          if (_dShip69 < 12) _wantOp69 = 0.22;
        }
        /* ⚠️ 必须**遍历整架机体**：首版只改了 M._shipMesh.material，
           实机图里机腹那块橙色（子网格/引擎）仍是实心，照样挡视野。 */
        var _fadeOne69 = function (o) {
          if (!o) return;
          var ms = o.material;
          if (!ms) return;
          var arr = Array.isArray(ms) ? ms : [ms];
          for (var mi = 0; mi < arr.length; mi++) {
            var mm = arr[mi];
            if (!mm) continue;
            if (mm.transparent !== (_wantOp69 < 1)) {
              mm.transparent = (_wantOp69 < 1);
              mm.needsUpdate = true;
            }
            mm.opacity = _wantOp69;
          }
        };
        _fadeOne69(M._shipMesh);
        _fadeOne69(M._shipEngine);
        if (M._shipMesh && M._shipMesh.traverse) M._shipMesh.traverse(_fadeOne69);
      } catch (eFade69) { }
      var _aimH = _rigObj && _rigObj.aimH != null ? _rigObj.aimH : undefined;
      var _lead = _rigObj && _rigObj.lead != null ? _rigObj.lead : undefined;
      var _pitchWish = (_rigObj && _rigId === 'eye')
        ? _rigObj.pitch
        : Math.max(-0.10, Math.min(0.26, (el - 0.10) * 0.62));
      _scOut = GAME.surfCam.solve({
        anchor: [A.x, A.y, A.z],
        up: [up.x, up.y, up.z],
        back: [_backV.x, _backV.y, _backV.z],
        dist: (_rigId === 'eye') ? 0.35 : _dUser,
        pitchWish: _pitchWish,
        aimH: _aimH, lead: _lead,
        groundAt: function (u) { return M._groundAtUnit(u) || 0; },
        R: M.R,
        prevV: M._surfCamV,
        dt: _dt
      });
    }
    if (_scOut) {
      pos = new THREE.Vector3(_scOut.pos[0], _scOut.pos[1], _scOut.pos[2]);
      M._surfCamV = _scOut.v;
      M._surfCamSolve = { h: _scOut.h, v: _scOut.v, pitchDeg: _scOut.pitchDeg,
        targetPitchDeg: _scOut.targetPitchDeg, lifted: _scOut.lifted,
        hClamped: _scOut.hClamped, look: _scOut.look.slice() };
      M._surfLook = new THREE.Vector3(_scOut.look[0], _scOut.look[1], _scOut.look[2]);
    } else {
      /* 检视飞行器 / 模块缺失：旧口径（固定 13m、吃仰角） */
      var camDist = _distOf(el);
      pos = A.clone().addScaledVector(dirCam, camDist);
      M._surfLook = A.clone();
    }

    /* v158.67：正常机位**只许抬竖直、不许缩水平**（水平距离是用户滚轮的地盘，
       缩了就是"一上坡就骤近"）。检视飞行器仍走完整的三项拟合。 */
    if (_scOut) {
      var _liftOnly = _surfCamLiftOnly(A, pos, up);
      pos = _liftOnly.pos;
      M._surfCamPull60 = 0;
      M._surfCamLift60 = +(_liftOnly.lift || 0).toFixed(2);
    } else {
      var _fit60 = _surfCamFit(A, pos, up);
      pos = _fit60.pos;
      M._surfCamPull60 = _fit60.pulled ? 1 : 0;
      M._surfCamLift60 = +(_fit60.lift || 0).toFixed(2);
    }

    /* ============================================================
     * v158.35（老板「操作上达到星露谷的标准了吗」）
     * WASD 必须是**屏幕方向**：按 W 往画面上方走，不管人物朝哪。
     * 必须在地面硬闸之后再算，否则被抬高的机位会让 W 方向差几度。
     * ============================================================ */
    var _hf = dirCam.clone().addScaledVector(up, -dirCam.dot(up));
    if (_hf.lengthSq() > 1e-6) {
      _hf.normalize().negate();
      M._surfFwdW = [_hf.x, _hf.y, _hf.z];
    } else {
      M._surfFwdW = null;      /* 正俯视（镜头在正上方）：退化，stepAvatar 退回人物朝向 */
    }

    cam.position.copy(pos);
    cam.up.copy(up);
    /* v158.67：正常机位看**模块给的景物点**（锚点上方 AIM_H、再往前 LEAD）——
       人物因此落在画面下方 1/3，前方 2/3 全是景物。检视态仍看机体锚点。 */
    if (M._surfLook && !M._surfInspect) cam.lookAt(M._surfLook.x, M._surfLook.y, M._surfLook.z);
    else cam.lookAt(A.x, A.y, A.z);

    /* ============================================================
     * v158.61：把**接触阴影**摆到玩家脚下（每帧）。
     * 圆盘在 XY 平面、法线 +Z → 用 setFromUnitVectors 转到径向朝外；
     * 高度贴地形 +0.06m（与台面 polygonOffset 配合，不会被地形吃掉）。
     * 相机拉远时淡出（26m 外几乎不可见）：远景不需要这层细节，也省半透明排序。
     * ============================================================ */
    try {
      var _cs = M._ensureContactShadow ? M._ensureContactShadow() : M._contactShadow;
      if (_cs) {
        var _pp3 = M.playerPose();
        if (_pp3 && Array.isArray(_pp3.dir)) {
          var _cds = _pp3.dir;
          var _cgh = M._groundAtUnit(_cds) || 0;
          var _cr = M.R + _cgh + 0.12;
          _cs.position.set(_cds[0] * _cr, _cds[1] * _cr, _cds[2] * _cr);
          /* ⚠️ 不能"贴地朝上"：地表相机仰角低到 3.4° 时，贴地圆盘与视线几乎
             平行、投影成一条线，实测 opacity=0.75 仍完全看不见。
             改成 **billboard（永远面向相机）+ 纵向压扁 0.45** —— 任何角度都是
             脚下的一团椭圆暗影，这就是低模游戏里通用的"接地暗示"。 */
          _cs.quaternion.copy(cam.quaternion);
          /* v158.67：机位压低到 11° 俯角后，原来 1:0.45 的圆盘在掠射角下
             会被拉成一长条深色拖影（看着像"人脚下有个洞"）。收紧到 0.7:0.32
             并压低不透明度 —— 只要"脚踩在地上"的暗示，不要一滩墨。 */
          _cs.scale.set(0.7, 0.32, 0.7);
          var _dCS = cam.position.distanceTo(_cs.position);
          var _kCS = 1 - (_dCS - 6) / 26;
          _cs.material.opacity = Math.max(0, Math.min(0.5, 0.5 * _kCS));
          _cs.visible = _cs.material.opacity > 0.02;
        }
      }
    } catch (eCS2) {
      /* 不许静默：接触阴影定位失败要能被探针看见（首版就是这样丢了 opacity） */
      if (!M._csErr) M._csErr = String(eCS2 && (eCS2.message || eCS2));
    }
    /* v158.75（老板第 3 条）：地表机位算完**先别交出去** —— 在 62→38m 的过渡带里
       要与轨道机位插值，否则跨 55m 那一帧就是从俯视硬切到平视。 */
    try { _mixCam75('surf'); } catch (eMix75) { if (!M._mixErr) M._mixErr = String(eMix75 && eMix75.message); }
    return true;
  };

  /* ============================================================
   * v158.0（P0 大世界）：位姿唯一出口
   * ------------------------------------------------------------
   * 读：M.playerPose()  —— 永远返回**深拷贝**（外部改它不许污染存档）
   * 写：M.setPlayerPose —— 唯一写入口，顺带同步 _standCi 格锚
   * 走：M.stepAvatar    —— kinematic 胶囊：球面方向 + 高度场采样，非物理引擎
   * 相机：M.followAvatar —— 第三人称 rig，只读位姿、不写 camO
   * ============================================================ */
  /* ============================================================
   * v160.0（老板第 0/6 条：「仍然看不到飞机」「进去地图之后显示人在太空，
   *   叫我按 F 登机」）
   * ------------------------------------------------------------
   * 病根：进地图时相机停在 `camO.dist` 的默认轨道位（870m，距球心 2.9R）。
   *   飞行器确实停在玩家脚下的地面上（DOCK，`R+地面+1.6`），但一个 11 米长的
   *   机体在 581 米外只有几个像素 —— 实测投影 NDC 在屏内、`z=0.99`，
   *   等于"存在但看不见"，玩家只会读成"没飞机"。
   * 现在：进地图 / 回到地图页时，把相机落到**玩家脚下**（地表机位），
   *   于是人 + 停在旁边的飞行器同时入画。
   * 条件：只在非飞行态落位（飞行员正在飞的时候不许把他拽回地面）。
   * ============================================================ */
  M.enterHomeView = function () {
    var pp = M.playerPose ? M.playerPose() : null;
    if (!pp || !pp.dir) return false;
    if (M.inVehicle && M.inVehicle()) return false;
    try {
      /* ⚠️ 只写 `camO.dir` 没用：placeCamera 每帧从**四元数**反算 dir
         （v157.83 turntable），而四元数由 yaw/pitch 重建 —— 必须同时写角度。
         视线 d = −u（相机站在 u 的延长线上、看球心），与 placeCamera 的推导同式：
           yaw = atan2(d.x, d.z)、pitch = asin(d.y)。 */
      /* 推导（placeCamera 的原式，别改符号）：
           quat = Euler(−pitch, yaw, roll, 'YXZ')，dir = (0,0,1)·quat
           ⇒ dir = (cos(pitch)·sin(yaw), sin(pitch), cos(pitch)·cos(yaw))
         要 dir == u（相机站在玩家的正上方方向）：
           yaw = atan2(u.x, u.z)、pitch = asin(u.y)
         （首版我按"视线 = −u"推的，结果相机跑到球的正对面，实测 634m。） */
      var _u1 = new THREE.Vector3(pp.dir[0], pp.dir[1], pp.dir[2]).normalize();
      camO.dir = [_u1.x, _u1.y, _u1.z];
      camO.yaw = Math.atan2(_u1.x, _u1.z);
      camO.pitch = Math.asin(Math.max(-1, Math.min(1, _u1.y)));
      camO.dist = R + (M._groundAtUnit(pp.dir) || 0) + (M.SURF_EYE || 1.7);
      camO.quat = null; camO._euler = null;
      _syncZoom();
      M._surf = false;            /* 交给 placeCamera 按高度重新判定 → 进地表 */
      M._surfExitHold = 0;        /* 别让上一轮的距离滞回把人挡在外面 */
      M.surfaceMode(true);
      /* v160.1：进图机位**后退 13m、抬高一点** —— 贴地 5.5m 时，城里的主楼/水塔
         正好挡在正前方，占掉半个屏幕（实测截图：两根蓝柱把你和飞机都挡住）。
         后退到 13m 仍在地表模式内（< SURF_EXIT_D），但视野里能看到人、飞机和城市轮廓。 */
      M._surfCamDist = Math.max(M.SURF_CAM_MIN_DIST || 3.2, M.SURF_CAM_DIST * 0.38);
      M._homeViewAt = Date.now();
    } catch (eHV) { return false; }
    return true;
  };

  M.playerPose = function () {
    var st = GAME.state;
    if (!st) return null;
    if (!st._avatar && GAME.migrateAvatar158) GAME.migrateAvatar158(st);
    var a = st._avatar;
    if (!a) return null;
    return { dir: a.dir.slice(), h: a.h, yaw: a.yaw, v: a.v.slice() };
  };

  M.setPlayerPose = function (p) {
    var st = GAME.state;
    if (!st || !p) return false;
    if (!st._avatar && GAME.migrateAvatar158) GAME.migrateAvatar158(st);
    var a = st._avatar;
    if (!a) return false;
    if (Array.isArray(p.dir) && p.dir.length === 3
      && isFinite(p.dir[0]) && isFinite(p.dir[1]) && isFinite(p.dir[2])) {
      var L = Math.sqrt(p.dir[0] * p.dir[0] + p.dir[1] * p.dir[1] + p.dir[2] * p.dir[2]) || 1;
      a.dir = [p.dir[0] / L, p.dir[1] / L, p.dir[2] / L];
    }
    if (isFinite(p.h)) a.h = p.h;
    if (isFinite(p.yaw)) a.yaw = p.yaw;
    if (Array.isArray(p.v) && p.v.length === 3) a.v = [p.v[0] | 0, p.v[1] | 0, p.v[2] | 0];
    /* 格锚由 dir 派生；teleportTo 给的精确 ci 优先（避免球面最近格取整差一格）。 */
    if (p.ci != null) st._standCi = p.ci | 0;
    else if (p.dir && GAME.mapSphere && GAME.mapSphere.nearestCell) {
      /* nearestCell 是 O(nv)（4 万顶点），每帧跑会吃掉整帧预算。
         还在同一格（夹角 < 半格）就跳过；跨格才真正反算。 */
      var curCell = (st._standCi != null && GAME.mapSphere.cells[st._standCi])
        ? GAME.mapSphere.cells[st._standCi].dir : null;
      var dotSame = curCell ? (a.dir[0] * curCell[0] + a.dir[1] * curCell[1] + a.dir[2] * curCell[2]) : -1;
      if (dotSame <= 0.9999) {
        var ci = GAME.mapSphere.nearestCell(a.dir);
        if (ci >= 0) st._standCi = ci;
      }
    }
    return true;
  };

  /* ============================================================
   * v158.1（P1 大世界）：走近即交互
   * ------------------------------------------------------------
   * 老板口径（计划 §P1）：走到遗迹/资源/传送点前**出现提示**，按 E 触发
   * **原来那个面板**或获得物。因此这里只做"找目标"，绝不另起面板/另写背包。
   *
   * 判据（三条同时满足才算命中）：
   *   ① 距离：当前格 + 6 邻格（SP.adj 是六边邻接；球面没有"8 邻格"）；
   *   ② 朝向：目标方向落在角色**前方 30° 锥**内 —— 复用 P0 的 avatarBasis
   *      与 stepAvatar 同一个 fwd 公式，禁止另算一套（§589v 唯一出口）；
   *   ③ 内容：该格有实物（遗迹/村社/营地/城/据点/放置物），不是"路过就提示"。
   * 不进半径自动触发：老板 v157.96 口径"世界不能路过就踩雷"，必须显式按键。
   * ============================================================ */
  M.INTERACT_NEAR = true;
  M.INTERACT_RANGE = 1;                 /* 六边环数：≤1 格 */
  M.INTERACT_CONE = 30;                 /* 度：正前方半角 */
  var INTERACT_INFO = {
    own: ['己方城市', '进入'], npc: ['名城', '查看'], adm: ['行政城', '查看'],
    fort: ['据点', '查看'], lord: ['君主所在', '进入'],
    village: ['村社', '交涉'], camp: ['营地', '清剿'],   /* v158.25：ruin 已退役 */
    prop: ['放置物', '查看'],
    /* v158.12（S3）：资源地块 —— 只对「有工业价值」的三地形提示勘探，见 _interactKindOf */
    res: ['资源地块', '勘探']
  };
  /* 值得走近提示勘探的地形（森林→生物质 / 山地→废钢 / 荒漠→电能）。
     ⚠️ plain/caoyuan/lake 也映射 grain，但那是**最基础资源且遍地都是** ——
     每格都弹「勘探」会变成满屏噪音（老板交互 8 原则第 1 条：复杂留给系统）。
     这些地形仍可在**地块面板**里勘探，只是不在提示条上抢戏。 */
  var RES_HINT_TYPES = { forest: 1, hill: 1, desert: 1 };
  function _propAtCi(ci) {
    try {
      var d = SP.cells[ci].dir;
      var g = M.gridAt([d[0] * R, d[1] * R, d[2] * R]);
      if (!g) return null;
      return (GAME.place && GAME.place.at) ? GAME.place.at(g.i, g.j) : null;
    } catch (eP) { return null; }
  }
  function _interactKindOf(ci) {
    var k = (M.cellKind && M.cellKind[ci]) || null;
    if (k && INTERACT_INFO[k]) return k;
    /* ⛔ v158.25：'ruin' 这一 kind 随遗迹系统退役。 */
    try { if (GAME.camp && GAME.camp.isFound && GAME.camp.isFound(ci)) return 'camp'; } catch (e2) { }
    try {
      if (GAME.village && GAME.village.at && GAME.village.at(ci)
        && (!GAME.village.isKnown || GAME.village.isKnown(ci))) return 'village';
    } catch (e3) { }
    if (_propAtCi(ci)) return 'prop';
    /* v158.12（S3）：未勘探的资源地块 → 提示可勘探。
       排序放在最后：城/遗迹/村社/营地这些「有实物的东西」优先，资源地块是
       地形自带的背景层，不该把它们的状态提示挤掉。
       只认森林/山地/荒漠（见 RES_HINT_TYPES），且**已勘探就不再提示**
       —— 勘探是一次性的，勘探完提示条该消失，换面板里的建厂入口。 */
    try {
      var _rv = (GAME.resource && GAME.resource.view) ? GAME.resource.view(ci) : null;
      if (_rv && !_rv.scanned && RES_HINT_TYPES[_rv.type]) return 'res';
    } catch (eR) { }
    return null;
  }
  /* 返回 {ci, kind, name, verb, angle, hex} 或 null。**只读**，不改 state。 */
  M.nearestInteractable = function () {
    if (!M.INTERACT_NEAR || !M.PLAYER_AVATAR) return null;
    var st = GAME.state, p = M.playerPose();
    if (!st || !p || !SP || !SP.cells) return null;
    var ci = st._standCi;
    if (!(ci >= 0) || !SP.cells[ci]) return null;
    var fr = avatarBasis(p.dir), yaw = p.yaw || 0;
    var fwd = [
      fr.east[0] * Math.sin(yaw) - fr.south[0] * Math.cos(yaw),
      fr.east[1] * Math.sin(yaw) - fr.south[1] * Math.cos(yaw),
      fr.east[2] * Math.sin(yaw) - fr.south[2] * Math.cos(yaw)
    ];
    var cand = [ci].concat(SP.adj[ci] || []);
    var lim = M.INTERACT_RANGE | 0, cone = M.INTERACT_CONE;
    var best = null;
    for (var i = 0; i < cand.length; i++) {
      var t = cand[i];
      if (!(t >= 0) || !SP.cells[t]) continue;
      var hex = (t === ci) ? 0 : 1;
      if (hex > lim) continue;
      var ang = 0;
      if (hex) {
        /* ⚠️ 别拿 fwd 直接点乘 td：td 是**径向**（邻格与脚下只差 ~1°），
           fwd 是**切向**，两者天然正交（实测 dot≈0.018 → 89°），会把正前方
           的所有目标都判成背后。先把 td 投影到角色切平面，再与 fwd 比夹角。 */
        var td = SP.cells[t].dir;
        var rad = td[0] * p.dir[0] + td[1] * p.dir[1] + td[2] * p.dir[2];
        var pv = [td[0] - rad * p.dir[0], td[1] - rad * p.dir[1], td[2] - rad * p.dir[2]];
        var pl = Math.sqrt(pv[0] * pv[0] + pv[1] * pv[1] + pv[2] * pv[2]);
        if (pl > 1e-9) {
          var dot = (fwd[0] * pv[0] + fwd[1] * pv[1] + fwd[2] * pv[2]) / pl;
          ang = Math.acos(Math.max(-1, Math.min(1, dot))) * 180 / Math.PI;
          if (ang > cone) continue;                  /* 背对 / 超锥 = 误触，直接排除 */
        }
      }
      /* 未探明的格不长出可交互物 —— 与 _cellBrief「未探明」口径一致 */
      try { if (GAME.fog && GAME.fog.get && GAME.fog.get(t) <= 0) continue; } catch (eF) { }
      var kind = _interactKindOf(t);
      if (!kind || !INTERACT_INFO[kind]) continue;
      var score = hex * 100 + ang;                   /* 当前格优先，其次夹角最小 */
      if (best && score >= best._score) continue;
      best = {
        ci: t, kind: kind, name: INTERACT_INFO[kind][0], verb: INTERACT_INFO[kind][1],
        angle: +ang.toFixed(2), hex: hex, _score: score
      };
    }
    if (best) delete best._score;
    return best;
  };

  /* 胶囊半径（世界单位）：皮肤宽度 0.03 = 半径的 10%，照 Unity CharacterController 口径。 */
  M.CAPSULE_R = 0.3;
  M.WALK_SPEED = 4.5;
  /* ============================================================
   * v158.73（老板「增加人物动作：空格跳跃；双击空格飞行包（短暂飞行并缓慢
   *   降落，结合前后左右则向特定方向快速突进一段距离）；Shift+方向 加速跑」）
   * ------------------------------------------------------------
   * 为什么"垂直"单独成一条状态（_vy/_airH）而不是改位姿 h：
   *   位姿 h 是**地面高度**（setPlayerPose 的唯一口径），往里加跳跃会在每帧
   *   `p.h = _groundAtUnit(p.dir)` 时被抹平。所以起跳高度是**渲染层偏移**，
   *   地面判据（陡坡、放置、相机锚点）永远看地面。
   * 手感参数：起跳 4.4 m/s + 重力 15 → 顶点约 0.65m、滞空 0.59s（人能过小坎）；
   *   飞行包推力期 1.1s、重力 ×0.35 → "短暂飞起 + 缓慢降落"。
   * ============================================================ */
  M.SURF_JUMP_V = 4.4;      /* 起跳初速（m/s） */
  M.SURF_GRAV = 15;         /* 重力（m/s²，游戏化，不是 9.8） */
  M.SURF_JET_T = 1.1;       /* 飞行包推力时长（s） */
  M.SURF_JET_V = 7.0;       /* 飞行包初始上推（m/s） */
  M.SURF_JET_G = 0.35;      /* 飞行包期间的重力系数（缓降） */
  M.SURF_RUN_K = 1.7;       /* Shift 疾跑倍率 */
  M.SURF_JET_RUN_K = 1.9;   /* 飞行包期间的水平突进倍率（叠加） */
  M.SURF_DBL_MS = 320;      /* 双击空格判定窗口（ms） */
  M._airH = 0; M._vy = 0; M._jetT = 0; M._lastJumpAt = 0;
  /* 空格按下沿的唯一入口（main.js 的 keydown 非 repeat 调用） */
  M.jumpPress = function () {
    var now = Date.now();
    var dbl = (now - (M._lastJumpAt || 0)) < (M.SURF_DBL_MS || 320);
    M._lastJumpAt = now;
    if (dbl) {
      M._jetT = M.SURF_JET_T;
      M._vy = Math.max(M._vy || 0, M.SURF_JET_V);
      try { if (GAME.ui && GAME.ui.toast) GAME.ui.toast('🚀 飞行包 · 短暂飞行（前后左右可突进）'); } catch (eJ) { }
      return { ok: true, jet: true };
    }
    if ((M._airH || 0) <= 0.02) {
      M._vy = M.SURF_JUMP_V;
      return { ok: true, jet: false };
    }
    return { ok: false, jet: false, air: M._airH };
  };
  M.airOf = function () { return +(M._airH || 0).toFixed(3); };
  /* ============================================================
   * v158.32（老板「我只是想要人物操纵感」）
   * ------------------------------------------------------------
   * 病根不是键位，是**人是个开关**：`step = move * WALK_SPEED * dt` 一帧满速、
   * 松手一帧归零，`p.v` 恒 [0,0,0] —— 观感就是"贴地滑行的方块"，
   * 按下去和松开之间没有任何重量。
   * 现在给速度一个一阶状态：起步 ~0.25 秒到全速、松手 ~0.17 秒停住；
   * 撞上陡坡/被挡时速度直接归零（不许顶着山继续"蓄力"）。
   * ============================================================ */
  /* v158.35（老板「达到星露谷的标准了吗」）：加减速**调快一倍**。
     0.25 秒到全速在手感上就是"按下去等一下才动"；星露谷几乎是瞬时。
     现在 0.13 秒起、0.10 秒停 —— 仍有重量感（不是开关），但跟手。 */
  M.WALK_ACCEL = 34;           /* m/s²：0 → 4.5 约 0.13 秒 */
  M.WALK_BRAKE = 44;           /* m/s²：4.5 → 0 约 0.10 秒 */
  /* v158.35：`M.BACK_RATE`（后退 62% 速度）随坦克式操作一起退役 ——
     八方向里"S"是"往画面下方走"，不是倒车，八个方向一律同速。 */
  M.YAW_TAU = 0.06;            /* 朝向对齐移动方向的时间常数（秒）：≈3.6 帧，几乎瞬时 */
  M._surfFwdW = null;          /* 屏幕前方（切平面上），由 _surfAvatarCam 每帧写 */
  M._lastWd = null;            /* 最后一次移动方向：松手后沿它滑停 */
  M._spd = 0;                  /* 当前速度大小（m/s，v158.35 起恒 ≥0：方向由 _mvDir 定） */
  M.SLIDE_SPEED = 3.0;
  M.SLOPE_LIMIT = 40;

  /* 一步走：输入 → 切平面位移 → 坡度判定 → 贴高。
     keys 形如 {w:1,a:0,s:0,d:0}；返回诊断量给探针/断言读，不返回位姿本身。 */
  M.stepAvatar = function (dt, keys) {
    var p = M.playerPose();
    if (!p) return null;
    dt = Math.max(0, Math.min(0.05, dt || 0.016));
    var fr = avatarBasis(p.dir);                  // 连续基：surfaceFrame 在极点会反向
    var yaw = p.yaw || 0;
    var fwd = [
      fr.east[0] * Math.sin(yaw) - fr.south[0] * Math.cos(yaw),
      fr.east[1] * Math.sin(yaw) - fr.south[1] * Math.cos(yaw),
      fr.east[2] * Math.sin(yaw) - fr.south[2] * Math.cos(yaw)
    ];
    /* ============================================================
     * v158.35（老板「操作上达到星露谷的标准了吗」）
     * ------------------------------------------------------------
     * 之前是**坦克式**：W/S = 前后油门，A/D = 原地转向（yaw += 3 rad/s）。
     *   实测单按 D 一秒：位移 **0 米**、人原地转 172° —— 按"右"却不往右走。
     * 星露谷是**八方向**：WASD 直接就是屏幕方向上的位移，
     *   斜向**归一化**（不会斜着更快），人物朝向自动对齐移动方向，
     *   没有独立的"转身键"。
     * 这一版按星露谷口径重写输入层。A/D 从"转身"改成"左右平移"；
     *   要原地环顾请用右键拖（绕角色转，v158.27 已改好）。
     * ============================================================ */
    var _mx = ((keys && keys.d) ? 1 : 0) - ((keys && keys.a) ? 1 : 0);
    var _my = ((keys && keys.w) ? 1 : 0) - ((keys && keys.s) ? 1 : 0);
    var _hasIn = (_mx !== 0 || _my !== 0);
    var out = { moved: 0, slide: 0, slope: 0, blocked: 0, ground: 0, gap: 0 };

    /* 屏幕基（切平面上）：前方 = 镜头看进去的那一侧；右 = 前 × 径向
       （`M._surfFwdW` 由 `_surfAvatarCam` 每帧写；高空时退回人物朝向） */
    var _sf = fwd;
    if (M._surf && M._surfFwdW && isFinite(M._surfFwdW[0])) {
      var _s0 = M._surfFwdW;
      var _sd0 = _s0[0] * p.dir[0] + _s0[1] * p.dir[1] + _s0[2] * p.dir[2];
      var _ox = _s0[0] - _sd0 * p.dir[0];
      var _oy = _s0[1] - _sd0 * p.dir[1];
      var _oz = _s0[2] - _sd0 * p.dir[2];
      var _ol = Math.sqrt(_ox * _ox + _oy * _oy + _oz * _oz);
      if (_ol > 1e-6) _sf = [_ox / _ol, _oy / _ol, _oz / _ol];
    }
    var _rt = [
      _sf[1] * p.dir[2] - _sf[2] * p.dir[1],
      _sf[2] * p.dir[0] - _sf[0] * p.dir[2],
      _sf[0] * p.dir[1] - _sf[1] * p.dir[0]
    ];
    var _rl = Math.sqrt(_rt[0] * _rt[0] + _rt[1] * _rt[1] + _rt[2] * _rt[2]);
    _rt = (_rl > 1e-9) ? [_rt[0] / _rl, _rt[1] / _rl, _rt[2] / _rl] : [0, 0, 0];

    /* 输入 → 世界方向。**必须归一化**：不然 W+D 会比单按 W 快 41%
       （斜向 bug 是 2D 游戏最经典的一处不专业）。 */
    var _wd = null;
    if (_hasIn) {
      var _wx = _sf[0] * _my + _rt[0] * _mx;
      var _wy = _sf[1] * _my + _rt[1] * _mx;
      var _wz = _sf[2] * _my + _rt[2] * _mx;
      var _wl = Math.sqrt(_wx * _wx + _wy * _wy + _wz * _wz);
      if (_wl > 1e-9) {
        _wd = [_wx / _wl, _wy / _wl, _wz / _wl];
        /* 朝向自动对齐移动方向：指数插值，时间常数 M.YAW_TAU（0.06 秒 ≈ 3.6 帧）。
           不做"转向键"，也不再是恒速转盘 —— 往哪走就朝哪。 */
        var _ey = _wd[0] * fr.east[0] + _wd[1] * fr.east[1] + _wd[2] * fr.east[2];
        var _sy = _wd[0] * fr.south[0] + _wd[1] * fr.south[1] + _wd[2] * fr.south[2];
        var _tgtYaw = Math.atan2(_ey, -_sy);
        var _dyaw2 = _tgtYaw - yaw;
        while (_dyaw2 > Math.PI) _dyaw2 -= Math.PI * 2;
        while (_dyaw2 < -Math.PI) _dyaw2 += Math.PI * 2;
        yaw += _dyaw2 * (1 - Math.exp(-dt / M.YAW_TAU));
        M._lastWd = _wd;
      }
    }
    /* ============================================================
     * v158.73：垂直通道（跳跃 / 飞行包）与疾跑
     * ------------------------------------------------------------
     * 垂直只影响**渲染偏移** `_airH`（见 placeFigureAtDir 第 4 参数），
     *   地面判据一律不看它 —— 否则坡道判定/放置/相机锚点会被"人在空中"搞乱。
     * 飞行包期间重力 ×0.35 → 上冲后缓慢下降；此时水平速度再乘突进倍率。
     * ============================================================ */
    var _jetOn = (M._jetT || 0) > 0;
    if (_jetOn) M._jetT = Math.max(0, M._jetT - dt);
    M._vy = (M._vy || 0) - (M.SURF_GRAV || 15) * (_jetOn ? (M.SURF_JET_G || 0.35) : 1) * dt;
    M._airH = (M._airH || 0) + M._vy * dt;
    if (M._airH <= 0) { M._airH = 0; M._vy = 0; }
    out.air = +M._airH.toFixed(3);
    out.jet = _jetOn ? 1 : 0;
    var _runK = (keys && keys.shift) ? (M.SURF_RUN_K || 1.7) : 1;
    if (_jetOn) _runK *= (M.SURF_JET_RUN_K || 1.9);
    /* ---- 速度是一阶状态（有起步/刹车），但**八个方向同速** ---- */
    var _tgtSpd = _hasIn ? M.WALK_SPEED * _runK : 0;
    if (M._spd == null || !isFinite(M._spd)) M._spd = 0;
    var _dv = _tgtSpd - M._spd;
    var _rate = (_tgtSpd > M._spd) ? M.WALK_ACCEL : M.WALK_BRAKE;
    var _cap = _rate * dt;
    if (_dv > _cap) _dv = _cap; else if (_dv < -_cap) _dv = -_cap;
    M._spd += _dv;
    if (!_hasIn && Math.abs(M._spd) < 0.03) M._spd = 0;   /* 收尾别留 0.02 的"蠕" */
    var step = M._spd * dt;
    /* 位移沿**输入方向**（不是人物朝向）：朝向哪怕还在插值，人已经往对的方向走了
       —— 这就是"跟手"的来源。松手后沿最后一次方向滑停。 */
    var _mvDir = _wd || M._lastWd || fwd;
    if (Math.abs(step) > 1e-9) {
      var nd = [
        p.dir[0] + _mvDir[0] * step / R,
        p.dir[1] + _mvDir[1] * step / R,
        p.dir[2] + _mvDir[2] * step / R
      ];
      var nL = Math.sqrt(nd[0] * nd[0] + nd[1] * nd[1] + nd[2] * nd[2]) || 1;
      nd = [nd[0] / nL, nd[1] / nL, nd[2] / nL];
      var g0 = M._groundAtUnit(p.dir), g1 = M._groundAtUnit(nd);
      var slope = Math.atan2(g1 - g0, Math.max(0.01, Math.abs(step))) * 180 / Math.PI;
      out.slope = +slope.toFixed(2);
      if (slope > M.SLOPE_LIMIT && g1 > g0) {
        /* 陡坡上行被挡 + 反向滑落（>40° 是老板原话；5° 滞回防抖）。 */
        var sd = [
          p.dir[0] - _mvDir[0] * M.SLIDE_SPEED * dt / R,
          p.dir[1] - _mvDir[1] * M.SLIDE_SPEED * dt / R,
          p.dir[2] - _mvDir[2] * M.SLIDE_SPEED * dt / R
        ];
        var sL = Math.sqrt(sd[0] * sd[0] + sd[1] * sd[1] + sd[2] * sd[2]) || 1;
        p.dir = [sd[0] / sL, sd[1] / sL, sd[2] / sL];
        p.h = M._groundAtUnit(p.dir);
        out.slide = 1; out.blocked = 1;
        M._spd = 0;                            /* 顶住了就是顶住了，不许继续蓄速 */
      } else {
        p.dir = nd; p.h = g1; out.moved = 1;
      }
      out.ground = p.h;
    } else {
      /* 站着也逐帧贴高：地形被建造/整平改动时脚不会陷进去或飘起来。 */
      p.h = M._groundAtUnit(p.dir);
      out.ground = p.h;
    }
    p.yaw = yaw;
    /* v158.32：`p.v` 从"恒 [0,0,0]"改成**真实速度向量** —— 动画相位、镜头滞后、
       探针都该读它，而不是读那个写死的 WALK_SPEED。 */
    p.v = [_mvDir[0] * M._spd, _mvDir[1] * M._spd, _mvDir[2] * M._spd];
    out.spd = +M._spd.toFixed(4);
    if (Math.abs(M._spd) > 0.15) out.moved = 1;
    M.setPlayerPose(p);
    var chk = M.playerPose();
    out.gap = +Math.abs(chk.h - M._groundAtUnit(chk.dir)).toFixed(4);
    return out;
  };

  /* ============================================================
   * v158.20（老板「去掉人物模式 · 只提示人物位置 · 让人物真实走动起来」）
   * ------------------------------------------------------------
   * 点地图 = 小人**真的走过去**：不切视角、不瞬移、不新增"模式"。
   * 只记一个目标格，渲染循环每帧沿球面弧线推进；到了停、再交回交互。
   * 相机不动 —— 这是战略视角，镜头由玩家自己缩放平移，不是"人物模式"。
   * （v151 前传曾有「点地图 = 走路」的玩法，v157.85 前传退役时被删；这里恢复它，
   *   并把它接到现有的 _openCellPanel 交互上 —— 走过去和看信息同时发生。）
   * ============================================================ */
  M._walkTo = -1;
  /* ============================================================
   * v158.37（老板「存在高度跳变」）：自动走"到达"判据的距离阈值。
   * ------------------------------------------------------------
   * 原值 0.6m 写在分支里 —— 到达那一帧直接把角色从"距目标 0.6m 处"
   * 锁到目标格心。探针 p_height_jump 实测：38° 坡上一帧高度跳 0.518m、
   * 相机半径跳 0.528m（键盘走路只有 0.059m/帧）——肉眼可见的"高度跳变"。
   * 收紧到 2cm：让 slerp 把最后一段走完，高度仍逐帧走 _groundAtUnit
   * 唯一出口采样；到达帧与前一帧高度差 < 2cm×坡度 ≈ 0.02m，连续。
   * ⛔ 别再调大：0.6m 的教训就是"看着很小的阈值，在陡坡上也是大跳变"。
   * ============================================================ */
  M.WALK_TO_ARRIVE_M = 0.02;
  M.walkTo = function (ci) {
    ci = ci | 0;
    if (!(_tileCells && _tileCells[ci])) return false;
    if (!GAME.state) return false;
    if (!GAME.state._avatar) M.teleportTo(ci);      /* 还没有位姿：先落到当前格 */
    M._walkTo = ci;
    return true;
  };
  M.walkStop = function () { M._walkTo = -1; return true; };
  M.walkTarget = function () { return M._walkTo; };
  /** 每帧推进（仅战略视角）：返回 {moved} / {arrived:ci} / null。FOLLOW 态交给 followAvatar。 */
  M.stepWalkTo = function (dt) {
    if (M._walkTo < 0 || M.FOLLOW) return null;
    var p = M.playerPose();
    var tc = _tileCells && _tileCells[M._walkTo];
    if (!p || !tc || !tc.dir) { M._walkTo = -1; return null; }
    dt = Math.max(0, Math.min(0.05, dt || 0.016));
    var td = tc.dir;
    var dot = p.dir[0] * td[0] + p.dir[1] * td[1] + p.dir[2] * td[2];
    dot = Math.max(-1, Math.min(1, dot));
    var ang = Math.acos(dot);                       /* 球面角距（弧度） */
    var dist = ang * R;                             /* 球面弧距（米） */
    if (dist <= M.WALK_TO_ARRIVE_M) {               /* 到达（2cm 内）→ 锁定到目标格；v158.37 收紧，见常量注释 */
      var hitCi = M._walkTo; M._walkTo = -1;
      M.setPlayerPose({ dir: [td[0], td[1], td[2]], h: M._groundAtUnit(td),
        yaw: (p.yaw || 0), v: [0, 0, 0], ci: hitCi });
      M._standVer = '';
      /* ============================================================
       * v158.24（老板「怎么走近，行为逻辑链真的有吗」）
       * ------------------------------------------------------------
       * "走过去之后要做的事"放在**到达的唯一出口**，不放在渲染循环里。
       * 原因：渲染循环只是驱动者之一（自动化/探针也会直接推 stepWalkTo），
       *   把业务放在驱动者里，换个驱动就整段失效 —— 实测手动步进时
       *   `_walkThen` 永远不执行，表现为"走到了却没勘探"。
       * 这里只做"数据层的到达动作"（勘探免费、立即完成）；
       * 面板交给外层（`_openCellPanel`）开，UI 不往下沉。
       * ============================================================ */
      var _then24 = M._walkThen;
      if (_then24 && _then24.ci === hitCi) {
        M._walkThen = null;
        if (_then24.act === 'scan') {
          try { if (GAME.resource && GAME.resource.scan) GAME.resource.scan(hitCi); } catch (eWS24) { }
          if (GAME.ui && GAME.ui.toast) GAME.ui.toast('🔍 到了，已替你勘探');
        } else if (_then24.act === 'build') {
          if (GAME.ui && GAME.ui.toast) GAME.ui.toast('🏭 到地块了 —— 可以建采集场');
        }
      }
      return { arrived: true, ci: hitCi };
    }
    var step = Math.min(dist, M.WALK_SPEED * dt);
    /* v158.20：**球面大圆插值（slerp）**，不是线性插值再归一化 ——
       后者在夹角大时弧长会明显缩水、极端情况（近对跖）直接退化，
       实测"点远处那一格"会越走越偏（dot 0.26 / 距目标 392m）。 */
    var stepAng = Math.min(ang, step / R);
    var sinA = Math.sin(ang);
    var nd;
    if (sinA < 1e-6) {
      nd = td.slice();                              /* 重合 / 对跖的退化兜底 */
    } else {
      var w1 = Math.sin(ang - stepAng) / sinA;
      var w2 = Math.sin(stepAng) / sinA;
      nd = [p.dir[0] * w1 + td[0] * w2,
            p.dir[1] * w1 + td[1] * w2,
            p.dir[2] * w1 + td[2] * w2];
      var nL = Math.sqrt(nd[0] * nd[0] + nd[1] * nd[1] + nd[2] * nd[2]) || 1;
      nd = [nd[0] / nL, nd[1] / nL, nd[2] / nL];
    }
    /* 朝向 = 行进方向（与 stepAvatar 的 fwd 同一把尺：yaw=0 → 朝北） */
    var fr = avatarBasis(p.dir);
    var tx = td[0] - p.dir[0] * dot, ty = td[1] - p.dir[1] * dot, tz = td[2] - p.dir[2] * dot;
    var dx = tx * fr.east[0] + ty * fr.east[1] + tz * fr.east[2];
    var dz = tx * fr.south[0] + ty * fr.south[1] + tz * fr.south[2];
    var yaw = Math.atan2(dx, -dz);
    /* 不传 ci：让格锚按 dir 反算（setPlayerPose 有"同格跳过"优化，4 万顶点不会每帧跑）。 */
    M.setPlayerPose({ dir: nd, h: M._groundAtUnit(nd), yaw: yaw, v: [0, 0, 0] });
    /* 只挪图元、不重建（重建会闪）；摆腿跟上 */
    var fg = figCache && figCache['stand'] && figCache['stand'].g;
    /* v158.36：收口到唯一出口 —— 自动走路也走 syncAvatarFigure（有手臂/躯干动画），
       不再调那个会抛 avOut 的重复函数。 */
    try { M.syncAvatarFigure(dt, { moved: true, spd: M.WALK_SPEED }); } catch (eAF) { }
    return { moved: +step.toFixed(3), left: +(dist - step).toFixed(1) };
  };

  /* ============================================================
   * v158.0（P0）：第三人称跟随相机 —— Cinemachine Third Person Follow 的
   * 极简骨架：Origin(角色) → Hand(眼高) → Camera(身后 6m / 俯角 15°)。
   * ⛔ 不写 camO 任何字段：轨迹球真值是 camO.quat，碰它就会让退出跟随
   *    那一帧画面跳回；也不写 M._rAlt/_agl/_zoomTarget（那属于 placeCamera）。
   * ============================================================ */
  M.FOLLOW_DIST = 6.0;
  M.FOLLOW_PITCH = 15;
  M.FOLLOW_DAMP = 0.15;
  M._followPos = null;

  /* ============================================================
   * v158.22（老板「操控一小人走在地面上」）：**把小人摆到连续位姿 + 摆腿**
   * ------------------------------------------------------------
   * 从 followAvatar 里抽出来的公用出口，两个相机共用：
   *   · followAvatar（街区自动落位 / 旧第三人称）
   *   · 地表跟随相机（_surfAvatarCam，星露谷视角）—— 那套只管镜头，不管模型，
   *     过去地表时小人停在格心、腿也不动，近看就是"人贴地滑行"。
   * 只读位姿；相位跟速度（步幅 1.5m 口径），一停立刻归零。
   * ============================================================ */
  M.syncAvatarFigure = function (dt, avOut) {
    var p = M.playerPose();
    if (!p) return null;
    dt = Math.max(0, Math.min(0.05, dt || 0.016));
    var fg = (figCache && figCache['stand']) ? figCache['stand'].g : null;
    if (!fg) return null;
    /* v158.67（老板「走动时脸要跟着变，不能像螃蟹横着走」）
       ⚠️ 模型正面是 **+Z**（placeFigure 注释里就写着"没有就正面朝南（+Z）"），
       而位姿 yaw 的"前"是 east·sin(yaw) − south·cos(yaw)。
       实测：按 W 走时模型的 +X（肩膀那条宽轴）与移动方向只差 19.9° —— 等于
       侧着身子走。换算关系：+Z(φ) = south·cosφ + east·sinφ，令它对齐 fwd(yaw)
       得 φ = 180° − yaw。 */
    placeFigureAtDir(fg, p.dir, 180 - (p.yaw || 0) * 180 / Math.PI, M._airH || 0);
    var _mv = !!(avOut && avOut.moved);
    M._figMoving = _mv;                            /* v158.19：figureOf().walking 读它 */
    /* v158.33：相位跟**真实速度**（v158.32 加了起步/刹车，慢走腿要慢、刹车腿要收） */
    var _spd = (avOut && isFinite(avOut.spd)) ? Math.abs(avOut.spd) : (_mv ? M.WALK_SPEED : 0);
    if (_spd > 0.12) M._figPhase = (M._figPhase || 0) + dt * (_spd / 1.5) * Math.PI;
    else M._figPhase = 0;
    /* 摆幅也跟速度：起步那一下是"小步"，不是一上来就甩大腿 */
    var _amp = 0.6 * Math.min(1, 0.25 + _spd / Math.max(0.1, M.WALK_SPEED));
    var _sw = _spd > 0.12 ? Math.sin(M._figPhase) * _amp : 0;
    var _legs = fg.userData && fg.userData.legs;
    if (_legs && _legs.length) {
      _legs[0].rotation.x = _sw;
      if (_legs[1]) _legs[1].rotation.x = -_sw;
    }
    /* 手臂反相摆（左腿前 → 右臂前），幅度略小于腿 */
    var _arms = fg.userData && fg.userData.arms;
    if (_arms && _arms.length) {
      _arms[0].rotation.x = -_sw * 0.85;
      if (_arms[1]) _arms[1].rotation.x = _sw * 0.85;
    }
    /* 躯干随速度前倾（最多 ~7°）：站着笔直、跑起来前压 —— 人味儿的一半在这 */
    var _tor = fg.userData && fg.userData.torso;
    if (_tor) {
      var _lean = Math.min(0.12, (_spd / Math.max(0.1, M.WALK_SPEED)) * 0.12);
      _tor.rotation.x = _lean;
    }
    /* 3cm 上下颠簸（与街区同一口径）：纯滑行最大的观感破绽是"身体高度完全不抖"。 */
    if (_mv && _spd > 0.12) fg.position.y += Math.abs(Math.sin(M._figPhase)) * 0.03 * (fg.userData.baseScale || 1);
    /* 脚步声的视觉那半：相位每过 π = 一步，脚下踢一团土 */
    if (_spd > 0.45) {
      var _si = Math.floor(M._figPhase / Math.PI);
      if (M._figStepIdx == null) M._figStepIdx = _si;
      else if (_si !== M._figStepIdx) { M._figStepIdx = _si; _dustSpawn(fg.position, fg.userData.baseScale || 1); }
    } else {
      M._figStepIdx = null;
    }
    return fg;
  };

  M.followAvatar = function (dt, avOut) {
    var p = M.playerPose();
    if (!p) return null;
    dt = Math.max(0, Math.min(0.05, dt || 0.016));
    var fr = avatarBasis(p.dir);
    var yaw = p.yaw || 0;
    var fwd = [
      fr.east[0] * Math.sin(yaw) - fr.south[0] * Math.cos(yaw),
      fr.east[1] * Math.sin(yaw) - fr.south[1] * Math.cos(yaw),
      fr.east[2] * Math.sin(yaw) - fr.south[2] * Math.cos(yaw)
    ];
    var eyeY = R + p.h + 1.7;                      // 1.7m 眼高（不可谈判的人体常量）
    var P = [p.dir[0] * eyeY, p.dir[1] * eyeY, p.dir[2] * eyeY];
    var rise = M.FOLLOW_DIST * Math.tan(M.FOLLOW_PITCH * Math.PI / 180);
    var target = [
      P[0] - fwd[0] * M.FOLLOW_DIST + fr.up[0] * rise,
      P[1] - fwd[1] * M.FOLLOW_DIST + fr.up[1] * rise,
      P[2] - fwd[2] * M.FOLLOW_DIST + fr.up[2] * rise
    ];
    function liftOutOfGround(v) {
      var L = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1;
      var d = [v[0] / L, v[1] / L, v[2] / L];
      var floor = R + M._groundAtUnit(d) + 0.5;
      var r = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
      if (r < floor) return [d[0] * floor, d[1] * floor, d[2] * floor];
      return v;
    }
    target = liftOutOfGround(target);
    if (!M._followPos) M._followPos = target.slice();
    var k = 1 - Math.exp(-dt / M.FOLLOW_DAMP);      // 帧率无关的指数阻尼
    for (var i = 0; i < 3; i++) M._followPos[i] += (target[i] - M._followPos[i]) * k;
    M._followPos = liftOutOfGround(M._followPos);
    cam.position.set(M._followPos[0], M._followPos[1], M._followPos[2]);
    cam.up.set(fr.up[0], fr.up[1], fr.up[2]);
    cam.lookAt(P[0], P[1], P[2]);
    cam.updateMatrixWorld();
    /* v158.22：摆人 + 摆腿走公用出口（地表跟随相机也调它，近看不许滑行）。 */
    M.syncAvatarFigure(dt, avOut);
    var dx = M._followPos[0] - P[0], dy = M._followPos[1] - P[1], dz = M._followPos[2] - P[2];
    var dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    var horiz = Math.sqrt(dx * dx + dz * dz);
    var fL = Math.sqrt(M._followPos[0] * M._followPos[0] + M._followPos[1] * M._followPos[1]
      + M._followPos[2] * M._followPos[2]) || 1;
    var fdir = [M._followPos[0] / fL, M._followPos[1] / fL, M._followPos[2] / fL];
    return {
      dist: +dist.toFixed(3),
      pitch: +(Math.atan2(dy, Math.max(0.01, horiz)) * 180 / Math.PI).toFixed(3),
      groundGap: +(fL - R - M._groundAtUnit(fdir)).toFixed(3)
    };
  };

  /* 进入/退出跟随态。进入时把角色放到相机当前看的方向，避免"一按 Tab 人瞬移"。 */
  M.setFollow = function (on) {
    on = !!on;
    if (!M.PLAYER_AVATAR) on = false;
    if (on) {
      var d = camO.dir || [0, 1, 0];
      if (!GAME.state || !GAME.state._avatar) {
        M.setPlayerPose({ dir: [d[0], d[1], d[2]], h: M._groundAtUnit(d), yaw: 0, v: [0, 0, 0] });
      } else {
        /* v158.14：新开局 migrateAvatar158 早把 _avatar 建好了，上面那条就不会走 ——
           于是 _standCi 一直是空，playerCi() 恒 -1，"脚下是不是城格"无从判断，
           下面自动进街区永远触发不了（实测就是这个原因）。这里同出口写回一次
           （位姿逐位不动），只为让 setPlayerPose 内部按 dir 反算格锚。 */
        M.setPlayerPose(M.playerPose());
      }
      /* v158.42：进出地表走平滑跳转，高度连续（原 surfaceMode 直接写 dist 会硬跳）。 */
      _zoomTo(R + elevAvgAt(camO.dir || [0, 1, 0]) + (M.SURF_EYE || 1.7) * 1.5);
      M._followPos = null;
    } else {
      /* v158.14：退出跟随必须把相机放回轨道高度。只清 FOLLOW 会让 camO.dist
         停在进地表时写的 302，人走了、镜头还贴在地面上 —— 实机表现是
         「Q 回星球后满屏一片蓝」（就是贴在球面上看海）。surfaceMode(false)
         把 dist 复位到 R*2.9，即进地表前的战略视野。 */
      try { _zoomTo(R * 2.9); } catch (eSm) { }
    }
    M.FOLLOW = on;
    /* v158.14（老板「我至今没有发现操作选项」）：跟随态常驻操作条。
       与底栏「🧍 人物」高亮同一个开关，进出都走这一条出口，
       不在别处单独写 DOM（否则按钮/Tab/退出三条路径会各写一份、状态打架）。 */
    if (GAME.ui && GAME.ui.renderFollowHud) GAME.ui.renderFollowHud(on);
    /* v158.14：站在城市格上进人物视角 → 直接落到街区（见 M.AUTO_DISTRICT 说明）。
       与面板「🚶 走进街区」同一个 enter 出口；失败静默落回纯球面站位。 */
    if (on && M.AUTO_DISTRICT !== false && M.DISTRICT !== false
      && GAME.district && GAME.district.enter && !GAME.district.active) {
      try {
        var _adCi = M.playerCi(), _adCity = null;
        var _adCs = (GAME.state && GAME.state.cities) || [];
        for (var _adi = 0; _adi < _adCs.length; _adi++) {
          if (_adCs[_adi] && _adCs[_adi].ci === _adCi) { _adCity = _adCs[_adi]; break; }
        }
        if (_adCity) {
          var _adR = GAME.district.enter(_adCi, _adCity);
          if (_adR && _adR.ok) {
            if (GAME.ui && GAME.ui.renderDistrictHud) GAME.ui.renderDistrictHud(true);
            M._districtWasActive = true;
            if (GAME.ui && GAME.ui.toast) GAME.ui.toast('🚶 已在城内街区 · WASD / 方向键走 · Q 回星球');
          }
        }
      } catch (eAd) { }
    }
    /* 退出跟随 = 同时退出街区（否则人留在街道上，球面位姿与街区态打架）。
       ⚠️ 不在这里清 M._districtWasActive —— 渲染循环的 else 分支靠它调一次
       D.resetCam()，提前清掉会让街区相机的过渡起点残留（下一轮进街区闪一下）。 */
    if (!on && GAME.district && GAME.district.active && GAME.district.exit) {
      try {
        GAME.district.exit();
        if (GAME.ui && GAME.ui.renderDistrictHud) GAME.ui.renderDistrictHud(false);
      } catch (eDx) { }
    }
    if (!on && GAME.ui && GAME.ui.renderInteractHint) {
      M._interactHintSig = '';                       /* 退出跟随立刻收提示，不留在屏幕上 */
      GAME.ui.renderInteractHint(null);
    }
    /* ⛔ v158.20（老板「去掉人物模式」）：这里原来是"同步底栏「🧍 人物」按钮高亮"，
       按钮已删 → 整段退役（留着就是孤儿按钮引用，audit 会拦）。 */
    if (GAME.ui && GAME.ui.renderMapCanvas) GAME.ui.renderMapCanvas();
    return M.FOLLOW;
  };

  /* ============================================================
   * v153b（老板：「可以在星球地表上逐格移动」）——
   * 走路时不是"瞬移一格"，而是**沿地表最短弧插值走过来**（~220ms），
   * 走的那 0.22 秒里腿在摆；到了再触发一次"落脚"动作（`state._walkTo` 清空）。
   * 地图上其他人（战斗单位）走地表由 `M.surfaceWalk()` 同一套插值处理。
   * ============================================================ */
  /* ⛔ v157.85：`walkAnim` / `M.walkDur` / `slerpVec` / `startWalk` 整条链删除 ——
     它们只服务「前传君主点地图沿地表走过去」（`M.buildLordWalking`）。
     前传退役后没有人偶需要逐格插值，城市人偶换格直接重摆（`buildFigures`）。 */
  /* ============================================================
   * v92.240k（老板：「在地图界面的地块上放置物体……形成标准化的物品放置和组件引擎」）
   * ------------------------------------------------------------
   * 这一层只认数据层 `GAME.place`（js/placement.js）：
   *   · 读 `all()` 摆网格，`ver()` 变了才全量重建（放置/拆除/旋转都会 bump）；
   *   · 外观走**程序化几何**（物品目录里的 `geo.parts`：box/cyl/cone/sphere），
   *     不依赖美术资源 —— 往后加物品只改目录一行，这里一行都不用动。
   * 摆放算法沿用 `placeFigure`（+Y 对齐格法线 + 贴地），
   * 唯一区别：朝向用**玩家可控的 yaw**（记录里带 y 字段），不是按 ci 随机。
   * ============================================================ */
  var plRoot = null, plGhost = null, _plVer = -1;

  /* 一格的世界宽度（40962 格时 ≈3.26）。目录里的 w=1 取 0.8 格宽 ——
     太大会糊住相邻格，太小则像地上撒了把芝麻。 */
  function propScale() {
    var n = (_tileCells || []).filter(Boolean).length || 1;
    var cellW = Math.sqrt(4 * Math.PI * R * R / n) || 1;
    return Math.max(0.6, Math.min(9, cellW * 0.8));
  }
  function disposeTree(g) {
    if (!g) return;
    g.traverse(function (o) {
      if (o.geometry && o.geometry.dispose) o.geometry.dispose();
      if (o.material && o.material.dispose) o.material.dispose();
    });
  }
  /* ghost: null=实体 / 'ok'=合法预览 / 'bad'=非法预览（染红） */
  function makeProp(item, ghost) {
    var grp = new THREE.Group();
    var parts = (item && item.geo && item.geo.parts) || [];
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i], geo = null;
      if (p.k === 'cyl') geo = new THREE.CylinderGeometry(p.r || 0.2, p.r || 0.2, p.h || 0.4, 10);
      else if (p.k === 'cone') geo = new THREE.ConeGeometry(p.r || 0.2, p.h || 0.4, 10);
      else if (p.k === 'sphere') geo = new THREE.SphereGeometry(p.r || 0.2, 10, 8);
      else geo = new THREE.BoxGeometry(p.w || 0.4, p.h || 0.4, p.d || 0.4);
      var col = (p.c == null ? 0x8a8577 : p.c);
      var mat = ghost === 'bad'
        ? new THREE.MeshBasicMaterial({ color: 0xff5a5a, transparent: true, opacity: 0.40, depthWrite: false })
        : ghost === 'ok'
          ? new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.55, depthWrite: false })
          /* v158.73：加一层**自发光**（基础色的 45%）。
             病根：地表其他东西（地砖/树/草）都是 unlit BasicMaterial，
             只有放置物是 Lambert —— 夜里光照一弱，房子/机器**整块漆黑**，
             看上去像一块剪影（v15873-B 实机图抓出"发电站的板子是黑的"）。
             emissive 让它在任何光照下都保留形体与颜色，又不至于像发光体。 */
          : new THREE.MeshLambertMaterial({
            color: col,
            emissive: new THREE.Color(col).multiplyScalar(0.45)
          });
      var m = new THREE.Mesh(geo, mat);
      m.position.set(p.x || 0, p.y || 0, p.z || 0);
      if (p.rx) m.rotation.x = p.rx * Math.PI / 180;
      grp.add(m);
    }
    return grp;
  }
  /* 把一件物品坐到某格上：+Y 对法线、贴地表、再绕竖轴转 yaw（度）。
     ============================================================
     v156.25：这里与 `surfaceQuad(ci, yaw)` **数学等价**（实测 |dot|=1.000000000000，
       上轴偏差 5e-16 = 浮点噪声；见 .workbuddy/tools/show/probe_axis_equiv.js）：
         setFromUnitVectors(up, n)  → 「对齐」四元数
         rotateY(θ)                 → **局部轴**右乘（three 的实现就是 q × qY）
       和 surfaceQuad 里 `q × qY(局部)` 是同一个式子，只是写法不同。
     ⛔ 唯一要守的判据：**转身永远绕局部轴**。
       反例（v156.19 城堡朝向错乱的真因）：`q.multiply(绕世界法线`n`的四元数)`。
       四元数右乘是"先转右边、再转左边" —— 拿世界轴当右边，等于先把物体上轴
       从法线上掰开、再用 q 拉回来，于是每座城随机歪 0~90°（实测 18.6° / 142°）。
     以后若要合并这两处：**整段替换 + 跑探针复验**，不要"顺手"把 rotateY
       换成绕世界轴的写法 —— 那种改动看起来更"对称"，但它就是上面那个 bug。
     ============================================================ */
  /* 把物件坐到**方格 (i,j) 的格心**上。
     v157.26：位置改由 gridCellDir 给（方格坐标系），高度走 groundHAt（含整平台面）。 */
  function seatProp(g, i, j, yawDeg) {
    var d = null;
    try { d = M.gridCellDir(i, j); } catch (e0) { d = null; }
    if (!d) return false;
    /* v157.21：**必须走 groundHAt**（含整平台面），不能再用 sphElev（只认自然地形）。
       旧写法的后果：在抬高的台地上放树 → 树落在原地形高度 → 整棵埋进台面里看不见；
       在挖低的台地上放 → 树浮在半空。这正是老板说的"放置很不稳定"。
       抬 0.05 是防 z-fighting（砖面本身已经比地面高 SURF_PLIFT=0.4，物件再高一点）。 */
    /* 还要**再加砖厚**：地表层的地砖面比地形高 SURF_PLIFT(0.4)，
       只按地形坐的话物件会陷进砖里 0.35 米（实测树根看不见）。 */
    var rr = R + groundHAt(d) * HSC + (M.SURF_PLIFT == null ? 0.4 : M.SURF_PLIFT) + 0.05;
    g.position.set(d[0] * rr, d[1] * rr, d[2] * rr);
    var n = new THREE.Vector3(d[0], d[1], d[2]).normalize();
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
    g.rotateY((+yawDeg || 0) * Math.PI / 180);
    g.userData.i = i; g.userData.j = j;
    return true;
  }
  function buildPlacements() {
    if (plRoot) { scene.remove(plRoot); disposeTree(plRoot); plRoot = null; }
    var PLc = GAME.place;
    if (!PLc || !PLc.all) return;
    var all = PLc.all(), sc = propScale();
    plRoot = new THREE.Group();
    for (var key in all) {
      var rec = all[key]; if (!rec) continue;
      var it = PLc.item(rec.i); if (!it) continue;
      var g = makeProp(it, null);
      var okSeat = false;
      if (key.indexOf(',') > 0) {
        /* v157.26 新键："i,j" */
        var pr = key.split(',');
        okSeat = seatProp(g, +pr[0], +pr[1], rec.y);
      } else if (_tileCells && _tileCells[+key]) {
        /* 旧档（六边形 ci 键）：按老位置摆，别让玩家的房子凭空消失 */
        var oc = _tileCells[+key];
        var od = oc.dir;
        var orr = R + groundHAt(od) * HSC + (M.SURF_PLIFT == null ? 0.4 : M.SURF_PLIFT) + 0.05;
        g.position.set(od[0] * orr, od[1] * orr, od[2] * orr);
        g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0),
          new THREE.Vector3(od[0], od[1], od[2]).normalize());
        g.rotateY((+rec.y || 0) * Math.PI / 180);
        okSeat = true;
      }
      if (!okSeat) { disposeTree(g); continue; }
      g.scale.setScalar(sc * (+rec.s || 1));
      plRoot.add(g);
    }
    scene.add(plRoot);
  }
  M.buildPlacements = buildPlacements;

  /* ============================================================
   * v158.73（老板「地面建造资源建筑后，该地块上并没有出现建筑，
   *   增加资源建筑的 3D 建模」）
   * ------------------------------------------------------------
   * 资源建筑在 v158.13 之后已经活在**星球地块**上（`state.resources[pid][ci].plant`），
   * 但地表只有地块颜色变化，没有实体 —— 玩家"建了厂却看不见厂"。
   * 这里按类型生成实体（造型在 DATA.EXT_BUILDINGS[type].geo，复用 makeProp）：
   *   · 只画**脚下这一片**（与地标同一个 dot > 0.985 ≈ 52m 的早退闸）；
   *   · **首次见到某格**的产地时，顺手把 3×3 整平（`autoLevelAround`）——
   *     建筑自己把地基推开，这比"从地形生成端逐格匹配"普适（老板原话的疑问，
   *     行业做法也是"建筑带地基"：底座 + 平整，而不是让地形知道每栋楼在哪）；
   *   · sig = ci:type:lv 串 —— 建/升级/拆都会变，变了才重建。
   * ============================================================ */
  var plantRoot = null, _plantSig = '';
  var _plantLeveled = {};                 /* ci → 1：这一格已经整平过（幂等） */
  var PLANT_MAX = 20;
  function plantGeoOf(type) {
    var eb = (GAME.DATA && GAME.DATA.EXT_BUILDINGS) ? GAME.DATA.EXT_BUILDINGS[type] : null;
    if (!eb || !eb.geo) return null;
    return eb.geo;
  }
  function buildPlants(force) {
    var RS = GAME.resource;
    if (!RS || !RS.plantsOf) return 0;
    var pid = (GAME.state && GAME.state.mapPlanetId != null) ? GAME.state.mapPlanetId : null;
    var list = [];
    try { list = RS.plantsOf(null, pid) || []; } catch (eP0) { list = []; }
    var cdir = camO.dir || [0, 1, 0];
    var cand = [];
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      if (!e || e.ci == null || !SP || !SP.cells || !SP.cells[e.ci]) continue;
      var d = SP.cells[e.ci].dir;
      if (!d) continue;
      var dot = d[0] * cdir[0] + d[1] * cdir[1] + d[2] * cdir[2];
      if (dot < 0.985) continue;             /* 这一片之外的不算（同地标） */
      cand.push({ e: e, d: d, dot: dot });
    }
    var sig = (M._surf ? 's' : 'o') + cand.map(function (c) {
      return c.e.ci + ':' + c.e.type + ':' + (c.e.lv | 0);
    }).join(',');
    if (!force && sig === _plantSig && plantRoot) return cand.length;
    _plantSig = sig;
    if (plantRoot) { scene.remove(plantRoot); disposeTree(plantRoot); plantRoot = null; }
    if (!cand.length) return 0;
    cand.sort(function (a, b) { return b.dot - a.dot; });
    var grp = new THREE.Group(); grp.name = 'surfPlants';
    var sc = Math.max(0.8, Math.min(2.2, propScale() * 0.32));
    var made = 0;
    for (var k = 0; k < cand.length && made < PLANT_MAX; k++) {
      var c = cand[k];
      var geo = plantGeoOf(c.e.type);
      if (!geo) continue;
      var g = makeProp({ geo: geo }, null);
      var gp = null;
      try { gp = M.gridCellOf([c.d[0], c.d[1], c.d[2]]); } catch (eP1) { gp = null; }
      if (!gp) { disposeTree(g); continue; }
      /* 建筑自己整地：首次见到才做（写 terrain 层，幂等） */
      if (!_plantLeveled[c.e.ci]) {
        _plantLeveled[c.e.ci] = 1;
        /* v158.74（第 16 条）：与落位同一口径（5×5），否则"建厂"和"放东西"两种
           方式会在同一个格上留下两种大小的院坝。 */
        try { M.autoLevelAround(gp.i, gp.j, M.SURF_LEVEL_R || 1); } catch (eP2) { }
      }
      if (!seatProp(g, gp.i, gp.j, 0)) { disposeTree(g); continue; }
      g.scale.setScalar(sc);
      g.userData.ci = c.e.ci; g.userData.plant = c.e.type;
      grp.add(g);
      made++;
    }
    plantRoot = grp;
    scene.add(plantRoot);
    return made;
  }
  M.buildPlants = function () { return buildPlants(true); };
  M._plantGeoOf = plantGeoOf;

  /* ============================================================
   * v157.47（P1 · 探索实体化）：遗迹 / 村社 / 营地 在地表上是**实物**
   * ------------------------------------------------------------
   * 病灶：三者在战略视图里是整格涂色 + 点开面板；**贴地时什么都看不见** ——
   * "探索"永远发生在面板列表里，玩家没有"走过去看看"这个动作。
   *
   * 现在：站在地表时，相机附近（SURF_GRID_RANGE 格内）的那几处会立成实物：
   *   遗迹 = 断柱 · 村社 = 草屋 · 营地 = 帐篷。
   * 点它 → 走 `_openCellPanel(ci)`，与战略视图点同一格**同一个出口** ——
   * 不新增面板、不新增存档字段，只补"看得见、点得到"。
   *
   * 为什么不做"走过去自动触发"：这个游戏没有玩家化身，"走"= 左键平移相机，
   * 自动触发会让"平移看地形"变成"一路踩雷"。所以是**看得见 + 点得到**。
   * ============================================================ */
  var lmRoot = null, _lmSig = '', _lmAt = 0;
  var LM_MAX = 24;                    /* 同屏最多 24 个 —— 地表只有 ±44 米，再多也没地方站 */
  function lmSig() {
    var n1 = 0, n2 = 0, n3 = 0;
    /* v158.25：n1（遗迹数）随遗迹系统退役，恒 0 */
    try { n2 = Object.keys((GAME.state && GAME.state.villages) || {}).length; } catch (e2) { }
    try { n3 = Object.keys((GAME.camp && GAME.camp.found) ? GAME.camp.found() : {}).length; } catch (e3) { }
    return (M._surf ? 's' : 'o') + n1 + '/' + n2 + '/' + n3;
  }
  function lmMesh(kind) {
    var g = new THREE.Group();
    /* ⛔ 用 MeshBasicMaterial（无光照），不是 Lambert：这一层地表的其余部分
       （地砖/草/树）都是无光照平色，场景里没有够亮的光源 —— 实测 Lambert
       渲出来是**近黑**的一块，像贴了个洞。平色反而和周围一致。 */
    var mk = function (geo, col, x, y, z) {
      var m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col }));
      m.position.set(x || 0, y || 0, z || 0);
      g.add(m);
      return m;
    };
    /* ⛔ v158.25：'ruin' 造型（断柱+斜梁）随遗迹系统退役。 */
    if (kind === 'village') {
      /* 草屋：圆墙 + 锥顶，和玩家的"木屋"区分开（那道是方屋） */
      mk(new THREE.CylinderGeometry(0.86, 0.96, 0.86, 8), 0x8d6e4b, 0, 0.43, 0);
      mk(new THREE.ConeGeometry(1.12, 0.95, 8), 0xa8845c, 0, 1.13, 0);
    } else {
      /* 营地：帐篷 */
      mk(new THREE.ConeGeometry(0.92, 1.5, 5), 0x7a6a55, 0, 0.75, 0);
    }
    return g;
  }
  function buildLandmarks(force) {
    var sig = lmSig();
    if (!force && sig === _lmSig) return 0;
    _lmSig = sig;
    if (lmRoot) { if (scene) scene.remove(lmRoot); disposeTree(lmRoot); lmRoot = null; }
    if (!scene || !M._surf || !SP || !SP.cells) return 0;
    var cand = [];
    var push = function (ci, kind) {
      ci = +ci;
      if (!(ci >= 0) || !SP.cells[ci]) return;
      cand.push({ ci: ci, kind: kind });
    };
    /* ⛔ v158.25：遗迹地标随遗迹系统退役。 */
    try { var vs = (GAME.state && GAME.state.villages) || {}; for (var k2 in vs) push(k2, 'village'); } catch (e2) { }
    try { var cf = (GAME.camp && GAME.camp.found) ? GAME.camp.found() : {}; for (var k3 in cf) push(k3, 'camp'); } catch (e3) { }
    if (!cand.length) return 0;
    /* 先按"离相机中心多远"排一遍：地表只有 ±44 米，远处那些算了也放不下 */
    var cdir = camO.dir || [0, 1, 0];
    for (var q = 0; q < cand.length; q++) {
      var cd = SP.cells[cand[q].ci].dir || [0, 1, 0];
      cand[q].dot = cd[0] * cdir[0] + cd[1] * cdir[1] + cd[2] * cdir[2];
    }
    cand.sort(function (a, b) { return b.dot - a.dot; });
    var range = (M.SURF_GRID_RANGE == null ? 22 : M.SURF_GRID_RANGE);
    /* ⛔ 不套 `propScale()`：那是给**物品 prefab** 用的（它的部件只有 0.3~0.6 米，
       乘 4.2 倍才到 1.5~2.5 米）。地标几何是按**米**建的（断柱 2.6 米），
       再乘 4.2 就成了 11 米巨物 —— 实测相机直接钻进模型里，画面一片黑。 */
    var grp = new THREE.Group();
    grp.name = 'surfLandmarks';
    var made = 0;
    for (var i = 0; i < cand.length && made < LM_MAX; i++) {
      var c = cand[i], cell = SP.cells[c.ci];
      /* 已经按 dot 降序 → 一旦掉出"脚下这一片"就直接停，不再对后面几百处算投影。
         0.985 ≈ 10° ≈ 52 米（R=300），刚好盖住 ±44 米的地表 patch。
         这条早退是平移时重建的成本闸：没有它，每次跨格都要对全部遗迹/村社算一遍。 */
      if (c.dot < 0.985) break;
      var dd = cell && cell.dir;
      if (!dd) continue;
      var gpos = null;
      try { gpos = M.gridAt([dd[0] * R, dd[1] * R, dd[2] * R]); } catch (e4) { gpos = null; }
      if (!gpos) continue;
      /* gridAt 会给一个格子号，但"在不在这一片地表里"要自己判 —— 不然会把
         地球背面的地标也摆到脚下（v157.26 踩过一次同类：漏减格锚偏移）。 */
      if (Math.abs(gpos.i) > range || Math.abs(gpos.j) > range) continue;
      var mesh = lmMesh(c.kind);
      if (!seatProp(mesh, gpos.i, gpos.j, 0)) { disposeTree(mesh); continue; }
      /* 几何按米建模；1.3 倍是"看清"与"不突兀"之间的折中
         （实测 1.0 在 15 米外只剩一小块灰，和草丛分不开）。 */
      mesh.scale.setScalar(1.3);
      mesh.userData.ci = c.ci;
      mesh.userData.kind = c.kind;
      grp.add(mesh);
      made++;
    }
    lmRoot = grp;
    scene.add(lmRoot);
    return made;
  }
  M.buildLandmarks = function (force) { return buildLandmarks(force !== false); };
  /* v157.48 探针出口：落地抬视线的一次性过渡是否还在跑。
     自检必须先等它为 false 再测"静止漂移"，否则会把过渡当成"自己在动"。 */
  M._tiltActive = function () { return !!_surfTilt; };

  M.landmarkStats = function () {
    return { n: lmRoot ? lmRoot.children.length : 0, sig: _lmSig };
  };
  /* 探针出口（与 `_camObj` 同规格）：给实机自检取地标的世界坐标投影，不参与逻辑。 */
  M._lmObj = function () { return lmRoot; };

  /* 幽灵预览：手上拿着东西时跟着格子走。itemId 为空或 ci<0 → 清掉。
     合法=原色半透明；非法（未探明 / 已占用）= 整件染红，玩家一眼看出放不下。 */
  M.PLACE_YAW = 0;                     /* 手上那件的朝向（度），R 键 / 工具条按钮改 */
  M.ghost = function (itemId, i, j, yaw) {
    M.clearGhost();
    var PLc = GAME.place;
    if (!PLc || !itemId || i == null || j == null) return false;
    var it = PLc.item(itemId); if (!it) return false;
    var chk = PLc.canPlace ? PLc.canPlace(i, j, itemId) : { ok: true };
    var g = makeProp(it, chk.ok ? 'ok' : 'bad');
    if (!seatProp(g, i, j, (yaw == null ? (M.PLACE_YAW || 0) : yaw))) { disposeTree(g); return false; }
    g.scale.setScalar(propScale());
    plGhost = g;
    scene.add(plGhost);
    return true;
  };
  M.clearGhost = function () {
    if (!plGhost) return;
    scene.remove(plGhost); disposeTree(plGhost); plGhost = null;
  };

  /* ============================================================
   * v92.241（老板）：**陨石带** —— 星球外一圈确定性生成的碎屑。
   * ------------------------------------------------------------
   * · 数据全在 `GAME.belt`（js/belt.js）：同 (seed, spec) 必得同一条带，
   *   因此**不进存档** —— 换回来重算即可，不会出现"存档里的带与星球对不上"。
   * · 这里只负责画：一个 InstancedMesh（无 InstancedMesh 时退回单体网格并限量）。
   * · 每块石头按**开普勒第三定律**绕行（外圈更慢），带看着才"活"而不是整圈平移。
   * · 后续「星际采矿」直接读 `GAME.belt.rockOf(id)` / `yieldOf()`，不用改这里。
   * ============================================================ */
  /* ⛔ 本文件第 16 行是 `'use strict'` —— 这里**漏一个 var 就是 ReferenceError**，
     不是"静默变全局"。v92.241 首版漏了 `_beltVer`：tick 每帧读它 → 抛错 → 渲染循环整条死掉
     → 画布只剩 CSS 底色（`--map-ground: #84a050`），老板看到的就是"新开游戏一片青绿色"。
     `node --check` 查不出这种错，只能靠"标识符必须有 var"来守。 */
  var beltRoot = null, _beltIM = null, _beltRocks = null, _beltMs = [], _beltT0 = 0, _beltVer = -1;
  var _beltTmpM = null, _beltTmpQ = null, _beltTmpE = null, _beltTmpP = null, _beltTmpS = null;
  /* v92.246（复核）：这个函数**每帧**被 `M.beltVer()` 调一次。
     原来每次都 `specOf()` 新建一个对象再交给 `BL.current()` 拼 13 段字符串做 key ——
     纯浪费。现在按"原始 belt 参数对象的引用 + 种子"记忆，命中就直接返回上一条带
     （`planet.params.belt` 是稳定对象，引用相等即可靠）。 */
  var _beltMemo = null, _beltMemoRaw, _beltMemoSeed, _beltMemoPl;
  function beltNow() {
    if (!GAME.belt || !GAME.belt.current) return null;
    var pl = GAME.activePlanetOf ? GAME.activePlanetOf() : null;
    var seed = (pl && pl.seed) || (GAME.state && GAME.state.map && GAME.state.map.seed) || 1;
    var raw = (pl && pl.params && pl.params.belt) || null;
    /* 记忆键必须含 `pl` 本身：两颗星球**种子相同**、又都没写 belt 参数时，
       raw 都是 null —— 只比 (raw, seed) 会把 A 的带错发给 B（带的密度还受 impact 影响）。 */
    if (_beltMemo && _beltMemoRaw === raw && _beltMemoSeed === seed && _beltMemoPl === pl) return _beltMemo;
    var spec = GAME.belt.specOf ? GAME.belt.specOf(raw, pl) : null;
    _beltMemo = GAME.belt.current(seed, spec, R);
    _beltMemoRaw = raw; _beltMemoSeed = seed; _beltMemoPl = pl;
    return _beltMemo;
  }
  function buildBelt() {
    if (beltRoot) { scene.remove(beltRoot); disposeTree(beltRoot); beltRoot = null; }
    _beltIM = null; _beltRocks = null; _beltMs = [];
    if (typeof THREE === 'undefined' || !scene) return;
    var b = beltNow();
    if (!b || !b.rocks || !b.rocks.length || !b.spec || !b.spec.enabled) return;
    var rocks = b.rocks;
    beltRoot = new THREE.Group(); beltRoot.renderOrder = 4;
    var geo = new THREE.IcosahedronGeometry(1, 0);
    var mat = new THREE.MeshLambertMaterial({ color: 0x8b8175 });
    _beltT0 = Date.now();
    if (typeof THREE.InstancedMesh === 'function') {
      var im = new THREE.InstancedMesh(geo, mat, rocks.length);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage || 35048);
      /* ⛔ InstancedMesh 的包围球默认取自**基础几何**（半径 1、位于原点），
         不是一个环带 —— 一旦原点出了视锥，整条带会被整体剔除（"转个角度陨石带就没了"）。
         直接关掉剔除：240 个实例本来就不贵，稳定比省这点更值。 */
      im.frustumCulled = false;
      im.userData.belt = true;                 /* 拾取时用它认层 */
      _beltIM = im; _beltRocks = rocks;
      beltRoot.add(im);
      beltUpdate(Date.now());
    } else {
      /* 退回：单体网格。限量 140 块（软件光栅下 draw call 很贵），按尺寸从大到小取。 */
      var pick = rocks.slice().sort(function (a, c) { return c.size - a.size; }).slice(0, 140);
      _beltRocks = pick; _beltMs = [];
      for (var i = 0; i < pick.length; i++) {
        var m = new THREE.Mesh(geo, mat);
        var rr = pick[i];
        m.scale.set(rr.size, rr.size * (0.7 + 0.5 * ((rr.shape % 97) / 97)), rr.size * (0.7 + 0.5 * ((rr.shape % 61) / 61)));
        _beltMs.push(m); beltRoot.add(m);
      }
      beltUpdate(Date.now());
    }
    scene.add(beltRoot);
  }
  M.buildBelt = buildBelt;
  var _bp = [0, 0, 0];
  function beltUpdate(nowMs) {
    if (!_beltRocks) return;
    var t = (nowMs - _beltT0) / 1000;
    if (_beltIM) {
      /* 矩阵/四元数/向量全部**复用**（240 块 × 60fps 若每帧新建 ≈ 1.4 万次分配，
         在软件光栅机上会明显拖帧）。 */
      var mt = _beltTmpM || (_beltTmpM = new THREE.Matrix4());
      var q = _beltTmpQ || (_beltTmpQ = new THREE.Quaternion());
      var e = _beltTmpE || (_beltTmpE = new THREE.Euler());
      var vP = _beltTmpP || (_beltTmpP = new THREE.Vector3());
      var vS = _beltTmpS || (_beltTmpS = new THREE.Vector3());
      for (var i = 0; i < _beltRocks.length; i++) {
        var r = _beltRocks[i];
        GAME.belt.posOf(r, t, _bp);
        e.set(r.shape * 0.001, r.spin * t * 0.35, r.shape * 0.0007);
        q.setFromEuler(e);
        vP.set(_bp[0], _bp[1], _bp[2]);
        vS.set(r.size, r.size * (0.7 + 0.5 * ((r.shape % 97) / 97)), r.size * (0.7 + 0.5 * ((r.shape % 61) / 61)));
        mt.compose(vP, q, vS);
        _beltIM.setMatrixAt(i, mt);
      }
      _beltIM.instanceMatrix.needsUpdate = true;
    } else {
      for (var j = 0; j < _beltMs.length; j++) {
        var r2 = _beltRocks[j];
        GAME.belt.posOf(r2, t, _bp);
        _beltMs[j].position.set(_bp[0], _bp[1], _bp[2]);
      }
    }
  }
  M.beltUpdate = beltUpdate;
  /* 版本：参数/种子变了才重建（不是每帧）*/
  M.beltVer = function () {
    var b = beltNow();
    return b ? b.ver : 0;
  };

  /* 每帧：只把变了的人挪一下（不重建） */
  function syncFigures() {
    /* 骨骼角色每帧推进需要 dt（秒） */
    var _now = Date.now();
    var fdt = Math.min(0.05, (_now - figLastT) / 1000) || 0.016; figLastT = _now;
    /* 第一次调用时 figRoot 还不存在 —— 先建出来 */
    if (!figRoot) {
      /* ⛔ v157.85：前传首帧把君主人偶摆到 pos 的分支已删。 */
      buildFigures();
      return;
    }
    /* ⛔ v157.85：原「① 正在走的那一个：沿地表弧线插值」整段删除（前传退役）。 */
    /* ② 谁该站在哪 —— 版本变化才重建（换格只挪）
       v158.22：格锚走 `M.playerCi()` 唯一出口（它会触发开局位姿迁移）；
       直读 `state._standCi` 会让"开局从无到有"这一步不触发重建。 */
    var ver = (M.playerCi() >= 0 ? M.playerCi() : '')
      + '|' + (GAME.currentCity && GAME.currentCity() ? (GAME.currentCity().ci || '') : '')
      + '|' + ((_tileCells || []).length);
    if (ver !== M._standVer) {
      M._standVer = ver;
      /* ⛔ v157.85：君主人偶的"换格就补走路动画"已删（前传退役）。 */
      buildFigures();
      return;
    }
    /* ③ 站着时轻微呼吸/摆手（只在有人时做，开销可忽略） */
    var t = (Date.now() % 2000) / 2000;
    Object.keys(figCache).forEach(function (k) {
      var f = figCache[k], g = f.g;
      if (!g || !g.userData) return;
      if (g.userData.actor && g.userData.actor.root) {
        g.userData.actor.skill('idle');
        g.userData.actor.update(fdt);
        return;                              /* 骨骼角色自带动画，不做方块人呼吸缩放 */
      }
      if (!g.userData.legs) return;
      var br = Math.sin(t * Math.PI * 2) * 0.05;
      g.scale.y = (g.userData.baseScale || g.scale.y) * (1 + br * 0.1);
    });
  }
  /* ⛔ v157.85：`M.buildLordWalking(fromCi, toCi)` 整条删除 —— 它是前传君主
     「先摆上一格再走过来」的唯一建法，前传退役后无调用者。 */
  M.buildFigures = buildFigures;
  M.syncFigures = syncFigures;
  /* v153：给脚本/测试看小人此刻的真实世界坐标与所在格（只读出口） */
  /* ============================================================
   * v158.67：人物模型的**只读快照**（朝向四元数 / 离地）—— 探针用。
   * 之前只有 figureOf（位置 + walking），量不了"脸朝哪、脚离地多少"，
   * 于是"螃蟹走路""人浮在空中"这类问题只能靠肉眼看截图。
   * 纯读，不写任何状态。
   * ============================================================ */
  M._figureProbe = function (key) {
    var f = figCache[key || 'stand'];
    if (!f || !f.g) return null;
    var g = f.g;
    return { pos: [g.position.x, g.position.y, g.position.z],
      quat: [g.quaternion.x, g.quaternion.y, g.quaternion.z, g.quaternion.w],
      scale: g.scale.x, visible: !!g.visible };
  };
  M.figureOf = function (key) {
    var f = figCache[key || 'lord'];
    if (!f || !f.g) return null;
    /* v158.19（老板「走的好像老年痴呆一样」）：`walking` 不再恒 false ——
       球面小人的摆腿相位由 followAvatar 逐帧推进，这里如实反映"这一刻在不在走"
       （探针 / 调试要能读到；前传的行走插值仍不恢复）。 */
    return { ci: f.ci, pos: [f.g.position.x, f.g.position.y, f.g.position.z], walking: !!M._figMoving };
  };

  /* 点击拾取：Raycaster 打到地块填充 → 取格类型/等级 → 存为选中（画在画布上）*/
  M.pickAt = function (canvas, clientX, clientY, opt) {
    /* ============================================================
     * v158.74（老板第 13 条「在地面上的这个对地块的选择……用鼠标右键点击来打开
     *   地块的菜单。不然目前就完全没有办法对地块进行一个处理了」）
     * ------------------------------------------------------------
     * 病根：v158.43 定的规则是「野地在战略/地表态点击都不弹面板」（为了避免
     *   左键"又走路又弹窗"），于是**右键单击野地也什么都不发生** ——
     *   玩家从此没有任何入口处理一块普通的地。
     * 规则修正（只对右键生效，不给左键开口子）：
     *   · `opt.force = true`（右键单击传进来）→ **野地也开面板**（v157.72 口径：
     *     地块统一一层菜单，openCellPanel 本来就有野地分支）；
     *   · 左键（force 缺省）行为**一个字不改**：野地静默，物件才弹。
     * ============================================================ */
    var _force74 = !!(opt && opt.force);
    M.clearBeam();   /* v90.71（老板 7）：点选其他地块 = 其他操作 → 定位指示线消失 */
    if (!M._collider) return;
    var r = canvas.getBoundingClientRect();
    if (!r.width) return;
    var nx = ((clientX - r.left) / r.width) * 2 - 1, ny = -((clientY - r.top) / r.height) * 2 + 1;
    var rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2(nx, ny), cam);
    /* v91.30：先判**奇观天体**（点击开奇观菜单）——比地块优先。 */
    if (M._wonderBody) {
      var wh = rc.intersectObject(M._wonderBody, true);
      if (wh && wh.length && GAME.ui && GAME.ui.openWonder) { GAME.ui.openWonder(_wonderPid()); return; }
    }
    /* ============================================================
     * v92.245（老板：「星空中物体应有体积，并可点击」）
     * ------------------------------------------------------------
     * 陨石带的石块现在有真实体积（2.2~13 世界单位），并且**可点**：
     * 命中 InstancedMesh 后 `instanceId` 就是 `_beltRocks` 的下标 ——
     * 直接开一张"这块石头"的卡（储量/轨道/尺寸），也是后续**星际采矿**的入口。
     * 放在地块之前：石头在星球外侧，点它不该被误判成点地面。
     * ============================================================ */
    if (_beltIM && _beltRocks && _beltRocks.length) {
      var bh = rc.intersectObject(_beltIM, false);
      if (bh && bh.length) {
        var _bidx = bh[0].instanceId;
        var _brock = (_bidx != null && _beltRocks[_bidx]) ? _beltRocks[_bidx] : null;
        if (_brock && GAME.ui && GAME.ui.openBeltRock) { GAME.ui.openBeltRock(_brock); return; }
      }
    }
    /* v157.47（P1）：地表地标是**实物** —— 先判它。
       命中就开"那一格"的原面板（与战略视图点同一格是同一个出口），然后 return，
       免得继续落到地块分支把它当成"点了块野地"。 */
    if (lmRoot && lmRoot.children.length) {
      var _lh = rc.intersectObject(lmRoot, true);
      if (_lh && _lh.length) {
        var _lo = _lh[0].object;
        var _lci = null;
        if (_lo && _lo.userData && _lo.userData.ci != null) _lci = _lo.userData.ci;
        else if (_lo && _lo.parent && _lo.parent.userData && _lo.parent.userData.ci != null) _lci = _lo.parent.userData.ci;
        if (_lci != null) {
          M._cell = _lci;
          try { _openAndWalk(_lci); } catch (eL1) { }
          return;
        }
      }
    }
    /* ============================================================
     * v157.99：**人物与放置物**先判（老板「为什么人物不可选中，地图上的 3D 资产不可选中」）
     * ------------------------------------------------------------
     * 病根：`pickAt` 的射线只打「奇观 → 陨石 → 地标 → 碰撞球」，
     *   小人和放置物**根本不在射线集合里** —— 射线一穿而过，落在它们脚下的格子上，
     *   于是"点了小人却选中了地"，看起来就是"不可选"。
     * 修法：它们站在地面上，就该比地面**优先被命中**。
     * ============================================================ */
    if (figRoot && figRoot.children.length) {
      var _fh = rc.intersectObject(figRoot, true);
      if (_fh && _fh.length) {
        var _fci = null;
        for (var _pp = _fh[0].object; _pp; _pp = _pp.parent) {
          if (_pp.userData && _pp.userData.ci != null) { _fci = _pp.userData.ci; break; }
        }
        if (_fci != null) {
          M._lastPickKind = 'figure';
          M._cell = _fci;
          try { _openAndWalk(_fci); } catch (eF1) { }
          if (GAME.ui && GAME.ui.toast) GAME.ui.toast('👤 选中了人物（所在格已打开）');
          return;
        }
      }
    }
    if (plRoot && plRoot.children.length) {
      var _plh = rc.intersectObject(plRoot, true);
      if (_plh && _plh.length) {
        M._lastPickKind = 'prop';
        var _pci = pickCiByRay(rc, _plh[0].point);
        if (_pci >= 0) {
          M._cell = _pci;
          try { _openAndWalk(_pci); } catch (eP1) { }
          if (GAME.ui && GAME.ui.toast) GAME.ui.toast('🧱 选中了放置物（所在格已打开）');
          return;
        }
      }
    }
    /* ============================================================
     * v158.74（老板第 15 条「在地面时鼠标左键单击可以选择新的元素，包括任何
     *   3D 资产，比如树木、森林这种自然的，还有城市、自然建筑……」）
     * ------------------------------------------------------------
     * 地表景物（树干/树冠/草/芦苇/岩石）是 InstancedMesh，之前**不在射线集合**
     * 里 —— 射线穿过树打到它脚下那格，于是"点树 = 点地"，用户感知是"树不可选"。
     * 现在先判景物：命中 → instanceId 映射回格号 → 开那一格的面板并说明选中了什么。
     * 先于地面、后于放置物（放置物是玩家的资产，优先于自然物）。
     * ============================================================ */
    if (_scatterMeshes && _scatterMeshes.length) {
      var _scKind = { trunk: '树木', crown: '树冠', grass: '草丛', reed: '芦苇', rock: '岩石' };
      for (var _sq = 0; _sq < _scatterMeshes.length; _sq++) {
        var _sm = _scatterMeshes[_sq];
        if (!_sm || !_sm.userData || !_sm.userData.ciList) continue;
        var _sh = rc.intersectObject(_sm, false);
        if (_sh && _sh.length) {
          var _sid = _sh[0].instanceId;
          var _sci = (_sid != null) ? _sm.userData.ciList[_sid] : null;
          if (_sci != null) {
            M._lastPickKind = 'scatter';
            M._cell = _sci;
            try { _openAndWalk(_sci); } catch (eS1) { }
            if (GAME.ui && GAME.ui.toast) {
              GAME.ui.toast('🌿 选中了' + (_scKind[_sm.userData.scatKind] || '景物') + '（所在格已打开）');
            }
            return;
          }
        }
      }
    }
    M._lastPickKind = 'cell';
    var hit = rc.intersectObject(M._collider, false);
    /* v157w：地表模式不能拿"命中 _collider"当前置条件 —— 贴地平视时射线
       从球面掠过、根本不相交（见 hover 处注释）。真正的地面是地砖。 */
    if (!hit.length && !M._surf) { M._cell = null; if (GAME.ui && GAME.ui.renderMapCanvas) GAME.ui.renderMapCanvas(); return; }
    /* v155h → v157d：点击也走统一出口（地表模式 raycast 地砖，所见即所得） */
    var _hp = hit.length ? hit[0].point : null;
    /* v157v：建造模式点一下 = 选中四边形格（不碰 ci），交给建造流程 */
    if (M.mode === M.MODE_BUILD) {
      var _gpB = M.pickGroundPoint(rc);
      var _gcB = M.gridCellAt(_gpB);
      /* ============================================================
       * v157.21（老板「放置很不稳定」）—— **手上拿着东西时，点击 = 落位**
       * ------------------------------------------------------------
       * 这一段在改造前会直接 `return`（只做"选格"），于是建造模式下拿着物品
       * 点地图**什么都不会发生**：幽灵跟着鼠标走，点下去却没有任何反应。
       * 实测 e2e：连点两次，`GAME.place.count()` 始终是 0。
       *
       * 顺序必须是「整平工具 → 放置 → 选格」：
       *   铲子/物品都是"手持态"，谁在手谁优先；都没拿才是选格看信息。
       * ============================================================ */
      /* v158.43（老板「进入建造模式时，左键点击出现勘探选项」）：
         建造模式下点资源地 —— 未勘探先自动勘探（给丰度/储量），已勘探则建对应采集场。
         「勘探 → 建造」两步在一个点击动作里打通，不再要求先开地块面板。
         手持指定建筑（_plantId）时建那一座；否则按资源类型自动匹配（quickBuildPlant）。 */
      if (GAME.ui && GAME.ui._plantTool) {
        var _ciPlant = -1;
        try { _ciPlant = pickCiByRay(rc, _hp); } catch (ePL0) { _ciPlant = -1; }
        var _pr = null;
        /* 未勘探的资源地 → 先勘探（勘探是建造的前置，一步到位） */
        var _RSs = GAME.resource;
        var _rview = (_RSs && _RSs.view && _ciPlant >= 0) ? _RSs.view(_ciPlant) : null;
        if (_rview && _rview.res && !_rview.scanned) {
          var _rrec = _RSs.scan(_ciPlant);
          if (_rrec) {
            var _rtier = _RSs.richTier ? _RSs.richTier(_rrec.richness) : null;
            if (GAME.ui.toast) GAME.ui.toast('🔍 勘探完成：' + (_RSs.resName ? _RSs.resName(_rrec.res) : _rrec.res)
              + ' · ' + (_rtier ? _rtier.name : '') + ' ×' + (_rrec.richness || 0).toFixed(2)
              + ' · 储量 ' + (GAME.utils && GAME.utils.numText ? GAME.utils.numText(_rrec.reserve || 0, 0) : Math.round(_rrec.reserve || 0)));
          }
        }
        var _plantIdNow = GAME.ui._plantId || '';
        if (_plantIdNow && GAME.buildPlant) {
          _pr = GAME.buildPlant(_ciPlant, _plantIdNow);
        } else {
          _pr = GAME.quickBuildPlant
            ? GAME.quickBuildPlant(_ciPlant)
            : { ok: false, msg: '当前版本没有采集场快速建造' };
        }
        if (GAME.ui.toast) GAME.ui.toast(_pr.ok ? _pr.msg : ('⚠ ' + _pr.msg));
        if (GAME.ui.renderMapCanvas) GAME.ui.renderMapCanvas();
        return;
      }
      if (GAME.place && GAME.ui && GAME.ui._placeItem) {
        /* v158.39：幽灵、点击、拖铺共用 placeAtPoint 唯一出口；
           旧版这里内联 place.add，拖铺又写第二份，极易一边改一边漏。 */
        var _rP = M.placeAtPoint(_gpB, { silent: false });
        if (GAME.ui.renderMapCanvas) GAME.ui.renderMapCanvas();
        return;
      }
      /* v157.15：手上是整平工具 → 这一下是"刷地"，不是"选格" */
      if (M.TOOL === M.TOOL_TERRACE) {
        var _tp = M._terraceErase ? M.terraceClearAt(_gpB) : M.terracePaintAt(_gpB);
        if (_tp && _tp.rejected === 'water' && GAME.ui && GAME.ui.toast && !M._terraceDrag) {
          GAME.ui.toast('🌊 这里是水面 —— 整平只对陆地生效（填海是另一套工具）');
        } else if (_tp && _tp.rejected === 'steep' && GAME.ui && GAME.ui.toast && !M._terraceDrag) {
          GAME.ui.toast('⛰ 这一格落差 ' + _tp.drop + ' 米，太陡 —— 先把周围削缓');
        } else if (_tp && GAME.ui && GAME.ui.toast && !M._terraceDrag) {
          GAME.ui.toast(M._terraceErase ? ('已复原 1 格（剩 ' + GAME.terrain.count() + ' 格整平）')
            : ('整平 → 第 ' + _tp.level + ' 层（' + (_tp.level * (GAME.TERRACE_H || 1)) + ' 米）'));
        }
        if (GAME.ui && GAME.ui.renderMapCanvas) GAME.ui.renderMapCanvas();
        return;
      }
      if (_gcB) {
        M.gridHighlight(_gcB.i, _gcB.j, true);
        M._selCell = _gcB;
        if (GAME.ui && GAME.ui.toast) GAME.ui.toast('建造格 (' + _gcB.i + ', ' + _gcB.j + ')');
      }
      if (GAME.ui && GAME.ui.renderMapCanvas) GAME.ui.renderMapCanvas();
      return;
    }
    var ci = pickCiByRay(rc, _hp);
    /* ============================================================
     * v157s（老板：「点击小旗子发现未占领，可见对应性有问题」）
     * ------------------------------------------------------------
     * 旗子是抬升 1.5 米的 sprite，而这里只跟**地面**求交 ——
     * 点旗子等于点它**背后**那格（视线穿过旗子继续打到地上），
     * 于是"旗子在这格、点击选中隔壁格"，查询自然说未占领。
     *
     * 现在先跟旗子求交：命中就用 sprite 自带的 ci 覆盖地面解算结果。
     * 旗子小、地面大，只在"真的点在旗子上"时才覆盖，不会误抢。
     * ============================================================ */
    if (M._flags) {
      var _fh = rc.intersectObject(M._flags, true);
      if (_fh && _fh.length) {
        var _fo = _fh[0].object;
        var _fci = (_fo && _fo.userData && _fo.userData.ci != null) ? _fo.userData.ci : -1;
        if (_fci >= 0) { ci = _fci; M._lastFlagHit = _fci; }
      }
    }
    if (ci < 0) return;
    var cell = M._collider.cells[ci];
    if (!cell) return;
    /* ============================================================
     * v151（老板：「点地图地块来行动」「生成了一整颗星球却只被卡片读」）
     * ------------------------------------------------------------
     * 前传里的地图点击**只做一件事：走路 / 就地动手**（`P.mapClick`）。
     * 改前这里会按格类型弹出"未占领野地面板"、据点情报、营地 ——
     * 前传没有城没有兵，那些面板一个都用不上，等于点了没反应。
     * 放在迷雾判定**之前**：雾里的格子也要能点（`P.pathTo` 会算到已探明的边上），
     * 否则新人点远处只会得到一句"未探明"，而不知道该怎么过去。
     * ============================================================ */
    /* ⛔ v157.85：前传「点格子 = 让它算能不能走过去」分支已删（前传退役）。 */
    /* ============================================================
     * v92.240k：放置模式 —— 手上拿着东西时，点格 = 落位（不走地块原逻辑）。
     * ------------------------------------------------------------
     * 放在迷雾判定**之前**：`canPlace` 自己会拒未探明格，理由也比
     * "那边还没探明"更贴题（"这片地还没探明，放不了"）。
     * 放完**不自动收工** —— 连着建第二件是常态（MC 手感），
     * 想退出点 UI 上的"收工"，或再点一次"建造"面板里的同一件。
     * ============================================================ */
    if (GAME.place && GAME.ui && GAME.ui._placeItem) {
      var _pid = GAME.ui._placeItem, _ui2 = GAME.ui;
      var _cOld = (SP.cells && SP.cells[ci]) || null;
      var _gOld = (_cOld && _cOld.dir) ? M.gridAt(_cOld.dir) : null;
      var _res = _gOld ? GAME.place.add(_gOld.i, _gOld.j, _pid) : { ok: false, msg: '这儿不是一格地。' };
      if (_ui2.toast) {
        var _itm = GAME.place.item(_pid);
        _ui2.toast(_res.ok ? ('🧱 已放下：' + (_itm ? _itm.name : _pid)) : ('⚠ ' + _res.msg));
      }
      M._ghostCi = -1; M._ghostIJ = null; M.clearGhost();
      if (_ui2.renderMapCanvas) _ui2.renderMapCanvas();
      return;
    }
    /* ============================================================
     * v158.20（老板「去掉人物模式 · 只提示人物位置 · 让人物真实走动起来」）
     * ------------------------------------------------------------
     * **点哪就走哪 —— 包括未探明的格子**：走过去本身就是探路
     * （v151 的老玩法就是"点地图 = 走路"，v157.85 前传退役时一并删了）。
     * 所以 walkTo 必须在迷雾判定**之前**：否则点一块没探明的地只会弹
     * "派一队过去"，小人一步不动 —— 玩家体感就是"点了没用"。
     * 放置模式（上一段已 return）不走路：那是施工，不是赶路。
     * ============================================================ */
    /* v158.30（老板「左键一点就弹地块信息，那这还能走吗」）：
       **只有野地才走**。城/据点/营地/村社点一下是"我要看它"，把人拽过去
       既没用又打断（走过去还要等）。野地的语义才是"走过去"。 */
    var _kindEarly = (M.cellKind && M.cellKind[ci]) || 'wild';
    /* v158.43（老板「常规情况下左键点击地面无需响应」）：
       只有**地表态**（站在地面上）点野地才走路（诉求 1 地面「左键单击=人物移动」）；
       战略态（高空俯瞰）点普通野地**无响应** —— 不再"边点边弹/点哪走哪"。 */
    /* ⛔ v158.67（老板「取消左键点地选方向，仅由 WSAD 决定运动」）：
       野地点击原来在这里也会 `walkTo` —— 这是点图自动走的**最后一条活路**
       （前面两条已在 _openAndWalk / main.js 撤掉）。现在野地点就是"没有响应"，
       位移只来自 WASD。 */

    /* v92：**未探明的格子点不进去** —— 这是迷雾真正的玩法后果。
       不做成"点开发现是空的"：那只是把信息藏一层，玩家照样能靠点击扫图。
       整片未探明 = 地图上没有这一带，得先派人过去（这里连地形都不给看）。 */
    /* ⛔ v158.43（老板「不要再弹出这个了『未探明地块』」）规则变更：
       雾格点击**不再弹任何面板**（v158.38 的一级详情面板 openFogModalCi 整条退役）。
       按诉求 2 已拍板口径「常规情况下左键点击地面无需响应」—— 未探明格也是地面，
       点击静默；勘探入口在建造模式（点左键自动勘探，v158.43 诉求 3 已打通）。
       _cell/_cellKind 仍记录（探针可观测），不弹窗、不 toast。 */
    if (fogHides(ci)) {
      M._cell = cell; M._cellKind = 'unknown'; M._cellAt = Date.now();
      /* v158.74（老板第 4 条）：未探明格**不再常驻一条"这一带地图上没有记载"** ——
         那句话只是在陈述"你不知道"，读一遍就够了，挂在屏幕上只会一直提醒玩家
         "这里有个洞"。现在改成一次性、可执行的提示（3 秒后自己消失）。 */
      if (_force74) {
        var _now74 = Date.now();
        if (_now74 - (M._fogToastAt || 0) > 1500) {
          M._fogToastAt = _now74;
          if (GAME.ui && GAME.ui.toast) GAME.ui.toast('🌫 这一带还没探明 · 派斥候过去（或走近）才能处理');
        }
      }
      if (GAME.ui && GAME.ui.renderMapCanvas) GAME.ui.renderMapCanvas();
      return;
    }
    M._cell = cell;
    var kind = (M.cellKind && M.cellKind[ci]) || 'wild';   /* 地块属性：野地/城市/据点/行政城/己方城 */
    M._cellKind = kind;
    var reg = M.regionAt(ci);                                  /* 该地块的省/市/区归属 */
    /* v157.72（老板 2026-11-16「地块统一一层菜单，不要加地块操作这一层」）：
       点地块**直达** `openCellPanel`（按 kind 分发到城市 / 攻打 / 据点 / 野地面板）。
       v157.57 的「🗺 地块操作」中间菜单整条退役 —— 详情面板里本来就有
       侦查 / 掠夺 / 占领 / 经营 / 派遣 / 一键出征，那一层只多一次点击。
       smoke §580② 已翻转为反向守卫：点击不许再经任何中间菜单。 */
    /* v158.20：走路已在迷雾判定之前统一接上（点哪走哪，含未探明）。
       这里只负责开面板 —— 走过去与看信息互不等待。用公开出口 M.openCellPanel
       （与 _openCellPanel 同一函数，§580②/§589af 钉的就是这个出口不被中转）。 */
    /* ============================================================
     * v158.30（老板「左键一点就弹出来地块的信息，那这还能走吗？键位全他妈是冲突的」）
     * ------------------------------------------------------------
     * 病根：点**任何**格子都会 `openCellPanel` —— 一块大面板盖住地图中央，
     *   想接着点/走都得先关它。左键于是同时是"走"和"弹窗"，键位自己打自己。
     *
     * 现在把两件事分开：
     *   · **野地**：点 = 只走过去（一步不弹），到了按 **E** 才打开这一格；
     *   · **有实体的**（己方城/名城/行政城/据点/营地/村社）：点 = 打开它（那是选择目标，
     *     本来就不该移动小人，上面 walkTo 也已按 kind 拦掉）。
     * 这样"左键走路 / E 查看"各归各位，不再互相覆盖。
     * ============================================================ */
    /* v158.43（老板「常规情况左键点击地面无需响应」）：
       物件（城/据点/营地/村社）点一下仍是"选择目标"→ 弹它自己的面板；
       野地在战略态**无响应**（不弹、不 toast），地表态已在上方 walkTo 走过去。 */
    M._cellAt = Date.now();
    /* v158.74：右键（force）连野地也开面板；左键口径不变（野地静默）。 */
    if (kind !== 'wild' || _force74) M.openCellPanel(ci);
    if (GAME.ui && GAME.ui.renderMapCanvas) GAME.ui.renderMapCanvas();
  };
  M.centerOn = function (x, y) {                            /* 相机对准某格（回主城/回本城/灰烬城）· 不高亮 */
    /* v92.241b：centerOn 是"绕球心看某格" —— 必须先把前传留下的贴地焦点清掉，
       否则 dist 是相对**旧那一格**算的，支点还是黏在人物身上。 */
    M._focus = null; M._pendingFocus = null; M.camFree = true;
    var c = GAME.map.lonlatOf(x, y), d = GAME.map.dirOf(c.lon, c.lat);
    camO.yaw = Math.atan2(d[0], d[2]);
    camO.pitch = Math.max(-1.35, Math.min(1.35, c.lat * Math.PI / 180));
    /* v158.16（玩家视角走查）：轨迹球模式下 **quat 才是真值** —— placeCamera 的
       `_dirty` 判据是 `M.CAM_TRACKBALL ? !camO.quat : …`，只要 quat 有值就不会
       按 yaw/pitch 重建。所以这里只改 yaw/pitch 等于没改朝向，实际效果是
       「回本城」把镜头拉近（dist 生效）却不转向，城反被推出画面
       （实测城格 NDC y: 0.66 → 1.05，出视野）。
       必须显式清掉姿态缓存，让下一帧按新 yaw/pitch 重建。
       ⚠️ 别改成"直接写 quat"：setFromEuler(-pitch, yaw, roll, 'YXZ') 与
          placeCamera 同一套约定，重建即为唯一出口，避免两处算出不同 roll。 */
    camO.quat = null; camO._euler = null; camO.dir = null;
    /* v158.42：回城也走平滑跳转，高度连续（原直接 camO.dist = R*1.9 会瞬间跳变）。 */
    _zoomTo(R * 1.9);
    if (GAME.ui && GAME.ui.renderMapCanvas) GAME.ui.renderMapCanvas();
  };
  /* ============================================================
   * v158.17（老板「参考现有成熟设计完善」③）· **把人也搬过去**
   * ------------------------------------------------------------
   * 病根：底栏「回主城 / 回本城 / 灰烬城」三个按钮从 v50 起只调 `ui.mapCenterOn`
   * → 只转镜头。P0 之前"相机=玩家视角"，移相机等于移玩家；有了独立位姿之后
   * 这条链路断了：镜头到了城，人还在野地（v158.16 实测 playerCi 仍是被传送前那格，
   * 城格 NDC y = −1.5 直接被推出画面 —— 因为下一帧 followAvatar 又把
   * `camO.dir` 改回**人的朝向**，镜头自然跟着人走）。
   *
   * 所以导航必须同时写两样：镜头（mapCenterOn 里已做）+ 位姿（这里）。
   * 位姿走 P0 唯一出口 `setPlayerPose`，不新开第三个写入口。
   *   · 给了 ci 就用格锚（teleportTo 同一口径，避免最近格取整差一格）；
   *   · 没给 ci（如灰烬城这种只有格坐标的）就让 setPlayerPose 自己反算。
   * 街区态：先撤街区、并**清掉快照**，否则 240ms 后那次"还原 P0 位姿"
   * 会把刚传过去的人拽回原处（这就是同一个 bug 的另一条路径）。
   * ============================================================ */
  M.gotoXY = function (x, y, ci) {
    if (!GAME.map || !GAME.state) return false;
    var D = GAME.district;
    ci = (ci == null || ci === '') ? null : (ci | 0);
    /* 已经在目标城的街区里 → 什么都不用做（"回家"不该把人从街上踢回城门）。
       ⚠️ 必须同时核对**人真的在这格**：街区态与位姿有可能脱节（teleportTo 以前
       不撤街区就会造出这种态），只看 D.ci 会把「回本城」挡成空操作。 */
    if (D && D.active && ci != null && D.ci === ci && M.playerCi() === ci) return true;
    if (D && D.active && D.exit) {
      D.snapshot = null;            /* 不还原旧位姿：人要跟着这次导航走 */
      D.exit();
      if (GAME.ui && GAME.ui.renderDistrictHud) GAME.ui.renderDistrictHud(false);
    }
    var c = GAME.map.lonlatOf(x, y), d = GAME.map.dirOf(c.lon, c.lat);
    if (!d || !isFinite(d[0])) return false;
    var p = { dir: [d[0], d[1], d[2]], h: M._groundAtUnit(d), yaw: 0, v: [0, 0, 0] };
    if (ci != null) p.ci = ci;
    M.setPlayerPose(p);
    M._standVer = '';               /* 强制下一帧把小人物重建到新格（换格只挪不重建会留在旧格） */
    return true;
  };
  /* v90.68（老板）：**定位光束** —— 从某格**向外射出一道**提示玩家 + 相机对准该格。
     v90.71（老板 7）：远端加**红光持续闪烁**的发光点（醒目好找）；做其他操作后指示线消失。
     换目标先清旧束；传 null 清除。 */
  function glowSprite() {
    var N = 128, cv = document.createElement('canvas'); cv.width = N; cv.height = N;
    var g = cv.getContext('2d'), gr = g.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N / 2);
    gr.addColorStop(0, 'rgba(255,120,100,1)'); gr.addColorStop(0.32, 'rgba(255,52,40,.85)');
    gr.addColorStop(0.66, 'rgba(210,30,20,.32)'); gr.addColorStop(1, 'rgba(190,16,10,0)');
    g.fillStyle = gr; g.fillRect(0, 0, N, N);
    var tx = new THREE.CanvasTexture(cv); tx.needsUpdate = true;
    var spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
    spr.userData.glow = true;
    return spr;
  }
  M.clearBeam = function () {
    if (M._beam) { scene.remove(M._beam); if (M._beam.geometry) M._beam.geometry.dispose(); M._beam = null; }
    if (M._beamPos) { scene.remove(M._beamPos); if (M._beamPos.material) M._beamPos.material.dispose(); M._beamPos = null; }
  };
  M.beamTo = function (x, y) {
    M.clearBeam();
    if (x == null || y == null) { if (GAME.ui && GAME.ui.renderMapCanvas) GAME.ui.renderMapCanvas(); return; }
    try {
      var c = GAME.map.lonlatOf(x, y), d = GAME.map.dirOf(c.lon, c.lat);
      var r = R + groundHAt(d) * HSC;
      var g0 = [d[0] * r, d[1] * r, d[2] * r];
      var g1 = [d[0] * (r + 160), d[1] * (r + 160), d[2] * (r + 160)];   /* 向外射出一道 */
      var geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute([g0[0], g0[1], g0[2], g1[0], g1[1], g1[2]], 3));
      M._beam = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xff5236, transparent: true, opacity: 0.97, depthWrite: false }));
      scene.add(M._beam);
      M._beamPos = glowSprite();                     /* 远端发光点（红光闪烁，见 render 每帧脉动）*/
      M._beamPos.position.set(g1[0], g1[1], g1[2]);
      scene.add(M._beamPos);
    } catch (e) { /* 忽略 */ }
    M.centerOn(x, y);
  };
  /* ============================================================
   * v91.30 奇观天体（绕星球轨道 · 出场/离场动画 · 点击开奇观菜单）
   * ------------------------------------------------------------
   * 今日奇观按**当前地图星球**取（GAME.wonderOf(mapPlanetId)）。.glb 经 gltf.js 极简解析，
   * 几何缓存于 M._wonderGeo[id]（一次解析多次用）。载入失败/无 THREE → 静默缺席（不阻塞地图）。
   * ⚠️ .glb 走 fetch：http 服务下正常；纯 file:// 双击可能被浏览器拦（届时天体缺席，地图不受影响）。
   * ============================================================ */
  M._wonderGeo = M._wonderGeo || {};
  /* base64 → ArrayBuffer（GLB 字节）。 */
  function _wonderB64Buf(b64) {
    var bin = atob(b64), n = bin.length, u = new Uint8Array(n);
    for (var i = 0; i < n; i++) u[i] = bin.charCodeAt(i);
    return u.buffer;
  }
  function _wonderPid() {
    var s = GAME.state || {};
    return (s.mapPlanetId != null) ? s.mapPlanetId : (s.activePlanet || 1);
  }
  /* ============================================================
   * v158.74（老板第 8 条「尝试在同一个地图中加载多星球系统」）
   * ------------------------------------------------------------
   * 同一个场景里放三样东西：
   *   · **太阳**：一张贴在星系边缘的 sprite（径向渐变贴图，加色混合）——
   *     老板原话「太阳在边缘上，作为贴图提供光源，但是不可抵达」。
   *     方位取 `GAME.system.sunDir()`，与昼夜线（terminator）**同源**，
   *     所以"光从太阳那边来"在画面上是自洽的；
   *   · **邻居星球**：按 `GAME.system.layout()` 排（方向/距离/半径/颜色都是
   *     纯函数算出来的），只画 state 里真实存在的星球；
   *   · 都挂在 `_sysRoot` 一个组里，布局签名变了才重建。
   * ⚠️ 高度上限（atmo.H_GRAV）只有 3600，而最近的邻居在 2400 之外、
   *   太阳在 26000 —— 「不可抵达」是**构造上**成立的，不靠碰撞体拦。
   * ============================================================ */
  var _sysRoot = null, _sysSig = '';
  function _sunTex() {
    /* ⚠️ 不缓存：`_sysRoot` 重建时 `disposeTree` 会把材质和贴图一起 dispose，
       缓存里留着的那张就变成"已释放"的贴图 —— 精灵还在、但一片黑（实测：
       太阳在正前方 17° 视角里完全看不见）。128² 的画布重建一次可忽略。 */
    var cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    var g2 = cv.getContext('2d');
    var rg = g2.createRadialGradient(64, 64, 2, 64, 64, 64);
    rg.addColorStop(0.00, 'rgba(255,252,235,1)');
    rg.addColorStop(0.16, 'rgba(255,232,170,0.96)');
    rg.addColorStop(0.42, 'rgba(255,190,96,0.42)');
    rg.addColorStop(0.72, 'rgba(240,150,60,0.12)');
    rg.addColorStop(1.00, 'rgba(230,140,40,0)');
    g2.fillStyle = rg; g2.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(cv);
  }
  /* ============================================================
   * v158.88（老板「同一个星系当中，其他的星球目前还是一个纯白色。
   *   可以显示星球表面的这个粗略形态和景观色」）
   * ------------------------------------------------------------
   * 之前邻居星球是 `MeshBasicMaterial({color})` 一个灰蓝纯色球 ——
   *   在太空背景里就是一颗白汤圆，玩家分不出哪颗是哪颗，也看不出是什么星球。
   * 现在按 `surface` 调色板 + 星球自己的 seed 画一张**等距柱状投影**的低分辨率贴图：
   *   · 海/陆/极冠/碎斑，4 个层次；
   *   · 同一颗星（id+seed+surface）每次生成的图案完全相同（读档、重进都不变）；
   *   · 256×128，生成一次约 1~2ms，随 `_sysRoot` 重建，不做缓存
   *     （disposeTree 会连贴图一起释放，缓存会变成"已释放贴图 → 一片黑"）。
   * 这是**观感**，不参与任何逻辑：距离/可达性/昼夜全在别处算。
   * ============================================================ */
  var SYS_PAL = {
    terran: { sea: '#2c6a99', deep: '#1b4568', land: ['#4f8a4a', '#6fa35c', '#8d9a58'], ice: '#e9f3f7' },
    /* v158.88b：水世界原色太深（实机 v88-ocean 远看接近黑球），提亮一档 ——
       "景观色"是给玩家辨认的，不是物理准确的深海。 */
    ocean:  { sea: '#2a6f9e', deep: '#1d4a6e', land: ['#4f8f78', '#6aa88a'], ice: '#e2f1f5' },
    barren: { sea: '#8a6a45', deep: '#6b4f33', land: ['#b08a5a', '#c9a266', '#9a7448'], ice: '#d9c8a8' },
    star:   { sea: '#7f2a13', deep: '#51150a', land: ['#d4711f', '#e8a03a', '#b8481a'], ice: '#ffe1a8' },
    float:  { sea: '#27596f', deep: '#183e4e', land: ['#4f8f6a', '#6aa87f', '#8fbf8a'], ice: '#e4f2ee' }
  };
  function _sysPlanetTex(p) {
    if (typeof document === 'undefined' || !document.createElement) return null;
    var cv = document.createElement('canvas');
    cv.width = 256; cv.height = 128;
    var g = cv.getContext('2d');
    if (!g) return null;
    var pal = SYS_PAL[p && p.surface] || SYS_PAL.terran;
    /* 确定性随机：只由 id/seed/surface 决定 */
    var str = 'tex' + (p && p.id) + ':' + (p && p.seed == null ? '' : p.seed) + ':' + (p && p.surface);
    var hh = 2166136261;
    for (var i = 0; i < str.length; i++) { hh ^= str.charCodeAt(i); hh = (hh * 16777619) >>> 0; }
    var st = hh || 1;
    function rnd() { st = (st * 1664525 + 1013904223) >>> 0; return st / 4294967296; }
    function blob(cx, cy, rx, ry, fill, alpha) {
      g.globalAlpha = alpha == null ? 1 : alpha;
      g.fillStyle = fill;
      /* 每个"大陆"由 3 个错开的椭圆叠成，边界才不是标准椭圆 */
      for (var k = 0; k < 3; k++) {
        var ox = (rnd() - 0.5) * rx * 0.9, oy = (rnd() - 0.5) * ry * 0.9;
        var r2 = rx * (0.72 + rnd() * 0.5), r3 = ry * (0.72 + rnd() * 0.5);
        g.beginPath();
        g.ellipse(cx + ox, cy + oy, r2, r3, rnd() * 3.14, 0, 6.2832);
        g.fill();
        /* 跨经度边界：在对侧补一份，接缝处不断裂 */
        if (cx < rx) { g.beginPath(); g.ellipse(cx + 256 + ox, cy + oy, r2, r3, 0, 0, 6.2832); g.fill(); }
        if (cx > 256 - rx) { g.beginPath(); g.ellipse(cx - 256 + ox, cy + oy, r2, r3, 0, 0, 6.2832); g.fill(); }
      }
      g.globalAlpha = 1;
    }
    /* ① 底：海洋/熔岩/砂地 */
    g.fillStyle = pal.sea; g.fillRect(0, 0, 256, 128);
    /* ② 深浅不一的底纹（大尺度，避免死板一块色） */
    for (var d = 0; d < 10; d++) {
      blob(rnd() * 256, 20 + rnd() * 88, 22 + rnd() * 46, 12 + rnd() * 26, pal.deep, 0.35);
    }
    /* ③ 大陆：数量随表面类型（水世界少、荒漠多） */
    var nLand = p && p.surface === 'ocean' ? 7
      : (p && p.surface === 'barren') ? 16
      : (p && p.surface === 'star') ? 18 : 12;
    for (var j = 0; j < nLand; j++) {
      var cx = rnd() * 256, cy = 14 + rnd() * 100;
      var rx = 10 + rnd() * 34, ry = 8 + rnd() * 26;
      blob(cx, cy, rx, ry, pal.land[(st + j) % pal.land.length], 0.55 + rnd() * 0.4);
    }
    /* ④ 碎斑（小岛/陨坑/云絮），让中距离也有细节 */
    for (var k2 = 0; k2 < 70; k2++) {
      var kx = rnd() * 256, ky = rnd() * 128, kr = 0.7 + rnd() * 3.2;
      g.globalAlpha = 0.18 + rnd() * 0.3;
      g.fillStyle = rnd() > 0.5 ? pal.land[(st + k2) % pal.land.length] : pal.deep;
      g.beginPath(); g.arc(kx, ky, kr, 0, 6.2832); g.fill();
    }
    g.globalAlpha = 1;
    /* ⑤ 极冠（红巨星/荒漠也有一点，弱一些） */
    var iceK = (p && p.surface === 'star') ? 0.55 : (p && p.surface === 'barren') ? 0.45 : 1;
    if (iceK > 0) {
      var grd1 = g.createLinearGradient(0, 0, 0, 26);
      grd1.addColorStop(0, pal.ice); grd1.addColorStop(1, 'rgba(255,255,255,0)');
      g.globalAlpha = 0.85 * iceK; g.fillStyle = grd1; g.fillRect(0, 0, 256, 26);
      var grd2 = g.createLinearGradient(0, 128, 0, 102);
      grd2.addColorStop(0, pal.ice); grd2.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grd2; g.fillRect(0, 102, 256, 26);
      g.globalAlpha = 1;
    }
    var tex = new THREE.CanvasTexture(cv);
    if (tex.colorSpace !== undefined && THREE.SRGBColorSpace !== undefined) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    return tex;
  }
  M.sysPlanetTex = _sysPlanetTex;    /* 探针可直接调用它验证"图案确实不同" */

  function buildSystemBodies() {
    var S = GAME.system;
    if (!S || !S.layout || !scene) return 0;
    var L = S.layout();
    var sig = L.sun.dir.join(',') + '|' + L.planets.map(function (p) {
      return p.id + ':' + p.dist + ':' + p.radius;
    }).join(',');
    if (sig === _sysSig && _sysRoot) return L.planets.length;
    _sysSig = sig;
    if (_sysRoot) { scene.remove(_sysRoot); disposeTree(_sysRoot); _sysRoot = null; }
    var grp = new THREE.Group();
    grp.name = 'systemBodies';
    /* ① 太阳（贴图） */
    var sm = new THREE.SpriteMaterial({
      map: _sunTex(), color: L.sun.color, transparent: true,
      depthWrite: false, blending: THREE.AdditiveBlending
    });
    var sp = new THREE.Sprite(sm);
    var _sd = L.sun.dir;
    sp.position.set(_sd[0] * L.sun.dist, _sd[1] * L.sun.dist, _sd[2] * L.sun.dist);
    var _ss = L.sun.radius * 3.4;
    sp.scale.set(_ss, _ss, 1);
    sp.name = 'sysSun';
    grp.add(sp);
    /* ② 邻居星球：实心球 + 一层极薄的"大气"壳（只是把边缘提亮，不参与任何逻辑） */
    for (var i = 0; i < L.planets.length; i++) {
      var p = L.planets[i];
      var c = new THREE.Color(p.color[0], p.color[1], p.color[2]);
      /* v158.88：有贴图就用贴图（粗略地貌 + 景观色），失败才退回纯色 */
      var _ptex = null;
      try { _ptex = _sysPlanetTex(p); } catch (ePT) { _ptex = null; }
      /* 用 Basic 而不是 Lambert：Lambert 的背光面只剩 0.34 环境光，
         红巨星/荒漠那种深色贴图在暗面等于一颗黑球（实机 sys 组图右侧那颗）。
         老板要的是"认出这是什么星球"，所以**景观色必须始终可见** —— 不受光。 */
      var _bmat = _ptex
        ? new THREE.MeshBasicMaterial({ map: _ptex })
        : new THREE.MeshBasicMaterial({ color: c });
      var body = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), _bmat);
      body.userData.sysSurf = p.surface || null;
      body.position.set(p.dir[0] * p.dist, p.dir[1] * p.dist, p.dir[2] * p.dist);
      body.scale.setScalar(p.radius);
      body.name = 'sysPlanet_' + p.id;
      body.userData.sysPlanetId = p.id;
      body.userData.sysDist = p.dist;
      grp.add(body);
      var halo = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10),
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(c).lerp(new THREE.Color(0xffffff), 0.35),
          transparent: true, opacity: 0.16, side: THREE.BackSide, depthWrite: false
        }));
      halo.position.copy(body.position);
      halo.scale.setScalar(p.radius * 1.12);
      grp.add(halo);
    }
    scene.add(grp);
    _sysRoot = grp;
    return L.planets.length;
  }
  M.buildSystemBodies = function () { _sysSig = ''; return buildSystemBodies(); };
  /* ============================================================
   * v158.88（老板「当面对正对星体的时候，显示星体距离星体名称，可以一个备注框
   *   的形式」）
   * ------------------------------------------------------------
   * 做法：把系统里每颗星体的世界位置投到屏幕；**只有落在视野内**（NDC 在 ±0.96 内、
   *   且在相机前方）才生成一个备注框，内容 = 名称 + 当前距离。
   * 节流 110ms：投影是 10 来次矩阵乘，但每帧写 DOM 没必要，110ms 对眼睛是连续的。
   * 地表态/非地图页一律清空 —— 否则切页后标签会浮在别的界面上（v158.86 的老毛病）。
   * ============================================================ */
  var _sysLabT = 0;
  function _sysLabelsTick() {
    var now = Date.now();
    if (now - _sysLabT < 110) return;
    _sysLabT = now;
    var ui = GAME.ui;
    if (!ui || !ui.renderSysLabels) return;
    if (M._surf || (ui.view && ui.view !== 'map')) { try { ui.renderSysLabels(null); } catch (eL0) { } return; }
    var cam = M._cam, S = GAME.system;
    if (!cam || !S || !S.layout || !R3) { try { ui.renderSysLabels(null); } catch (eL1) { } return; }
    var L = null;
    try { L = S.layout(); } catch (eL2) { return; }
    if (!L) { try { ui.renderSysLabels(null); } catch (eL3) { } return; }
    var el = R3.domElement || null;
    /* ⛔ 必须用 `getBoundingClientRect()` 的**屏幕尺寸**，不能用 clientWidth/Height：
       画布被 CSS transform 缩放过（实测 clientWidth=1408 而屏幕只有 1063.9，
       比例 0.755），拿布局尺寸算像素会把标签推到右下角 170px 外（实机抓到）。
       rect.width/height 是"屏幕上真实多大"，与 rect.left/top 同一坐标系。 */
    var rect = (el && el.getBoundingClientRect) ? el.getBoundingClientRect() : null;
    var W = (rect && rect.width) || 1280, H = (rect && rect.height) || 800;
    var ox = rect ? rect.left : 0, oy = rect ? rect.top : 0;
    var fovR = (cam.fov || 55) * Math.PI / 180;
    var halfH = Math.max(1, H * 0.5);
    try { cam.updateMatrixWorld(); } catch (eMW2) { }
    var items = [];
    function push(o, isSun) {
      if (!o || !o.dir) return;
      var wp = new THREE.Vector3(o.dir[0] * o.dist, o.dir[1] * o.dist, o.dir[2] * o.dist);
      var vc = wp.clone().applyMatrix4(cam.matrixWorldInverse);
      if (!isFinite(vc.z) || vc.z > -0.5) return;      /* 在相机背后 */
      var v = wp.clone().project(cam);
      if (!isFinite(v.x) || !isFinite(v.y) || v.z < -1 || v.z > 1) return;
      if (Math.abs(v.x) > 0.96 || Math.abs(v.y) > 0.96) return;   /* 屏幕外 */
      var sx = ox + (v.x * 0.5 + 0.5) * W;
      var sy = oy + (-v.y * 0.5 + 0.5) * H;
      var camDist = wp.distanceTo(cam.position);
      /* 星球在屏幕上的半径（像素）：用于把标签顶到球面上方 */
      var radPx = (o.radius / Math.max(1, camDist)) * halfH / Math.tan(fovR * 0.5);
      var ty = Math.max(oy + 14, sy - Math.max(6, radPx) - 10);
      var km = camDist / 1000;
      items.push({
        x: Math.round(sx), y: Math.round(ty),
        name: o.name || '未知星体',
        dist: (km >= 10 ? km.toFixed(0) : km.toFixed(1)) + ' km',
        sun: !!isSun
      });
    }
    try {
      push({ dir: L.sun.dir, dist: L.sun.dist, radius: L.sun.radius, name: L.sun.name }, true);
      for (var i = 0; i < L.planets.length; i++) push(L.planets[i], false);
    } catch (eLP) { }
    try { ui.renderSysLabels({ items: items, W: W, H: H, ox: ox, oy: oy }); } catch (eLR) { }
    /* v158.89：人在地面时，飞行器那张"它还在/多远/能不能登机"的条 —— 同一个节流里出 */
    try {
      if (ui.renderShipChip) {
        var _ssL = M.shipState ? M.shipState() : null;
        var _sdL = M.shipDistanceTo ? M.shipDistanceTo() : null;
        if (_ssL && _ssL.exists && _sdL) {
          ui.renderShipChip({ exists: true, active: _ssL.active, line: _sdL.line, arc: _sdL.arc });
        } else {
          ui.renderShipChip(null);
        }
      }
    } catch (eSC89) { }
  }
  M.sysLabelsTick = _sysLabelsTick;

  /* ============================================================
   * v158.76：**悬浮群岛**（surface kind = float）
   * ------------------------------------------------------------
   * 老板要的"悬浮星球（很多空岛）"。地表是一块块台地（surface.js 的量化高程），
   * 这里再在地面上方摆一层真的空岛 —— 从地表抬头能看到它们，从轨道看是一圈碎块。
   *
   * 为什么用 InstancedMesh：26 个岛 = 2 个 draw call。逐岛 new Mesh 会在
   * 星球重建时产生 52 个 dispose，切换两次就能看到卡顿。
   * 确定性：方向/高度/尺寸全由 (seed, i) 哈希出来 —— 读档后岛屿不搬家。
   * ============================================================ */
  var _isleRoot = null, _isleSig = '', _isleCount = 0;
  function _h76(i, salt, sd) {
    var x = (i | 0) * 2654435761 + (salt | 0) * 40503 + (sd | 0) * 1274126177;
    x = (x ^ (x >>> 13)) >>> 0; x = (x * 1274126177) >>> 0; x = (x ^ (x >>> 16)) >>> 0;
    return x / 4294967296;
  }
  function buildFloatIsles() {
    var def = M.surfDef() || {};
    var sd = (SP && SP.seed3) ? (SP.seed3() | 0) : 1;
    var sig = (def.id || 'terran') + '|' + sd + '|' + (def.islands ? 1 : 0);
    if (sig === _isleSig) return _isleCount;
    _isleSig = sig;
    if (_isleRoot) { scene.remove(_isleRoot); disposeTree(_isleRoot); _isleRoot = null; }
    _isleCount = 0;
    if (!def.islands) return 0;
    var N = 26;
    var grp = new THREE.Group(); grp.name = 'floatIsles';
    var geoRock = new THREE.CylinderGeometry(1.0, 0.42, 1.0, 7, 1, false);
    var geoTurf = new THREE.CylinderGeometry(1.02, 1.0, 0.22, 7, 1, false);
    var matRock = new THREE.MeshBasicMaterial({ color: 0x6f6a63 });
    var matTurf = new THREE.MeshBasicMaterial({ color: 0x6f9a63 });
    var imRock = new THREE.InstancedMesh(geoRock, matRock, N);
    var imTurf = new THREE.InstancedMesh(geoTurf, matTurf, N);
    var q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3();
    var m4 = new THREE.Matrix4(), up = new THREE.Vector3(), ref = new THREE.Vector3();
    for (var i = 0; i < N; i++) {
      var a = _h76(i, 11, sd) * Math.PI * 2;
      var b = _h76(i, 12, sd) * 2 - 1;
      var rr = Math.sqrt(Math.max(0, 1 - b * b));
      var d = [rr * Math.cos(a), b, rr * Math.sin(a)];
      var gh = 0;
      try { gh = M._groundAtUnit(d) || 0; } catch (eG) { gh = 0; }
      var alt = 26 + _h76(i, 13, sd) * 62;                  /* 离地 26~88m */
      var Rr = M.R + gh + alt;
      var w = 5.5 + _h76(i, 14, sd) * 9;                    /* 半径 5.5~14.5m */
      var hh = 3.0 + _h76(i, 15, sd) * 4.5;
      up.set(d[0], d[1], d[2]).normalize();
      ref.set(0, 1, 0);
      if (Math.abs(up.y) > 0.99) ref.set(1, 0, 0);
      /* 岛体：上宽下窄，球面朝上 */
      q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
      p.copy(up).multiplyScalar(Rr - hh * 0.5);
      sc.set(w, hh, w);
      m4.compose(p, q, sc); imRock.setMatrixAt(i, m4);
      /* 草皮：贴在岛顶 */
      p.copy(up).multiplyScalar(Rr + 0.10);
      sc.set(w, 1, w);
      m4.compose(p, q, sc); imTurf.setMatrixAt(i, m4);
    }
    imRock.instanceMatrix.needsUpdate = true;
    imTurf.instanceMatrix.needsUpdate = true;
    imRock.frustumCulled = false; imTurf.frustumCulled = false;
    imRock.renderOrder = 4; imTurf.renderOrder = 5;
    grp.add(imRock); grp.add(imTurf);
    scene.add(grp);
    _isleRoot = grp; _isleCount = N;
    return N;
  }
  M.buildFloatIsles = function () { _isleSig = ''; return buildFloatIsles(); };

  /* ============================================================
   * v158.76 · 武器：世界接口 + 弹道渲染（老板「增加武器系统」）
   * ------------------------------------------------------------
   * map3d 只负责三件事（逻辑全在 js/weapons.js）：
   *   ① 告诉武器层"这一发往哪打"（人物眼睛 / 机头，方向取**屏幕中心**）；
   *   ② 告诉它"有没有贴地"（surfaceGap）与"地上有什么"（rain → 打掉景物）；
   *   ③ 把弹丸与命中火花画出来。
   * 为什么方向取屏幕中心而不是角色朝向：第三人称里玩家瞄的是**画面**，
   *   准星在屏幕正中；用角色朝向会出现"瞄准了却打偏半个屏幕"。
   * ============================================================ */
  /* 离地高度（m）：<=0 = 已经埋进地里 */
  M.weaponGapAt = function (p) {
    if (!p || p.length < 3) return null;
    var r = Math.sqrt(p[0] * p[0] + p[1] * p[1] + p[2] * p[2]) || 1;
    var d = [p[0] / r, p[1] / r, p[2] / r];
    var gh = 0;
    try { gh = M._groundAtUnit(d) || 0; } catch (eG) { gh = 0; }
    return r - (R + Math.max(0, gh));
  };
  /* 命中地面：先看这一格有没有可摧毁景物，再交给特效 */
  M.weaponRainAt = function (p, def) {
    var r = Math.sqrt(p[0] * p[0] + p[1] * p[1] + p[2] * p[2]) || 1;
    var d = [p[0] / r, p[1] / r, p[2] / r];
    /* ⚠️ `SP.nearestCell` 返回的是**格索引（整数）**，不是格对象 —— 首版当对象取
       `.ci` 得到 undefined，于是"打掉树"永远命中 -1 号格（静默失败）。 */
    var ci = -1;
    try { ci = SP.nearestCell(d); } catch (eC) { ci = -1; }
    ci = ci | 0;
    var out = { ci: ci, destroyed: null, kind: null };
    var list = _scatterByCi[ci | 0];
    if (!list || !list.length) return out;
    /* 同一格可能有「树干 + 树冠 + 草」三份实例：一起打掉（否则留下光头树干） */
    var kindOf = null;
    for (var i = 0; i < list.length; i++) {
      var e = list[i], im = e.m;
      if (!im || !im.userData || !im.userData.ciList) continue;
      if (!kindOf) kindOf = im.userData.scatKind;
      var zero = new THREE.Matrix4().makeScale(0, 0, 0);
      im.setMatrixAt(e.i, zero);
      im.instanceMatrix.needsUpdate = true;
    }
    var st = GAME.state;
    if (st) {
      st.propsDown = st.propsDown || {};
      var pid = (st.mapPlanetId != null) ? st.mapPlanetId : (st.activePlanet || 1);
      st.propsDown[pid] = st.propsDown[pid] || {};
      st.propsDown[pid][ci | 0] = 1;
    }
    delete _scatterByCi[ci | 0];
    out.destroyed = true;
    out.kind = kindOf || 'prop';
    /* 打掉的格不再参与拾取（否则"点空气还弹树木"） */
    for (var q = 0; q < _scatterMeshes.length; q++) {
      var smm = _scatterMeshes[q];
      if (!smm || !smm.userData || !smm.userData.ciList) continue;
      for (var w2 = 0; w2 < smm.userData.ciList.length; w2++) {
        if ((smm.userData.ciList[w2] | 0) === (ci | 0)) smm.userData.ciList[w2] = -1;
      }
    }
    return out;
  };
  /* 敌方行军：位置按进度在"出发城 → 目标点"之间插值（与 3D 箭头的弹道同源） */
  /* ============================================================
   * v158.82 野怪渲染（老板「设置野怪，海陆空和太空怪物，最小实现即可」）
   * ------------------------------------------------------------
   * 逻辑在 `js/mobs.js`（纯函数、jsdom 可跑）；这里只做**呈现**：
   *   四域四种小模型（陆=方体 / 海=扁锥 / 空=细锥 / 太空=多面体），
   *   高度由 `_mobHeightOf` 按域算 —— 逻辑层只存方向，永远不会有"怪悬在半空"。
   * 数量 10 只/星球，每只一个 Mesh（不做 InstancedMesh：10 个对象不值得上批处理）。
   * ============================================================ */
  var _mobRoot = null;
  var _mobMeshes = {};
  var _mobUp = (typeof THREE !== 'undefined' && THREE.Vector3) ? new THREE.Vector3(0, 1, 0) : null;

  function _mobHeightOf(m) {
    var gh = 0;
    try { gh = M._groundAtUnit(m.dir) || 0; } catch (eG) { gh = 0; }
    var R = M.R;
    if (m.domain === 'sea') return R + 1.4;                       /* 浮在水面 */
    if (m.domain === 'space') return R + Math.max(0, gh) + 320;    /* 太空区 */
    if (m.domain === 'air') return R + Math.max(0, gh) + 55 + Math.sin(m.t * 0.8) * 8;
    return R + Math.max(0, gh) + 1.6;                              /* 陆地贴地 */
  }
  M.mobHeightOf = _mobHeightOf;

  /* ============================================================
   * v158.83（自检补漏 · 既往失败点 F31「缓存键缺维度」的形状）
   * ------------------------------------------------------------
   * 病根：野怪种子取的是 `GAME.state.map.seed` —— 那是**"我的星球"的地图种子**，
   *   `setMapPlanet` 切星球时**根本不动它**。于是每颗星球的野怪位置、数量、
   *   域分布完全一样（玩家看到"换了个球，怪还在老地方"）。
   * 正解：种子必须来自**当前地图星球自己的 seed**（`mapPlanetOf().seed`），
   *   回退才用 state.map.seed。
   * 同时把"哪来的种子"收到唯一出口 `_mobSeed()` —— 上一版有两处各读一份。
   * ============================================================ */
  function _mobSeed() {
    var pl = null;
    try { pl = GAME.mapPlanetOf ? GAME.mapPlanetOf() : null; } catch (eP) { pl = null; }
    var sd = (pl && pl.seed) || 0;
    if (!sd) {
      try { sd = (GAME.state && GAME.state.map && GAME.state.map.seed) || 0; } catch (eS) { sd = 0; }
    }
    return (sd | 0) || 1;
  }
  M.mobSeed = _mobSeed;          /* 对外只读口径（探针/HUD 都读它，不各读一份） */

  function buildMobs() {
    if (!scene || !GAME.mobs) return 0;
    if (_mobRoot) {
      scene.remove(_mobRoot);
      try { disposeTree(_mobRoot); } catch (eD) { }
      _mobRoot = null;
    }
    _mobMeshes = {};
    if (!GAME.mobs.list().length) GAME.mobs.reset(_mobSeed() + 31);
    var D = (GAME.DATA && GAME.DATA.MOBS) || {};
    _mobRoot = new THREE.Group();
    _mobRoot.name = 'mobs';
    var list = GAME.mobs.list();
    for (var i = 0; i < list.length; i++) {
      var m = list[i], def = D[m.kind] || {};
      var geo;
      if (m.domain === 'sea') geo = new THREE.ConeGeometry(1.5, 1.0, 7);
      else if (m.domain === 'air') geo = new THREE.ConeGeometry(1.2, 1.8, 5);
      else if (m.domain === 'space') geo = new THREE.IcosahedronGeometry(1.7, 0);
      else geo = new THREE.BoxGeometry(1.5, 1.1, 2.0);
      var mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
        color: def.color || 0xffffff
      }));
      mesh.scale.setScalar(def.size || 1);
      mesh.name = m.id;
      mesh.frustumCulled = false;
      _mobRoot.add(mesh);
      _mobMeshes[m.id] = mesh;
    }
    scene.add(_mobRoot);
    return list.length;
  }
  M.buildMobs = buildMobs;

  function _mobTick(dt) {
    if (!GAME.mobs) return 0;
    if (!_mobRoot && globe) { try { buildMobs(); } catch (eB) { } }
    var n = GAME.mobs.tick(dt);
    if (!_mobRoot) return n;
    /* 先全隐，再按活着的摆位 —— 死亡的那只自然就不见了 */
    for (var id in _mobMeshes) if (_mobMeshes[id]) _mobMeshes[id].visible = false;
    var list = GAME.mobs.list();
    for (var i = 0; i < list.length; i++) {
      var m = list[i], mesh = _mobMeshes[m.id];
      if (!mesh || !_mobUp) continue;
      var hr = _mobHeightOf(m);
      mesh.position.set(m.dir[0] * hr, m.dir[1] * hr, m.dir[2] * hr);
      /* 朝向：把 +Y 对齐到径向（锥尖朝外/朝上），再随机自转一点显得不是死物 */
      try {
        mesh.quaternion.setFromUnitVectors(_mobUp,
          new THREE.Vector3(m.dir[0], m.dir[1], m.dir[2]));
      } catch (eQ) { }
      mesh.rotateY(m.t * 0.6);
      mesh.visible = true;
    }
    return n;
  }
  M._mobTick = _mobTick;

  M.weaponTargets = function () {
    var out = [];
    var sl = null;
    try { sl = (GAME.mapSliceOf && GAME.mapSliceOf()) || {}; } catch (eS) { sl = {}; }
    var marches = sl.marches || [];
    /* ⚠️ v158.82：不能再"没有行军就早退" —— 野怪是独立目标源，
       早退会让整颗球的野怪都打不到（首版就是这个坑）。 */
    if (!marches.length) {
      return _mobTargets(out);
    }
    var cities = sl.cities || [];
    var npc = (GAME.state && GAME.state.map && GAME.state.map.cities) || [];
    var myIds = {};
    for (var j = 0; j < cities.length; j++) if (cities[j] && cities[j].id != null) myIds[cities[j].id] = 1;
    /* ⚠️ 敌方行军的 `cityId` 指向**NPC 城**（在 state.map.cities 里，不在玩家城市列表里）——
       只在 sl.cities 里找会全部落空（首版就是这样：目标列表恒为 0）。两处都查。 */
    function cityOf(id) {
      for (var k = 0; k < cities.length; k++) if (cities[k].id === id) return cities[k];
      for (var n2 = 0; n2 < npc.length; n2++) if (npc[n2] && npc[n2].id === id) return npc[n2];
      return null;
    }
    function dirAt(x, y) {
      try {
        var c = GAME.map.lonlatOf(x, y), dd = GAME.map.dirOf(c.lon, c.lat);
        var L = Math.hypot(dd[0], dd[1], dd[2]) || 1;
        return [dd[0] / L, dd[1] / L, dd[2] / L];
      } catch (eD) { return null; }
    }
    for (var m = 0; m < marches.length; m++) {
      var mg = marches[m];
      if (!mg) continue;
      /* 只打**别人的**行军：出发城是自己的就不打（不误伤） */
      if (myIds[mg.cityId]) continue;
      var c0 = cityOf(mg.cityId);
      if (!c0 || mg.tx == null || mg.ty == null) continue;
      var a = dirAt(c0.x, c0.y), b = dirAt(mg.tx, mg.ty);
      if (!a || !b) continue;
      var t = Math.max(0, Math.min(1, (mg.elapsed || 0) / Math.max(1, mg.totalTime || 1)));
      var dot = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
      var th = Math.acos(dot), dir;
      if (th < 1e-4) dir = a.slice();
      else {
        var sn = Math.sin(th), w1 = Math.sin((1 - t) * th) / sn, w2 = Math.sin(t * th) / sn;
        dir = [a[0] * w1 + b[0] * w2, a[1] * w1 + b[1] * w2, a[2] * w1 + b[2] * w2];
      }
      var gh = 0;
      try { gh = M._groundAtUnit(dir) || 0; } catch (eG2) { gh = 0; }
      var rr = R + Math.max(0, gh) + 3.0;
      out.push({ id: mg.id, kind: 'march', pos: [dir[0] * rr, dir[1] * rr, dir[2] * rr],
        r: 12, ref: mg, enemy: !myIds[mg.cityId] });
    }
    return _mobTargets(out);
  };
  /* 野怪进目标列表（射程由武器层自己过滤；这里只负责"有什么可打"） */
  function _mobTargets(out) {
    if (!GAME.mobs) return out;
    var ml = GAME.mobs.list();
    for (var i = 0; i < ml.length; i++) {
      var mo = ml[i];
      var rr = _mobHeightOf(mo);
      out.push({
        id: mo.id, kind: 'mob', mobKind: mo.kind, hp: mo.hp, hpMax: mo.hpMax,
        pos: [mo.dir[0] * rr, mo.dir[1] * rr, mo.dir[2] * rr], r: 10, ref: mo
      });
    }
    return out;
  }
  /* 命中目标：削兵力（1 点伤害 = TUNE.killPerDmg 人）。归零 → 整支抹掉。 */
  M.weaponHit = function (t, dmg, def) {
    /* v158.82：野怪 —— 扣血、归零即消失，并给一句人能读的反馈 */
    if (t && t.kind === 'mob') {
      var res = GAME.mobs ? GAME.mobs.hit(t.ref, dmg) : null;
      if (res && t.ref && _mobMeshes[t.ref.id]) _mobMeshes[t.ref.id].visible = false;
      try {
        if (GAME.ui && GAME.ui.toast && res) {
          var dn = ((GAME.DATA && GAME.DATA.MOBS || {})[t.ref.kind] || {}).name || '野怪';
          GAME.ui.toast(res.killed ? ('💀 击杀 ' + dn) : ('🎯 ' + dn + ' ' + res.hp + '/' + res.hpMax));
        }
      } catch (eMT) { }
      return res || { killed: false };
    }
    var mg = (t && t.ref) ? t.ref : null;
    if (!mg || !mg.army) return { killed: false };
    var per = ((GAME.DATA && GAME.DATA.WEAPON_TUNE) || {}).killPerDmg || 12;
    var kill = Math.max(1, Math.round((+dmg || 1) * per));
    var keys = ['inf', 'arc', 'cav', 'sie', 'guard'];
    var total = 0, k;
    for (k = 0; k < keys.length; k++) total += (+mg.army[keys[k]] || 0);
    if (total <= 0) return { killed: false };
    /* 按各兵种现有比例扣，先扣人最多的那一类（不会出现"骑兵负数"） */
    var left = Math.min(total, kill);
    keys.sort(function (a, b) { return (+mg.army[b] || 0) - (+mg.army[a] || 0); });
    for (k = 0; k < keys.length && left > 0; k++) {
      var have = +mg.army[keys[k]] || 0;
      if (have <= 0) continue;
      var cut = Math.min(have, left);
      mg.army[keys[k]] = have - cut;
      left -= cut;
    }
    var rest = 0;
    for (k = 0; k < keys.length; k++) rest += (+mg.army[keys[k]] || 0);
    var killed = (rest <= 0);
    if (killed) {
      var st = GAME.state;
      if (st && st.marches) st.marches = st.marches.filter(function (x) { return x !== mg; });
      try { GAME.log && GAME.log('💥 一支敌军在行军途中被全歼（' + (t.kind === 'march' ? '空中打击' : '打击') + '）', 'war', 'map'); } catch (eL) { }
    }
    return { killed: killed, kill: kill, rest: rest };
  };
  /* 开火原点与方向：方向 = **相机视线**（准星在屏幕中心） */
  M.playerAim = function () {
    var cd = new THREE.Vector3(0, 0, -1);
    try { cam.getWorldDirection(cd); } catch (eA) { }
    /* 准星语义：**屏幕中心那条射线**（相机位置 + 视线 × 600m）就是瞄准点。
       弹丸从"眼睛/机头"出发，方向指**瞄准点** ——
       如果直接把相机视线当方向，第三人称里相机的视线是指向角色的，
       子弹会朝自己背后飞（首版就是这样）。 */
    var aim = cam.position.clone().addScaledVector(cd, 600);
    var o = null, mount = (M.inVehicle && M.inVehicle()) ? 'ship' : 'figure';
    if (mount === 'ship' && M._fly && M._fly.pos) {
      var f = M._fly, hd = f.head || [cd.x, cd.y, cd.z];
      o = [f.pos[0] + hd[0] * 4, f.pos[1] + hd[1] * 4, f.pos[2] + hd[2] * 4];
    } else {
      var p = M.playerPose ? M.playerPose() : null;
      if (!p || !p.dir) return null;
      var gh = 0;
      try { gh = M.surfTopAt(p.dir) || (R + (M._groundAtUnit(p.dir) || 0)); } catch (eP) { gh = R; }
      var rr = gh + (M.SURF_EYE || 1.7) + (M._airH || 0);
      o = [p.dir[0] * rr, p.dir[1] * rr, p.dir[2] * rr];
    }
    var dir = [aim.x - o[0], aim.y - o[1], aim.z - o[2]];
    var L = Math.hypot(dir[0], dir[1], dir[2]) || 1;
    dir = [dir[0] / L, dir[1] / L, dir[2] / L];
    return { origin: o, dir: dir, mount: mount };
  };

  /* ---- 弹道渲染（一个 InstancedMesh 画完所有弹丸） ---- */
  var _wpnMesh = null, _wpnBox = null, _wpnSparks = [];
  function _wpnEnsure() {
    if (_wpnMesh) return _wpnMesh;
    _wpnBox = new THREE.BoxGeometry(1, 1, 1);
    var mat = new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0.95,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    _wpnMesh = new THREE.InstancedMesh(_wpnBox, mat, 64);
    _wpnMesh.name = 'wpnProjectiles';
    _wpnMesh.frustumCulled = false;
    _wpnMesh.renderOrder = 30;
    for (var i = 0; i < 64; i++) _wpnMesh.setColorAt(i, new THREE.Color(0xffffff));
    scene.add(_wpnMesh);
    return _wpnMesh;
  }
  function _wpnSparkAt(pos, color) {
    var m = null;
    for (var i = 0; i < _wpnSparks.length; i++) if (!_wpnSparks[i].on) { m = _wpnSparks[i]; break; }
    if (!m) {
      if (_wpnSparks.length >= 12) return null;
      var sm = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false }));
      sm.visible = false; sm.renderOrder = 31; scene.add(sm);
      m = { mesh: sm, on: false, t: 0 }; _wpnSparks.push(m);
    }
    m.on = true; m.t = 0;
    m.mesh.visible = true;
    m.mesh.position.set(pos[0], pos[1], pos[2]);
    m.mesh.material.color.setHex(color || 0xffd479);
    m.mesh.scale.setScalar(0.6);
    return m;
  }
  function drawWeapons(dt) {
    var W = GAME.weapon;
    if (!W) return;
    var list = W.projectiles() || [];
    var im = _wpnEnsure();
    var q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3();
    var m4 = new THREE.Matrix4(), zAx = new THREE.Vector3(0, 0, 1), fw = new THREE.Vector3();
    var n = Math.min(64, list.length);
    for (var i = 0; i < n; i++) {
      var b = list[i], d = W.DEF ? W.DEF(b.w) : null;
      fw.set(b.v[0], b.v[1], b.v[2]).normalize();
      q.setFromUnitVectors(zAx, fw);
      p.set(b.p[0], b.p[1], b.p[2]);
      var size = (d && d.size) || 0.12;
      var len = Math.max(1.2, Math.min(9, (d && d.speed ? d.speed : 200) * 0.016 * ((d && d.trail) || 1)));
      sc.set(size, size, len);
      m4.compose(p, q, sc);
      im.setMatrixAt(i, m4);
      var c = (d && d.color != null) ? d.color : 0x9fe8ff;
      im.setColorAt(i, new THREE.Color(c));
    }
    /* 用完的槽缩到 0（否则上一帧的弹丸会留在天上） */
    var zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (var k = n; k < 64; k++) im.setMatrixAt(k, zero);
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    /* 效果事件：命中/落地 → 火花 */
    var fx = W.takeFx ? W.takeFx() : [];
    for (var f = 0; f < fx.length; f++) {
      if (fx[f].at) _wpnSparkAt(fx[f].at, fx[f].color);
    }
    for (var s2 = 0; s2 < _wpnSparks.length; s2++) {
      var spm = _wpnSparks[s2];
      if (!spm.on) continue;
      spm.t += dt;
      var kk = spm.t / 0.36;
      if (kk >= 1) { spm.on = false; spm.mesh.visible = false; continue; }
      spm.mesh.scale.setScalar(0.6 + kk * 2.6);
      spm.mesh.material.opacity = 1 - kk;
    }
  }
  /* 开火 / 推进 / 画弹道 —— 一帧一次（render 里调） */
  M.weaponTick = function (dt) {
    var W = GAME.weapon;
    if (!W) return null;
    if (!M._wpnWorld) {
      M._wpnWorld = W.setWorld({
        surfaceGap: M.weaponGapAt,
        rain: M.weaponRainAt,
        targets: M.weaponTargets,
        hit: M.weaponHit
      });
    }
    /* 按住开火：只在"能开火"的状态里；冷却由武器层兜住（所以按住不会一帧一发） */
    if (GAME._firing) {
      var aim = M.playerAim();
      if (aim) W.fire(aim.mount, aim.origin, aim.dir);
    }
    W.step(dt);
    drawWeapons(dt);
    var _hud = W.hudOf((M.inVehicle && M.inVehicle()) ? 'ship' : 'figure');
    /* v158.76：HUD 由这里驱动（与弹道同一帧，不会"弹打出去了弹药还没变"） */
    try { if (GAME.ui && GAME.ui.renderWeaponHud) GAME.ui.renderWeaponHud(_hud); } catch (eWH) { }
    return _hud;
  };
  /* ============================================================
   * v158.76：表面/光照的**只读探针出口**（验收清单用）
   * ------------------------------------------------------------
   * 一条断言要说清"这颗球现在是什么表面、有没有水、长不长树、
   * 悬浮空岛几个、昼夜线强度多少"，不能靠读源码字符串。
   * ============================================================ */
  M.surfProbe = function () {
    var def = M.surfDef() || {};
    var hist = {};
    var cells = (SP && SP.cells) || [];
    for (var i = 0; i < cells.length; i += 7) {
      var t = cells[i] && cells[i].type;
      if (t) hist[t] = (hist[t] || 0) + 1;
    }
    return {
      kind: def.id || 'terran', water: def.water !== false, life: def.life !== false,
      glow: +(def.glow || 0), islands: !!def.islands,
      waterVisible: !!(water && water.visible),
      waterBuilt: !!water,
      floatIsles: _isleCount,
      tint: (def.tint || [1, 1, 1]).slice(),
      types: hist,
      cells: cells.length
    };
  };
  M.weaponProbe = function () {
    var W = GAME.weapon;
    if (!W) return null;
    return {
      mount: (M.inVehicle && M.inVehicle()) ? 'ship' : 'figure',
      hud: W.hudOf((M.inVehicle && M.inVehicle()) ? 'ship' : 'figure'),
      shots: W.stats.shots, hits: W.stats.hits, kills: W.stats.kills,
      props: W.stats.props, live: W.projectiles().length,
      targets: (M.weaponTargets() || []).length,
      firing: !!GAME._firing
    };
  };
  M.floatIsles = function () { return { n: _isleCount, kind: (M.surfDef() || {}).id }; };
  /* v158.76：散布实例的只读出口（验收要确认"荧光着色器真的挂在植物材质上"） */
  M._scatMeshes = function () { return (_scatterMeshes || []).slice(); };
  /* ============================================================
   * v158.74：给**独立世界元素模块**（worldmark 等）的两个极窄出口。
   * 为什么不把 3D 也塞进 map3d：任务点/遗迹/货运残骸这类东西会越加越多，
   * 每加一类就往 14000 行的 map3d 里塞一段，很快没人认得出哪段是谁的。
   * 这里只借出"往场景加一个组 / 摘掉一个组"两件事，别的一概不给。
   * ============================================================ */
  /* v158.74 探针出口：人物整组是否可见（figRoot.visible 才是"画不画"的真值，
     单个网格的 visible 恒 true —— 只看子网格会误判成"没藏住"） */
  M._figVisible = function () { return figRoot ? !!figRoot.visible : null; };
  /* v158.74 探针出口：地表景物拾取表 / 人造地面跳过计数（纯读） */
  M._scatterProbe = function () {
    var n = 0;
    (_scatterMeshes || []).forEach(function (m) {
      if (m && m.userData && m.userData.ciList && m.userData.ciList.length) n++;
    });
    return { meshes: (_scatterMeshes || []).length, withCi: n, skipped: _scatterSkipped };
  };
  M._clearProbe = function () { return { skipped: _scatterSkipped, levelR: M.SURF_LEVEL_R }; };
  M._sceneAdd = function (grp) { if (scene && grp) scene.add(grp); return grp; };
  M._sceneRemove = function (grp) {
    if (!scene || !grp) return false;
    scene.remove(grp);
    try { disposeTree(grp); } catch (eD) { }
    return true;
  };
  M.worldDirOfCi = function (ci) {
    if (!SP || !SP.cells) return null;
    var c = SP.cells[ci | 0];
    return (c && c.dir) ? c.dir : null;
  };
  M.systemBodies = function () {
    var out = { sun: !!( _sysRoot && _sysRoot.getObjectByName('sysSun')), planets: [], sig: _sysSig };
    if (_sysRoot) {
      _sysRoot.children.forEach(function (o) {
        if (o && o.userData && o.userData.sysPlanetId != null) {
          out.planets.push({ id: o.userData.sysPlanetId, dist: o.userData.sysDist,
            pos: [o.position.x, o.position.y, o.position.z] });
        }
      });
    }
    return out;
  };

  function buildWonder() {
    var pid = _wonderPid();
    var wd = GAME.wonderOf ? GAME.wonderOf(pid) : null;
    if (!wd) { if (M._wonderGrp) { scene.remove(M._wonderGrp); M._wonderGrp = null; M._wonderBody = null; M._wonderId = null; } return; }
    if (M._wonderId === wd.id && M._wonderGrp) return;             /* 幂等：同星球同奇观不重建 */
    if (M._wonderGrp) { scene.remove(M._wonderGrp); M._wonderGrp = null; M._wonderBody = null; }
    M._wonderId = wd.id;
    var grp = new THREE.Group();
    M._wonderGrp = grp; M._wonderAngle = 0.6; M._wonderT0 = (GAME.utils && GAME.utils.now ? GAME.utils.now() : Date.now());
    scene.add(grp);
    /* 天体网格：几何缓存/异步载入 */
    function place(geo) {
      if (M._wonderId !== wd.id) return;
      var mode = wd.place || 'space';
      M._wonderMode = mode;
      var mesh = new THREE.Mesh(geo, geo._mat);
      var body = new THREE.Group(); body.add(mesh);
      M._wonderSpin = mesh;                                       /* v91.34：自旋目标 = 几何体本身（绕自身竖轴） */
      if (wd.planetRing) {
        /* v91.44（老板）：「星环套在球体上了，不该与地表接触，建议离地心 2.5 个半径；
           并且星环应在三维空间中相对不动，看着中间球体转动」——
           · **尺寸**：外径 = 2.5R（远在球外，绝不接触地表）。
           · **姿态**：环模型在 Y-Z 平面（轴沿 X）→ 绕 Z 转 90° 后落在 **X-Z 赤道面**，
             且**不另加倾角** —— 水平环对 Y 轴**旋转对称**，相机绕 Y 自转（= 自动"星球自转"）
             时环的**轮廓保持不动**，只有中间球面的地形在转 → 正是"环静、球转"的观感。
           · 位置恒在**球心**；世界坐标不旋转（静态）。 */
        var _r0 = 0.5;
        try {
          geo.computeBoundingBox(); var _bb = geo.boundingBox;
          _r0 = Math.max(Math.abs(_bb.max.y), Math.abs(_bb.min.y), Math.abs(_bb.max.z), Math.abs(_bb.min.z)) || 0.5;
        } catch (e) { }
        mesh.scale.setScalar((R * 2.5 / _r0) * (2 / 3));   /* v154：尺度 ×2/3 */
        body.rotation.z = Math.PI / 2;          /* 放平到赤道面（不倾） */
        M._planetRing = true; M._wonderUp = [0, 1, 0]; M._wonderR = 0;
      } else if (mode === 'space') {
        M._planetRing = false;
        mesh.scale.setScalar(R * 0.64 * (2 / 3));   /* v154：整体 ×2/3（原 R*0.64）*/
      } else {
        M._planetRing = false;
        /* 地表/海面：落在星球某格上 —— 贴地(海拔) + 按法线立起 + 按包围盒**底面**坐地。
           v91.38：模型**已由解析器应用节点旋转**（gltf.js 读 nodes[].rotation）→ 标准 **Y-up**，
           故把 **+Y** 对齐球面法线 d（老板「角度颠倒」的根因是解析器漏读节点旋转，非本处对齐）。 */
        var sc = _wonderSurfaceCell(mode, wd.id);
        var d = (sc && sc.dir) ? sc.dir : [0, 1, 0];
        /* ============================================================
         * v154（老板：「奇观尺度缩小为原三分之二，长宽高都是；
         *   神殿类有底座的，底部平面应当与指向圆心的线垂直（地面得平坦），底座可以陷入地面」）
         * ------------------------------------------------------------
         * 尺度：原来按星球半径给（R*0.30 与真实模型尺寸无关 → 有的巨大有的极小）。
         *   现在按**模型自身包围盒**缩到"格宽的 1.6 倍"，再乘老板要的 2/3。
         * 朝向：模型 +Y 对齐该格法线（底座平面 ⟂ 指向圆心的半径）——已成立；
         *   另外**把底座压进地里 8%**（margin 为负），像真的埋进土里。
         * ============================================================ */
        var _cellW = Math.sqrt(4 * Math.PI * R * R / Math.max(1, SP.nv || 40962));
        var _bb0 = null;
        try { geo.computeBoundingBox(); _bb0 = geo.boundingBox; } catch (e0) { }
        var _maxDim = 1;
        if (_bb0) _maxDim = Math.max(_bb0.max.x - _bb0.min.x, _bb0.max.y - _bb0.min.y, _bb0.max.z - _bb0.min.z) || 1;
        /* v156.48（老板「奇观太小了，适当增大，长度大概 3 个地块是合适的」）——
         * 尺寸口径改成**直接按地块数**：最大边 = 格宽 × 3。
         * 旧值是 3.2 × 2/3 = 2.13 格宽（v154 那次「缩小为原 2/3」留下的），
         * 沿革：R*0.30（按半径，尺寸失控）→ v154 按包围盒 → 2.13 格宽 → 现在 3.0 格宽。
         * 用包围盒最长边对齐格宽，所以「长度 3 个地块」对高瘦/矮胖模型都成立。
         * 每个奇观自己的 scaleMul 仍乘在最后，保留个体差异。 */
        var S = (_cellW * 3.0 / _maxDim) * (wd.scaleMul || 1);
        mesh.scale.setScalar(S);
        var tg = new THREE.Group(); tg.add(mesh);
        /* v156.19：奇观同样走 surfaceQuat（基座平面 ⟂ 指向圆心的半径）。
           正面（模型 +Z）默认朝南；奇观不额外自转，保持"四方端正"。 */
        applyQuad(tg.quaternion, d, 0);
        body.add(tg);
        /* 落点：按包围盒 8 角沿法线的最小投影 `low`（< 0 = 有部分在原点之下）反推 ——
           rr = surfR − low + margin → **最低点坐在地表上**。海面给负 margin（半潜入水）。 */
        var surfR = R + Math.max(0, sphElev(d)) * HSC;
        if (mode === 'water') surfR = R + 2.0;                   /* 浮在水面 */
        var low = 0;
        try {
          geo.computeBoundingBox();
          var bb = geo.boundingBox, cs = [];
          for (var xi = 0; xi < 2; xi++) for (var yi = 0; yi < 2; yi++) for (var zi = 0; zi < 2; zi++)
            cs.push(new THREE.Vector3((xi ? bb.max.x : bb.min.x) * S, (yi ? bb.max.y : bb.min.y) * S, (zi ? bb.max.z : bb.min.z) * S).applyQuaternion(tg.quaternion));
          for (var ci = 0; ci < cs.length; ci++) { var dt2 = cs[ci].x * d[0] + cs[ci].y * d[1] + cs[ci].z * d[2]; if (dt2 < low) low = dt2; }
        } catch (e) { }
        /* 陆地：底座**压进地里**（-8% 高度），读起来像"长在地上"；海面：半潜 */
        var _hBelow = 0;
        try { _hBelow = Math.max(0, (_bb0 ? (_bb0.max.y - _bb0.min.y) : 1) * S * 0.08); } catch (e1) { }
        var margin = (mode === 'water') ? -R * 0.015 : -_hBelow;
        var rr = surfR - low + margin;
        M._wonderUp = d; M._wonderR = rr;
      }
      /* 名称标签（浮在主体上方）。 */
      var lbl = null;
      try {
        lbl = nameSprite('✨ ' + wd.name, '#ffe6a8');
        if (wd.planetRing) { var _eh = R * 1.15; lbl.position.set(0, _eh, 0); }   /* 星环：标在环外顶（环外径 2.5R） */
        else {
          var _lh = R * (mode === 'space' ? 0.2 : 0.16);
          if (mode === 'space') lbl.position.set(0, _lh, 0);
          else lbl.position.set(d[0] * _lh, d[1] * _lh, d[2] * _lh);
        }
        body.add(lbl);
      } catch (e) { }
      M._wonderBody = body;
      grp.add(body);
      M._wonderLam = lbl;
      wonderStep();   /* 放置后立即定位（否则等自转才移出原点，埋在球里不可见） */
    }
    var geo0 = M._wonderGeo[wd.id];
    if (geo0) { place(geo0); return; }
    if (!GAME.gltf) return;
    function useBytes(ab) {
      if (M._wonderId !== wd.id) return;
      try {
        var parsed = GAME.gltf.parse(ab);
        if (!parsed.parts.length) return;
        var part = parsed.parts[0];
        var geo = GAME.gltf.bakeGeometry(part, THREE, 1);
        geo._mat = GAME.gltf.buildMaterial(THREE, part, function () { if (GAME.ui && GAME.ui.renderMapCanvas) GAME.ui.renderMapCanvas(); });
        M._wonderGeo[wd.id] = geo;
        place(geo);
        if (GAME.ui && GAME.ui.renderMapCanvas) GAME.ui.renderMapCanvas();
      } catch (e) { /* 解析失败：静默缺席 */ }
    }
    /* v91.30：**按需注入 base64 模块**（`assets/wonders/<id>.glb.js` 设 window.__WONDER_GLB[id]）——
       双击 file:// 也能出（<script> 不受 fetch 的 CORS 限制），且只加载当前奇观这一个（不拖首屏）。 */
    var gb = window.__WONDER_GLB && window.__WONDER_GLB[wd.id];
    if (gb) { useBytes(_wonderB64Buf(gb)); return; }
    if (!document || !document.createElement) return;
    var sc = document.createElement('script');
    /* v91.38 修复（老板「奇观角度颠倒、颜色糊」）：本 asset 脚本此前**不带 ?v=** →
       index.html bump 后浏览器仍命中**旧缓存**的 .glb.js（旧的 Y-up 朝向 + 512px 糊贴图），
       于是"改了没用"。锚定到 index.html 的构建号（同源同串），随每次 bump 自动失效。
       取法：页面上任一 `?v=NNNN`（js/*.js 由 bump 脚本统一写同号）。 */
    var _bv = 0;
    try {
      var _any = document.querySelector('script[src*="?v="]');
      if (_any) { var _m = /[?&]v=(\d+)/.exec(_any.getAttribute('src') || ''); if (_m) _bv = _m[1]; }
    } catch (e) { }
    sc.src = 'assets/wonders/' + wd.id + '.glb.js' + (_bv ? ('?v=' + _bv) : '');
    sc.onload = function () { var b = window.__WONDER_GLB && window.__WONDER_GLB[wd.id]; if (b) useBytes(_wonderB64Buf(b)); };
    (document.head || document.body || document.documentElement).appendChild(sc);
  }
  /* 地表/海面落点：按 place 在该星球球面找一格（决定论）。water→湖/沼；land→陆地形。 */
  function _wonderSurfaceCell(kind, wid) {
    var SP2 = GAME.mapSphere && GAME.mapSphere.cells ? GAME.mapSphere : (GAME.sphere || null);
    var cells = SP2 && SP2.cells; if (!cells) return null;
    var want = (kind === 'water') ? ['lake', 'zhaoze'] : ['plain', 'caoyuan', 'forest', 'hill', 'desert'];
    /* ============================================================
     * v91.43（老板）：「哪有奇观落在家门口」——**不再锚定出生地附近**，改为
     *   **确定性随机**落在本星球任意一块合适地形上（可能落在球背面）。
     * · 确定性 = 星球种子 × 奇观 id 哈希 → 同一星球·同一奇观**每次落同一格**
     *   （重载/重建不跳位）；奇观按日一换 → 落点随之变，合"奇观常有常新"。
     * · 取"合适地形格集合"里的第 (hash % N) 个：一次 O(nv) 线性扫描（~1ms），
     *   无 BFS、无逐格求距（老版本那个 12 秒死循环不会再回来）。
     * · 无合适地形（如该球无湖）→ 退回"任意非城市格"，保证仍能落位。
     * ============================================================ */
    var seed = (SP2.seed3 ? SP2.seed3() : 0) >>> 0;
    var str = String(wid || '');
    var h = (seed ^ 2166136261) >>> 0;
    for (var si = 0; si < str.length; si++) h = Math.imul(h ^ str.charCodeAt(si), 16777619) >>> 0;   /* FNV-1a */
    var matches = [];
    for (var i = 0; i < cells.length; i++) {
      var c = cells[i]; if (!c) continue;
      if (want.indexOf(c.type) >= 0) matches.push(c);
    }
    if (!matches.length) {                              /* 回退：任意非城市格（含海/山） */
      for (var j = 0; j < cells.length; j++) { var c2 = cells[j]; if (c2 && c2.type !== 'city') matches.push(c2); }
    }
    if (!matches.length) return null;
    return matches[h % matches.length];
  }
  /* 每 33ms：太空轨行 / 地表·海面微旋 + 出场 scale 动画。 */
  function wonderStep() {
    if (!M._wonderBody || !M._wonderGrp) return;
    var mode = M._wonderMode || 'space';
    if (M._planetRing) {
      /* v91.40 行星环：恒在**球心**（环对称，环面内自旋不可见 → 不转，静置）。 */
      M._wonderBody.position.set(0, 0, 0);
    } else if (mode === 'space') {
      M._wonderAngle = (M._wonderAngle || 0) + 0.004;
      var a = M._wonderAngle, R_W = R * 1.6;
      var dir = [Math.cos(a), 0.22, Math.sin(a)];
      var L = Math.hypot(dir[0], dir[1], dir[2]) || 1;
      M._wonderBody.position.set(dir[0] / L * R_W, dir[1] / L * R_W, dir[2] / L * R_W);
    } else {
      /* 地表/海面：位置固定（贴地/入海），绕**自身竖轴**（= 所在处法线 d）慢转（活气）。
         v91.38：模型为 **Y-up**（解析器已应用节点旋转）—— tg 把 +Y 映到法线 d，
         故 `mesh.rotation.y` 即绕 d 自旋。 */
      var d = M._wonderUp || [0, 1, 0];
      var r = M._wonderR || (R + 2);
      M._wonderBody.position.set(d[0] * r, d[1] * r, d[2] * r);
      /* v156.63（老板「有点不太符合逻辑，建议统一旋转绕地心线」）——
         ⛔ 取消奇观自身自转：它是绕所在处的**法线**转的（赤道附近法线接近水平，
         看起来像"风车横着转"）。现在改为**整球绕地心线自转**（见 _spinTick），
         奇观作为球面上的物体会跟着一起转，逻辑统一：地心线不动，球环环绕它。 */
    }
    /* 出场：0.6s 内 scale 0→1（ease-out）。 */
    var t = (Date.now() - (M._wonderT0 || 0)) / 600; if (t > 1) t = 1;
    var e = 1 - Math.pow(1 - t, 3);
    M._wonderBody.scale.setScalar(0.2 + 0.8 * e);
    M._wonderBody.visible = e > 0.02;
  }
  M.wonderStep = wonderStep;
  /* 奇观天体 → 屏幕坐标（相机投影）。返回 {ndcX,ndcY,behind} 或 null。 */
  M.wonderScreen = function () {
    if (!M._wonderBody || !cam) return null;
    var v = new THREE.Vector3().copy(M._wonderBody.position).project(cam);
    return { ndcX: v.x, ndcY: v.y, behind: v.z > 1 };
  };
  M.buildWonder = buildWonder;

  M.rebuild = function () { built = false; _tileSub = -1; M._mkVer = null; M._flVer = null; M._arVer = null;
    M._fogVer = -1;
    /* v91.30：清奇观天体 → 下次 M.render 按当前星球重建。 */
    if (M._wonderGrp) { scene.remove(M._wonderGrp); M._wonderGrp = null; M._wonderBody = null; M._wonderLam = null; }
    /* v153：换星球/换格网 → 小人一起清掉（下一帧按新格重摆） */
    if (figRoot) { scene.remove(figRoot); figRoot = null; figCache = {}; M._standVer = ''; }
    /* v92.240k：放置物按星球分桶，换星球必须清掉（否则旧星球的物件挂在新球面上）*/
    M.clearGhost();
    if (plRoot) { scene.remove(plRoot); disposeTree(plRoot); plRoot = null; }
    _plVer = -1;
    /* v92.241b：换星球 → 贴地焦点作废（那一格在新球上是别的地方），并允许重新跟随 */
    M._focus = null; M._pendingFocus = null; M.camFree = false;
    /* v92.241：陨石带也要清（旧星球的带半径按旧半径算的，留着会插进新球）*/
    if (beltRoot) { scene.remove(beltRoot); disposeTree(beltRoot); beltRoot = null; }
    _beltIM = null; _beltRocks = null; _beltMs = []; _beltVer = -1;
    _beltMemo = null; _beltMemoRaw = null; _beltMemoPl = null;
    /* ============================================================
     * v158.76：**地表层也必须一起拆**
     * ------------------------------------------------------------
     * 病根：换星球/换表面后，玩家还站在同一个观察点 —— `rebuildSurf` 的
     *   "3 格重锚"判据（SR.dir 与相机方向夹角）认为**不需要重建**，
     *   于是上一颗星球的地表补丁（旧的配色/水面/植被）原封不动留在场上。
     *   实机：红巨星残骸的远山还是绿的（老那颗类地的森林色）。
     * 换星球不是"相机挪了几格"，而是"整个世界换了"，必须整体拆掉重建。
     * ============================================================ */
    try { destroySurf(); } catch (eDS76) { }
    _scatterMeshes = []; _scatterByCi = {}; _scatterSkipped = 0;
    _plantSig = ''; _plantLeveled = {};
    if (plantRoot) { scene.remove(plantRoot); disposeTree(plantRoot); plantRoot = null; }
    /* v158.82：换星球/换表面 → 野怪按新球重新生成（旧球的方向在新球上没有意义） */
    if (_mobRoot) { scene.remove(_mobRoot); try { disposeTree(_mobRoot); } catch (eMR) { } _mobRoot = null; }
    _mobMeshes = {};
    try {
      if (GAME.mobs) {
        GAME.mobs.reset(_mobSeed() + 31);
        /* 立刻重建模型（不等下一帧 tick）—— 换球后玩家可能第一时间就在跃迁遮罩外看，
           拖一帧会出现"野怪空窗"（探针也按"rebuild 完就有 10 只"验）。 */
        buildMobs();
      }
    } catch (eMR2) { }
  };
  /* ============================================================
   * v158.81 星际跃迁：多星系统的跨行星加载（老板「去往另外一个行星过程中，
   *   设置一段飞行带，景物固定，偷偷加载另一个行星并回收当前行星」）
   * ------------------------------------------------------------
   * 为什么需要"一条带"而不是直接重建：
   *   `buildGlobe` 是**同步**的（99846 顶点 + 颜色图集 + 法线烘焙），实测 1~3 秒，
   *   直接切会冻住画面。老板要的"景物固定"正好是这个问题的解：
   *   在跃迁层里放一条**与加载无关的星尘带**（CSS 合成器动画，主线程卡住它也在流），
   *   把同步重建整个塞进"全黑那一瞬"，玩家感知到的是"穿过星带 → 到另一颗星"。
   *
   * 状态机（唯一入口 `M.warpTo(pid)`）：
   *   in  0.50s  遮罩淡入（星带逐渐盖住画面）
   *   hold       遮罩全黑 → 换星球 + rebuild + **强制渲染一帧**（同步开销全吃在这里）
   *   out 0.85s  遮罩淡出 → 已经是新星球的地表
   *
   * 回收：`M.rebuild()` 本来就拆地表层/放置物/景物（v158.76 补的），
   *   `buildGlobe` 开头会 `dispose` 旧 globe/water 的 geometry（v90.78）——
   *   这条链不用重写，只要能确认"真的被调用过"（探针按几何引用变化验）。
   * ============================================================ */
  M.WARP_T = { in: 0.50, hold: 0.12, out: 0.85 };
  var _warp = null;
  var _warpVeilEl = null;

  function _warpVeil(show) {
    if (typeof document === 'undefined') return null;
    if (!_warpVeilEl) {
      var el = document.getElementById('warp-veil');
      if (!el) {
        el = document.createElement('div');
        el.id = 'warp-veil';
        el.innerHTML = '<div class="wv-dust"></div><div class="wv-dust wv-d2"></div>'
          + '<div class="wv-core"></div><div class="wv-txt">星际跃迁</div>';
        document.body.appendChild(el);
      }
      _warpVeilEl = el;
    }
    if (show) {
      _warpVeilEl.style.display = 'block';
      _warpVeilEl.style.opacity = '0';
    } else {
      _warpVeilEl.style.opacity = '0';
      /* 等淡出结束再 display:none（200ms 足够，动画本身 0.85s） */
      setTimeout(function () {
        if (_warpVeilEl && !_warp) { _warpVeilEl.style.display = 'none'; }
      }, 220);
    }
    return _warpVeilEl;
  }

  /* 落点：新星球近地、禁飞区之上、机头沿切平面 —— 和"刚起飞"一样的合法态 */
  function _warpLand() {
    var f = M._fly;
    var pp = M.playerPose() || {};
    var d = (pp.dir && pp.dir.length === 3) ? pp.dir : [0, 1, 0];
    var u = new THREE.Vector3(d[0], d[1], d[2]);
    if (u.lengthSq() < 1e-8) u.set(0, 1, 0);
    u.normalize();
    var gh = 0;
    try { gh = M._groundAtUnit([u.x, u.y, u.z]) || 0; } catch (eG) { gh = 0; }
    var floorA = 0;
    try { floorA = M.flyFloor ? M.flyFloor() : 0; } catch (eF) { floorA = 0; }
    var agl = Math.max(90, floorA + 45);
    var R = M.R + gh + agl;
    M._surf = false;
    try { M.surfaceMode(false); } catch (eS) { }
    try { M.setPlayerPose({ dir: [u.x, u.y, u.z], h: gh, yaw: 0, v: [0, 0, 0], ci: null }); } catch (eP) { }
    if (f) {
      var tan = new THREE.Vector3(0, 1, 0).cross(u);
      if (tan.lengthSq() < 1e-6) tan = new THREE.Vector3(1, 0, 0);
      tan.normalize();
      f.phase = 'cruise'; f.active = true; f.zone = 'ground';
      f.pos = [u.x * R, u.y * R, u.z * R];
      f.holdR = R; f.head = [tan.x, tan.y, tan.z]; f.up = [u.x, u.y, u.z];
      f.v = 0; f.vt = 0; f.pitchMan = 0; f.pitchAbs = null; f.right = null;
      f.cruiseLock = 1; f.lockR = R; f.approach = 0; f.goto = null; f.floorOn = 0;
    }
    GAME._flyKeys = {};
  }

  /* 唯一入口：跨星球 = 走这条；同星球 = 调用方自己处理（返回 false） */
  M.warpTo = function (pid, opt) {
    if (_warp) return { ok: false, msg: '正在跃迁中' };
    var id = (pid == null) ? null : (pid | 0);
    if (id == null) return { ok: false, msg: '没有目标星球' };
    var cur = null;
    try { cur = GAME.mapPlanetOf ? GAME.mapPlanetOf() : null; } catch (eC) { }
    if (cur && cur.id === id) return { ok: false, msg: '已经在这颗星球' };
    var list = (GAME.state && GAME.state.planets) || [];
    var target = null;
    for (var i = 0; i < list.length; i++) { if (list[i] && list[i].id === id) { target = list[i]; break; } }
    if (!target) return { ok: false, msg: '没有这颗星球' };
    _warp = {
      t: 0, stage: 'in', to: id, from: (cur ? cur.id : null),
      name: target.name || ('星球 ' + id),
      dur: (opt && opt.dur) || M.WARP_T, swapped: 0, geoFrom: null,
      /* v158.83：keepPose=true = 只换球面、**不重置玩家位姿**。
         用途：检索栏"地图视角切星球"（城市不变、人不该被搬走）。
         ⚠️ 语义必须由**调用方**显式声明，不许靠"哪个入口调的"去猜 ——
         否则同一件事有两个来源（既往失败点 F11 的形状）。 */
      keepPose: !!(opt && opt.keepPose),
      /* 完成后回调（可选）：调用方在换球之后还要刷新自己的面板时用
         —— 不能靠在调用点"之后接着写"，因为换球是异步的（0.5s 后才发生）。 */
      onDone: (opt && typeof opt.onDone === 'function') ? opt.onDone : null
    };
    try { _warp.geoFrom = globe ? globe.geometry : null; } catch (eGF) { }
    _warpVeil(true);
    try { if (GAME.ui && GAME.ui.toast) GAME.ui.toast('🚀 星际跃迁 · 目标 ' + _warp.name); } catch (eT) { }
    return { ok: true, to: id };
  };
  M.warpState = function () {
    return _warp ? { on: 1, stage: _warp.stage, t: +_warp.t.toFixed(2), to: _warp.to,
      from: _warp.from, swapped: _warp.swapped } : { on: 0 };
  };

  /* 每帧推进（在 render 里、placeCamera 之前调用 —— hold 段要赶在渲染前换完球） */
  function _warpTick(dt) {
    if (!_warp) return;
    /* 锁输入放在 tick 内部（不依赖 render 被调用）—— 探针/自动化驱动 tick 时同样生效 */
    try { GAME._flyKeys = {}; } catch (eK) { }
    var W = _warp, T = W.dur;
    W.t += (isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0.016);
    if (W.stage === 'in') {
      var k = Math.min(1, W.t / T.in);
      if (_warpVeilEl) _warpVeilEl.style.opacity = String(k * k * (3 - 2 * k));
      if (W.t >= T.in) {
        W.stage = 'hold'; W.t = 0;
        if (_warpVeilEl) _warpVeilEl.style.opacity = '1';
        /* ===== 全黑这一瞬：换星球 + 回收 + 重建 ===== */
        try {
          /* v158.83：keepPose 要保留"旧星的离地高度"，就必须在换球**之前**
             记下旧星地形高 —— 换完再问 `_groundAtUnit` 拿到的是新星的值，
             直接拿旧绝对半径去减，会变成"旧地形 + 新地形 加两遍"（实测多出 11.85m）。 */
          if (W.keepPose) {
            try {
              var _pp0 = M.playerPose();
              W.oldGh = (_pp0 && _pp0.dir) ? (M._groundAtUnit(_pp0.dir) || 0) : 0;
            } catch (eOG) { W.oldGh = 0; }
          }
          W.swapped = 1;
          GAME.setMapPlanet(W.to);
          if (GAME.refreshAll) GAME.refreshAll();
          M.rebuild();
          /* 换球会拉起"正在构建星球…"面板 —— 跃迁的整段语义就是"偷偷加载"，
             这一层必须藏掉（否则玩家看到进度条挂在星带底下）。 */
          try {
            var ov = document.getElementById('boot-loading');
            if (ov && ov.classList) ov.classList.remove('on');
          } catch (eOv) { }
          /* ============================================================
           * v158.83（自检补漏）：`_warpLand()` 上一版**定义了却从未被调用** ——
           *   整条跃迁只"换球 + 重建"，玩家位姿留在旧星（同方向同半径）。
           *   后果：到新星时离地高度是旧星的值，若新星 floor 更高，玩家
           *   一睁眼就在禁飞区以下；探针第⑥条也因此只验了"函数能算"，
           *   没验"跃迁真的会调它"（假绿）。
           * 现在：非 keepPose 一律在 hold 段（全黑时）落地，玩家看到的就是
           *   "穿过星带 → 已经在新星近地"。
           * ============================================================ */
          if (!W.keepPose) {
            try { _warpLand(); } catch (eWL) { W.landErr = String(eWL && eWL.message); }
          } else {
            /* 保持位姿：至少把"上一帧绝对半径"对齐到新球地形，
               否则禁飞区/定高巡航会拿旧星地形算高度（差一个地形高）。 */
            try {
              var _fK = M._fly, _uK = M.playerPose();
              if (_fK && _uK && _uK.dir && M._groundAtUnit) {
                var _ghK = M._groundAtUnit(_uK.dir) || 0;
                /* 保留"旧星离地高度"、把地形基面换成新星：
                   照搬旧绝对半径的话，换到新星一座山上就可能是负 AGL。 */
                var _oldRad = _fK.pos ? Math.hypot(_fK.pos[0], _fK.pos[1], _fK.pos[2])
                  : (_fK.holdR != null ? _fK.holdR : M.R);
                var _aglKeep = Math.max((M.FLY_MIN_AGL || 4),
                  _oldRad - (M.R + Math.max(0, W.oldGh || 0)));
                var _keepR = M.R + _ghK + _aglKeep;
                _fK.holdR = _keepR;
                if (_fK.pos) {
                  var _L = Math.hypot(_fK.pos[0], _fK.pos[1], _fK.pos[2]) || 1;
                  _fK.pos = [_fK.pos[0] / _L * _keepR, _fK.pos[1] / _L * _keepR, _fK.pos[2] / _L * _keepR];
                }
              }
            } catch (eKP) { }
          }
        } catch (eSw) { W.swapErr = String(eSw && eSw.message); }
      }
    } else if (W.stage === 'hold') {
      if (W.t >= T.hold) { W.stage = 'out'; W.t = 0; }
    } else if (W.stage === 'out') {
      var k2 = Math.min(1, W.t / T.out);
      if (_warpVeilEl) _warpVeilEl.style.opacity = String(1 - k2 * k2 * (3 - 2 * k2));
      if (W.t >= T.out) {
        _warpVeil(false);
        var _cb = W.onDone;
        _warp = null;                 /* 先清状态：回调里再调 warpTo 不会被"正在跃迁"拦住 */
        if (_cb) { try { _cb(W.to); } catch (eCB) { if (!M._wcbErr) M._wcbErr = String(eCB && eCB.message); } }
      }
    }
  }
  M._warpTick = _warpTick;


})();
