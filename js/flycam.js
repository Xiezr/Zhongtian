/* ============================================================
 * js/flycam.js —— 相机策略（不是相机几何）
 * ------------------------------------------------------------
 * 2026-12-06：老板要求「相机回正」有明确口径。几何仍由 map3d 的
 *   placeCamera 求解（它已经能正确摆出机尾/地表机位），这里只定义：
 *   · 右键拖动松手 → 1s 后回正；
 *   · 开始移动/加速（飞行轴第一帧）→ 立即回正；
 *   · 拖动中、起降程序、街区 → 绝不回正。
 * map3d 只在 flight cruise 分支调用这几个判定，不反向写相机。
 * ============================================================ */
(function () {
  if (typeof GAME === 'undefined') return;
  var C = GAME.flycam = {};

  C.CFG = { recenterDelay: 1000, recenterTime: 1500 };

  /* 右键拖动松手时调用：记录时间戳（不直接回正） */
  C.onDragRelease = function (f, now) {
    if (!f) return;
    f._camReleaseAt = (now || Date.now());
  };
  /* 飞行轴第一帧调用：标记"用户刚有输入" */
  C.onActivity = function (f, now) {
    if (!f) return;
    f._camActivityAt = (now || Date.now());
  };
  /* 当前是否应该回正：只对飞行巡航、且不在拖动/程序/街区时成立 */
  C.shouldRecenter = function (f, opts, now) {
    if (!f || !opts) return false;
    now = now || Date.now();
    if (f.phase !== 'cruise' || !f.active) return false;
    if (opts.dragging || opts.program || opts.district) return false;
    if (opts.free === false) return false;              /* 已在默认位 */
    if (f._camActivityAt && now - f._camActivityAt < 60) return true;   /* 开始移动/加速：立即 */
    if (f._camReleaseAt && now - f._camReleaseAt >= C.CFG.recenterDelay) return true;
    return false;
  };
  C.clearActivity = function (f) {
    if (!f) return;
    f._camActivityAt = 0; f._camReleaseAt = 0;
  };

  /* 每个相机状态的默认位语义（给 HUD/调试与后续求解用；不直接写相机） */
  C.defaultPose = function (mode) {
    var P = {
      orbit:   { kind: 'orbit', look: 'planet-center' },
      build:   { kind: 'orbit', look: 'planet-center', pitch: 'build-42' },
      surface: { kind: 'surface', look: 'player', behind: true, dist: 'SURF_CAM_DIST', el: 'SURF_CAM_EL' },
      inspect: { kind: 'surface', look: 'ship', behind: true, dist: 'SURF_INSPECT_DIST' },
      flight:  { kind: 'flight', look: 'ship', behind: true, tail: true, screenY: 0.75 },
      program: { kind: 'flight', look: 'ship', behind: true, locked: true },
      district:{ kind: 'district' }
    };
    return P[mode] || P.orbit;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = C;
})();
