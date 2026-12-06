/* ============================================================
 * main.js  启动入口、事件委托、动作分发、游戏主循环（真实数值版）
 * ============================================================ */
/* v91.61 地基第 1 期：main.js 是**唯一入口** —— 下列 import 的先后即**执行顺序**
   （esbuild 按 DFS 发现顺序执行；本列表与旧 index.html 的 18 个 <script> 顺序逐条一致）。
   改顺序 = 改行为；非必要勿动。 */
import './core.js';
import './registry.js';  /* v100：模块注册表（必须最先 import —— 各模块末尾会自注册） */
import './data.js';
import './state.js';
import './systems.js';
import './items.js';
import './generals.js';   /* v91.65：英雄名册/状态归属 */
import './cities.js';     /* v91.66：城市只读出口 */
import './ship.js';       /* v91.71：空间站/战舰 */
import './colony.js';     /* v145：星际投送 / 殖民（E 期 · 母舰把人送到新星球） */
import './fleet.js';      /* v146：舰队战 / 深空远征（F 期） */
import './domain.js';
import './map.js';
import './sphere.js';
import './risk.js';     /* v101：危险梯度（A5）—— 越往迷雾深处走，伤得越重 */
import './years.js';    /* v101：年景面板（B5）—— 今年是什么年，影响了什么 */
import './fog.js';      /* v92：探明度（迷雾）—— 依赖 sphere 的六边邻接做半径点亮 */
import './memorial.js'; /* v92：阵亡名录 —— 只记事，不记账 */
import './camp.js';     /* v92.4：幸存者营地 —— 探索的回报，招人 or 抢物资 */
import './renown.js';   /* v93.1：名声 —— 世界怎么看你 */
import './village.js';  /* v93.2：村社 —— 废土上还有别人在活 */
import './convoy.js';   /* v93.3：拓荒队 —— 用这一代人，换下一代人能活 */
import './growth.js';   /* v93.5：城会自己长，也会自己朽 */
import './ruin.js';     /* v92.7：旧世界遗迹 —— 一处只能翻一次，两种翻法互斥 */
import './faction.js';  /* v92.5：四个军阀 —— 世界在动（态势层）*/
import './rival.js';    /* v94.1：竞争者 —— 你不是唯一在重建的人 */
import './land.js';     /* v94.1：领土连通 —— 只有连成一片的才算你的 */
import './taint.js';    /* v94.1：污染 —— 强是要付账的 */
import './climate.js';  /* v94.1：温度线 —— 生存三命的第三条 */
import './surge.js';    /* v94.1：辐射云收缩 —— 扩张的时间压力 */
import './relic.js';    /* v94.1：废墟残页 —— 科技是挖出来的，只有三个位置 */
/* v95：可玩性优先的一批（效果统一从「战果层」goals 落地，不改 simulate） */
import './goals.js';     /* 作战目标：带多少兵决定你怎么打（C2） */
import './veteran.js';   /* 老兵与伤兵：第一次真正的不可逆 */
import './setskill.js';  /* 凑齐套装 → 解锁一个能按的指令 */
import './deck.js';      /* 指令牌：8 选 5 的构筑 */
import './bond.js';      /* 带错人要付代价（可预见的编成代价） */
import './tower.js';     /* 守城工事 + 破墙（两阶段攻城的实质） */
import './wonderwar.js'; /* 奇观归属：全图唯一的争夺点 */
import './delve.js';     /* 地下远征：逐层，撤不撤每层都要重新决定 */
import './unrest.js';    /* 民怨攒到头，城会自己反 */
import './expose.js';    /* 你点亮一格，别人也就看见你了 */
import './trooplv.js';   /* v96：兵员等级 —— 一级斥候、二级斥候（进战斗 + 任务门槛） */
import './idle.js';      /* v97：惰性 —— 「在配给表上活了三代」（设定灵魂的游戏化） */
import './ending.js';    /* v98：终局 —— 接进去，还是关灯（一次性全局选择） */
import './muster.js';    /* v99：兵源 —— 人从哪来（流民/战后/远征） */
import './founding.js';  /* v103：开城 —— 棚户挤不下时，带他们去开一座城 */
/* ⛔ v157.85：`import './prologue.js'` 随前传整段退役删除（文件已删）。 */
import './market.js';    /* v117：集市与行情 —— 每月三次开市，寒潮月粮贵 */
import './events.js';    /* v121：路上遇到的事 —— 每月一件，两三条路，代价全摊开 */
import './placement.js'; /* v92.240k：地块放置物引擎（一格一件 · 程序化几何 · 组件接口预留） */
import './belt.js';      /* v92.241：陨石带 / 轨道系（确定性生成 · 星际采矿的数据源） */
import './planetgen.js'; /* v92.241：星球生成流水线（L0 骨架 → L8 轨道系，顺序即规范） */
import './gltf.js';
import './map3d.js';
import './scene3d.js';   /* v140：2.5D 场景运行时（走进去、动手、结算） */
import './duel.js';        /* v144.1：斗将竞技场内核（血=体力 · 伤害=攻防 · 每合双方各出手一次） */
import './battle.js';
import './battlelog.js';   /* v142.3：战斗回合推进的转移表白名单 + 操作日志（观测层） */
import './strategy.js';   /* v91.77：回合战斗策略层（独立模块，只出指令） */
import './tactic.js';
import './icons.js';
import './gicons.js';
import './bitmaps.js';
import './portraits.js';
import './story.js';
import './ui.js';
import './agenda.js';   /* v157.70：行动台（5 个轻量决策玩法 · 自注册到 GAME.reg / 包装 renderView） */
(function () {
  var GAME = window.GAME = window.GAME || {};
  var ui = GAME.ui;
  /* 本文件内的局部变量不与他人共享：用到就得自己声明。
     曾因缺 DATA/U 而在「背包点击物品」「自动存档」「侦查拾宝」等路径抛
     ReferenceError（被随机分支掩盖，长期未被发现）。 */
  var DATA = GAME.DATA, U = GAME.utils;
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  /* --------- 动作分发 --------- */
  GAME.action = function (name, el) {
    switch (name) {
      case 'avatar-prev': ui.avatarShift(-1); break;
      case 'avatar-next': ui.avatarShift(1); break;
      case 'gender-set': ui.setGender(el.dataset.gender); break;
      case 'create-start': ui.doCreate(); break;
      case 'create-continue': ui.doContinue(); break;

      /* v70（老板需求 3/4）：城市坐标 —— 一键随机 / 坐标切换 */
      /* v144.4：带 data-city 时迁**那座城**（辐射云面板的「迁出云外」），否则当前城。 */
      case 'city-move-ask': ui.openCityMoveAsk(el.dataset.city ? GAME.cityById(el.dataset.city) : null); break;
      case 'open-bldg-list': ui.openBuildingList(); break;
      case 'city-move-do': GAME.doCityMove(); break;
      case 'city-random': GAME.doRandomCityMove(); break;
      case 'view': ui.setView(el.dataset.view); break;
      case 'page': ui.setPage(el.dataset.key, Number(el.dataset.n)); break;
      /* v20：弹窗内翻页 —— 重绘**弹窗**而非中央视图 */
      case 'mpage': ui.setModalPage(el.dataset.key, Number(el.dataset.n)); break;
      case 'city-3d': {
        /* 2026-12-05（老板）：入口已退役 —— 城内独立 scene3d 3D 不再从 UI 触发，
           全面采用地图实体 3D。case 保留兼容探针/回退调用，删 UI 不删出口。 */
        /* v140：城内 3D 俯瞰（读同一份 city 数据，不改任何字段） */
        var _r3d = (GAME.scene3d && GAME.scene3d.openCity) ? GAME.scene3d.openCity() : null;
        if (!_r3d || !_r3d.ok) toast((_r3d && _r3d.msg) || '打不开 3D 视图');
        break;
      }
      case 'city-enter-3d': {
        /* 2026-12-05（老板）：旧 scene3d 城内 3D 入口已退役（UI 不再给按钮）；
           地图实体 3D 走 `district-enter`。case 保留兼容旧探针/回退。 */
        /* v142：地图 → 城市面板 → **直接落到 3D 街区**。
           为什么不复用 city-enter 再让玩家点右下角：那是两步，而且第二步在
           2D 棋盘右下角，第一次玩根本看不见。这里仍是"进入城市"那条路
           （setCity → setView('city') → refreshAll），只是最后多开一层 3D。 */
        var c3id = el.dataset.city, c3 = GAME.cityById(c3id);
        if (!c3) { ui.toast('城市不存在'); break; }
        ui._swPlanetId = null;
        ui.closeAllModals();
        ui.setCity(c3id);
        /* 视图重绘出问题（比如某个面板拿不到数据）不该让"进城"整个失败 ——
           v142 实测过一次：2D 城市页抛错，玩家看到的就是"点了没反应"。 */
        try { ui.setView('city'); } catch (e) { /* 3D 仍然要开 */ }
        try { GAME.refreshAll(); } catch (e) { /* 同上 */ }
        var r3d = (GAME.scene3d && GAME.scene3d.openCity) ? GAME.scene3d.openCity() : null;
        if (!r3d || !r3d.ok) toast((r3d && r3d.msg) || '打不开 3D 视图');
        break;
      }
      case 'district-enter': {
        /* 2026-12-05（老板）：**城市 3D 的唯一入口** —— 地图实体 3D（同一坐标系街区）。
           旧 scene3d 的 city-3d / city-enter-3d 均已从 UI 撤下。 */
        /* v158.2（P2 大世界）：同一坐标系走进街区 —— 不切场景、不读盘。
           与上面的 city-enter-3d 并存：那条是旧 scene3d 独立 renderer，本条不动它。 */
        var deId = el.dataset.city, deC = GAME.cityById(deId);
        if (!deC) { ui.toast('城市不存在'); break; }
        var deM = GAME.map3d, deCi = (deC.ci != null) ? (deC.ci | 0) : (GAME.state && GAME.state._standCi);
        if (!deM || !deM.DISTRICT || !deM.PLAYER_AVATAR) { ui.toast('街区层已关闭'); break; }
        if (!deM.FOLLOW) deM.setFollow(true);
        /* 站在城格上才能进：不在本城格就用 P0 唯一写入口落过去（快照在 enter 里取） */
        if (deM.playerCi() !== deCi && GAME.mapSphere && GAME.mapSphere.cells[deCi]) {
          var deD = GAME.mapSphere.cells[deCi].dir;
          deM.setPlayerPose({ dir: [deD[0], deD[1], deD[2]], h: deM._groundAtUnit(deCi),
            yaw: 0, v: [0, 0, 0], ci: deCi });
        }
        var deR = (GAME.district && GAME.district.enter) ? GAME.district.enter(deCi, deC) : null;
        if (!deR || !deR.ok) { ui.toast((deR && deR.msg) || '进不了街区'); break; }
        ui.closeAllModals();
        if (ui.renderDistrictHud) ui.renderDistrictHud(true);
        if (deM) deM._districtWasActive = true;
        break;
      }
      case 'district-exit': {
        /* v158.14：与 Q 键同一出口 —— 退街区 + 退跟随（回高空战略视野）。
           只退街区会把人留在城格球面上（埋在城墙里，等于"点了没反应"）。 */
        if (GAME.map3d && GAME.map3d.setFollow) {
          GAME.map3d.setFollow(false);
        } else {
          if (GAME.district && GAME.district.exit) GAME.district.exit();
          if (ui.renderDistrictHud) ui.renderDistrictHud(false);
        }
        if (GAME._keys) GAME._keys = {};
        break;
      }
      case 'open-wall': {
        /* v89.128（老板「围墙以环城一圈的结构作为一个建筑」）：环城热区点击 =
           打开**环城槽**的面板（已建 → 升级/拆除；未建 → 修建）。不占格、不找空地。 */
        ui.openBuildModal('wall');
        break;
      }
      /* 行军队列（v18） */
      /* v26：v25 把「行军」提升为顶栏视图（data-view="marches"）后，
         这条 case 已无触发点，删除以免审计一直报不可达分支。
         ui.openMarches 仍在用（主循环启动与视图回调会调）。 */
      case 'march-recall': (function () {
        var r = GAME.march.recall(el.dataset.id);
        ui.toast(r.msg);
        /* v89.163（老板 1）：召回后的重绘**跟宿主走** —— 「指挥战斗」清单里也放了
           召回按钮（.war-list 是它的标记）；改前硬编码 openMarches，
           在指挥战斗清单里点召回会把人弹到另一个窗口。
           ⚠️ 用 querySelectorAll.length 探测（smoke 的 DOM 桩 querySelector 恒 truthy）。 */
        if (document.querySelectorAll && document.querySelectorAll('#modal-root .war-list').length) ui.openBattleList();
        else ui.openMarches();
        GAME.refreshAll();
      })(); break;
      /* v89.87（老板需求 4）：战场界面动作 —— 指令 / 完成回合 / 自动 / 军务入口 */
      case 'bt-open': ui.openBattlefield(el.dataset.id); break;
      /* v89.196（老板 4）：结束界面「🎬 回看全程」→ 用结束回执里的战报直接开沙盘 */
      case 'bt-replay': ui.sdOpenDone(); break;
      /* v89.207（老板 1·快赢④）：战斗增速档（1×/2×/4×）—— 只重绘高亮，不重建宿主 */
      case 'bt-spd': ui.btSpdSet(el.dataset.v); ui.btSpdRepaint();
        ui.toast('观战速度 ' + ui.btSpdOf() + '×'); break;
      /* v89.151（老板 3）：底栏「⚔ 指挥战斗」→ 战斗待指挥清单
         （与 v89.150 抵达时自动弹的**同一个出口** —— 两处入口一份清单）。 */
      case 'battle-list-open': ui.openBattleList(); break;
      case 'bt-stance': (function () {
        var rec = ui._bt && GAME.battle._recOf(ui._bt.id);
        /* v89.116：动作改**下拉框**（老板「不要直接列出，节省空间」）——
           值从 `el.value` 取；仍兼容旧的按钮形态（el.dataset.s）。 */
        if (rec) ui.btSetCmd(rec, el.dataset.troop, { s: el.value || el.dataset.s });
      })(); break;
      case 'bt-target': (function () {
        var rec = ui._bt && GAME.battle._recOf(ui._bt.id);
        if (rec) ui.btSetCmd(rec, el.dataset.troop, { t: el.value || '' });
      })(); break;
      case 'bt-done': (function () {
        var rec = ui._bt && GAME.battle._recOf(ui._bt.id);
        if (!rec) return;
        if (ui._bt.playing) { ui.toast('本回合结算播放中，稍候…'); return; }
        var r = GAME.battle.stepBattle(rec.id);
        if (r && ui.btAfterStep) ui.btAfterStep(rec, r);
      })(); break;
      /* v89.94（B2 · E1）：主动撤退 —— 两段确认（第一下"上膛"、第二下真撤） */
      /* v150（P0-2）：战场三选一 / 托管开关 */
      case 'bt-pick': {
        var _bpk = GAME.battle.pickDecision(ui._bt && ui._bt.id, el.dataset.choice);
        ui.toast(_bpk.msg);
        /* ⚠️ 只同步战场面板，**不要 renderView** —— 那会跳到别的视图，把战场弹窗顶掉 */
        if (_bpk.ok) ui.btSyncAsk(GAME.battle._recOf(ui._bt.id));
        break;
      }
      case 'bt-auto-off': {
        var _brec = ui._bt && GAME.battle._recOf(ui._bt.id);
        if (!_brec) break;
        var _bon = !!_brec.autoOff;            /* 已接管 → 交回托管 */
        GAME.battle.setAutoOff(_brec.id, !_bon);
        ui.toast(_bon ? '已交回托管：每回合自动调整' : '已接管：你的指令优先');
        ui.btSyncAsk(_brec);
        break;
      }
      case 'bt-retreat': (function () {
        var _bid94 = ui._bt && ui._bt.id;
        if (!_bid94 || !GAME.battle._recOf(_bid94)) { ui.toast('战斗已结束（战报见公文）'); return; }
        if (!ui._btRetreatArmed) {
          ui._btRetreatArmed = true;
          el.className = 'btn red';
          el.innerHTML = '🏳️ 再点一次确认撤退';
          ui.toast('⚠️ 撤退：带残部撤出 —— 本波破防按半计（围攻进度保留）');
          var _el94 = el;
          setTimeout(function () {
            ui._btRetreatArmed = false;
            if (_el94 && _el94.textContent && _el94.textContent.indexOf('再点一次') >= 0) {
              _el94.className = 'btn';
              _el94.innerHTML = '🏳️ 撤退';
            }
          }, 4000);
          return;
        }
        ui._btRetreatArmed = false;
        var _rr94 = GAME.battle.retreatBattle(_bid94);
        if (_rr94 && _rr94.ok === false) ui.toast('撤退未果：' + (_rr94.msg || '战斗已结束'));
      })(); break;
      case 'bt-auto': (function () {
        var rec = ui._bt && GAME.battle._recOf(ui._bt.id);
        if (rec) GAME.battle.autoBattle(rec.id);   /* 结束由 ui.onBattleDone 收口 */
      })(); break;
      case 'march-rush': (function () {
        /* v89.179c（老板②B方案）：即刻抵达**必须消耗道具** ——
           原先这里是**免费**的（不扣旧币、不耗道具），与付费的急行军令 / 疾行令行为相同，
           等于把那两支道具做成了"鬼商品"（老板「价值价格体系混乱」的一例）。
           分工：带 data-id（逐行）= 单支 → 急行军令；不带（面板底部）= 全部 → 疾行令。
           判定与扣减都在唯一出口 GAME.march.rushByItem（本处只管提示与缺货引导）。 */
        var _mrId = el.dataset.id || null;
        var _mr = GAME.march.rushByItem(_mrId ? 'jixingjunling' : 'jixing_ling', _mrId);
        ui.toast(_mr.msg);
        if (_mr.ok) { ui.closeModal(); GAME.refreshAll(); }
        else if (_mr.need) {
          /* 缺道具 → 就地开快购（v89.51 原则：不留"买了用不了 / 点了没反应"的死路），
             买成后回到行军队列面板继续操作。 */
          ui.openQuickBuy(_mr.need, 1, function () { ui.openMarches(); });
        }
      })(); break;
      /* v89.104（老板）军务页签：只换正文，动作全复用既有出口 */
      case 'march-tab': {
        ui._marchTab = el.dataset.v || 'over';
        GAME.refreshView();
        break;
      }
      /* v89.133（第 14 条）：防守页内两小页（全境防御 / 防守战术） */
      case 'def-sub': ui._defSub = el.dataset.v === 'tac' ? 'tac' : 'over'; GAME.refreshView(); break;
      /* v89.116：伤兵营 / 俘虏营的**唯一落点**跳转（练兵场 / 行军 / 行军弹窗的指引行） */
      case 'go-affairs': {
        ui._marchTab = 'affairs';
        ui.setView('marches');            /* ⚠️ 视图名是 marches（军务），不是 march */
        ui.toast('伤兵营 / 俘虏营在「军务 · 军务处」');
        break;
      }
      /* v89.116：俘虏营的两个出口（收编入军 / 释放）
         v89.142（老板 5）：收编 = 逐兵种转入本城军队 + 支旧币（造价 50%）—— 不再加幸存者 */
      case 'conscript-captives': {
        var _cc = GAME.doConscriptCaptives();
        ui.toast(_cc.msg);
        if (_cc.ok) GAME.refreshAll();
        break;
      }
      case 'release-captives': {
        var _cr = GAME.doReleaseCaptives();
        ui.toast(_cr.msg);
        if (_cr.ok) GAME.refreshAll();
        break;
      }
      /* ⛔ v89.134 移除：`case 'exp-go'` —— v89.133 出征页改造后按钮改为
         「进入军事行动」（exp-act-go，经 ui.actTargetGroups/actPickOf 覆盖 5 类目标
         全类型）；旧 case 已无界面触发点（audit 判不可达）。 */
      case 'toggle-auto-research': GAME.doToggleAutoResearch(); break;   /* v89.86（P-18）：改函数（带保留线下限提示） */
      /* ⛔ v89.135 移除：`case 'open-guanfu'` —— 政务厅面板退役（功能直接进政务厅格建筑面板）。 */
      /* v73（老板需求 3）：基因实验室。v89.224：入口迁到城内建筑「基因实验室」格；
         立项 / 提取后**留在实验室里刷新** —— 状态变化要立刻看得见。 */
      /* v91.30：奇观菜单 + 探索 */
      case 'wonder-open': ui.openWonder(Number(el.dataset.pid)); break;
      /* v91.45（老板）：「任何派遣均应提供撤军选项」—— 奇观探索撤军（掉头返航 · 英雄归位）。 */
      case 'wonder-recall': {
        var _wrres = GAME.wonderExploreRecall(Number(el.dataset.pid), el.dataset.gen);
        ui.toast(_wrres.msg);
        if (_wrres.ok) GAME.refreshAll();
        break;
      }
      /* v91.30：星系总览（地图底部入口 · 后续再拓展玩法）。 */
      case 'galaxy-open': ui.setView('galaxy'); GAME.refreshAll(); break;
      /* v158.74：底栏「🧍 人物」= 镜头归位（不是模式切换，见 map3d.focusOnFigure） */
      /* v158.77：底栏「🔎 检索」（原右上角资产检索）+「🚀 飞行器」（召回到身边） */
      case 'asset-search': if (ui.openAssetPop) ui.openAssetPop(); break;
      case 'map-ship': {
        var _rs = (GAME.map3d && GAME.map3d.recallShip) ? GAME.map3d.recallShip() : { ok: false, msg: '飞行器模块未就绪' };
        if (!_rs.ok && _rs.msg) ui.toast('🚀 ' + _rs.msg);
        break;
      }
      case 'map-figure': {
        var _fr = GAME.map3d && GAME.map3d.focusOnFigure ? GAME.map3d.focusOnFigure() : null;
        if (_fr && _fr.ok) ui.toast(_fr.where === 'ship' ? '🚀 镜头回到飞行器' : '🧍 镜头回到人物');
        break;
      }
      /* v91.52（老板）：奇观**探索层级** —— 挑战第 N 层守军（走出征界面选将选兵）。 */
      case 'wonder-fight': {
        ui.closeAllModals();
        var _flv = Number(el.dataset.lv), _fpid = Number(el.dataset.pid);
        var _fd = GAME.wonderLayerDefOf(_flv);
        ui.openExpModal({ kind: 'wonderFight', pid: _fpid, lv: _flv },
          { hint: '挑战奇观第 ' + _flv + ' 层『' + _fd.rank.title + '』：守军 ' + GAME.utils.fmt(_fd.total)
            + ' 兵 · 守卫 Lv' + _fd.gen.level + ' · 建议 ≥ ' + GAME.utils.fmt(_fd.minTroops) + ' 兵' });
        break;
      }
      /* v91.31（老板）：派军搜查/深潜 → 出征界面（选将选兵 · 自由定数量 · 按军力给奖励）。
         v91.36（老板）：**所有**奇观动作都走此入口（等同出征 · 必须英雄带队）；
         各行动的带队条件（研读只需将 / 救援需总负重达标…）作为 hint 带到出征界面。 */
      case 'wonder-exp': {
        ui.closeAllModals();
        var _adDef = (DATA.WONDER_ACT_DEFS || {})[el.dataset.act] || {};
        ui.openExpModal({ kind: 'wonder', pid: Number(el.dataset.pid), mode: el.dataset.act },
          { hint: '奇观派遣「' + (_adDef.name || '') + '」：' + (_adDef.cond || '须英雄带队')
            + '　·　按军力给奖励' + (_adDef.risk ? '（可能损兵 ' + Math.round(_adDef.risk * 100) + '%）' : '') });
        break;
      }
      case 'open-lab':
        /* v91.72（老板）：「基因实验室不再限制为主城生效」—— 任何建有实验室的城都能用
           （培养舱按城独立，见 GAME.farmOf(city)）。 */
        (function () {
          var _c = GAME.currentCity();
          if (!_c || GAME.buildingLevel(_c, 'honglusi') <= 0) {
            ui.toast('本城尚未建造基因实验室'); return;
          }
          ui.openFarm();
        })();
        break;
      case 'farm-projects': ui.openFarmProjects(Number(el.dataset.idx)); break;
      /* v91.72（老板）：自动基因研究 —— 开关 + 项目多选 + 立即执行一次 */
      case 'toggle-auto-farm': GAME.doToggleAutoFarm(); GAME.refreshView(); break;
      case 'autofarm-crop': GAME.doSetAutoFarmCrop(el.dataset.crop); GAME.refreshView(); break;
      case 'auto-farm-once': (function () { GAME.autoFarm(); ui.toast((GAME.state.autoFarmState || {}).msg || '已执行'); GAME.refreshView(); })(); break;
      case 'farm-start': {
        var fpr = GAME.farmPlant(Number(el.dataset.idx), el.dataset.crop);
        ui.toast(fpr.msg);
        if (fpr.ok) { GAME.refreshAll(); ui.openFarm(); }
        break;
      }
      case 'farm-extract': {
        var fhr = GAME.farmHarvest(Number(el.dataset.idx));
        ui.toast(fhr.msg);
        if (fhr.ok) { GAME.refreshAll(); ui.openFarm(); }
        break;
      }
      case 'farm-extract-all': {
        var far = GAME.farmHarvestAll();
        ui.toast(far.msg);
        if (far.ok) { GAME.refreshAll(); ui.openFarm(); }
        break;
      }
      /* v45（需求 3）：城市下拉框（由 change 监听转交到此，见下方事件委托） */
      /* v91.28（老板）：城市管理 / 地图管理解耦。
         · 同星球选城 → 只切当前城；
         · 跨星球选城 → **必须** enterPlanet（该星球的城市分片要就位），
           但**地图星球保持不动**（切回原 mapPlanetId，地图不跟着跳）。 */
      case 'switch-city': {
        var _cid = el.value;
        /* v91.36 修复（老板「城市选框一旦选中特定城市，城市管理界面需要切换到相应城市」）——
           旧代码读 `el.dataset.pid`，但 `data-pid` 标在 **<option>** 上、不在 <select> 上，
           `el.dataset.pid` 恒为 undefined → _cp 恒 0 → **跨星球选城永远走 else 分支**：
           只改 ui._cityId（该 id 不在本星球分片里 → cityById 返回 null → 界面**看起来没切**）。
           改为从**选中的 option** 取 pid。 */
        var _cpOpt = el.options && el.selectedIndex >= 0 ? el.options[el.selectedIndex] : null;
        var _cp = _cpOpt && _cpOpt.dataset ? Number(_cpOpt.dataset.pid) : 0;
        if (_cid && _cp && _cp !== (GAME.state.activePlanet || 0) && GAME.enterPlanet) {
          var _keepMap = GAME.state.mapPlanetId;
          GAME.enterPlanet(_cp);
          ui._cityId = _cid;
          /* 地图仍是原来在看的那颗星（城市切换不改变地图） */
          if (_keepMap != null && _keepMap !== GAME.state.mapPlanetId && GAME.setMapPlanet) GAME.setMapPlanet(_keepMap);
        } else {
          ui.setCity(_cid);
        }
        ui._swPlanetId = null;   /* 选城后星球筛选复位 = 该城所在星球 */
        GAME.refreshAll();
        break;
      }
      /* v25：说明浮层 / 城市改名 / 任务详情 */
      case 'show-help': ui.openHelp(el.dataset.help || ''); break;
      case 'open-rename-city': ui.openRenameCity(); break;
      case 'do-rename-city': {
        var rin = document.getElementById('rename-city-input');
        var rr = GAME.renameCity(GAME.currentCity().id, rin ? rin.value : '');
        ui.toast(rr.msg);
        if (rr.ok) { ui.closeModal(); GAME.refreshAll(); }
        break;
      }
      /* v89.86（整改 P-07）：建造 / 科技队列花旧币提速（旧币消耗出口） */
      case 'rush-build': {
        var _rq1 = GAME.queueRushPay(GAME.queueAt('city', el.dataset.idx), '营造工程');
        ui.toast(_rq1.msg);
        GAME.refreshAll();
        if (GAME.queueAt('city', el.dataset.idx)) ui.openBuildModal(GAME.slotKey(el.dataset.idx));
        break;
      }
      /* ⛔ v89.137（老板 4）：case open-build-ov / rush-ov / rush-ov-all 整条退役 ——
         全境营造总览已删（见 ui.js 与 domain.js 的同款墓碑）。
         建筑面板的「⚡ 提速」走 rush-build（保留）。 */
      case 'rush-ext': {
        var _rq2 = GAME.queueRushPay(GAME.queueAt('ext', el.dataset.idx), '城外工程');
        ui.toast(_rq2.msg);
        GAME.refreshAll();
        if (GAME.queueAt('ext', el.dataset.idx)) ui.openExtModal(Number(el.dataset.idx));
        break;
      }
      case 'rush-tech': {
        var _rq4 = GAME.queueRushPay(GAME.queueAt('tech'), '科技研究');
        ui.toast(_rq4.msg);
        GAME.refreshAll();
        ui.openPanel('tech');
        break;
      }
      /* v82：征收退役 —— do-levy 分发随功能撤除（政务厅面板不再产出该按钮）。 */
      /* v89.86（整改 P-26）：筑城成功 → 守备 0 风险提示 + 一键调兵（此前"裸城无提示"） */
      case 'build-city': (function () {
        /* v91.35 修复：变量名迁移（`_buildCityXY`→`_buildCityCi`）后此处漏改 ——
           读的是从不存在的 `_buildCityXY`（恒 undefined）→ 点「🏯 建城」**永远 early-return 无反应**。
           并修第二个 bug：buildCityAt 只收 ci（见 domain.js），旧代码按 (x,y) 两参会导致 ci=NaN。
           现读 ui._buildCityCi（面板开时由 openLandModalCi 赋值）。 */
        var ci = ui._buildCityCi; if (ci == null || ci < 0) return;
        var r = GAME.buildCityAt(ci);
        ui.toast(r.msg);
        if (r.ok) {
          ui.closeModal();
          GAME.refreshAll();
          ui.openNewCityNotice(r.city);
        }
      })(); break;
      /* v90.73（老板 9）：**星球生成器** —— 打开参数面板 / 生成副本 / 进入副本 */
      case 'planet-gen-open': ui.openPlanetGen(); break;
      case 'planet-load': (function () {
        var pid = Number(el.dataset.pid);
        /* v90.85：走读条屏（确认切换成功）*/
        ui.switchPlanet(pid, function () {
          var pl = GAME.activePlanetOf();
          ui.closeModal(); GAME.refreshAll();
          if (ui.view !== 'map') ui.setView('map'); else ui.renderMapCanvas();
          ui.toast('🪐 已进入 ' + (pl ? pl.name : '星球'));
        });
      })(); break;
      case 'planet-create': GAME._planetDoCreate(true); break;
      case 'planet-create-stay': GAME._planetDoCreate(false); break;
      /* v90.81（老板 2/4）：星球菜单分类切换 + 经典生态填入三轴 */
      case 'planet-tab': ui._planetFormCollect(); ui._planetTab = el.dataset.ptab || 'gen'; ui.openPlanetGen(); break;
      case 'planet-classic': (function () {
        ui._planetFormCollect();
        var c = (ui.ECO_CLASSIC || [])[Number(el.dataset.idx)];
        if (!c) return;
        var f = ui._planetForm || {};
        f.ecoNatureSub = c.n; f.ecoCivSub = c.c; f.ecoMood = c.m;
        ui._planetForm = f; ui._planetTab = 'gen';
        ui.openPlanetGen();
        ui.toast('已套用经典生态：' + c.n + ' · ' + c.c + ' · ' + c.m);
      })(); break;
      /* v89.86（P-26）：新城提示里的"从主城调兵" —— 复用跨城调兵出口（openTroopMove） */
      case 'newcity-send-troop': {
        var _ncFrom = GAME.cityById(el.dataset.from);
        var _ncTo = el.dataset.to;
        if (!_ncFrom || !_ncTo) break;
        ui.closeModal();
        ui._tmTo = ui._tmTo || {}; ui._tmTo[_ncFrom.id] = _ncTo;
        ui.openTroopMove(_ncFrom.id);
        break;
      }
      /* 机工坊 → 器械募兵面板（#14）
         v89.211（老板 3）：用**本作坊自己的 idx**（按钮已带 data-idx）——
         原传 ui._trainBIdx 是"上次点的军营格"，siege 面板显示回落掩盖了它，
         提交时 craftLevel(城, 军营格)=0 → 明明有作坊却报"本城尚无机工坊"。 */
      case 'open-siege': ui.openTroops(el.dataset.idx); break;
      /* v62（老板）：机工坊 → 器械与工事（含造箭塔）。
         建造后重开面板：数量、上限、守备力三个数都要跟着刷新。 */
      case 'open-workshop': ui.openWorkshop(el.dataset.idx); break;
      case 'tower-build': {
        var tbR = GAME.buildTowers(el.dataset.city, Number(el.dataset.n) || 1);
        ui.toast(tbR.msg);
        if (tbR.ok) { GAME.refreshAll(); ui.openWorkshop(el.dataset.idx); }
        break;
      }
      /* v24（需求 8）：从某座军营进入募兵 —— 队列挂在它身上 */
      case 'open-troops': ui.openTroops(Number(el.dataset.idx)); break;
      /* ⛔ v89.215（老板）：「驻军，不再设置下拉，直接显示」—— 折叠开关整条退役：
         `toggle-garrison` 动作随之删除（连同 ui._garrisonOpen / .gb-arrow / index.html 的
         cursor:pointer）。列表常驻，只有一种形态 —— 留着的坏处是 audit 报「不可达分支」。 */
      /* v22：缩放按钮改为点选 chip（data-after="zoom"），这条 branch 已无触发点，删除 ——
         留着的坏处是 audit 会一直报「不可达分支」，掩盖真正的新问题。 */

      /* 原版三段式信息区 & 功能入口 */
      case 'open-lord': ui.openLordInfo(); break;
      /* v79（老板）：主城（政务厅里设；首设免费、迁都收成本） / 神器面板（君主菜单） */
      case 'set-main-city': {
        var mc = GAME.currentCity();
        var mr = GAME.setMainCity(mc ? mc.id : null);
        ui.toast(mr.msg);
        /* v89.135：政务厅面板退役后不再重开面板 —— 建筑面板已挂 live，下一秒自动刷新 */
        if (mr.ok) { GAME.refreshAll(); }
        break;
      }
      case 'open-artifacts': ui.openArtifacts(); break;
      /* v89.7（老板）：「头像可更换」—— 顶栏头像 / 君主面板「更换」都开这面板；
         点选即换（GAME.setLordAvatar 改 portraitSeed，两处同源）；
         「完成」回君主面板（与改名同一套流程）。 */
      case 'open-avatar-pick': ui.openAvatarPick(); break;
      case 'pick-lord-avatar': (function () {
        var avr = GAME.setLordAvatar(el.dataset.idx);
        if (avr.ok) {
          ui.syncHeader();      /* 顶栏立绘立刻换，不等下一拍 */
          ui.openAvatarPick();  /* 面板原地重绘：高亮跟到新脸 */
        }
        ui.toast(avr.msg);
      })(); break;
      case 'close-avatar-pick': ui.openLordInfo(); break;
      /* v77（老板）：君主面板 —— 进入城市（直跳该城城内界面）/ 晋升 / 改名 */
      case 'lord-city-enter': (function () {
        /* v89.166：与「城市面板 · 进入城市」**统一出口**。v90.90：若该城在**别的星球** → 先切星球。 */
        var pid = el.dataset.pid, cid = el.dataset.city;
        ui.closeAllModals();
        if (pid != null && Number(pid) !== GAME.state.activePlanet && GAME.enterPlanet) {
          GAME.enterPlanet(Number(pid));
        }
        ui.setCity(cid);
        ui.setView('city');
        GAME.refreshAll();
      })(); break;
      /* v90.90（老板）：君主左侧清单 —— 星球下拉切换 / 野地·据点定位 */
      case 'lord-est-sel': ui['_estSel_' + el.dataset.kind] = el.value; ui.openLordInfo(); break;
      case 'lord-wild-go': (function () {
        var pid = el.dataset.pid;
        ui.closeAllModals();
        if (pid != null && Number(pid) !== GAME.state.activePlanet && GAME.enterPlanet) GAME.enterPlanet(Number(pid));
        ui.setView('map'); GAME.refreshAll();
        if (GAME.map3d && GAME.map3d.beamTo) GAME.map3d.beamTo(Number(el.dataset.x), Number(el.dataset.y));
        ui.toast('已定位野地 ' + GAME.map.coordText(Number(el.dataset.x), Number(el.dataset.y)));
      })(); break;
      case 'lord-fort-go': (function () {
        var pid = el.dataset.pid;
        ui.closeAllModals();
        if (pid != null && Number(pid) !== GAME.state.activePlanet && GAME.enterPlanet) GAME.enterPlanet(Number(pid));
        ui.setView('map'); GAME.refreshAll();
        if (GAME.map3d && GAME.map3d.beamTo) GAME.map3d.beamTo(Number(el.dataset.x), Number(el.dataset.y));
        ui.toast('已定位前哨 ' + GAME.map.coordText(Number(el.dataset.x), Number(el.dataset.y)));
      })(); break;
      case 'lord-promote': GAME.doLordPromote(); break;
      /* ⛔ v91.57（老板「去除君主修行/练功」）：`lord-train` / `lord-break` 两个 case 整条退役
         （君主不再分段突破，按资质等级上限正常成长）。 */
      case 'open-rename-lord': ui.openRenameLord(); break;
      case 'do-rename-lord': GAME.doRenameLord(); break;
      /* v90.90：资源区附属野地下拉框退职（清单移入君主左侧）—— wild-pick 已删。 */
      /* v26：同上，「背包」已是顶栏视图（data-view="bag"）。ui.openBag 仍有调用点。 */
      /* v29（需求 16）：点席位卡切换"下方档案"的对象（不开弹窗，就地换内容） */
      case 'gen-pick': ui._genSel = el.dataset.gen; GAME.refreshView(); break;
      /* v26（需求 1）：英雄详情内直接使用经验道具（不用跑去背包选对象）
         v54（老板）：入口从"左栏平铺每种道具两三个按钮"改成**经验条右端的「＋」** ——
         点 ＋ 开选择窗，选道具、选用法，和赏赐同一套做法。 */
      case 'gen-exp-pick': ui.openExpPick(el.dataset.gen); break;
      /* v74（老板需求 4/5）：六维「加点」＋ —— 自由属性点或道具 */
      case 'gen-stat-plus': ui.openStatPlus(el.dataset.gen, el.dataset.stat); break;
      /* v89.40（老板）：加点支持一次加 N 点 —— qty 来自加点弹窗的数量框（缺省 1） */
      case 'stat-plus-free':
        GAME.doStatPlusFree(el.dataset.gen, el.dataset.stat,
          el.dataset.qtyFrom ? ui.qtyValueOf(el.dataset.qtyFrom) : 1);
        break;
      case 'stat-plus-item': GAME.doStatPlusItem(el.dataset.item, el.dataset.gen, el.dataset.stat); break;
      /* ⛔ v89.144（老板 2）退役：标题栏那对**全局**兵力键（「全带→上限」逐行分配 + 全局清空）——
         两个操作挪进**每个兵种行**（行内上限 = 下面的 exp-max 改语义；行内清空 = exp-zero）。 */
      case 'exp-pick-item': ui.setExpItem(el.dataset.gen, el.dataset.item); break;
      /* v91.09（老板 7）：**「用到升级」独立动作 + 可长按连升**（复用长按连发机制）——
         改前与「用 1 个」共用 gen-exp-item，长按会把两枚按钮搞混（连发恒打第一枚 = 只用 1 个）。
         现独立 data-action，并进 ui.HOLD_ACTS。 */
      case 'gen-exp-item':
      case 'gen-exp-till': {
        var rgex = GAME.systems.gainExpByItem(el.dataset.item, el.dataset.gen, el.dataset.mode);
        ui.toast(rgex.msg);
        /* v41（需求 2）：原先这里"重开详情弹窗"来刷新数字；弹窗已撤，
           改为原地重绘当前视图（英雄页右侧档案的数字立刻跟着变）。
           v54：用完还要把**选择窗**按新经验重画一遍 —— 否则「距升级还需」停在旧值。 */
        if (rgex.ok) {
          GAME.refreshView();
          /* v54：用完把**选择窗**按新经验重画一遍 —— 否则「距升级还需」停在旧值，
             玩家只能关掉重开。这里用 ui._modalKind 认窗（不用 querySelector：
             smoke 的 DOM stub 没有它，生产代码一律用 $('#id')）。 */
          if (ui._modalKind === 'exp') ui.openExpPick(el.dataset.gen);
        }
        break;
      }
      /* v52：赏赐从"每个珠宝一个按钮"改成「一个入口 + 选择窗」。
         三个动作：开选择窗 / 换珠宝 / 执行赏赐（可一次赏多件）。 */
      case 'gen-gift-pick': ui.openGiftPick(el.dataset.gen); break;
      case 'gift-pick-item': ui.setGiftItem(el.dataset.gen, el.dataset.item); break;
      /* v89.131（老板「体力精力应当设计加号按钮，供道具使用，参考赏赐」）：
         两个「＋」→ 同一个选择窗（kind 分流体力/精力）→ 执行 */
      case 'gen-sta-pick': ui.openRestorePick(el.dataset.gen, 'sta'); break;
      case 'gen-energy-pick': ui.openRestorePick(el.dataset.gen, 'energy'); break;
      case 'restore-pick-item': ui.setRestoreItem(el.dataset.gen, el.dataset.kind, el.dataset.item); break;
      case 'gen-restore-do':
        GAME.doGenRestore(el.dataset.gen, el.dataset.kind, el.dataset.item,
          el.dataset.qtyFrom ? ui.qtyValueOf(el.dataset.qtyFrom) : 1);
        break;
      case 'gen-gift-do':
        GAME.doGenGift(el.dataset.gen, el.dataset.item,
          el.dataset.qtyFrom ? ui.qtyValueOf(el.dataset.qtyFrom) : 1);
        break;
      /* 野地采集（v15） */
      /* ⛔ v89.136 移除：'gather-open'（派军采集面板）/ 'open-gathers'（野地采集弹窗）/
         'gather-start'（其提交端）—— 采集已合并为「带将驻军原地开工」，
         全部操作收敛到地块界面的「采集」区（见 ui.openLandModal 的 gatherBox）。 */
      case 'gather-finish': GAME.doFinishGather(el.dataset.id); break;
      /* v89.110：撤回采集 = 本轮无收益 —— 两段式 */
      /* ⛔ v89.138（老板 0）：case gather-abandon-ask / gather-abandon-do 退役 ——
         「召回」全站统一走 `wild-withdraw`（撤回驻军 = 停采 + 兵将回城，两段确认）。
         见 ui.js 的 openGatherAbandonAsk 墓碑与 GAME.doAbandonGather 墓碑。 */
      /* ⛔ v89.136 移除：'gather-locate' —— 采集队总览弹窗退役（地块界面即野地本体，无需定位跳转）。 */

      /* 野地管理（v23 · 需求 1）：驻军 / 撤军 / 放弃 */
      case 'wild-garrison-open':
        /* ============================================================
         * v89.137（老板 7）：「派驻弹出出征界面（即侦察/掠夺/占领界面）…
         *   所有军队操作均以出征界面进行」——
         * 三个入口（地块界面「派驻/增派驻军」· 军务总览「增派」· 附属野地「派驻」）
         * 共用这一个动作 → 一律打开出征界面；方式是己方野地自动落「驻守 · 增援」。
         * ============================================================ */
        ui.openExpModal({ kind: 'wild', ci: Number(el.dataset.ci) });
        break;
      /* v87（老板）：野地地形专属场景 */
      /* v88：双轨切换 / 调校 / 荒野行动（v88.1：原 do-wild-scene 已并入 do-jianghu） */
      case 'toggle-equip-set': GAME.doToggleEquipSet(el.dataset.gen, el.dataset.set); break;
      case 'ling-temper-open': ui.openLingTemper(); break;
      case 'ling-temper-item': GAME.doLingTemper(el.dataset.key); break;
      case 'ling-pick': ui.lingPick(el.dataset.key); break;
      case 'ling-filter': ui.setLingFilter(el.dataset.k); break;
      /* v91.59（老板）：融合淬体（材料 → 原体基因强化件 · 赌概率）。 */
      case 'ling-fuse-open': ui.openLingFuse(); break;
      case 'lf-step': ui.fuseStep(el.dataset.mat, Number(el.dataset.d)); break;
      case 'lf-clear': ui._fuseSel = {}; ui.reopenKeepScroll(ui.openLingFuse); break;
      case 'lf-do': (function () {
        var r = GAME.lingFuse(ui._fuseSel);
        ui.toast(r.msg);
        if (r.ok) { ui._fuseSel = {}; GAME.refreshAll(); ui.openLingFuse(); }
        else ui.openLingFuse();
      })(); break;
      case 'do-jianghu': ui.doJianghu(Number(el.dataset.ci), el.dataset.act); break;
      /* ⛔ v90.93：case sxf-choice / sxf-escape / sxf-stop / sxf-exit
         随全屏剧本（荒野场景流程）整条退役（见 ui.doJianghu 同款墓碑）。 */
      /* ⛔ v89.218：故事相关动作（story-pick / story-read / story-read-at /
         story-drop / story-exit）随故事系统退役。 */
      /* ⛔ v90.80（老板「去除奇遇系统」）：case do-wonder / open-journal / journal-go
         随「奇遇 · 见闻录」整条退役（见 smoke §80 退役记录）。 */
      /* v89.89（A4）：材料产地跳转 —— 关面板 → 切地图 → 居中 → 标记（时序沿用地图定位惯例） */
      case 'mat-go': GAME.doMatGo(el.dataset.mat); break;
      /* ⛔ v89.137（老板 7）：case wg-step / wg-max / wg-fill / wg-clear / wild-garrison-do
         随派驻面板整条退役（面板已删，见 ui.js 同款墓碑）；
         「派驻 / 增派驻军」入口改走 case 'wild-garrison-open'（下方向征界面下发）。 */
      case 'wild-withdraw': {
        /* ============================================================
         * v89.155（老板 2）：召回改「**第一次变黄 → 第二次执行 → 变无驻军绿**」，
         *   2 秒内无第二次点击则自动回落红色（DATA.WD_ARM_MS）。
         *   · 第一次点击只上膛（按钮变黄），**不弹任何说明/文字窗**（老板：
         *     「就不要显示一大段说明或者文字弹窗了」）—— 旧版的长 toast 退役；
         *   · 执行后**不再弹地块面板**（老板：「召回后不要弹窗己方小野地界面，
         *     直接执行召回即可」）—— 列表/面板的 live 逐秒刷新自然切到无驻军形态，
         *     按钮经 wdRepaint 就地变绿；
         *   · 按钮三态渲染唯一出口 = ui.wildWdBtnHTML（本处只改状态 + 触发重绘）。
         * ============================================================ */
        var _wci155 = Number(el.dataset.ci);
        var _wk155 = 'c' + _wci155;
        if (ui._wdArm138 !== _wk155) {
          ui._wdArm138 = _wk155;
          if (ui._wdArmTimer155) clearTimeout(ui._wdArmTimer155);
          ui._wdArmTimer155 = setTimeout(function () {
            if (ui._wdArm138 !== _wk155) return;
            ui._wdArm138 = null; ui._wdArmTimer155 = null;
            ui.wdRepaint(_wci155);        /* 2 秒无第二次点击 → 回落（红 / 绿） */
          }, DATA.WD_ARM_MS || 2000);
          ui.wdRepaint(_wci155);          /* 立即变黄（就地重绘，唯一出口） */
          break;
        }
        if (ui._wdArmTimer155) { clearTimeout(ui._wdArmTimer155); ui._wdArmTimer155 = null; }
        ui._wdArm138 = null;
        var wr = GAME.doWildWithdraw(_wci155);
        ui.toast(wr.msg);
        if (wr.ok) { ui.wdRepaint(_wci155); GAME.refreshAll(); }
        break;
      }
      /* v89.63（老板「野地驻军可以选择采集或召回」）：驻军就地开采 —— 无英雄带队、
         兵从驻军里出、收获回驻军（走 GAME.startGather 的 from:'garrison' 分支） */
      case 'wild-garrison-gather': {
        var _gci = Number(el.dataset.ci);
        var _gg = GAME.wildGarrisonAt(_gci);
        if (!_gg || !GAME.wildGarrisonTotal(_gg)) { ui.toast('此地没有驻军可开采'); break; }
        /* v89.135（老板 5）：无将驻军只可驻留 —— 动作层先拦（startGather 内亦有硬闸） */
        if (!_gg.genId) { ui.toast('驻军须有英雄带队方可开采（再次「派驻」选一位英雄补驻）'); break; }
        var _gr = GAME.startGather(_gci, U.deep(_gg.troops), {});   /* v89.136：新签名 */
        ui.toast(_gr.msg);
        /* v89.139（老板 2）：「点击采集不要出现页面、界面跳转，直接后台开始计时即可」——
           不再重开面板（地块面板带 live 逐秒刷新，会自然切到"采集中"形态）；
           刷新总览即可（军务/资源区的采集标记跟着更新）。 */
        if (_gr.ok) GAME.refreshAll();
        break;
      }
      case 'wild-abandon-ask': ui.openAbandonWildAsk(Number(el.dataset.ci)); break;
      /* v151（老板「地图上没法直接开工」）：**就地开工** —— 已占野地一个按钮开始采集。
         · 有将驻军 → startGather（兵原地、收获回驻军）；
         · 无将/无驻军 → 派本城空闲英雄 + 兵力过去驻守（march.dispatch 'station'），
           抵达即驻军，再点一次「就地开工」即可。 */
      case 'wild-boom': {
        var _U = GAME.utils;
        var _bci = Number(el.dataset.ci);
        var _bw = GAME.map.wildAt(_bci);
        if (!_bw) { ui.toast('这块地不是你的'); break; }
        var _bg = GAME.wildGarrisonAt(_bci);
        if (_bg && _bg.genId && GAME.wildGarrisonTotal(_bg) > 0) {
          var _br = GAME.startGather(_bci, _U.deep(_bg.troops), {});
          ui.toast(_br.msg);
          if (_br.ok) { ui.closeModal(); GAME.refreshAll(); }
          break;
        }
        var _bcity = GAME.currentCity();
        if (!_bcity) { ui.toast('还没有城 —— 先立城'); break; }
        var _idles = (GAME.state.generals || []).filter(function (g) {
          return (!g.status || g.status === 'idle') && !(GAME.isLordGeneral && GAME.isLordGeneral(g));
        });
        var _bgen = _idles[0] || null;
        if (!_bgen) { ui.toast('没有空闲英雄 —— 先在英雄界面歇一位下来'); break; }
        var _bwant = (GAME.battle.marchCapOf ? GAME.battle.marchCapOf(_bcity) : 0) || 2000;
        var _bpick = GAME.autoMarchPickArmy ? GAME.autoMarchPickArmy(_bcity, _bwant, null) : null;
        if (!_bpick || !_bpick.total) { ui.toast('城里没有可派的兵 —— 先去练兵'); break; }
        var _bmr = GAME.march.dispatch({ kind: 'wild', ci: _bci }, 'station', _bpick.army, _bgen.id, null,
          { fromCityId: _bcity.id });
        ui.toast(_bmr.ok
          ? ('派 ' + _bgen.name + ' 率 ' + _U.fmt(_bpick.total) + ' 兵前往 —— 到了会就地驻下，再点一次「就地开工」')
          : _bmr.msg);
        if (_bmr.ok) { ui.closeModal(); GAME.refreshAll(); }
        break;
      }

      /* v89.156（老板 1）：「弹窗出来的放弃按钮点击直接执行即可，本身已经是 2 次确认了」——
         上膛式（连点两次）整条退役：操作列「🗑️ 放弃」→ 二次确认窗 → 窗内红键**一击执行**。
         `-arm` → `-do` 改名收敛回 §14.1 的「xxx-ask → xxx-do」两段式；
         旧 `ui._wildArm154` 标记随本需求退役（零残留）。 */
      case 'wild-abandon-do': {
        var wa = GAME.doAbandonWild(Number(el.dataset.ci));
        ui.toast(wa.msg);
        ui.closeModal();
        GAME.refreshAll();
        break;
      }
      /* v26（需求 5）：城内/城外 改由顶栏 data-view 切换，city-sub 已无触发点 */
      case 'bag-tab': ui.setBagTab(el.dataset.v); break;
      /* v89.115：宝物二级分类条（参考游商分类检索） */
      case 'bag-sub': ui.setBagSub(el.dataset.v); break;
      case 'bag-cat': ui.setBagCat(el.dataset.v); break;   /* v91.57：宝物一级大类 */
      case 'bag-sort': ui.setBagSort(el.dataset.v); break;
      case 'open-mat-detail': ui.openMatDetail(el.dataset.key); break;
      case 'open-bp-detail': ui.openBpDetail(el.dataset.key); break;
      /* v89.110：拆解 = 销毁该件 —— 两段式（确认弹窗由 ui.openSalvageConfirm 渲染） */
      case 'salvage-equip-ask': ui.openSalvageConfirm(el.dataset.key); break;
      case 'salvage-equip-do': GAME.doSalvage(el.dataset.key); break;
      /* v90.55（老板）：出售装备换旧币 —— 两段式（确认弹窗 ui.openSellConfirm） */
      case 'sell-equip-ask': ui.openSellConfirm(el.dataset.key); break;
      case 'sell-equip-do': GAME.doSellEquip(el.dataset.key); break;
      case 'use-bag-item': {
        /* v29（需求 14）：使用数量取本行输入框 */
        var qf = el.getAttribute('data-qty-from');
        GAME.doBagUse(el.dataset.key, qf ? ui.qtyValueOf(qf) : 1);
        break;
      }
      /* v89.141（老板 0 · 按建议执行）：宝物整叠使用（入口在 contextmenu 委托 ·
         执行仍走统一分发：数量框 → doBagUse） */
      case 'bulk-use-do': {
        var bq = ui.qtyValueOf('bulk-q');
        ui.closeModal();
        GAME.doBagUse(el.dataset.key, bq);
        break;
      }
      case 'open-bag-equip': GAME.doBagEquip(el.dataset.key); break;
      case 'bag-detail': GAME.doBagDetail(el.dataset.key); break;
      /* v77（老板）：建筑信息 / 资源生产两个入口随城市属性右三按钮一并退役；
         「附属野地」改由资源区下拉框的「进入」按钮触发（动作名不变）。 */
      case 'open-wilds': ui.openWilds(); break;
      /* v86（老板「按计划进行」· G1）：计略 */
      case 'exp-scheme': ui.toggleExpScheme(); break;
      case 'exp-scheme-pick': ui.doExpSchemePick(el.dataset.v); break;
      case 'city-scheme': ui.openCityScheme(); break;
      case 'city-scheme-pick': ui.doCitySchemePick(el.dataset.v); break;
      /* v90.88：方向键 map-pan 随方向键退役（地图由拖拽/缩放/球系坐标导航）。 */
      /* v89.52（老板：底部导航栏最左按钮）：切换名称/等级标注层并重绘。
         v89.61：改为走唯一出口 ui.applyLabelSwitch —— 一次同时管
         ① 地图 canvas 标注层 ② 城内视图建筑名/等级 ③ 城外视图建筑名/等级。 */
      case 'map-toggle-labels': {
        ui._mapShowLabels = !ui._mapShowLabels;
        ui.applyLabelSwitch();
        /* v89.151（老板 3）：按钮文案随状态走（「🏷 隐藏名称」↔「🏷 显示名称」）——
           applyLabelSwitch 只切 class，文案在底栏渲染里 —— 必须重绘底栏才更新。 */
        ui.paintBottom();
        ui.renderMapCanvas();
        break;
      }
      /* ⛔ v156.35：`case 'map-goto'` 随「前往」按钮一起退役（老板：球系坐标输入组已无用）。 */
      case 'map-center': ui.mapCenter(); break;
      case 'map-mycity': ui.mapMyCity(); break;             /* v89.192（老板 1）：回本城 */
      case 'map-beacon': {
        var _bcr = (GAME.map3d && GAME.map3d.toggleBeacon) ? GAME.map3d.toggleBeacon() : { ok: false, msg: '地图未就绪' };
        if (!_bcr.ok && GAME.ui && GAME.ui.toast) GAME.ui.toast(_bcr.msg || '无法标定');
        if (ui.renderMapCanvas) ui.renderMapCanvas();
        break;
      }
      case 'map-capital': ui.mapCapitalCity(); break;   /* v90.99：母星专属，别星地图断开 */
      case 'open-inn': ui.openInn(); break;
      case 'open-forge': ui.openForge(); break;
      /* v77：百炼强化（制造厂底栏入口 + 装备详情入口） */
      case 'open-enhance': ui.openEnhance(); break;
      case 'enhance-item': GAME.doEnhance(el.dataset.item); break;
      /* v89.219（老板 1）：套装整体强化（选中件属套装时底栏出现的「整套 +1」键） */
      case 'enhance-set': GAME.doEnhanceSet(el.dataset.set); break;
      /* v89.201（老板 3）：百炼强化专属界面 —— 点选 / 筛选 */
      case 'enh-pick': ui.enhPick(el.dataset.key); break;
      case 'enh-filter': ui.setEnhFilter(el.dataset.k); break;
      case 'forge-item': GAME.doForge(el.dataset.item); break;
      case 'forge-pick': ui.forgePick(el.dataset.item); break;
      /* v89.201（老板 2）：多选打造 —— 清空选集 / 全选当前列表（toggle） */
      case 'forge-clear': ui.forgeClear(); break;
      case 'forge-allset': ui.forgeAllSet(); break;
      case 'forge-set': ui.setForgeSet(el.dataset.s); break;
      /* v90.56（老板）：制造厂部位筛选 + 从装备更换「该部位无货」定位入口 */
      case 'forge-slot': ui.setForgeSlot(el.dataset.s); break;
      case 'forge-open-slot': ui.openForgeAtSlot(el.dataset.slot); break;
      case 'bag-eq-f': ui.setBagEqFilter(el.dataset.k, el.dataset.v); break;
      case 'open-hostel': ui.openHostel(); break;
      case 'open-market': ui.openMarket(); break;
      /* ⛔ v90.92 退役：派系（门派）动作整条删除 —— open-sect / sect-join / sect-found /
         sect-task / sect-task-bulk / sect-leave 六个 case 一并移除。 */
      case 'open-store': ui.openStore(); break;
      /* v89.210（规划三）：环境状态条 chip 点击 → 跳对应页 / 面板（data-go / data-city） */
      case 'sky-go': {
        var _go210 = el.dataset.go;
        if (_go210 === 'marches') { ui._marchTab = 'beacon'; ui.setView('marches'); }
        else if (_go210 === 'city') { if (el.dataset.city) ui.setCity(el.dataset.city); ui.setView('city'); }
        else if (_go210 === 'store') { ui.openStore(); }
        break;
      }
      case 'open-panel': ui.openPanel(el.dataset.view); break;
      case 'inn-recruit': GAME.doInnRecruit(el.dataset.id); break;
      case 'inn-reroll': GAME.doInnReroll(); break;
      /* v89.73（老板）：自动招募从征召大厅搬到「自动」菜单 —— 改完就地重绘**自动页** */
      case 'auto-recruit-toggle': { var _ia = GAME.innAutoToggle(); ui.toast(_ia.msg); ui.renderView('auto'); break; }
      case 'auto-recruit-min': { var _ib = GAME.innAutoMinSet(el.dataset.v); ui.toast(_ib.msg); ui.renderView('auto'); break; }
      /* 数量预设：data-target 指定输入框（v89.60 交易站合并后只剩共用的 mk-amount） */
      case 'mk-preset': { var mkIn = document.getElementById(el.dataset.target || 'mk-amount'); if (mkIn) mkIn.value = el.dataset.v; break; }
      /* v89.62：数量按**量级**缩放（÷10 / ×10）—— 与「10 万/百万/千万/亿」档位配套，
         大手笔买卖不必手打一长串 0。上限钳在 1e15，防 ×10 连点溢出成 Infinity。 */
      case 'mk-scale': {
        var mkEl = document.getElementById(el.dataset.target || 'mk-amount');
        if (!mkEl) break;
        var mv = Math.floor((Number(mkEl.value) || 0) * (Number(el.dataset.v) || 1));
        if (!(mv >= 1)) mv = 1;
        mkEl.value = Math.min(mv, 1e15);
        break;
      }
      /* v89.60：交易站合并为单块 —— 买卖按钮各自带 data-res，数量取共用输入框 #mk-amount */
      case 'market-sell': GAME.doMarketSell(el.dataset.res); break;
      case 'market-buy': GAME.doMarketBuy(el.dataset.res); break;
      /* v89.100：道具寄售（价 = 购买价 75%；出口 systems.consign*） */
      case 'consign-sell': GAME.doConsign(el.dataset.item); break;
      /* v91.72（老板）：背包物品右下角「售」—— 先问数量再寄售（默认 1 件）。 */
      case 'item-sell-ask': ui.openItemSellAsk(el.dataset.key); break;
      case 'item-sell-do': {
        var _sq = ui.qtyValueOf('sell-q');
        var _sr = GAME.systems.consignItem(el.dataset.item, _sq);
        ui.toast(_sr.msg || '');
        ui.closeModal();
        if (_sr.ok) GAME.refreshAll();
        break;
      }
      /* v91.72（老板）：战储仓空间压缩 / 解压 */
      case 'store-compress-ask': ui.openCompressAsk(el.dataset.res); break;
      case 'store-compress-do': {
        var _cN = ui.qtyValueOf('cmp-q');
        var _cr = GAME.compressResCrate(GAME.currentCity(), el.dataset.res, _cN);
        ui.toast(_cr.msg);
        ui.closeModal();
        if (_cr.ok) { GAME.refreshAll(); ui.openStore(); }
        break;
      }
      case 'store-decompress': {
        var _dr = GAME.decompressResCrate(GAME.currentCity(), el.dataset.res, 1);
        ui.toast(_dr.msg);
        if (_dr.ok) { GAME.refreshAll(); ui.openStore(); }
        break;
      }
      case 'consign-all': GAME.doConsignAll(); break;
      /* v26：同上，「游商」已是顶栏视图（data-view="shop"）。 */
      case 'quick-item': ui.openQuickItem(el.dataset.res); break;
      /* v89.128（需求 7）：幸存者道具快用（幸存者行 "+" 按钮） */
      case 'quick-pop': ui.openQuickPop(); break;
      case 'use-item-quick': GAME.doUseItemQuick(el.dataset.item); break;
      /* v29（需求 14）：数量以**本行输入框**为准（不再有全局的"购买数量"档位） */
      case 'shop-buy': {
        var sbId = 'sq-' + el.dataset.item;
        GAME.doShopping(el.dataset.item, ui.qtyValueOf(sbId));
        break;
      }
      /* v89.87（老板需求 1）：快购 —— 消耗点就地直购（走游商同一出口 doShopping） */
      case 'qb-item': ui.openQuickBuy(el.dataset.item, Number(el.dataset.need) || 1); break;
      case 'qb-cat': ui.openQuickCat(el.dataset.cat, el.dataset.scope || null); break;
      case 'qb-buy': {
        var _rq = GAME.doShopping(ui._qbItem, ui.qtyValueOf('qb-qty'));
        ui.toast(_rq.msg);
        if (_rq.ok) { var _bk = ui._qbBack; ui.closeModal(); if (_bk) _bk(); }
        break;
      }
      case 'qb-cat-buy': {
        var _rq2 = GAME.doShopping(el.dataset.item, ui.qtyValueOf('qbq-' + el.dataset.item));
        ui.toast(_rq2.msg);
        if (_rq2.ok) ui.openQuickCat(el.dataset.cat, el.dataset.scope || null);
        break;
      }
      /* v29（需求 14）：数量输入框的 −/＋ 与「最多」——只改输入框的值，不重绘 */
      case 'qty-step': ui.qtyStep(el); break;
      case 'qty-max': ui.qtyMax(el); break;
      /* 游商分类（v18：固定网格 + 分类页签） */
      case 'shop-cat': ui.setShopCat(el.dataset.c); break;
      /* v89.194（老板 S3）：藏珍阁 —— 系列切换 / 单件购买 / 一键集齐（逻辑全在域层出口） */
      case 'collect-cat': ui.setColCat(el.dataset.c); break;
      case 'collect-buy': {
        var _cbr194 = GAME.collectBuy(el.dataset.item);
        ui.toast(_cbr194.ok ? ('🏺 「' + _cbr194.item.name + '」已入藏') : _cbr194.msg);
        if (_cbr194.ok) ui.renderCollect();
        break;
      }
      case 'collect-series': {
        var _csr194 = GAME.collectBuySeries(el.dataset.s);
        ui.toast(_csr194.ok ? ('🏆 集齐 ' + _csr194.bought + ' 件（旧币 −' + GAME.utils.fmt(_csr194.cost) + '）') : _csr194.msg);
        if (_csr194.ok) ui.renderCollect();
        break;
      }
      /* v29（需求 12）：制造厂品质页签 */
      case 'forge-q': ui.setForgeQ(el.dataset.q); break;
      /* v89.107（老板）：公文五类独立页签 —— 只换正文，动作全复用既有出口 */
      case 'doc-tab': ui.setDocTab(el.dataset.v); break;
      /* v89.153（老板 2）：系统页小标签（军情/任务/改元/天时/建造/采集收获）——唯一出口 ui.setMsgTag */
      case 'msg-tag': ui.setMsgTag(el.dataset.v); break;

      /* 城内建筑 */
      case 'build-cell': {
        /* v19：移动模式下点击地块 = 选终点（与空地「搬过去」/ 与建筑「互换」） */
        var mvFrom = ui._moveFrom;
        if (mvFrom != null && mvFrom !== Number(el.dataset.idx)) { ui.openMoveConfirm(mvFrom, Number(el.dataset.idx)); }
        else ui.openBuildModal(Number(el.dataset.idx));
        break;
      }
      case 'move-ask': ui._moveFrom = Number(el.dataset.idx); ui.closeModal(); ui.toast('请点击要移动/交换到的地块（Esc 取消）'); break;
      case 'move-cancel': ui._moveFrom = null; ui.toast('已取消移动'); break;
      case 'move-do': {
        var mm = GAME.moveBuilding(GAME.currentCity().id, Number(el.dataset.from), Number(el.dataset.to));
        ui._moveFrom = null;
        ui.toast(mm.msg);
        if (mm.ok) ui.closeModal();
        GAME.refreshAll();
        break;
      }
      /* v2026-10-31（老板）：预留地块弹窗的「其他建筑」/「← 推荐建造」切换 —— 仅翻层，不改任何状态 */
      case 'build-other': ui.openBuildModal(Number(el.dataset.idx), null, 'all'); break;
      case 'build-reco': ui.openBuildModal(Number(el.dataset.idx), null, 'reco'); break;
      case 'confirm-build': GAME.doBuild(GAME.slotKey(el.dataset.idx), el.dataset.build); break;
      /* v147（D 期）：建造前的 3D 预览（不占格、不扣费）。
         点击委托取的是**最近的 data-action**（内层按钮），所以不会误触卡片的 confirm-build。 */
      case 'bld-preview':
        /* 2026-12-05（老板）：建造预览「进 3D 看一眼」已退役（UI 小眼睛撤下）；
           case 保留兼容旧探针/回退。 */
        ui.openBuildPreview(el.dataset.build, 1); break;   /* v161.60：旧探针兼容；不再读未发射的 data-lvl */
      /* v149（实机自检）：侧栏「新手一条」→ 去那一页（做完那一步提示自动消失） */
      case 'hint-go': {
        var _hv = el.dataset.view || 'map';
        /* v156.14：原来这里还有一条 `if (el.dataset.cell || el.dataset.pick)` 分支，
           走 ui.hintGoto 直开那一格的面板。但全仓**没有任何地方发射** data-cell /
           data-pick（`audit_v89179c_dataset_refs.js` 抓的「读而无发射」），这条分支永远
           进不来；真正的「去那一格」走 main.js 上方的 nextHint 委托（直接传 _th 对象）。
           死分支删掉 —— 判据（dataset 引用审计）要的是「读的键必须有人写」。 */
        if (el.dataset.list) { ui.openBuildingList(); break; }
        /* 有专门面板的入口（集市是弹窗，不是视图）→ 先关掉账本再开 */
        if (_hv === 'open-market') { ui.closeAllModals(); ui.openMarket(); break; }
        ui.setView(_hv);
        break;
      }
      case 'confirm-upgrade': GAME.doUpgrade(GAME.slotKey(el.dataset.idx)); break;
      case 'demolish-ask': ui.openDemolishConfirm(el.dataset.kind, GAME.slotKey(el.dataset.idx)); break;
      case 'demolish-do': GAME.doDemolishDo(el.dataset.kind, GAME.slotKey(el.dataset.idx)); break;
      /* v91.15（老板 3）：拆毁选项 —— 直接整座拆除。 */
      case 'demolish-whole-do': {
        var _dw = GAME.demolishWhole(GAME.currentCity().id, GAME.slotKey(el.dataset.idx));
        ui.toast(_dw.msg);
        if (_dw.ok) { ui.closeModal(); GAME.refreshAll(); }
        break;
      }
      /* v89.110：取消建造 = 扣 20% 与已耗时间 —— 两段式（先看退多少，再执行） */
      case 'cancel-build-ask': ui.openCancelBuildAsk(el.dataset.kind, GAME.slotKey(el.dataset.idx)); break;
      case 'cancel-build-do': GAME.doCancelBuild(el.dataset.kind, GAME.slotKey(el.dataset.idx)); break;

      /* 造兵 */
      /* v20：募兵面板在弹窗里 —— 必须重绘**弹窗**，refreshView 只重绘中央视图 */
      case 'select-train': ui._trainSel = el.dataset.troop; ui.renderTroopsModal(); break;
      /* v28（需求 5）：上限 —— 按可用幸存者与资源的短板一次填满 */
      case 'train-max': {
        var cMx = GAME.currentCity();
        ui._trainCount = Math.max(1, GAME.maxTrainCount(ui._trainSel, cMx.id, ui._trainBIdx));
        var _m = GAME.maxTrainCount(ui._trainSel, cMx.id, ui._trainBIdx);
        if (_m <= 0) ui.toast('幸存者或资源不足，当前无法募兵');
        else ui.toast('已填上限：' + GAME.utils.numText(_m, 0) + '（受幸存者与资源短板限制）');
        ui.renderTroopsModal();
        break;
      }
      /* v28（需求 8）：募兵加速 */
      case 'train-boost': ui.openTrainBoost(Number(el.dataset.idx)); break;
      case 'do-train-boost': GAME.doBoostTrain(el.dataset.item, Number(el.dataset.idx)); break;
      /* v89.49：花旧币买时间（募兵/制造队列提速的"永远可用"那条路） */
      case 'train-rush': GAME.doTrainRush(Number(el.dataset.pct), Number(el.dataset.idx), el.dataset.kind); break;
      /* v91.13（老板 14）：取消募兵队列（返还 80%）。idx 缺 → 该营正在执行那条。 */
      case 'train-cancel': {
        var _tc = GAME.cancelTrain(GAME.currentCity() ? GAME.currentCity().id : null,
          (el.dataset.idx === '' || el.dataset.idx == null) ? -1 : Number(el.dataset.idx), el.dataset.kind,
          el.dataset.i === '' || el.dataset.i == null ? null : Number(el.dataset.i));
        ui.toast(_tc.msg);
        if (_tc.ok) GAME.refreshAll();
        break;
      }
      /* v80（老板）：「步兵 / 机车」翻页（±10 退役，数量改直输 —— 见 troopsHTML）；
         v81（老板）：「做成3页，第一页为募兵队列」；v89.229 兵种重构：分页改
         **que / g1 / g2 / g3** 四页（募兵队列 + 三组）—— 白名单见下 */
      /* v90.64：`train-tab` 分页动作整条退役（募兵营改列表/详情，无分页）。 */
      case 'confirm-train': GAME.doTrain(el.dataset.troop); break;
      /* v89.99（老板「设计兵种解散」）：解散归农 —— 数量取同一输入框。
         v89.110（老板「危险按钮不能放容易误触的位置」）：改**两段式** ——
         先弹确认（丢失什么 / 返还什么写清楚），确认才执行；一键直达的口子关死。 */
      case 'troop-disband-ask': ui.openDisbandConfirm(el.dataset.troop, ui._trainCount); break;
      case 'troop-disband-do': {
        var dBc = GAME.currentCity();
        var dBr = GAME.disbandAt(dBc && dBc.id, el.dataset.troop, Number(el.dataset.n));
        ui.toast((dBr.ok ? '🕊 ' : '') + dBr.msg);
        ui.closeModal();
        GAME.refreshAll();
        ui.renderTroopsModal();
        break;
      }

      /* 英雄 */
      case 'assign-guard': GAME.doAssignGuard(el.dataset.gen); break;
      case 'assign-mayor': GAME.doAssignMayor(el.dataset.gen); break;   /* v89.113 城主 */
      /* v41（需求 2）：gen-detail / gen-equip 两个弹窗入口已撤 —— 完整档案与人形
         部件栏现在都在英雄页右侧（ui.genPane），不再跳弹窗。
         此处原有两个分支（详情弹窗 / 装备弹窗），已删除。 */
      case 'eq-slot': ui.openEqSlot(el.dataset.gen, el.dataset.slot); break;
      case 'gen-equip-item': GAME.doGenEquipItem(el.dataset.gen, el.dataset.key); break;
      case 'gen-unequip': GAME.doGenUnequip(el.dataset.gen, el.dataset.slot); break;
      case 'gen-auto-equip': GAME.doGenAutoEquip(el.dataset.gen); break;
      case 'gen-equip-set-pick': ui.openEquipSetPick(el.dataset.gen); break;
      case 'equip-set-do': GAME.doGenEquipSet(el.dataset.gen, el.dataset.set); break;
      case 'gen-unequip-all': GAME.doGenUnequipAll(el.dataset.gen); break;
      case 'dismiss-gen': ui.openDismissConfirm(el.dataset.gen); break;
      case 'dismiss-gen-do': GAME.doDismissGen(el.dataset.gen); break;

      /* 城外资源建筑 */
      case 'ext-cell': ui.openExtModal(Number(el.dataset.idx)); break;
      /* v89.142（老板 1）：未解锁暗格 —— 点了给"政务厅升到几级能解锁"的提示 */
      case 'ext-locked': {
        var _c142 = GAME.currentCity();
        var _nx142 = GAME.extNextLvOf ? GAME.extNextLvOf(_c142) : 0;
        ui.toast(_nx142
          ? '政务厅升到 Lv' + _nx142 + ' 可解锁更多城外地块（当前 ' +
            GAME.extUsed(_c142) + '/' + GAME.extCap(_c142) + '）'
          : '城外地块已至上限（96 = 12×8 满）');
        break;
      }
      case 'ext-build': GAME.doExtBuild(Number(el.dataset.idx), el.dataset.eid); break;
      case 'ext-upgrade': GAME.doExtUpgrade(Number(el.dataset.idx)); break;
      /* ⛔ v158.13（S4）退役：'ext-convert-ask' / 'ext-convert'（改建）——
         一块地能建哪种厂由地形资源决定，"改成另一种"无合法目标。见 domain.js 墓碑。 */

      /* 装备 */
      case 'equip-item': GAME.doEquip(el.dataset.gen, el.dataset.item); break;
      case 'unequip-item': GAME.doUnequip(el.dataset.gen, el.dataset.slot); break;
      /* v89.187（老板 3）：据点情报（前哨覆盖内的野地明细 · 免侦查） */
      case 'wild-fortintel': ui.openFortIntel(Number(el.dataset.ci)); break;
      /* v89.187（老板 1）：遗物合成（2 件同品质 → 1 件高一档） */
      case 'bao-fuse': GAME.doBaoFuse(el.dataset.q); break;
      /* v89.186（老板 1）：挂件（遗物）——选择窗 / 装上 / 卸下 */
      case 'attach-pick': ui.openAttachPick(el.dataset.gen, el.dataset.slot); break;
      case 'mecha-style': ui.openMechaStylePick(el.dataset.gen); break;
      case 'mecha-style-do': GAME.doSetMechaStyle(el.dataset.gen, el.dataset.style); break;
      case 'attach-on': GAME.doAttach(el.dataset.gen, el.dataset.slot, el.dataset.item); break;
      case 'attach-off': GAME.doDetach(el.dataset.gen, el.dataset.slot); break;

      /* 科技 */
      case 'tech-research': GAME.doResearch(el.dataset.tech); break;

      /* 宝物 */
      /* v22：宝物改为顶部统一选「使用对象」，按钮不带 data-gen → 回退到 ui._itemGen */
      case 'use-item': {
        /* v29：数量改由调用处的输入框决定，这里回退 1（该入口在宝物详情弹窗里） */
        var uf = el.getAttribute('data-qty-from');
        GAME.doUseItem(el.dataset.item,
          el.dataset.gen || ui._itemGen || ((GAME.state.generals[0] || {}).id),
          uf ? ui.qtyValueOf(uf) : 1);
        break;
      }

      /* 点选控件（v22 · 需求 1：全站不用下拉框）
         v45 例外：**城市切换**改用原生 `<select>`（见上面的 change 监听）——
         可选项会随游戏进程增长，窄侧栏里 chips 折行反而更占地方。
         除它之外仍然不用下拉框。 */
      /* v59：出征战术（练兵场入口 / 点选 / 恢复默认） */
      case 'open-tactic': ui.openTacticModal(ui._expMode === 'raid' ? 'raid' : 'occupy'); break;
      /* v89.136（老板 4）：出征战术细分小页切换（掠夺 / 占领） */
      case 'exp-tac-sub': ui._expTac = (el.dataset.v === 'raid') ? 'raid' : 'occupy'; GAME.refreshView(); break;
      /* v60（需求 4）：城市面板与城市间调拨 ——
         地图上点自家城市先弹面板（不直接进城），面板里再进 / 运 / 派 / 改名。
         chips 一律"只切 class + 写选择"，需要刷新数字的走 ui.syncTransportEst。 */
      /* v91.28（老板）：侧栏「星球」下拉 —— **只切换本栏查看的城市清单**（本地筛选），
         不 enterPlanet、不重建球面、不改变地图（城市管理 / 地图管理解耦）。 */
      /* v91.37（老板）：「切换星球时，切换到该星球所在的**主城**；然后旋转城市，可以切换
         该星球所在的其他城市」——
         星球框不再只是"筛选城市清单"，而是**真正进入该星球**并落在其主城上
         （主城 = s.mainCityId 且属该星；否则该星球分片首城）。
         实现复用已有的 enterPlanet + ui.setCity（与「跨星球选城」同一套出口）：
         enterPlanet 载该星球分片、把 activePlanet 指过去（地图保持不动）；setCity 切到该城主城。 */
      case 'switch-planet': {
        var _spid = Number(el.value);
        ui._swPlanetId = _spid;
        var _actPid = GAME.state.activePlanet || 0;
        if (_spid && _spid !== _actPid && GAME.enterPlanet) {
          var _keepMapP = GAME.state.mapPlanetId;
          GAME.enterPlanet(_spid);
          /* enterPlanet 后 s.cities 即该星球的城市（分片已载）；主城 = 该星 mainCityId，缺省首城。 */
          var _mc = GAME.mainCityOf && GAME.mainCityOf();
          var _cities = GAME.state.cities || [];
          if (!_mc || !_cities.some(function (x) { return x.id === _mc.id; })) _mc = _cities[0] || null;
          if (_mc) ui._cityId = _mc.id;
          /* 地图仍是原来在看的那颗星（切星球不改变地图）。 */
          if (_keepMapP != null && _keepMapP !== GAME.state.mapPlanetId && GAME.setMapPlanet) GAME.setMapPlanet(_keepMapP);
          ui._swPlanetId = _spid;    /* enterPlanet 会复位，重新钉住 = 展示该星球城市清单 */
          GAME.refreshAll();
        }
        ui.renderSide();
        break;
      }
      case 'city-enter': {
        ui._swPlanetId = null;   /* v91.28：进某城 → 侧栏星球筛选复位到该城所在星球 */
        var ceId = el.dataset.city, ceC = GAME.cityById(ceId);
        if (!ceC) { ui.toast('城市不存在'); break; }
        /* v89.166（老板）：「城市菜单界面应关闭，直接显示城内大界面」——
           改前本 case **没有任何关闭调用**（取证：closeModal x0），点了"进入城市"
           弹窗仍盖在城内视图上，玩家得手动再关一次。
           出口用 closeAllModals（清栈 + 完整关闭 · 与「基因实验室关闭键 / 开练兵场」同款）——
           "进入城市"的语义 = 离开全部菜单回主界面，单层/多层栈都关干净。 */
        ui.closeAllModals();
        ui.setCity(ceId);
        /* v89.138（老板 2）：「进入城市，**直接进入该城的城内界面**」——
           改前只切了"当前城"、视图还停在地图上（玩家看不出"进去了"）。 */
        ui.setView('city');
        GAME.refreshAll();
        ui.toast('已进入 ' + ceC.name);
        break;
      }
      /* v89.103（老板「资源运输应当采用出征界面」）：本城「资源运输」按钮
         → 直接开出征界面（选目标 = 另一座己方城市），在那里填兵力与辎重。
         旧面板（ui.openTransport）整条退场 —— 那个"点运输报城市不存在"的老 bug
         也随之消失（见 ui.js 里的退役注释）。 */
      case 'city-transport': {
        var _ctFrom = GAME.currentCity();
        var _ctTo = el.dataset.city;
        if (!_ctFrom || !_ctTo || _ctTo === _ctFrom.id) { ui.toast('请选择另一座己方城市'); break; }
        /* v89.138：「运输」入口 —— 同一出征界面 + 押运提示 */
        ui.openExpModal({ kind: 'own', id: _ctTo }, { hint: 'cargo' });
        break;
      }
      /* v89.93（整改 E11）：度支归集（跨城资金调剂）—— 结果用 toast 回执 */
      /* ⛔ v89.138（老板 2）：case budget-gather（度支归集）与 case city-dispatch
         （英雄派遣面板）整条退役 —— 见 ui.js / domain.js 的同款墓碑。 */
      case 'city-dispatch-exp':
        /* v89.138（老板 2）：「派遣」—— 与「运输」同进出征界面（本境调运），
           入口提示不同：派遣 = 兵/将随军入城（可不带货）。 */
        ui.openExpModal({ kind: 'own', id: el.dataset.city }, { hint: 'dispatch' });
        break;
      /* v89.95（A1）：节钺扩编（每城 +1 建造位，至多 2 次）—— 结果 toast + 重开面板
         v89.132：改走统一出口 GAME.jieyueExpand（city/xc/gen 三族共用一套判据） */
      case 'jieyue-expand': {
        var _heR = GAME.jieyueExpand('city', el.dataset.city);
        ui.toast((_heR.ok ? '🪓 ' : '⚠️ ') + _heR.msg);
        if (_heR.ok) {
          GAME.refreshAll();
          var _heC = GAME.cityById(el.dataset.city);
          if (_heC) ui.openCityPanel(_heC);
        }
        break;
      }
      /* v89.132（老板「节钺设计再开拓一下」）：练兵场扩编 / 招揽人才 / 节钺面板 */
      case 'jieyue-xc': {
        var _jxR = GAME.jieyueExpand('xc', el.dataset.city);
        ui.toast((_jxR.ok ? '🪓 ' : '⚠️ ') + _jxR.msg);
        /* v89.133：入口在「军务 · 出征」页 —— refreshAll 重绘当前视图即可 */
        if (_jxR.ok) GAME.refreshAll();
        break;
      }
      /* v89.133（v89.128 第二批第 9/11 条）：出征页 —— 选目标 / 进军队行动 / 练兵选将 */
      /* v89.142（老板 2）：目标分 5 类、每类一个下拉 —— 选中项**落库**（ui._actPick），
         提交端读同一个出口（ui.actPickOf）—— 不许"看着像选中、提交时另算一个"。 */
      /* v89.144（老板 4）：选定后**立刻 live 刷新**（下方「当前目标 / 进入军事行动」随之更新）；
         空首项 = 取消选择（该行选回空 → 清空 _actPick）；
         在**另一行**选择 → 原来那一行自动回到空（_actPick 只有一份，渲染读同一出口）。 */
      /* v91.76（老板）：「其他目标」弹窗（仅本星球、按类型） */
      case 'exp-target-pick': ui.openExpTargetPicker(); break;
      case 'exp-target-set': {
        var _etg = el.dataset.kind;
        var _eid = el.dataset.id, _eci = Number(el.dataset.ci);
        var _tg76;
        if (_etg === 'own') _tg76 = { kind: 'own', id: _eid };
        else if (_etg === 'city') _tg76 = { kind: 'city', id: _eid };
        else if (_etg === 'wild') _tg76 = { kind: 'wild', ci: _eci, pid: GAME.curPid() };
        else if (_etg === 'fort') _tg76 = { kind: 'fort', ci: _eci, pid: GAME.curPid() };
        else if (_etg === 'wonder') _tg76 = { kind: 'wonder', pid: GAME.curPid() };
        if (_tg76) { ui.closeAllModals(); ui.openExpModal(_tg76); }
        break;
      }
      case 'exp-act-pick': {
        var g144 = el.dataset.grp || '';
        if (el.value === '') {
          if (ui._actPick && ui._actPick.grp === g144) ui._actPick = null;
        } else {
          ui._actPick = { grp: g144, idx: Number(el.value) || 0 };
        }
        GAME.refreshView();
        break;
      }
      case 'exp-act-go': {
        var _pk142 = ui.actPickOf();
        if (!_pk142) { ui.toast('请先选择目标'); break; }
        ui.openExpModal(_pk142.tg);
        break;
      }
      /* ⛔ v89.136 移除：'xc-gen-pick'（练兵选将）—— 随练兵块退役。 */
      case 'jieyue-gen': {
        var _jgR = GAME.jieyueExpand('gen', el.dataset.city);
        ui.toast((_jgR.ok ? '🪓 ' : '⚠️ ') + _jgR.msg);
        if (_jgR.ok) { GAME.refreshAll(); ui.openHostel(); }
        break;
      }
      case 'open-jieyue': ui.openJieyue(); break;
      /* v89.93（整改 E14）：资质晋升 —— 走既有出口 systems.useItem（rank_up 分支） */
      case 'gen-rankup': {
        var ruR = GAME.systems.useItem(el.dataset.item, el.dataset.gen);
        ui.toast((ruR.ok ? '🧬 ' : '') + ruR.msg);
        if (ruR.ok) { GAME.refreshAll(); }        /* 档案页随刷新重绘（晋升行自动更新） */
        break;
      }
      /* ⛔ v89.138（老板 2）：「去掉改名菜单」——城市面板的改名入口退役；
         改名功能不丢：政务厅格面板的「📝 修改城名」（open-rename-city）仍在。 */
      /* v67（老板）：放弃城市 —— 先二次确认（不可逆），确认后走 GAME.abandonCity
         （业务侧照 CITY_SCOPED 表批量清理，界面不自己动数据）。 */
      case 'city-abandon-ask': ui.openAbandonCityAsk(el.dataset.city); break;
      /* v89.138（老板 2）：弃城**两段确认** —— 第一次点"上膛"（改文案 + 警告），
         再点一次才真的执行（执行仍走 GAME.abandonCity 同一出口）。 */
      case 'city-abandon-arm': {
        if (ui._abandonArm138 !== el.dataset.city) {
          ui._abandonArm138 = el.dataset.city;
          el.innerHTML = '⚠️ 再点一次 —— 永久失去该城（不可撤销）';
          ui.toast('⚠️ 危险操作：再点一次才真的放弃');
          break;
        }
        ui._abandonArm138 = null;
        var acR2 = GAME.abandonCity(el.dataset.city);
        ui.toast(acR2.msg);
        if (acR2.ok) { ui.closeModal(); GAME.refreshAll(); }
        else { ui.openAbandonCityAsk(el.dataset.city); }
        break;
      }
      /* ⛔ v89.141（复核）：`city-abandon-do` 残余 case 删除 ——
         v89.138 弃城改两段确认后，执行已并入 `city-abandon-arm`（第二次点击），
         本 case 在界面查无触发点（audit ② 报"不可达分支"）。 */
      /* ⛔ v89.103：旧运输面板的 tr-to / tr-key / tr-pct / tr-do 四个动作整条退场
         （面板已由出征界面取代，见 city-transport 与 ui.expCargoHTML）。 */
      /* v89.103（老板「资源运输应当采用出征界面」）：辎重区动作
         · cg-max   = 该项"全"（实有量与余下运力的较小者）
         · cg-clear = 清空五项（改走别的货） */
      case 'cg-max': ui.cgFillMax(el.dataset.k); break;
      case 'cg-clear': ui.cgClear(); break;
      /* ⛔ v89.138（老板 2）：case dp-gen / dp-to / dp-do 随「英雄派遣」面板整条退役。 */
      /* v60（需求 5）：名城专属选项（征调 / 犒军 / 建制）——
         执行后重开面板，冷却与代价措辞随新状态刷新。 */
      case 'city-opt': {
        var coR = GAME.doCityOpt(el.dataset.city, el.dataset.opt);
        ui.toast(coR.msg);
        if (coR.ok) { GAME.refreshAll(); ui.openCityPanel(GAME.cityById(el.dataset.city)); }
        break;
      }
      /* v89.177（老板「政务厅界面…鼓舞民心 / 消减民怨」）：两个安抚措施（每日一次 · 耗旧币） */
      case 'hearts-boost':
      case 'hearts-soothe': {
        var hId177 = name === 'hearts-soothe' ? 'soothe' : 'boost';
        var hR177 = GAME.doHeartsAction(hId177);
        ui.toast(hR177.msg);
        if (hR177.ok) GAME.refreshAll();
        break;
      }
      /* v90.97（老板）：行政菜单 —— 左栏分级树（星球展开 / 选城） */
      case 'adm-planet-toggle': {
        ui._admOpen = ui._admOpen || {};
        var _apid = el.dataset.pid;
        ui._admOpen[_apid] = !ui._admOpen[_apid];
        if (ui.view === 'admin') GAME.refreshView();
        break;
      }
      /* v91.14（老板）：「星球可以命名」—— 星球名右侧 ✎ 打开命名窗。 */
      case 'adm-planet-rename': ui.openPlanetRename(Number(el.dataset.pid)); break;
      /* v91.22（老板 2）：行政·野地「详情」→ 该野地单独管理界面（若在他星先切过去）。 */
      case 'adm-wild-open': {
        var _awPid = Number(el.dataset.pid);
        var _awAct = GAME.activePlanetOf ? GAME.activePlanetOf() : null;
        if (_awAct && _awPid !== _awAct.id) { GAME.enterPlanet(_awPid); }
        var _awCi = Number(el.dataset.ci);
        ui.closeAllModals();
        ui.setView('map');
        ui.openLandModalCi(_awCi);   /* 已占野地 → 单独管理界面（派驻/增援/召回/采集/出兵/筑城…） */
        break;
      }
      case 'do-rename-planet': {
        var _rpn = document.getElementById('rename-planet-input');
        var _rpr = GAME.renamePlanet(ui._renamePid, _rpn ? _rpn.value : '');
        ui.toast(_rpr.msg);
        if (_rpr.ok) { ui.closeAllModals(); GAME.refreshAll(); }
        break;
      }
      case 'adm-city-pick': {
        ui._admSel = { pid: el.dataset.pid, cityId: el.dataset.city };
        if (ui.view === 'admin') GAME.refreshView();
        break;
      }
      /* v91.04（老板）：右栏分类清单点选（管理英雄/据点/野地/在建/招募/研究/已研） */
      case 'adm-cat-pick': {
        ui._admCat = el.dataset.cat;
        if (ui.view === 'admin') GAME.refreshView();
        break;
      }
      case 'adm-city-enter': {
        /* v90.97（老板）：从行政树**进入该城** —— 城市界面切到该城所在星球
           （跨星球则换 activePlanet + 分片；星球一致则只切当前城）。 */
        var aePid = Number(el.dataset.pid), aeCid = el.dataset.city;
        var aeAct = GAME.activePlanetOf ? GAME.activePlanetOf() : null;
        if (aeAct && aePid !== aeAct.id) GAME.enterPlanet(aePid);
        ui.closeAllModals();
        ui.setCity(aeCid);
        ui.setView('city');
        GAME.refreshAll();
        var aeC = GAME.cityById(aeCid);
        ui.toast('已进入 ' + (aeC ? aeC.name : '城市'));
        break;
      }
      case 'tactic-set': {
        /* v89.133（第 13 条）：控件 chip → **select / checkbox** ——
           值分别读 el.value / el.checked；旧 chip 的「就地切 class」不再需要
           （原生控件自管选中态）。data-f：s=动作 · t=目标 · sortie=出城迎战。 */
        /* v89.136（老板 4）：tside 值域扩展 —— 'raid'/'occupy' = 出征细分表 */
        var _tRaw = el.dataset.tside;
        var tSide = (_tRaw === 'def' || _tRaw === 'raid' || _tRaw === 'occupy') ? _tRaw : 'atk';
        if (el.dataset.f === 'sortie') {
          var TT = GAME.tacticsOf(tSide)[el.dataset.troop] || {};
          var _sv = (el.tagName === 'INPUT') ? !!el.checked : !TT.sortie;
          GAME.setTactic(tSide, el.dataset.troop, { sortie: _sv });
          if (el.tagName !== 'INPUT') el.classList.toggle('on');
          break;
        }
        var tp = {};
        var _tv = (el.tagName === 'SELECT') ? el.value : el.dataset.v;
        if (el.dataset.f === 's') tp.s = _tv;
        else if (el.dataset.f === 't') tp.t = _tv;
        GAME.setTactic(tSide, el.dataset.troop, tp);
        break;
      }
      case 'tactic-reset': {
        var _rRaw = el.dataset.tside;
        var rSide = (_rRaw === 'def' || _rRaw === 'raid' || _rRaw === 'occupy') ? _rRaw : 'atk';
        var rrT = GAME.clearTactics(rSide);
        ui.toast(rrT.msg);
        /* 弹窗里点的 → 重开弹窗；页面内嵌的 → 就地重绘视图 */
        if (document.querySelector('#modal-root .tac-block')) ui.openTacticModal(rSide);
        else GAME.refreshView();
        break;
      }
      case 'chip-set': {
        ui.chipSet(el);
        var after = el.dataset.after;
        if (after === 'city') { ui.setCity(el.dataset.v); GAME.refreshAll(); }
        /* v77（老板）：资源生产入口退役 —— 开工率调整 UI（after='workrate'）一并下线，
           机制与取值保留在 state.workRate（默认 100%，产物照常计算）。 */
        else if (after === 'region') ui.setCreate();
        else if (after === 'zoom') GAME.doSetZoom(Number(el.dataset.v));
        /* v29（需求 5）：设置里的时间倍率/税率也改用同一套点选控件 */
        else if (after === 'timescale') GAME.doSetTimeScale(Number(el.dataset.v));
        else if (after === 'tax') GAME.doSetTax(Number(el.dataset.v));
        /* v151：战斗节奏（老板「战斗速度在设置里根本没有」）—— 观战开关与回合秒数。
           ⚠️ 这是**唯一写点**；battle 面板每帧读 settings.battleSec，不缓存。 */
        else if (after === 'battlewatch') GAME.doSetBattleWatch(el.dataset.v === '1');
        else if (after === 'battlesec') GAME.doSetBattleSec(Number(el.dataset.v));
        /* v151：出征面板「阵前斗将」—— 记在本场（不改设置） */
        else if (after === 'expduel') { ui._expDuel = el.dataset.v === '1'; ui.updateExpMarch && ui.updateExpMarch(); }
        /* v39（需求 1）：界面主题 —— 立即改 html[data-theme]，全站 CSS 变量随之切换 */
        else if (after === 'theme') GAME.doSetTheme(el.dataset.v);
        /* v29（需求 5）：自动出征参数（字段名走 data-k） */
        else if (after === 'automarch') GAME.doSetAutoMarch(el.dataset.k, el.dataset.v);
        /* v89.104（老板）：预算闸门 / 离线上限 / 音效开关 三块整体退役 ——
           对应分支随设置项一并删除（doSetAutoFin / doSetOfflineCap / doSetSfx 三个出口同去）。 */
        break;
      }

      /* 威望 */
      case 'promote': GAME.doPromote(); break;
      /* v89.93（整改 E5）：里程碑演出层关闭 */
      case 'moment-close': ui.momentClose(); break;

      /* v89.104（老板）：背包宝物「有使用对象」的道具 → 指路去对应界面（不就地使用） */
      case 'bag-go': {
        var _bv = el.dataset.view;
        if (_bv) ui.setView(_bv);
        ui.toast(el.dataset.msg || '请在该界面使用该道具');
        break;
      }
      /* 设置 */
      /* v89.104（老板）：税率 ±5%（侧栏就地调）—— 夹在 0~100、步长 5，走同一出口 doSetTax */
      case 'tax-step': {
        var _d5 = Number(el.dataset.d) || 0;
        var _cur5 = Math.round((GAME.state.tax || 0) * 100);
        var _next5 = Math.max(0, Math.min(100, Math.round((_cur5 + _d5) / 5) * 5));
        GAME.doSetTax(_next5);
        break;
      }
      case 'toggle-auto-upgrade': GAME.doToggleAutoUpgrade(); break;
      /* v89.115：自动化界面左右分栏 —— 左名单点选（只重绘本视图，不重开面板） */
      case 'auto-pick': ui._autoSel = el.dataset.key; GAME.refreshView(); break;
      /* v91.72（老板）：通用折叠块 —— 改展开态后重绘**当前弹窗**（保住滚动位）；
         无弹窗时退回整页重绘。 */
      case 'fold-toggle': {
        var _fk = el.dataset.fold;
        ui._foldOpen = ui._foldOpen || {};
        /* v151：账本「展开处理 →」= **强制展开**（不再取反）——
           否则已经展开的节点一下反而收起，玩家会以为按钮坏了。 */
        ui._foldOpen[_fk] = el.dataset.force ? true : !ui._foldOpen[_fk];
        var _snapFold = null;
        try { _snapFold = ui._liveSnap ? ui._liveSnap() : null; } catch (eF) {}
        if (ui._liveReopen && document.querySelector('.modal-mask')) {
          ui._liveRedraw = true;
          try { ui._liveReopen(); } finally { ui._liveRedraw = false; }
          try { if (_snapFold && ui._liveRestore) ui._liveRestore(_snapFold); } catch (eF2) {}
        } else {
          GAME.refreshView();
        }
        break;
      }
      case 'toggle-auto-heal': GAME.doToggleAutoHeal(); break;
      /* v89.190（老板 2）：自动征兵 —— 开关 / 数值设置（change 委托）/ 募兵面板入口 */
      case 'toggle-auto-train': GAME.doToggleAutoTrain(); break;
      case 'autotrain-set': {
        var _at190 = GAME.autoTrainSet(el.dataset.k, el.dataset.troop || '', el.value);
        if (_at190 && _at190.msg) ui.toast(_at190.msg);
        ui.renderView('auto');
        /* v89.191（上接「数值框不可填写」）：重绘会替换整页 DOM（焦点本会丢）——
           这里把焦点还给**同一个数值框**，连着改多个值不必重新点。桩环境无 focus 自动跳过。 */
        try {
          var _same191 = document.querySelector('#view-container input.at-num[data-k="' + el.dataset.k + '"]'
            + (el.dataset.troop ? '[data-troop="' + el.dataset.troop + '"]' : ''));
          if (_same191 && _same191.focus) _same191.focus();
        } catch (e191) { }
        break;
      }
      /* ⛔ v90.87（复核轮 · 零产品逻辑改动）：`go-auto-train` 整条退役。
         退役依据：全仓**零发射点**（audit「不可达分支」长期提示，v89.190 立 case 后从未接线）。
         能力未丢失：它只做「切到自动化视图的征兵页」，而该页已由自动化视图左名单的
         `auto-pick`（AUTO_ITEMS 的 train 项 → ui._autoSel='train'）完整覆盖。
         若日后要「从校场直达自动征兵」，重建此 case 并在校场面板挂同名动作即可（一行）。 */
      case 'toggle-auto-invasion': GAME.doToggleInvasionAccept(); break;   /* v89.118：外敌来犯 */
      case 'go-beacon': ui._marchTab = 'beacon'; ui.setView('marches'); break;   /* 自动化 → 警报页 */
      case 'forge-kind': ui.setForgeKind(el.dataset.k); break;
      /* ⛔ v89.204（老板 2）：`case 'forge-setinfo'` 随「套装效果一览」整条退役
         （面板 / 按钮 / 函数一起删，见 ui.js 墓碑；套装数据 DATA.SETS 仍在）。 */
      case 'toggle-auto-march': GAME.doToggleAutoMarch(); break;
      case 'toggle-auto-gather': GAME.doToggleAutoGather(); break;   /* v89.128：自动采集/收获 */
      case 'auto-march-once': GAME.doAutoMarchOnce(); break;
      /* v89.65（老板「自动出征精细化，根据现有出征界面形成弹窗」）：
         弹窗里的三个入口 —— 后端一字未改（仍走 doToggleAutoMarch / doAutoMarchOnce），
         这里只多做一步**就地重开弹窗**，让"今日次数 / 可派兵力 / 上次结果"立刻反映。
         两个入口（页面快速行 + 弹窗）共用同一份后端，不是两套逻辑。 */
      case 'open-auto-march': ui.openAutoMarch(); break;
      /* v91.84（老板「建立总体战力评估」）：军务总览 → 战力评估（将 / 兵 / 总体三块同屏）。 */
      case 'open-power': ui.openPower(); break;
      case 'am-toggle': GAME.doToggleAutoMarch(); ui.openAutoMarch(); break;
      case 'am-once': GAME.doAutoMarchOnce(); ui.openAutoMarch(); break;
      /* v91.36：自动探索（参考自动出征 · 不设固定英雄）。 */
      case 'toggle-auto-explore': GAME.doToggleAutoExplore(); break;
      case 'auto-explore-once': GAME.doAutoExploreOnce(); break;
      case 'open-auto-explore': ui.openAutoExplore(); break;
      case 'ae-toggle': GAME.doToggleAutoExplore(); ui.openAutoExplore(); break;
      case 'ae-once': GAME.doAutoExploreOnce(); ui.openAutoExplore(); break;
      /* v92.4：幸存者营地交涉（招募 / 洗劫）—— 两条路选一条，选完就结束。 */
      case 'camp-act': GAME.doCampAct(el.getAttribute('data-ci'), el.getAttribute('data-mode')); break;
      /* v92.7：遗迹翻找（两个翻法互斥，翻一次就没了） */
      /* ⛔ v158.25：`ruin-act`（遗迹翻找）随 DATA.RUIN 一起退役 —— 玩家遇不到的入口不算入口。 */
      /* v92.9：斗将（向势力代将叫阵 · 招式心理战） */
      case 'duel-with':
        if (el.getAttribute('data-reset')) ui._duel = null;
        ui.openDuel(el.getAttribute('data-fid'));
        break;
      case 'duel-move': ui.openDuel(ui._duel && ui._duel.fid, el.getAttribute('data-mv')); break;
      /* v92.11：向势力纳贡（交资源换它停几个月） */
      case 'faction-tribute': GAME.doFactionTribute(el.getAttribute('data-fid')); break;
      /* v92.17：结盟 / 挑拨（B2 补完） */
      case 'faction-ally': GAME.doFactionAlly(el.getAttribute('data-fid')); break;
      case 'faction-incite': GAME.doFactionIncite(el.getAttribute('data-fid')); break;
      /* v144.5（B2「打」）：宣战 —— 之后按月来犯（真战斗）。 */
      case 'faction-war': GAME.doFactionWar(el.getAttribute('data-fid')); break;
      /* v93.2 / v93.3：村社互动 · 拓荒队出发 */
      case 'village-act': GAME.doVillageAct(el.getAttribute('data-ci'), el.getAttribute('data-vm')); break;
      case 'convoy-send': GAME.doConvoySend(el.getAttribute('data-ck'), el.getAttribute('data-n')); break;
      case 'open-convoy': ui.openConvoyModal(); break;
      /* v93.5：推平城外棚户（把人赶走 —— 民心回来点，名声记一笔 cruelty） */
      case 'shanty-clear': GAME.doClearShanty(el.getAttribute('data-cid')); break;
      /* ============================================================
       * v94.1：世界的账本 —— 六层世界（温度/云/污染/竞争者/补给/残页）
       * ------------------------------------------------------------
       * 四个动作都走模块自己的出口（不在这里写业务），
       * 失败原因由模块返回 msg，界面只负责显示。
       * ============================================================ */
      case 'open-world': ui.openWorldPanel(); break;
      case 'world-warm': (function () {
        var r = GAME.climate ? GAME.climate.warm(GAME.city.byId(el.getAttribute('data-cid'))) : { msg: '温度系统未加载' };
        ui.toast(r.msg); ui.openWorldPanel();
      })(); break;
      case 'world-clean': (function () {
        var r = GAME.taint ? GAME.taint.clean(GAME.city.byId(el.getAttribute('data-cid'))) : { msg: '污染系统未加载' };
        ui.toast(r.msg); ui.openWorldPanel();
      })(); break;
      case 'world-drive': (function () {
        var r = GAME.rival ? GAME.rival.drive(el.getAttribute('data-rid'), GAME.currentCity() && GAME.currentCity().id)
          : { msg: '竞争者系统未加载' };
        ui.toast(r.msg); ui.openWorldPanel(); GAME.refreshView();
      })(); break;
      case 'relic-pick': (function () {
        var r = GAME.relic ? GAME.relic.pick(el.getAttribute('data-tid')) : { msg: '残页系统未加载' };
        ui.toast(r.msg); ui.openWorldPanel();
      })(); break;
      /* ============================================================
       * v95：玩法台 —— 每个按钮都真的改变状态
       * ============================================================ */
      case 'vet-treat': (function () {
        var r = GAME.veteran ? GAME.veteran.treat(el.getAttribute('data-cid')) : { msg: '未加载' };
        ui.toast(r.msg); ui.openWorldPanel(); GAME.refreshView();
      })(); break;
      case 'unrest-calm': (function () {
        var r = GAME.unrest ? GAME.unrest.calm(GAME.city.byId(el.getAttribute('data-cid'))) : { msg: '未加载' };
        ui.toast(r.msg); ui.openWorldPanel();
      })(); break;
      case 'works-build': (function () {
        var r = GAME.tower ? GAME.tower.build(GAME.city.byId(el.getAttribute('data-cid')), el.getAttribute('data-kind'))
          : { msg: '未加载' };
        ui.toast(r.msg); ui.openWorldPanel(); GAME.refreshView();
      })(); break;
      case 'works-repair': (function () {
        var r = GAME.tower ? GAME.tower.repair(GAME.city.byId(el.getAttribute('data-cid'))) : { msg: '未加载' };
        ui.toast(r.msg); ui.openWorldPanel();
      })(); break;
      case 'delve-start': (function () {
        var c = GAME.city.byId(el.getAttribute('data-cid'));
        var g = (GAME.guardGeneralOf && GAME.guardGeneralOf(c)) || (GAME.state.generals || [])[0];
        if (!g) { ui.toast('没有可以派的英雄'); return; }
        var r = GAME.delve ? GAME.delve.start([g.id], c && c.id, 300) : { msg: '未加载' };
        ui.toast(r.ok ? (g.name + '带人下地了。' ) : r.msg);
        ui.openWorldPanel();
      })(); break;
      case 'delve-push': (function () {
        var r = GAME.delve ? GAME.delve.push() : { msg: '未加载' };
        ui.toast(r.ok ? r.ev.msg : r.msg); ui.openWorldPanel();
      })(); break;
      case 'delve-retreat': (function () {
        var r = GAME.delve ? GAME.delve.retreat() : { msg: '未加载' };
        ui.toast(r.msg); ui.openWorldPanel(); GAME.refreshView();
      })(); break;
      /* ⛔ v2026-10-31（老板）：顶栏不再折叠 —— 「更多」展开/收起入口整条退役（按钮/CSS/main.js 此 case 一并删除，不残留死动作）。 */
      case 'deck-toggle': (function () {
        var r = GAME.deck ? GAME.deck.toggle(el.getAttribute('data-card')) : { msg: '未加载' };
        ui.toast(r.msg); ui.openWorldPanel();
      })(); break;
      case 'wonder-keep': (function () {
        var c = GAME.currentCity();
        var r = GAME.wonderwar
          ? GAME.wonderwar.keep(+el.getAttribute('data-pid'), 500, c && c.id)
          : { msg: '奇观系统未加载' };
        ui.toast(r.msg); ui.openWorldPanel(); GAME.refreshView();
      })(); break;
      case 'wonder-pull': (function () {
        var r = GAME.wonderwar ? GAME.wonderwar.pull(+el.getAttribute('data-pid'))
          : { msg: '奇观系统未加载' };
        ui.toast(r.msg); ui.openWorldPanel(); GAME.refreshView();
      })(); break;
      case 'skill-arm': (function () {
        var r = GAME.setskill ? GAME.setskill.arm(el.getAttribute('data-sid')) : { msg: '未加载' };
        ui.toast(r.msg); ui.openWorldPanel();
      })(); break;
      /* ============================================================
       * v157v（老板：「应该区分战略模式和建造模式…下方的"建造"按钮改为
       *        建造模式、战略模式切换按钮」）
       * ------------------------------------------------------------
       * 模式是**显式状态**（M.mode），不跟相机高度绑定：
       *   战略 = 六边形坐标，悬停出地块情报；
       *   建造 = 四边形坐标，只铺方格，底部出物品/工具/背包栏。
       * 切换后只改按钮文字 + 栏的显隐，不整页重绘（重绘会打断相机）。
       * ============================================================ */
      case 'mode-toggle': (function () {
        var m3 = GAME.map3d;
        if (!m3 || !m3.setMode) { ui.toast('地图未就绪'); return; }   /* ⚠️ IIFE 内不能 break */
        var next = (m3.mode === 'build') ? 'strategy' : 'build';
        var got = m3.setMode(next);
        var isB = (got === 'build');
        var bEl = document.querySelector('[data-action="mode-toggle"]');
        if (bEl) {
          bEl.textContent = isB ? '🌐 战略' : '🧱 建造';
          bEl.classList.toggle('gold', isB);
          bEl.title = isB ? '回到战略模式（大地图：领地 · 迷雾 · 城市）'
                          : '进入建造模式（四边形建造格 · 物品 / 工具 / 背包）';
        }
        var barEl = document.getElementById('build-bar');
        if (barEl) barEl.hidden = !isB;
        /* v157.18：进建造模式时把物品页签真正填满（原来这 8 个槽是空的） */
        if (isB && ui.renderBuildBar) ui.renderBuildBar('item');
        ui.toast(isB ? '🧱 建造模式 · 只认四边形格（悬停选格）' : '🌐 战略模式 · 六边形地块');
      })(); break;
      /* ⛔ v158.20（老板「去掉人物模式 · 只提示人物位置」）：`case 'follow-toggle'` 整条退役 ——
         底栏按钮与 Tab 键都已删，没人再触发"进入人物视角"。
         `setFollow` 本身保留：点城池进街区仍由它做相机接管（自动，不是玩家选的模式），
         只是地图上不再有"切视角"这个动作 —— 点哪，小人就走过去。 */
      case 'bb-tab': (function () {
        var tb = el.closest ? el.closest('[data-action="bb-tab"]') : el;
        var tab = tb ? (tb.getAttribute('data-bbtab') || 'item') : 'item';
        var all = document.querySelectorAll('.bb-tab');
        for (var i = 0; i < all.length; i++) all[i].classList.toggle('on', all[i] === tb);
        var hEl = document.getElementById('bb-hint');
        if (hEl) hEl.textContent = (tab === 'item' ? '物品：按住左键连铺 · 右键放下'
          : (tab === 'plant' ? '建筑：点采集场 → 点资源地，自动配建筑并排队施工'
            : (tab === 'tool' ? '工具：点 ⛰ 整平，然后按住左键在地面拖动' : '背包：已放置物一览')));
        /* v157.15：工具页签换成整平工具组（只重写 #bb-slots，不动 canvas） */
        if (ui.renderBuildBar) ui.renderBuildBar(tab);
      })(); break;
      /* ============================================================
       * v157.15：整平工具（老板「增加一个地面平整功能」）
       *   tool-pick      选中/收起整平铲子
       *   terrace-lv     目标层 ±1（1 层 = TERRACE_H 米）
       *   terrace-none   显示当前层
       *   terrace-clear  切到"复原"刷（走过的格恢复自然地形）
       * ============================================================ */
      case 'tool-pick': (function () {
        var M = GAME.map3d;
        if (!M || !M.setTool) return;
        var tb = el.closest ? el.closest('[data-tool]') : el;
        var tool = tb ? (tb.getAttribute('data-tool') || '') : '';
        var next = (M.TOOL === tool) ? M.TOOL_NONE : tool;
        M.setTool(next);
        /* 同理：拿铲子 = 放下物品（否则点下去到底是刷地还是放置，说不清） */
        if (next !== M.TOOL_NONE && ui._placeItem) {
          ui._placeItem = null;
          if (M.clearGhost) { M.clearGhost(); M._ghostCi = -1; M._ghostIJ = null; }
          if (ui.renderBuildBar) ui.renderBuildBar('item');
        }
        /* v158.43：拿铲子 = 放下采集场工具（一只手只能拿一样） */
        if (next !== M.TOOL_NONE && ui._plantTool) { ui._plantTool = false; ui._plantId = ''; }
        M._terraceErase = false;
        if (ui.renderBuildBar) ui.renderBuildBar('tool');
        var h1 = document.getElementById('bb-hint');
        if (h1) h1.textContent = (next === M.TOOL_TERRACE)
          ? ('整平：按下的那一格决定台面高度（' + M.TERRACE_TARGET + ' 层）· 按住左键拖动，走过的格自动削/填平')
          : '工具：点 ⛰ 整平，然后按住左键在地面拖动';
        ui.toast(next === M.TOOL_TERRACE ? '⛰ 整平已启用 —— 目标第 ' + M.TERRACE_TARGET + ' 层' : '已收起整平工具');
      })(); break;
      case 'terrace-lv': (function () {
        var M = GAME.map3d;
        if (!M || !M.terraceLevel) return;
        var b = el.closest ? el.closest('[data-action="terrace-lv"]') : el;
        var d = b ? Number(b.getAttribute('data-d') || 0) : 0;
        M.terraceLevel(d);
        M._terraceErase = false;
        if (ui.renderBuildBar) ui.renderBuildBar('tool');
        var h2 = document.getElementById('bb-hint');
        if (h2) h2.textContent = '整平目标：第 ' + M.TERRACE_TARGET + ' 层（' + M.TERRACE_TARGET + ' 米）· 拖动地面刷平';
      })(); break;
      case 'terrace-none': (function () {
        var M = GAME.map3d;
        if (!M) return;
        ui.toast('目标层：第 ' + M.TERRACE_TARGET + ' 层（每层 ' + (GAME.TERRACE_H || 1) + ' 米）· 已整平 '
          + ((GAME.terrain && GAME.terrain.count) ? GAME.terrain.count() : 0) + ' 格');
      })(); break;
      case 'terrace-brush': (function () {
        var M = GAME.map3d;
        if (!M) return;
        M.TERRACE_BRUSH = (((M.TERRACE_BRUSH | 0) + 1) % 3);
        if (ui.renderBuildBar) ui.renderBuildBar('tool');
        var _bs = (M.terraceBrushSize ? M.terraceBrushSize() : 1);
        var hb = document.getElementById('bb-hint');
        if (hb) hb.textContent = '整平笔刷：' + _bs + ' 格（' +
          (M.TERRACE_BRUSH === 0 ? '单格，修边用' : (M.TERRACE_BRUSH === 1 ? '1 环，推平一块地' : '2 环，大范围推平')) + '）';
        ui.toast('◍ 笔刷 ' + _bs + ' 格');
      })(); break;
      case 'place-rot-hand': (function () {
        var M = GAME.map3d;
        if (!M || !ui._placeItem) return;
        M.PLACE_YAW = ((M.PLACE_YAW || 0) + 45) % 360;
        if (M._ghostIJ && M.ghost) M.ghost(ui._placeItem, M._ghostIJ[0], M._ghostIJ[1], M.PLACE_YAW);
        if (ui.renderBuildBar) ui.renderBuildBar('item');
        ui.toast('↻ 朝向 ' + M.PLACE_YAW + '°');
      })(); break;
      case 'terrace-clear': (function () {
        var M = GAME.map3d;
        if (!M) return;
        M.setTool(M.TOOL_TERRACE);
        M._terraceErase = true;
        if (ui.renderBuildBar) ui.renderBuildBar('tool');
        var h3 = document.getElementById('bb-hint');
        if (h3) h3.textContent = '复原：按住左键拖过要还原的格子（恢复自然地形）';
        ui.toast('↩ 复原刷 —— 拖过的格恢复自然地形');
      })(); break;
      /* v158.39：采集场快建 —— 建造模式里也能"拿建筑 → 点地 → 施工"。
         v158.43（老板「把可建造的 4 个资源建筑分开提供」）：支持指定建筑 id
         （data-plant），不指定 = 通用"智能匹配"（按资源类型自动反查）。 */
      case 'plant-pick': (function () {
        var M = GAME.map3d;
        var _pid3 = el.closest ? el.closest('[data-plant]') : el;
        var _want = _pid3 ? (_pid3.getAttribute('data-plant') || '') : '';
        /* 再点同一个建筑 = 放下；点另一个 = 换手上拿的 */
        var _same = (_want && ui._plantTool && ui._plantId === _want);
        var _nowOn = _same ? false : true;
        ui._plantTool = _nowOn;
        ui._plantId = _nowOn ? (_want || '') : '';
        if (ui._plantTool) {
          ui._placeItem = null;
          if (M && M.setTool) M.setTool(M.TOOL_NONE);
          if (M && M.clearGhost) M.clearGhost();
        }
        if (M && M.gridHighlight) M.gridHighlight(null);
        if (ui.renderBuildBar) ui.renderBuildBar('plant');
        var _ebN = (_want && DATA.EXT_BUILDINGS && DATA.EXT_BUILDINGS[_want]) ? DATA.EXT_BUILDINGS[_want].name : '';
        ui.toast(ui._plantTool
          ? (_ebN ? ('🔨 手上拿着「' + _ebN + '」—— 点对应的资源地施工（右键放下）')
                  : '已拿采集场 —— 点资源地就按资源类型自动施工（右键放下）')
          : '已放下建筑工具');
      })(); break;
      case 'bb-slot':
        ui.toast('建造格还没接物品：下一步做"选物品 → 点格落地"');
        break;
      /* v92.240k：地块放置物 —— 物品栏 / 拿在手上 / 收工 / 旋转 / 拆除。
         落位本身在 M.pickAt（map3d.js）：手上拿着东西时点格 = 放下。 */
      case 'place-open': ui.openPlacePanel(); break;
      case 'place-pick': {
        var _pid2 = el.getAttribute('data-item');
        if (!GAME.place || !GAME.place.item(_pid2)) { ui.toast('没有这种东西可放'); break; }
        ui._placeItem = (ui._placeItem === _pid2) ? null : _pid2;    /* 再点一次同一件 = 放下 */
        ui._plantTool = false;                                    /* 一只手只能拿一样 */
        ui._plantId = '';                                         /* v158.43：手持建筑 id 一并清 */
        /* 一只手只能拿一样：拿物品就把铲子收起来，否则会出现"拿着树苗拖整平" */
        if (ui._placeItem && GAME.map3d && GAME.map3d.setTool) {
          GAME.map3d.setTool(GAME.map3d.TOOL_NONE);
          GAME.map3d._terraceErase = false;
        }
        if (GAME.map3d && GAME.map3d.clearGhost) { GAME.map3d.clearGhost(); GAME.map3d._ghostCi = -1; GAME.map3d._ghostIJ = null; }
        /* 选中态必须**当场重绘**：不重绘的话槽位看不出"哪件在手上"（实测 on=0） */
        if (ui.renderBuildBar) ui.renderBuildBar('item');
        var _nm2 = GAME.place.item(_pid2).name;
        ui.toast(ui._placeItem ? ('🧱 手上拿着「' + _nm2 + '」—— 点地图上的格子放下') : '已放下手上的东西');
        ui.closeModal();
        if (ui.renderMapCanvas) ui.renderMapCanvas();
        break;
      }
      case 'place-cancel': {
        /* v158.39：按钮 / 右键 / 快捷键都走同一个放下出口，不许各清一半。 */
        if (GAME.map3d && GAME.map3d.cancelHeldBuild) GAME.map3d.cancelHeldBuild();
        else { ui._placeItem = null; ui._plantTool = false; }
        if (ui.renderMapCanvas) ui.renderMapCanvas();
        break;
      }
      case 'place-rot': {
        var _kR = String(el.getAttribute('data-key') || '').split(',');
        var _rotR = (_kR.length === 2)
          ? GAME.place.rotate(+_kR[0], +_kR[1], 45)
          : { ok: false, msg: '这条是老存档的记录，先拆掉重放即可。' };
        ui.toast(_rotR.ok ? ('已转向 ' + _rotR.yaw + '°') : _rotR.msg);
        if (ui.renderMapCanvas) ui.renderMapCanvas();
        ui.openPlacePanel();
        break;
      }
      case 'place-up': {
        var _kU = String(el.getAttribute('data-key') || '').split(',');
        var _upR = (_kU.length === 2 && GAME.place.upgrade)
          ? GAME.place.upgrade(+_kU[0], +_kU[1])
          : { ok: false, msg: '这条是老存档的记录，先拆掉重放即可。' };
        ui.toast(_upR.ok ? ('已升级到 Lv' + _upR.lv) : _upR.msg);
        if (ui.renderMapCanvas) ui.renderMapCanvas();
        ui.openPlacePanel();
        break;
      }
      case 'place-rm': {
        var _kD = String(el.getAttribute('data-key') || '').split(',');
        var _rmR = (_kD.length === 2)
          ? GAME.place.remove(+_kD[0], +_kD[1])
          : { ok: false, msg: '这条是老存档的记录，先拆掉重放即可。' };
        ui.toast(_rmR.ok ? '已拆除' : _rmR.msg);
        if (ui.renderMapCanvas) ui.renderMapCanvas();
        ui.openPlacePanel();
        break;
      }
      /* v92.14：派将挑衅一座城（赢了那城守军胆寒 24 小时） */
      /* v92.240f：多将领 3v3 —— 选将 / 出战 / 放绝活 */
      case 'provoke-city': ui._provoke = null; ui._provokePick = []; ui._provokeStaOpen = null; ui._provokeNpc = ui._attackNpc; if (ui._provokeTimer) { clearTimeout(ui._provokeTimer); ui._provokeTimer = null; } ui.openProvoke(); break;
      case 'provoke-select': {
        var _gid = el.getAttribute('data-gid');
        if (el.getAttribute('data-locked')) { ui.toast('该将体力不足，无法出战'); break; }
        if (!ui._provokePick) ui._provokePick = [];
        var _pi = ui._provokePick.indexOf(_gid);
        if (_pi >= 0) ui._provokePick.splice(_pi, 1);
        else { if (ui._provokePick.length >= 3) { ui.toast('最多出战 3 将'); break; } ui._provokePick.push(_gid); }
        ui.openProvoke();
        break;
      }
      case 'provoke-start': {
        if (ui._provoke) break;
        var _Dp = DATA.DUEL || {}, _sel = (GAME.state.generals || []).filter(function (g) { return ui._provokePick.indexOf(g.id) >= 0; });
        if (!_sel.length) { ui.toast('请先选择出战英雄'); break; }
        ui._provokeStaOpen = {};
        _sel.forEach(function (g) { ui._provokeStaOpen[g.id] = GAME.staNow ? Math.max(0, GAME.staNow(g)) : (GAME.staMax ? GAME.staMax(g) : 100); });
        var _npc = ui._provokeNpc || ui._attackNpc;
        if (!_npc) { ui.toast('目标城已失效，请重新点城挑衅'); break; }
        var _enemy = GAME.battle.provokeEnemyGens(_npc);
        if (!_enemy.length) { ui.toast('该城并无守将，叫阵无人应'); break; }
        ui._provoke = { cid: _npc.id, seed: String(Date.now()), round: 0,
          me: GAME.battle.provokeLineup(_sel), him: GAME.battle.provokeLineup(_enemy),
          mi: 0, hi: 0, pendingSkill: false, log: [], over: false, winner: null, out: null };
        ui.openProvoke();
        ui._provokeTimer = setTimeout(ui._provokeTick, (_Dp.provokeAutoSpeed || 1100));
        break;
      }
      case 'provoke-skill': { if (ui._provoke && !ui._provoke.over) { ui._provoke.pendingSkill = true; ui.openProvoke(); } break; }
      case 'provoke-again': {
        if (ui._provokeStaOpen) (GAME.state.generals || []).forEach(function (g) { if (ui._provokeStaOpen[g.id] != null && GAME.setStaNow) GAME.setStaNow(g, ui._provokeStaOpen[g.id]); });
        ui._provoke = null; ui.openProvoke(); break;
      }
      /* v91.59（老板）：自动采购（逐商品补货到目标 · 每现实日上限内）。 */
      case 'toggle-auto-buy': GAME.doToggleAutoBuy(); break;
      case 'auto-buy-once': (function () { var r = GAME.autoBuyOnce(); ui.toast(r.msg); GAME.refreshView(); })(); break;
      case 'open-auto-buy': ui.openAutoBuy(); break;
      case 'ab-toggle': GAME.doToggleAutoBuy(); ui.openAutoBuy(); break;
      case 'ab-once': (function () { var r = GAME.autoBuyOnce(); ui.toast(r.msg); ui.openAutoBuy(); })(); break;
      /* v91.60（老板）：奇观建造 —— 选构件 / 放构件（点已建格=拆）。 */
      /* v91.71：空间站（卡牌船坞）—— 造舰 / 选舰 / 升级部件 / 拆解 */
      case 'sp-pick': ui.stationPick(el.dataset.class); break;
      case 'sp-build': ui.stationBuild(el.dataset.class); break;
      case 'sp-clear': ui._stationSel = null; ui.renderView('station'); break;
      case 'sp-ship': ui.shipPick(el.dataset.ship); break;
      case 'sp-part': ui.stationUpgradePart(el.dataset.part); break;
      case 'sp-scrap': ui.stationScrap(el.dataset.ship); break;
      /* v145（E 期）：星际投送 —— 选船 / 选目标星球 / 带人 / 启航 / 中止 / 去出征界面 */
      case 'ix-ship': ui.ixPickShip(el.dataset.ship); break;
      case 'ix-planet': ui.ixPickPlanet(el.dataset.pid); break;
      case 'ix-go': ui.ixGo(); break;
      case 'ix-cancel': ui.ixCancel(el.dataset.id); break;
      /* v151（老板「投送落地后就地操作」）：切到这颗星球并落到"能办事"的地方 ——
         有城 → 进那座城；只有锚地 → 打开锚地地块面板（面板里有「🏯 建城」，就地立城转正）。 */
      case 'ix-goto': {
        var _gp = Number(el.dataset.pid);
        var _go = function () {
          var c = GAME.colony && GAME.colony.cityAt ? GAME.colony.cityAt(_gp) : null;
          if (c) {
            ui.closeAllModals();
            try { ui.setCity(c.id); } catch (e0) {}
            ui.setView('city'); GAME.refreshAll();
            return;
          }
          var mo = GAME.colony && GAME.colony.mooringOf ? GAME.colony.mooringOf(_gp) : null;
          if (!mo) { ui.toast('这颗星球还没有落脚点'); return; }
          ui.closeAllModals();
          if (ui.view !== 'map') ui.setView('map');
          ui.openLandModalCi(mo.ci);
        };
        if (ui.switchPlanet && (GAME.planetsOf ? GAME.planetsOf() : []).length > 1) {
          ui.switchPlanet(_gp, _go);   /* 走读条屏（与星球下拉同一个入口） */
        } else _go();
        break;
      }

      case 'ix-exp': ui.closeAllModals(); ui.ixOpenExpedition(); break;
      /* 带人滑块：input 事件走动作表（与 zoom/train-count 同一分发），只记状态不重绘 */
      case 'ix-cols': ui._ixCols = Math.max(0, Number(el.value) || 0); break;
      /* 带兵数字框：只记状态（change 失焦才触发） */
      case 'ix-troop': ui.ixSetTroop(el.dataset.troop, el.value); break;
      /* v146（F 期）：深空远征 —— 选舰 / 选目标 / 编成 / 出港 / 召回 / 解散 */
      case 'ds-pick': ui.dsPick(el.dataset.ship); break;
      case 'ds-target': ui.dsTarget(el.dataset.id); break;
      case 'ds-form': ui.dsForm(); break;
      case 'ds-launch': ui.dsLaunch(el.dataset.id); break;
      case 'ds-cancel': ui.dsCancel(el.dataset.id); break;
      case 'ds-disband': ui.dsDisband(el.dataset.id); break;
      case 'ds-slot': ui.dsSlot(el.dataset.id, el.dataset.slot); break;
      /* v40：`case 'set-timescale'` / `case 'set-tax'` 已删 ——
         v22 起税率与倍率改走 `chip-set + data-after='tax'/'timescale'`，
         这两个旧分支在界面上查无触发点（audit 会一直报"不可达分支"）。 */
      /* v89.133（v89.128 第二批第 10 条）：「练兵场不要现在的界面功能，点击建筑功能
         直接进入'军务'界面」—— 练兵场面板退役，点建筑功能 = 切到军务视图。 */
      /* v89.140（老板 3）：「练兵场点击进入军务之后，应**关闭建筑菜单**，进入军务界面」——
         实测确实留在建筑菜单里（setView 只切中央视图，弹层仍在栈上）→ 先全关再切。 */
      case 'open-xiaochang': ui.closeAllModals(); ui.setView('marches'); ui._marchTab = 'over'; break;
      /* v89.80：练兵场练兵（演武 / 阅兵）—— 两者都改状态，落地后重开面板刷新可用态 */
      /* v89.133：练兵块迁到「出征战术」页尾 —— 重开面板改重绘当前视图 */
      /* ⛔ v89.136 移除：'xc-spar' / 'xc-review' —— 练兵（演武/阅兵）按老板第 4 条整组退役
         （域函数组墓碑见 domain.js；界面块墓碑见 ui.js 的 trainBlockHTML）。 */
      /* ⛔ v89.133 退役：'xiaochang-exp'（练兵场面板的「出兵地图」）—— 面板退役，
         出兵入口 = 地图点选 / 「军务 · 出征」页。 */
      case 'heal-wounded': GAME.doHeal(); break;


      /* 出征（城/野地） */
      case 'exp-open': GAME.doOpenExp(el.dataset.kind, el.dataset.mode); break;
      case 'fort-exp': GAME.doOpenFortExp(el.dataset.mode); break;
      case 'fort-goto': ui.mapCenterOn(Number(el.dataset.x), Number(el.dataset.y)); ui.toast('已定位 ' + GAME.map.coordText(+el.dataset.x, +el.dataset.y)); break;
      /* ⛔ v157.72（老板「地块统一一层菜单，不要加地块操作这一层」）：
         `cell-menu-detail / exp / dispatch / scout` 四个动作随「🗺 地块操作」
         中间菜单整条退役 —— `map3d.pickAt` 现在直达 `openCellPanel`。
         侦查入口没丢：详情面板的「🔭 侦查」走 `exp-open` + `mode=scout`。 */
      /* v89.193（老板 2）：前哨总览（入口：地图导航栏「🚩 前哨」/ 前哨面板） */
      case 'open-outposts': ui.openOutposts(); break;
      /* v156.52（老板「提供一个正位按钮（把球体摆正）」）：视角复位 = 南北轴竖直、
         北极在上、东南俯视，并清掉自由相机的视线偏移（否则球正了视线还歪着）。 */
      case 'map-reset': if (GAME.map3d && GAME.map3d.resetView) { GAME.map3d.resetView(); ui.toast('◎ 视角已摆正'); } break;
      /* ⛔ v158.63（老板「去除下方菜单"自转"」）：`case 'map-spin'` 整条退役 ——
         按钮没了，`GAME.map3d.setSpin / spinOn` 也一起退役（自转 = 世界常量
         12h/圈，见 map3d.SPIN_SEC）。留着这个 case 就是"界面上没有、代码里还在"。
      /* v89.195（老板 1）：前哨放手 —— 确认窗 → 红键一击执行（v89.156 口径：
         "弹窗出来的放弃按钮点击直接执行即可，本身已经是 2 次确认了"）。 */
      case 'fort-abandon-ask': ui.openFortAbandonAsk(Number(el.dataset.ci)); break;
      case 'fort-abandon-arm': {
        var fabR195 = GAME.abandonFort(Number(el.dataset.ci));
        ui.toast((fabR195.ok ? '🗑️ ' : '⚠️ ') + fabR195.msg);
        /* 放手成功后：关净全部弹层（确认窗 → 前哨面板/总览），回地图看新状态 */
        if (fabR195.ok) { ui.closeAllModals(); GAME.refreshAll(); ui.renderMapCanvas(); }
        break;
      }
      case 'fort-pick': {
        var ff = GAME.map.fortAt(Number(el.dataset.x), Number(el.dataset.y));
        if (ff) ui.openExpModal({ kind: 'fort', x: ff.x, y: ff.y }); else ui.toast('此处已无据点');
        break;
      }
      /* v89.58：出征方式已改下拉框（change 事件在 openExpModal 内挂），旧「exp-mode」动作退场
         （v89.86：本行不再写字面 data-action 模式 —— audit 的孤儿按钮扫描不剥注释，会被误报） */
      /* v89.144（老板 2）：行内「上限」—— 该兵种上限 = min(拥有, 总额度 − **其他行**已填)
         （唯一出口 ui.expTroopMaxOf；不限（无练兵场等）→ 拥有数）。
         分配顺序由玩家"点哪行"决定 —— 不再有全局一键分配（老板明确不要强兵优先之类约定）。 */
      case 'exp-max': {
        var ei = document.getElementById('exp-' + el.dataset.troop);
        if (ei) {
          var m144 = ui.expTroopMaxOf(el.dataset.troop, GAME.currentCity(), ui._expMode);
          var own144 = Number(ei.max) || 0;
          ei.value = m144;
          ui.updateExpMarch();
          /* 额度被别的兵种占满时明确说清（不然玩家看到"填 0"会以为按钮坏了） */
          ui.toast(m144 === 0 && own144 > 0
            ? '本次总额度已被其他兵种占满 —— 先清空其他行，再点「上限」'
            : '「' + ((DATA.TROOPS[el.dataset.troop] || {}).name || el.dataset.troop)
              + '」按上限填入 ' + U.fmt(m144) + ' 人');
        }
        break;
      }
      /* v89.144（老板 2）：行内「清空」—— 只清该兵种这一行（不影响其他兵种） */
      case 'exp-zero': {
        var zi = document.getElementById('exp-' + el.dataset.troop);
        if (zi) { zi.value = 0; ui.updateExpMarch(); }
        break;
      }
      case 'exp-confirm': GAME.doExpConfirm(); break;
      /* v151（老板「出征链 6~7 次点击 · 地图就是本体」）：**一键出征** ——
         目标 = 地图/面板上刚点的那一格；编成与主将读「自动出征」配置；
         没有配置就按驻军顺位取满、主将取本城空闲英雄。走同一条 march.dispatch。 */
      case 'onekey-march': GAME.doOneKeyMarch(el.dataset.ci, el.dataset.kind || 'wild'); break;
      /* ⛔ v156.15b：`mapbar-march / mapbar-scout / mapbar-detail` 三个动作随手势条一起撤除
         （老板：「这不是套娃吗」）。出征/侦查仍在各自面板里，一键出征仍是 `onekey-march`。 */
      /* v156.17（老板：「各颜色地块是啥意思」）：地形图例（色块从真实渲染色采样）。
         ⚠️ 入口在顶栏「更多」菜单，**不在地图上** —— 老板 v37 定过「地图不再输出标题/图例/提示」。 */
      case 'terr-legend': ui.openTerrainLegend(); break;
      /* v89.210：战前推演（出征前预演一场 · 与实战同源引擎、不落账） */
      case 'exp-sim': ui.openExpSim(); break;
      /* ⛔ v89.198（老板「清除战法这个玩法」）：战法三选动作整条退役（连 ui.setExpOps 一起清除）。 */
      /* ⛔ v89.150（老板 3）：`rep-prev / rep-next / rep-play / rep-jump`
         （战报「分回合回放」的逐帧/播放/关键帧控制）随该板块一并退役 —— 四个 case 全删。
         「沙盘回放」（open-sandbox → sd-* 系列动作）是另一个功能，不受影响。 */
      /* v89.52（老板：出征界面可用道具）：背包体力丹直接作用于所选主将，刷新道具条与预估，不关闭面板 */
      /* v89.156（老板 2）：可用道具收成下拉框 —— 动作由「按 item 直接点」改「读下拉选择」
         （旧 `exp-use-item` 的按钮形态随 chips 列表一并退役，不留双形态）。 */
      case 'exp-use-item-pick': {
        var _sv = document.getElementById('exp-item-sel');
        var _it = _sv ? _sv.value : '';
        if (!_it) { ui.toast('请先在下拉框选择道具'); break; }
        var _gs = document.getElementById('exp-gen');
        var _gid = (_gs && _gs.value) || ui._expGen || '';
        var _r = GAME.systems.useItem(_it, _gid);
        ui.toast(_r.msg || (_r.ok ? '已使用' : '使用失败'));
        if (_r.ok) { ui.refreshExpItems(); ui.updateExpMarch(); }
        break;
      }

      /* ⛔ v89.103：ic-troop / ic-gen / ic-res 三个动作随「城市间操作」面板一并退役 ——
         派驻军队/辎重/资源 → 出征界面选己方城市；派驻英雄 → 城市面板「英雄派遣」。 */
      case 'tm-to': ui.setTmTo(el.dataset.i, el.dataset.v); break;
      case 'tm-max': { var _tm = document.getElementById('tm-' + el.dataset.troop); if (_tm) _tm.value = _tm.max; break; }
      case 'tm-do': ui.doTroopMove(); break;

      /* v89.59（老板需求 6）：出征「方案」/「出征战术」预设（设置走弹窗，套用走下拉框） */
      case 'open-plan': {
        ui._planSnap = { troops: ui.expCurrentTroops(), tactics: U.deep(GAME.state.tactics || {}) };
        ui.openPlanModal();
        break;
      }
      case 'open-tactic-set': {
        ui._tacSnap = U.deep(GAME.state.tactics || {});
        ui.openTacticSets();      /* v89.86：改指预设管理（原同名覆盖导致「逐兵种」打不开编辑器） */
        break;
      }
      /* v91.80（老板）：自动出征 —— 按城指定执行英雄（勾选框 + 本城英雄下拉）。 */
      case 'open-am-citygen': ui.openAutoMarchCityGen(); break;
      /* v91.81（老板）：自动探索 —— 选择探索范围（全部星球 + 城市，带勾选框）。 */
      case 'open-ae-scope': ui.openAutoExploreScope(); break;
      /* v91.82（老板）：自动探索 —— 按城指定执行英雄（勾选框 + 本城英雄下拉）。 */
      case 'open-ae-citygen': ui.openAutoExploreCityGen(); break;
      case 'plan-save': ui.expSavePlan(); break;
      case 'tac-save': ui.expSaveTactic(); break;
      case 'plan-del': ui.expDeletePlan(el.dataset.v); break;
      case 'tac-del': ui.expDeleteTactic(el.dataset.v); break;
      case 'plan-apply': {
        /* 弹窗单根：先重开出征面板，再把方案落到输入框 */
        ui.openExpModal(ui._expTarget);
        ui.expApplyPlan(el.dataset.v);
        break;
      }
      case 'tac-apply': {
        ui.expApplyTactic('s:' + el.dataset.v);
        ui.openExpModal(ui._expTarget);
        break;
      }

      case 'view-report': ui.viewReport(Number(el.dataset.rid)); break;   /* v89.120：身份 rid */
      /* ============================================================
       * v89.102（老板需求 2）：沙盘（固定沙盘 · 逐兵种逐帧）动作组
       * · sd-*：帧导航 / 播放 / 推演推进；`sd-text` 切回正文页
       * · open-sandbox：正文页顶部的「打开沙盘回放」
       * ============================================================ */
      case 'open-sandbox': ui.openSandbox(Number(el.dataset.rid)); break;  /* v89.120：身份 rid */
      /* v89.157（老板「逐回合文字复盘」）：战报逐回合文字（独立弹窗 · 分页） */
      case 'report-rounds': ui.openReportRounds(Number(el.dataset.rid)); break;
      case 'sd-text': ui.viewReportText(ui._repId); break;   /* v89.120：_repId（rid） */
      case 'sd-first': ui.sdSet(0); break;
      case 'sd-prev': ui.sdStep(-1); break;
      case 'sd-next': ui.sdStep(1); break;
      case 'sd-play': ui.sdToggle(); break;
      case 'sd-stance':
        ui.sdSetCmd(el.dataset.t, { s: el.dataset.s });
        break;
      case 'sd-target':
        ui.sdSetCmd(el.dataset.t, { t: el.value });
        break;
      case 'sd-sim': ui.sdSimEnter(); break;
      case 'sd-sim-exit': ui.sdSimExit(); break;
      case 'sd-done': ui.sdSimStep1(); break;
      /* v89.102（老板「侦查报告不要自动冒出来」）：公文里的侦查条目 →
         手动展开分层面板（数据随公文存档，见 battle.js 的 report.scout） */
      case 'scout-open': {
        var _sr = GAME.repByRid(ui._repId);        /* v89.120：身份 rid */
        if (_sr && _sr.scout && ui.openScoutResult) {
          ui.openScoutResult({ kind: _sr.scout.kind, name: _sr.scout.name }, _sr.scout);
        } else {
          ui.toast('这条侦查公文没有可展开的面板数据（旧档战报）');
        }
        break;
      }
      /* v89.89（D4）：战报筛选 / 收藏 */
      case 'rep-filter': ui.setRepFilter(el.dataset.v); break;
      case 'rep-fav': ui.toggleRepFav(Number(el.dataset.rid)); break;      /* v89.120：身份 rid */
      case 'close-modal': if (ui._provokeTimer) { clearTimeout(ui._provokeTimer); ui._provokeTimer = null; } ui.closeModal(); break;
      /* v158.73：操作提醒 / 全部键位（设置页两个按钮） */
      case 'controls-hint': if (ui.openControlsHint) ui.openControlsHint(false); break;
      case 'controls-hint-full': if (ui.openControlsHint) ui.openControlsHint(true); break;
      /* ============================================================
       * v158.12（S3）· 资源地块勘探
       * ------------------------------------------------------------
       * 老板「资源地块只有近地面勘探后才能建厂生产」——勘探就是这条链的第一环。
       * 走 `GAME.resource.scan()` 唯一写出口（它内部 ensure + set），
       * 成功后**就地重开地块面板**：玩家不必关窗再点一次，能立刻看到刚探出的
       * 丰度与储量（交互原则：不要让用户为一次动作重复劳动）。
       * ============================================================ */
      /* ============================================================
       * v158.24（老板「怎么走近，行为逻辑链真的有吗」）
       * ------------------------------------------------------------
       * 面板在"离得远"时只给这一枚按钮：点一次自动走到地块上，
       * 到达后由渲染循环执行 `M._walkThen`（勘探 → 自动探完并重开面板；
       * 建厂 → 只重开面板，建筑要玩家自己选）。
       * 为什么关面板：走动期间面板挡住路，玩家看不到自己走过去。
       * ============================================================ */
      case 'res-go-scan':
      case 'res-go-build': {
        var _gci = Number(el.dataset.ci);
        var _gM = GAME.map3d;
        if (!_gM || !_gM.walkTo) { if (ui.toast) ui.toast('地图未就绪'); break; }
        var _gAct = (name === 'res-go-build') ? 'build' : 'scan';
        try { if (ui.closeAllModals) ui.closeAllModals(); else if (ui.closeModal) ui.closeModal(); } catch (eG0) { }
        _gM._walkThen = { ci: _gci, act: _gAct };
        if (!_gM.walkTo(_gci)) {
          _gM._walkThen = null;
          if (ui.toast) ui.toast('走不过去（目标格不可达）');
          break;
        }
        if (ui.toast) ui.toast('🚶 正在走过去…到了就' + (_gAct === 'build' ? '能建采集场' : '自动勘探'));
        /* v158.24：立刻刷一次常驻提示 —— 否则要等下一帧渲染循环才变成"还剩 N 米"，
           玩家点完这一秒看到的是旧的任务链文案（实测 headless 下永远不刷）。 */
        try { if (ui.renderQuestHint) ui.renderQuestHint(); } catch (eQH24) { }
        break;
      }
      case 'res-scan': {
        var _rci = Number(el.dataset.ci);
        var RSs = GAME.resource;
        if (!RSs || !RSs.scan) { if (ui.toast) ui.toast('资源系统未启用'); break; }
        var _rview0 = RSs.view ? RSs.view(_rci) : null;
        if (!_rview0) { if (ui.toast) ui.toast('这一格不是资源地块'); break; }
        if (_rview0.scanned) { if (ui.toast) ui.toast('这一格已经勘探过了'); break; }
        var _rrec = RSs.scan(_rci);
        if (!_rrec) { if (ui.toast) ui.toast('勘探失败（无地块数据）'); break; }
        var _rtier = RSs.richTier ? RSs.richTier(_rrec.richness) : null;
        if (ui.toast) ui.toast('🔍 勘探完成：' + (RSs.resName ? RSs.resName(_rrec.res) : _rrec.res)
          + ' · ' + (_rtier ? _rtier.name : '') + ' ×' + (_rrec.richness || 0).toFixed(2)
          + ' · 储量 ' + GAME.utils.numText(_rrec.reserve || 0, 0));
        if (GAME.log) GAME.log('勘探：' + (RSs.resName ? RSs.resName(_rrec.res) : _rrec.res) + ' 地块（丰度 ×' + (_rrec.richness || 0).toFixed(2) + '）', 'sys', 'admin');
        if (ui.openLandModalCi && GAME.map3d && GAME.map3d._surf) ui.openLandModalCi(_rci);
        else if (ui.openLandModalCi) ui.openLandModalCi(_rci);
        break;
      }
      /* ============================================================
       * v158.13（S4）· 采集场：开面板 / 建 / 升 / 拆
       * ------------------------------------------------------------
       * 老板「要设计一个在城外进行建造的流程」——这四个动作就是那条流程。
       * 全部走 domain 的唯一出口（buildPlant/upgradePlant/dismantlePlant），
       * 扣费/排队/落成都在那里，界面这层只负责"问一句"和"报一声"。
       * ============================================================ */
      case 'res-build-open': {
        var _pbci = Number(el.dataset.ci);
        if (ui.openPlantModal) ui.openPlantModal(_pbci);
        break;
      }
      case 'plant-build-do': {
        var _pbci2 = Number(el.dataset.ci), _pbeid = el.dataset.eid;
        var _pbr = GAME.buildPlant ? GAME.buildPlant(_pbci2, _pbeid) : { ok: false, msg: '建造系统未就绪' };
        if (ui.toast) ui.toast(_pbr.ok ? ('🏗 ' + (_pbr.msg || '已开工')) : (_pbr.msg || '无法建造'));
        if (ui.closeModal) ui.closeModal();
        break;
      }
      case 'plant-upgrade-do': {
        var _puci = Number(el.dataset.ci);
        var _pur = GAME.upgradePlant ? GAME.upgradePlant(_puci) : { ok: false, msg: '升级系统未就绪' };
        if (ui.toast) ui.toast(_pur.ok ? ('⬆ ' + (_pur.msg || '已开工')) : (_pur.msg || '无法升级'));
        if (ui.closeModal) ui.closeModal();
        break;
      }
      case 'plant-dismantle-do': {
        var _pdci = Number(el.dataset.ci);
        /* 拆除不可逆（只返还半数材料）→ 先问一句，别让人手滑掉一座厂 */
        ui.openModal(
          '<div class="gold-heading">🗑 拆除采集场</div>' +
          '<div class="m-body"><div class="q-empty">拆除后这座厂立刻消失，只返还 <b>一半</b> 已投入材料。<br>这块地的储量还在，之后可以重建。</div></div>' +
          '<div class="modal-foot">' +
          '<button class="btn red" data-action="plant-dismantle-yes" data-ci="' + _pdci + '">确认拆除</button>' +
          '<button class="btn" data-action="close-modal">取消</button></div>',
          { size: 'sm' });
        break;
      }
      case 'plant-dismantle-yes': {
        var _pdyci = Number(el.dataset.ci);
        var _pdr = GAME.dismantlePlant ? GAME.dismantlePlant(_pdyci) : { ok: false, msg: '拆除系统未就绪' };
        if (ui.toast) ui.toast(_pdr.ok ? ('🗑 ' + (_pdr.msg || '已拆除')) : (_pdr.msg || '无法拆除'));
        if (ui.closeModal) ui.closeModal();
        break;
      }
      /* 城外商情总览 → 跳到星球上那块地（定位 + 直接开地块面板，建造/升级都在那里） */
      case 'plant-goto': {
        var _pgci = Number(el.dataset.ci);
        ui.closeAllModals();
        if (ui.view !== 'map') ui.setView('map');
        try { if (GAME.map3d && GAME.map3d.focusOnCell) GAME.map3d.focusOnCell(_pgci, true); } catch (eG) { }
        if (ui.openLandModalCi) ui.openLandModalCi(_pgci);
        break;
      }
      case 'plant-goto-map': {
        ui.closeAllModals();
        if (ui.view !== 'map') ui.setView('map');
        if (ui.toast) ui.toast('走近森林 / 山地 / 荒漠地块 → 勘探 → 建厂');
        break;
      }
      /* v157.96（老板：「为地块增加传送按钮，点击后弹窗自动关闭，人物出现在当前格」）*/
      case 'cell-teleport': {
        var _tci = Number(el.dataset.ci);
        var _tok = (GAME.map3d && GAME.map3d.teleportTo) ? GAME.map3d.teleportTo(_tci) : false;
        ui.closeModal();                       /* 先关弹窗，动作本身不受它影响 */
        if (_tok) {
          if (ui.toast) ui.toast('⤓ 已传送到这一格（脚下有金色光环）');
          if (ui.renderMapCanvas) ui.renderMapCanvas();
        } else if (ui.toast) {
          ui.toast('这一格暂时去不了（不是地图格）');
        }
        break;
      }
      /* v92.244（老板）：「开局提示做连续弹窗」—— 逐级推进 / 跳过 / 直接去办 */
      case 'tut-next': {
        var _ts = ui.tutorialSteps ? ui.tutorialSteps() : [];
        var _ti = ui._tutIdx || 0;
        if (_ti >= _ts.length - 1) { ui.tutDone(); ui.closeModal(); }
        else ui.openTutorial(_ti + 1);
        break;
      }
      case 'tut-skip': ui.tutDone(); ui.closeModal(); break;
      case 'tut-go': {
        ui.tutDone();
        var _tc = GAME.currentCity();
        var _th = _tc && ui.nextHintOf ? ui.nextHintOf(_tc) : null;
        ui.closeModal();
        if (!_th) { if (ui.toast) ui.toast('先看看城里缺什么'); break; }
        if (ui.setView) ui.setView(_th.view || 'city');
        if (_th.cell || _th.pick || _th.list) { if (ui.hintGoto) ui.hintGoto(_th); }
        else if (ui.toast) ui.toast(_th.text);
        break;
      }
      /* ⛔ v89.201（老板 1）：「直接一页显示，不用额外点一个分层」——
         侦查面板分页整体退役：分页 case（scout-page）、页签常量、页号状态、
         翻页锚点（scoutLast）四件一并清掉；面板改**单页四板块**
         （敌情 / 城中虚实 / 可图之利 / 顺手所得，见 ui.openScoutResult 头注）。 */


      /* v67 · 存档管理 */
      case 'open-saves': ui.openSaveManager(); break;
      case 'save-slot-write': {
        var r1 = GAME.saveTo(el.getAttribute('data-slot'));
        ui.toast(r1.ok ? ('💾 ' + r1.msg) : r1.msg);
        if (r1.ok) ui.openSaveManager();
        break;
      }
      case 'save-slot-load': ui.openLoadSlotAsk(el.getAttribute('data-slot')); break;
      case 'save-slot-load-do': GAME.doLoadSlot(ui._svLoadTarget); break;
      case 'save-slot-drop': ui.openDropSlotAsk(el.getAttribute('data-slot')); break;
      case 'save-slot-drop-do': {
        var r2 = GAME.dropSlot(ui._svDropTarget);
        ui.toast(r2.msg);
        if (r2.ok) ui.openSaveManager();
        break;
      }
      case 'save-slot-export': GAME.doExportSlot(el.getAttribute('data-slot')); break;
      case 'save-import-toggle': ui._svPaste = !ui._svPaste; ui.openSaveManager(); break;
      case 'save-import-file': GAME.doImportPick(); break;
      case 'save-import-text': {
        var ta = $('#sv-paste');
        if (!ta) break;
        var r3 = GAME.importText(ta.value, null);
        ui.toast(r3.ok ? ('📥 ' + r3.msg) : r3.msg);
        if (r3.ok) { ui._svPaste = false; ui.openSaveManager(); }
        break;
      }
      case 'save': GAME.doSave(); break;
      case 'new-game': GAME.doNewGame(); break;
      case 'new-game-do': GAME.doNewGameCommit(); break;
      default:
        /* ============================================================
         * v100：**注册表分发**（可插拔）
         * ------------------------------------------------------------
         * 新的自包含模块（兵源 / 兵员等级 / 惰性 / 世界形态 …）不再往这个
         * 巨大的 switch 里加 case —— 它们在各自文件末尾 `GAME.reg.add()`
         * 声明 `actions`，统一从这里分发。
         * 加模块从此只需要：① import ② 四份静态清单各一行 ③ 模块里自注册。
         * ============================================================ */
        if (GAME.reg && GAME.reg.action(name, el, {
          toast: ui.toast,
          refresh: function () { ui.openWorldPanel(); GAME.refreshView(); }
        })) break;
        break;
    }
  };

  /* ============================================================
   * v67 · 存档系统的业务动作（界面只发 data-action，逻辑都在这儿）
   * ============================================================ */
  GAME.doLoadSlot = function (slotId) {
    var st = GAME.loadFrom(slotId);
    if (!st) { ui.toast('读取失败：该槽位为空，或存档已损坏（版本不符 / 数据不完整）'); return; }
    ui.closeModal();
    var s = GAME.slotOf(slotId);
    ui.enterLoaded('📂 已载入「' + (s ? s.name : slotId) + '」');
  };
  /* 导出为文件。文本本身就是完整存档（含 _fmt/_ver/_check 自描述头），
     所以"另存为文件"与"粘贴文本"是同一份东西 —— 不用维护两种格式。 */
  GAME.doExportSlot = function (slotId) {
    var r = GAME.exportText(slotId);
    if (!r.ok) { ui.toast(r.msg); return; }
    try {
      var d = new Date();
      var pad = function (n) { return (n < 10 ? '0' : '') + n; };
      var fn = 'sanguo-' + r.name + '-' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) +
        '-' + pad(d.getHours()) + pad(d.getMinutes()) + '.json';
      var blob = new Blob([r.text], { type: 'application/json;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = fn;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
      ui.toast('📤 已导出 ' + fn + '（' + (r.text.length / 1024).toFixed(1) + 'KB）');
    } catch (e) {
      ui.toast('导出失败：' + ((e && e.message) || '浏览器不支持下载'));
    }
  };
  GAME.doImportPick = function () {
    var inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.json,application/json,text/plain';
    /* ⚠️ 用 addEventListener 而不是 `inp.onchange = …`：audit.js 把
       "赋给对象属性的函数"记成一个具名函数（inp.onchange / reader.onerror），
       然后报"无任何引用"→ 死函数 +2。这俩是**事件处理器**不是死代码。 */
    inp.addEventListener('change', function () {
      var f = inp.files && inp.files[0];
      if (!f) return;
      var reader = new FileReader();
      reader.addEventListener('load', function () {
        var r = GAME.importText(String(reader.result), null);
        ui.toast(r.ok ? ('📥 ' + r.msg) : ('导入失败：' + r.msg));
        if (r.ok) { ui._svPaste = false; ui.openSaveManager(); }
      });
      reader.addEventListener('error', function () { ui.toast('文件读取失败'); });
      reader.readAsText(f);
    });
    inp.click();
  };

  /* 野外城市出征（三方式） */
  GAME.doOpenFortExp = function (mode) {
    var f = ui._fortTarget;
    if (!f) { ui.toast('未选择野外城市'); return; }
    if (mode) ui._expMode = mode;    /* v89.58：点击界面直选方式 */
    ui.openExpModal({ kind: 'fort', x: f.x, y: f.y });
  };

  /* --------- 业务动作 --------- */
  GAME.doBuild = function (idx, buildId) {
    var c = GAME.currentCity();
    var r = GAME.buildAt(c.id, idx, buildId);
    ui.toast(r.msg); if (r.ok) ui.closeModal();
    GAME.refreshAll();
  };
  GAME.doUpgrade = function (idx) {
    var c = GAME.currentCity();
    var r = GAME.upgradeAt(c.id, idx);
    ui.toast(r.msg); if (r.ok) ui.closeModal();
    GAME.refreshAll();
  };
  /* 拆毁二次确认 */
  GAME.doDemolishDo = function (kind, idx) {
    var r = kind === 'ext' ? GAME.demolishExt(idx) : GAME.demolishAt(GAME.currentCity().id, idx);
    ui.toast(r.msg);
    if (r.ok) { ui.closeModal(); GAME.refreshAll(); }
  };
  GAME.doCancelBuild = function (kind, idx) {
    var cur = GAME.currentCity();
    var r = GAME.cancelBuild(kind, idx, cur ? cur.id : null);
    ui.toast(r.msg);
    if (r.ok) { ui.closeModal(); GAME.refreshAll(); }
  };
  /* 资源栏「+」快捷用宝物 */
  GAME.doUseItemQuick = function (itemId) {
    var r = GAME.systems.useItem(itemId);
    ui.toast(r.msg);
    if (r.ok) { ui.closeModal(); GAME.refreshAll(); }
  };
  /* v74（老板需求 5）：自由属性点分配（唯一出口 GAME.addFreePoint）；分配后留在弹窗里刷新 */
  /* v89.40（老板）：支持一次加 N 点（qty 来自加点弹窗的数量框，缺省 1） */
  GAME.doStatPlusFree = function (genId, stat, qty) {
    var s = GAME.state, g = null;
    (s.generals || []).forEach(function (x) { if (x.id === genId) g = x; });
    if (!g) { ui.toast('英雄不存在'); return; }
    var r = GAME.addFreePoint(g, stat, qty);
    ui.toast(r.msg);
    if (r.ok) { GAME.refreshAll(); ui.openStatPlus(genId, stat); }
  };
  /* v74：用永久丹药加点（复用 useItem 的 perm 分支与 50 上限） */
  GAME.doStatPlusItem = function (itemId, genId, stat) {
    var r = GAME.systems.useItem(itemId, genId);
    ui.toast(r.msg);
    if (r.ok) { GAME.refreshAll(); ui.openStatPlus(genId, stat); }
  };
  /* 募兵加速（v28 · 需求 8）：消费宝物 → 缩短该营当前批次 */
  GAME.doBoostTrain = function (itemId, bIdx) {
    var c = GAME.currentCity();
    var r = GAME.systems.boostTrainQueue(itemId, c.id, bIdx);
    ui.toast(r.msg);
    if (r.ok) {
      GAME.refreshAll();
      /* 加速后留在弹窗里刷新 —— 让"剩余时间变短了"直接看得见（v89.49 的诉求）。
         v89.138（老板 3）：「如果提速后完成了募兵，剩余时长为 0，则应**自动关闭**提速小弹窗」——
         完成 → 关窗；没完成 → 照旧留窗。 */
      if (ui.queueDone138(bIdx)) ui.closeModal(); else ui.openTrainBoost(bIdx);
    }
  };
  /* v89.49：花旧币买时间（老板「募兵队列怎么不可加速了？」—— 补上"永远可用"的那条路） */
  GAME.doTrainRush = function (pct, bIdx, kind) {
    var c = GAME.currentCity();
    var r = GAME.trainRush(c.id, bIdx, pct, kind || 'train');
    ui.toast(r.msg);
    if (r.ok) {
      GAME.refreshAll();
      /* v89.138（老板 3）：完成即关窗；未完成留在面板里（同 doBoostTrain） */
      if (ui.queueDone138(bIdx)) ui.closeModal(); else ui.openTrainBoost(bIdx);
    }
  };

  /* ============================================================
   * v91.59（老板）：「限制所有可购买商品的**每现实日购买上限为 20 件**」（防"钱多直购"）——
   *   现实日桶 `s.shopDay = { key, bought:{itemId:n} }`（与 boostDrop 同轴：同一把现实日尺）。
   *   每商品各自计数；跨现实日自动清零。自动采购（GAME.autoBuy）也走同一桶（共享额度）。
   * ============================================================ */
  GAME.shopDailyMax = function () { return (DATA.SHOP_DAILY_MAX == null ? 20 : DATA.SHOP_DAILY_MAX); };
  GAME.shopDayRoll = function () {
    var s = GAME.state; if (!s) return { key: '', bought: {} };
    var key = String(Math.floor(U.now() / 86400000));
    s.shopDay = s.shopDay || { key: '', bought: {} };
    if (s.shopDay.key !== key) { s.shopDay.key = key; s.shopDay.bought = {}; }
    return s.shopDay;
  };
  /* 某商品今日已购量 / 余量（UI 展示与自动采购共用）。 */
  GAME.shopBoughtToday = function (itemId) { return GAME.shopDayRoll().bought[itemId] || 0; };
  GAME.shopTodayLeft = function (itemId) { return Math.max(0, GAME.shopDailyMax() - GAME.shopBoughtToday(itemId)); };

  /* 游商购买（旧币结算：元宝价×100）
     `silent`（v91.59 · 自动采购专用）：true 时不弹 toast / 不重绘游商 —— 由调用方（autoBuy）汇总日志。
       手动购买口（游商/快购）不传 → 行为不变。 */
  GAME.doShopping = function (itemId, qty, silent) {
    var s = GAME.state;
    var item = GAME.systems.itemInfo(itemId);
    /* v89.87（需求 1）：返回 { ok, msg, bought } —— 快购（qb-buy/qb-cat-buy）与
       游商按钮共用本出口，调用方需要结果来决定"是否重开来源面板"。
       旧调用方无视返回值，行为不变。 */
    if (!item) { ui.toast('未知物品'); return { ok: false, msg: '未知物品' }; }
    /* v89.121（老板「承认绝版」）：下架档 = 绝版 —— **唯一硬闸**。
       游商页（shopItems）与快购列表（qbScopeItemsOf）本就不列，这里再兜底：
       任何调用方（含未来新增的购买口）都不可能把绝版物品卖出去。 */
    if (item.noShop) {
      var jbMsg = '「' + item.name + '」已下架（绝版），不可购买 —— 仅旧藏可用';
      ui.toast(jbMsg);
      return { ok: false, msg: jbMsg };
    }
    /* v89.179c（老板「高阶比例道具移出游商，改采集/战役掉落」）：dropOnly = 游商停售，
       但**不是绝版** —— 采集归来（GAME.grantBoostDrop）与出征缴获照掉。
       这里与 noShop 同为硬闸：游商页 / 快购列表本就不列，出口再兜底，
       任何调用方都买不到（要它就去打 / 去采）。 */
    if (item.dropOnly) {
      var doMsg = '「' + item.name + '」不在游商中贩卖 —— 只在采集 / 战役缴获中获得';
      ui.toast(doMsg);
      return { ok: false, msg: doMsg };
    }
    /* v91.30：wonderOnly = 奇观产 —— 游商硬闸拒绝（与 noShop/dropOnly 同形）。 */
    if (item.wonderOnly) {
      var woMsg = '「' + item.name + '」不在游商中贩卖 —— 只在**奇观**探索中获得';
      ui.toast(woMsg);
      return { ok: false, msg: woMsg };
    }
    qty = Math.max(1, Math.floor(Number(qty) || 1));
    var price = (item.price || 0) * 100;
    /* v91.59（老板）：「后边钱一多，游商直接买了，对游戏内容不利，限制所有可购买商品的
       每现实日购买上限为 20 件」——现实日桶 `s.shopDay = { key, bought:{} }`（仿 s.boostDrop），
       每个商品各自每现实日最多 20 件；三个购买口（游商/快购/整类快购）都汇入本出口 → 全自动生效。 */
    var DAILY = GAME.shopDailyMax();
    var _day = GAME.shopDayRoll();
    var _bought = _day.bought[itemId] || 0;
    var _left = Math.max(0, DAILY - _bought);
    /* v28（需求 6）：**买得起几个就买几个** —— 但再受"今日余量"钳制。 */
    var can = Math.min(qty, Math.floor((s.res.gold || 0) / Math.max(1, price)), _left);
    if (_left <= 0) {
      var capMsg = '「' + item.name + '」今日购买已达上限 ' + DAILY + ' 件（每现实日重置）';
      if (!silent) ui.toast(capMsg);
      return { ok: false, msg: capMsg };
    }
    if (can <= 0) {
      var noMsg = '旧币不足（单价 ' + GAME.utils.fmt(price) + ' 旧币，现有 '
        + GAME.utils.fmt(s.res.gold || 0) + '）';
      if (!silent) ui.toast(noMsg);
      return { ok: false, msg: noMsg };
    }
    GAME.goldAdd(-price * can);   /* v91.67：旧币唯一出口 */
    GAME.items.add(itemId, can);   /* v91.63：走归属出口 */
    _day.bought[itemId] = _bought + can;
    GAME.log('游商购买：' + item.name + (can > 1 ? ' ×' + can : ''));
    var okMsg = '购买 ' + item.name + ' ×' + can + '（-' + GAME.utils.fmt(price * can) + ' 旧币）'
      + (can < qty ? (can < _left ? '　旧币只够买 ' + can + ' 个'
        : '　今日仅余 ' + _left + ' 件（上限 ' + DAILY + '）') : '');
    if (!silent) {
      ui.toast(okMsg);
      GAME.refreshAll();
      ui.renderShop();        // 只重绘游商（保留当前分类与页码，不要跳回第一页）
    }
    return { ok: true, msg: okMsg, bought: can };
  };
  /* v77（老板）：doJumpCell（建筑信息 → 定位地块）与 doSetWorkRate（开工率调整）
     随「建筑信息 / 资源生产」两个入口退役 —— 城内地块本就点得到，无须跳转器。 */
  /* --------- 自动出征（v29 · 需求 5） --------- */
  GAME.doToggleAutoMarch = function () {
    var cfg = GAME.autoMarchCfg();
    if (!cfg) return;
    cfg.on = !cfg.on;
    if (cfg.on) {
      /* v91.53（老板）：`genId` 为空 = **不指定英雄**（各城各随机取空闲英雄）——
         不再"开启就自动挑一个"（那是旧口径；现在"不指定"本身是合法且推荐的默认）。 */
      cfg.last = 0;                       // 开启即视为"该执行了"
      GAME.state.autoMarchInfo = { ok: true, msg: '已开启，待命', at: U.now() };
      ui.toast('⚔️ 自动出征已开启（每 ' + cfg.everyMin + ' 分钟一次 · 逐城各派）');
    } else {
      GAME.state.autoMarchInfo = { ok: false, msg: '已关闭', at: U.now() };
      ui.toast('自动出征已关闭');
    }
    GAME.refreshView();
  };
  GAME.doSetAutoMarch = function (k, v) {
    var cfg = GAME.autoMarchCfg();
    if (!cfg || !k) return;
    /* 数值字段一律转 Number。漏一个就会变成字符串：`total - '2000'` 看着对
       （JS 会做减法），但 `>=` 比较会按字符串走，护栏就静默失效了。
       v89.83：`keepHome`（留守）退役；新增 `radius`（搜索距离）与 `scheme`（计略）。 */
    /* v89.140（老板 7'）：兵种级数量配置 —— 键形如 `army:buxingji`，
       写进 cfg.army[tid]（0 表示不带该兵种）。 */
    if (k.indexOf('army:') === 0) {
      cfg.army = cfg.army || {};
      cfg.army[k.slice(5)] = Math.max(0, Math.floor(Number(v) || 0));
      GAME.refreshView();
      return;
    }
    /* v91.80（老板「执行英雄可不限，但提供弹窗按城指定」）：按城指定执行英雄 ——
       键形如 `cityGen:<cityId>`；v 非空 = 该城固定此英雄，v 为空 = 该城不限（随机空闲）。 */
    if (k.indexOf('cityGen:') === 0) {
      cfg.cityGen = cfg.cityGen || {};
      var _cgCity = k.slice(8), _cgVal = String(v == null ? '' : v);
      if (_cgVal) cfg.cityGen[_cgCity] = _cgVal;
      else delete cfg.cityGen[_cgCity];
      GAME.refreshView();
      return;
    }
    if (k === 'troops' || k === 'maxLevel' || k === 'everyMin'
      || k === 'radius' || k === 'dailyMax') cfg[k] = Number(v);
    else cfg[k] = (v === '' && k === 'scheme') ? null : String(v);
    /* v89.83：目标类型换了 → **等级候选跟着换**（野地/据点 1~10，名城 12/16/20/24）。
       旧值若不在新候选里就归到该类型最高档 —— 否则会"设了等级却一个目标都筛不出"，
       而玩家只会看到"没有符合条件的目标"，根本猜不到是等级选项不同源。 */
    if (k === 'target') {
      var lvs = GAME.autoMarchLevelOpts(cfg);
      if (lvs.indexOf(Number(cfg.maxLevel)) < 0) cfg.maxLevel = lvs[lvs.length - 1];
    }
    GAME.refreshView();
  };
  GAME.doAutoMarchOnce = function () {
    var r = GAME.autoMarchOnce();
    GAME.state.autoMarchInfo = { ok: r.ok, msg: r.msg, at: U.now() };
    ui.toast((r.ok ? '✅ ' : '⏸ ') + r.msg);
    if (r.ok) GAME.refreshAll(); else GAME.refreshView();
  };

  /* v91.36（老板）：自动探索（参考自动出征 · 不设固定英雄）。 */
  GAME.doToggleAutoExplore = function () {
    var cfg = GAME.autoExploreCfg();
    if (!cfg) return;
    cfg.on = !cfg.on;
    if (cfg.on) {
      cfg.last = 0;                       /* 开启即视为"该执行了" */
      GAME.state.autoExploreInfo = { ok: true, msg: '已开启，待命', at: U.now() };
      ui.toast('✨ 自动探索已开启（每 ' + cfg.everyMin + ' 分钟一轮 · 逐城派空闲英雄）');
    } else {
      GAME.state.autoExploreInfo = { ok: false, msg: '已关闭', at: U.now() };
      ui.toast('自动探索已关闭');
    }
    GAME.refreshView();
  };
  GAME.doSetAutoExplore = function (k, v) {
    var cfg = GAME.autoExploreCfg();
    if (!cfg || !k) return;
    if (k.indexOf('army:') === 0) {       /* 逐兵种「自动探索数量」上限 */
      cfg.army = cfg.army || {};
      cfg.army[k.slice(5)] = Math.max(0, Math.floor(Number(v) || 0));
      GAME.refreshView();
      return;
    }
    /* v91.84：逐兵种「清层数量」—— 破层是战斗，与探索编成分开设定（空 = 沿用探索编成）。 */
    if (k.indexOf('clearArmy:') === 0) {
      cfg.clearArmy = cfg.clearArmy || {};
      var _cia = k.slice(10);
      var _cin = Math.max(0, Math.floor(Number(v) || 0));
      if (_cin > 0) cfg.clearArmy[_cia] = _cin; else delete cfg.clearArmy[_cia];
      GAME.refreshView();
      return;
    }
    /* v91.81（老板「开发所有星球和城市选项」）：探索范围 = 排除表。
       `offPlanet:<pid>` / `offCity:<cityId>` —— v 为真值 = 排除（不探索），空 = 恢复参与。 */
    if (k.indexOf('offPlanet:') === 0) {
      cfg.offPlanets = cfg.offPlanets || {};
      var _op = k.slice(10);
      if (v) cfg.offPlanets[_op] = 1; else delete cfg.offPlanets[_op];
      GAME.refreshView();
      return;
    }
    if (k.indexOf('offCity:') === 0) {
      cfg.offCities = cfg.offCities || {};
      var _oc = k.slice(8);
      if (v) cfg.offCities[_oc] = 1; else delete cfg.offCities[_oc];
      GAME.refreshView();
      return;
    }
    /* v91.82（老板「自动探索也要按城指定英雄」）：`cityGen:<cityId>` —— 与自动出征同构，
       v 为英雄 id = 该城固定用这位英雄；**空 = 该城不限**（随机取空闲英雄，优先本城）。 */
    if (k.indexOf('cityGen:') === 0) {
      cfg.cityGen = cfg.cityGen || {};
      var _cg = k.slice(8);
      if (v) cfg.cityGen[_cg] = String(v); else delete cfg.cityGen[_cg];
      GAME.refreshView();
      return;
    }
    /* v91.83：自动清层开关（可行行动全锁时，自动派兵破下一层守卫）。 */
    if (k === 'autoClear') { cfg.autoClear = !!v; GAME.refreshView(); return; }
    /* v92.1：探路开关（奇观那边没活干时，顺带派侦察往已探明边缘外推）。 */
    if (k === 'probe') { cfg.probe = !!v; GAME.refreshView(); return; }
    if (k === 'everyMin' || k === 'dailyMax') cfg[k] = Number(v);
    else cfg[k] = String(v);
    GAME.refreshView();
  };
  /* v92.4：营地交涉 —— 招人 / 抢物资。**不可撤销**：处理过就再也回不去。
     这是整个"牺牲"内核的落点，所以这里不做二次确认弹窗：
     面板上已经把两条路和代价写清楚了，玩家点下去就是决定。 */
  GAME.doCampAct = function (ci, mode) {
    var r = GAME.camp && GAME.camp.act ? GAME.camp.act(+ci, mode) : null;
    if (!r) { ui.toast('营地交涉不可用'); return; }
    ui.toast((r.ok ? '✅ ' : '⏸ ') + r.msg);
    if (r.ok) {
      GAME.log(r.msg, 'sys', 'wild');
      GAME.refreshAll();
    }
    ui.openCampModal(+ci);
  };
  /* v92.7：遗迹翻找 —— 两种翻法互斥，翻过就永远没有另一样。
     不做二次确认：面板上两种产出都写清了，点下去就是放弃另一个。 */
  /* v92.11：纳贡 —— 交钱换时间。付不起就说清楚缺多少，不静默扣。 */
  GAME.doFactionTribute = function (fid) {
    var r = GAME.faction && GAME.faction.tribute ? GAME.faction.tribute(fid) : null;
    if (!r) { ui.toast('纳贡不可用'); return; }
    ui.toast((r.ok ? '✅ ' : '⏸ ') + r.msg);
    if (r.ok) {
      GAME.log(r.msg, 'sys', 'wild');
      GAME.refreshAll();
    } else {
      GAME.refreshView();
    }
  };
  /* v92.17：结盟（花大钱换长期不扩张） */
  GAME.doFactionAlly = function (fid) {
    var r = GAME.faction && GAME.faction.ally ? GAME.faction.ally(fid) : null;
    if (!r) { ui.toast('结盟不可用'); return; }
    ui.toast((r.ok ? '✅ ' : '⏸ ') + r.msg);
    if (r.ok) { GAME.log(r.msg, 'sys', 'wild'); GAME.refreshAll(); }
    else GAME.refreshView();
  };
  /* v144.5（B2「打」）：宣战（花军费；之后按月来犯） */
  GAME.doFactionWar = function (fid) {
    var r = GAME.faction && GAME.faction.declareWar ? GAME.faction.declareWar(fid) : null;
    if (!r) { ui.toast('宣战不可用'); return; }
    ui.toast((r.ok ? '⚔ ' : '⏸ ') + r.msg);
    if (r.ok) { GAME.refreshAll(); }
    else GAME.refreshView();
  };
  /* v92.17：挑拨（让这家与它最近的那家开打） */
  GAME.doFactionIncite = function (fid) {
    var F = GAME.faction;
    if (!F || !F.incite) { ui.toast('挑拨不可用'); return; }
    var other = F.nearestOtherOf(fid);
    if (!other) { ui.toast('找不到可挑的另一家'); return; }
    var r = F.incite(fid, other);
    ui.toast((r.ok ? '✅ ' : '⏸ ') + r.msg);
    if (r.ok) { GAME.log(r.msg, 'sys', 'wild'); GAME.refreshAll(); }
    else GAME.refreshView();
  };
  /* v93.2：村社互动（征召 / 保护 / 抢）—— 三种都不可撤销 */
  /* v93.5：推平棚户 —— 唯一能对"城自己长出来的东西"动手的地方 */
  GAME.doClearShanty = function (cid) {
    var city = (GAME.cityById && GAME.cityById(cid)) || GAME.currentCity();
    var r = (GAME.growth && GAME.growth.clear) ? GAME.growth.clear(city) : null;
    if (!r) { ui.toast('没有棚户可清'); return; }
    ui.toast((r.ok ? '✅ ' : '⏸ ') + r.msg);
    if (r.ok) { GAME.log(r.msg, 'sys', 'wild'); GAME.refreshAll(); }
    else GAME.refreshView();
  };
  GAME.doVillageAct = function (ci, mode) {
    var r = GAME.village && GAME.village.act ? GAME.village.act(+ci, mode) : null;
    if (!r) { ui.toast('村社不可用'); return; }
    ui.toast((r.ok ? '✅ ' : '⏸ ') + r.msg);
    if (r.ok) {
      GAME.log(r.msg, 'sys', 'wild');
      GAME.refreshAll();
      ui.openVillageModal(+ci);          /* 结果就在原地重绘 —— 别让玩家再点一次 */
    } else GAME.refreshView();
  };
  /* v93.3：拓荒队出发 —— 走的是人，可能回不来 */
  GAME.doConvoySend = function (kind, n) {
    var r = GAME.convoy && GAME.convoy.send ? GAME.convoy.send(kind, Math.round(+n || 100)) : null;
    if (!r) { ui.toast('拓荒队不可用'); return; }
    ui.toast((r.ok ? '✅ ' : '⏸ ') + r.msg);
    if (r.ok) {
      GAME.log(r.msg, 'war', 'wild');
      GAME.refreshAll();
      ui.openConvoyModal();
    } else GAME.refreshView();
  };
  /* ⛔ v158.25（老板选 A）：`GAME.doRuinAct` 整条退役 —— 遗迹系统已删
     （DATA.RUIN / ruin.js / ui.openRuinModal 同步移除），留着这个出口就是留一个
     "调了没反应"的后门。墓碑在此，不许复活。 */
  GAME.doAutoExploreOnce = function () {
    var cfg = GAME.autoExploreCfg();
    if (!cfg) return;
    cfg.last = 0;                         /* 手动"立即"不吃频率节流（与自动出征同口径） */
    var r = GAME.autoExplore();
    ui.toast((r && r.ok ? '✅ ' : '⏸ ') + ((r && r.msg) || '待命'));
    if (r && r.ok) GAME.refreshAll(); else GAME.refreshView();
  };

  /* v89.118（老板需求 3）：「外敌来犯」开关 —— 与其它自动化开关同形。
     开 = 接受来犯（按现实时间轮番来袭）；关 = 拒战（警报无排期、敌军不来、也无守城俘获）。 */
  GAME.doToggleInvasionAccept = function () {
    var s = GAME.state;
    if (!s) return;
    s.settings = s.settings || {};
    var wasOn = GAME.invasionAcceptOn();
    /* v89.122（老板「自动化·外敌来犯看起来没起作用」）：**写入端反置 bug** ——
       原写 `s.settings.invasion = wasOn`，而判据是 `=== false`（false = 拒战）：
       接受中点一下写进 `true` → 判据不变 → 状态**永远卡在"接受"**，
       而 toast/日志却报"已拒战"（文字与事实脱节 —— 老板正是这么发现的）。
       正确写法 = 写入"目标态"：`!wasOn`（接受中 → false=拒战；拒战中 → true=接受）。 */
    s.settings.invasion = !wasOn;
    GAME.log.beacon(wasOn
      ? '🛡 已拒战：自此警报无警（「自动化 · 外敌来犯」可随时重开）'
      : '🔥 已接受外敌来犯：诸方势力按期而来（「自动化 · 外敌来犯」可关）');
    ui.toast(wasOn ? '已拒战（外敌不来犯）' : '已接受外敌来犯');
    GAME.refreshView();
  };
  /* v89.115：自动治疗开关（与其它开关同形：开启即试一次，关闭只清状态） */
  /* v89.128（需求 5）：自动采集/收获开关（仿自动治疗） */
  GAME.doToggleAutoGather = function () {
    var s = GAME.state;
    if (!s) return;
    s.settings.autoGather = !s.settings.autoGather;
    if (s.settings.autoGather) {
      s.autoGatherState = { lastAt: ((s.world && s.world.elapsed) || 0) - 86400, msg: '已开启，待命', at: 0 };   /* 立刻试一轮 */
      var r = GAME.autoGatherTick();
      ui.toast(r && r.ok ? ('🌾 ' + r.msg) : '🌾 自动采集/收获已开启（每 24 游戏小时一轮）');
    } else {
      s.autoGatherState = null;
      ui.toast('自动采集/收获已关闭');
    }
    GAME.refreshView();
  };
  GAME.doToggleAutoHeal = function () {
    var s = GAME.state;
    if (!s) return;
    s.settings.autoHeal = !s.settings.autoHeal;
    if (s.settings.autoHeal) {
      s.autoHealState = { msg: '已开启，待命', at: 0 };   /* at=0 → 立刻试一次 */
      var r = GAME.autoHeal();
      ui.toast(r && r.ok ? '🏥 ' + r.msg : '🏥 自动治疗已开启（有伤兵且旧币够时自动治）');
    } else {
      s.autoHealState = null;
      ui.toast('自动治疗已关闭');
    }
    GAME.refreshView();
  };
  /* v89.190（老板 2）：自动征兵开关（关闭**不清配置** —— 目标/保底记着，重开即用） */
  GAME.doToggleAutoTrain = function () {
    var s = GAME.state;
    if (!s || !s.settings) return;
    s.settings.autoTrain = !s.settings.autoTrain;
    var c = GAME.autoTrainCfg();
    if (s.settings.autoTrain) {
      if (c) c.at = 0;                    /* at=0 → 立刻试一轮（节流放行） */
      var r = GAME.autoTrainTick();
      ui.toast(r && r.done
        ? '🛡️ 自动征兵已开启：' + r.done + ' 单已排入'
        : '🛡️ 自动征兵已开启（低于「触发线」时自动补单）');
    } else {
      ui.toast('自动征兵已关闭（目标与保底配置保留）');
    }
    GAME.refreshView();
  };
  /* 自动升级开关 */
  GAME.doToggleAutoUpgrade = function () {
    var s = GAME.state;
    if (!s) return;
    s.settings.autoUpgrade = !s.settings.autoUpgrade;
    if (s.settings.autoUpgrade) {
      s.autoState = { paused: false, msg: '已开启，待命' };
      /* v89.86（P-18）：开启时提示当前将遵循的预算下限 */
      ui.toast('🔨 自动升级已开启（每城独立建造位 · 逐城排满；某项不足则顺延下一项）');
      GAME.autoUpgrade();
    } else {
      s.autoState = null;
      ui.toast('自动升级已关闭');
    }
    /* v38（需求 1）：**不再跳转设置页** —— 自动化只有「自动」菜单这一条路径。
       原写法不管从哪儿点都会把玩家送到设置页（v36 已把设置页的开关撤走，
       于是"跳过去也看不到开关"，只剩困惑）。这里只原地重绘本视图。 */
    GAME.refreshView();
  };

  /* ⛔ v89.104（老板）：`doSetSfx` / `doSetOfflineCap` 两个设置出口退役
     （设置页的音效与离线上限两块已撤除）。音效默认关：`DATA.settings.sfx = false`。 */

  /* v89.86（整改 P-18）：自动研究开关（原为一行内联写法 —— 补 toast 与保留线提示） */
  GAME.doToggleAutoResearch = function () {
    var s = GAME.state;
    if (!s) return;
    s.settings.autoResearch = !s.settings.autoResearch;
    if (s.settings.autoResearch) {
      s.autoTechState = { paused: false, msg: '已开启，待命' };
      ui.toast('📜 自动研究已开启（从科研中心可研究的科技里挑最便宜的）');
      if (GAME.autoResearch) GAME.autoResearch();
    } else {
      s.autoTechState = null;
      ui.toast('自动研究已关闭');
    }
    GAME.refreshView();
  };
  /* ⛔ v89.104（老板）：「不要这个功能组件」—— `doSetAutoFin` 退役
     （预算闸门与"自动研究上限"两个参数一起撤除；自动化只做候选挑选，不再设线）。 */

  /* ---------- 背包动作 ---------- */
  /* v89.51：背包「使用」的目标英雄 —— **唯一出口**（门禁直接断言它）。
     规则：优先页面上选定的 ui._itemGen；没有（旧档/未渲染）才退到第一位英雄。
     改前 doBagUse 硬编码 generals[0]：玩家在背包里选谁都不作数，
     珠宝/残卷/丹药全发给第一位英雄 —— "买了用不了"的隐形变体（用了，但用错了人）。 */
  GAME.bagTargetGenId = function () {
    var s = GAME.state;
    var ok = s.generals && s.generals.some(function (g) { return g.id === ui._itemGen; });
    return ok ? ui._itemGen : ((s.generals[0] || {}).id);
  };
  GAME.doBagUse = function (itemId, qty) {
    /* v28（需求 6）：支持一次用 N 个 */
    qty = Math.max(1, Math.floor(Number(qty) || 1));
    var genId = GAME.bagTargetGenId();
    var r = qty > 1
      ? GAME.systems.useItemMany(itemId, genId, qty)
      : GAME.systems.useItem(itemId, genId);
    ui.toast(r.msg || (r.ok ? '已使用' : '使用失败'));
    if (r.ok) { ui.openBag('item'); GAME.refreshAll(); }
  };
  GAME.doBagDetail = function (itemId) {
    var it = DATA.EQUIP[itemId];
    if (it) { ui.openEquipDetail(itemId); return; }
    if (DATA.MATERIAL_BY_ID && DATA.MATERIAL_BY_ID[itemId]) { ui.openMatDetail(itemId); return; }
    var isBp = (DATA.BLUEPRINTS || []).some(function (b) { return b.id === itemId; });
    if (isBp) { ui.openBpDetail(itemId); return; }
    ui.openItemDetail(itemId);
  };
  /* ---------- 英雄部件栏 ---------- */
  GAME.doGenEquipItem = function (genId, itemId) {
    var r = GAME.systems.equipItem(genId, itemId);
    ui.toast(r.msg || (r.ok ? '已装备' : '装备失败'));
    if (r.ok) { ui.openGenEquip(genId); GAME.refreshAll(); }
  };
  GAME.doGenUnequip = function (genId, slot) {
    var r = GAME.systems.unequipItem(genId, slot);
    ui.toast(r.msg || (r.ok ? '已卸下' : '卸下失败'));
    if (r.ok) { ui.openGenEquip(genId); GAME.refreshAll(); }
  };
  GAME.doGenAutoEquip = function (genId) {
    var r = GAME.systems.autoEquipBest(genId);
    ui.toast(r.msg);
    if (r.ok) { ui.openGenEquip(genId); GAME.refreshAll(); }
  };
  /* v90.53（老板）：按套装整套装备（选择窗点选）→ 装完关窗并刷新。 */
  GAME.doGenEquipSet = function (genId, setId) {
    var r = GAME.systems.equipSet(genId, setId);
    ui.toast(r.msg);
    if (r.ok) { ui.closeModal(); ui.openGenEquip(genId); GAME.refreshAll(); }
  };
  GAME.doGenUnequipAll = function (genId) {
    var r = GAME.systems.unequipAll(genId);
    ui.toast(r.msg);
    if (r.ok) { ui.openGenEquip(genId); GAME.refreshAll(); }
  };
  /* v88：双轨切换（改生效套 → 唯一出口分流 → 六维/体力/战斗/界面全链自动同步） */
  GAME.doToggleEquipSet = function (genId, want) {
    var r = GAME.toggleEquipSet(genId, want);
    ui.toast(r.msg);
    if (r.ok) { ui.openGenEquip(genId); GAME.refreshAll(); }
  };
  /* v90.16：机甲型制切换（纯外观，写 g.mechaStyle） */
  GAME.doSetMechaStyle = function (genId, style) {
    var g = null;
    (GAME.state.generals || []).forEach(function (x) { if (x.id === genId) g = x; });
    if (!g) return;
    g.mechaStyle = Number(style) || 1;
    ui.toast('机甲型制已更换');
    ui.closeAllModals();
    if (ui.view === 'generals') GAME.refreshView(); else GAME.refreshAll();
  };
  /* v88：调校（基因强化件强化；面板原地重开显示新等级与精华余额） */
  GAME.doLingTemper = function (key) {
    var r = GAME.lingTemper(key);
    if (!ui._holdMode) ui.toast(r.msg);   /* v89.219：长按连发期静音 */
    /* v89.202：重开走 reopenKeepScroll —— 与百炼同（点一次不回顶部） */
    if (r.ok) { GAME.refreshAll(); ui.reopenKeepScroll(ui.openLingTemper); }
    return r;
  };
  /* ⛔ v90.93：GAME.doScenePick / GAME.doSceneEscape（全屏剧本的选择与中途退出）
     随全屏剧本整条退役 —— 荒野活动现走 ui.doJianghu 的一次性结算。 */
  /* 解雇（二次确认） */
  /* v70（老板需求 3/4）：迁址（坐标切换）与一键随机 —— 唯一执行都走 GAME.moveCityTo */
  GAME.doCityMove = function () {
    var el1 = document.getElementById('move-ci');
    var cur = GAME.currentCity();
    var id = ui._cityMoveId || (cur && cur.id);
    var r = GAME.moveCityTo(id, el1 ? el1.value : NaN);
    ui.toast(r.msg);
    if (r.ok) {
      ui.closeModal();
      if (ui.view === 'map' && ui.renderMapCanvas) ui.renderMapCanvas();
      GAME.refreshAll();
    }
  };
  GAME.doRandomCityMove = function () {
    var r = GAME.randomMoveCity();
    ui.toast(r.msg);
    if (r.ok) {
      if (ui.view === 'map' && ui.renderMapCanvas) ui.renderMapCanvas();
      GAME.refreshAll();
    }
  };

  GAME.doDismissGen = function (genId) {
    var r = GAME.dismissGeneral(genId);
    ui.toast(r.msg);
    if (r.ok) { ui.closeModal(); GAME.refreshAll(); }
  };

  /* v78（老板需求 3）：doEquipTo 随「穿给谁」一起退役 ——
     穿戴改由英雄侧两个既有出口完成（英雄档案点部位 / 装备页选将）。 */
  /* 拆解装备回收材料 */
  GAME.doSalvage = function (itemId) {
    var r = GAME.salvageEquip(itemId);
    ui.toast(r.msg);
    if (r.ok) { ui.openBag('equip'); GAME.refreshAll(); }
  };
  /* v90.55（老板）：出售装备（选择/详情点「出售」→ 确认 → 换旧币入当前城）。 */
  GAME.doSellEquip = function (ref) {
    var r = GAME.sellEquip(ref);
    ui.toast(r.msg);
    if (r.ok) { ui.closeModal(); ui.openBag('equip'); GAME.refreshAll(); }
  };

  GAME.doBagEquip = function (itemId) {
    var s = GAME.state;
    var g = s.generals[0];
    if (!g) { ui.toast('尚无英雄'); return; }
    var r = GAME.systems.equipItem(g.id, itemId);
    ui.toast(r.msg || (r.ok ? '已装备' : '装备失败'));
    if (r.ok) { ui.openBag('equip'); GAME.refreshAll(); }
  };


  /* 制造厂打造 */
  GAME.doForge = function (itemId) {
    /* v89.201（老板 2）：「打造套装可以多选套件，一次性打造」——
       无参（底部唯一键）= 取**选中集**（ui._forgeSelList，保序）逐件结算；
       带参（data-item）时只造那一件（旧链兼容）。
       逐个结算语义：能造的扣料造出、缺料的跳过并汇报（不做"全或无"的半途而废）。 */
    var ids = itemId ? [String(itemId)] : (ui._forgeSelList || []).slice();
    if (!ids.length) { ui.toast('先在下方点选要打造的装备（可多选）'); return; }
    var made = [], failed = [], lastOkMsg = '';
    ids.forEach(function (id) {
      var r0 = GAME.forge(id);
      if (r0.ok) { made.push(id); lastOkMsg = r0.msg; } else failed.push(r0.msg);
    });
    if (ids.length === 1) ui.toast(made.length ? lastOkMsg : failed[0]);
    else if (made.length && !failed.length) ui.toast('⚒ 打造完成 ' + made.length + ' 件');
    else if (made.length) ui.toast('⚒ 已造 ' + made.length + ' 件 · ' + failed.length + ' 件未成（' + failed[0] + '）');
    else ui.toast(failed[0]);
    /* 成功的移出选集（失败的留在选集里 —— 补料后可直接再按） */
    ui._forgeSelList = (ui._forgeSelList || []).filter(function (id) { return made.indexOf(id) < 0; });
    if (made.length) GAME.refreshAll();
    ui.reopenKeepScroll(ui.openForge);   /* v89.201：重开保留滚动位（不再"点一次跳回顶部"） */
  };

  /* 征召大厅招募（v89.188：统一话术） */
  GAME.doInnRecruit = function (cid) {
    /* v64：把**当前城**传进去 —— 征召大厅在城里，席位也在城里 */
    var c = GAME.currentCity();
    var r = GAME.innRecruit(cid, c ? c.id : null);
    ui.toast(r.msg);
    if (r.ok) { ui.openInn(); GAME.refreshAll(); }
  };
  GAME.doInnReroll = function () {
    var r = GAME.innReroll();
    ui.toast(r.msg);
    if (r.ok) ui.openInn();
  };
  /* v89.60（老板「交易站的界面太杂了，4资源+旧币可买卖就行，没必要分成 3 个板块」）
     —— 交易站合并为单块：两个方向落在**同一行**的按钮上；
        卖 = 出 N 单位资源得旧币；买 = 花旧币得 N 单位资源。
     数量只有**一个出口**（#mk-amount，单位 = 资源单位数）；
     买价换算走 GAME.marketBuyGoldFor（界面不自己 ceil，避免"算第二遍"）。
     资源互换（GAME.marketTrade / doMarketTrade）UI 入口退役 —— 后端 API 保留。 */
  GAME.doMarketSell = function (res) {
    var a = document.getElementById('mk-amount');
    if (!a) return;
    var _n0 = Number(a.value) || 0;
    if (_n0 > 0) ui._mkAmount = Math.floor(_n0);   /* v91.72：记住玩家设定的数量 */
    var r = GAME.marketSell(res, _n0);
    ui.toast(r.msg);
    if (r.ok) { ui.openMarket(); GAME.refreshAll(); }
  };
  GAME.doMarketBuy = function (res) {
    var a = document.getElementById('mk-amount');
    if (!a) return;
    var units = Number(a.value) || 0;
    if (units > 0) ui._mkAmount = Math.floor(units);   /* v91.72：记住玩家设定的数量 */
    if (units <= 0) { ui.toast('数量无效'); return; }
    var need = GAME.marketBuyGoldFor(res, units);        /* 口径唯一出口，界面只读不算 */
    if ((GAME.state.res.gold || 0) < need) { ui.toast('旧币不足 —— 需 ' + U.fmt(need) + ' 旧币'); return; }
    var r = GAME.marketBuy(res, need);
    ui.toast(r.msg);
    if (r.ok) { ui.openMarket(); GAME.refreshAll(); }
  };

  /* v89.100：寄售（UI 包装 —— 唯一出口在 systems.consign*） */
  GAME.doConsign = function (id) {
    var r = GAME.systems.consignItem(id, 0);   /* 0 = 全部 */
    ui.toast((r.ok ? '🎒 ' : '') + r.msg);
    if (r.ok) { ui.openMarket(); GAME.refreshAll(); }
    return r;
  };
  GAME.doConsignAll = function () {
    var r = GAME.systems.consignAll();
    ui.toast((r.ok ? '🎒 ' : '') + r.msg);
    if (r.ok) { ui.openMarket(); GAME.refreshAll(); }
    return r;
  };

  GAME.doExtBuild = function (idx, eid) {
    var r = GAME.buildExt(idx, eid);
    ui.toast(r.msg);
    if (r.ok) { ui.closeModal(); GAME.refreshAll(); }
  };
  GAME.doExtUpgrade = function (idx) {
    var r = GAME.upgradeExt(idx);
    ui.toast(r.msg);
    if (r.ok) { ui.closeModal(); GAME.refreshAll(); }
  };
  /* v80（老板）：「数量…可以直接输入」—— ±10 的 adjustTrainQty 随按钮一并退役；
     直输由 input 事件同步（GAME.syncTrainQty），不再需要"加减后重绘"这条链。 */
  /* 输入框手动改动 → 同步状态（渲染函数不再读 DOM） */
  GAME.syncTrainQty = function (v) {
    ui._trainCount = Math.max(1, Math.floor(Number(v) || 1));
  };
  GAME.doTrain = function (troopId) {
    var count = Math.max(1, Math.floor(Number(ui._trainCount) || 1));
    /* v24（需求 8）：队列归属具体军营 —— 面板里选中的那一座。
       v89.211（老板 3）：提交读**解析后**工位（与显示同一份 resolver）——
       改前直传 ui._trainBIdx，陈旧值（如上次点的军营格）到这里就变成
       "本城尚无机工坊"的假报（老板实测）。 */
    var _bar211 = ui.trainBarracks();
    var _bidx211 = _bar211 ? _bar211.idx : null;
    var r = GAME.train(troopId, count, GAME.currentCity().id, _bidx211);
    ui.toast(r.msg);
    if (!r.ok) return;
    /* 募兵面板开在弹窗里，只重绘中央视图看不到新队列 */
    ui.openTroops(_bidx211);
    GAME.refreshAll();
  };
  GAME.doAssignGuard = function (genId) {
    var s = GAME.state, g = null;
    s.generals.forEach(function (x) { if (x.id === genId) g = x; });
    var r = GAME.assignGeneral(genId, g && g.status === 'guard' ? 'idle' : 'guard', GAME.currentCity().id);
    ui.toast(r.msg);
    GAME.refreshAll();
  };
  /* v89.113（老板需求 3）：任命城主（与守将同构 —— 点一下任命/再点解除） */
  GAME.doAssignMayor = function (genId) {
    var s = GAME.state, g = null;
    s.generals.forEach(function (x) { if (x.id === genId) g = x; });
    var r = GAME.assignGeneral(genId, g && g.status === 'mayor' ? 'idle' : 'mayor', GAME.currentCity().id);
    ui.toast(r.msg);
    GAME.refreshAll();
  };
  /* --------- 野地采集（v15） --------- */
  /* ⛔ v89.136 移除：`GAME.doStartGather`（派军采集的提交端）—— 随 openGatherModal 退役，
     采集唯一形态 = 带将驻军原地开工（GAME.startGather，由地块界面 / 自动采集调用）。 */
  GAME.doFinishGather = function (id) {
    /* v89.31：先取本次采集的地形（动作触发池要用），再结算（记录会被移除） */
    var _rec31 = null;
    (GAME.gatherList() || []).forEach(function (x) { if (x.id === id) _rec31 = x; });
    var r = GAME.finishGather(id);
    ui.toast(r.msg);
    GAME.refreshAll();
    /* v89.136：不再重开"野地采集"弹窗（已退役）—— 若当前开着地块面板，
       liveModalTick 立即重开一次（状态当场刷新；从军务点则靠其逐秒重绘）。 */
    ui.liveModalTick();
  };
  /* ⛔ v89.138（老板 0）：`GAME.doAbandonGather`（撤回采集队提交端）随
     `gather-abandon-ask/do` 两个动作一并退役 —— 召回统一走 `wild-withdraw`。
     域侧 `GAME.abandonGather` 保留（`doWildWithdraw` 内部调用：停采，满 1h 先收获）。 */

  /* 显示比例（v16）：城内/城外整体缩放 */
  GAME.doSetZoom = function (z) {
    var s = GAME.state;
    if (!s || !s.settings) return;
    s.settings.zoom = z || 100;
    GAME.refreshView();
    ui.toast('显示比例 ' + s.settings.zoom + '%');
  };

  /* v89.126：`doBuildWall` 退役 —— 围墙走通用建造/升级（confirm-build / confirm-upgrade）。 */

  /* v19：移动/交换的二次确认弹窗 */
  ui.openMoveConfirm = function (from, to) {
    var c = GAME.currentCity();
    var a = c.cells[from], b = c.cells[to];
    var na = a && a.build ? (DATA.BUILDINGS[a.build.id] ? DATA.BUILDINGS[a.build.id].name : a.build.id) : '空地';
    var nb = b && b.build ? (DATA.BUILDINGS[b.build.id] ? DATA.BUILDINGS[b.build.id].name : b.build.id) : '空地';
    var bad = (a && a.pending) || (b && b.pending);
    var body = '<div class="attr"><span class="k">起点</span><span class="v">' + na + '</span></div>' +
      '<div class="attr"><span class="k">终点</span><span class="v">' + nb + '</span></div>' +
      '<div class="note">' + (b && b.build
        ? '两者<b>互换位置</b>，等级与状态随建筑一并迁移。'
        : '将建筑<b>搬迁</b>到空地，原格变为空地。') + '　不消耗资源。</div>' +
      (bad ? '<div class="note-warn">所选地块有建筑正在施工，无法移动。</div>' : '');
    ui.openShell({
      title: '🔄 确认移动',
      size: 'sm',
      body: body,
      foot: '<div class="m-foot">' +
        (bad ? '' : '<button class="btn gold" data-action="move-do" data-from="' + from + '" data-to="' + to + '">确认移动</button>') +
        '<button class="btn" data-action="move-cancel">取消</button></div>'
    });
  };

  GAME.doEquip = function (genId, itemId) {
    var r = GAME.systems.equipItem(genId, itemId);
    ui.toast(r.msg);
    if (r.ok) GAME.refreshAll();
  };
  /* v89.186（老板 1）：挂件装/卸（遗物）——与 doEquip 同构：真调出口 → toast → 刷新。
     doAttach 在**选择窗内**执行（装完关窗回英雄页）；
     v89.205（老板）：doDetach 同迁入选择窗（面板挂件行退役）——执行后**重开本窗刷新**。 */
  GAME.doAttach = function (genId, slotId, itemId) {
    var g = null;
    (GAME.state.generals || []).forEach(function (x) { if (x.id === genId) g = x; });
    var r = GAME.attachEquip(g, slotId, itemId);
    ui.toast(r.msg);
    if (r.ok) {
      GAME.refreshAll();
      ui.closeModal();
      if (ui.view === 'generals') ui.renderView();
    }
  };
  /* v89.187（老板 1）：遗物合成 —— 真调出口 → toast → 重开选择窗（刷新计数与列表） */
  GAME.doBaoFuse = function (q) {
    var r = GAME.baojuFuse(q);
    ui.toast(r.msg);
    if (r.ok && ui._attachGen186 && ui._attachSlot186) {
      ui.openAttachPick(ui._attachGen186, ui._attachSlot186);
    }
  };
  GAME.doDetach = function (genId, slotId) {
    var g = null;
    (GAME.state.generals || []).forEach(function (x) { if (x.id === genId) g = x; });
    var r = GAME.attachUnequip(g, slotId);
    ui.toast(r.msg);
    if (r.ok) {
      GAME.refreshAll();
      /* v89.205（老板）：面板挂件行退役 —— 卸下入口迁入选择窗（窗内已佩件的「卸下」键）。
         执行后重开本窗刷新（"当前"行 / 列表「卸下↔佩上」/ 计数）——与 doBaoFuse 同款；
         不关窗（留窗便于"卸旧→佩新"连续操作）。 */
      if (ui._attachGen186 === genId && ui._attachSlot186 === slotId) ui.openAttachPick(genId, slotId);
    }
  };
  /* 赏赐珠宝提升忠诚（英雄详情面板一键操作） */
  /* 赏赐：v52 支持一次赏 N 件（选择窗里填了件数）。
     赏完关闭选择窗并刷新英雄页 —— 原来赏一件就重开一次英雄详情，选多件时很烦。 */
  /* v89.131：体力/精力道具的使用出口（与 doGenGift 同构：真调 useItem(+Many) → toast → 刷新） */
  GAME.doGenRestore = function (genId, kind, itemId, qty) {
    qty = Math.max(1, Math.floor(Number(qty) || 1));
    var r = qty > 1
      ? GAME.systems.useItemMany(itemId, genId, qty)
      : GAME.systems.useItem(itemId, genId);
    ui.toast(r.msg);
    GAME.refreshAll();
    ui.closeModal();
    if (ui.view === 'generals') ui.renderView();
  };
  GAME.doGenGift = function (genId, itemId, qty) {
    qty = Math.max(1, Math.floor(Number(qty) || 1));
    var r = qty > 1
      ? GAME.systems.useItemMany(itemId, genId, qty)
      : GAME.systems.useItem(itemId, genId);
    ui.toast(r.msg);
    GAME.refreshAll();
    ui.closeModal();
    /* 刷新英雄页（忠诚变了、持有数变了） */
    if (ui.view === 'generals') ui.renderView();
  };
  GAME.doUnequip = function (genId, slot) {
    var r = GAME.systems.unequipItem(genId, slot);
    ui.toast(r.msg);
    if (r.ok) GAME.refreshAll();
  };
  GAME.doResearch = function (techId) {
    var r = GAME.systems.research(techId, GAME.currentCity() ? GAME.currentCity().id : null);
    ui.toast(r.msg);
    if (r.ok) GAME.refreshAll();
  };
  GAME.doUseItem = function (itemId, genId, qty) {
    /* v28（需求 6）：支持一次用 N 个（宝物面板与详情里的「使用」） */
    qty = Math.max(1, Math.floor(Number(qty) || 1));
    var r = qty > 1
      ? GAME.systems.useItemMany(itemId, genId || undefined, qty)
      : GAME.systems.useItem(itemId, genId || undefined);
    ui.toast(r.msg);
    if (r.ok) GAME.refreshAll();
  };
  GAME.doPromote = function () {
    var r = GAME.systems.promote();
    ui.toast(r.msg);
    if (r.ok) {
      /* v89.93（E5）：威望晋升 = 22 档仪式感最强的成长 → 全屏演出 */
      var rn = (DATA.RANK[GAME.state.rank] || {}).name || '';
      ui.moment({ kind: 'full', icon: '🏅', title: '晋升 · ' + rn,
        sub: r.msg, lines: ['金印绶带，名位既正。', '新特权已入账（产/税 +1%·仓储 +2%·建造位与将格随档递进）。'] });
      GAME.refreshAll();
    }
  };
  /* v77（老板）：君主面板 —— 晋升 / 改名（做完就地重开面板，立刻看到新状态） */
  GAME.doLordPromote = function () {
    var r = GAME.systems.promote();
    ui.toast(r.msg);
    if (r.ok) { GAME.refreshAll(); ui.openLordInfo(); }
  };
  GAME.doRenameLord = function () {
    var inp = document.getElementById('rename-lord-input');
    var r = GAME.renameLord(inp ? inp.value : '');
    ui.toast(r.msg);
    if (r.ok) { GAME.refreshAll(); ui.openLordInfo(); }
  };
  /* v77：百炼强化（唯一出口 GAME.enhance） */
  GAME.doEnhance = function (itemId) {
    var r = GAME.enhance(itemId);
    if (!ui._holdMode) ui.toast(r.msg);   /* v89.219：长按连发期静音（否则每 ~180ms 刷一条） */
    /* v89.201（老板 3）：重开走 reopenKeepScroll ——
       改前是裸 ui.openEnhance()，弹窗重建、scrollTop 归零（"点一次就回到顶部"）。 */
    if (r.ok) { GAME.refreshAll(); ui.reopenKeepScroll(ui.openEnhance); }
    return r;
  };
  /* v89.219（老板 1）：套装整体强化（唯一出口 GAME.enhanceSet；长按同款连续） */
  GAME.doEnhanceSet = function (setId) {
    var r = GAME.enhanceSet(setId);
    if (!ui._holdMode) ui.toast(r.msg);
    if (r.ok) { GAME.refreshAll(); ui.reopenKeepScroll(ui.openEnhance); }
    return r;
  };
  GAME.doSetTimeScale = function (v) {
    GAME.state.settings.timeScale = v;
    ui.toast('时间倍率：' + v + '×');
    GAME.refreshAll();
  };
  /* v151（老板「打得太慢，找不到开关」）：战斗节奏两枚设置 —— 唯一写点。
     · 观战 false = 抵达后不进战场、一帧结算（适合只想看结果的人）；
     · 回合秒数 = 战场每回合的真实等待（10 秒默认；30/60 给想看动画的人）。 */
  GAME.doSetBattleWatch = function (on) {
    GAME.state.settings.battleWatch = !!on;
    ui.toast(on ? '战斗：抵达后进战场（可指挥 · 可点完成回合）' : '战斗：全自动结算，不打断你');
    GAME.refreshAll();
  };
  GAME.doSetBattleSec = function (v) {
    v = Math.max(4, Math.min(120, Number(v) || 10));
    GAME.state.settings.battleSec = v;
    ui.toast('战斗回合读秒：' + v + ' 秒');
    GAME.refreshAll();
  };
  /* 界面主题（v39 · 需求 1）：换肤是"一次性偏好"，写进存档、下次开局沿用 */
  GAME.doSetTheme = function (id) {
    var t = ui.themeDef(id);
    GAME.state.settings.theme = t.id;
    ui.applyTheme(t.id);
    ui.toast('界面主题：' + t.name);
    GAME.refreshView();
  };
  GAME.doSetTax = function (v) {
    GAME.state.tax = v / 100;
    /* v89.177（老板「民心=100-税率*100」）：调税即时重算民心（公式口径） */
    if (GAME.applyHearts) GAME.applyHearts();
    /* v89.204（老板 1）：民心按**当前城**（含战争创伤）显示 */
    var _ct204 = GAME.currentCity ? GAME.currentCity() : null;
    var _h204 = (GAME.cityHeartsOf && _ct204) ? GAME.cityHeartsOf(_ct204) : GAME.heartsOf();
    ui.toast('税率：' + v + '%　民心 ' + Math.round(_h204) + ' / 民怨 ' + Math.round(100 - _h204));
    GAME.refreshAll();
  };
  /* ⛔ v89.137（老板 7）：`GAME.doWildGarrisonDo` 随派驻面板退役 ——
     读 #wg-* 输入框的提交端已无面板可读；派驻统一走出征界面（dispatch → station）。 */

  /* 驻军面板「全」按钮：把该兵种全部填入 */
  GAME.doHeal = function () {
    var r = GAME.battle.heal();
    ui.toast(r.msg);
    if (!r.ok) return;
    GAME.refreshAll();
    /* v21：伤兵营现在开在**弹窗**里（练兵场 / 行军队列）。refreshAll 只重绘
       中央视图，若不额外重绘弹窗，就会出现「点了治疗、数量纹丝不动」的假象
       —— v20 的募兵面板踩过同一个坑。 */
    var host = document.querySelector('#modal-root [data-heal-host]');
    var k = host ? host.dataset.healHost : '';
    /* v89.133：'xiaochang' 宿主随练兵场面板退役（woundedBlock('xiaochang') 已删）——
       现只剩行军队列弹窗这一个 host。 */
    if (k === 'marches') ui.openMarches();
  };
  /* v89.89（A4 · 100+ 轮实玩期待）：材料产地一键定位 ——
     "读'材料不足'后要自己想起去哪弄" → 就地给坐标跳转；时序沿用既有地图定位惯例
     （关面板 → 切地图 → 居中 → 提示），另加 6 秒定位标记。 */
  GAME.doMatGo = function (mk) {
    var md = DATA.MATERIAL_BY_ID ? DATA.MATERIAL_BY_ID[mk] : null;
    var nm = (md && md.name) || mk;
    var t = ui.matGoTargetOf(mk);
    if (!t) { ui.toast(nm + '：暂无首府产地记录'); return; }
    ui.closeModal();
    if (ui.view !== 'map') ui.setView('map');
    ui.mapCenterOn(t.x, t.y);
    ui._mapMark = { x: t.x, y: t.y, until: Date.now() + 6000 };
    ui.renderMapCanvas();
    ui.toast(nm + '：「' + t.state + '」特产' +
      (t.owned ? '（已据）' : '（未据 —— 首府「' + t.name + '」）') +
      ' —— 已定位 ' + GAME.map.coordText(t.x, t.y));
  };
  /* 打开统一出征面板 */
  GAME.doOpenExp = function (kind, mode) {
    if (mode) ui._expMode = mode;    /* v89.58：点击界面直选方式（侦查 / 掠夺 / 占领） */
    if (kind === 'city') {
      var npc = ui._attackNpc;
      if (!npc) { ui.toast('请先点击目标城市'); return; }
      ui.openExpModal({ kind: 'city', id: npc.id, npc: npc });
      return;
    }
    var t = ui._expTarget;
    if (!t) { ui.toast('请先在地图上选择目标'); return; }
    /* v158.38：未探明格由一级面板的「派队探索」进来，保留"抵达后显形"的入口提示。 */
    var _fog38 = !!(t.kind === 'wild' && GAME.fog && GAME.fog.get && GAME.fog.get(t.ci) === 0);
    ui.openExpModal(t, _fog38 ? { hint: '未探明 —— 派一队过去，抵达后周围就会显现' } : undefined);
  };

  /* 确认出征（读取当前方式与兵力） */
  /* ============================================================
   * v151（老板「出征链 6~7 次点击 · 地图就是本体」）：**一键出征**
   * ------------------------------------------------------------
   * 玩家的常见意图是"打这一格"。把这个意图压缩成**一次点击**：
   *   · 目标 = 刚点的那一格（ci）；
   *   · 编成 = 「自动出征」里玩家已经设定过的兵种数量（没设定 → 按驻军顺位取满）；
   *   · 主将 = 「自动出征」里为该城指定的英雄（没指定 → 本城空闲英雄，排除君主）；
   *   · 方式 = 出征（occupy）；阵前斗将 = 设置里的 duelAsk。
   * 仍然走 `GAME.march.dispatch`（唯一出口），只是**替玩家省掉面板**。
   * 返回清楚的一句话；任何一处不成立都说明原因，不静默失败。
   * ============================================================ */
  GAME.doOneKeyMarch = function (ci, kind) {
    var s = GAME.state;
    if (!s) return { ok: false, msg: '没有对局' };
    ci = Number(ci);
    if (!(ci >= 0)) return { ok: false, msg: '没有点到地块' };
    return GAME.doMarchTarget({ kind: kind || 'wild', ci: ci });
  };

  /* ============================================================
   * v156.15（地图手势条）：**按一个已经组好的 target 直接出兵**
   * ------------------------------------------------------------
   * 与一键出征共用下半段（编成 / 主将 / dispatch / 提示），区别只有一个：
   * target 由调用方给（野地 {kind:'wild',ci} · 名城 {kind:'city',id,npc} ·
   * 据点 {kind:'fort',x,y}），不再假设"目标就是某一格"。
   * 仍然只有一条出兵出口：`GAME.march.dispatch`。
   * ============================================================ */
  GAME.doMarchTarget = function (target) {
    var s = GAME.state;
    if (!s) return { ok: false, msg: '没有对局' };
    if (!target) return { ok: false, msg: '没有目标' };
    var city = GAME.currentCity();
    if (!city) return { ok: false, msg: '还没有城 —— 这一步要等立城之后' };
    var cfg = GAME.autoMarchCfg ? GAME.autoMarchCfg() : null;
    /* 编成：玩家在自动出征里填过 → 照填；否则按顺位取满（marchCapOf 不让上限爆） */
    var want = (GAME.battle.marchCapOf ? GAME.battle.marchCapOf(city) : 0) || 2000;
    var pick = GAME.autoMarchPickArmy
      ? GAME.autoMarchPickArmy(city, want, cfg && cfg.army) : null;
    var army = (pick && pick.total > 0) ? pick.army : null;
    if (!army || !Object.keys(army).length) {
      ui.toast('城里没有可出征的兵 —— 先去练兵');
      return { ok: false, msg: '城里没有可出征的兵 —— 先去练兵' };
    }
    var gen = GAME.autoMarchPickGen ? GAME.autoMarchPickGen(cfg, city) : null;
    if (!gen) {
      var idles = (s.generals || []).filter(function (g) {
        return (!g.status || g.status === 'idle') && !(GAME.isLordGeneral && GAME.isLordGeneral(g));
      });
      gen = idles.length ? idles[0] : null;
    }
    if (!gen) {
      ui.toast('没有空闲主将 —— 先歇一个下来（或去「自动出征」指定）');
      return { ok: false, msg: '没有空闲主将 —— 先歇一个下来（或去「自动出征」指定）' };
    }
    var r = GAME.march.dispatch(target, 'occupy', army, gen.id,
      (cfg && cfg.scheme) || null,
      { fromCityId: city.id, duel: (s.settings && s.settings.duelAsk) });
    if (r && r.ok) ui.closeModal();
    ui.toast((r && r.msg) || '出征失败');
    if (r && r.ok) GAME.refreshAll();
    return r;
  };

  GAME.doExpConfirm = function () {    var target = ui._expTarget;
    if (!target) { ui.toast('未选择目标'); return; }
    var mode = ui._expMode || 'occupy';
    var genSel = document.getElementById('exp-gen');
    if (!genSel && mode !== 'explore') { ui.toast('请选择英雄'); return; }
    /* v91.76：主将可为空（派遣/运输/派驻无将合法）。 */
    var genId76 = genSel ? genSel.value : '';
    /* v89.103：兵力从输入框收 —— 与辎重运力的算法**同一个来源**（ui.expArmyOf） */
    var atk = ui.expArmyOf ? ui.expArmyOf() : {};
    /* v91.31（老板）：**奇观探索**走出征界面 —— 选将/选兵 → 派队（非战斗，按军力给奖励）。
       英雄带队（genSel）如同常规出征。 */
    /* v91.76（老板）：奇观统一为「探索」——层级下拉 > 0 = 挑战该层守卫，否则走探索行动。 */
    if (mode === 'explore') {
      var _wlSel = document.getElementById('exp-wl');
      var _wlv76 = _wlSel ? Number(_wlSel.value) || 0 : 0;
      var _actSel = document.getElementById('exp-act');
      var _act76 = (_actSel && _actSel.value) || ui._expWonderAct || 'collect';
      var _wgen = (GAME.state.generals || []).filter(function (g) { return g.id === genId76; })[0];
      var _fc = ui.expFromCity();
      var _wr = _wlv76 > 0
        ? GAME.wonderFightLayer(target.pid, _wlv76, _fc && _fc.id, atk, _wgen && _wgen.id)
        : GAME.wonderExplore(target.pid, _act76, _fc && _fc.id, atk, _wgen && _wgen.id);
      ui.toast(_wr.msg);
      if (_wr.ok) { ui.closeModal(); GAME.refreshAll(); if (ui.view === 'map' && ui.renderMapCanvas) ui.renderMapCanvas(); }
      return;
    }
    var md = GAME.battle.modeOf(mode);
    /* ============================================================
     * v89.103（老板「任意自身城市向其他城市进行资源运输，应当采用出征界面，
     * 完成英雄，兵种，资源数量等确认」）
     * ------------------------------------------------------------
     * 本境调运：兵 + 辎重一起走行军通道（GAME.doTransferCargo）——
     * 出发扣兵扣货，抵达入城落账（损耗 / 仓容），失败或召回原路退回。
     * ============================================================ */
    if (mode === 'dispatch' || mode === 'transport') {
      var _from5 = ui.expFromCity();
      var _to5 = (ui._expRes && ui._expRes.city) || GAME.cityById(target.id);
      if (!_from5 || !_to5) { ui.toast('城市不存在'); return; }
      /* v91.76：只有「运输」带货；「派遣」只动兵/将。 */
      var _cargo5 = {};
      if (mode === 'transport') GAME.TRANSPORT_KEYS.forEach(function (k) {
        var el5 = document.getElementById('cg-' + k);
        var v5 = el5 ? Math.floor(Number(el5.value) || 0) : 0;
        if (v5 > 0) _cargo5[k] = v5;
      });
      if (!Object.keys(atk).length && Object.keys(_cargo5).length) {
        /* v89.114：载重数从 DATA 读（此前硬编码 200/5000 —— 负重标定一改就成假文案） */
        ui.toast('请选择押运兵力 —— 辎重靠车运（板车载重 ' + DATA.TROOPS.banche.load
          + ' / 运输平台 ' + DATA.TROOPS.yunshu.load + '）');
        return;
      }
      var _r5 = GAME.doTransferCargo(_from5.id, _to5.id, atk, genId76, _cargo5, mode);
      ui.toast(_r5.msg);
      if (_r5.ok) {
        ui._expForceArmed = false;
        ui.closeModal();
        GAME.refreshAll();
      }
      return;
    }
    if (md.battle && Object.keys(atk).length === 0) { ui.toast('请选择出征兵力'); return; }
    /* v89.86（整改 P-23）：兵力悬殊二次确认 —— 实测代价：0.02:1 出兵 → 200 步行机全灭、敌损 0。
       战力比 < 0.5 时第一次点击只"上膛"（按钮变红复述后果），再点一次才真发兵。
       例外：侦查（不接战）与"占领己方野地"（到了即驻，不接战）不设此闸。 */
    var _tgt86 = ui._expRes;
    var _peaceful86 = !!(_tgt86 && _tgt86.kind === 'wild' && GAME.map.wildAt(_tgt86.ci));
    /* v89.94（B2 · E2）：闸门改按**最坏情形**拦（区间下界 ratioLo）——
       情报越差区间越宽，警告越容易触发：这是"不确定性"该有的代价。
       文案同时给点估计与误差，玩家知道自己在赌什么。 */
    var _pw86 = (md.battle && !_peaceful86 && ui.expPowerOf) ? ui.expPowerOf() : null;
    var _gateLo86 = (_pw86 && _pw86.ratioLo != null) ? _pw86.ratioLo : (_pw86 ? _pw86.ratio : null);
    if (_pw86 && _pw86.def > 0 && _pw86.mine > 0 && _gateLo86 != null && _gateLo86 < 0.5 && !ui._expForceArmed) {
      ui._expForceArmed = true;
      var _ratioTxt86 = '最坏 ' + (Math.round(_gateLo86 * 100) / 100) + ' : 1'
        + '（军师估算 ' + (Math.round(_pw86.ratio * 100) / 100) + ' ±' + Math.round(_pw86.err * 100) + '%）';
      var _btn86 = document.querySelector('#modal-root [data-action="exp-confirm"]');
      if (_btn86) {
        _btn86.className = 'btn red';
        _btn86.innerHTML = '⚠️ 兵力悬殊（' + _ratioTxt86 + '）—— 再点一次才发兵';
      }
      ui.toast('⚠️ 兵力悬殊（' + _ratioTxt86 + '）：此战恐全军覆没，再点一次才发兵');
      return;
    }
    ui._expForceArmed = false;
    /* v18：出征改为**行军队列** —— 校验/扣除在出发时完成，战斗在抵达时才打。
       于是「速度」这条属性、传送站、瞭望塔、天气、机动行军、急行军令才真正有意义。 */
    /* ⛔ v89.198（老板「清除战法这个玩法」）：战法出行校验随玩法全撤退役。 */
    /* ============================================================
     * v89.137（老板 7）：己方野地 + 已有驻将 → **纯增援**（不带将、不带计）。
     * 判据与 prepare 的硬闸同源（目标野地 garrison.genId）；这里先一步把 genId 传空，
     * 让"界面显示不带将"与"实际执行"从入口就一致（prepare 的硬闸是兜底）。
     * ============================================================ */
    var _stGen137m = false;
    if (ui._expRes && ui._expRes.kind === 'wild') {
      var _wm137 = GAME.map.wildAt(ui._expRes.x, ui._expRes.y);
      _stGen137m = !!(_wm137 && _wm137.garrison && _wm137.garrison.genId);
    }
    var _genSend137 = _stGen137m ? '' : genId76;
    var _schemeSend137 = _stGen137m ? null : (ui._expScheme || null);
    /* v144.4（C2）：作战目标（护送/斩首）随军带入（只对接战方式有效）。 */
    var _objSend = (ui._expObj && (mode === 'scout' || mode === 'raid' || mode === 'occupy'))
      ? { kind: ui._expObj, rounds: 6 } : null;
    var r = GAME.march.dispatch(target, mode, atk, _genSend137, _schemeSend137,
      { fromCityId: (ui._expFrom || null), obj: _objSend, duel: ui._expDuel,
        /* v157.70：路线**随军冻结** —— 出发后改行动台的选择不影响已在路上的队伍 */
        routeId: (GAME.agenda && GAME.agenda.routeIdOf) ? GAME.agenda.routeIdOf() : null });   /* v91.21 派出城 · v151 阵前请战 */
    ui.toast(r.msg);
    if (r.ok) {
      ui._expScheme = null;      /* v86：计已随军出发，面板状态清空 */
      ui.closeModal();
      GAME.refreshAll();
      /* 旧接口兼容：dispatch 不再立刻返回战报，故不再当场弹侦查结果 */
    }
  };

  /* 行军抵达回调（由 GAME.march.arrive 触发） */
  GAME.onMarchArrive = function (m, r) {
    GAME.refreshAll();
    /* v157.70：即时结算（未进观战）的一仗也在这里出临时牌。
       观战路径 r.result 为空 → agenda.afterBattle 按"无真实战果"判掉，
       等 _settleBattle 走 goals.afterBattle 再出一次 —— 两条路径不会重复出牌。
       只对接战方式生效：侦查 / 运输 / 采集抵达不该冒出三张牌。 */
    var _md = (GAME.battle && GAME.battle.modeOf && m) ? GAME.battle.modeOf(m.modeId) : null;
    if (GAME.agenda && GAME.agenda.afterBattle && _md && _md.battle === true) {
      try {
        GAME.agenda.afterBattle(
          { id: 'march-' + (m.id || '?'), side: 'atk', target: { name: m.name || '一处目标' } },
          (r && r.result) || {}, r);
      } catch (e) { /* 出牌失败不许拖停抵达结算 */ }
    }
    if (!r) return;
    /* ============================================================
     * v89.150（老板 5）：「不要主动直接弹出战斗界面，如果目前触发新战斗，提供一个弹窗，
     *   假设同时有多场战斗，简洁提供上方标题，下方表格样式的：目标，战斗类型，是否观战按钮」
     * ------------------------------------------------------------
     * 旧（v89.87）：挂起 → `ui.openBattlefield` 直接进战场。
     * 新：弹「战斗待指挥」清单（多场并列）；**正在观战时**不弹窗打断，只 toast 报数
     *   （否则会把正在看的那场压到下层）。
     * ============================================================ */
    if (r.pending && r.battleId) {
      if (ui._bt) {
        ui.toast('⚔ 新的战斗待指挥（待指挥 ' + ui.battleListOf().length + ' 场）—— 关闭当前战场后可查看');
        return;
      }
      ui.openBattleList();
      return;
    }
    if (r.intel && r.intel.length) {
      /* ============================================================
       * v89.102（老板）：「侦查报告不要自动冒出来」
       * ------------------------------------------------------------
       * 改前这里 `ui.openScoutResult(...)` **自动弹面板** —— 玩家正在处理别的
       * 城市（或读战报）也会被盖住，且一次出征带着侦察单元就弹一次。
       * 现在：只写一条 toast + 落公文（`battle.js` 里已把面板数据随公文存下），
       * 玩家要细看时在**公文页**点开该条 → 「展开侦查面板」。
       * v89.201：翻页锚点随面板单页化一并退役（不再需要"留一份供翻页"）。
       * ============================================================ */
      ui.toast('🔭 ' + m.name + ' 侦查回报已入公文（点「公文」查看）');
      return;
    }
    if (r.ok) {
      ui.toast('⚔️ ' + m.name + '：' + r.msg);
    } else if (r.rolled) {
      /* v89.86（整改 P-25）：抵达结算失败、兵力已折返 —— 给玩家一条看得见的回执
         （此前这条路径完全静默，玩家只会发现"兵不见了"） */
      ui.toast('⚠️ ' + m.name + '：' + (r.msg || '目标已不存在') + '，大军折返');
    }
    /* ⛔ v89.218：战事逸闻触发随故事系统退役（攻占新城 / 战斗结果都在战报里）。 */
  };
  /* ⛔ v89.218：引擎侧动作完成桥（onActionDone → 逸闻动作触发）随故事系统退役。 */

  /* 侦查结果面板（v65 重做：按侦察网络分层 × 分两页）
   * ------------------------------------------------------------
   * 老板原话：「不同侦察技巧等级应该可以侦察出**不同类型**的信息」——
   * 于是这个面板不再"一股脑全给"：
   *   · 已解锁的层：给**准确值**（同日同地多次侦查结果一致）；
   *   · 未解锁的层：显示为**锁定行**，写明「侦察网络 Lv N 可查」——
   *     锁着的东西也要让人看见它在哪儿，玩家才知道该去升什么。
   *
   * ⚠️ 还必须**分页**：满级六层全开时内容高度实测 950 屏溢出 89px、
   *   720 屏溢出 181px。按老板的硬规矩（弹窗内禁止下拉条，一律分页），
   *   拆成「敌情与缴获」/「虚实与可图之利」两页，每页都装得下。
   * ------------------------------------------------------------ */
  /* 侦查结果面板（v65 重做：按侦察网络分层 × 分两页）
   * ------------------------------------------------------------
   * ⛔ v89.201（老板 1）：「直接一页显示，不用额外点一个分层。内容划分好板块，
   *   不要缺失，也不要重复」——两页签（SCOUT_PAGES / scout-page）整条退役，
   *   改**单页四板块**：
   *     ① 敌情    守军总数 / 兵种编制 / 守将
   *     ② 城中虚实   库藏（据点则报掠夺可得）/ 规格 / 城防 / 城外 / 城内
   *     ③ 可图之利   珠宝 / 可采资源 / 产量加成 / 材料 / 军械
   *     ④ 顺手所得   拾获与意外发现（不受分层影响，收尾小节）
   *   「不要重复」已清的三处：页签与板块名双写、情报层级行每页各印一份、
   *   翻页带来的重复阅读。装得下（实机实测）：v65 两页各自 690px、
   *   合成单页 873px（xl 溢出 183）；本版加 **xxl+tall 档** +
   *   **编制表三栏化**（原表格 9 兵种 375px 是单页里最大的一块 → 三栏网格后 ~130px）
   *   后实测 over=0。旧硬规矩继续守：弹窗内不滚动；未解锁层显示锁定行
   *   （锁着的东西也要让人看见它在哪儿，玩家才知道该去升什么）。
   * ⛔ v89.202（老板 2）：「侦查报告可下拉，或各板块信息分页（以板块名称为页码）」——
   *   采纳**可下拉**（现状即成立：本面板走裸 openModal，.inner-panel 是
   *   overflow-y:auto 的滚动容器；诊断实测：内容溢出 237px 时可滚、滚到底内容可见；
   *   常规载荷 over=0 零滚动）。与「一页显示」不冲突：装得下零滚动、装满时可下拉看全，
   *   信息零隐藏。
   *   分页备选（以板块名称为页码）未实施 —— ui.modalPage 组件现成，若要一句话可切。
   * ------------------------------------------------------------ */
  ui.openScoutResult = function (target, r) {
    var U = GAME.utils;
    /* ⚠️ 分层状态在 `r.intelTiers`，**不是** `r.intel` —— 后者早就是
       "战报日志行数组"（v27 就用了这个名字），拿错了会把数组当对象用。 */
    var it = r.intelTiers || { lv: 0, list: [], got: {}, next: null };
    var html = '<div class="gold-heading">🔭 侦查回报 · ' + U.escape(target.name || '') + '</div>';
    /* 顶部：分层进度（这条科技到底给我看什么，一眼可见） */
    var tips = ['侦察网络 Lv' + it.lv];
    if (it.next) tips.push('下一层：' + it.next.name + '（还差 ' + (it.next.unlock - it.lv) + ' 级）');
    else tips.push('六层情报全开');
    html += '<div class="attr"><span class="k">情报层级</span><span class="v">' + tips.join('　·　') +
      ui.help('侦查情报按**侦察网络**等级逐层解锁：\n' +
        (it.list || []).map(function (t) {
          return '· Lv' + t.unlock + '　' + t.name + ' —— ' + (t.hint || '');
        }).join('\n') +
        '\n\n顺手所得（材料/宝物）不受分层影响，任何等级都能捡到。') +
      '</span></div>';

    /* 锁定行：明知有这东西，只是还看不见 */
    var lockRow = function (name, unlock, extra) {
      return '<div class="attr"><span class="k">' + name + '</span>' +
        '<span class="v" style="color:var(--text-dim);">🔒 需侦察网络 Lv' + unlock +
        '　<span style="font-size:var(--fs-cap);">' + (extra || '') + '</span></span></div>';
    };
    var unlockOf = function (id) {
      var u = 99;
      (it.list || []).forEach(function (t) { if (t.id === id) u = t.unlock; });
      return u;
    };
    var blind = !!r.blinded;
    /* 大雾是全局降级 —— 放头部醒目（原先埋在第 1 页页尾） */
    if (blind) html += '<div class="note-warn">大雾蔽目：侦察单元难以细察，只报得出一个大概。</div>';

    /* ---------- 板块 ① 敌情 ---------- */
    html += ui.sealH('敌情', (r.totalExact ? '准确点验' : '约略估计')
      + (r.field ? '　·　战场纵深 ' + U.numText(r.field, 0) : ''));
    html += '<div class="attr"><span class="k">守军总数</span><span class="v">' +
      (r.totalExact ? U.numText(r.gNum, 0) + ' 名'
        : ('约 ' + U.numText(r.gNum, 0) + ' 名　<span style="color:var(--text-dim);font-size:var(--fs-cap);">'
          + (it.got.total ? '（大雾，看不准）' : '（侦察网络 Lv' + unlockOf('total') + ' 可点验）') + '</span>')) +
      '</span></div>';
    if (it.got.troops && !blind) {
      /* v89.201：编制从**两列表格**改**三栏点验网格** ——
         旧表（表头+逐兵种+合计）在 9 兵种时 375px，是单页装不下时最大的一块；
         三栏后 9 兵种 ~130px、极端 18 兵种 ~230px，仍在余量内。
         信息零缺失：兵种名 / 准确数量 / 合计 全在（合计跨三栏一行）。 */
      var roster = r.roster || [];
      var gSum = roster.reduce(function (n, x) { return n + x.n; }, 0);
      if (!roster.length) {
        html += '<div class="attr"><span class="k">兵种编制</span>' +
          '<span class="v" style="color:var(--text-dim);">城中空无一人</span></div>';
      } else {
        html += '<div class="attr"><span class="k">兵种编制</span><span class="v">准确数量 · 共 ' +
          roster.length + ' 种</span></div>';
        html += '<div class="sc-troops">' + roster.map(function (x) {
          return '<span class="sc-trow"><span class="tn">' + U.escape(x.name) + '</span>' +
            '<span class="tv">' + U.numText(x.n, 0) + '</span></span>';
        }).join('') +
          '<span class="sc-trow sc-total"><span class="tn">合计</span><span class="tv">' +
          U.numText(gSum, 0) + '</span></span></div>';
      }
    } else {
      html += lockRow('兵种编制', unlockOf('troops'), blind ? '大雾蔽目' : '逐兵种的准确数量');
    }
    if (it.got.guard && !blind) {
      var gd = r.guard;
      html += '<div class="attr"><span class="k">守将</span><span class="v' + (gd ? ' bad' : '') + '">' +
        (gd ? (U.escape(gd.name) + '　' + GAME.rankOf(gd).name + ' Lv' + gd.level
          + '　统' + gd.tong + ' 勇' + gd.yw + ' 智' + gd.zm + ' 政' + gd.nz) : '无（守军无将，即无加成）') +
        '</span></div>';
    } else {
      html += lockRow('守将名册', unlockOf('guard'), blind ? '大雾蔽目' : '姓名 / 资质 / 六维');
    }

    /* ---------- 板块 ② 城中虚实 ---------- */
    html += ui.sealH('城中虚实', '点验所得，同日同地一致');
    /* ⚠️ v89.73 修 bug：产出方（battle.js 的 scoutTarget 返回值）给的字段名是
       **`resReport` / `buildReport`**，这里原先读 `r.res` / `r.build` —— 两个名字对不上，
       于是 `r.res` 恒为 undefined → **侦察网络再高也永远走 else 分支显示"🔒 需 Lv3/Lv9"**，
       玩家看到的就是"资源与建筑怎么点都看不到"。改名对齐，并把这条写进守卫。 */
    if (it.got.res && !blind && r.resReport) {
      var rr = r.resReport;
      html += '<div class="attr"><span class="k">' + rr.title + '</span><span class="v">' +
        rr.rows.map(function (x) { return x.name + ' ' + U.amtHTML(x.v); }).join('　') + '</span></div>';
    } else {
      html += lockRow('资源数量', unlockOf('res'), blind ? '大雾蔽目' : '城内库藏与幸存者');
    }
    if (it.got.build && !blind && r.buildReport) {
      var b = r.buildReport;
      html += '<div class="attr"><span class="k">城市规格</span><span class="v">' +
        b.col + '×' + b.row + '（' + b.total + ' 格）　建筑 Lv' + b.buildLv +
        '　围墙 Lv' + b.wallLv + '</span></div>' +
        '<div class="attr"><span class="k">城防 / 箭塔</span><span class="v">' +
        U.numText(b.def, 0) + ' / ' + b.towers + ' 座</span></div>' +
        /* v89.77：城外建筑单独报 —— 老板要的是"城**内外**建筑全是 12/16"，
           原先只报城内，他看不到城外那半，没法确认。 */
        '<div class="attr"><span class="k">城外建筑</span><span class="v">Lv' + (b.extLv || b.buildLv) +
        '（共 ' + (b.extN || 0) + ' 块：净化厂 / 水培温室 / 发电站 / 电弧熔炉）</span></div>' +
        '<div class="attr"><span class="k">城内建筑</span><span class="v" style="font-size:var(--fs-sub);">' +
        (b.items || []).map(function (x) { return x.name + '×' + x.n; }).join('　') +
        '　居所×' + b.minfang + '</span></div>';
    } else {
      html += lockRow('建筑工事', unlockOf('build'), blind ? '大雾蔽目' : '城内建筑种类与座数、围墙等级');
    }

    /* ---------- 板块 ③ 可图之利 ---------- */
    html += ui.sealH('可图之利', '掠夺 / 占领的收益');
    if (it.got.spoils && !blind && r.spoils) {
      var sp = r.spoils;
      html += '<div class="attr"><span class="k">掠夺可得珠宝</span><span class="v">' +
        ((sp.jewels || []).join('、') || '—') + '</span></div>';
      html += '<div class="attr"><span class="k">占领可采资源</span><span class="v">' +
        (sp.gatherName ? ('<b>' + sp.gatherName + '</b>（可派军采集）') : '只产加成，无可采之物') + '</span></div>';
      if (sp.terrainBonus) {
        var pb = [];
        for (var k in sp.terrainBonus) pb.push(({ grain: '净水', wood: '生物质', stone: '电能', iron: '废钢', gold: '旧币' }[k] || k)
          + ' +' + Math.round(sp.terrainBonus[k] * 100) + '%');
        html += '<div class="attr"><span class="k">占领产量加成</span><span class="v">' + pb.join('　') + '</span></div>';
      }
      html += '<div class="attr"><span class="k">可获材料</span><span class="v">' + ((sp.materials || []).join('、') || '—') + '</span></div>';
      html += '<div class="attr"><span class="k">军械</span><span class="v">' + (sp.equip || '—') +
        ui.help('可获宝物类型：\n' + (sp.types || []).join('\n')) + '</span></div>';
    } else {
      html += lockRow('可图之利', unlockOf('spoils'), blind ? '大雾蔽目' : '珠宝 / 材料 / 军械 / 可采资源');
    }

    /* ---------- 板块 ④ 顺手所得（不受分层影响） ---------- */
    if ((r.loot && r.loot.length) || r.treasure) {
      html += ui.sealH('顺手所得', '不受分层影响');
      if (r.loot && r.loot.length) {
        html += '<div class="attr"><span class="k">顺手所得</span>' +
          '<span class="v good">' + r.loot.join('、') + '</span></div>';
      }
      if (r.treasure) {
        html += '<div class="attr"><span class="k">意外发现</span>' +
          '<span class="v good">' + U.escape(r.treasure) + '</span></div>';
      }
    }

    html += '<div class="modal-foot"><button class="btn" data-action="close-modal">知道了</button></div>';
    /* v89.201：xxl + tall 档（1200 × min(920, app-h−40)）—— 单页实机实测 over=0；
       低分辨率下由 tall 的 calc 自动缩（不是写死高度）。 */
    ui.openModal(html, { size: 'xxl', tall: true });
  };

  /* 兼容旧入口：统一走三方式出征 */

  /* ⛔ v91.36（老板）：「占领旧都并非结束，删除此弹窗界面及其开局功能」——
     `GAME.checkVictory`（攻占旧都灰烬城 → 「天下一统」弹窗 + 重新开局）**整条退役**。
     占领旧都现在只是普通的一次攻城（照样拿城、拿威望向、进公文），不再弹终结界面、
     不再置 `GAME._won`、不再提供"重新开局"入口（开局走顶栏「设置 · 新游戏」本来就有）。
     调用点（battle.js 攻城成功后）已同步删除。 */

  /* --------- 存档动作 --------- */
  GAME.doSave = function () {
    if (GAME.saveGame()) ui.toast('💾 游戏已保存');
    else ui.toast('保存失败');
  };
  GAME.doNewGame = function () {
    /* v158.9（老板「复杂留给系统·处处一样」）：原生 confirm 换成项目自建确认弹窗。
       清档是高危不可逆操作，必须走 ui.openModal 同一套（可主题化、可读屏），
       并写明代价（当前进度将被清除、无法撤销），红键一击执行 + 取消。 */
    var html = '<div class="gold-heading">重新开始</div>';
    html += '<div class="attr"><span class="k">影响</span><span class="v" style="color:var(--red-light)">当前进度将被清除</span></div>';
    html += '<div class="note">此操作<b>不可撤销</b>：当前存档（城市、英雄、兵力、进度）将全部清除，从零开始。</div>';
    html += '<div class="panel-foot">'
      + '<button class="btn red" data-action="new-game-do">确定重新开始</button>'
      + '<button class="btn" data-action="close-modal">取消</button></div>';
    ui.openModal(html);
  };
  GAME.doNewGameCommit = function () {
    GAME.clearSave();
    GAME.state = null;
    location.reload();
  };

  /* --------- 刷新 --------- */
  GAME.refreshView = function () { ui.renderView(ui.view); };
  GAME.refreshAll = function () {
    ui.syncHeader();
    ui.syncBadges();
    ui.renderSide();
    ui.renderView(ui.view);
    ui.renderLog();
  };

  /* --------- 地图点击 --------- */
  function handleCanvasClick(e) {
    var t = e.target;
    /* v91.30：星系视图 —— 点星球进入其管理界面。 */
    if (t && t.id === 'galaxyCanvas') {
      if (GAME.ui.galaxyClick) GAME.ui.galaxyClick(e.clientX, e.clientY);
      return;
    }
    if (t && t.id === 'mapCanvas') {
      var G = GAME.map;
      var hit = G.pick(t, e.clientX, e.clientY);
      if (hit) {
        /* ⛔ v157.85：前传的「点击 = 君主走路 / 就地动手」分支已删（前传整段退役）。 */
        /* ============================================================
         * v158.20（老板「去掉人物模式 · 只提示人物位置 · 让人物真实走动起来」）
         * ------------------------------------------------------------
         * `#mapCanvas` 上同时挂着本函数（2D 兜底）与 `map3d` 的 pointerup（3D pickAt）。
         * 实测点一格时是**本函数先响应**（面板是 openLandModalCi 开的），
         * 于是 3D 那条 `_openAndWalk` 根本没被走到 —— "点图行走"看着完全没生效。
         * 所以这里也接同一个 `walkTo` 出口：点哪，小人就真的走过去（重复设同一目标无害）。
         * ============================================================ */
        /* v158.67（老板「取消左键点地选方向，仅由 WSAD 决定运动」）：
           这条 2D 兜底路径原来也会触发"点哪走哪"。位移的唯一来源改成 WASD，
           点图只负责开面板（下面那些 openCityPanel / openLandModal 照旧）。 */

        /* v158.41（老板「总是分层，不要立即出征」）：点敌方城不再直跳 ⚔️出征界面，
           改走 openCityPanel（🏙 看城详情 + 底部侦查/掠夺/占领按钮），与 3D 同口径分层。 */
        if (hit.kind === 'npc') {
          ui.openCityPanel(hit.city);
        } else if (hit.kind === 'player') {
          /* v60（需求 4）：老板：「**不要一点击地图就直接进入城市**」。
             改前点自己的城会立刻 setView('city') + setCity（副作用：当前城被换掉、
             侧栏数据全变），玩家只想看一眼都得先"进去再出来"。
             现在弹「城市面板」：先看摘要，再自己选 进入 / 运输 / 派遣 / 改名。 */
          ui.openCityPanel(hit.city);
        } else if (hit.kind === 'fort') {
          ui.openFortModal(hit.fort);
        } else if (hit.kind === 'wild') {
          /* v23（需求 1）：已占野地不再是"只弹一句提示"，直接进管理面板。
             ⛔ v156.15b：这里曾先弹手势条再进面板（老板：「这不是套娃吗」）→ 恢复直调。 */
          ui.openLandModalCi(hit.ci);
        } else {
          /* v151（老板「地图就是本体」）：2D 兜底路径也要给未探明格一个手势 ——
             与 3D 的 map3d.pickAt 同口径：点雾里 = 派队过去看看。 */
          /* ⛔ v158.43（老板「不要再弹出这个了『未探明地块』」）规则变更：
             雾格一级详情面板（openFogModalCi）退役 —— 按诉求 2 拍板口径
             「常规点击地面无响应」，2D 点未探明格静默（不弹、不 toast）；
             勘探入口在建造模式。 */
          var _fog43 = GAME.fog && GAME.fog.get && GAME.fog.get(hit.ci) === 0;
          if (!_fog43) ui.openLandModalCi(hit.ci);
        }
      }
    }
  }

  /* --------- 事件委托 --------- */
  function bindEvents() {
    /* 会话日志：用户一旦手动滚动，就不再自动拉到底 */
    var logEl = null;
    try { logEl = document.querySelector('#sys-log'); } catch (e) { logEl = null; }
    if (logEl && logEl.addEventListener) logEl.addEventListener('scroll', function () { logEl._touched = true; });

    /* ============================================================
     * 悬停浮层（v37 · 需求 2）：**事件委托**，不逐个元素挂
     * ------------------------------------------------------------
     * 逐个挂会因重绘（翻页/切页签/换排序）而全部失效 —— 本项目在这上面
     * 已经栽过（按钮重绘后点击无反应）。委托在 document 上，与重绘无关。
     * 用 mouseover/mouseout（会冒泡）而不是 mouseenter/mouseleave（不冒泡）。
     * ============================================================ */
    document.addEventListener('mouseover', function (e) {
      var tip = GAME.ui.tipFor(e.target);
      if (tip) {
        /* v89.197（老板 5）：title 兜底升级 —— 悬停时把原生 title 暂存到
           data-title-bk 后摘除（防"浏览器原生提示 + #tip-layer 浮层"双显，
           且原生 title 约 1 秒后才出现，会盖在浮层上方）；mouseout 负责恢复。 */
        if (tip.native && tip.anchor.getAttribute && tip.anchor.getAttribute('title')) {
          tip.anchor.setAttribute('data-title-bk', tip.anchor.getAttribute('title'));
          tip.anchor.removeAttribute('title');
        }
        GAME.ui.tipShow(tip.html, tip.anchor);
      } else GAME.ui.tipHide();
    });
    document.addEventListener('mouseout', function (e) {
      /* v89.197（老板 5）：离开"暂存过 title"的元素 → 恢复原生 title
         （只在该元素确实没有新 title 时写回 —— 悬停期间被代码更新过 title 的，以新的为准）。 */
      var bkEl = (e.target.closest) ? e.target.closest('[data-title-bk]') : null;
      if (bkEl && !(e.relatedTarget && bkEl.contains && bkEl.contains(e.relatedTarget))) {
        var bkV = bkEl.getAttribute('data-title-bk');
        if (bkV != null && !bkEl.getAttribute('title')) bkEl.setAttribute('title', bkV);
        bkEl.removeAttribute('data-title-bk');
      }
      if (!GAME.ui.tipFor(e.target)) return;
      /* 移进同一浮层源的子元素不算离开 */
      if (e.relatedTarget && GAME.ui.tipFor(e.relatedTarget)) return;
      GAME.ui.tipHide();
    });
    /* 滚动 / 改尺寸后浮层位置就失效了 —— 直接收起来，比停在错误位置好 */
    document.addEventListener('scroll', function () { GAME.ui.tipHide(); }, true);
    window.addEventListener('resize', function () { GAME.ui.tipHide(); });

    document.addEventListener('click', function (e) {
      /* v89.219（老板 1）：长按连发结束后紧跟的那一次 click 吞掉（否则连发之外多升一级）。 */
      if (ui._holdSuppress) { ui._holdSuppress = false; e.preventDefault(); return; }
      /* v89.189（老板 1）：「无法操作 → 弹窗给原因」——**先按 data-why 找**：
         受阻元素可能**没有 data-action**（灰兵种卡等的 action 已随死 case 退役），
         只靠下面 `closest('[data-action]')` 会漏掉它们（实机实测：点灰卡无反应）。
         命中即弹「无法执行」窗，不再往下走分发。 */
      var tw189 = e.target.closest ? e.target.closest('[data-why]') : null;
      if (tw189) { GAME.ui.openWhyAsk(tw189); e.preventDefault(); return; }
      var t = e.target.closest('[data-action]');
      /* v53：**`<select>` 不走 click 分发**。
         展开列表靠的是"点一下"——那个 click 会命中这个 select 自身（它带 data-action），
         若在这里就 dispatch，处理函数里的重绘会把这个 select 元素换掉，
         原生下拉列表随之立刻合上（老板原话："点出来列表马上收回去了"）。
         下拉框只由下面的 change 监听处理。
         ⛔ v89.191（老板：「自动征兵的触发线和目标的数值框都不可填写」）：**`<input>` 同样不走** ——
         数字框带 data-action，点它会被当按钮派发（autotrain-set → ui.renderView 重建 DOM），
         输入框当场被换掉、**焦点秒丢** → 永远填不进去（实机取证：真点后 focused=false、
         而状态值却被"点击"提交了）。输入类一律由 change 监听处理
         （下拉 / 复选 / 数字三条线都已齐），点击交还浏览器原生聚焦行为。 */
      if (t && (t.tagName === 'SELECT' || t.tagName === 'INPUT')) return;
      if (t) {
        /* v89.189：受阻弹窗已在函数顶部按 data-why 收口（tw189）——
           这里只剩旧的"class 含 disabled 直接 return"兜底（渲染后都应已被软化标注） */
        if (t.classList.contains('disabled')) return;      /* 兜底：无原因的旧禁用元素 */
        var action = t.getAttribute('data-action');
        GAME.action(action, t);
        e.preventDefault();
        return;
      }
      /* v91.00（老板）：**点弹窗外区域 → 关闭弹窗**（提示性 / 否决性小窗都适用）。
         · 仅命中「遮罩本身」（.modal-mask）才算点外面 —— 点 .modal 内容区不关；
         · noClose 的窗不关（必须做选择才能继续：ui._noOutsideClose，由 openModal 注入）；
         · 长按连发吞掉的那一次已在函数顶部 return，不会误触。 */
      if (e.target && e.target.classList && e.target.classList.contains('modal-mask')
          && GAME.ui._maskEl && GAME.ui._maskEl.isConnected && !GAME.ui._noOutsideClose) {
        GAME.ui.closeModal();
        if (GAME.refreshView) GAME.refreshView();
        return;
      }
      handleCanvasClick(e);
    });
    /* ============================================================
     * v89.219（老板 1）：**长按连续强化** —— 强化 / 整套 / 调校三枚底键，按住不放即连续执行。
     * ------------------------------------------------------------
     *   · 按下（mousedown 左键 / touchstart）→ 过 HOLD_DELAY 判定为长按 → 立刻执行一发，
     *     其后每 HOLD_EVERY 一发，直到：松开 / 失焦 / 键不可用（disabled 或已软化 data-why）。
     *   · ⚠️ 每发都**重新查询"屏幕上当前那枚键"** —— 每次强化都会重建面板（reopenKeepScroll），
     *     持有旧节点 = 持有孤儿节点（点击不再冒泡、读到的也是旧值）。
     *   · 连发期间静音 toast（ui._holdMode）；松手后的那一次原生 click 由 ui._holdSuppress 吞掉。
     * ============================================================ */
    ui.HOLD_ACTS = ['enhance-item', 'enhance-set', 'ling-temper-item', 'gen-exp-till'];
    ui.HOLD_DELAY = 320;        /* 长按判定阈值（毫秒）——短点一下不触发连发 */
    ui.HOLD_EVERY = 180;        /* 连发间隔（毫秒） */
    ui._hold = null;
    ui._holdMode = false;       /* 连发期：doEnhance / doEnhanceSet / doLingTemper 静音 toast */
    ui._holdSuppress = false;   /* 吞掉长按后的那一次 click */
    ui.holdStop = function () {
      var h = ui._hold;
      if (!h) return;
      if (h.t1) clearTimeout(h.t1);
      if (h.t2) clearInterval(h.t2);
      if (h.fired > 0) ui._holdSuppress = true;
      ui._hold = null;
      ui._holdMode = false;
    };
    ui.holdFire = function (h) {
      var btn = document.querySelector('[data-action="' + h.act + '"]');
      if (!btn || btn.disabled === true || (btn.getAttribute && btn.getAttribute('data-why'))) {
        ui.holdStop();
        return false;
      }
      GAME.action(h.act, btn);
      h.fired++;
      return true;
    };
    ui.holdStart = function (act) {
      ui.holdStop();
      ui._holdSuppress = false;
      var h = ui._hold = { act: act, fired: 0, t1: 0, t2: 0 };
      h.t1 = setTimeout(function () {
        ui._holdMode = true;
        if (ui.holdFire(h)) h.t2 = setInterval(function () { ui.holdFire(h); }, ui.HOLD_EVERY);
      }, ui.HOLD_DELAY);
    };
    var _holdDown = function (e) {
      if (e.type === 'mousedown' && e.button !== 0) return;
      var el = (e.target && e.target.closest) ? e.target.closest('[data-action]') : null;
      if (!el) return;
      var act = String(el.getAttribute('data-action') || '');
      if (ui.HOLD_ACTS.indexOf(act) < 0) return;
      ui.holdStart(act);
    };
    document.addEventListener('mousedown', _holdDown);
    document.addEventListener('touchstart', _holdDown, { passive: true });
    window.addEventListener('mouseup', ui.holdStop);
    window.addEventListener('touchend', ui.holdStop);
    window.addEventListener('touchcancel', ui.holdStop);
    window.addEventListener('blur', ui.holdStop);
    /* ============================================================
     * v89.141（老板 0 · 按建议执行）：背包宝物的**批量使用**入口 ——
     *   单击格子 = 用 1 个（既定）；**右键** = 开「用几个」小窗（整叠）。
     *   只认带 `data-bulk` 的格子（当前 = 宝物页的就地使用类）；其它位置右键
     *   行为不变（保留浏览器默认菜单）。
     * ============================================================ */
    document.addEventListener('contextmenu', function (e) {
      var t = (e.target && e.target.closest) ? e.target.closest('[data-bulk]') : null;
      if (!t) return;
      e.preventDefault();
      /* 直调 ui 出口（右键是**补充入口**、格子自身仍带 use-bag-item 动作）——
         不另立 `bulk-use-ask` case（它永远没有 data-action 触发点，audit 会报不可达）。 */
      /* ⚠️ 本文件全局名是 `GAME`（不是 `G`）—— 写 `G.ui` 会 ReferenceError（实测抓出） */
      GAME.ui.openBulkUse(t.dataset.key);
    });
    /* ============================================================
     * v89.88（老板需求 4）：大地图悬浮浮层 —— 地块「坐标 + 等级」
     * ------------------------------------------------------------
     * 复用既有浮层系统（ui.tipShow / tipHide，与 data-tip 提示同一层渲染）。
     * 按"格"节流：同一格内的 mousemove 不重绘（浮层稳稳停住，不追鼠标抖）；
     * 换格才更新、移出画布即收起。拾取走 GAME.map.pick（与点击同一条路）。
     * ============================================================ */
    var _mapHoverKey = null;
    document.addEventListener('mousemove', function (e) {
      var t = e.target;
      if (!t || t.id !== 'mapCanvas') return;
      var hit = GAME.map.pick(t, e.clientX, e.clientY);
      var key = hit ? (hit.kind + '@' + hit.x + ',' + hit.y) : 'none';
      if (key === _mapHoverKey) return;                       /* 同格：不重绘 */
      _mapHoverKey = key;
      var tip = (hit && GAME.ui.mapTipFor) ? GAME.ui.mapTipFor(hit) : null;
      if (!tip) { GAME.ui.tipHide(); return; }
      GAME.ui.tipShow(tip, {
        getBoundingClientRect: function () {
          return { left: e.clientX, top: e.clientY, bottom: e.clientY, width: 0, height: 0 };
        },
      });
    });
    document.addEventListener('mouseout', function (e) {
      if (!e.target || e.target.id !== 'mapCanvas') return;
      _mapHoverKey = null;
      GAME.ui.tipHide();
    });
    /* v45（需求 3）：`<select>` 触发的是 change 而非 click，走不了上面那套 click 委托。
       这里**仍然转交给同一个 GAME.action 分发**（而不是另写一段 if），
       好处：动作仍集中在一张表里，点选/下拉不会各写一套处理器，
       也不会被 audit 误判成"有按钮但无处理器"的孤儿动作。 */
    document.addEventListener('change', function (e) {
      var el = e.target;
      /* v89.133：复选框同走动作表（战术「出城迎战」是首个勾选项） */
      var _hit = el && el.getAttribute && el.getAttribute('data-action') &&
        (el.tagName === 'SELECT' || (el.tagName === 'INPUT' && el.type === 'checkbox'));
      if (_hit) GAME.action(el.getAttribute('data-action'), el);
    });
    /* 数量输入框：手输后同步到状态（面板重绘时不丢） */
    /* v89.116（老板「显示比例实质改不了比例」）：滑块此前**没有监听** ——
       input 只做实时预览（不重绘，拖动不断），change 才落库 + 重绘。 */
    document.addEventListener('input', function (e) {
      if (e.target && e.target.id === 'zoom-range' && ui.previewZoom) ui.previewZoom(e.target.value);
    });
    document.addEventListener('change', function (e) {
      if (e.target && e.target.id === 'zoom-range') GAME.doSetZoom(Number(e.target.value));
    });
    /* v89.190（老板 2）：自动征兵的数值输入 —— change（失焦/回车）落库并重绘自动页；
       与 select / checkbox 同一分发（动作仍集中一张表，audit 不误报孤儿）。 */
    document.addEventListener('change', function (e) {
      var el = e.target;
      if (el && el.tagName === 'INPUT' && el.type === 'number' &&
          el.getAttribute && el.getAttribute('data-action')) {
        GAME.action(el.getAttribute('data-action'), el);
      }
    });
    document.addEventListener('input', function (e) {
      if (e.target && e.target.id === 'train-count') GAME.syncTrainQty(e.target.value);
    });
    /* v89.102（沙盘）：帧滑条拖动 → 直接跳帧（回放态） */
    document.addEventListener('input', function (e) {
      var el = e.target;
      if (el && el.id === 'sd-range' && ui.sdSet) ui.sdSet(Number(el.value));
    });
    /* v145：投送面板「带人」滑块 —— 拖动时实时改启动按钮的可用态（不重绘整页） */
    document.addEventListener('input', function (e) {
      var el = e.target;
      if (el && el.getAttribute && el.getAttribute('data-action') === 'ix-cols') {
        ui.ixColsPreview(Number(el.value) || 0);
      }
    });
    document.addEventListener('click', function (e) {
      var tab = e.target.closest('.topnav .tab[data-view]');
      if (!tab) return;
      /* v156.33（老板「顶上还是把游商啥的搞没了」）：锁着的页签**看得见但进不去**。
         点它给一句人话（还差什么），而不是静默无视 —— 灰着点了没反应同样让人以为坏了。 */
      if (tab.classList.contains('tab-locked')) {
        ui.toast('暂时进不去：' + (ui.gateWhyText ? ui.gateWhyText() : '先站稳脚跟'));
        return;
      }
      ui.setView(tab.dataset.view);
    });
    /* 出征弹窗内的兵力输入 → 实时更新行军预估（速度由最慢兵种决定，填兵后才准） */
    document.addEventListener('input', function (e) {
      var el = e.target;
      if (el && el.type === 'number' && el.id && el.id.indexOf('exp-') === 0 && ui.updateExpMarch) {
        ui.updateExpMarch();
        /* v91.76：兵力一变，运输辎重的「上限」列与输入 max 同步刷新。 */
        if (ui.syncCargoEst) ui.syncCargoEst();
      }
    });
    /* v27（需求 9）：窗口尺寸变化 → 重绘棋盘。
       棋盘格边长是按实测容器算的（ui.fitBoard / ui.fitMapCell），
       不重绘就会停在旧尺寸上：窗口拉大后棋盘还是小的，四周空一大片。
       只重绘**棋盘类**视图 —— 任务/公文等页面重绘会打断正在填的表单。 */
    var _rsTimer = null;
    window.addEventListener('resize', function () {
      if (_rsTimer) clearTimeout(_rsTimer);
      _rsTimer = setTimeout(function () {
        _rsTimer = null;
        if (ui.view === 'city' || ui.view === 'ext' || ui.view === 'map') ui.renderView(ui.view);
      }, 120);
    });
    /* v158.14（老板「我键盘的上下左右还是什么样」）：方向键 = WASD 同义别名。
       ★ 必须在下面 keydown / keyup 两个 handler 注册前赋值。
       城内旧场景（scene3d）本来就是「WASD / 方向键」同义，星球人物态却只认
       Key[WASD] —— 玩家凭直觉按方向键毫无反应，等于没有走动入口。 */
    var AV_KEY_ALIAS = { ArrowUp: 'w', ArrowDown: 's', ArrowLeft: 'a', ArrowRight: 'd' };
    /* ============================================================
     * v158.64（老板「梳理快捷键，避免冲突，利于操作」）
     * ------------------------------------------------------------
     * **键位表的唯一来源**。以前键位散在三处（main.js 的 handler、
     * map3d 的鼠标语义、设置页那一段手写文案），互相对不上：
     *   · 设置页还写着 v158.43 的「E 加速 / Q 减速 · W S 俯仰」；
     *   · 底栏印的是 v158.63 的新键位 —— 同屏两套说法；
     *   · R 同时是"建造旋转"和"起降"，1–9 同时是"切页签"和"建造槽位编号"。
     * 现在：所有可见键位只从这张表渲染（设置页 + 断言都读它），
     *   `c` 是**代码里真正判定的键名**（e.code，布局无关），用于：
     *     ① 同一 scope 内不许同一个键出现两次（冲突自检，见 smoke §628②）；
     *     ② 表里写了、代码里没判 → 说明文案又在骗人（§628③）。
     * scope 之间允许同名（数字键在"通用"切页签、在"建造"选槽位 —— 状态互斥）。
     * ============================================================ */
    GAME.KEYMAP = [
      { s: '通用', k: 'Esc', c: ['Escape'], t: '关弹窗 / 取消「移动地块」' },
      { s: '通用', k: '1 – 9', c: ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5',
        'Digit6', 'Digit7', 'Digit8', 'Digit9'], t: '切页签（城/外/图/将/军/任/商/包/藏）· 建造模式下改为 1–8 选槽位' },
      { s: '通用', k: 'Shift + 1 – 3', c: ['Shift+Digit1', 'Shift+Digit2', 'Shift+Digit3'], t: '公文 / 自动 / 设置' },
      { s: '通用', k: 'Tab / Enter', c: [], t: '弹窗内切焦点 / 确认' },
      { s: '通用', k: 'F2', c: ['F2'], t: '性能条开关（只读统计）' },
      /* v158.75（老板「M 键三档轮转」） */
      { s: '地图', k: 'M', c: ['KeyM'], t: '地图三档：无 → 小地图 → 大地图（只用一个键轮转）' },
      /* v158.76（老板「建立武器库及资产，建立操纵方式」） */
      { s: '武器', k: 'J', c: ['KeyJ'], t: '开火（按住连发；地面用随身武器，登机后自动切舰载武器）' },
      { s: '武器', k: 'V', c: ['KeyV'], t: '切换当前槽位的武器（随身 / 舰载 各两把）' },
      { s: '地面', k: 'W A S D · ↑ ↓ ← →', c: ['KeyW', 'KeyA', 'KeyS', 'KeyD',
        'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'], t: '走动（屏幕方向，与镜头无关）' },
      /* v158.73（老板「增加人物动作：空格跳跃 / 双击空格飞行包 / Shift+方向 加速跑」） */
      { s: '地面', k: '空格', c: ['Space'], t: '跳跃' },
      { s: '地面', k: '双击空格', c: [], t: '飞行包：短暂飞起 + 缓慢降落；此时按方向键可**快速突进**' },
      { s: '地面', k: 'Shift + 方向', c: ['ShiftLeft', 'ShiftRight'], t: '疾跑（×1.7）；飞行包期间再乘 ×1.9' },
      { s: '地面', k: '左键', c: [], t: '拖动 = 平移镜头（点地不再走路）' },
      { s: '地面', k: '左键按住 ≥0.55 秒', c: [], t: '给飞行器指引航向（松手确认，机体缓慢转向）' },
      { s: '地面', k: '右键单击', c: [], t: '打开该地块菜单（与左键点格同一个面板）' },
      { s: '地面', k: '右键拖动', c: [], t: '环顾四周；**鼠标指着飞行器**时改绕机体观察；双击回正' },
      { s: '地面', k: '滚轮', c: [], t: '升降视野高度' },
      { s: '地面', k: 'E', c: ['KeyE'], t: '交互：开地块 / 上车 / 对话' },
      { s: '地面', k: 'F', c: ['KeyF'], t: '登机 / 下机（切换操纵对象）' },
      { s: '地面', k: 'Q', c: ['KeyQ'], t: '退出街区（街区态）' },
      { s: '空中', k: '右键拖动', c: [], t: '只转相机观察角（绕机体），不影响航向；双击回机尾' },
      { s: '空中', k: 'G', c: ['KeyG'], t: '导航回本城上空（按 A/D 立刻取消）' },
      /* ⛔ v158.70：翻滚随 Q/E 让位退役（Q/E 已是油门）——
         "翻滚"这一行不再列出，避免说明书编一套、代码跑另一套。 */
      /* v158.70（老板「将加减速和 WS 区分开：Q 加速、E 减速」）：
         油门与方向各占一组键，**不许重叠**。 */
      { s: '空中', k: 'Q / E', c: ['KeyQ', 'KeyE'], t: '主推进：沿机头加速 / 减速（过质心，E 优先）' },
      { s: '空中', k: 'A D · ← →', c: ['KeyA', 'KeyD'], t: '左右横移 / 转向（有惯性）' },
      /* v161.6（老板「加减速和 WS（爬升下降）区分，QE 为加减速」）：
         Q/E 沿机头油门；W/S 机头俯仰（不是电梯升降）；A/D 转向。 */
      { s: '空中', k: 'W S · ↑ ↓', c: [], t: '机头上下力：推/拉机头产生俯仰力矩（不是电梯升降）' },
      { s: '空中', k: '姿态', c: [], t: '近地面自动贴合地形走势；速度稳定后进入**定高定速巡航**' },
      { s: '空中', k: 'R', c: ['KeyR'], t: '起降：低空进入着陆程序 / 已登机则升空' },
      { s: '空中', k: 'F', c: [], t: '飞行中不响应（先落地再下机）' },
      { s: '建造', k: '左键', c: [], t: '放置手持物 / 拖刷整平' },
      { s: '建造', k: '右键', c: [], t: '放下手持物' },
      { s: '建造', k: 'T', c: ['KeyT'], t: '旋转 45°（手上的东西）' },
      { s: '建造', k: '1 – 8', c: ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5',
        'Digit6', 'Digit7', 'Digit8'], t: '选当前页签的第 N 个槽位' },
      /* 城内/战场是**另一层**（scene3d 自己的 keydown + stopPropagation），
         与大世界互斥；列在这里是为了"一处查全"，不是因为会同时生效。 */
      { s: '城区 · 战场', k: 'W A S D · Shift · E · Esc', c: [],
        t: '走 / 跑（Shift）/ 交互（E 或 Enter）/ 退出 3D 场景' }
    ];
    /* Esc 关闭当前弹窗（与右上角 × / 底部「关闭」等价）；顺带取消「移动地块」的待选状态 */
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' || e.keyCode === 27) {
        if (ui._moveFrom != null) { ui._moveFrom = null; ui.toast('已取消移动'); }
        if (ui.modalVisible && ui.modalVisible()) {
          ui.closeModal();
          if (GAME.refreshView) GAME.refreshView();
        }
        return;
      }
      /* v89.207（老板 1·快赢②）：数字键 1-9 快速切视图 —— 与顶栏页签同一出口 setView；
         顺序 = 顶栏可见页签从左往右（城/外/图/将/军/任/商/包/藏）；
         输入/选择态、组合键、弹窗打开时一律不触发（不抢输入、不抢弹窗内导航）。
         Esc 关弹窗为 v89 既有（本轮快赢②的另一半 = 验其已生效，不重复实现）。 */
      /* v89.210（规划二）：弹窗键盘流 —— Tab 焦点圈 / Enter 激活 div[data-action]。
         放在输入态守卫之前（弹窗内输入框的 Tab 也要圈住）；无弹窗时自然空转。 */
      if (ui.modalKeyNav && ui.modalKeyNav(e)) return;
      var _tn207 = (e.target && e.target.tagName) || '';
      if (_tn207 === 'INPUT' || _tn207 === 'TEXTAREA' || _tn207 === 'SELECT') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (ui.modalVisible && ui.modalVisible()) return;
      /* ============================================================
       * v158.56（老板「设置飞行器的起飞降落程序」）：**空格 = 起飞 / 降落**。
       * 地表（走路态）按 = 启动起飞程序；高空飞行按 = 启动降落程序。
       * 程序期间由 map3d._tickProgram 接管位姿，玩家输入不打断。
       * 弹窗/输入框已在上面 return；按钮/链接聚焦时不吃空格（保留原生激活）。
       * ============================================================ */
      /* ============================================================
       * v158.62（老板「设置 F 作为登入飞行器的按键」）
       * ------------------------------------------------------------
       * F = 登机 / 下机（切换**操纵对象**）；空格只管起降。
       *   地面（人在外面）→ F 登机 → 操纵对象变成飞行器
       *   已登机（还没起飞）→ F 下机 → 操纵对象变回人物
       * 输入焦点在按钮/输入框时不抢（避免打字触发）。
       * ============================================================ */
      /* ============================================================
       * v158.68（老板第 9 条「飞行中的目标指示寻路，比如回本城，将会飞行至
       *   本城上空，等」）—— G = 导航回本城
       * ------------------------------------------------------------
       * 只在"人在开、在巡航"时消费。真正的转向/调速在 _tickFlight 的
       * goto 段里做（这里只下指令，不改姿态）。按 A/D 会立刻取消导航。
       * ============================================================ */
      if (e.code === 'KeyG' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
        var _Mg68 = GAME.map3d;
        var _tnG = (e.target && e.target.tagName) || '';
        if (_Mg68 && _Mg68.flyGotoCity && _Mg68._fly
            && _Mg68._fly.active && _Mg68._fly.phase === 'cruise'
            && _tnG !== 'BUTTON' && _tnG !== 'A' && _tnG !== 'INPUT' && _tnG !== 'TEXTAREA') {
          if (_Mg68.flyGotoCity()) { e.preventDefault(); return; }
        }
      }
      if (e.code === 'KeyF' && !e.repeat) {
        var _Mfb = GAME.map3d;
        var _tnF = (e.target && e.target.tagName) || '';
        if (_Mfb && _Mfb.flyBoard
            /* v161.78：按钮/链接焦点不再吞 F —— 点过「飞行器/回本城」后焦点留在按钮上，
               物理 F 的 e.target 是 BUTTON，旧条件把登机整个挡掉（老板「始终登不上」根因）。 */
            && _tnF !== 'INPUT' && _tnF !== 'TEXTAREA') {
          var _fst = _Mfb._fly || {};
          var _did = false;
          /* 人在地面（不在机上）→ 登机；已登机未起飞 → 下机。
             ⚠️ 不按 landed/dock 细分：_tickFlight 在 _surf 时会把 phase 归一成
             dock，把两个名字都列上反而容易漏（v158.62 探针③踩过）。 */
          /* v158.63：**人到底在不在机上**由 phase 判定，不看 active ——
             active 现在只表示"在操纵"，落地停稳后立刻是 false（但人还在驾驶位）。
               landed（刚落地）/ boarded（已登机未起飞）→ F = 下机
               dock（已下机、机停在地上）             → F = 登机 */
          /* v161.51：以"人在不在机上"为准，不再用 landed/dock 猜。
             landed 可能是人已下机、也可能是刚落地没下机；只有 inVehicle 是事实。 */
          /* ⛔ 2026-12-05 修「落地后按 F 下不来」：`inVehicle()` **不含 landed**
             （它只表示"在操纵/被冻结"，落地停稳后 active=false），
             于是刚落地时 F 被分派成 flyBoard —— 又登一次机，要按两次 F 才出得来。
             "人在不在机上"的正解是 `_onShipNow()`：landed/boarded/active 都算。 */
          var _onShipF = _Mfb._onShipNow ? !!_Mfb._onShipNow()
            : !!(_Mfb.inVehicle && _Mfb.inVehicle());
          if (_onShipF) {
            _did = !!(_Mfb.flyExit && _Mfb.flyExit());   /* 下机 */
          } else {
            _did = !!_Mfb.flyBoard();                    /* 登机 */
          }
          if (_did) { e.preventDefault(); return; }
        }
      }
      /* ============================================================
       * v158.63（老板「按 R 键进入着陆程序」「重新登入飞机后不可直接操纵，
       *   需按 R 键升空方可操纵」）
       * ------------------------------------------------------------
       * **R = 起降程序键**：已登机未起飞 → 升空；空中巡航 → 进入着陆程序。
       * 语义唯一出口 M.flyToggle（只做起降，登机/下机归 F）。
       * 输入焦点在按钮/输入框时不抢。
       * ⛔ 空格退役（v158.62 的「空格起降」）：同一个动作两个键，HUD 与玩家
       *    记忆必然打架。空格在地表不做任何事，也不再有飞行语义。
       * ============================================================ */
      if (e.code === 'KeyR' && !e.repeat) {
        var _Mft63 = GAME.map3d;
        var _tnR = (e.target && e.target.tagName) || '';
        if (_Mft63 && _Mft63.flyToggle && _tnR !== 'BUTTON' && _tnR !== 'A'
            && _tnR !== 'INPUT' && _tnR !== 'TEXTAREA' && !e.ctrlKey && !e.metaKey) {
          var _f63 = _Mft63._fly || {};
          /* 只在"人在机上"（巡航）/ 已登机未起飞 / 刚落地未下机时消费 R */
          if ((_f63.active && !_Mft63._surf && _f63.phase === 'cruise')
              || _f63.phase === 'boarded' || _f63.phase === 'landed') {
            if (_Mft63.flyToggle()) { e.preventDefault(); return; }
          }
        }
      }
      /* ============================================================
       * v158.75（老板第 2 条「M 键三档轮转：无地图 → 小地图 → 大地图 → 无」）
       * ------------------------------------------------------------
       * 放在"玩家输入"分支之前：M 是**视图键**，与人在哪、在不在机上无关。
       * 只在输入框/下拉框里让路（否则在搜索框打字会切地图）。
       * ============================================================ */
      if (e.code === 'KeyM' && !e.repeat && ui.view === 'map'
          && !e.ctrlKey && !e.metaKey && !e.altKey) {
        var _tnM = (e.target && e.target.tagName) || '';
        if (_tnM !== 'INPUT' && _tnM !== 'TEXTAREA' && _tnM !== 'SELECT'
            && ui.cycleMapLevel) {
          ui.cycleMapLevel();
          e.preventDefault();
          return;
        }
      }
      /* v158.0（P0 大世界）：WASD 只在街区态生效（战略视角走「点地图 = 小人走过去」）。
         键位判定用 e.code（布局无关），状态放 GAME._keys（不入档、不污染 state）。
         ⛔ v158.20（老板「去掉人物模式」）：原来这里还有 Tab 进出跟随态 —— 已整条退役。 */
      var _mkAv = GAME.map3d;
      if (_mkAv && _mkAv.PLAYER_AVATAR && ui.view === 'map') {
        var _avCode = e.code || '';
        /* ============================================================
         * v158.76（老板「增加武器系统 …… 建立操纵方式」）
         * ------------------------------------------------------------
         * J = 开火（**按住连发**：置位 GAME._firing，由 map3d.weaponTick 每帧读，
         *     冷却由武器层兜住 —— 靠 keydown 的 OS 重复率会时快时慢，手感不对）；
         * V = 切换本槽位武器（人物槽 / 舰载槽各两把）。
         * 放在最前面：武器与"在地面还是空中"无关，只看当前在哪个槽位。
         * 空格/Shift 那条在后面 —— J/V 不参与走动，互不影响。
         * ============================================================ */
        if ((_avCode === 'KeyJ' || _avCode === 'KeyV') && !e.ctrlKey && !e.metaKey) {
          var _tnW = (e.target && e.target.tagName) || '';
          if (_tnW !== 'INPUT' && _tnW !== 'TEXTAREA' && _tnW !== 'SELECT') {
            if (_avCode === 'KeyJ') {
              GAME._firing = 1;
              if (!GAME.weapon || !GAME.weapon.hudOf) { /* 武器模块缺失：静默 */ }
            } else if (!e.repeat && GAME.weapon && GAME.weapon.cycle) {
              var _mountW = (GAME.map3d && GAME.map3d.inVehicle && GAME.map3d.inVehicle()) ? 'ship' : 'figure';
              var _cw = GAME.weapon.cycle(_mountW);
              if (ui.toast) {
                ui.toast(_cw.ok
                  ? ('🔧 ' + (_mountW === 'ship' ? '舰载' : '随身') + '：' + _cw.name)
                  : _cw.msg);
              }
            }
            e.preventDefault();
            return;
          }
        }
        /* ⛔ v158.20（老板「去掉人物模式 · 只提示人物位置」）：`Tab → setFollow(!FOLLOW)`
           整条退役 —— "人物视角"不再是玩家要切的一个模式。现在点地图就让小人真的走过去
           （map3d.walkTo / stepWalkTo），地图上一直有小人标着位置。 */
        /* v158.2（P2 大世界）：Q = 退出街区（与 HUD 按钮同一出口，不新开状态机）。
           v158.14（老板「我至今没有发现操作选项」）：**同时退出跟随态**。
           球面上的城格画的是堡垒/城墙模型，没有可行走层 —— 只退街区会把人
           丢回城中心的墙里（实测 Q 之后画面又是一堵墙，"回星球"没回成）。
           退出跟随 = 回高空战略视野，语义与「回星球」一致。 */
        if (_avCode === 'KeyQ' && _mkAv.DISTRICT && GAME.district && GAME.district.active && !e.shiftKey) {
          _mkAv.setFollow(false);
          GAME._keys = {};
          e.preventDefault();
          return;
        }
        /* v158.3（P3 大世界）：街区态 + 载具在旁 → E 上下车（先于 P1 的 E 分支）。
           独立 if + return，P1 那一行字面串逐字不动；车外/关载具时自然落回 P1。
           上下车各一次 E（≤2 按键）；toggle 拒绝时静默。 */
        if (_avCode === 'KeyE' && !e.shiftKey && _mkAv.DISTRICT
          && GAME.vehicle && _mkAv.VEHICLE !== false
          && GAME.district && GAME.district.active
          && (GAME.vehicle.mounted || GAME.vehicle.nearestMount())) {
          var _vres = GAME.vehicle.toggle();
          if (ui.renderVehicleHud) ui.renderVehicleHud(GAME.vehicle.mounted);
          if (!_vres.ok && _vres.msg) ui.toast(_vres.msg);
          e.preventDefault();
          return;
        }
        /* v158.4（P4 大世界）：街区态 + 走近居民 → E 对话/开打（先于 P1 的 E 分支）。
           独立 if + return，P3 上下车与 P1 那一行字面串逐字不动；nearest() 内部
           已做 hold 态 / 距离 / 前方扇形 / 载具态四重误报关，没目标就静默落回 P1。 */
        if (_avCode === 'KeyE' && !e.shiftKey && _mkAv.NPC !== false
          && GAME.npc && GAME.district && GAME.district.active
          && !(GAME.vehicle && GAME.vehicle.mounted)
          && GAME.npc.nearest()) {
          var _nres = GAME.npc.interact();
          if (!_nres.ok && _nres.msg) ui.toast(_nres.msg);
          e.preventDefault();
          return;
        }
        /* v158.1（P1 大世界）：E = 对正前方 ≤1 格的实物打开**原来那个面板**。
           没有目标就静默（不弹 toast、不误触）；走 openCellPanel 同一出口，
           鼠标点格的旧路径逐字不变。 */
        /* v158.30（老板「左键一点就弹地块信息，那这还能走吗」）：野地点击改成"只走"，
           查看/操作全部收到 **E** 上。但这里原来只认 `FOLLOW`，而地表走的是 `_surf`
           —— 不放开这一条，E 在地表根本不响应（等于把面板入口一起关死了）。 */
        if (_avCode === 'KeyE' && (_mkAv.FOLLOW || _mkAv._surf) && !e.shiftKey) {
          var _near = _mkAv.nearestInteractable && _mkAv.nearestInteractable();
          if (_near) {
            /* 2026-12-06：渡口 → 乘船（快速旅行），其余仍开原地块面板 */
            if (_near.kind === 'port' && _mkAv.takeFerry) {
              _mkAv.takeFerry(_near.ci);
            } else if (_mkAv.openCellPanel) {
              _mkAv.openCellPanel(_near.ci);
            }
            _mkAv._interactHintSig = '';              /* 面板关掉后要能重新亮提示 */
            if (ui.renderInteractHint) ui.renderInteractHint(null);
          }
          e.preventDefault();
          return;
        }
        /* ============================================================
         * v158.73（老板「空格跳跃 / 双击空格飞行包 / Shift+方向 加速跑」）
         * ------------------------------------------------------------
         * 空格在 v158.63 之后**没有任何飞行语义**（起降归 R），所以整组空闲。
         * 这里只给地面/跟随态：跳跃走 map3d.jumpPress() 的**按下沿**（keydown
         * 非 repeat），双击判定在 map3d 里做（那里有统一的时间基准）。
         * Shift 写 GAME._keys.shift —— stepAvatar 读它乘疾跑倍率。
         * 街区/载具两级不接（各自有局部键状态，接了会串线）。
         * ============================================================ */
        if ((_mkAv.FOLLOW || _mkAv._surf)
            && (_avCode === 'Space' || _avCode === 'ShiftLeft' || _avCode === 'ShiftRight')
            && !(_mkAv.DISTRICT && GAME.district && GAME.district.active)
            && !(GAME.vehicle && GAME.vehicle.mounted)) {
          if (_avCode === 'Space') {
            if (!e.repeat && _mkAv.jumpPress) _mkAv.jumpPress();
          } else {
            if (!GAME._keys) GAME._keys = {};
            GAME._keys.shift = 1;
          }
          e.preventDefault();
          return;
        }
        if ((_mkAv.FOLLOW || _mkAv._surf) && (/^Key[WASD]$/.test(_avCode) || AV_KEY_ALIAS[_avCode])) {
          /* v158.14：方向键归一化成同一个 w/a/s/d 状态位（三级共用，不新开状态）。
             旧行为只认 Key[WASD]，方向键落空 → 玩家以为"没有移动功能"。 */
          var _avKey = AV_KEY_ALIAS[_avCode] || _avCode.charAt(3).toLowerCase();
          /* v158.3（P3）：载具态第三级按键 —— 写 vehicle.keys，不写 D.keys/GAME._keys，
             否则街区步行与球面位姿会同时被推（三级状态互不串线）。 */
          if (_mkAv.VEHICLE !== false && GAME.vehicle && GAME.vehicle.mounted) {
            if (!GAME.vehicle.keys) GAME.vehicle.keys = {};
            GAME.vehicle.keys[_avKey] = 1;
            e.preventDefault();
            return;
          }
          /* v158.2（P2）：街区态把 W/A/S/D 交给街区局部步进；
             不写 GAME._keys —— 否则 P0 stepAvatar 会同时推球面位姿，
             退出后"位置不变"就守不住（两级开关键状态互不串线）。 */
          if (_mkAv.DISTRICT && GAME.district && GAME.district.active) {
            if (!GAME.district.keys) GAME.district.keys = {};
            GAME.district.keys[_avKey] = 1;
          } else {
            if (!GAME._keys) GAME._keys = {};
            GAME._keys[_avKey] = 1;
          }
          e.preventDefault();
          return;
        }
        /* v158.43（诉求1·高空「空天飞机 WASD 飞行」）：轨道态（非 FOLLOW/_surf）
           WASD = 飞行操纵 —— 独立通道 GAME._flyKeys，与走路 GAME._keys /
           街区 D.keys / 载具 vehicle.keys 三级互不串线。map3d._tickFlight 消费。
           v158.51（老板「QE 加减速，WSAD 只负责方向」）：Q/E 同入通道 ——
           E 加速 / Q 减速；W/S 机头俯仰、A/D 转向。 */
        /* v158.52：←→ 加减速、↑↓ 升降（替代 Q/E）；W/S 俯仰、A/D 转向。
           v158.53（无人深空范式）：键通道不变，语义重排 —— W/S 改推进/刹车、
           A/D 改横滚（协调转弯带 banking），俯仰交给鼠标（右键拖 = 转机头）。
           方向键在地表仍走走路通道（上面分支已 return），高空单独映射。
           v158.56（老板「Ws 和上下为加减速」）：↑↓ 从"升降"并入速度通道，
           与 W/S/←→ 同义；A/D 只剩横滚；航向由鼠标指示（map3d._flyAimAt）。 */
        var _flyK52 = null;
        if (_avCode === 'ArrowLeft') _flyK52 = 'left';
        else if (_avCode === 'ArrowRight') _flyK52 = 'right';
        else if (_avCode === 'ArrowUp') _flyK52 = 'up';
        else if (_avCode === 'ArrowDown') _flyK52 = 'down';
        else if (/^Key[WASD]$/.test(_avCode)) _flyK52 = _avCode.charAt(3).toLowerCase();
        /* v158.66（老板「飞行器方向自由」）：Q/E = 翻滚。写成显式比较而不是塞进
           上面的字符类 —— 键位表自检（§628③）按字面 `KeyQ` / `KeyE` 找处理点。 */
        else if (_avCode === 'KeyQ') _flyK52 = 'q';
        else if (_avCode === 'KeyE') _flyK52 = 'e';
        if (!_mkAv.FOLLOW && !_mkAv._surf && _flyK52
            && !(_mkAv.DISTRICT && GAME.district && GAME.district.active)
            && !(GAME.vehicle && GAME.vehicle.mounted)) {
          if (!GAME._flyKeys) GAME._flyKeys = {};
          GAME._flyKeys[_flyK52] = 1;
          e.preventDefault();
          return;
        }
      }
      /* v89.210（规划一 · 老板「按建议执行」）：Shift+1~3 → 第 10~12 个页签
         （公文 / 自动 / 设置）—— 1-9 不动，纯续号、零记忆成本。
         v89.218：史册 / 故事集退役，续号由 5 收窄为 3。
         判定用 e.code（布局无关）：Shift 下 e.key 会变 !@#$%，不能按字符判。 */
      /* ============================================================
       * v158.85（老板「为相机位置设置多套模式……要求有近距离，中距离」）
       * C = 相机距离档位循环：近距离 → 中距离 → 远距离 → 回到近。
       * 飞行态与地表态共用一套档位（飞行改 camBack，地表改 _surfCamDist）。
       * 只在地图页生效 —— 别的页签里 C 保持它原有的用途。
       * ============================================================ */
      /* ============================================================
       * v158.87（老板「把相机基从球面基里剥离出来」）：Z = 相机回正。
       * 相机有了独立姿态之后，玩家需要一个**明确的**回到机尾的入口 ——
       * 双击右键太隐蔽，而且右键单击在地图上是"开地块菜单"，容易冲突。
       * 回正是 slerp 转回去（`camRecenter`），不是瞬切。
       * ============================================================ */
      if (_avCode === 'KeyZ' && !e.ctrlKey && !e.metaKey && !e.altKey
          && GAME.map3d && GAME.map3d.camRecenter
          && GAME.ui && GAME.ui.view === 'map') {
        var _rc = GAME.map3d.camRecenter();
        try {
          if (_rc && GAME.ui && GAME.ui.toast) GAME.ui.toast('📷 相机回正（跟随机尾）');
        } catch (eZ87) { }
        e.preventDefault();
        return;
      }
      if (_avCode === 'KeyC' && !e.ctrlKey && !e.metaKey && !e.altKey
          && GAME.map3d && GAME.map3d.cycleCamDist
          && GAME.ui && GAME.ui.view === 'map') {
        var _cm = GAME.map3d.cycleCamDist(1);
        try {
          if (GAME.ui && GAME.ui.toast && _cm && _cm.mode) {
            GAME.ui.toast('📷 相机 · ' + _cm.mode.name + '（C 键切换）');
          }
        } catch (eC85) { }
        e.preventDefault();
        return;
      }
      if (e.shiftKey && /^Digit([1-3])$/.test(e.code || '')) {
        var _vi210 = ['reports', 'auto', 'settings'];
        ui.setView(_vi210[Number((e.code || '').slice(5)) - 1]);
        e.preventDefault();
        return;
      }
      /* v158.34（老板「画面太卡」）：F2 = 性能自测条开关（只读统计，不改行为） */
      if (e.key === 'F2') {
        var _Mp = GAME.map3d;
        if (_Mp) {
          _Mp.PERF = _Mp.PERF ? 0 : 1;
          _Mp._perf.at = 0;
          if (GAME.ui && GAME.ui.perfHud) GAME.ui.perfHud(_Mp._perf);
          if (ui.toast) ui.toast(_Mp.PERF ? '📊 性能条已开（F2 关）' : '📊 性能条已关');
        }
        e.preventDefault();
        return;
      }
      /* ============================================================
       * v158.64（老板「梳理快捷键，避免冲突，利于操作」）· **R 的冲突拆开**
       * ------------------------------------------------------------
       * 旧：R = 建造旋转（v157.22）+ R = 起降（v158.63）—— 两个语义压在一个键上。
       * 老板本轮点名要 R 做"按 R 进入着陆程序 / 按 R 升空"，起降优先，
       * 建造旋转让位到 **T**（Turn）。建造栏那颗「↻ 转」按钮的提示同步改 T。
       * 判定用 e.code（布局无关），与本文件其余新键位一致。
       * ============================================================ */
      if (e.code === 'KeyT' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
        var _M22 = GAME.map3d;
        if (_M22 && ui._placeItem && _M22.mode === _M22.MODE_BUILD) {
          _M22.PLACE_YAW = ((_M22.PLACE_YAW || 0) + 45) % 360;
          if (_M22._ghostIJ && _M22.ghost) _M22.ghost(ui._placeItem, _M22._ghostIJ[0], _M22._ghostIJ[1], _M22.PLACE_YAW);
          if (ui.renderBuildBar) ui.renderBuildBar('item');
          ui.toast('↻ 朝向 ' + _M22.PLACE_YAW + '°');
          e.preventDefault();
          return;
        }
      }
      /* ============================================================
       * v158.64：**建造模式下 1–8 = 选槽位**，不再切页签
       * ------------------------------------------------------------
       * 建造栏（物品/建筑/工具页签）的槽位本来就印着 1..8，按下去却把人
       * 甩到别的视图 —— 边建造边被数字键踢走，是最烦的一类冲突。
       * 这里直接 `click()` 槽位按钮，复用**它自己的** data-action 派发：
       * 不新开一套选中逻辑，按钮怎么点、键盘就怎么选。
       * 非建造模式仍走下面的"1–9 切页签"（两条互斥，不打架）。
       * ============================================================ */
      var _Mkey = GAME.map3d;
      if (_Mkey && _Mkey.mode === _Mkey.MODE_BUILD && /^Digit[1-9]$/.test(e.code || '')) {
        var _nKey = Number((e.code || '').slice(5));
        if (_nKey <= 8) {
          var _slotEl = document.querySelector('#bb-slots .bb-slot:nth-child(' + _nKey + ')');
          if (_slotEl) _slotEl.click();
        }
        /* 建造模式下 1–9 **一律不外泄**给"切页签"：槽位只有 8 个，9 号什么都不做，
           但绝不能因为"没这个槽"就把人甩到收藏页（那是同一类冲突的翻版）。 */
        e.preventDefault();
        return;
      }
      var _n207 = parseInt(e.key, 10);
      if (e.key && e.key.length === 1 && _n207 >= 1 && _n207 <= 9) {
        var _vi207 = ['city', 'ext', 'map', 'generals', 'marches', 'tasks', 'shop', 'bag', 'collection'];
        ui.setView(_vi207[_n207 - 1]);
        e.preventDefault();
      }
    });
    /* v158.0：松键/失焦清移动状态 —— 否则切窗口回来人会一直往前走。 */
    document.addEventListener('keyup', function (e) {
      /* v158.14：方向键松键也要清同一位 —— 否则按 ↑ 走起来、松手还在往前跑
         （keyup 的 e.code 是 ArrowUp，不归一化就清不到 w）。 */
      var _c0 = e.code || '';
      var _c = AV_KEY_ALIAS[_c0] ? ('Key' + AV_KEY_ALIAS[_c0].toUpperCase()) : _c0;
      if (/^Key[WASD]$/.test(_c) && GAME._keys) GAME._keys[_c.charAt(3).toLowerCase()] = 0;
      /* v158.73：Shift 松开要清疾跑位（否则松手还在跑） */
      if ((_c0 === 'ShiftLeft' || _c0 === 'ShiftRight') && GAME._keys) GAME._keys.shift = 0;
      /* v158.76：J 松开要停火（按住连发，松手必须立刻停） */
      if (_c0 === 'KeyJ') GAME._firing = 0;
      /* v158.2（P2）：街区态按键独立清，不借 GAME._keys —— 两级开关键状态互不串线 */
      if (/^Key[WASD]$/.test(_c) && GAME.district && GAME.district.keys) {
        GAME.district.keys[_c.charAt(3).toLowerCase()] = 0;
      }
      /* v158.3（P3）：载具态第三级按键独立清。 */
      if (/^Key[WASD]$/.test(_c) && GAME.vehicle && GAME.vehicle.keys) {
        GAME.vehicle.keys[_c.charAt(3).toLowerCase()] = 0;
      }
      /* v158.43（高空飞行通道）：飞行键独立清，不借 GAME._keys。 */
      /* v158.52：先按**原始 code** 判方向键 —— _c 已被 AV_KEY_ALIAS 归一成 KeyA/D/W/S，
         拿它判不到 ArrowLeft/Right/Up/Down（老坑复现）。 */
      var _fc52 = _c0 === 'ArrowLeft' ? 'left' : _c0 === 'ArrowRight' ? 'right'
        : _c0 === 'ArrowUp' ? 'up' : _c0 === 'ArrowDown' ? 'down'
        : _c0 === 'KeyQ' ? 'q' : _c0 === 'KeyE' ? 'e'
        : (/^Key[WASD]$/.test(_c) ? _c.charAt(3).toLowerCase() : null);
      if (_fc52 && GAME._flyKeys) GAME._flyKeys[_fc52] = 0;
    });
    window.addEventListener('blur', function () { GAME._keys = {}; });
    window.addEventListener('blur', function () { if (GAME.district) GAME.district.keys = {}; });
    window.addEventListener('blur', function () { if (GAME.vehicle) GAME.vehicle.keys = {}; });
    window.addEventListener('blur', function () {
      GAME._flyKeys = {};                                   /* v158.43 飞行通道同清 */
      if (GAME.map3d) {                                     /* v158.63 地面长按指引同清 */
        GAME.map3d._guideAt = 0; GAME.map3d._guideOn = false;
        if (GAME.ui && GAME.ui.renderGuideHint) GAME.ui.renderGuideHint(false);
      }
    });
  }

  var AUTO_SAVE_MS = 5 * 60 * 1000;   // 自动存档间隔：5 分钟

  /* --------- 主循环 --------- */
  function startLoop() {
    /* v89.193（老板 3）：「离线无操作时间好像募兵没有动…我希望今天来看的时候
       看到的是募兵完成」——主循环的**真实时钟锚点**。setInterval 在电脑睡眠 /
       浏览器挂起 / 后台标签节流时会冻结或降频：醒来后若只按"每秒 1 tick"走，
       错过的现实时间就被凭空丢弃（实机复现：睡眠 8h = 时间全丢）。
       处置：每次 tick 先对真实钟（缺口计算放在最前 —— 状态无关时也记账，
       避免把"无游戏时段"累计进缺口）。 */
    GAME._loopLastAt = GAME.utils.now();
    setInterval(function () {
      /* v89.199（老板）：时间推进的唯一出口 = GAME.loopPulse（记账 + 跳变补算）——
         本 tick 只消费它的结论；"醒来/切回标签立即检查"在下面的唤醒通道。 */
      var _vis199 = false;
      try { _vis199 = !$('#screen-game').classList.contains('hidden'); } catch (e199) { _vis199 = false; }
      var _pulse199 = GAME.loopPulse(_vis199);
      if (!GAME.state) return;
      if (_vis199) {
        /* v89.158（老板 2）：本窗口内的所有重绘 = "周期性重绘" ——
           悬停保护（ui.hoverHold）只在此窗口内生效（操作驱动的重绘永远放行）。 */
        ui._tickPaint = true;
        try {
        /* v89.193（老板 3）：时间跳变？→ 补算（静默）；正常 → 每秒 1 tick。
           缺口 ≥ toastSec 给一条轻提示（分钟级小跳变补完即静默）。
           v89.199：mode 词表 = none/hidden/skip/catchup/error。
           v157.49（老板「人口很久都没满」）：**skip 的推进已收口到 loopPulse 内部**
           ——它按真实缺口逐秒走（旧写法在 setInterval 被拖到 2~4 秒一拍时只走 1 秒，
           真实时间被吞掉，人口/资源/队列一起慢）。这里若再 tickOnce 一次就是双推。
           error（补算异常已回退锚点）仍兜底一拍，让队列不至于完全停摆。 */
        if (_pulse199.mode === 'error') {
          GAME.tickOnce();
        } else if (_pulse199.mode === 'catchup' && _pulse199.gap >= _gapToastSec199()) {
          _gapNotify207(_pulse199.gap);   /* v89.207：轻提示 + 大缺口弹「离线纪要」 */
        }
        /* v89.87（老板需求 4）：战斗观战倒计时（**真实秒**，不走 timeScale）——
           "后台照常走"：界面关闭也按表推进；动画播放中由 rec.anim 暂停。 */
        GAME.battle.tick(1);
        ui.updateProgress();
        /* 建造队列完成 → 重绘当前城内/城外面板（让"建设中"变回建筑）
           v89.174：判据补**完成脏标记**（_buildDirty）—— 完成 1 条 + 自动升级同 tick
           补 1 条时 length 不变，只比条数会漏刷（"读秒完了还是建造中"的另一成因）。 */
        var bc = GAME.state.queues.build.length;
        if (GAME._lastBuildCount !== bc || GAME._buildDirty) {
          GAME._lastBuildCount = bc;
          GAME._buildDirty = false;
          if (ui.view === 'city' || ui.view === 'ext') ui.renderView(ui.view);
        }
        /* v90.92：任务面板重绘钩子随任务系统退役（无 tasks 视图）。 */
        ui.renderLog();
        ui.renderSide();
        ui.syncHeader();
        ui.syncBadges();
        /* v90.77：底部条缩略图（天下大势）已退役，不再每秒重绘。 */
        /* v89.151（老板 3）：底栏「⚔ 指挥战斗」的闪烁态每秒核对一次 ——
           只切 class（不重建 DOM），有 state==='live' 的战斗即闪烁。 */
        ui.paintWarBeacon();
        /* v89.190（上轮遗留「受阻弹窗长尾穷尽」）：受阻按钮**兜底扫掠** ——
           两大通道（openModal / renderView）之外，任何局部增量重绘产生的
           disabled 按钮，由这里每 2 秒兜底软化一次（幂等；常态命中 0 个）。 */
        if (ui.blockedSweep) ui.blockedSweep();
        /* v89.135（老板 7）：**弹窗实时刷新** —— 声明了 opts.live 的面板每秒重开一次
           （快照输入值/滚动回填，不打断打字；桩 DOM 环境自动跳过）。 */
        ui.liveModalTick();
        /* v89.135（老板 7）：军务总览逐秒刷新（在途行军倒计时）—— 带滚动保持
           v89.165（老板：「查看所有类似实时读秒设置」）：**警报页同样逐秒刷新** ——
           「下次来袭」是现实时间口径的分钟级读秒（invDueText），静止会像"没在计时"。
           其余军务页（expand/act/exp/def/affairs）无读秒，保持不逐秒重建。 */
        if (ui.view === 'marches' && ['over', 'beacon'].indexOf(ui._marchTab || 'over') >= 0) {
          var _ae135 = document.activeElement;
          if (!_ae135 || ['INPUT', 'SELECT', 'TEXTAREA'].indexOf(_ae135.tagName) < 0) {
            var _vc135 = document.getElementById('view-container');
            var _st135 = _vc135 ? _vc135.scrollTop : 0;
            /* v89.158（老板 2）：悬停视图页 → 本秒不重绘（保持悬停那一刻的数据；移开即恢复） */
            if (!ui.hoverHold(_vc135)) {
              ui.renderView('marches');
              if (_vc135) _vc135.scrollTop = _st135;
            }
          }
        }
        /* v89.136（上轮未完成清单②）：**英雄视图逐秒刷新**（带滚动保持）——
           体力/精力随现实时间回复、经验/忠诚/状态变化即时可见（与军务总览同款守卫）。 */
        if (ui.view === 'generals') {
          var _ae136 = document.activeElement;
          if (!_ae136 || ['INPUT', 'SELECT', 'TEXTAREA'].indexOf(_ae136.tagName) < 0) {
            var _vc136 = document.getElementById('view-container');
            var _st136 = _vc136 ? _vc136.scrollTop : 0;
            /* v89.158（老板 2）：悬停保护（同军务总览） */
            if (!ui.hoverHold(_vc136)) {
              ui.renderView('generals');
              if (_vc136) _vc136.scrollTop = _st136;
            }
          }
        }
        if (ui.view === 'map') ui.renderMapCanvas();
        } finally { ui._tickPaint = false; }
      }
    }, 1000);
    /* v89.199（老板）：**睡眠唤醒 / 切回标签的立即检查通道** ——
       setInterval 在系统睡眠 / 标签冻结时停摆，恢复后本通道先到先查；
       两条通道共用 GAME.loopPulse 唯一出口（幂等：谁先消费 gap，后到者见 ~0 即跳过）。
       命中大缺口 → 同款 toast + 立即整屏刷新（醒来第一眼就是最新状态）。 */
    function _gapToastSec199() { return ((DATA.LOOP_GAP || {}).toastSec) || 300; }
    /* v89.207（老板 2）：「离线纪要」门槛 —— 大缺口（睡醒/久挂 ≥30 分钟）→ 弹明细报告；
       与读档归来的「归来报告」同一份数据（GAME._offlineReport，via 分流标题）。 */
    function _gapReportSec207() { return ((DATA.LOOP_GAP || {}).reportSec) || 1800; }
    function _gapNotify207(gap) {
      if (gap >= _gapToastSec199()) _gapToast199(gap);
      if (gap >= _gapReportSec207() && GAME._offlineReport && ui.openOfflineReport) {
        try { ui.openOfflineReport(); } catch (e207) { }
      }
    }
    function _gapToast199(gap) {
      ui.toast('🕰️ 检测到时间跳变，已按现实时间补算 '
        + (gap >= 3600 ? (gap / 3600).toFixed(1) + ' 时' : Math.round(gap / 60) + ' 分钟'));
    }
    function _wakePulse199() {
      if (!GAME.state) return;
      var _vis = false;
      try { _vis = !$('#screen-game').classList.contains('hidden'); } catch (e) { _vis = false; }
      var r = GAME.loopPulse(_vis);
      if (r.mode === 'catchup') {
        if (r.gap >= _gapToastSec199()) _gapNotify207(r.gap);   /* v89.207：同款（含离线纪要） */
        try { GAME.refreshAll(); } catch (e2) { }
      }
    }
    try {
      document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'visible') _wakePulse199();
      });
      window.addEventListener('focus', function () { _wakePulse199(); });
    } catch (e3) { }
    /* 自动存档：每 5 分钟一次，覆盖式写入（同键替换，只保留最新一档） */
    setInterval(function () {
      if (!GAME.state || GAME._demo) return;
      if (GAME.autoSave().ok) GAME._lastAutoSave = GAME.utils.now();
    }, AUTO_SAVE_MS);
  }

  /* --------- 启动 --------- */
  /* ============================================================
   * v89.150（老板 2）：「所有弹窗界面，目前如果缩放浏览器显示比例的话，界面就会发生溢出……
   *   统一设置为等比例变动，字体字号边框比例固定呈现。让玩家面对的游戏画面如同图片一样整体缩放」
   * ------------------------------------------------------------
   * 改前（v89.139）：按视口改写 --app-w/--app-h —— 大屏**重排**（棋盘格数/列宽全变）、
   *   小屏出滚动条；弹窗是固定像素，视口一小就被压小 → 内容溢出。
   * 改后：画布**永远 1440×900**（--app-w/h 不再被 JS 改），只算一个**等比缩放比** --app-k：
   *     k = min(视口宽 ÷ 1440, 视口高 ÷ 900)
   *   外层 #app-fit 按 `画布 × k` 参与文档流（居中、不裁不滚）；
   *   内层 #app-scale 用 `transform: scale(k)` 把**整幅画面**（城内/城外/野地/全部弹窗/浮层）
   *   同比缩放 —— 布局一格不重排，字号/边框/间距随图缩放（见 index.html 的同名注释）。
   * 桩环境（jsdom / 没有 #app-scale）静默跳过 → --app-k 保持 1，测试口径不变。
   * ============================================================ */
  function fitAppSize() {
    try {
      var el = document.documentElement;
      if (!el || !el.style || !el.style.setProperty) return;
      /* 没有缩放容器 = 桩环境（jsdom / 老档页面）：不缩放，保持 k=1 */
      if (!document.getElementById || !document.getElementById('app-scale')) return;
      var w = window.innerWidth || 1440, h = window.innerHeight || 900;
      var k = Math.min(w / 1440, h / 900);
      if (!isFinite(k) || k <= 0) k = 1;
      /* v89.151（老板 1）：「缩放加幅按你建议」—— 限幅一档（DATA.APP_SCALE，唯一旋钮）：
         4K 屏（k≈2.4）不再无限放大、超小窗口不无限缩小；限幅后画布居中（#app-fit margin auto）。 */
      var _sc151 = (GAME.DATA && GAME.DATA.APP_SCALE) || { min: 0.6, max: 1.6 };
      k = Math.max(_sc151.min, Math.min(_sc151.max, k));
      el.style.setProperty('--app-k', String(Math.round(k * 10000) / 10000));
      /* v152（老板：「为什么屏幕上还挂着那份告示牌」）——
         这条"屏幕较窄建议横屏"的提示**只在真的窄到看不清时**才出现，
         而且**12 秒后自己消失**（不再永久压在画面上）；点一下也关。
         k≥0.66（多数桌面窗口）**永不出现**。 */
      try {
        var tip = document.getElementById('mobile-tip');
        if (tip) {
          if (k < 0.5 && !GAME._mobileTipOff && !tip._shownOnce) {
            tip._shownOnce = 1;
            tip.style.display = 'block';
            if (!tip._bound) {
              tip._bound = 1;
              tip.addEventListener('click', function () {
                GAME._mobileTipOff = true; tip.style.display = 'none';
              });
            }
            setTimeout(function () { try { tip.style.display = 'none'; } catch (e3) {} }, 12000);
          } else if (k >= 0.5 || GAME._mobileTipOff) tip.style.display = 'none';
        }
      } catch (e2) { /* 提示失败不影响缩放 */ }
    } catch (e) { /* 桩环境：保持 CSS 默认 */ }
  }
  GAME.fitAppSize = fitAppSize;
  /* 画布缩放比的**唯一读出口**（界面上凡"按 rect 摆位置"的浮层都读它换算）——
     用实测比值（视觉宽 ÷ 布局宽）而不是读 --app-k 令牌：令牌没写时也拿得到真值；
     桩环境（rect 恒 0 / 无元素）回落到 1。 */
  GAME.appKOf = function () {
    var k = 0;
    try {
      var sc = document.getElementById && document.getElementById('app-scale');
      if (sc && sc.getBoundingClientRect && sc.offsetWidth) {
        k = sc.getBoundingClientRect().width / sc.offsetWidth;
      }
    } catch (e) { k = 0; }
    return (isFinite(k) && k > 0) ? k : 1;
  };

  /* v89.199（老板）：**运行时版本标识**（唯一来源）——设置页末卡显示它。
     浏览器把已打开的页面留在内存里：更新文件后，**长开不刷新的页面仍跑旧会话代码**
     （这解释了"改了却说没生效"的观感）。老板若发现版本 ≠ 最新交付，按 Ctrl+F5
     强制刷新即获得新代码。⚠️ 发版须走 **bump_version.py --bump --version vX.Y**（它同步 index.html 的 ?v=/BUILD
     与这里的 GAME.VERSION 三处）—— 只手改 index.html 会让版本号冻住（v91.18 前的病灶）。 */
  /* ============================================================
   * v157.0（2026-11-08，老板「我看版本号没变」）
   * ------------------------------------------------------------
   * 从 v156.0 起这行就**没人动过**了：一整套 v157 地表建设（地表层、
   * 相机自动切换、迷雾压暗、自转开关、双键转向契约、描边去重）
   * 全在跑，但设置页永远显示 v156.0 —— 老板无法确认交付是否生效。
   * 注意两套东西分工不同，别搞混：
   *   · `?v=`（index.html）由 build_bundle.py 按**内容 hash** 自动改，
   *     负责击穿浏览器缓存，不需要手写；
   *   · `GAME.VERSION`（本行）是**给人看的语义版本**，必须随发版手动递进。
   * 旧的 `bump_version.py --bump` 是数字 BUILD 时代的工具，v156.61 改用 hash 后
   * 它的自检必然报"脚本未挂 ?v=数字"—— 不要照它的提示去改 ?v=，那会退回去。
   * ============================================================ */
  GAME.VERSION = 'v158.35';
  function boot() {
    fitAppSize();
    try {
      window.addEventListener('resize', function () {
        fitAppSize();
        /* 尺寸变了要重排地图（fitMapCell 读容器实测尺寸）——延后一拍，等布局落定 */
        setTimeout(function () { try { ui.renderMapCanvas(); } catch (e) { } }, 120);
      });
    } catch (e) { }
    bindEvents();
    GAME._lastBuildCount = 0;
    GAME._buildDirty = false;   /* v89.174：完成脏标记初值 */
    var demo = /[?&]demo=1/.test(location.search);
    if (demo) {
      GAME._demo = true;
      GAME.newGame({ name: '演示君主', avatar: '🧔', gender: 'male', region: 'random' });
      GAME.map.generate();
      ui.enterGame();
      GAME.refreshAll();
      ui.toast('演示模式 · 真实数值版');
    } else if (GAME.hasSave()) {
      var st = GAME.loadGame();
      if (st) {
        GAME.map.generate();
        /* v89.87：读档恢复挂起战斗（按 history 重放重建会话） */
        GAME.battle.restoreBattles();
        ui.enterGame();
        GAME.refreshAll();
        if (GAME._scaleMigrated) ui.toast('📂 已载入存档 · 时间倍率已提升至 120×');
        else ui.toast('📂 已自动载入存档');
      }
      else ui.setCreate();
    } else {
      /* P5（v158.5）：本地无档时，若开了 IDB 双写后端，异步试补水。
         同步骨架不变（先落创角界面），补水成功再切回游戏 —— 隐私模式/不可用
         时 idbHydrate 直接 resolve(null)，零副作用。 */
      if (GAME.SAVE_BACKEND === 'idb' && GAME.idbHydrate) {
        GAME.idbHydrate('main').then(function (rst) {
          if (!rst) return;
          GAME.state = rst;
          GAME.map.generate();
          if (GAME.battle && GAME.battle.restoreBattles) GAME.battle.restoreBattles();
          ui.enterGame();
          GAME.refreshAll();
          ui.toast('📂 已从持久化后端恢复存档');
        }).catch(function () { });
      }
      ui.setCreate();
    }
    startLoop();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
