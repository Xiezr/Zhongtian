/* ============================================================
 * js/surface.js —— 星球表面底座（v158.76）
 * ------------------------------------------------------------
 * 老板原话（v158.73 第 5 条）：
 *   「完善星球架构底座，为不同类型的星球渲染建立共同底座。某些独特星体，
 *     什么恒星红巨星、悬浮星球（很多空岛）、水上星球，等等。梳理当前星球的
 *     生成机制，以便挂载不同的"表面"。」
 *
 * 为什么要有这一层
 * ----------------
 * 以前"一颗星球长什么样"是一段写死的数学（sphere.sphElev：大陆场 + 山脉 + 细节），
 * 于是**所有星球都是类地星球**：换了 seed 只是换了一块大陆的形状，
 * 但"水/陆/山/树"这套规则本身从来没变过。
 *
 * 这一层把"表面"抽成一份**声明**（S.KINDS 里的五条），每条只回答四个问题：
 *   ① elev(d, ctx)  —— 这个方向的地面有多高（相对海平面，单位=地形层）
 *   ② water         —— 有没有水（false 时 map3d 不画水面、不判湖）
 *   ③ life          —— 长不长草木（false 时地表不撒树/草，省一半实例）
 *   ④ tint          —— 配色偏移（乘在既有地类色上，不改地类表）
 * 渲染侧（map3d）只读这份声明，**不再关心是哪种星球**。
 *
 * 纪律
 * ----
 *   · 类地（terran）**必须逐位沿用 sphere 原公式** —— 老档、老断言、老截图全都
 *     建立在"这颗球长这样"上。所以 terran 的 elev 返回 null，调用方走原路径。
 *   · 纯函数：只吃 (方向, seed, 参数)，不读 state、不写 state。jsdom 可跑、可断言。
 *   · 确定性：同一 seed + 同一 kind，任何机器上算出来都一样（自己实现噪声，
 *     不依赖 sphere 内部缓存）。
 * ============================================================ */
(function () {
  'use strict';
  var GAME = window.GAME = window.GAME || {};
  var S = GAME.surface = {};

  /* ============================================================
   * 一、确定性噪声（自带，不借 sphere）
   * ------------------------------------------------------------
   * 为什么自己写：surface 要能被"还没 build 的球面"调用（星图/生成器预演），
   * 而 sphere 的 fbm3 依赖它自己的 seed 缓存与 _seedOverride。
   * 这里只吃 (x,y,z,seed)，纯函数。
   * ============================================================ */
  function h3(i, j, k, seed) {
    var x = (i | 0) * 374761393 + (j | 0) * 668265263 + (k | 0) * 2147483647 + (seed | 0) * 1274126177;
    x = (x ^ (x >>> 13)) >>> 0;
    x = (x * 1274126177) >>> 0;
    x = (x ^ (x >>> 16)) >>> 0;
    return x / 4294967296;
  }
  function fade(t) { return t * t * (3 - 2 * t); }
  /* 三维值噪声（三线性插值 + smoothstep） */
  function vnoise(x, y, z, seed) {
    var xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    var xf = fade(x - xi), yf = fade(y - yi), zf = fade(z - zi);
    function c(dx, dy, dz) { return h3(xi + dx, yi + dy, zi + dz, seed); }
    var x00 = c(0, 0, 0) + (c(1, 0, 0) - c(0, 0, 0)) * xf;
    var x10 = c(0, 1, 0) + (c(1, 1, 0) - c(0, 1, 0)) * xf;
    var x01 = c(0, 0, 1) + (c(1, 0, 1) - c(0, 0, 1)) * xf;
    var x11 = c(0, 1, 1) + (c(1, 1, 1) - c(0, 1, 1)) * xf;
    var y0 = x00 + (x10 - x00) * yf;
    var y1 = x01 + (x11 - x01) * yf;
    return y0 + (y1 - y0) * zf;
  }
  function fbm(d, freq, seed, oct) {
    var sum = 0, amp = 0.5, f = freq, norm = 0;
    oct = oct || 4;
    for (var i = 0; i < oct; i++) {
      sum += vnoise(d[0] * f + 11.3, d[1] * f + 7.7, d[2] * f + 3.1, seed + i * 977) * amp;
      norm += amp; amp *= 0.52; f *= 2.07;
    }
    return sum / norm;                       /* 0..1 */
  }
  S.h3 = h3; S.vnoise = vnoise; S.fbm = fbm;

  /* ============================================================
   * 二、五种表面
   * ------------------------------------------------------------
   * 每个 kind：
   *   id / name / icon   —— 文案（星球生成面板、体检报告都读它）
   *   elev(d, ctx)       —— 地面高程（terran 返回 null = 走 sphere 原公式）
   *   water / life       —— 有没有水 / 长不长草木
   *   tint               —— 地类配色乘子（1 = 不变）
   *   glow               —— 地表自发光强度（0 = 不自发光；红巨星 >0）
   *   islands            —— 是否要在地表上方再放一批悬浮空岛
   *   note               —— 一句话玩法说明（给玩家看的，不是给代码看的）
   * ============================================================ */
  S.KINDS = {
    /* ---- 类地：与既有星球**逐位一致** ---- */
    terran: {
      id: 'terran', name: '类地', icon: '🌍',
      water: true, life: true, glow: 0, islands: false,
      tint: [1, 1, 1],
      /* v158.79 禁飞区：巡航态最低离地（米）。经验值，不是物理量 ——
         取值目标只有两个：① 低空掠过山坡时不要贴着地形起伏；
         ② 不能高到看不见地面细节（老板「这个下限也不能太高」）。 */
      floor: 40,
      note: '海陆山俱全，草木正常生长 —— 老家的样子',
      elev: function () { return null; }      /* null = 交给 sphere 原公式 */
    },

    /* ---- 水世界：八成是海，岛链零星 ---- */
    ocean: {
      id: 'ocean', name: '水世界', icon: '🌊',
      water: true, life: true, glow: 0, islands: false,
      tint: [0.80, 1.00, 1.18],
      floor: 32,                       /* 水世界起伏小，40 会显得"悬在天上" */
      note: '几乎没有大陆，只有岛链；水面占绝对多数，船比车有用',
      elev: function (d, ctx) {
        var sd = ctx.seed;
        var base = fbm(d, 2.2, sd + 401, 4);
        /* 岛：把噪声的高分位抬起来 —— 只有 8% 左右的方向会冒出水面 */
        var n2 = fbm(d, 3.1, sd + 733, 3);
        /* 阈值 0.62：fbm 的分布集中在 0.5 附近，0.70 只会冒出几个"小土包"
           （实测 400 个方向最高只有 0.72 = 19m）—— 改成 0.62 + 幂 1.2 才有"岛链" */
        var isl = Math.max(0, n2 - 0.62);
        var e = -0.66 + base * 0.92 + Math.pow(isl, 1.2) * 26;
        /* 极地冰盖：给"水世界"一点轮廓（不然全是水看不出球） */
        if (Math.abs(d[1]) > 0.86) e += (Math.abs(d[1]) - 0.86) * 6;
        return Math.max(-0.6, e);
      }
    },

    /* ---- 荒漠岩球：无水、无草木，脊状高地 ---- */
    barren: {
      id: 'barren', name: '荒漠岩球', icon: '🏜',
      water: false, life: false, glow: 0, islands: false,
      tint: [1.26, 0.96, 0.70],
      floor: 45,                       /* 岩脊高差大，兜底要高一点才不"爬坡" */
      note: '没有水也没有植被；只有岩脊与风蚀沟，昼夜温差极大',
      elev: function (d, ctx) {
        var sd = ctx.seed;
        var r = 1 - Math.abs(2 * fbm(d, 1.9, sd + 211, 4) - 1);
        var dune = fbm(d, 7.0, sd + 557, 2);
        var e = 0.10 + r * r * 2.6 + (dune - 0.5) * 0.30;
        return Math.max(0.02, e);
      }
    },

    /* ---- 红巨星残骸：地壳裂开、岩浆自发光 ---- */
    star: {
      id: 'star', name: '红巨星残骸', icon: '☀',
      water: false, life: false, glow: 0.85, islands: false,
      tint: [1.62, 0.66, 0.36],
      floor: 50,                       /* 岩浆壳裂谷深，贴太近读不出"壳" */
      note: '冷却中的红巨星：地表是裂开的岩浆壳，夜面自己发暗红的光',
      elev: function (d, ctx) {
        var sd = ctx.seed;
        /* 裂缝：正弦条纹 + 噪声扰动 → 成片的"板"与"沟" */
        var warp = fbm(d, 2.4, sd + 61, 3) - 0.5;
        var seam = Math.abs(Math.sin((d[0] * 3.1 + d[1] * 2.3 + d[2] * 1.7 + warp * 4.0) * 2.2));
        var plate = 1 - Math.pow(1 - seam, 0.55);          /* 0 沟 → 1 板 */
        var e = 0.22 + plate * 1.9 + (fbm(d, 8.0, sd + 907, 2) - 0.5) * 0.22;
        return Math.max(0.04, e);
      }
    },

    /* ---- 悬浮群岛：成片的"台地"，中间是深沟；地表上方另有空岛 ---- */
    float: {
      id: 'float', name: '悬浮群岛', icon: '🪨',
      water: false, life: true, glow: 0.10, islands: true,
      tint: [0.88, 1.02, 1.16],
      floor: 55,                       /* 台地之间是深沟：下限低了等于在沟里穿行 */
      note: '重力异常：地面碎成一块块台地，头顶还浮着一层空岛',
      elev: function (d, ctx) {
        var sd = ctx.seed;
        var n = fbm(d, 1.7, sd + 313, 4);
        /* 量化成六级台地：台阶感来自 floor（round 会把 0.2 抬到 0.25，最低一级永远不出现） */
        var q = Math.floor(n * 6) / 6;
        var e = 0.14 + q * 2.4 + (fbm(d, 9.0, sd + 1201, 2) - 0.5) * 0.18;
        /* 台地之间是**深沟**：低分位按比例往下挖（不是只挖一档 —— 那样只有一条沟） */
        if (q < 0.50) e -= (0.50 - q) * 2.6;
        return Math.max(0.02, e);
      }
    }
  };
  /* 新星球按这个顺序轮换表面类型（老家固定 terran） */
  S.ORDER = ['terran', 'ocean', 'barren', 'star', 'float'];
  S.DEFAULT = 'terran';

  S.normalize = function (id) {
    id = String(id == null ? '' : id);
    return S.KINDS[id] ? id : S.DEFAULT;
  };
  /* 从"星球 / params / SP.PLANET"里取表面类型 —— 一个入口，三种入参都认 */
  S.kindOf = function (x) {
    if (x && typeof x === 'object') {
      if (x.surface) return S.normalize(x.surface);
      if (x.params && x.params.surface) return S.normalize(x.params.surface);
      if (x.kind && S.KINDS[x.kind]) return S.normalize(x.kind);
      return S.DEFAULT;
    }
    return S.normalize(x);
  };
  S.of = function (x) { return S.KINDS[S.kindOf(x)]; };
  /* 某颗球面对象的表面（默认 = **被渲染的那颗**：mapSphere）
     ⚠️ 这个区分是必须的：本项目有**两个球面实例**（逻辑 `GAME.sphere` /
     地图 `GAME.mapSphere`）。渲染读的永远后者 —— 只读 GAME.sphere 会出现
     "地表说是荒漠、格子还是上一颗星球的海"（v158.76 实测踩到）。 */
  S.ofPlanet = function (P) { return S.of(P && P.surface); };
  S.current = function (sp) {
    var o = sp || GAME.mapSphere || GAME.sphere || null;
    return S.ofPlanet(o && o.PLANET);
  };
  S.currentKind = function () { return S.current().id; };

  /* ============================================================
   * v158.79 禁飞区（老板「为每个星球设置禁飞区，就是飞行高度有下限」）
   * ------------------------------------------------------------
   * 每颗星球一个**最低巡航离地高度**（米，经验值）。语义：
   *   · 巡航态（phase=cruise）离地低于它 → 平滑抬升到它；
   *   · 巡航态**只升不降** → 航线不被山坡带得上上下下；
   *   · 起飞 / 降落 / 进入地表**完全不受限**（老板「不影响降落的下限」）。
   * 优先级：星球参数 `PLANET.flyFloor` > 表面默认 `kind.floor` > 0（关闭）。
   * 0 或负数 = 这颗球没有禁飞区（探针/关卡可用）。
   * ============================================================ */
  S.floorOf = function (sp) {
    var o = sp || GAME.mapSphere || GAME.sphere || null;
    var P = (o && o.PLANET) || {};
    if (P.flyFloor != null && isFinite(P.flyFloor)) return +P.flyFloor;
    /* ============================================================
     * v158.83（自检补漏 · 死法「同一个量有两套来源」）
     * ------------------------------------------------------------
     * 全仓有**两个"星球"对象**：
     *   · `GAME.mapSphere.PLANET` —— 内核当前参数（sphere.setPlanet 灌进去的副本）
     *   · `GAME.state.planets[i]` —— 存档里的星球记录（UI/存档读这个）
     * 上一版只认前者。后果：玩家或关卡想给某颗星单独设禁飞区，改的自然是
     *   `planets[i].flyFloor` —— **改了不生效，还不报错**（比报错更坏）。
     * 现在两个都认，优先级写死：内核 PLANET > 存档星球记录 > 表面默认。
     * 谁要加第三个覆盖源，必须回到这里排队 —— 不许在别处再读一份。
     * ============================================================ */
    try {
      var pl = GAME.mapPlanetOf ? GAME.mapPlanetOf() : null;
      if (pl && pl.flyFloor != null && isFinite(pl.flyFloor)) return +pl.flyFloor;
    } catch (eFP) { }
    var k = S.ofPlanet(P);
    return (k && isFinite(k.floor)) ? +k.floor : 0;
  };

  /* 地面高程：只有非类地会真的算；类地返回 null 让调用方走原公式 */
  S.elev = function (d, ctx) {
    var k = S.of(ctx && ctx.surface);
    if (!k || k.id === 'terran' || typeof k.elev !== 'function') return null;
    return k.elev(d, ctx || {});
  };

  /* 一种"给玩家看"的摘要（星球生成面板 / 体检报告共用） */
  S.lineOf = function (id) {
    var k = S.of(id);
    return k.icon + ' ' + k.name + ' —— ' + k.note
      + '（水：' + (k.water ? '有' : '无') + ' · 植被：' + (k.life ? '有' : '无') + '）';
  };
  /* 生成新星球时轮换一面（按 id 递增，确定性） */
  S.pickFor = function (id) {
    var n = Math.max(1, id | 0);
    if (n === 1) return S.DEFAULT;                     /* 老家永远是类地 */
    return S.ORDER[(n - 1) % S.ORDER.length];
  };
  /* 唯一写入口：把某颗星球的表面类型改掉（改完要 weight：重建球面由调用方负责） */
  S.setKind = function (planet, kind) {
    if (!planet || typeof planet !== 'object') return { ok: false, msg: '没有星球' };
    var id = S.normalize(kind);
    planet.params = planet.params || {};
    planet.params.surface = id;
    planet.surface = id;
    return { ok: true, kind: id, planet: planet };
  };
})();
