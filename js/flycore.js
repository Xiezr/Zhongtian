/* ============================================================
 * js/flycore.js —— 飞行控制核心（唯一控制模型）
 * ------------------------------------------------------------
 * 2026-12-06：老板要求「不是补丁，是一套完整、成熟、可操纵的方案」。
 * 本模块是**纯逻辑**：不碰 THREE、不碰场景；方向用数组，状态是普通对象。
 * map3d 只负责把输入喂进来、把返回的 pos/head/up 交给 _commitFlight。
 *
 * 模型（街机为主，用户锁定）：
 *   · 速度 = 标量，沿机头；Q/E 纯加/减速，松手保速（太空无阻力，大气微阻）。
 *   · A/D 转航向（绕 up），带视觉横滚；W/S 俯仰（绕 right），松杆自动回水平。
 *   · 上限：大气 80 / 太空 160；跃迁 160×100，只在「有确认目的地」时允许。
 *   · 程序（起降）、召回、自动走近仍是脚本轨迹，由 map3d 的意图分支执行；
 *     手动巡航、goto 导航、warp 由本核心统一驱动。
 * ============================================================ */
(function () {
  if (typeof GAME === 'undefined') return;
  var FC = GAME.flycore = {};

  var PI = Math.PI;
  FC.CFG = {
    vAtmo: 80, vSpace: 160, warpMul: 100,
    accelAtmo: 30, accelSpace: 60,
    brakeAtmo: 36, brakeSpace: 72,
    dragAir: 0.05, dragSpace: 0,
    yawRate: 1.1, yawAccel: 4.0, yawDecay: 6.0,
    pitchRate: 0.9, pitchAccel: 3.5,
    levelDelay: 0.15, levelRate: 1.1,
    maxPitch: 80 * PI / 180,
    floorClear: 10,        /* 近地最低离地 10m（用户锁定） */
    spaceModeAgl: 50,      /* 离地 >50m 进入太空飞行模式（直飞、无环绕） */
    bankK: 0.5, bankMax: 0.55,
    warpSpeed: 160 * 100
  };

  /* ---------- 数组向量工具（无 THREE） ---------- */
  function _n(v) { var l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  function _dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function _cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function _add(a, b, k) { k = k == null ? 1 : k; return [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]; }
  function _len(a) { return Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]); }
  function _rot(v, axis, ang) {
    /* Rodrigues：v 绕单位轴 axis 转 ang */
    var c = Math.cos(ang), s = Math.sin(ang), k = _dot(axis, v), cr = _cross(axis, v);
    return [
      v[0] * c + cr[0] * s + axis[0] * k * (1 - c),
      v[1] * c + cr[1] * s + axis[1] * k * (1 - c),
      v[2] * c + cr[2] * s + axis[2] * k * (1 - c)
    ];
  }
  function _axisAngle(a, b) {
    var d = Math.max(-1, Math.min(1, _dot(_n(a), _n(b))));
    return Math.acos(d);
  }
  function _ramp(cur, want, acc, dec, dt) {
    var step = (Math.abs(want) < 1e-4 ? dec : acc) * dt;
    if (cur < want) return Math.min(want, cur + step);
    if (cur > want) return Math.max(want, cur - step);
    return cur;
  }
  FC._v = { n: _n, dot: _dot, cross: _cross, add: _add, len: _len, rot: _rot };

  /* ---------- 状态 ---------- */
  FC.create = function () {
    return {
      phase: 'dock', phaseT: 0, active: false,
      pos: null, head: null, up: null, vel: null, vvec: null, vdir: null,
      v: 0, vt: 0, warp: 0, zone: 'ground', agl: 0, floor: 0, holdR: null,
      yawRate: 0, pitchRate: 0, bank: 0, pitch: 0, levelT: 0,
      intent: { kind: 'none', t0: 0, target: null },
      goto: null, navTarget: null, gotoDist: null, etaSec: null,
      events: [], lastEvent: null,
      /* 兼容旧读取（相机/探针） */
      camTail: null, floorR: 0, sink: 0, turnRate: 0, altRate: 0, lowOn: 0,
      pitchAbs: null, pitchMan: 0, aim: null, aimPitch: null, parkWant: null
    };
  };

  /* ---------- 意图 / 事件 ---------- */
  FC.setIntent = function (f, kind, target) {
    if (!f) return null;
    f.intent = { kind: kind || 'none', t0: Date.now(), target: target || null };
    if (kind === 'goto' && target) { f.navTarget = target; f.goto = target.dir ? [target.dir[0], target.dir[1], target.dir[2]] : null; }
    if (kind === 'none') { f.navTarget = null; f.goto = null; f.gotoDist = null; f.etaSec = null; }
    return f.intent;
  };
  FC.can = function (f, ev) {
    if (!f) return { ok: false, reason: 'no-ship' };
    if (ev === 'board') return { ok: f.phase === 'dock' || f.phase === 'landed', reason: f.phase };
    if (ev === 'exit') return { ok: f.phase === 'boarded' || f.phase === 'landed', reason: f.phase };
    if (ev === 'launch') return { ok: f.phase === 'boarded' || f.phase === 'landed', reason: f.phase };
    if (ev === 'land') return { ok: f.phase === 'cruise', reason: f.phase };
    if (ev === 'goto') return { ok: f.phase === 'cruise', reason: f.phase };
    return { ok: false, reason: 'unknown' };
  };

  /* ---------- 环境（map3d 提供） ---------- */
  /* env = { R, atmTop, groundAt(dir)->米, floorR, sunCenter, spaceR, clamp(pos) } */
  function _groundAt(env, d) {
    try { return env && env.groundAt ? (+env.groundAt(d) || 0) : 0; } catch (e) { return 0; }
  }
  function _zoneOf(f, env) {
    var L = _len(f.pos);
    var d = L > 1e-6 ? [f.pos[0] / L, f.pos[1] / L, f.pos[2] / L] : [0, 1, 0];
    var gh = _groundAt(env, d);
    f.agl = Math.max(0, L - (env.R || 300) - gh);
    var _top = Math.min((env.atmTop != null ? env.atmTop : 231), (FC.CFG.spaceModeAgl || 1e9));
    f.zone = f.agl > _top ? 'space' : 'ground';
    f.floorR = (env.R || 300) + gh + (FC.CFG.floorClear || 10);
    return f.zone;
  }
  function _capOf(f) {
    var C = FC.CFG;
    if (f.warp) return C.warpSpeed;
    return f.zone === 'space' ? C.vSpace : C.vAtmo;
  }

  /* 到达判定：水平半径 + 高度带（唯一口径） */
  FC.remainOf = function (f, target) {
    if (!f || !f.pos || !target || !target.pos3D) return null;
    var L = _len(f.pos) || 1;
    var u = [f.pos[0] / L, f.pos[1] / L, f.pos[2] / L];
    var td = target.pos3D ? _n(target.pos3D) : target.dir;
    var horiz = Math.acos(Math.max(-1, Math.min(1, _dot(u, _n(td))))) * (f._R || target._R || 300);
    var tR = _len(target.pos3D);
    var dy = L - tR;
    return { dist3: Math.sqrt(horiz * horiz + dy * dy), horiz: horiz, dy: dy };
  };

  /* ---------- 主步进（仅 cruise；起降/召回/走近仍由 map3d 脚本轨迹处理） ---------- */
  FC.step = function (f, input, env, dt) {
    if (!f || !f.pos || !f.head) return { events: [] };
    dt = Math.max(0.001, Math.min(0.1, +dt || 0.016));
    f.events = [];
    if (f.phase !== 'cruise' || !f.active) { f.v = 0; f.vt = 0; return { events: [] }; }
    var C = FC.CFG;
    var inp = input || { thr: 0, yaw: 0, pitch: 0, any: false };

    f._R = env.R || f._R || 300;
    _zoneOf(f, env);
    /* 手动姿态输入取消导航（立即接管；Q/E 油门保留给跃迁） */
    if ((inp.yaw || inp.pitch) && (f.intent.kind === 'goto' || f.intent.kind === 'warp')) {
      FC.setIntent(f, 'none');
      f.events.push({ kind: 'gotoCancel' });
    }

    /* ---- 速度：Q/E 纯加减速，松手保速 ---- */
    var cap = _capOf(f);
    if (inp.thr > 0) f.vt = Math.min(cap, f.vt + (f.zone === 'space' ? C.accelSpace : C.accelAtmo) * dt);
    else if (inp.thr < 0) f.vt = Math.max(0, f.vt - (f.zone === 'space' ? C.brakeSpace : C.brakeAtmo) * dt);
    else if (f.zone !== 'space') f.vt = Math.max(0, f.vt - f.vt * C.dragAir * dt);
    f.vt = Math.min(cap, f.vt);
    if (f.warp) f.vt = cap;
    var acc = f.zone === 'space' ? C.accelSpace : C.accelAtmo;
    f.v = _ramp(f.v, f.vt, acc, f.zone === 'space' ? C.brakeSpace : C.brakeAtmo, dt);
    if (f.warp && f.v < cap) f.v = cap;      /* 跃迁是确定目的地后的直达速度 */
    /* 区域切换（太空→大气）时不要瞬降：按刹车减到新上限 */
    if (f.v > cap && !f.warp) f.v = Math.max(cap, f.v - (f.zone === 'space' ? C.brakeSpace : C.brakeAtmo) * dt);
    if (f.v > cap - 0.5 && !f._capWas) { f.events.push({ kind: 'capHit', cap: cap }); }
    f._capWas = f.v > cap - 0.5;

    /* ---- 姿态：yaw（绕 up）/ pitch（绕 right） ---- */
    var rad = _n(f.pos);
    var up = f.up ? _n(f.up) : rad;
    /* up 始终贴近径向（不做翻滚），head 与之正交 */
    up = _n(_add(rad, f.head, -_dot(rad, f.head)));
    if (_len(up) < 1e-6) up = rad;
    f.up = up;
    var right = _n(_cross(f.head, up));
    if (_len(right) < 1e-6) right = _n(_cross(f.head, rad));

    /* goto 导航：先转向目标水平方向，再按高度带收敛 */
    if (f.intent.kind === 'goto' && f.navTarget) {
      var t = f.navTarget;
      var want = t.dir ? _n(t.dir) : _n(t.pos3D || f.head);
      want = _n(_add(want, rad, -_dot(want, rad)));
      if (_len(want) > 1e-6) {
        var ang = _axisAngle(f.head, want);
        if (ang > 1e-4) {
          var ny = Math.min(C.yawRate, ang / Math.max(1e-3, dt) * 0.5);
          f.head = _n(_rot(f.head, up, Math.sign(_dot(_cross(f.head, want), up)) * ny * dt));
        }
      }
      var rem = FC.remainOf(f, t);
      if (rem) {
        f.gotoDist = rem.dist3; f.etaSec = rem.dist3 / Math.max(1, f.v);
        /* 高度收敛：只在接近目标时下降/爬升；远距离保持当前高度（否则
           warp 会在半路掉出太空带，且远程导航一路贴地）。 */
        var band = t.altBand || 15, dy = rem.dy;
        var _nearH = rem.horiz < Math.max(150, (t.radius || 30) * 5);
        if (_nearH && Math.abs(dy) > band * 0.6) {
          /* dy>0 = 机体在目标上方 → 低头下降；dy<0 → 抬头爬升 */
          var pAng = Math.min(C.pitchRate, Math.abs(dy) / Math.max(1, f.v) * 0.5);
          var pDir = (dy > 0) ? -1 : 1;
          f.head = _n(_rot(f.head, right, pDir * pAng * dt));
          f.pitchRate = pDir * pAng;
        } else if (!_nearH) {
          /* 远段：自动回平，保持高度 */
          var _tanG = _n(_add(f.head, rad, -_dot(f.head, rad)));
          if (_len(_tanG) > 1e-6) {
            var _lg = _axisAngle(f.head, _tanG);
            if (_lg > 1e-5) f.head = _n(_rot(f.head, _cross(f.head, _tanG), Math.min(_lg, C.levelRate * dt)));
          }
        }
        if (rem.horiz <= (t.radius || 30) && Math.abs(dy) <= band) {
          var nm = t.name || '目标';
          FC.setIntent(f, 'none');
          f.events.push({ kind: 'arrived', name: nm });
        }
      }
      /* 跃迁：有目的地 + 已在太空 + 油门在推 + 接近当前上限 + 还在远段。
         进入 1.2km 内自动退出跃迁并把速度收回 160（防止一帧跨过目标）。 */
      var _canWarp = rem && f.zone === 'space' && inp.thr > 0
        && f.v >= _capNoWarp(f) - 0.5 && rem.horiz > 1500;
      if (_canWarp) {
        if (!f.warp) f.events.push({ kind: 'warpOn' });
        f.warp = 1;
      } else if (f.warp) {
        f.warp = 0; f.events.push({ kind: 'warpOff' });
        f.v = Math.min(f.v, _capNoWarp(f)); f.vt = f.v;
      }
    } else {
      if (f.warp) { f.warp = 0; f.events.push({ kind: 'warpOff' }); }
      /* 手动 yaw/pitch */
      var yawWant = (inp.yaw || 0) * C.yawRate;
      f.yawRate = _ramp(f.yawRate, yawWant, C.yawAccel, C.yawDecay, dt);
      /* A=+1 是左转：面向 +z 时左 = +x（屏幕左），故用正角速度 */
      if (Math.abs(f.yawRate) > 1e-5) f.head = _n(_rot(f.head, up, f.yawRate * dt));
      var pWant = (inp.pitch || 0) * C.pitchRate;
      f.pitchRate = _ramp(f.pitchRate, pWant, C.pitchAccel, C.pitchAccel, dt);
      if (Math.abs(f.pitchRate) > 1e-5) f.head = _n(_rot(f.head, right, f.pitchRate * dt));
      /* 松杆自动回水平（俯仰回切平面；延迟 0.15s） */
      var pitchNow = Math.asin(Math.max(-1, Math.min(1, _dot(f.head, rad))));
      f.pitch = pitchNow;
      if (!(inp.pitch || 0)) {
        f.levelT += dt;
        if (f.levelT > C.levelDelay) {
          var tan = _n(_add(f.head, rad, -_dot(f.head, rad)));
          if (_len(tan) > 1e-6) {
            var la = _axisAngle(f.head, tan);
            var ls = Math.min(la, C.levelRate * dt);
            if (la > 1e-5) f.head = _n(_rot(f.head, _n(_cross(f.head, tan)), ls));
          }
        }
      } else f.levelT = 0;
      /* 俯仰夹 ±80°：超出则拉回 */
      pitchNow = Math.asin(Math.max(-1, Math.min(1, _dot(f.head, rad))));
      if (pitchNow > C.maxPitch) {
        f.head = _n(_rot(f.head, right, -(pitchNow - C.maxPitch)));
      } else if (pitchNow < -C.maxPitch) {
        f.head = _n(_rot(f.head, right, (-C.maxPitch - pitchNow)));
      }
      f.bank = Math.max(-C.bankMax, Math.min(C.bankMax, f.yawRate * C.bankK));
    }
    f.head = _n(f.head);
    up = _n(_add(rad, f.head, -_dot(rad, f.head)));
    if (_len(up) < 1e-6) up = rad;
    f.up = up;
    f.pitch = Math.asin(Math.max(-1, Math.min(1, _dot(f.head, rad))));

    /* ---- 位置：速度沿机头 ---- */
    var step = f.v * dt;
    f.pos = _add(f.pos, f.head, step);
    /* 地形下限 */
    var L2 = _len(f.pos);
    var d2 = L2 > 1e-6 ? [f.pos[0] / L2, f.pos[1] / L2, f.pos[2] / L2] : [0, 1, 0];
    var minR = (env.R || 300) + _groundAt(env, d2) + (C.floorClear || 10);
    if (env.floorR) minR = Math.max(minR, env.floorR);
    if (L2 < minR) {
      f.pos = [d2[0] * minR, d2[1] * minR, d2[2] * minR];
      f.events.push({ kind: 'floor', minR: minR });
    }
    if (env.clamp) { try { var c = env.clamp(f.pos); if (c) f.pos = c; } catch (e) { } }
    _zoneOf(f, env);
    f.vel = [f.head[0] * f.v, f.head[1] * f.v, f.head[2] * f.v];
    f.vvec = f.vel; f.vdir = f.head;
    return { events: f.events };
  };

  function _capNoWarp(f) { return f.zone === 'space' ? FC.CFG.vSpace : FC.CFG.vAtmo; }

  /* ---------- 快照（HUD 唯一真值） ---------- */
  FC.snapshot = function (f) {
    if (!f) return null;
    var rem = f.navTarget ? FC.remainOf(f, f.navTarget) : null;
    return {
      phase: f.phase, active: !!f.active, intent: f.intent && f.intent.kind || 'none',
      v: +(f.v || 0).toFixed(1), vTarget: +(f.vt || 0).toFixed(1), cap: +_capOf(f).toFixed(0),
      zone: f.zone || 'ground', agl: +(f.agl || 0).toFixed(1), floor: f.floorR || 0,
      warp: !!f.warp, bank: +(f.bank || 0).toFixed(3), pitch: +(f.pitch || 0).toFixed(3),
      remain: rem ? { dist3: +rem.dist3.toFixed(1), horiz: +rem.horiz.toFixed(1), dy: +rem.dy.toFixed(1) } : null,
      locked: f.phase === 'boarded' || f.phase === 'takeoff' || f.phase === 'landing' || f.phase === 'landed'
    };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = FC;
})();
