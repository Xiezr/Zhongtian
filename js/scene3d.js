/* ============================================================
 * scene3d.js —— 旧 2.5D 城内场景已退役（2026-12-06）
 * ------------------------------------------------------------
 * 老板：「删掉旧 scene3d，走新 3D」。旧 renderer / 场景剧本 / 正交预览
 * 全部删除；这里只留一个**只读兼容壳**，让仍在使用纯数据的老调用方
 * （district / npc / 存档探针）不炸，并明确把玩法指回地图实体 3D。
 * 新的城市几何/行人计划唯一来源：js/cityplan.js。
 * ============================================================ */
import './core.js';
import './cityplan.js';
(function () {
  'use strict';
  var G = window.GAME = window.GAME || {};
  var S = G.scene3d = {};
  S.enabled = false;
  S.cityPlan = function (c) { return G.cityPlan ? G.cityPlan(c) : null; };
  S._npcPlan = function (plan, seed, opts) { return G.cityNpcPlan ? G.cityNpcPlan(plan, seed, opts) : []; };
  S._phaseOf = function (h) { return G.cityPhaseOf ? G.cityPhaseOf(h) : 'day'; };
  S.cityGeo = G.cityGeo || { T: 3, bw: 1.4, walk: 1.6, r: 0.3, pad: 2.2 };
  S.list = function () { return []; };
  S.isOpen = function () { return false; };
  S.dayNow = function () { return 1; };
  S.isDone = function () { return false; };
  S.markDone = function () { return false; };
  S.phase = function () { return G.cityPhaseOf ? G.cityPhaseOf((((G.state || {}).world || {}).elapsed || 0) % 86400 / 3600) : 'day'; };
  S._cityNpcs = function () { return []; };
  S.current = function () { return null; };
  /* 2026-12-07：旧城内 3D 退出（openCity）随 T6.4 清理，唯一入口 = district-enter。 */
  S.openBuildPreview = function () { return { ok: false, msg: '旧 3D 预览已退役' }; };
  S.play = function () { return { ok: false, why: 'removed', msg: '旧场景已退役，改用 2D 结算' }; };
  S.close = function () { return false; };
})();
