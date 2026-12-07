/* ============================================================
 * ui-mapui.js　地图界面 · 调兵运输 / 据点情报 / 地图本体 / 前哨格
 * ------------------------------------------------------------
 * 拆分自 ui.js（v156.27）。**纯搬运** —— 所有 ui.xxx 定义及其先后顺序
 *   一字未改，只是换了文件。等价性由逐条 sha1 比对证明。
 * ⚠️ 这个文件的职责就是「一个功能域的全部面板实现」，不要在这里改引擎逻辑。
 * ============================================================ */
import './ui.js';
(function () {
  var GAME = window.GAME;
  var DATA = GAME.DATA, U = GAME.utils;
  var ui = GAME.ui;
  var $ = ui._dom.$, $$ = ui._dom.$$;

  /* ============================================================
   * v93.3：拓荒队面板 —— 用这一代人，换下一代人能活
   * ------------------------------------------------------------
   * 风险是**算出来的、写出来的**（距离/目标/人数都摆着），
   * 玩家不是在抽奖，是在决定"这 300 个人值不值一趟"。
   * ============================================================ */
  ui.openConvoyModal = function () {
    var CV = GAME.convoy;
    if (!CV) return;
    var city = GAME.currentCity();
    var pop = city ? Math.round(city.pop || 0) : 0;
    var h = '<div class="gold-heading">🚚 拓荒队</div>';
    h += '<div class="panel-body">';
    h += '<div class="exp-info exp-info-l">'
      + '带出去的是<b>人</b>，不是兵。他们可能回不来 —— 但带回来的东西，<b>买不到</b>。</div>';
    h += '<div style="font-size:var(--fs-cap);color:var(--gold-light);margin:8px 0;">已到手：'
      + U.escape(CV.lineOf()) + '</div>';
    h += '<div style="font-size:var(--fs-cap);color:var(--text-dim);margin-bottom:6px;">'
      + '城里现有人口：<b>' + U.numText(pop, 0) + '</b></div>';

    var ts = CV.targets();
    if (!ts.length) {
      h += '<div class="q-empty">还没有可去的地方。先往远处探一探。</div>';
    }
    ts.forEach(function (t) {
      h += '<div style="border-top:1px solid var(--wood-light);padding:8px 0;">';
      h += '<div><b>' + t.icon + ' ' + U.escape(t.name) + '</b>'
        + '<span style="color:var(--text-dim);font-size:var(--fs-cap);">　距离 ' + t.dist + ' 格 · 带回「'
        + U.escape(t.gainName) + '」</span></div>';
      if (t.cleared) {
        h += '<div style="font-size:var(--fs-cap);color:var(--text-dim);margin-top:4px;">已经搬空了。</div>';
      } else {
        var d100 = CV.deadEstimateOf(t, 100), d300 = CV.deadEstimateOf(t, 300);
        h += '<div style="font-size:var(--fs-cap);color:var(--text-dim);margin-top:3px;">'
          + '派 100 人：预计回不来的 <' + d100 + ' 人　·　派 300 人：预计 <' + d300 + ' 人'
          + '（人越多，死的比例越低，但死的总数更多）</div>';
        h += '<div style="margin-top:5px;display:flex;gap:6px;flex-wrap:wrap;">'
          + '<button class="btn" data-action="convoy-send" data-ck="' + t.kind + '" data-n="100">派 100</button>'
          + '<button class="btn" data-action="convoy-send" data-ck="' + t.kind + '" data-n="300">派 300</button>'
          + '<button class="btn" data-action="convoy-send" data-ck="' + t.kind + '" data-n="600">派 600</button>'
          + '</div>';
      }
      h += '</div>';
    });

    h += '</div><div class="panel-foot"><button class="btn" data-action="close-modal">关闭</button></div>';
    ui.openModal(h);
  };

  ui.openCityPanel = function (city) {
    var s = GAME.state;
    city = city || GAME.currentCity();
    if (!s || !city) { ui.toast('城市不存在'); return; }
    var R = GAME.res(city);
    var perk = GAME.perkOf(city);
    var isOwn = (s.cities || []).some(function (c) { return c.id === city.id; });
    var guard = GAME.guardGeneralOf ? GAME.guardGeneralOf(city) : null;
    /* v89.113（老板需求 3）：城主（文治）与守将（武功）同级并列 */
    var mayor = GAME.mayorGeneralOf ? GAME.mayorGeneralOf(city) : null;
    var lv = GAME.buildingLevel(city, 'guanfu') || 1;
    /* ============================================================
     * v158.41（老板「总是分层，不要立即出征」）：**敌方城（名城/行政城）也走本面板**。
     * ------------------------------------------------------------
     * 点一座敌方城，第一层必须是「🏙 看这座城」的观察视角（守军/库藏/守将/建筑），
     * 出征（侦查/掠夺/占领）只是面板底部的一组按钮 —— 与野地、己方城统一分层，
     * 从源头消灭「点城直接弹出 ⚔️出征界面」。
     * 这里算好敌方城详情所需的数据（openAttackModal 退役后由本面板承接），
     * body / foot 两个分支共用；同时落 `ui._attackNpc` 保住「派将挑衅」等后续链路
     * （provoke-city 读 `ui._attackNpc`，openAttackModal 原来就设这个）。 */
    var _enemy = null;
    if (!isOwn) {
      ui._attackNpc = city;                       /* 挑衅 / 侦查等动作的城快照（与 openAttackModal 同源） */
      ui._expMode = 'occupy';
      ui._expTarget = { kind: 'city', id: city.id, npc: city };
      var _nci = GAME.npcCityInfo(city);
      var _tier = GAME.cityTierName(city) || '聚落';
      var _g = city.garrison || {}, _gNum = 0;
      for (var _gk in _g) _gNum += _g[_gk];
      var _ng = _nci.guard;
      var _myc = GAME.currentCity();
      var _dist = _myc ? GAME.cityDist(_myc, city) : null;
      var _blv = GAME.npcBuildLvOf(city);
      var _bcap = DATA.MAX_BLEVEL + GAME.cityBuildBonus(city);
      _enemy = { nci: _nci, tier: _tier, gNum: _gNum, ng: _ng, dist: _dist, blv: _blv, bcap: _bcap };
    }
    var rows = GAME.TRANSPORT_KEYS.map(function (k) {
      var meta = null;
      DATA.RESOURCES.forEach(function (r) { if (r.key === k) meta = r; });
      return '<div class="attr"><span class="k">' + (meta ? meta.icon + ' ' + meta.name : k) + '</span>' +
        '<span class="v">' + U.numText(R[k] || 0, 0) + '</span></div>';
    }).join('');
    ui.openShell({
      /* v89.135（老板 7）：逐秒刷新（驻军/资源/幸存者实时；有输入焦点时自动跳过） */
      live: function () { ui.openCityPanel(city); },
      title: (isOwn ? '🏯 ' : '🏙 ') + U.escape(city.name),
      sub: ui.cityTierName(city.type) +
        (isOwn ? '　政务厅 Lv' + lv : '　城等级 Lv' + GAME.cityLvOf(city)) +
        '　' + GAME.map.coordText(city.x, city.y) +
        (GAME.isFamousCity(city) ? '　·　名城' : ''),
      body:
        /* 档位优势（需求 5）：名城与自建城的差别写在这里 —— 玩家点开一座城
           第一眼就该知道"占了它有什么好处"。 */
        '<div class="attr"><span class="k">' + perk.name + '优势</span><span class="v">' +
          U.escape(perk.desc) + '</span></div>' +
        (isOwn ? rows +
          /* T8.4：产量流程图 + 瓶颈 —— 每资源每秒产出，并列该资源最低因子作瓶颈提示。
             数据全部复用 cityProdPerSec / prodFactors，不另算一套。 */
          (function () {
            var _p = (GAME.cityProdPerSec ? GAME.cityProdPerSec(city) : null) || {};
            var _ks = [['grain', '🌾 粮'], ['wood', '🪵 木'], ['stone', '🪨 石'], ['iron', '⛏ 铁'], ['gold', '💰 金']];
            var _capK = (GAME.extStoreCapOf ? GAME.extStoreCapOf(city) : 0) || (GAME.DATA && GAME.DATA.BASE_STORE) || 0;
            var _Rk = (GAME.res ? GAME.res(city) : null) || {};
            var _flow = _ks.map(function (k) {
              var _v = +(+_p[k[0]] || 0);
              var _full = (_capK > 0 && (+(_Rk[k[0]] || 0)) >= _capK * 0.95);
              return '<div class="attr"><span class="k">' + k[1] + '</span><span class="v">+'
                + _v.toFixed(2) + ' /s' + (_full ? '　<span style="color:var(--red-light);">仓满</span>' : '') + '</span></div>';
            }).join('');
            var _bott = [];
            _ks.forEach(function (k) {
              var _fs = (GAME.prodFactors ? GAME.prodFactors(k[0], city) : null) || [];
              var _w = null;
              _fs.forEach(function (f) { if (!_w || (f.d || 0) < (_w.d || 0)) _w = f; });
              if (_w && (_w.d || 0) < -0.001) _bott.push(k[1] + ' · ' + _w.name + ' ' + Math.round((_w.d || 0) * 100) + '%');
            });
            return '<div style="margin:8px 0 2px;font-size:var(--fs-cap);color:var(--text-dim);">📈 产量 / 瓶颈</div>'
              + _flow
              + (_bott.length ? ('<div class="attr"><span class="k">⚠ 瓶颈</span><span class="v" style="color:var(--red-light);">'
                + U.escape(_bott.join('　')) + '</span></div>') : '');
          })() +
          '<div class="attr"><span class="k">👥 幸存者</span><span class="v">' +
            U.numText(R.pop || 0, 0) + ' / ' + U.numText(GAME.effPopCapOf ? GAME.effPopCapOf(city) : GAME.maxPopOf(city), 0) + '</span></div>' +
          /* v93.5：**城会自己长** —— 住不下的人在城墙外搭棚子。
             有才显示（没有就不占版面）；带一个"推平"按钮，
             因为这是唯一能对"自己长出来的东西"动手的地方。 */
          ((function () {
            var sh = (GAME.growth && GAME.growth.shantyOf) ? GAME.growth.shantyOf(city) : 0;
            if (sh <= 0) return '';
            var capSh = GAME.growth.shantyCapOf ? GAME.growth.shantyCapOf(city) : 0;
            return '<div class="attr"><span class="k">🏚 城外棚户</span><span class="v" style="color:var(--red-light);">'
              + U.numText(sh, 0) + ' / ' + U.numText(capSh, 0) + ' 人'
              + '　<span style="font-size:var(--fs-cap);color:var(--text-dim);">寒潮先死 · 会起火</span>'
              + '　<button class="btn" style="font-size:var(--fs-cap);padding:0 6px;margin-left:4px;"'
              + ' data-action="shanty-clear" data-cid="' + city.id + '">推平</button>'
              + '</span></div>';
          })()) +
          '<div class="attr"><span class="k">⚔ 驻军</span><span class="v">' +
            U.numText(GAME.armyTotal(city), 0) + '　城防 ' + GAME.cityDefense(city) + '</span></div>' +
          /* v96：兵员等级（这座城训到几级，直接决定战力与能接什么仗） */
          (GAME.trooplv ? ('<div class="attr"><span class="k">🪖 兵员</span><span class="v">'
            + U.escape(GAME.trooplv.lineOf(city).replace('🪖 ', '')) + '</span></div>') : '') +
          /* v97：惰性（压兵员等级上限的那条） */
          (GAME.idle && GAME.idle.of(city) > 0
            ? ('<div class="attr"><span class="k">🧠 惰性</span><span class="v">'
              + U.escape(GAME.idle.cityLine(city)) + '</span></div>') : '') +
          /* ============================================================
           * v94.1：这座城的**三条线**（污染 / 温度 / 补给）
           * ------------------------------------------------------------
           * 六层世界的最小版里，这三条是"这座城自己的账"，
           * 所以它们该在城面板里出现，而不是只在世界的账本里汇总。
           * 没有内容的行不显示（不拿空行占版面）。
           * ============================================================ */
          ((function () {
            var rows2 = [];
            if (GAME.taint && GAME.taint.cityLine) {
              var tn = GAME.taint.levelOf(city);
              rows2.push('<div class="attr"><span class="k">☢ 污染</span>'
                + '<span class="v" style="color:' + tn.color + ';">'
                + U.escape(GAME.taint.cityLine(city).replace('☢ 污染 ', '')) + '</span></div>');
            }
            if (GAME.climate && GAME.climate.cityLine) {
              rows2.push('<div class="attr"><span class="k">🌡 温度</span><span class="v">'
                + GAME.climate.cityLine(city) + '</span></div>');
            }
            if (GAME.land && GAME.land.cityLine) {
              rows2.push('<div class="attr"><span class="k">🛣 补给</span><span class="v">'
                + GAME.land.cityLine(city) + '</span></div>');
            }
            return rows2.join('');
          })()) +
          '<div class="attr"><span class="k">📜 城主</span><span class="v">' +
            (mayor ? (function () {
              /* v89.162（老板「列举城主的六维加成」）：悬停给出城主**全部**加成
                 （治理→产量/建造/税收 · 谋略→研究/城防），小字保持一行不撑版面。 */
              var mbC = GAME.mayorBonus(city);
              var tipC = '治理 → 产量 +' + Math.round(mbC.prod * 100) + '% · 建造 +'
                + Math.round(mbC.build * 100) + '% · 税收 +' + Math.round(mbC.tax * 100) + '%'
                + '\n谋略 → 研究 +' + Math.round(mbC.research * 100) + '% · 城防 +'
                + Math.round(mbC.def * 100) + '%';
              return U.escape(mayor.name) + ' Lv' + mayor.level
                + '　<span class="ui-sub" title="' + U.escape(tipC) + '">治理·谋略</span>';
            })() : '<span class="ui-sub">未任命（治理/谋略加成为零）</span>') + '</span></div>' +
          '<div class="attr"><span class="k">🎖 守将</span><span class="v">' +
            (guard ? (function () {
              /* v89.115：守城全军加成就地可见（与实战同一原子 genAttrs.atkPct/defPct）——
                 守城战时**不打指挥折扣**（全覆盖），界面读的就是这个数。 */
              var ga = GAME.genAttrs(guard);
              return U.escape(guard.name) + ' Lv' + guard.level +
                '　<span class="ui-sub">征兵·对阵　·　守城全军加成：攻 +' +
                Math.round((ga.atkPct || 0) * 100) + '%　防 +' + Math.round((ga.defPct || 0) * 100) +
                '%</span>';
            })() : '<span class="ui-sub">未任命</span>') + '</span></div>'
          : (function () {
              /* v158.41：敌方城详情 —— 承接 openAttackModal 的观察信息，但标题是「看城」不是「⚔️出征」。
                 守军/城防/守将/库藏/建筑等级都在这一层；出征按钮下沉到 foot。 */
              if (!_enemy) return '<div class="q-empty">尚未据有此地。</div>';
              var nci = _enemy.nci, ng = _enemy.ng;
              var h = '<div class="attr"><span class="k">⚔ 守军</span><span class="v">约 ' +
                _enemy.gNum.toLocaleString() + ' 名　城防 <b style="color:var(--gold-light)">' +
                (city.def || 0) + '</b></span></div>';
              if (ng) {
                var _fv = GAME.battle.fearOf({ npc: city });
                h += '<div class="attr"><span class="k">🎖 守将</span><span class="v">' +
                  U.escape(ng.name) + '（' + U.escape(ng.title || '守将') + ' Lv' + ng.level + '）</span></div>' +
                  '<div style="text-align:center;margin:4px 0 8px;">' +
                  '<button class="btn" data-action="provoke-city">⚔ 派将挑衅</button>' +
                  (_fv > 0
                    ? ('<span style="color:var(--gold-light);font-size:var(--fs-cap);margin-left:8px;">守军胆寒中（−' +
                      Math.round(_fv * 100) + '%）</span>')
                    : '<span style="color:var(--text-dim);font-size:var(--fs-cap);margin-left:8px;">赢了：该城守军胆寒 24 小时</span>') +
                  '</div>';
              }
              h += '<div class="attr"><span class="k">🏛 建筑</span><span class="v">Lv' + _enemy.blv + '（' +
                (_enemy.blv >= _enemy.bcap ? '该档上限 · 满配' : ('按城等级 · 该档上限 Lv' + _enemy.bcap)) + '）</span></div>' +
                '<div class="attr"><span class="k">📦 库藏</span><span class="v">净水 <b>' + U.fmt(nci.res.grain) + '</b>' +
                '　生物质 ' + U.fmt(nci.res.wood) + '　电能 ' + U.fmt(nci.res.stone) +
                '　废钢 ' + U.fmt(nci.res.iron) + '　旧币 <b>' + U.fmt(nci.res.gold) + '</b>' +
                '　幸存者 ' + U.fmt(nci.res.pop) + '</span></div>' +
                '<div class="attr"><span class="k">🏆 攻占收益</span><span class="v">攻占后库藏尽归我有</span></div>';
              return h;
            })()) +
        /* 名城专属选项（v60 · 需求 5）：只有名城才有的额外操作。
           冷却与代价写在悬停里（弹窗正文高度是最稀缺的资源，说明文字不上正文）。 */
        (isOwn ? (function () {
          var opts = GAME.cityOptsOf(city);
          if (!opts.length) return '';
          return '<div class="ui-sub" style="margin-top:10px;">' + perk.name + '专属</div>' +
            '<div class="chips city-opts">' + opts.map(function (o) {
              var cd = GAME.cityOptCdLeft(city, o);
              var costTxt = Object.keys(o.cost || {}).map(function (kk) {
                return GAME.resName(kk) + ' ' + U.fmt(o.cost[kk]);
              }).join('　');
              return '<span class="chip' + (cd ? ' dim' : '') + '" data-action="city-opt"' +
                ' data-city="' + city.id + '" data-opt="' + o.id + '"' +
                ' title="' + U.escape(o.desc + (costTxt ? '\n代价：' + costTxt : '') +
                  (cd ? '\n冷却中：还需 ' + cd + ' 日' : '')) + '">' +
                o.icon + ' ' + o.name + (cd ? ' <i class="chip-sub">' + cd + '日</i>' : '') + '</span>';
            }).join('') + '</div>';
        })() : ''),
      /* ============================================================
       * v89.138（老板 2）：「调兵·运输，英雄派遣**合并成"派遣"和"运输"**，均进入出征界面
       *   设定英雄和兵种以及携带的资源。**去掉度支归集**。…**去掉改名**菜单。
       *   放弃城市菜单**增加二次确认**。」
       * ------------------------------------------------------------
       * · 派遣 / 运输 = 同一出征界面的两个入口（带各自的操作提示，见 openExpModal 的 opts.hint）——
       *   派遣 = 兵/将随军入城（可不带货）；运输 = 押运资源（先选兵，再填辎重）；
       * · 「英雄派遣」独立面板（openDispatch）与「度支归集」「改名」整条退役 ——
       *   改名在**政务厅面板**（open-rename-city）仍有入口，功能不丢；
       * · 节钺扩编：悬停**第一行先讲"这是干什么用的"**（老板问过一次，说明原文案没讲透）。
       * ============================================================ */
      foot: '<div class="m-foot">' +
        (isOwn
          ? '<button class="btn gold" data-action="district-enter" data-city="' + city.id + '"' +
              ' title="' + U.escape('走进这座城的街道（3D · 无读盘；按 Q 或右下角按钮回星球）')
              + '">🏙 走进城区（3D）</button>' +
            /* 2026-12-07（QA.DEF.10）：主按钮 = 3D 街区；旧 city-enter 降为「城内管理」，
               不再让玩家先点进旧城内页才看到 3D。 */
            '<button class="btn" data-action="city-enter" data-city="' + city.id + '"' +
              ' title="' + U.escape('打开城内管理（旧城内界面）')
              + '">城内管理</button>' +
            '<button class="btn" data-action="city-dispatch-exp" data-city="' + city.id + '"' +
              ' title="' + U.escape('派遣：把兵力 / 英雄调往本城 —— 在出征界面选主将 + 兵种，抵达即入城（不带货也可发）')
              + '">🛡️ 派遣</button>' +
            '<button class="btn" data-action="city-transport" data-city="' + city.id + '"' +
              ' title="' + U.escape('运输：把资源运往本城 —— 在出征界面先选押运兵力（运力随兵力涨），再到辎重区填资源')
              + '">🚚 运输</button>' +
            /* v89.95（A1）· v89.138：节钺扩编 —— 悬停第一行先答"干什么用的" */
            '<button class="btn" data-action="jieyue-expand" data-city="' + city.id +
              '" title="' + U.escape('【扩编】给本城 +1 个建造位（同时可建工程数 +1，每城至多 '
                + ((DATA.JIEYUE || {}).citySlotMax || 2) + ' 次）—— 消耗 1 枚「节钺」。\n'
                + '节钺是君主符节（' + (GAME.jieyueTextOf ? GAME.jieyueTextOf() : '') + '）：旧币买不到，'
                + '首占名城 / 完成特定功业才得；共 4 种用法 —— 觉醒体→天启体、城建扩编（本按钮）、'
                + '练兵场扩编（出征容量 +1 万人马）、招揽人才（英雄席位 +1）。')
                + '">🪓 节钺扩编 · 建造位 +1（' +
              ((city.jieyueSlots || 0) >= ((DATA.JIEYUE || {}).citySlotMax || 2)
                ? '本城已满 ' + (city.jieyueSlots || 0) + '/' + ((DATA.JIEYUE || {}).citySlotMax || 2)
                : '本城 ' + (city.jieyueSlots || 0) + '/' + ((DATA.JIEYUE || {}).citySlotMax || 2)
                  + '　持符 ' + GAME.jieyueOf()) + '</button>'
          : '') +
        /* v67（老板）：放弃城市 —— 只在还有别的城可去时才出现（否则点了必被拒）。
           v91.72：只有**自建城且未设为主城**可弃（名城/主城不给入口，判据同 abandonCityCheck）。 */
        (isOwn && (s.cities || []).length > 1 && (city.type || 'self') === 'self' && !city.origId
          && !(GAME.isMainCity && GAME.isMainCity(city))
          ? '<button class="btn red" data-action="city-abandon-ask" data-city="' + city.id +
            '" title="只有自建城可以放弃；主城需先迁都，名城不可放弃">🗑️ 放弃城市</button>'
          : '') +
        /* v158.41：敌方城的出征按钮 —— 下沉到 foot，与野地/己方城统一「先看详情再点按钮出征」。
           侦查/掠夺/占领三键（含领地到顶时占领置灰），复用 exp-open → doOpenExp → openExpModal 唯一出口。 */
        (!isOwn && _enemy ? (function () {
          var _ccAtk = GAME.cityCapChk ? GAME.cityCapChk() : { ok: true };
          return '<button class="btn gold" data-action="exp-open" data-kind="city" data-mode="scout">🔭 侦查</button>' +
            '<button class="btn gold" data-action="exp-open" data-kind="city" data-mode="raid">🔥 掠夺</button>' +
            '<button class="btn gold" data-action="exp-open" data-kind="city" data-mode="occupy"' +
            (_ccAtk.ok ? '' : ' disabled title="' + U.escape(_ccAtk.msg) + '"') + '>🚩 占领</button>';
        })() : '') +
        '<button class="btn" data-action="close-modal">关闭</button></div>'
    });
  };

  /* ⛔ v89.103 退役：**旧的「资源运输」面板**（openTransport / transportEstHTML /
     syncTransportEst / setTrTo / setTrKey / setTrPct / doTransport / TR_PCTS）——
     老板「任意自身城市向其他城市进行资源运输，应当采用出征界面，完成英雄，兵种，
     资源数量等确认」。现在：出征界面选己方城市 → 辎重区填资源数量 → 兵力押运、
     走行军通道抵达入城（见 ui.expCargoHTML / GAME.doTransferCargo）。
     ⚠️ 顺带消灭的老 bug：旧面板打开时 `ui._trTo[from.id]` **没有落默认值**，
     而 `doTransport` 又只读它 —— 于是"主城 → 分城点运输"必然报「城市不存在」
     （对象是空 id）。整条路退场后，这类"面板显示 A、提交按 B"的错位不再有落脚点。 */


  /* ============================================================
   * ⛔ v89.138（老板 2）：**「英雄派遣」独立面板整条退役** ——
   * 老板：「调兵·运输，英雄派遣合并成"派遣"和"运输"，均进入出征界面设定英雄和兵种
   *   以及携带的资源」。
   * 本面板（openDispatch）与其助手 setDpGen / setDpTo / doDispatch 一并删除；
   * 「派遣」= 出征界面（本境调运 · 允许 0 兵只派将）——主将下拉即"派谁"、
   * 兵种表即"带多少"，抵达入城（`gen.cityId = 目标城`，见 expedition 的 owncity 分支）。
   * 域侧 `GAME.dispatchableGensOf` / `GAME.doDispatch` 随之退役（见 domain.js 同款墓碑）。
   * 如需恢复：本段代码见 `backup/v89138/ui.js`（判据：`ui.openDispatch = function`）。
   * ============================================================ */

  /* ---------- 军队派驻（v89.59 · 老板需求 3）----------
     第三条城市间操作：转移**军队**（资源走运输、英雄走派遣）。即时到达、兵士不损耗。 */
  ui._tmTo = ui._tmTo || {};
  ui.openTroopMove = function (fromId) {
    var s = GAME.state;
    var from = GAME.cityById(fromId) || GAME.currentCity();
    if (!s || !from) { ui.toast('城市不存在'); return; }
    var others = (s.cities || []).filter(function (c) { return c.id !== from.id; });
    ui._tmFrom = from.id;
    if (!others.length) {
      ui.openShell({
        title: '⚔ 军队派驻', sub: '自' + from.name + '调出', size: 'sm',
        body: '<div class="q-empty">你只有这一座城 —— 无处可派。</div>',
        foot: '<div class="m-foot"><button class="btn" data-action="close-modal">关闭</button></div>'
      });
      return;
    }
    var to = null;
    others.forEach(function (c) { if (c.id === ui._tmTo[from.id]) to = c; });
    if (!to) to = others[0];
    var ids = Object.keys(from.army || {}).filter(function (k) { return (from.army[k] || 0) > 0; });
    var rows = ids.map(function (id) {
      var tr = DATA.TROOPS[id], own = from.army[id];
      return '<div class="res-line" style="align-items:center;"><span class="lbl">' + (tr ? tr.icon + ' ' + tr.name : id) + '</span>' +
        '<span style="color:var(--text-dim);font-size:var(--fs-sub);">拥有 ' + U.fmt(own) + '</span>' +
        '<input type="number" id="tm-' + id + '" min="0" max="' + own + '" value="0" style="width:80px;padding:4px;background:var(--slab-1);border:1px solid var(--gold-dark);color:var(--text);border-radius:4px;">' +
        '<button class="btn sm" data-action="tm-max" data-troop="' + id + '">全</button></div>';
    }).join('') || '<div class="q-empty">本城无驻军。</div>';
    /* v89.87（需求 2）：调兵改走**行军通道** —— 须选带队英雄 */
    var _gens = (s.generals || []).filter(function (g) {
      var gc = GAME.genCityOf ? GAME.genCityOf(g) : null;   /* 返回城对象 */
      return gc && gc.id === from.id && (!g.status || g.status === 'idle') &&
        !(GAME.gatherByGen && GAME.gatherByGen(g.id));
    });
    var genSel = '<select id="tm-gen" style="width:100%;padding:5px;background:var(--slab-1);border:1px solid var(--gold-dark);color:var(--text);border-radius:4px;">' +
      _gens.map(function (g) {
        return '<option value="' + g.id + '">' + U.escape(g.name) + '（Lv' + (g.level || 1) + '）</option>';
      }).join('') + '</select>';
    ui.openShell({
      title: '⚔ 军队派驻',
      sub: '自' + U.escape(from.name) + '调出',
      /* v89.141（复核修复）：`sm`(433×414) 在"5 兵种"真实载荷下纵向溢出 82px
         （modals 审计在第二城可见后当场抓到）→ 升 `md`(660×620)：
         兵力行更舒展、多兵种不再滚动（"弹窗内不许滚动条"）。 */
      size: 'md',
      body:
        '<div class="ui-sub">调往</div>' +
        '<div class="gd-chips">' + others.map(function (c) {
          return '<span class="chip' + (c.id === to.id ? ' on' : '') + '" data-action="tm-to" data-i="' + from.id +
            '" data-v="' + c.id + '">' + U.escape(c.name) + ' <i class="gd-sub">' + GAME.cityDist(from, c) + ' 格</i></span>';
        }).join('') + '</div>' +
        '<div class="ui-sub" style="margin-top:8px;">带队英雄</div>' +
        (_gens.length ? genSel : '<div class="q-empty">本城无空闲英雄 —— 派兵须有英雄带队（出征/城主/守将/采集中的不能派）。</div>') +
        '<div class="ui-sub" style="margin-top:8px;">兵力</div>' + rows +
        '<div class="op-zone" style="margin-top:8px;"><div class="op-hint">兵力按<b>行军通道</b>开拨：有行军时间（军务总览可查看/召回），抵达后入编目标城（不受目标城练兵场容量限制）。</div></div>',
      foot: '<div class="m-foot"><button class="btn gold" data-action="tm-do">派兵</button>' +
        '<button class="btn" data-action="close-modal">取消</button></div>'
    });
  };
  ui.setTmTo = function (i, v) { ui._tmTo = ui._tmTo || {}; ui._tmTo[i] = v; ui.openTroopMove(i); };
  ui.doTroopMove = function () {
    var from = GAME.cityById(ui._tmFrom) || GAME.currentCity();
    if (!from) return;
    var tid = ui._tmTo[from.id], army = {};
    Object.keys(from.army || {}).forEach(function (id) {
      var inp = document.getElementById('tm-' + id);
      var v = inp ? Number(inp.value) : 0;
      if (v > 0) army[id] = Math.floor(v);
    });
    /* v89.87（需求 2）：调兵走行军通道，须带带队英雄（老板拍板"一律要选将"） */
    var genEl = document.getElementById('tm-gen');
    var genId = genEl ? genEl.value : null;
    var r = GAME.doTransferTroops(from.id, tid, army, genId);
    ui.toast(r.msg);
    if (r.ok) { GAME.refreshAll(); ui.openTroopMove(from.id); }
  };

  /* ⛔ v89.103 退役：**「城市间操作」小面板**（ui.openInterCity + ic-troop / ic-gen / ic-res）——
     它的三件事现在各有更正的入口，留着只会多一条"目标选己方城市 → 跳小面板"的岔路：
       · 派驻军队 / 辎重 / 资源 → **出征界面选己方城市**（本境调运，见 ui._expOwn）
       · 派驻英雄 → 城市面板「英雄派遣」（ui.openDispatch）
       · 跨城调兵 → 新城落成提示里的一键补防（ui.openTroopMove，v89.86 起）
     老板原话：「任意自身城市向其他城市进行资源运输，应当采用出征界面」。 */


  /* ============================================================
   * v89.86（整改 P-26）：新城落成的守备风险提示 ——
   * 新城初始守备力 0（无驻军、无围墙），实测首波入侵即被攻破
   * （小损 + 声望 −5，城不丢）。此前建成后没有任何提示，玩家第一次
   * 意识到风险往往是在战报里。这里把"当前事实 + 下一步"一次给全，
   * 并**复用跨城调兵出口**（ui._tmTo + openTroopMove）做一键补防。
   * ============================================================ */
  ui.openNewCityNotice = function (city) {
    if (!city) return;
    var from = GAME.mainCityOf() || GAME.currentCity();
    if (from && from.id === city.id) from = null;
    var def = GAME.defensePowerOf ? (GAME.defensePowerOf(city) || 0) : 0;
    ui.openShell({
      title: '🏯 新城落成 · ' + U.escape(city.name),
      sub: GAME.coordText(city) + '　守备力 ' + U.fmt(def),
      size: 'sm',
      body:
        '<div class="note-warn">⚠️ 新城当前守备力 <b>' + U.fmt(def) +
          '</b>（无驻军、无围墙）——若有兵马犯境会被攻破：损失资源与声望，<b>城市不会丢</b>。</div>' +
        '<div class="res-line"><span class="lbl">建议</span><span class="val">尽快派驻军队 / 修建围墙；有条件先建瞭望塔延长预警</span></div>' +
        (from ? '<div class="res-line" style="border-bottom:0;"><span class="lbl">可调兵来源</span><span class="val">' +
          U.escape(from.name) + '　在城兵力 ' + U.numText(GAME.armyTotal(from), 0) + '</span></div>' : ''),
      foot: '<div class="m-foot">' +
        (from ? '<button class="btn gold" data-action="newcity-send-troop" data-from="' + from.id + '" data-to="' + city.id + '">⚔ 从' + U.escape(from.name) + '调兵</button>' : '') +
        '<button class="btn" data-action="close-modal">稍后再说</button></div>'
    });
  };

  /* ============================================================
   * v89.187（老板 3）：**据点情报**（前哨覆盖内的地块 · 免侦查明细）
   * ------------------------------------------------------------
   * 老板原话：「在据点周边的地块……涉及到地块的界面上，侦查按钮旁边增加一个
   *   '据点情报'，点击时实时生成？或直接呈现该野地的详细兵力，提供一个弹窗清单」。
   * 口径（"实时生成 vs 直接呈现"在本项目等价）：守军/守将走**确定性出口**
   *   `GAME.wildDefenseAt`（v89.27 铁律：同一天同坐标，侦查看到的与打起来遇到的必同队）——
   *   点击即取**实时**数据、弹窗呈现明细（逐兵种 + 守将），不预存、不占存储。
   * 显示条件：地块在**我方前哨**覆盖内（`GAME.fortAuraAt`）——与情报站同一把尺；
   *   入口在野地面板「🔭 侦查」旁边（老板指定位置）。
   * ============================================================ */
  ui.fortIntelHTML = function (ci) {
    var aura = GAME.fortAuraAt ? GAME.fortAuraAt(ci) : null;
    if (!aura) return '<div class="q-empty">此地块不在任何我方前哨的情报范围内（占据据点后周边 '
      + ' 格（随前哨等级 6~14）自动纳入）。</div>';
    var tile = (GAME.sphere && GAME.sphere.cells) ? GAME.sphere.cells[ci] : null;
    if (!tile) return '<div class="q-empty">目标格越界。</div>';
    var lv = GAME.map.wildLevelNow ? GAME.map.wildLevelNow(ci) : GAME.map.wildLevel(ci);
    var _w = GAME.map.wildAt(ci);
    var terKey = (_w && _w.type) ? _w.type : tile.type;
    var ter = DATA.TERRAIN[terKey] || { name: terKey };
    /* v89.190（上轮遗留）：**已占野地** —— 情报切「我方视角」（老板「已占领野地/
       据点格」也要覆盖）：打下来的地块没有「敌方守军」概念（v89.139 已从地块面板撤
       守军数），这里给的是**我方驻军明细 + 衰减提示**；覆盖来源与未占态同源。 */
    if (_w) {
      var gar190 = GAME.wildGarrisonAt(ci);
      var gN190 = GAME.wildGarrisonTotal(gar190);
      return '<div class="ui-sub" style="text-align:center;margin:-2px 0 8px;">🏕 由前哨「' + U.escape(aura.name || '?') +
        '」提供（Lv' + (aura.lv || 1) + '）· 情报实时</div>' +
        '<div class="op-zone"><div class="op-zone-t">地形</div>' +
          '<div class="attr"><span class="k">' + U.escape(ter.name || terKey) + '</span><span class="v">Lv' + lv +
            '（已归我方）</span></div></div>' +
        '<div class="op-zone"><div class="op-zone-t">我方驻军（共 ' + U.numText(gN190, 0) + ' 名）</div>' +
          (gN190 ? ui.armyBreakdownRows(gar190.troops, '（空）')
            : '<div class="q-empty">暂无驻军 —— 驻军守地减半衰减（无驻军每日 -2 级）</div>') +
        '</div>';
    }
    /* 实时取守军与守将（与侦查/战斗同一份 —— 确定性出口） */
    var wd = GAME.wildDefenseAt(ci, lv);
    var gen = wd.gen || null;
    var genBlock = '';
    if (gen) {
      var ga = GAME.genAttrs(gen);
      genBlock = '<div class="op-zone"><div class="op-zone-t">守将</div>' +
        /* v89.188（老板 4）：资质徽章走唯一出口 ui.rankBadge（星号 5 星位补位随之生效） */
        '<div class="attr"><span class="k">' + U.escape(gen.name) + '</span><span class="v">Lv' + gen.level +
          '　' + ui.rankBadge(gen) + '</span></div>' +
        '<div class="attr"><span class="k">四维</span><span class="v">指挥 ' + ga.tong + '　武力 ' + ga.yw +
          '　谋略 ' + ga.zm + '　治理 ' + ga.nz + '</span></div>' +
        '<div class="attr"><span class="k">体力</span><span class="v">' + Math.round(GAME.staNow(gen)) +
          ' / ' + Math.round(GAME.staMax(gen)) + '</span></div></div>';
    } else {
      genBlock = '<div class="op-zone"><div class="op-zone-t">守将</div>' +
        '<div class="res-line"><span class="lbl">—</span><span class="val" style="color:var(--text-dim);">此地无守将（守军无英雄加成）</span></div></div>';
    }
    return '<div class="ui-sub" style="text-align:center;margin:-2px 0 8px;">🏕 由前哨「' + U.escape(aura.name || '?') +
      '」提供（Lv' + (aura.lv || 1) + '）· 情报实时（与侦查/战斗同一份）</div>' +
      '<div class="op-zone"><div class="op-zone-t">地形</div>' +
        '<div class="attr"><span class="k">' + U.escape(ter.name || terKey) + '</span><span class="v">Lv' + lv +
          '（野地等级每日变化）</span></div></div>' +
      '<div class="op-zone"><div class="op-zone-t">守军明细（共 ' + U.numText(wd.total, 0) + ' 人）</div>' +
        ui.armyBreakdownRows(wd.army, '（无守军）') + '</div>' +
      genBlock;
  };
  ui.openFortIntel = function (ci) {
    var tile = (GAME.sphere && GAME.sphere.cells) ? GAME.sphere.cells[ci] : null;
    if (!tile) { ui.toast('目标格越界'); return; }
    var lv = GAME.map.wildLevelNow ? GAME.map.wildLevelNow(ci) : GAME.map.wildLevel(ci);
    var _w = GAME.map.wildAt(ci);
    var terKey = (_w && _w.type) ? _w.type : tile.type;
    var ter = DATA.TERRAIN[terKey] || { name: terKey };
    ui.openModal(
      '<div class="gold-heading">🏯 据点情报 · ' + U.escape(ter.name || terKey) + ' Lv' + lv + '</div>' +
      ui.fortIntelHTML(ci) +
      '<div class="m-foot"><button class="btn" data-action="close-modal">关闭</button></div>');
  };

  /* ⛔ v157.85：`ui.openPrologueLand`（前传点脚下格 = ⚔打/⛏采/🗿试炼/🏡拜访 的行动列表）
     整函数删除 —— 这就是老板说的「前传的任务机制」那排按钮。
     现在 `openLandModalCi` 只有一套面板（正式阶段：守军/侦察/掠夺/占领）。 */

  /* ⛔ v158.43（老板「不要再弹出这个了『未探明地块』」）：
     `ui.openFogModalCi`（v158.38 未探明一级详情面板）整条退役 ——
     按诉求 2 拍板口径「常规情况下左键点击地面无需响应」，雾格点击静默
     （map3d pickAt 雾分支 + _openCellPanel 雾守卫都不再弹窗）。
     原面板唯一行动「🚶 派队探索」入口随之退役；未探明格勘探走建造模式
     （点左键自动勘探，v158.43 诉求 3 已打通）。 */

  ui.openLandModalCi = function (ci) {
    var RES_NAME = ui.RES_NAME;
    /* v158.17（老板「参考现有成熟设计完善」⑤）：「生」这种单字在面板里是黑话。
       地块面板一律用 DATA.RESOURCES 的**全名**（净水/生物质/电能/废钢）；
       `ui.RES_NAME` 的短名留给密集的排行榜/资源条，别在正文里出现。 */
    var RES_FULL = {};
    (DATA.RESOURCES || []).forEach(function (m) { if (m && m.key) RES_FULL[m.key] = m.name; });
    function resFull(k) { return RES_FULL[k] || RES_NAME[k] || k; }
    var tile = (GAME.sphere && GAME.sphere.cells) ? GAME.sphere.cells[ci] : null;
    if (!tile) return;
    /* 2026-12-07（QA.DEF.16）：已建采集场的地块必须走采集场面板 ——
       `plant-goto` / 地图点格都汇聚到这里；旧路径只开野地页，没有任何拆除入口。 */
    try {
      var _plRS = GAME.resource;
      if (_plRS && _plRS.ON_MAP && _plRS.plantAt && ui.openPlantModal) {
        var _plCity = GAME.currentCity() || (GAME.state.cities && GAME.state.cities[0]);
        var _plPid = GAME.pidOf ? GAME.pidOf(_plCity) : null;
        if (_plRS.plantAt(ci, _plPid)) { ui.openPlantModal(ci); return; }
      }
    } catch (ePl) { }
    /* ⛔ v157.85：前传的「点脚下格 → 行动列表」分派已删（前传整段退役）。 */
    /* ============================================================
     * v89.193（老板 2）：**我方前哨格专属面板** ——
     * 前哨格（占据后 terrain='city'、map.pick 落 kind='land'）此前掉进下方
     * "未占领野地"分支：显示"🏕️ 城市 LvN" + 守军约 N 名 + 侦查/掠夺/占领按钮 ——
     * 全是错误操作（这一格已属于我，"占领"自己的前哨没有意义）。
     * 现在：占据登记直接命中（GAME.fortOwnAt，不走覆盖半径）→ 走前哨面板。
     * ============================================================ */
    var _ownF193 = GAME.fortOwnAt ? GAME.fortOwnAt(ci) : null;
    if (_ownF193) { ui.openOutpostPanel(_ownF193); return; }

    /* 2026-12-05：**内陆水系避水** —— 河/湖格只显示水域说明，
       不给占领 / 建造 / 出兵 / 驻军。城市格（tile.type==='city'）优先走原面板。 */
    var _w05 = (GAME.sphere && GAME.sphere.waterAt) ? GAME.sphere.waterAt(ci) : null;
    if (_w05 && tile.type !== 'city') {
      var _wName05 = (_w05.kind === 'river') ? '河流' : '湖泊';
      ui.openModal('<div class="gold-heading">💧 ' + _wName05 + '（内陆水域）</div>' +
        '<div class="panel-body" style="text-align:center;color:var(--text-dim);line-height:1.9;">' +
        '这是独立于海面的内陆水系 —— <b>不可占领、不可建造、不可驻军</b>。<br>' +
        '沿河/湖行军与放置请在 3D 地图上查看水面。</div>' +
        '<div class="panel-foot"><button class="btn" data-action="close-modal">关闭</button></div>');
      return;
    }
    /* ⛔ v90.80：就近探察（奇遇点位现形）随奇遇系统退役。 */
    var lv = (GAME.map._wildLvOverride != null) ? GAME.map._wildLvOverride
      : (GAME.map.wildLevelNow ? GAME.map.wildLevelNow(ci) : GAME.map.wildLevel(ci));
    GAME.map._wildLvOverride = null;
    /* v89.139 加固（唯一出口）：**已占野地的地形以野地记录为准** ——
       采集记录（startGather 的 `type: w.type`）、产量加成（wildAddOf 传 w.type）、
       珠宝表都读野地记录；面板若读 tile.terrain，一旦两者不一致
       （老档 / 外部写入 / 造局），面板会显示"平原"而没有采集区 —— 实测踩到过。
       未占野地（无记录）仍读地图格地形（它才是"这里是什么地形"的权威）。 */
    var _wRec139 = GAME.map.wildAt(ci);
    /* v90.62：3D 星球点击会带**球面地块地形**（_terrOverride）—— 球面原生地形与旧 500×500 不符，
       以点击地块的地形为准（按地形最大近似分配）。无 override 时照旧（野地记录 > 地图格）。 */
    /* v90.69（老板「平原不能建城」）：地形**唯一出口** = 球面（所见即所得）——
       球面地块地形与平面 s.map.grid 无关（3D 星球地形是球面原生生成）。
       改为：override（点选带入）> 野地记录 > **球面地块地形** > 平面格兜底。 */
    var _sph139 = tile ? { type: tile.type } : null;
    var _terKey139 = GAME.map._terrOverride || ((_wRec139 && _wRec139.type) ? _wRec139.type
      : ((_sph139 && _sph139.type) || tile.type));
    GAME.map._terrOverride = null;
    var ter = DATA.TERRAIN[_terKey139];
    /* v90.65（老板）：地块**行政区归属**（3D 星球点击带入）—— 显示省/市/区 */
    var _reg = GAME.map._regionOverride; GAME.map._regionOverride = null;
    GAME.map._coordOverride = null;   /* 坐标改由 coordText(x,y) 现算（全局单一出口） */
    var coordLine = '<div style="text-align:center;color:var(--text-dim);font-size:var(--fs-sub);margin-bottom:4px;">' +
      '🧭 球系坐标 ' + GAME.map.coordTextCi(ci) + '</div>';
    var admLine = coordLine + ((_reg && _reg.prov) ? ('<div class="adm-line" style="text-align:center;color:var(--text-dim);font-size:var(--fs-sub);margin-bottom:6px;">' +
      '🏛 ' + U.escape(_reg.prov) + ' · ' + U.escape(_reg.market) + ' · ' + U.escape(_reg.district) + '</div>') : '');
    /* v15：加成按「每级 × 等级」线性计算 */
    /* v89.152：加成数据源统一为 _terKey139（野地记录优先）—— 与结算侧（state.js 读 w.type）同源 */
    var add = GAME.wildAddOf(_terKey139, lv) || {};
    var addStr = '';
    /* v89.152：产出行拆行后不再需要括号包裹，多资源用全角空格分隔 */
    for (var r in add) addStr += (addStr ? '　' : '') + resFull(r) + ' +' + Math.round(add[r] * 100) + '%';
    /* v55：守军总数**必须与出征时遇到的同一个来源**。
       改前这里读 `GAME.battle.wildGarrison(lv)` —— 那是另一个公式，
       10 级算出来 6.9 万，而 `wildDefenseAt` 的真实守军只有 4560，**差 15 倍**：
       面板一直在骗人，而且"两个出口"正是本项目最经典的失效模式（已删掉那个公式）。
       现在直接读该地块**当天**的守军，与战斗完全一致。 */
    var base = GAME.wildDefenseAt(ci, lv).total;
    var owned = !!GAME.map.wildAt(ci);
    var gatherRes = GAME.gatherResOf(_terKey139);
    var at = GAME.gatherAt(ci);
    var tbl = DATA.WILD_MATERIAL[_terKey139] || {};
    var matNames = Object.keys(tbl).map(function (mid) {
      return DATA.MATERIAL_BY_ID[mid] ? DATA.MATERIAL_BY_ID[mid].name : mid;
    }).join('、');
    ui._buildCityCi = ci;   // v90.100：平原筑城用（球系 ci）
    /* v90.69：把**该格地形**（与面板同源 _terKey139）随出征目标带上 —— 占领时按它记野地类型
       （所见即所得），不再靠平面格或坐标反查。3D 点选/2D 点选一致。 */
    ui._expTarget = { kind: 'wild', ci: ci, terrain: _terKey139, pid: GAME.curPid() };
    ui._expMode = 'occupy';

    /* v89.135（老板「为啥没有珠宝（比如湖泊里有珍珠等等）」）：可采清单里的**珠宝行** */
    var jewelNames135 = ((DATA.GATHER.jewelTable || {})[_terKey139] || []).map(function (jid) {
      var n2 = jid;
      (DATA.ITEMS || []).forEach(function (x) { if (x.id === jid) n2 = x.name; });
      return n2;
    });
    /* ⛔ v89.152（老板 1）：`addLine139`（产量加成并入 note 行）退役 ——
       产出行拆为独立 4 行（资源/产量加成/材料/珠宝），产量加成有自己的行。 */
    /* v89.139（老板 4）：高档珠宝有野地等级门槛（见 DATA.GATHER.jewelMinLv）——界面写明。
       门槛 = 本地形所有珠宝里**最高**的那道（"要 LvN+ 才可能出全"）。 */
    var jewelLvHint139 = '';
    if (jewelNames135.length) {
      var _minLv139 = 1;
      ((DATA.GATHER.jewelTable || {})[_terKey139] || []).forEach(function (jid) {
        var mv = ((DATA.GATHER.jewelMinLv || {})[jid]) || 1;
        if (mv > _minLv139) _minLv139 = mv;
      });
      jewelLvHint139 = _minLv139 > 1 ? ('（Lv' + _minLv139 + '+ 野地收获偶得）') : '（收获偶得）';
    }
    /* ⛔ v89.152（老板 1）：`note` 单行块退役 —— 未占面板的产出改在下方 prodBox 里**分行呈现**
       （资源 / 产量加成 / 材料 / 珠宝 四行）；已占面板不再显示产出行（老板 5）。 */

    /* ---------- 未占领：产出行（4 行）+ 出兵入口（v89.152 老板 1/3/4） ----------
       老板：「1.产出分行呈现资源，产量加成，材料，珠宝；
       3.不要显示这行备注：🚩 占领：Lv0 无驻军位（军队打完回城；升到 Lv1+ 才有驻军位）　·　🔥 掠夺：打完直接撤军；
       4.侦察，掠夺，占领（不用占领并驻守）固定放菜单底部」——
       原「此地可采…」单行 note 与"占领/掠夺"备注行整条退役；三键固定弹窗底部。 */
    /* ============================================================
     * v158.12（S3 勘探）· 资源地块区块
     * ------------------------------------------------------------
     * 老板「资源地块只有近地面勘探后才能建厂生产」——地块面板就是"近地面"
     * 的定点作业面：走近点这一格，就能看到这块地是什么资源、值不值得开厂。
     *
     * 三个刻意的设计（都是老板的交互原则落地）：
     *   ① **只对有工业价值的地形出这个区块**（森林/山地/荒漠）。平原/草原/湖泊
     *      也映射净水，但那是遍地都是的基础资源 —— 每块地都挂一段"净水地块"
     *      纯属噪音（原则 1：复杂留给系统）。
     *   ② **勘探前不报丰度/储量**。丰度是勘探的回报；提前报出来，勘探这个动作
     *      就没有意义了。
     *   ③ 走 `RS.view()`（纯计算不写档）而不是 `RS.at/ensure` —— 打开面板看一眼
     *      不该在存档里给这一格建档。
     * ============================================================ */
    var resBox = '';
    (function () {
      var RS = GAME.resource;
      if (!RS || !RS.view || !RS.ON_MAP) return;
      var rv = null;
      try { rv = RS.view(ci); } catch (e0) { rv = null; }
      if (!rv) {
        /* ============================================================
         * v158.21（老板连问三次「我的建造呢？」）
         * ------------------------------------------------------------
         * 湖泊 + 沼泽占全图约 37%（实测 12888 + 2454 / 40962）—— 它们只能**派军采集**、
         * 不建采集场（EXT_BUILDINGS 只有农场/林场/采石场/矿场四种）。
         * 原来这里直接 return，什么都不显示 → 玩家点这类格找不到建造，以为功能没了。
         * 现在给一块"说清楚"的说明：这块地为什么不能建、能建的地长什么样。
         * ============================================================ */
        var _tn = (ter && ter.name) || '这块地';
        resBox = '<div class="op-zone op-zone-eq"><div class="op-zone-t">🏭 采集场</div>' +
          '<div class="attr"><span class="k">' + U.escape(_tn) + '</span>' +
          '<span class="v" style="color:var(--text-dim);">只能派军采集，不能建厂' +
          ' —— 建厂要森林 / 山地 / 荒漠 / 平原 / 草原</span></div>' +
          '<div class="op-hint">采集场是资源建筑：建好后按丰度持续产出，不用派兵守着。</div></div>';
        return;
      }
      /* ⛔ v158.21（老板「我的建造呢？」×3）：这行原来是
         `if (!(rv.type === 'forest' || rv.type === 'hill' || rv.type === 'desert')) return;`
         —— 把**平原和草原（都是农场 grain）也挡掉了**，玩家点平原/草原看不到建造入口。
         现在交给 `RS.RES_OF_TYPE` 自己判断（有资源就给区块），不再另写一份白名单。 */
      /* 资源**全名**（净水/生物质/电能/废钢）—— 面板里用 `ui.RES_NAME` 的短名（水/生/电/钢）
         会读成黑话，这里按 DATA.RESOURCES 取正式名（`resFull`，v158.17 提到函数级）。 */
      /* ============================================================
       * v158.24（老板「什么叫做走近勘探后才能建，怎么走近，行为逻辑链真的有吗」）
       * ------------------------------------------------------------
       * 之前是**假承诺**：文案写「走近勘探后才能建厂」，而 RS.scan(ci) 零距离校验
       * —— 实测人站在 4.6 格外点一下就勘探成功、人一步没动。玩家读到"走近"就会去找
       * "怎么走近"，可游戏里根本没有这个动作，链路在玩家心里当场断掉。
       *
       * 现在做成真的：离得远**只给"走过去"**，点一次自动走到地块上，
       * 到达后自动勘探并重开本面板（`M._walkThen`）；近了才给「勘探 / 建厂」。
       * 阈值 2 格（≈11 米）：站在自己脚下能处理相邻格，再远就得挪步。
       * ============================================================ */
      var _nearM = 0, _isNear = true;
      try {
        var _M24 = GAME.map3d;
        var _pci24 = (_M24 && _M24.playerCi) ? _M24.playerCi() : -1;
        var _cells24 = (_M24 && _M24._collider) ? _M24._collider.cells : null;
        if (_pci24 >= 0 && _pci24 !== ci && _cells24 && _cells24[_pci24] && _cells24[ci]) {
          var _a24 = _cells24[_pci24].dir, _b24 = _cells24[ci].dir;
          var _dot24 = Math.max(-1, Math.min(1, _a24[0] * _b24[0] + _a24[1] * _b24[1] + _a24[2] * _b24[2]));
          _nearM = Math.acos(_dot24) * (_M24.R || 300);
          _isNear = _nearM <= 11;
        }
      } catch (eNear24) { }
      var rname = resFull(rv.res || '');
      var toneCol = { legend: 'var(--gold-light)', good: 'var(--green-ok)', normal: 'var(--text)', poor: 'var(--text-dim)' };
      /* v158.21（老板连问三次「我的建造呢？」）：「资源地块」这四个字读不出"这里能建东西"。
         标题改成直白的「🏭 采集场」，未勘探时直接写"勘探后即可建造"。 */
      resBox = '<div class="op-zone op-zone-eq"><div class="op-zone-t">🏭 采集场' +
        (rv.scanned ? '' : ' · 未勘探（勘探后即可建造）') + '</div>';
      if (!rv.scanned) {
        resBox +=
          '<div class="attr"><span class="k">资源</span><span class="v" style="color:var(--text-dim);">未知 —— 地形特征推断可能有 ' +
            U.escape(rname) + '</span></div>' +
          (_isNear
            ? '<div class="op-row"><button class="btn gold" data-action="res-scan" data-ci="' + ci +
              '">🔍 勘探</button><span class="op-hint">勘探不花资源、立刻给出丰度与储量；不勘探不能建采集场</span></div>'
            : '<div class="op-row"><button class="btn gold" data-action="res-go-scan" data-ci="' + ci +
              '">🚶 走过去勘探（约 ' + Math.round(_nearM) + ' 米）</button>' +
              '<span class="op-hint">走到地块上才能勘探、建厂（点一下自动走过去）</span></div>');
      } else {
        var tier = RS.richTier ? RS.richTier(rv.richness) : { name: '普通', tone: 'normal' };
        var pct = rv.reserveMax > 0 ? Math.max(0, Math.min(100, rv.reserve / rv.reserveMax * 100)) : 0;
        var depleted = rv.reserve <= 0;
        /* v158.17（老板 ⑤）：「贫瘠 ×0.63」读不成句 —— 丰度与储量是**两个量**
           （丰度管产量、储量管能采多久），各自带标签，别把档位名和倍率拼成一句黑话。
           储量也不再并排两个大数字（"1,015,432 / 1,600,000"没人知道谁是谁）：
           主看剩余百分比，绝对量退到副文本并标清"上限"。 */
        resBox +=
          '<div class="attr"><span class="k">资源</span><span class="v">' + U.escape(rname) + '</span></div>' +
          '<div class="attr"><span class="k">丰度</span><span class="v">' +
            '<span style="color:' + (toneCol[tier.tone] || 'var(--text)') + ';">' + tier.name +
            '</span>　产量 ×' + rv.richness.toFixed(2) + '</span></div>' +
          '<div class="attr"><span class="k">储量</span><span class="v">' +
            '<span style="display:inline-block;width:132px;height:9px;background:var(--slab-1);border:1px solid var(--gold-dark);border-radius:4px;overflow:hidden;vertical-align:-1px;margin-right:6px;"><i style="display:block;height:100%;width:' + pct.toFixed(1) + '%;background:linear-gradient(180deg,var(--gold-light),var(--gold-dark));"></i></span>' +
            '剩 ' + pct.toFixed(0) + '%　<span class="ui-sub">（' + U.numText(rv.reserve, 0) +
            ' / 上限 ' + U.numText(rv.reserveMax, 0) + '）</span>' +
            (depleted ? '　<span style="color:var(--red-light);">已枯竭（残采 25%）</span>' : '') +
          '</span></div>';
        /* 施工中：队列里有这块地的活就不给"建采集场"按钮 ——
           否则点下去只会被 `buildPlant` 回一句"这块地已经在施工了"，
           面板等于在骗人（视觉走查当场看到按钮还亮着，v158.13 视觉轮补）。 */
        var _qRes = null;
        ((GAME.state.queues && GAME.state.queues.build) || []).forEach(function (x) {
          if (x && x.ci === ci && (x.type === 'plant_build' || x.type === 'plant_upgrade')) _qRes = x;
        });
        if (rv.plant) {
          var eb = (DATA.EXT_BUILDINGS || {})[rv.plant] || {};
          resBox += '<div class="attr"><span class="k">采集场</span><span class="v">' +
            U.escape(eb.name || rv.plant) + ' Lv' + rv.plantLv + '</span></div>';
        } else if (!_qRes) {
          resBox += (_isNear
            ? '<div class="op-row"><button class="btn gold" data-action="res-build-open" data-ci="' + ci +
              '">⚒ 建采集场</button><span class="op-hint">在这块地上开厂，按丰度持续产出</span></div>'
            : '<div class="op-row"><button class="btn gold" data-action="res-go-build" data-ci="' + ci +
              '">🚶 走过去建厂（约 ' + Math.round(_nearM) + ' 米）</button>' +
              '<span class="op-hint">走到地块上才能建采集场（点一下自动走过去）</span></div>');
        }
        if (_qRes) {
          var _qp = _qRes.totalTime > 0 ? Math.min(100, (_qRes.elapsed / _qRes.totalTime) * 100) : 0;
          resBox += '<div class="attr"><span class="k">施工</span><span class="v">' +
            (_qRes.type === 'plant_build' ? '建造中' : '升级中') + '　<b>' + _qp.toFixed(0) + '%</b>' +
            '　<span class="ui-sub">' + U.dur(Math.max(0, (_qRes.totalTime || 0) - (_qRes.elapsed || 0)))
            + ' 后落成</span></span></div>';
        }
      }
      resBox += '</div>';
    })();

    if (!owned) {
      var prodBox =
        '<div class="op-zone op-zone-eq"><div class="op-zone-t">产出</div>' +
        '<div class="attr"><span class="k">资源</span><span class="v">' +
          (gatherRes
            ? '<b style="color:var(--gold-light)">' + U.escape(resFull(gatherRes)) + '</b>（占领后可派军采集）'
            : '<span class="ui-sub">无可采之物（平原不可采集）</span>') +
        '</span></div>' +
        '<div class="attr"><span class="k">产量加成</span><span class="v">' +
          (addStr || '<span class="ui-sub">—</span>') + '</span></div>' +
        '<div class="attr"><span class="k">材料</span><span class="v">' +
          (matNames || '<span class="ui-sub">—</span>') + '</span></div>' +
        '<div class="attr"><span class="k">珠宝</span><span class="v">' +
          (jewelNames135.length
            ? '<b style="color:var(--gold-light)">' + jewelNames135.join(' · ') + '</b>' + jewelLvHint139
            : '<span class="ui-sub">—</span>') +
        '</span></div>' +
        (_terKey139 === 'plain' ? '<div class="q-empty">💡 平原：占领后可在其上建新城</div>' : '') +
        '</div>';
      ui.openModal(
        '<div class="gold-heading">🏕️ ' + ter.name + ' Lv' + lv + '</div>' + admLine +
        '<div style="text-align:center;color:var(--text-dim);font-size:var(--fs-body);margin-bottom:8px;">守军约 ' +
          base.toLocaleString() + ' 名</div>' +
        /* v158.21（老板「为什么地块一点就进入了占领啊什么的？那我怎么进行资源建筑的建造？我的建造呢？」
           ×3）—— 建造区块原来排在 prodBox（产量/材料/珠宝）**之后**，下面是「侦查/掠夺/占领」
           三个大按钮，玩家一眼只看到"占领"，以为这块地只能打。现在把 resBox 提到最前，
           紧跟标题 —— 点开第一眼就是"这里能建什么"。 */
        resBox + prodBox +
        (GAME.jianghuWildMounted ? ui.jianghuHTML(ci) : '') +
        /* v89.152（老板 4）：三键固定放菜单底部；文案「占领」（不带"并驻守"） */
        '<div style="text-align:center;margin-top:14px;display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">' +
          '<button class="btn gold" data-action="exp-open" data-kind="wild" data-mode="scout">🔭 侦查</button>' +
          /* v89.187（老板 3）：前哨覆盖内的地块 —— 侦查旁多一个「据点情报」（免侦查明细） */
          (GAME.fortAuraAt && GAME.fortAuraAt(ci)
            ? '<button class="btn gold" data-action="wild-fortintel" data-ci="' + ci +
              '" title="我方前哨覆盖：直接查看该野地守军/守将明细（免侦查）">🏯 据点情报</button>'
            : '') +
          '<button class="btn gold" data-action="exp-open" data-kind="wild" data-mode="raid">🔥 掠夺</button>' +
          '<button class="btn gold" data-action="exp-open" data-kind="wild" data-mode="occupy">🚩 占领</button>' +
          '<button class="btn" data-action="cell-teleport" data-ci="' + ci +
            '" title="把人物传送到这一格（并关闭此面板）">⤓ 传送</button>' +
          '<button class="btn" data-action="close-modal">关闭</button></div>'
      );
      return;
    }

    /* ---------- 已占领：管理面板（v23 · 需求 1） ----------
       驻军 / 撤回 / 采集 / 出兵 / 筑城 / 放弃，全部集中在一处；
       并明确指出「驻军守地减半衰减」（v89.185：无驻军 -2/日 → 有驻军 -1/日）——否则玩家不知道驻军有什么用。 */
    var gar = GAME.wildGarrisonAt(ci);
    var garN = GAME.wildGarrisonTotal(gar);

    /* v89.135（老板 3）：「在己方野地界面显示**驻军英雄，兵种种类及数量**，
       这个板块与"地块操作：危险操作"并列」—— 驻军从一行摘要升格为独立板块。
       ⛔ v89.139（老板 3）：「兵力显示**总数量**即可」—— 兵种明细行整条退役，
       故 v89.135 的 `garRows135`（逐兵种 icon+名+数）一并删除（不留死变量）。 */
    var garGen135 = null;
    if (gar && gar.genId) {
      (GAME.state.generals || []).forEach(function (g) { if (g.id === gar.genId) garGen135 = g; });
    }
    /* v89.139（老板 3）：「驻军菜单下的开采行，等级衰减行，和备注行都不要；
       兵力显示总数量即可」—— 驻军板块收敛成两行：英雄 + 兵力（总数）。
       （开采进度移步「采集」区显示；等级衰减与驻守规则从面板撤除，
         相应语义仍在玩法里生效，见 DATA.WILD_GARRISON / wildDecayTick。） */
    var stat = '<div class="op-zone"><div class="op-zone-t">驻军</div>' +
      (garN
        ? '<div class="attr"><span class="k">英雄</span><span class="v">' +
            (garGen135
              ? (U.escape(garGen135.name) + ' Lv' + garGen135.level +
                 '　<span class="ui-sub">驻守野地</span>')
              : '<span style="color:var(--warn);">无英雄 —— 只可驻留、不可开采（派驻时带将补驻）</span>') +
          '</span></div>' +
          '<div class="attr"><span class="k">兵力</span><span class="v"><b>' + U.numText(garN, 0) + '</b> 名' +
            (gar ? '　<span class="ui-sub">来自 ' + U.escape((GAME.cityById(gar.cityId) || {}).name || '本城') + '</span>' : '') +
          '</span></div>'
        : '<div class="q-empty">暂无驻军 —— 点下方「派驻」派兵并选英雄入驻（守地减半衰减）</div>') +
      /* v151（老板「采集要选将选兵、等现实时间，地图上没法直接开工」）：
         **就地开工** —— 有将驻军：一键开始采集（兵留在原地）；
         无将/无驻军：一键派就近空闲英雄 + 城里兵入驻并立刻开工（一次点击，不需要走三层面板）。
         两个入口都走既有出口（startGather / march.dispatch('station')），不另开账。 */
      /* v152（老板：「参考星露谷在地图上种树也行」）：**主按钮跟地形走** ——
         能采的地方一个键开工（有将驻军直接采 / 没驻军就派一队过去）；
         不能采的地方不摆一个永远灰着的键，而是直接说明这里能干什么。 */
      (gatherRes
        ? '<div class="op-row" style="margin-top:6px;">'
          + (garN && gar && gar.genId
            ? '<button class="btn gold" data-action="wild-boom" data-ci="' + ci + '">⚡ 就地开工（采集）</button>'
            : '<button class="btn gold" data-action="wild-boom" data-ci="' + ci + '"'
              + ' title="派本城空闲英雄与驻军去这块地，到了立刻开采">⚡ 派队开工（采集）</button>')
          + '<span class="op-hint">'
          + (garN && gar && gar.genId ? '兵留在原地，收获回驻军' : '自动选一位空闲英雄 + 本城兵力过去')
          + '</span></div>'
        : '<div class="q-empty" style="margin-top:6px;">这块地采不了（'
          + U.escape(ter.name || '此地') + '没有可采之物）—— 往有树/有矿/有水的地块走</div>') +
      '</div>';


    /* v89.83（老板「已占领的野地，其入口操作应只保留派驻」）—— 已占野地是「我的地盘」。
       v89.136（老板「'野地采集（0/3队）'这个弹窗界面不需要」+「地块操作界面加一个采集操作」）：
       采集从"弹窗总入口"**收敛回地块界面**（见上方 gatherBox · 独立「采集」区）——
       开始采集 / 收获 / 召回三件事都在这块地上直接完成；
       本区（地块操作）只留：派驻 / 增派驻军 / 召回驻军 / 筑城。 */
    /* v89.136（老板）：「地块操作界面加一个采集操作（提供采集，收获按钮和采集进度显示），
       与地块操作，危险操作并列」——"野地采集"弹窗退役后，采集的全部操作收敛到这块地上。 */
    /* v89.139（老板 3）：「采集菜单下设置采集和收获两个按钮，**不要召回**」——
       两个按钮**常显**（不可用时置灰 + 悬停写明原因）；
       召回退出本区（撤回驻军仍在地块操作区，语义不变）。 */
    var gatherBox = '';
    if (gatherRes) {
      gatherBox = '<div class="op-zone op-zone-eq"><div class="op-zone-t">采集</div>';
      var gy139 = at ? GAME.gatherYield(at) : null;
      if (at && gy139) {
        var gLeftH139 = Math.max(0, DATA.GATHER.minHours - gy139.hours);
        var gName139 = '（无将）';
        (GAME.state.generals || []).forEach(function (g0) { if (g0.id === at.genId) gName139 = g0.name; });
        gatherBox +=
          '<div class="attr"><span class="k">进度</span><span class="v">' +
            '<span style="display:inline-block;width:132px;height:9px;background:var(--slab-1);border:1px solid var(--gold-dark);border-radius:4px;overflow:hidden;vertical-align:-1px;margin-right:6px;"><i style="display:block;height:100%;width:' + gy139.pct + '%;background:linear-gradient(180deg,var(--gold-light),var(--gold-dark));"></i></span>' +
            '已采 ' + gy139.hours.toFixed(2) + ' / ' + DATA.GATHER.maxHours + ' 游戏时　' +
            (gy139.capReached ? '<span style="color:var(--gold-light);">已封顶</span>'
              : gy139.ready ? '<span style="color:var(--green-ok);">可收获</span>'
              : '<span style="color:var(--text-dim);">还需 ' + U.dur(gLeftH139 * 3600 / GAME.timeScale()) + ' 现实时间满 1 小时</span>') +
          '</span></div>' +
          '<div class="attr"><span class="k">预计收成</span><span class="v">' +
            U.numText(gy139.amount, 0) + ' ' + resFull(gy139.res || '') +
            '　<span class="ui-sub">带队 ' + U.escape(gName139) + ' · 负重上限 ' + U.numText(gy139.loadCap || 0, 0) + '</span>' +
          '</span></div>';
      }
      var canSet139 = !at && garN > 0 && gar && gar.genId;
      var canFin139 = !!(at && gy139 && gy139.ready);
      var setTitle139 = at ? '已在采集中'
        : (!garN ? '先派驻军（首次须带将）'
          : (!(gar && gar.genId) ? '驻军须有英雄带队（「增派驻军」时选一位英雄补驻）' : '由驻守英雄带队 · 原地开工'));
      var finTitle139 = !at ? '尚未开始采集'
        : (canFin139 ? '' : '满 1 游戏小时方可收获');
      gatherBox += '<div class="op-row">' +
        '<button class="btn' + (canSet139 ? ' gold' : '') + '" data-action="wild-garrison-gather" data-ci="' + ci +
          '"' + (canSet139 ? '' : ' disabled') +
          (setTitle139 ? ' title="' + setTitle139 + '"' : '') + '>⛏️ 采集</button>' +
        '<button class="btn' + (canFin139 ? ' gold' : '') + '" data-action="gather-finish" data-id="' +
          (at ? at.id : '') + '"' + (canFin139 ? '' : ' disabled') +
          (finTitle139 ? ' title="' + finTitle139 + '"' : '') + '>📦 收获</button>' +
        '</div>';
      if (!at && garN > 0 && gar && !gar.genId) {
        gatherBox += '<div class="q-empty">驻军无英雄 —— 补驻一位英雄后即可开采（「增派驻军」时选将）</div>';
      } else if (!at && !garN) {
        gatherBox += '<div class="q-empty">暂无驻军 —— 先「派驻」（须选带队英雄）</div>';
      }
      gatherBox += '</div>';
    }

    var ops = '<div class="op-zone op-zone-eq"><div class="op-zone-t">地块操作</div><div class="op-row">' +
      /* v151（老板「出征链要 6~7 次点击」）：**一键出征** —— 不在场时最常用的一条路。
         目标就是这一格，编成/主将从「自动出征」配置里取（玩家早就设定过）；没配置就
         按驻军顺位取满，主将取本城空闲英雄。走同一条 march.dispatch，不另开账。 */
      '<button class="btn gold" data-action="onekey-march" data-ci="' + ci + '" data-kind="wild"' +
        ' title="按自动出征的编成与主将，直接对这块地下令（不用再选出征面板）">⚡ 一键出征</button>' +
      (garN
        ? '<button class="btn" data-action="wild-garrison-open" data-ci="' + ci + '">🛡️ 增派驻军</button>' +
          /* v89.155（老板 2）：与附属野地同一条出口（第一次黄 / 第二次执行 / 2 秒回落）；不再有任何说明文字 */
          ui.wildWdBtnHTML(ci, { hasGar: true, lblMode: 'g' })
        : '<button class="btn gold" data-action="wild-garrison-open" data-ci="' + ci + '">🛡️ 派驻</button>') +
      /* v89.190（上轮遗留）：据点情报覆盖「已占领野地」—— 前哨覆盖内的我方地块，
         入口与未占面板同款（🏯 据点情报），内容改我方视角（见 ui.fortIntelHTML）。 */
      (GAME.fortAuraAt && GAME.fortAuraAt(ci)
        ? '<button class="btn" data-action="wild-fortintel" data-ci="' + ci +
          '" title="我方前哨覆盖：查看该地块情报（我方驻军明细 / 衰减提示）">🏯 据点情报</button>'
        : '') +
      (_terKey139 === 'plain'
        ? '<button class="btn gold" data-action="build-city">🏯 建城（净水/生物质/电能/废钢/旧币 各 1 万）</button>' : '') +
      '</div></div>' +
      '<div class="op-zone danger op-zone-eq"><div class="op-zone-t">危险操作</div><div class="op-row">' +
      '<button class="btn red" data-action="wild-abandon-ask" data-ci="' + ci + '">🗑️ 放弃该野地</button>' +
      '<span class="op-hint">失去产量加成' + (gatherRes ? '与采集权' : '') + '，驻军与采集队会先撤回城内</span>' +
      '</div></div>';

    /* v89.139（老板 3）：「湖泊 Lv10（已占），不要（已占）」+「都己方了，怎么还显示守军约多少名」
       —— 已占面板不再自称"已占"（入口本来就是己方野地），也不再显示守军数
       （守军只在**未占领**时的出击面板里有意义）。
       v89.152（老板 5）：**已占野地不显示产出行**（产出是"要不要打"的决策信息，
       已在占领那一刻完成使命）—— 原 note 整行退役。 */
    ui.openModal(
      '<div class="gold-heading">🏕️ ' + ter.name + ' Lv' + lv + '</div>' + admLine +
      (GAME.jianghuWildMounted ? ui.jianghuHTML(ci) : '') +
      stat + resBox + gatherBox + ops +
      /* v157.96：已占领地块也给「⤓ 传送」（老板要的是"地块"通用，不是只管未占领）*/
      '<div class="modal-foot"><button class="btn" data-action="cell-teleport" data-ci="' + ci +
        '" title="把人物传送到这一格（并关闭此面板）">⤓ 传送</button>' +
        '<button class="btn" data-action="close-modal">关闭</button></div>',
      /* v89.135（老板 7）：逐秒刷新 —— 采集时间/驻军/开采状态实时 */
      { live: function () { ui.openLandModalCi(ci); } }
    );
  };

  /* ============================================================
   * ⛔ v89.137（老板 7）：**派驻面板整条退役** ——
   * 老板：「派驻弹出出征界面（即侦察/掠夺/占领界面）…所有军队操作均以出征界面进行，
   *   除非像采集，收获，召回这种默认全军操作」。
   * 本面板（派兵表格 + 选将 + 确定派驻）与其 9 个界面助手（wgOwn / wgRoom / wgSum /
   * wgSet / wgStep / wgMax / wgFill / wgClear / updateWgTotal）一并删除；
   * 「派驻 / 增派驻军」按钮改走 `ui.openExpModal({kind:'wild'})`（方式 = 驻守·增援），
   * 提交链路 = dispatch → prepare（上限预检 + 无将硬闸）→ 抵达 station 分支 → wildGarrisonAdd。
   * 如需恢复：本段代码见 `backup/v89137/ui.js`（判据：`ui.openWildGarrison = function`）。
   * ============================================================ */

  /* ============================================================
   * v158.13（S4）· 采集场面板（建 / 升 / 拆）
   * ------------------------------------------------------------
   * 老板：「资源建筑从城外转移到大地图」「要设计一个在城外进行建造的流程」。
   * 这个面板就是那条流程的界面：站在哪块地上，就只能开哪种厂（地形决定资源），
   * 造价/工期/产量/可采时长**全部摆在明面上**再让人点确认 ——
   * 不是"点了才知道建了什么"，也不是"建完才知道能采多久"。
   * 三种状态一个面板：未建（建厂）· 已建（升级/拆除）· 施工中（进度）。
   * ============================================================ */
  ui.openPlantModal = function (ci) {
    var RS = GAME.resource;
    if (!RS || !RS.ON_MAP || !RS.MIGRATE_EXT) { ui.toast('资源大地图模式未开启'); return; }
    var rv = RS.view(ci);
    if (!rv) { ui.toast('这一格不是资源地块'); return; }
    if (!rv.scanned) { ui.toast('先勘探这块地'); return; }
    var RES_NAME2 = {};
    (DATA.RESOURCES || []).forEach(function (m) { if (m && m.key) RES_NAME2[m.key] = m.name; });
    var eid = (RS.PLANT_OF_RES || {})[rv.res];
    var eb = (DATA.EXT_BUILDINGS || {})[eid];
    if (!eb) { ui.toast('这块地没有对应的采集场'); return; }
    var city = GAME.currentCity() || (GAME.state.cities && GAME.state.cities[0]);
    var pid = GAME.pidOf ? GAME.pidOf(city) : null;
    var tier = RS.richTier ? RS.richTier(rv.richness) : { name: '普通' };
    var curLv = rv.plant ? rv.plantLv : 0;
    var ts = GAME.timeScale ? GAME.timeScale() : 120;

    /* 施工中：队列里有这块地的任务就不给重复下单 */
    var q = null;
    ((GAME.state.queues && GAME.state.queues.build) || []).forEach(function (x) {
      if (x && (x.type === 'plant_build' || x.type === 'plant_upgrade') && x.ci === ci) q = x;
    });

    /* v158.17（老板 ⑤）：丰度单独成行并带标签 —— 原来拼在「地块」行里写成
       「森林 · 生物质　贫瘠 ×0.63」，读起来像"贫瘠却乘 0.63"的自相矛盾句。
       丰度管产量、储量管能采多久，是两个量，必须分开说。 */
    var head =
      '<div class="attr"><span class="k">地块</span><span class="v">' +
        U.escape((DATA.TERRAIN[rv.type] || {}).name || rv.type) + ' · ' + U.escape(RES_NAME2[rv.res] || rv.res) +
        '</span></div>' +
      '<div class="attr"><span class="k">采集场</span><span class="v">' + U.escape(eb.icon || '') + ' ' +
        U.escape(eb.name) + (curLv ? (' Lv' + curLv) : '') + '</span></div>' +
      '<div class="attr"><span class="k">丰度</span><span class="v">' +
        '<span style="color:var(--gold-light);">' + tier.name + '</span>　产量 ×' + rv.richness.toFixed(2) +
        '　<span class="ui-sub">（这块地肥不肥，管产量、不管能采多久）</span></span></div>';

    /* 产量与可采时长（丰度已计入，枯竭后按残采系数） */
    var per = eb.prod[Math.max(0, (curLv || 1) - 1)] || 0;
    var yieldH = per * rv.richness * (rv.reserve > 0 ? 1 : RS.DEPLETE_MULT);
    var hours = yieldH > 0 ? (rv.reserve / yieldH) : 0;           /* 游戏小时 */
    var realH = hours * 3600 / ts / 3600;                          /* 现实小时 */
    /* v158.17：`1333.3 现实小时` 不是人能读的量 —— 超过两天换"天"，
       并明说这是**现实**时间（游戏时 ×1 的换算也要有个说法）。 */
    var realTxt = realH >= 48 ? ((realH / 24).toFixed(1) + ' 天') : (realH.toFixed(1) + ' 小时');
    var reservePct = rv.reserveMax > 0 ? Math.max(0, Math.min(100, rv.reserve / rv.reserveMax * 100)) : 0;
    var body = head +
      '<div class="attr"><span class="k">产量</span><span class="v">' +
        U.numText(yieldH, 0) + ' / 游戏时　<span class="ui-sub">（基础 ' + U.numText(per, 0) +
        ' × 丰度 ' + rv.richness.toFixed(2) + (rv.reserve > 0 ? '' : ' × 残采 ' + RS.DEPLETE_MULT) + '）</span></span></div>' +
      /* v89.212（老板 1）「地块多的存的多」：这座厂的**露天堆场**另加本资源上限
         （= 同级战储仓的 1/6，纯加法不吃加成）—— 迁移到星球后口径不变，只是
         "地块"从城内堆场格变成了这块地，算式仍走 extStoreCapOneOf 唯一出口。
         v158.17：原文明写「另加生物质上限 +1,200（每级另加生物质上限 +200）」，
         同一个词说两遍 —— 收成「生物质上限 +1,200（每级 +200）」。 */
      '<div class="attr"><span class="k">堆场</span><span class="v">' +
        U.escape(RES_NAME2[rv.res] || '资源') + '上限 +' +
        (GAME.extStoreCapOneOf ? U.fmt(GAME.extStoreCapOneOf({ type: eid, lv: Math.max(1, curLv) })) : '—') +
        '　<span class="ui-sub">（每级 +' +
        (GAME.extStoreCapOneOf ? U.fmt(GAME.extStoreCapOneOf({ type: eid, lv: 1 })) : '—') + '）</span></span></div>' +
      '<div class="attr"><span class="k">储量</span><span class="v">' +
        '剩 ' + reservePct.toFixed(0) + '%　<span class="ui-sub">（' + U.numText(rv.reserve, 0) +
        ' / 上限 ' + U.numText(rv.reserveMax, 0) + '）</span>' +
        '　<span class="ui-sub">按当前产量约可采 ' + realTxt + '现实时间</span></span></div>';

    var foot = '';
    if (q) {
      var pct = q.totalTime > 0 ? Math.min(100, (q.elapsed / q.totalTime) * 100) : 0;
      body += '<div class="attr"><span class="k">施工</span><span class="v">' +
        (q.type === 'plant_build' ? '建造中' : '升级中') + '　' + pct.toFixed(0) + '%</span></div>';
      foot = '<div class="modal-foot"><button class="btn" data-action="close-modal">关闭</button></div>';
    } else if (!rv.plant) {
      var cost = GAME.buildCostDiscountOf ? GAME.buildCostDiscountOf(GAME.extBuildCost(eid, 0)) : GAME.extBuildCost(eid, 0);
      /* v158.17：造价与工期拆两行 —— 四种材料 + 工期挤在一行时，
         后半个「工期」在窄弹窗里会被折行吃掉（老板「造价挤一行」）。 */
      body += '<div class="attr"><span class="k">造价</span><span class="v">' +
        [[cost.grain, 'grain'], [cost.wood, 'wood'], [cost.stone, 'stone'], [cost.iron, 'iron']].filter(function (x) { return x[0]; })
          .map(function (x) { return (RES_NAME2[x[1]] || x[1]) + ' ' + U.numText(x[0], 0); }).join('　') +
        '</span></div>' +
        '<div class="attr"><span class="k">工期</span><span class="v">' + U.dur(cost.time) + '</span></div>';
      var afford = GAME.canAffordIn ? GAME.canAffordIn(city, cost) : true;
      foot = '<div class="modal-foot">' +
        '<button class="btn gold" data-action="plant-build-do" data-ci="' + ci + '" data-eid="' + eid + '"' +
          (afford ? '' : ' disabled title="本城资源不足"') + '>' + U.escape(eb.icon || '⚒') + ' 开工建造</button>' +
        '<button class="btn" data-action="close-modal">取消</button></div>';
    } else {
      var costU = GAME.buildCostDiscountOf ? GAME.buildCostDiscountOf(GAME.extBuildCost(eid, curLv)) : GAME.extBuildCost(eid, curLv);
      var capLv = GAME.buildCapOf ? GAME.buildCapOf(city, eid) : 99;
      body += '<div class="attr"><span class="k">升级</span><span class="v">Lv' + (curLv + 1) +
        ' → 产量 ' + U.numText((eb.prod[curLv] || 0) * rv.richness, 0) + ' / 游戏时' +
        '　<span class="ui-sub">' + (costU ? (U.numText(costU.grain, 0) + ' 净水 · ' + U.numText(costU.wood, 0) + ' 生物质 · 工期 ' + U.dur(costU.time)) : '已满级') + '</span></span></div>';
      foot = '<div class="modal-foot">' +
        (curLv < capLv && costU
          ? '<button class="btn gold" data-action="plant-upgrade-do" data-ci="' + ci + '">⬆ 升级至 Lv' + (curLv + 1) + '</button>'
          : '<button class="btn" disabled title="已达最高等级">已满级</button>') +
        '<button class="btn red" data-action="plant-dismantle-do" data-ci="' + ci + '">🗑 拆除</button>' +
        '<button class="btn" data-action="close-modal">关闭</button></div>';
    }

    ui.openModal(
      /* v158.17：标题图标取建筑自己的（水培温室是 🌱 不是 🏭）——「🏭 水培温室」
         这种搭配会让人以为建的是工厂。 */
      '<div class="gold-heading">' + U.escape(eb.icon || '⚒') + ' ' + U.escape(eb.name) + '</div>' +
      '<div class="m-body">' + body + '</div>' + foot,
      { size: 'md', live: function () { ui.openPlantModal(ci); } }
    );
  };

  /* 放弃野地二次确认（v23）：不可逆操作必须说清代价 */
  ui.openAbandonWildAsk = function (ci) {
    /* v89.156（老板 1）：上膛式（连点两次）退役。 */
    var w = GAME.map.wildAt(ci);
    if (!w) { ui.toast('该野地尚未占领'); return; }
    var ter = DATA.TERRAIN[w.type];
    var gar = GAME.wildGarrisonAt(ci);
    var garN = GAME.wildGarrisonTotal(gar);
    var at = GAME.gatherAt(ci);
    ui.openModal(
      '<div class="gold-heading">🗑️ 放弃 ' + (ter ? ter.name : w.type) + ' Lv' + w.level + '</div>' +
      '<div class="note">放弃后该地块恢复为无主野地，<b>产量加成与采集权一并失去</b>' +
        (garN || at ? '；驻军与采集队会先撤回城内，不会损失兵力' : '') +
        '。<b>此操作不可撤销</b>。</div>' +
      '<div class="attr"><span class="k">将失去加成</span><span class="v">' + (function () {
        var add = GAME.wildAddOf(w.type, w.level) || {}, out = [];
        for (var r in add) out.push((ui.RES_NAME[r] || r) + ' +' + Math.round(add[r] * 100) + '%');
        return out.join('　') || '—';
      })() + '</span></div>' +
      (garN ? '<div class="attr"><span class="k">撤回驻军</span><span class="v good">' + U.numText(garN, 0) + ' 名</span></div>' : '') +
      (at ? '<div class="attr"><span class="k">撤回采集队</span><span class="v good">' + U.numText(at.troops || 0, 0) + ' 名</span></div>' : '') +
      '<div class="modal-foot">' +
        '<button class="btn red" data-action="wild-abandon-do" data-ci="' + ci + '">确定放弃</button>' +
        '<button class="btn" data-action="close-modal">取消</button></div>'
    );
  };

  /* 放弃城市二次确认（v67 · 老板）——
     不可逆操作必须说清代价：与「放弃野地」同一套写法（note + 逐项 attr + 红按钮）。
     判据与业务共用 GAME.abandonCityCheck（不能放弃时只说明原因，不给确认按钮）。 */
  ui.openAbandonCityAsk = function (cityId) {
    ui._abandonArm138 = null;   /* v89.154：打开即复位 —— 关窗再开必须重新上膛（防误触漏洞一体修） */
    var s = GAME.state, city = GAME.cityById(cityId);
    if (!city) { ui.toast('城市不存在'); return; }
    var chk = GAME.abandonCityCheck(cityId);
    if (!chk.ok) {
      ui.openShell({
        title: '🗑️ 放弃城市 · ' + U.escape(city.name),
        size: 'sm',
        body: '<div class="q-empty">' + U.escape(chk.msg) + '</div>',
        foot: '<div class="m-foot"><button class="btn" data-action="close-modal">关闭</button></div>'
      });
      return;
    }
    var R = GAME.res(city), recv = chk.receiver;
    var resTxt = GAME.TRANSPORT_KEYS.map(function (k) {
      return GAME.resName(k) + ' ' + U.amtText(R[k] || 0);
    }).join('　');
    var gens = (s.generals || []).filter(function (g) { return g.cityId === city.id; }).length;
    var nb = (s.queues.build || []).filter(function (q) { return q.cityId === city.id; }).length;
    var nt = (s.queues.train || []).filter(function (q) { return q.cityId === city.id; }).length;
    var garN = 0;
    (s.wilds || []).forEach(function (w) {
      if (w.garrison && w.garrison.cityId === city.id) garN += GAME.wildGarrisonTotal(w.garrison);
    });
    ui.openShell({
      title: '🗑️ 放弃 ' + U.escape(city.name),
      sub: ui.cityTierName(city.type) + '　政务厅 Lv' + (GAME.buildingLevel(city, 'guanfu') || 1) +
        '　' + GAME.map.coordText(city.x, city.y),
      size: 'sm',
      body:
        '<div class="note">放弃后这座城与它之上的一切<b>永久失去</b>：建筑、围墙、外城地块、' +
          '库存与驻军。原地块恢复为无主之地；攻占来的城市会重新变成可被攻打的系统城。</div>' +
        '<div class="attr"><span class="k">失去库存</span><span class="v">' + resTxt + '</span></div>' +
        '<div class="attr"><span class="k">失去驻军</span><span class="v">' +
          U.numText(GAME.armyTotal(city), 0) + ' 名</span></div>' +
        '<div class="attr"><span class="k">英雄随迁</span><span class="v good">' +
          gens + ' 名 → ' + U.escape(recv.name) + '</span></div>' +
        (garN ? '<div class="attr"><span class="k">野地驻军归城</span><span class="v good">' +
          U.numText(garN, 0) + ' 名 → ' + U.escape(recv.name) + '</span></div>' : '') +
        ((nb || nt) ? '<div class="attr"><span class="k">在建 / 在募</span><span class="v">' +
          (nb ? nb + ' 项建造' : '') + (nb && nt ? '、' : '') + (nt ? nt + ' 项募兵' : '') +
          '　一并取消（材料不退）</span></div>' : ''),
      /* v89.138（老板 2）：「放弃城市菜单**增加二次确认**」——
         按钮改上膛式：点第一次只"上膛"（变文案、变红、toast 警告），**再点一次**才执行；
         执行仍走原出口 `GAME.abandonCity`（业务侧照 CITY_SCOPED 表批量清理）。 */
      foot: '<div class="m-foot">' +
        '<button class="btn red" data-action="city-abandon-arm" data-city="' + city.id + '">确定放弃</button>' +
        '<button class="btn" data-action="close-modal">取消</button></div>'
    });
  };

  /* ⛔ v89.136 移除：`ui.openGatherModal`（派军采集）与 `ui.openGathers`（"野地采集（N/3队）"弹窗）。
     老板令：「'野地采集（0/3队）'这个弹窗界面不需要」「地块操作界面加一个采集操作
     （提供采集，收获按钮和采集进度显示），与地块操作，危险操作并列」——
     · 采集的**全部操作**收敛到地块界面（openLandModal 的「采集」区：开始采集 / 收获 / 召回 / 进度）；
     · 采集队上限的可见性：军务总览 ③ 采集队表头（N / maxActive 队）；
     · 派军采集（英雄带队）并入「带将驻军原地开工」（GAME.startGather 唯一形态）；
     · 采集队总览的"定位"能力：地块界面即野地本体（无需定位跳转）。 */
  /* 野外城市弹窗 */

  /* ⛔ v157.72（老板 2026-11-16「地块统一一层菜单，不要加地块操作这一层」）：
     `ui.openCellMenu`（「🗺 地块操作」功能主菜单）整条退役。
     ------------------------------------------------------------
     来历：v156.15 曾在「点地块」和「原本的面板」之间插过一层短条，v156.15b 老板以
     「这不是套娃吗」撤掉（点地块直开面板）；v157.57 又按决策把它加了回来。
     本轮的判定：**详情面板里本来就有**「🔭 侦查 / 🔥 掠夺 / 🚩 占领」（`exp-open`）、
     「🏯 经营 / 🛡 派遣」（己方城）、「⚡ 一键出征」，多这一层只是多一次点击，
     不增加任何玩家能按的新东西 —— 按 `AGENTS.md:313` 该退役。
     去向：`map3d.pickAt` 现在直达 `openCellPanel`（按 kind 分发到原面板）；
     四个 `cell-menu-detail/exp/dispatch/scout` 动作在 `main.js` 同步删除。
     `smoke §580②` 已翻转为反向守卫：点击不许再经任何中间菜单。 */

  /* ============================================================
   * v158.14（老板「人物如何走动，我至今没有发现操作选项」）：跟随态操作条
   * ------------------------------------------------------------
   * 旧状：进入人物视角只有一条 2.2 秒就消失的 toast，之后屏幕上再无任何
   *   操作说明 —— 玩家（含老板本人）按方向键没反应，就判定"没有移动功能"。
   * 这里给一条**常驻**操作条，跟 district-hud / vehicle-hud 同风格：
   *   纯文字、pointer-events:none（不放按钮 → 不产生孤儿按钮），
   *   挂左下角（右下是街区 HUD、中下是交互提示，互不遮挡）。
   * 显隐由 M.setFollow() 唯一出口驱动，与底栏「🧍 人物」高亮同一个开关。
   * ============================================================ */
  /* ============================================================
   * v158.31（老板「怎么走，怎么交互，乱七八糟」）
   * ------------------------------------------------------------
   * 这是**屏幕上唯一的操作说明**，原来写的是
   *   `W A S D 或 ↑↓←→ 走动 · A/D 转向 · E 交互 · Tab 退出`
   * 三处都不对：
   *   ① 「Tab 退出」—— 人物模式 v158.20 已退役，Tab 什么都不做；
   *   ② 左键（点哪走哪）/ 右键（转视角）/ 滚轮（高度）/ 鼠标贴边（推进地图）一个字没提；
   *   ③ 它只由 `M.setFollow()` 驱动，人物模式退役后基本不再被调用
   *      → 这条条子在实际游戏里根本不出现。
   * 现在：文案按**真实键位**重写；显隐改跟**地表状态**（见 map3d 的 `_applySurf`）。
   * ============================================================ */
  /* ============================================================
   * v158.34（老板「画面太卡」）：F2 自测条 —— 左上角一行小字
   * `60fps · 16.7ms · p95 18 · 重建 27ms`
   * 卡的时候一眼能分清是"渲染慢"还是"整层重建"。
   * ============================================================ */
  ui.perfHud = function (st) {
    var root = (ui.layerRoot && ui.layerRoot()) || null;
    if (!root || !root.appendChild) return null;
    var el = document.getElementById('perf-hud');
    if (!el) {
      el = document.createElement('div');
      el.id = 'perf-hud';
      el.style.cssText = 'position:absolute;left:12px;top:44px;z-index:2200;'
        + 'pointer-events:none;font:12px/1.5 ui-monospace,Consolas,monospace;'
        + 'background:rgba(8,12,18,.78);color:#9fe3c0;border:1px solid rgba(120,200,160,.35);'
        + 'border-radius:6px;padding:4px 8px;white-space:pre;';
      root.appendChild(el);
    }
    var on = !!(GAME.map3d && GAME.map3d.PERF);
    el.style.display = on ? 'block' : 'none';
    if (!on) return el;
    el.textContent = st.fps + 'fps · ' + st.ms.toFixed(1) + 'ms · p95 ' + st.p95
      + 'ms · 重建 ' + (st.rebuildMs || 0).toFixed(1) + 'ms';
    return el;
  };
  ui.renderFollowHud = function (on) {
    var root = (ui.layerRoot && ui.layerRoot()) || null;
    if (!root || !root.appendChild) return null;
    var el = document.getElementById('follow-hud');
    if (!el) {
      el = document.createElement('div');
      el.id = 'follow-hud';
      el.style.cssText = 'position:absolute;left:22px;bottom:88px;z-index:1901;'
        + 'display:none;pointer-events:none;font-size:var(--fs-lead);line-height:1.9;'
        + 'opacity:1;transition:opacity .8s;';
      /* ⛔ v158.46b（老板「『操作说明见设置页』就是我见过最垃圾最废物的文案和指示」）：
         HUD 直接印键位，不再写任何"去设置页看"的废话指示 ——
         指示就该出现在操作现场，不能把玩家打发去翻设置。 */
      el.innerHTML = '<span style="display:inline-block;background:rgba(12,18,26,.88);'
        + 'color:var(--gold-light,#f5e6b8);border:1px solid var(--gold-dark,#8a6d2f);'
        + 'border-radius:8px;padding:8px 12px;font-weight:700;">'
        /* v158.63（规则变更）：左键长按不再是"平移镜头"，而是**给飞行器指引航向**；
           右键在地面是"绕着飞行器看"（检视机位）。地面平移仍可用左键直接拖
           （按住即拖 = 平移，按住不动 550ms = 指引），这里分开写清楚。 */
        /* v158.64：补上 F（上下机）—— 地面能做的事里最常被忘的一个键；
           与 GAME.KEYMAP「地面」段逐条对应（设置页同源）。 */
        /* v158.67（老板「取消左键点地选方向，仅由 WSAD 决定运动」）：
           键位条同步撤掉「点哪走哪」—— 文案与行为必须同源，否则又变成"说明书编一套"。 */
        + '<span style="opacity:.82;font-weight:600;">WASD/方向键 走动　·　左键拖 平移镜头　·　左键长按 指引航向　·　右键 绕机查看　·　E 交互　·　F 上下机　·　滚轮 升空</span></span>';
      root.appendChild(el);
    }
    if (!on) { el.style.display = 'none'; return el; }
    /* v158.46c（老板「不要占据用户的心智，任何游戏主体之外的内容，
       不要长久挂载占据界面和过程」）：键位条不再常驻 ——
       **每局首次进地表显示 8 秒后自动淡出**，之后不再打扰。 */
    if (!GAME._fhShown) {
      GAME._fhShown = true;
      el.style.transition = 'none';
      el.style.opacity = '1';
      el.style.display = 'block';
      if (ui._fhTimer) clearTimeout(ui._fhTimer);
      ui._fhTimer = setTimeout(function () {
        var e2 = document.getElementById('follow-hud');
        if (!e2) return;
        e2.style.transition = 'opacity .8s';
        e2.style.opacity = '0';
        setTimeout(function () {
          var e3 = document.getElementById('follow-hud');
          if (e3) e3.style.display = 'none';
        }, 850);
      }, 8000);
    }
    return el;
  };
  /* ============================================================
   * v158.46（老板「地图界面上加一个相机实时高度数值」）：高度 HUD ——
   * 地图页常驻一行相机离地高度（米），由 map3d 渲染循环按 sig 去重驱动
   * （取整变化才写一次 DOM）。左上角，不挡中央视野。
   * ============================================================ */
  /* ============================================================
   * v158.75（老板第 1 条「近地面的上方标尺依附于上界面，不要做一个浮框，
   *   以上界面为基底，然后有一些刻度条」）
   * ------------------------------------------------------------
   * 旧版是一枚 `left:12; top:70` 的**浮框药丸**（圆角 + 边框 + 阴影），
   *   压在小地图上面，看着像"飘在地图上的一张卡片"。
   * 现在拆成两件东西，各自贴边、各自有明确职责：
   *   · `#alt-ruler`  —— **顶部刻度条**：整条贴在画布上沿（左端接小地图右沿），
   *                      底色向下渐隐、等距刻度 + 当前位置的游标与数值；
   *   · `#alt-hud`   —— **右下角读数**：数值 + 竖直小标尺（0~满量程）。
   * 两个都相对 **.map-wrap（画布区）** 定位：layerRoot 是整窗坐标，
   *   所以用画布矩形换算出 top/left —— 窗口变化时重算一次即可。
   * ============================================================ */
  /* ⚠️ v158.75：整个应用套在 `#app-scale{transform:scale(.8889)}` 里 ——
     getBoundingClientRect 给的是**屏幕像素**（已乘缩放），而写回 CSS 的
     left/top 是**变换前**的坐标。直接混用就会差 11%（实测小地图偏 6px、
     标尺偏 20px）。这里统一换算到 layerRoot 的本地坐标并带回缩放系数。 */
  /* v158.77：顶部标尺宽度占画布的比例（老板「屏幕长度的 1/2」） */
  var M_RULER_FRAC = 0.5;

  ui._mapRect = function () {
    var w = (typeof document !== 'undefined' && document.querySelector)
      ? document.querySelector('.map-wrap') : null;
    if (!w || !w.getBoundingClientRect) return null;
    var r = w.getBoundingClientRect();
    if (!r || !r.width) return null;
    var root = (ui.layerRoot && ui.layerRoot()) || null;
    var rr = root && root.getBoundingClientRect ? root.getBoundingClientRect() : null;
    var s = 1;
    if (rr && rr.width > 0) {
      var lw = root.offsetWidth || root.clientWidth || rr.width;
      if (lw > 0) s = rr.width / lw;
    }
    if (!rr || !rr.width) return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), s: 1 };
    return {
      x: (r.left - rr.left) / s, y: (r.top - rr.top) / s,
      w: r.width / s, h: r.height / s, s: s
    };
  };
  /* 标尺满量程：近地面 0~240m（走、飞都够用）；进太空换成 0~3600m（= 引力边界） */
  /* ============================================================
   * v159.1（老板「为星球设计大气圈高度，出了大气圈，不存在什么离地度数了，
   *   一律显示为星球距离（距球心）」）
   * ------------------------------------------------------------
   * 刻度条改**分段线性**：左半 = 大气圈（0~ATM_TOP），右半 = 太空（ATM_TOP~H_GRAV）。
   *   出圈点正好落在 **50%**，跨越时游标连续 —— 不会像"换量程"那样从满格
   *   一下跳回 2%（那是上一版 `agl>240 就换 H_GRAV 量程` 的观感缺陷）。
   * 数字口径只有一个出口：`GAME.atmo.altReadout`（圈内"离地"、圈外"距球心"）。
   * ============================================================ */
  ui._altSeg = function (agl) {
    var A = GAME.atmo || {};
    var top = A.ATM_TOP || 231, grav = A.H_GRAV || 10000;
    var a = Math.max(0, +agl || 0);
    if (a <= top) return { seg: 'atm', t: a / Math.max(1, top), top: top, grav: grav };
    return { seg: 'space', t: (a - top) / Math.max(1, grav - top), top: top, grav: grav };
  };
  ui._altScaleOf = function (agl) {
    var g = ui._altSeg(agl);
    return (g.seg === 'space') ? g.grav : g.top;
  };
  ui._altPctOf = function (agl) {
    var g = ui._altSeg(agl);
    return Math.max(0, Math.min(1, (g.seg === 'atm') ? g.t * 0.5 : 0.5 + g.t * 0.5));
  };
  /* 刻度值：i=0..10，前 6 条落在大气圈段、后 4 条落在太空段（共用 50% 中点） */
  ui._altTickVal = function (i) {
    var g = ui._altSeg(0);
    if (i <= 5) return g.top * i / 5;
    return g.top + (g.grav - g.top) * (i - 5) / 5;
  };
  ui._fmtLen = function (v) {
    v = +v || 0;
    return (Math.abs(v) >= 1000) ? (v / 1000).toFixed(1) + 'km' : String(Math.round(v));
  };
  /* 读数：agl（离地）→ 口径由 atmo.altReadout 单点决定；R 取地图星球半径 */
  ui._altReadOf = function (agl) {
    var M = GAME.map3d || {};
    var R = +M.R;
    if (!isFinite(R) || R <= 0) R = 300;
    var A = GAME.atmo, a = Math.max(0, +agl || 0);
    /* 球心距**不能**用 `R + agl` 反推：`agl` 是吃地形的离地（v158.65），
       站在 60m 山上时 R+agl 会比真实半径少 60m —— 实测右下角写 581、
       飞行仪表写 644，同一架飞机两个数字。飞行态直接取机体真实半径。 */
    var rr = R + a;
    try {
      var f = M._fly;
      if (f && f.pos && M._onShipNow && M._onShipNow()) {
        var pr = Math.sqrt(f.pos[0] * f.pos[0] + f.pos[1] * f.pos[1] + f.pos[2] * f.pos[2]);
        if (isFinite(pr) && pr > 0) rr = pr;
      }
    } catch (eRR) { }
    if (A && A.altReadout) {
      var gh = Math.max(0, rr - R - a);       /* 反推出的地形高：圈内读数仍等于传入的 agl */
      return A.altReadout(rr, R, gh);
    }
    return { label: '离地', num: Math.round(a), unit: 'm', mode: 'agl', value: a, inAtm: true };
  };

  /* ============================================================
   * v158.75（老板第 2 条「M 键三档轮转：无 → 小地图 → 大地图 → 无」）
   * ------------------------------------------------------------
   * 状态只有 `ui._mapLevel` 一个数（0/1/2），**没有第二处记忆**：
   *   · 读者：renderMinimap（决定画不画、多大）；
   *   · 写者：cycleMapLevel（唯一入口，M 键与将来的菜单按钮都调它）。
   * 为什么不存进 state/存档：这是**视图偏好**，不是世界状态；
   *   读档后默认"小地图"即可，不必为它做迁移。
   * ============================================================ */
  ui._mapLevel = 1;
  ui.MAP_LEVELS = 3;            /* 0 无图 / 1 小地图 / 2 大地图 */
  ui.cycleMapLevel = function () {
    ui._mapLevel = ((ui._mapLevel == null ? 1 : ui._mapLevel) + 1) % ui.MAP_LEVELS;
    try { if (GAME.ui && GAME.ui.renderMapCanvas) GAME.ui.renderMapCanvas(); } catch (eCL) { }
    try {
      if (GAME.ui && GAME.ui.toast) {
        GAME.ui.toast(['🗺 地图已收起', '🧭 小地图', '🗺 大地图'][ui._mapLevel] + '（M 切换）');
      }
    } catch (eT) { }
    return ui._mapLevel;
  };
  ui.mapLevel = function () { return ui._mapLevel == null ? 1 : ui._mapLevel; };

  /* ============================================================
   * v158.76（老板「建立武器库及资产，建立操纵方式」）
   * ------------------------------------------------------------
   * 武器 HUD：画面底部正中 —— 一把枪的名字、弹匣余量、换弹进度、按键提示。
   * 为什么放底部正中：准星在屏幕中心、画面右下是相机高度、左下是相机坐标，
   *   只有正下方这条横带是空的；而且"低头看弹药"比"看角落"更自然。
   * 只在**有武器**时出现（武器模块缺失/未装备 → 不占屏）。
   * ============================================================ */
  ui.renderWeaponHud = function (hud) {
    /* ⛔ v158.90（老板「那些该死的图标还是不分场合的出现了」）：
       武器 HUD 是**地图页专属**，可它从来没有视图守卫 —— 切到城市页后
       仍然 display:block（实测 199×45 @905,589），浮在别的界面上。
       与 alt-ruler/alt-hud/fly-hud 同一套口径：入口直接 return，
       因为下面会用 cssText 整体重写样式、把 display:none 冲掉。 */
    if (ui.view !== 'map') {
      var _gw = document.getElementById('weapon-hud');
      if (_gw) _gw.style.display = 'none';
      return null;
    }
    var root = (ui.layerRoot && ui.layerRoot()) || null;
    if (!root || !root.appendChild) return null;
    var el = document.getElementById('weapon-hud');
    if (!el) {
      el = document.createElement('div');
      el.id = 'weapon-hud';
      root.appendChild(el);
    }
    var r = ui._mapRect ? ui._mapRect() : null;
    if (!hud || !hud.id || !r || (ui.modalVisible && ui.modalVisible())) {
      el.style.display = 'none'; el._sig = ''; return el;
    }
    el.style.display = 'block';
    /* v158.90（老板「舰载脉冲炮这种信息请放在左右好吗？不要放在正中间，
       我说了不要占据用户心智」）：从底部正中挪到**右下角**，不再抢视线中心。 */
    el.style.cssText = 'position:absolute;pointer-events:none;z-index:1901;'
      + 'left:' + (r.x + r.w - 276) + 'px;top:' + (r.y + r.h - 66) + 'px;'
      + 'width:264px;padding:6px 10px;box-sizing:border-box;border-radius:10px;'
      + 'background:linear-gradient(to top,rgba(8,14,22,.82),rgba(8,14,22,.28));'
      + 'border:1px solid rgba(120,190,240,.35);';
    var reloading = (hud.reloading || 0) > 0;
    var sig = [hud.id, hud.ammo, hud.ammoMax, Math.round((hud.reloading || 0) * 10), hud.cd > 0 ? 1 : 0].join('|');
    if (el._sig === sig && (Date.now() - (el._t || 0) < 90)) return el;
    el._sig = sig; el._t = Date.now();
    var col = '#' + ('000000' + (hud.color || 0x9fe8ff).toString(16)).slice(-6);
    var pct = Math.max(0, Math.min(1, hud.ammo / Math.max(1, hud.ammoMax)));
    el.innerHTML =
      '<div style="display:flex;align-items:center;gap:8px;">'
      + '<span style="font-size:var(--fs-body);font-weight:800;color:' + col + ';letter-spacing:.5px;">'
      + U.escape(hud.name) + '</span>'
      + '<span style="margin-left:auto;font-size:var(--fs-h2);font-weight:800;color:#e8f6ff;'
      + 'font-variant-numeric:tabular-nums;">' + hud.ammo
      + '<span style="font-size:var(--fs-micro);opacity:.6;">/' + hud.ammoMax + '</span></span></div>'
      + '<div style="margin-top:4px;height:3px;border-radius:2px;background:rgba(80,120,160,.35);overflow:hidden;">'
      + '<i style="display:block;height:100%;width:' + (pct * 100).toFixed(1) + '%;background:'
      + (reloading ? '#ffd479' : col) + ';"></i></div>'
      + '<div style="margin-top:3px;font-size:var(--fs-micro);color:rgba(170,215,250,.72);">'
      + (reloading
        ? ('换弹中 ' + hud.reloading.toFixed(1) + 's')
        : (hud.mount === 'ship' ? '舰载 · J 开火' : '随身 · J 开火'))
      + '　·　V 换枪　·　射程 ' + Math.round(hud.range || 0) + ' m</div>';
    return el;
  };

  /* ============================================================
   * v158.88 星系星体备注框（老板「当面对正对星体的时候，显示星体距离星体名称，
   *   可以一个备注框的形式」）
   * ------------------------------------------------------------
   * 一个 `position:fixed` 的透明宿主 + 复用 div 池：
   *   · 不用 innerHTML 整体重建（10 个标签 → 10 个 div，重建会闪）；
   *   · 坐标是**视口坐标**（map3d 已经加了画布的 getBoundingClientRect 偏移）；
   *   · pointer-events:none —— 只是标注，不许挡住点击。
   * ============================================================ */
  /* ============================================================
   * v158.89（老板「飞行器作为独立存在」）
   * ------------------------------------------------------------
   * 人下机后，飞行器是**场景里一个独立物体**（位置不跟人走、照常渲染）。
   * 但满屏找不到它的读数，玩家会以为"下单之后就没了"。
   * 这条 chip 只说三件事：它还在、多远、能不能登机。
   * 数据只读 `M.shipDistanceTo()`（球面弧长管登机、直线管读数）。
   * 只在"人在外面 + 飞行器存在"时出现；飞行时由右侧仪表接管。
   * ============================================================ */
  ui.renderShipChip = function (info) {
    var el = document.getElementById('ship-chip');
    if (!el) {
      el = document.createElement('div');
      el.id = 'ship-chip';
      el.style.cssText = 'position:absolute;left:50%;bottom:136px;transform:translateX(-50%);'
        + 'z-index:1905;pointer-events:none;display:none;white-space:nowrap;'
        + 'background:rgba(10,16,24,.78);color:#cfe6f5;'
        + 'border:1px solid rgba(140,200,255,.3);border-radius:14px;'
        + 'padding:4px 14px;font-size:var(--fs-body);';
      var root = (ui.layerRoot && ui.layerRoot()) || document.body;
      try { root.appendChild(el); } catch (e0) { return null; }
    }
    /* v161.55：飞行器距离不再用底部文字 chip，改标尺上的飞行器图标。 */
    if (el) el.style.display = 'none';
    return el;
    if (ui.view !== 'map' || !info || !info.exists || info.active) {
      el.style.display = 'none';
      return el;
    }
    var br = (GAME.atmo && GAME.atmo.BOARD_RANGE) || 6;
    var inRange = (info.arc <= br);
    var txt = info.line >= 1000
      ? (info.line / 1000).toFixed(1) + ' km' : Math.round(info.line) + ' m';
    var _dir = info.dir8 ? (info.dir8 + ' ') : '';
    el.style.display = 'block';
    el.style.borderColor = inRange ? 'rgba(120,255,170,.5)' : 'rgba(140,200,255,.3)';
    el.innerHTML = '飞行器 · ' + _dir + '<span style="color:' + (inRange ? '#8dffb0' : '#9fe8ff') + ';">'
      + txt + '</span>' + (inRange ? ' · 按 F 登机' : ' · 走近 ' + br + 'm 可登机');
    return el;
  };

  ui.renderSysLabels = function (data) {
    var host = document.getElementById('sys-labels');
    if (!host) {
      host = document.createElement('div');
      host.id = 'sys-labels';
      host.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;'
        + 'pointer-events:none;z-index:1750;';
      try { document.body.appendChild(host); } catch (e0) { return; }
    }
    if (!data || !data.items || !data.items.length) {
      host.style.display = 'none';
      return;
    }
    host.style.display = 'block';
    var pool = host._pool || (host._pool = []);
    var n = data.items.length;
    for (var i = 0; i < n; i++) {
      var it = data.items[i];
      var d = pool[i];
      if (!d) {
        d = document.createElement('div');
        d.style.cssText = 'position:fixed;transform:translate(-50%,-100%);'
          + 'background:rgba(8,14,22,.74);border:1px solid rgba(140,200,255,.38);'
          + 'border-radius:6px;padding:3px 9px;color:#dff0ff;font-size:var(--fs-sub);'
          + 'line-height:1.5;white-space:nowrap;pointer-events:none;'
          + 'text-shadow:0 1px 2px rgba(0,0,0,.8);';
        host.appendChild(d); pool.push(d);
      }
      d.style.display = 'block';
      d.style.left = it.x + 'px';
      d.style.top = it.y + 'px';
      /* v158.90：去图标（老板「永远不要用这些臭图标……没有指示意义」），
         名称 + 距离，用字重和透明度分层即可。 */
      d.innerHTML = '<span style="font-weight:600;">' + it.name + '</span>'
        + '<span style="opacity:.68;margin-left:7px;">' + it.dist + '</span>';
    }
    for (var j = n; j < pool.length; j++) pool[j].style.display = 'none';
  };

  ui.renderAltRuler = function (agl) {
    /* v160.0：飞行态让位给罗盘（顶部只留一条，见 renderCompass 的注释） */
    try {
      var _fl4 = !!(GAME.map3d && GAME.map3d._onShipNow && GAME.map3d._onShipNow()
        && !GAME.map3d._surf);
      if (_fl4) {
        var _e4 = document.getElementById('alt-ruler');
        if (_e4) { _e4.style.display = 'none'; _e4._sig = ''; }
        return _e4;
      }
    } catch (eR4) { }
    /* v158.86（老板「打开其他界面的时候，这东西仍然存在……什么场景应该出现哪些内容
       没有很好区分开」）：地图专属 HUD 只在 map 页画。这里**入口直接 return** ——
       因为下面会用 `style.cssText = ...` 整体重写样式，会把 display:none 冲掉，
       所以"在 setView 里隐藏"必须配这一道，否则等于没做。 */
    if (ui.view !== 'map') {
      var _g0 = document.getElementById('alt-ruler');
      if (_g0) _g0.style.display = 'none';
      return null;
    }
    var root = (ui.layerRoot && ui.layerRoot()) || null;
    if (!root || !root.appendChild) return null;
    var el = document.getElementById('alt-ruler');
    if (!el) {
      el = document.createElement('div');
      el.id = 'alt-ruler';
      root.appendChild(el);
    }
    var r = ui._mapRect();
    if (!r || agl == null || !isFinite(agl) || (ui.modalVisible && ui.modalVisible())) {
      el.style.display = 'none'; el._sig = '';
      return el;
    }
    /* ============================================================
     * v158.77（老板第 5 条「顶部的标识太长了，就居中一段就行，屏幕长度的 1/2」）
     * ------------------------------------------------------------
     * 旧版从"小地图右沿"一直铺到画布右沿 —— 小地图一旦放大/变宽，标尺就跟着变，
     * 视觉上是一条**通栏**的横线，压迫感很强。
     * 现在固定宽度 = 画布宽 × 0.5，**水平居中**（不再依附小地图）。
     * 小地图仍然贴左上角，两者不重叠：小地图右沿最远 181px，居中段起点 ≥
     * (W − W/2)/2 = W/4 —— W ≥ 724 时必然在它右边（1280 宽下 320 > 181）。
     * ============================================================ */
    /* ============================================================
     * v158.91（老板「上方的这个标尺。我说了是以边界为基底，你现在是以自行构建的
     *   那条线为基底，这样的话密集的内容就会往屏幕内部靠拢。你是否理解什么是
     *   边界为基底作尺？」）
     * ------------------------------------------------------------
     * ⛔ 旧版：`width = 画布宽 × 0.5`、**水平居中** —— 那是一条"自己造出来的线"，
     *   刻度全挤在屏幕中间那一段，两侧大片空白，正是"内容往内部靠拢"。
     * 现在：尺子的两个端点就是**可用画面的左右边界** ——
     *   左端贴左上角小地图的右沿（小地图隐藏时贴画布左沿 + 24），
     *   右端贴画布右沿。**边界 = 0 与满量程**，刻度按这段宽度等距排布。
     * 压迫感靠"把背景压到几乎没有"来解决，而不是靠缩短尺子：
     *   只留 1px 基线 + 极淡渐变，不再是一条通栏黑带。
     * ============================================================ */
    var _mmEl = document.getElementById('map-minimap');
    var mmW = (_mmEl && _mmEl.offsetWidth) ? _mmEl.offsetWidth : 0;
    var _leftBound = r.x + (mmW > 0 ? mmW + 10 : 24);
    var _rightBound = r.x + r.w;
    var _rw = Math.max(160, Math.round(_rightBound - _leftBound));
    /* v161.36：老板要求标尺长度 = 画面 1/2、居中；刻度仍按这段排。 */
    var _rwHalf = Math.max(160, Math.round(r.w * 0.5));
    _leftBound = r.x + Math.round((r.w - _rwHalf) / 2);
    _rightBound = _leftBound + _rwHalf;
    _rw = _rwHalf;
    var _rx = Math.round(_leftBound);
    el.style.cssText = 'position:absolute;pointer-events:none;display:block;'
      + 'left:' + _rx + 'px;top:' + r.y + 'px;'
      + 'width:' + _rw + 'px;height:22px;z-index:1900;'
      + 'background:linear-gradient(to bottom,rgba(8,14,22,.52),rgba(8,14,22,.14) 70%,rgba(8,14,22,0));'
      + 'border-top:1px solid rgba(150,205,245,.55);'
      + 'box-shadow:0 1px 0 rgba(0,0,0,.25);';
    var w = _rw;
    var pct = ui._altPctOf(agl);
    var mx = ui._altScaleOf(agl);
    var _rd = ui._altReadOf(agl);
    /* v161.41：标尺方向标记 —— 重要地点/玩家三色信标按相对方位落点。 */
    var _rmk = '';
    try {
      var _M = GAME.map3d, _self = null;
      if (_M && _M._fly && _M._fly.active && _M._fly.pos) {
        var _lv = Math.hypot(_M._fly.pos[0], _M._fly.pos[1], _M._fly.pos[2]) || 1;
        _self = [_M._fly.pos[0] / _lv, _M._fly.pos[1] / _lv, _M._fly.pos[2] / _lv];
      } else if (_M && _M.playerPose) {
        var _pp = _M.playerPose(); if (_pp && _pp.dir) _self = _pp.dir;
      }
      if (_self && GAME.minimap && GAME.minimap.build) {
        var _cam = _M && _M._cam;
        var _fw = (_cam && _cam.quaternion) ? new THREE.Vector3(0, 0, -1).applyQuaternion(_cam.quaternion) : null;
        var _bs = GAME.minimap.basisOf(_self);
        var _hd = 0;
        if (_fw) { _fw.addScaledVector(new THREE.Vector3(_self[0], _self[1], _self[2]), -_fw.dot(new THREE.Vector3(_self[0], _self[1], _self[2]))); _hd = Math.atan2(_fw.dot(new THREE.Vector3(_bs.east[0], _bs.east[1], _bs.east[2])), _fw.dot(new THREE.Vector3(_bs.north[0], _bs.north[1], _bs.north[2]))) * 180 / Math.PI; }
        var _md = GAME.minimap.build({ mode: (_M && _M._fly && _M._fly.active) ? 'fly' : 'walk', selfDir: _self, heading: _hd, R: _M.R || 300, alt: (_M && _M._fly && _M._fly.agl) || 0 });
        var _bl = _md.blips || [];
        for (var _bi = 0; _bi < _bl.length; _bi++) {
          var _b = _bl[_bi];
          if (!_b || ['ownCity','foeCity','wonder','quest','beacon'].indexOf(_b.kind) < 0) continue;
          var _x = Math.max(2, Math.min(98, 50 + (_b.rel / 180) * 50));
          var _col = _b.color || ((_md.icons && _md.icons[_b.kind] && _md.icons[_b.kind].color) || '#9fe8ff');
          var _nm = _b.label || _b.kind;
          _rmk += '<i title="' + U.escape(_nm) + ' · ' + Math.round(_b.dist || 0) + 'm" style="position:absolute;left:' + _x + '%;top:0;width:0;height:0;border-left:4px solid transparent;border-right:4px solid transparent;border-top:8px solid ' + _col + ';transform:translateX(-50%);"></i>';
        }
        /* v161.55：飞行器小图标也上标尺；不再用底部文字。 */
        try {
          var _shf = _M._fly;
          if (_shf && _shf.pos) {
            var _sl = Math.hypot(_shf.pos[0], _shf.pos[1], _shf.pos[2]) || 1;
            var _sd = [_shf.pos[0] / _sl, _shf.pos[1] / _sl, _shf.pos[2] / _sl];
            var _sp = GAME.minimap.polarOf(_self, GAME.minimap.basisOf(_self), _sd, _M.R || 300);
            var _srel = GAME.minimap.relOf(_sp.bearing, _hd);
            var _sx = Math.max(2, Math.min(98, 50 + (_srel / 180) * 50));
            _rmk += '<i title="飞行器 · ' + Math.round(_sp.dist || 0) + 'm" style="position:absolute;left:' + _sx + '%;top:0;width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:9px solid #8fe3ff;transform:translateX(-50%);"></i>';
          }
        } catch (eShipMk) { }
      }
    } catch (eRmk) { }
    var sig = Math.round(pct * 400) + ':' + mx + ':' + w + ':' + _rd.mode + ':' + _rd.num + ':' + _rmk;
    if (el._sig === sig) return el;
    el._sig = sig;
    /* 刻度：11 条等距竖线，两端（0% / 100%）就落在**左右边界**上。
       端点的数字不再 `translateX(-50%)`（会被边界裁掉半截），
       左端左对齐、右端右对齐，这样"边界即基底"在视觉上才成立。 */
    var ticks = '';
    for (var i = 0; i <= 10; i++) {
      var x = (i / 10) * 100;
      var big = (i % 5 === 0);
      var mid = (i % 2 === 0);
      ticks += '<i style="position:absolute;left:' + x + '%;top:0;width:1px;'
        + 'height:' + (big ? 11 : (mid ? 7 : 5)) + 'px;background:rgba(170,215,250,'
        + (big ? '.95' : '.55') + ');"></i>';
      if (big) {
        var _tx = (i === 0) ? 'transform:none;'
          : ((i === 10) ? 'transform:translateX(-100%);' : 'transform:translateX(-50%);');
        ticks += '<b style="position:absolute;left:' + x + '%;top:12px;' + _tx
          + 'font-size:var(--fs-micro);font-weight:700;color:rgba(200,232,255,.92);'
          + 'text-shadow:0 1px 2px rgba(0,0,0,.8);">'
          + ui._fmtLen(ui._altTickVal(i)) + '</b>';
      }
    }
    /* 游标：一条竖线 + 数值气泡（贴在刻度条下沿，不遮挡画面中央） */
    var cur = '<i style="position:absolute;left:' + (pct * 100).toFixed(2) + '%;top:0;bottom:0;'
      + 'width:2px;background:#7fe3ff;box-shadow:0 0 6px rgba(90,210,255,.9);"></i>'
      + '<b style="position:absolute;left:' + (pct * 100).toFixed(2) + '%;top:13px;'
      + 'transform:translateX(-50%);padding:0 4px;border-radius:3px;'
      + 'background:rgba(10,20,30,.85);color:#bfe9ff;font-size:var(--fs-nano);font-weight:700;'
      + 'white-space:nowrap;">' + _rd.num + _rd.unit + '</b>';
    /* 一条实底线 + 挂在它上面的刻度 —— 这样才像"尺"，而不是一排飘着的小短线 */
    el.innerHTML = '<div style="position:absolute;inset:0;">'
      + _rmk
      + ticks
      + cur + '</div>';
    return el;
  };

  /* 右下角读数（老板第 3 条「相机的高度示意放在右下角」） */
  /* 小地图底行 / 任何"一行读数"用：入参是**球心距**与**离地**（都已有出口），
     地形高由两者反推（距球心−R−离地），不再单独采样一次地形。 */
  ui._altMiniLine = function (range, agl) {
    var M = GAME.map3d || {};
    var R = +M.R;
    if (!isFinite(R) || R <= 0) R = 300;
    var rr = +range, a = +agl;
    if (!isFinite(rr) || rr <= 0) rr = R + (isFinite(a) ? Math.max(0, a) : 0);
    var gh = Math.max(0, rr - R - (isFinite(a) ? Math.max(0, a) : 0));
    var A = GAME.atmo;
    if (A && A.altReadout) return A.altReadout(rr, R, gh).text;
    return '离地 ' + Math.round(Math.max(0, a || 0)) + ' m';
  };

  ui.renderAltHud = function (agl) {
    /* v158.86（老板「打开其他界面的时候，这东西仍然存在……什么场景应该出现哪些内容
       没有很好区分开」）：地图专属 HUD 只在 map 页画。这里**入口直接 return** ——
       因为下面会用 `style.cssText = ...` 整体重写样式，会把 display:none 冲掉，
       所以"在 setView 里隐藏"必须配这一道，否则等于没做。 */
    if (ui.view !== 'map') {
      var _g0 = document.getElementById('alt-hud');
      if (_g0) _g0.style.display = 'none';
      return null;
    }
    var root = (ui.layerRoot && ui.layerRoot()) || null;
    if (!root || !root.appendChild) return null;
    var el = document.getElementById('alt-hud');
    if (!el) {
      el = document.createElement('div');
      el.id = 'alt-hud';
      root.appendChild(el);
    }
    var r = ui._mapRect();
    if (!r || agl == null || !isFinite(agl) || (ui.modalVisible && ui.modalVisible())) {
      el.style.display = 'none'; el._sig = '';
      return el;
    }
    var mx = ui._altScaleOf(agl);
    var pct = ui._altPctOf(agl);
    var _rd2 = ui._altReadOf(agl);
    el.style.cssText = 'position:absolute;pointer-events:none;display:flex;align-items:flex-end;gap:6px;'
      + 'left:' + (r.x + r.w - 116) + 'px;top:' + (r.y + r.h - 92) + 'px;'
      + 'width:104px;height:80px;z-index:1900;justify-content:flex-end;';
    /* sig 必须含**显示数字**：太空段 pct 的分辨率是 1/200，一格 ≈ 100m，
       只用 pct 会出现"数字停在 625 而真实 644"（实测右下角比仪表少 19m）。 */
    var sig = Math.round(pct * 200) + ':' + mx + ':' + _rd2.mode + ':' + _rd2.num;
    if (el._sig === sig) return el;
    el._sig = sig;
    /* 竖直标尺：底 0、顶满量程；当前值用亮块标出来 */
    el.innerHTML =
      '<div style="position:relative;width:6px;height:74px;border-radius:3px;'
      + 'background:linear-gradient(to top,rgba(60,120,170,.75),rgba(120,200,255,.25));">'
      + '<i style="position:absolute;left:-3px;width:12px;height:2px;background:#7fe3ff;'
      + 'bottom:' + (pct * 100).toFixed(1) + '%;box-shadow:0 0 6px rgba(90,210,255,.9);"></i>'
      + '</div>'
      + '<div style="text-align:right;text-shadow:0 1px 3px rgba(0,0,0,.9);">'
      + '<div style="font-size:var(--fs-micro);color:rgba(170,215,250,.85);line-height:1.1;">'
      + (_rd2.inAtm ? '离地高度' : '距球心') + '</div>'
      + '<div style="font-size:var(--fs-h1);font-weight:800;color:#cfeeff;line-height:1.05;'
      + 'font-variant-numeric:tabular-nums;">' + _rd2.num
      + '<span style="font-size:var(--fs-cap);"> ' + _rd2.unit + '</span></div>'
      + '<div style="font-size:var(--fs-nano);color:rgba(150,195,230,.7);">量程 ' + (_rd2.inAtm ? ui._fmtLen(ui._altSeg(0).top) : ui._fmtLen(ui._altSeg(1e9).grav)) + '</div>'
      + '</div>';
    return el;
  };

  /* ============================================================
   * v158.43（诉求1·高空空天飞机飞行）：飞行 HUD —— 只有高空有速度时显示
   * 一行速度 + 键位（占屏最小；静止即隐）。由 map3d 渲染循环按 sig 去重驱动
   * （速度取整变化才写一次 DOM）。诉求 5「必要时对操作方式加以说明」。
   * ============================================================ */
  /* v158.53（老板点名「星球方位指示」）：HUD 从一行速度升级为**常驻参照仪表**。
     nav 由 map3d 的 M._flyNavState() 单一出口提供（-bearing=星球在左、
     elev=星球在机体上/下方），这里只做呈现，绝不另算一套方位。
     罗盘里 ▲=机头（恒朝上，因为画面跟着机头转）、●=星球实时方位。 */
  /* ============================================================
   * v158.62（老板「在地面界面上顶面设置一行标尺，做一个游标，在标尺正中为
   *   当前视野朝向，游标显示飞行器现在位置，当飞行器位置不在当前朝向时，
   *   位于标尺左右端（根据朝向，游标最大位移不超出标尺），如果在当前朝向，
   *   根据方向，实时调整位置」）
   * ------------------------------------------------------------
   * 一条顶部罗盘标尺：
   *   · 正中竖线 = **当前视野朝向**（游标正中即"正对着它"）；
   *   · 游标横向位置 = 飞行器方位与视野的有符号角差 / 半视角，clamp 在标尺内；
   *   · 超出视野（|rel| > 半视角）时**贴端**并显示 ◀/▶ 提示在左/右；
   *   · 正上/正下方（投影退化）时游标归中并标注"正下方/正上方"。
   * 去重：sig 取整到 1°，distance 取整到 1m —— 否则每帧 innerHTML 会吃掉 rAF。
   * ============================================================ */
  ui.renderCompass = function (st) {
    var root = (ui.layerRoot && ui.layerRoot()) || null;
    if (!root || !root.appendChild) return null;
    var el = document.getElementById('ship-compass');
    /* ============================================================
     * v160.0（老板第 4 条：「现在顶部有两条标轴，我并不知道您是怎么了」）
     * ------------------------------------------------------------
     * 顶部原来**同时**有 `alt-ruler`（高度刻度，y=49/h=22）与 `ship-compass`
     *   （视野罗盘，y=38/h=30）—— 两者在 49~60 这段**物理重叠**，看起来就是
     *   两条标轴糊在一起。
     * 现在按场景分工，顶部永远只有一条：
     *   · 飞行中 → 罗盘（此刻要的是"球在哪、往哪飞"）；
     *   · 其余　 → 高度刻度（此刻要的是"我在多高"）。
     * 高度信息在飞行态仍可见：飞行仪表里就写着"离地/距球心"。
     * ============================================================ */
    var _fly4 = !!(GAME.map3d && GAME.map3d._onShipNow && GAME.map3d._onShipNow()
      && !GAME.map3d._surf);
    if (!_fly4) { el.style.display = 'none'; el._sig = ''; return el; }
    if (!el) {
      el = document.createElement('div');
      el.id = 'ship-compass';
      /* 顶部一行：宽度 520px、居中；顶部工具条在 0~30px，所以下移到 34px */
      /* 顶部第二行：工具条占 0~30px，标尺压到 38px 并加高到 30px ——
         首版 top:34/高 26 紧贴工具条，看着像工具条的一部分（实机图对照）。 */
      el.style.cssText = 'position:absolute;left:50%;top:38px;transform:translateX(-50%);'
        + 'width:560px;height:30px;z-index:1903;pointer-events:none;display:none;'
        + 'background:rgba(10,16,24,.86);border:1px solid rgba(90,160,220,.55);'
        + 'border-radius:15px;box-shadow:0 6px 18px rgba(0,0,0,.5);overflow:hidden;';
      root.appendChild(el);
    }
    if (!st || (ui.modalVisible && ui.modalVisible())) {
      el.style.display = 'none';
      return el;
    }
    var half = (st.half && st.half > 5) ? st.half : 33;
    var rel = isFinite(st.rel) ? st.rel : 0;
    var k = Math.max(-1, Math.min(1, rel / half));
    /* 4%~96%：留出圆角与边框，游标不越界 */
    var pct = 50 + k * 46;
    var outOfView = Math.abs(rel) > half;
    var sig = [Math.round(pct * 2), outOfView ? (rel > 0 ? 'R' : 'L') : '-',
      Math.round(st.dist || 0), st.degenerate ? 'D' : '-',
      st.phase || '', st.onShip ? 1 : 0].join('|');
    if (sig === el._sig) return el;
    el._sig = sig;
    var tick = '<div style="position:absolute;left:0;right:0;bottom:0;height:1px;'
      + 'background:rgba(90,160,220,.5);"></div>';
    for (var t = -half; t <= half; t += half / 4) {
      var tp = 50 + (t / half) * 46;
      var big = Math.abs(t) < 0.01;
      tick += '<div style="position:absolute;left:' + tp.toFixed(2) + '%;bottom:1px;'
        + 'width:1px;height:' + (big ? 16 : 9) + 'px;'
        + 'background:' + (big ? 'rgba(143,216,255,.95)' : 'rgba(143,216,255,.42)') + ';"></div>';
    }
    /* 中央"正前方"标记 */
    tick += '<div style="position:absolute;left:50%;top:2px;transform:translateX(-50%);'
      + 'color:rgba(143,216,255,.62);font-size:var(--fs-micro);line-height:11px;font-weight:700;">视野</div>';
    var markColor = st.onShip ? '#8dffb0' : '#ffd479';
    var mark = '<div style="position:absolute;left:' + pct.toFixed(2) + '%;top:13px;'
      + 'transform:translateX(-50%);width:0;height:0;'
      + 'border-left:7px solid transparent;border-right:7px solid transparent;'
      + 'border-top:11px solid ' + markColor + ';'
      + 'filter:drop-shadow(0 0 3px rgba(0,0,0,.8));'
      + (outOfView ? 'opacity:.95;' : '') + '"></div>';
    var label = '🚀 ' + (st.dist >= 1000 ? (st.dist / 1000).toFixed(1) + 'km'
      : Math.round(st.dist) + 'm');
    if (st.degenerate) label += ' · 正' + (st.elev > 0 ? '上方' : '下方');
    else if (outOfView) label += rel > 0 ? ' · 右侧' : ' · 左侧';
    var tag = '<div style="position:absolute;right:8px;top:4px;font-size:var(--fs-cap);'
      + 'font-weight:700;color:' + markColor + ';opacity:.92;">'
      + U.escape(label) + '</div>';
    el.innerHTML = tick + mark + tag;
    el.style.display = 'block';
    return el;
  };

  /* ============================================================
   * v158.63（老板「近地面时界面左上角提示『按 R 键进入着陆程序』」
   *   「左键长按为飞行器指引飞行方向」）
   * ------------------------------------------------------------
   * 两条**临时提示**，都不是常驻面板：
   *   · renderLandHint(on)：低空巡航时左上角一行，告诉你"现在可以落"；
   *   · renderGuideHint(on)：长按左键指引航向时底部一行，说明"松手确认"。
   * 都挂在 layerRoot、pointer-events:none，sig 去重由调用方做（跨帧不重写 DOM）。
   * ============================================================ */
  ui.renderLandHint = function (on) {
    var root = (ui.layerRoot && ui.layerRoot()) || null;
    if (!root || !root.appendChild) return null;
    var el = document.getElementById('fly-land-hint');
    if (!el) {
      el = document.createElement('div');
      el.id = 'fly-land-hint';
      /* 左上角：顶部工具条 0~30、其下 30~44px 是「相机离地 xx m（海拔）」读数条。
         v158.72：小地图占了 76~268，提示下移到它**下面**（原来在 68，会叠）。 */
      el.style.cssText = 'position:absolute;left:18px;top:276px;'
        + 'z-index:1902;pointer-events:none;display:none;white-space:nowrap;'
        + 'background:rgba(12,18,26,.86);color:#ffd479;'
        + 'border:1px solid rgba(255,196,80,.6);border-radius:8px;'
        + 'padding:6px 12px;font-size:var(--fs-lead);font-weight:700;'
        + 'box-shadow:0 6px 18px rgba(0,0,0,.45);';
      root.appendChild(el);
    }
    if (!on || (ui.modalVisible && ui.modalVisible())) { el.style.display = 'none'; el._on = 0; return el; }
    if (el._on === 1) return el;
    el._on = 1;
    el.innerHTML = '🛬 离地已进入着陆高度 · 按 <b style="color:#fff0c8;">R</b> 键进入着陆程序';
    el.style.display = 'block';
    return el;
  };

  /* ============================================================
   * v158.72（老板「坡度太陡人物走不上去时弹出提示」）
   * ------------------------------------------------------------
   * 40° 的陡坡本来就走不上去（SLOPE_LIMIT + 反向滑落），但玩家只看到
   *   "按着 W 不动"，会以为键坏了。这里给一条明确的一句话。
   * 位置：底部 168px —— 走近提示在 120px、键位条在 88px，再往上让开。
   * 由 map3d 的 1.4s 残影窗口驱动（松手后还留一会儿），sig 去重不重写 DOM。
   * ============================================================ */
  ui.renderSlopeHint = function (on) {
    var root = (ui.layerRoot && ui.layerRoot()) || null;
    if (!root || !root.appendChild) return null;
    var el = document.getElementById('slope-hint');
    if (!el) {
      el = document.createElement('div');
      el.id = 'slope-hint';
      el.style.cssText = 'position:absolute;left:50%;bottom:168px;transform:translateX(-50%);'
        + 'z-index:1902;pointer-events:none;display:none;white-space:nowrap;'
        + 'background:rgba(30,16,12,.9);color:#ffb08a;'
        + 'border:1px solid rgba(255,140,90,.6);border-radius:8px;'
        + 'padding:6px 12px;font-size:var(--fs-lead);font-weight:700;'
        + 'box-shadow:0 6px 18px rgba(0,0,0,.45);';
      root.appendChild(el);
    }
    if (!on || (ui.modalVisible && ui.modalVisible())) {
      el.style.display = 'none';
      el._on = 0;
      return el;
    }
    if (el._on === 1) return el;
    el._on = 1;
    el.innerHTML = '⛰ 坡度太陡 · 走不上去（找缓一点的路，或按 F 上飞行器）';
    el.style.display = 'block';
    return el;
  };

  /* ============================================================
   * v158.72（老板「梳理并设置地图缩略图和仪表盘（建议放左上角）」）
   * ------------------------------------------------------------
   * 三种模式共用一张底盘，只换"画什么"（数据由 js/minimap.js 算好）：
   *   · 圆盘 + 三道刻度环（1/3、2/3、满量程）；
   *   · 地图**随朝向旋转**：上方 = 你的前方（老板要"位置关系"，不是罗盘刻度）；
   *   · 中心 = 自己（chevron），周围 = 重要地点（图标分类见 minimap.ICONS）；
   *   · 底部一行读数 = 仪表盘（速度 / 离地 / 球心距）。
   * 性能：sig 取 5°/5m 粒度 + 80ms 节流，飞行时不会每帧重写 innerHTML。
   * ============================================================ */
  ui.renderMinimap = function (data) {
    var root = (ui.layerRoot && ui.layerRoot()) || null;
    if (!root || !root.appendChild) return null;
    var el = document.getElementById('map-minimap');
    if (!el) {
      el = document.createElement('div');
      el.id = 'map-minimap';
      root.appendChild(el);
    }
    /* ============================================================
     * v158.75（老板第 1/2 条）
     * ------------------------------------------------------------
     * ① 贴边：小地图的**左边与上边**贴住画布区的左/上边界（原来是 left:18/top:76
     *    的浮块，四周都留白，像贴纸）。贴边后只保留右下角圆角。
     * ② 三级轮转（M 键）：0 无图 / 1 小地图（贴角 168）/ 2 大地图（居中 512）。
     *    同一份数据、同一个 SVG（viewBox 固定 168），只是容器尺寸不同。
     * ============================================================ */
    var _lv = (ui.mapLevel ? ui.mapLevel() : 1) | 0;   /* v158.75：唯一读数出口 */
    var _big = _lv >= 2;
    var _S = _big ? 512 : 204;   /* v160.2：168 → 204（矢量放大，仍清晰；老板「没看到改善」）*/
    var _r = ui._mapRect ? ui._mapRect() : null;
    if (!data || _lv <= 0 || (ui.modalVisible && ui.modalVisible())) {
      el.style.display = 'none';
      el._sig = '';
      return el;
    }
    el.style.cssText = 'position:absolute;z-index:' + (_big ? 1904 : 1902) + ';pointer-events:none;'
      + 'display:block;width:' + _S + 'px;height:' + _S + 'px;box-sizing:content-box;'
      + (_big
        ? ('left:' + ((_r ? _r.x + _r.w / 2 : 640) - _S / 2) + 'px;'
          + 'top:' + ((_r ? _r.y + _r.h / 2 : 400) - _S / 2) + 'px;')
        : ('left:' + (_r ? _r.x : 10) + 'px;top:' + (_r ? _r.y : 52) + 'px;'));
    var R = 74, C = 84;                       /* 半径 / 圆心（含 padding 的画布 168） */
    var mode = data.mode || 'walk';
    var blips = data.blips || [];
    /* ---- 去重签名（5°/5m）---- */
    var sg = [_lv, mode, Math.round((data.heading || 0) / 5),
      Math.round((data.readout && data.readout.spd) || 0)];
    for (var i = 0; i < blips.length; i++) {
      sg.push(blips[i].kind + ':' + Math.round(blips[i].rel / 5) + ':' + Math.round(blips[i].dist / 5));
    }
    /* ⚠️ v158.75：**位置每帧都重算**，不能放在 sig 去重之后 ——
       首次渲染时 .map-wrap 可能还没定尺（侧栏/工具条还在布局），
       一旦 sig 命中就再也不更新，贴边就会差 6~20px（探针实测）。 */
    if (_r) {
      el.style.left = (_big ? (_r.x + _r.w / 2 - _S / 2) : _r.x) + 'px';
      el.style.top = (_big ? (_r.y + _r.h / 2 - _S / 2) : _r.y) + 'px';
    }
    var sig = sg.join('|');
    var now = Date.now();
    if (sig === el._sig && now - (el._t || 0) < 80) return el;
    el._sig = sig; el._t = now;

    var icons = data.icons || {};
    function shapeOf(kind, x, y, sz, col) {
      var ic = icons[kind] || { shape: 'dot', color: '#9fe8ff' };
      var c = col || ic.color;
      if (ic.shape === 'square') {
        return '<rect x="' + (x - sz).toFixed(1) + '" y="' + (y - sz).toFixed(1)
          + '" width="' + (sz * 2).toFixed(1) + '" height="' + (sz * 2).toFixed(1)
          + '" rx="1" fill="' + c + '" stroke="rgba(0,0,0,.55)" stroke-width=".7"/>';
      }
      if (ic.shape === 'triangle') {
        return '<path d="M' + x.toFixed(1) + ' ' + (y - sz * 1.25).toFixed(1)
          + ' L' + (x + sz).toFixed(1) + ' ' + (y + sz).toFixed(1)
          + ' L' + (x - sz).toFixed(1) + ' ' + (y + sz).toFixed(1)
          + ' Z" fill="' + c + '" stroke="rgba(0,0,0,.55)" stroke-width=".7"/>';
      }
      if (ic.shape === 'arrow') {
        /* v160.8：行军箭头（上=前方）；颜色区分于任务点的金三角 */
        return '<path d="M' + x.toFixed(1) + ' ' + (y - sz * 1.3).toFixed(1)
          + ' L' + (x + sz * 0.85).toFixed(1) + ' ' + (y + sz * 0.85).toFixed(1)
          + ' L' + x.toFixed(1) + ' ' + (y + sz * 0.25).toFixed(1)
          + ' L' + (x - sz * 0.85).toFixed(1) + ' ' + (y + sz * 0.85).toFixed(1)
          + ' Z" fill="' + c + '" stroke="rgba(0,0,0,.55)" stroke-width=".7"/>';
      }
      if (ic.shape === 'diamond') {
        return '<path d="M' + x.toFixed(1) + ' ' + (y - sz * 1.2).toFixed(1)
          + ' L' + (x + sz * 1.2).toFixed(1) + ' ' + y.toFixed(1)
          + ' L' + x.toFixed(1) + ' ' + (y + sz * 1.2).toFixed(1)
          + ' L' + (x - sz * 1.2).toFixed(1) + ' ' + y.toFixed(1)
          + ' Z" fill="' + c + '" stroke="rgba(0,0,0,.55)" stroke-width=".7"/>';
      }
      if (ic.shape === 'star') {
        var p = '', rr = sz * 1.5, r2 = sz * 0.66;
        for (var t = 0; t < 10; t++) {
          var a2 = -Math.PI / 2 + t * Math.PI / 5, rr2 = (t % 2) ? r2 : rr;
          p += (t ? ' L' : 'M') + (x + Math.cos(a2) * rr2).toFixed(1) + ' '
            + (y + Math.sin(a2) * rr2).toFixed(1);
        }
        return '<path d="' + p + ' Z" fill="' + c + '" stroke="rgba(0,0,0,.5)" stroke-width=".6"/>';
      }
      return '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + sz.toFixed(1)
        + '" fill="' + c + '" stroke="rgba(0,0,0,.55)" stroke-width=".7"/>';
    }

    var svg = '<svg width="' + _S + '" height="' + _S + '" viewBox="0 0 168 168" '
      + 'style="display:block;">';
    /* ============================================================
     * v160.2（老板第 5 条「左上角的地图实现没看到有什么改善」+ 遗留 7.1
     *   「以飞行器为中心的球形示意 + 经纬线 + 星系方向点」）
     * ------------------------------------------------------------
     * 旧版是"两个同心圆 + 一个十字"—— 读起来是罗盘，不是球；
     *   玩家看不出"我在这颗球的哪个位置、旁边有什么"。
     * 现在三件事让它变成**球面示意**（等距方位投影，2D 表现球面最可读的一种）：
     *   ① 径向明暗：中心受光、边缘压暗 + 一圈外缘高光 → 读成"球"而不是"圆盘"；
     *   ② 经纬网：3 条纬线（同心圆）+ 6 条经线（随朝向旋转，上=前方）；
     *   ③ 前方视野扇区（±26°）：一眼知道"我朝哪、什么在我视野里"。
     * 距离环上标米数（量程 / 2/3 / 1/3），不然"点在外圈"没有尺度感。
     * ============================================================ */
    /* ⚠️ 地图的口径是「上 = 前方」——`rel` 在数据层已经把目标转到相对前方，
       所以经纬网/扇区**不随 heading 旋转**（首版多转了一次，扇区歪到左上）。
       heading 只在"前"字标记上有意义，这里固定朝上。 */
    var _hd = 0;
    svg += '<defs>'
      + '<radialGradient id="mmBall" cx="46%" cy="38%" r="66%">'
      + '<stop offset="0%" stop-color="rgba(52,88,124,.96)"/>'
      + '<stop offset="58%" stop-color="rgba(20,36,54,.96)"/>'
      + '<stop offset="100%" stop-color="rgba(7,11,17,.98)"/>'
      + '</radialGradient>'
      + '<linearGradient id="mmRim" x1="0" y1="0" x2="0" y2="1">'
      + '<stop offset="0%" stop-color="rgba(150,215,255,.75)"/>'
      + '<stop offset="55%" stop-color="rgba(90,160,220,.22)"/>'
      + '<stop offset="100%" stop-color="rgba(150,215,255,.55)"/>'
      + '</linearGradient>'
      + '</defs>';
    /* ① 球体 */
    svg += '<circle cx="84" cy="84" r="' + R + '" fill="url(#mmBall)"/>';
    /* ② 经纬网 */
    var _lat = [0.34, 0.67];
    for (var _li = 0; _li < _lat.length; _li++) {
      svg += '<circle cx="84" cy="84" r="' + (R * _lat[_li]).toFixed(1)
        + '" fill="none" stroke="rgba(120,185,235,.16)" stroke-width=".8"/>';
    }
    for (var _mi = 0; _mi < 6; _mi++) {
      /* 经线：从中心辐射到球缘，随 heading 旋转（上=前方） */
      var _ma = _hd + _mi * Math.PI / 3;
      var _mx = 84 + Math.sin(_ma) * R, _my = 84 - Math.cos(_ma) * R;
      svg += '<line x1="84" y1="84" x2="' + _mx.toFixed(1) + '" y2="' + _my.toFixed(1)
        + '" stroke="rgba(120,185,235,.13)" stroke-width=".8"/>';
    }
    /* ③ 前方视野扇区（±26°） */
    var _fw0 = -_hd - 26 * Math.PI / 180, _fw1 = -_hd + 26 * Math.PI / 180;
    svg += '<path d="M84 84 L' + (84 + Math.sin(_hd - 0.4538) * R).toFixed(1)
      + ' ' + (84 - Math.cos(_hd - 0.4538) * R).toFixed(1)
      + ' A' + R + ' ' + R + ' 0 0 1 ' + (84 + Math.sin(_hd + 0.4538) * R).toFixed(1)
      + ' ' + (84 - Math.cos(_hd + 0.4538) * R).toFixed(1) + ' Z" '
      + 'fill="rgba(127,227,255,.10)" stroke="none"/>';
    /* 外缘高光（"球"的最后一道暗示） */
    svg += '<circle cx="84" cy="84" r="' + R + '" fill="none" stroke="url(#mmRim)" stroke-width="1.6"/>';
    svg += '<ellipse cx="70" cy="46" rx="26" ry="15" fill="rgba(255,255,255,.05)"/>';
    /* 顶部"前"标记 */
    svg += '<text x="84" y="15" text-anchor="middle" font-size="9" fill="rgba(143,216,255,.8)" '
      + 'font-weight="700">前</text>';
    /* 距离环标注退役（2026-12-05 老板：只留圆盘，不要读数）。
       环仍在，但不再写"量程 2/3 / 满量程"数字。 */

    if (mode === 'space') {
      /* 太空：星球盘（大小随高度收缩）+ 中心飞船 */
      var pl = data.planet || { range: 0 };
      var kR = Math.max(10, Math.min(R * 0.72, R * (300 / Math.max(320, pl.range || 320)) * 1.6));
      svg += '<circle cx="84" cy="84" r="' + kR.toFixed(1) + '" fill="rgba(60,130,190,.30)" '
        + 'stroke="#7fc4ff" stroke-width="1.2"/>';
      svg += '<circle cx="84" cy="84" r="' + kR.toFixed(1) + '" fill="none" '
        + 'stroke="rgba(170,225,255,.35)" stroke-dasharray="3 4"/>';
      /* 高度条：飞船在中心上方，示意"离地多高" */
      svg += '<line x1="84" y1="' + (84 - kR).toFixed(1) + '" x2="84" y2="62" '
        + 'stroke="rgba(143,227,255,.55)" stroke-dasharray="2 3"/>';
      /* ============================================================
       * v158.74（第 8 条）：太空小地图 = **恒星系图**
       * 太阳贴边、邻居星球按方位角摆、半径按角度归一化（远=小）。
       * 全部数据来自 data.system（minimap 层算好），这里只画。
       * ============================================================ */
      if (data.system && data.system.bodies && data.system.bodies.length) {
        var _maxD = Math.max(1, data.system.maxDist || 1);
        for (var _bi = 0; _bi < data.system.bodies.length; _bi++) {
          var _bd = data.system.bodies[_bi];
          var _ar2 = (_bd.rel || 0) * Math.PI / 180;
          if (_bd.sun) {
            /* 太阳固定在**边框**上（它不可抵达，用距离比例会挤在中心） */
            var _sx = 84 + Math.sin(_ar2) * (R - 6), _sy = 84 - Math.cos(_ar2) * (R - 6);
            svg += '<circle cx="' + _sx.toFixed(1) + '" cy="' + _sy.toFixed(1) + '" r="5.5" '
              + 'fill="#ffd479" stroke="rgba(255,180,60,.8)" stroke-width="1.2"/>';
            svg += '<text x="' + _sx.toFixed(1) + '" y="' + (_sy + 12).toFixed(1)
              + '" text-anchor="middle" font-size="8" fill="#ffd479">☀</text>';
            continue;
          }
          var _kd = Math.max(0.12, Math.min(0.94, Math.log(1 + _bd.dist / 600) / Math.log(1 + _maxD / 600)));
          var _rr2 = _kd * (R - 8);
          var _px2 = 84 + Math.sin(_ar2) * _rr2, _py2 = 84 - Math.cos(_ar2) * _rr2;
          var _pr2 = Math.max(2.2, Math.min(5.2, (_bd.ang || 0.03) * 90));
          svg += '<circle cx="' + _px2.toFixed(1) + '" cy="' + _py2.toFixed(1) + '" r="' + _pr2.toFixed(1)
            + '" fill="rgba(127,196,255,.85)" stroke="rgba(0,0,0,.5)" stroke-width=".6"/>';
        }
      }
      svg += shapeOf('self', 84, 58, 4.4, '#ffe9a8');
    } else {
      /* 地面：blips 按 rel 摆（上=前），超出量程的贴边并画成小三角 */
      var _lUsed = [];   /* 已占用的标签矩形（viewBox 168 坐标）—— 贪婪避让 */
      for (var b = 0; b < blips.length; b++) {
        var bp = blips[b];
        var kk = (GAME.minimap && GAME.minimap.radialFrac)
          ? GAME.minimap.radialFrac(bp.dist, data.range || 140)
          : Math.max(0, Math.min(1, bp.dist / (data.range || 140)));
        /* v158.72：贴身目标至少离圆心 8px，否则被中心 chevron 整个盖住
           （实机 v15872-C：飞船停在 14m，图上一点都看不见）。 */
        var rad = Math.max(8, kk * R * 0.92);
        var ar = (bp.rel || 0) * Math.PI / 180;
        var bx = 84 + Math.sin(ar) * rad, by = 84 - Math.cos(ar) * rad;
        var edge = kk > 0.985;
        svg += shapeOf(bp.kind, bx, by, edge ? 2.2 : 3.2);
        /* 2026-12-06（老板「直接显示上边每个点是什么」）：点旁直接标名称/类型。
           城用城名，村社/营地/奇观/资源/任务等用 ICONS 的 label；合并簇带 ×N。
           贴边（超出量程）的点补距离，避免误以为"走到边上就有东西"。
           小字 + 黑描边 + 贪婪避让，压在暗盘上仍可读。 */
        var _lb = bp.label || (icons[bp.kind] && icons[bp.kind].label) || '';
        var _PT = { forest: '林场', farm: '农场', quarry: '采石场', mine: '矿场', oil: '油井', fishery: '渔场' };
        if (bp.kind === 'plant' && _PT[_lb]) _lb = _PT[_lb];
        if (bp.count > 1) _lb = (_lb || '') + ' ×' + bp.count;
        if (edge) _lb += ' ' + Math.round(bp.dist) + 'm';
        if (_lb) {
          if (_lb.length > 11) _lb = _lb.slice(0, 11);
          var _lw = Math.min(52, _lb.length * 3.3 + 2), _lh = 5.6;
          var _cands = [
            [bx + 4.6, by - 3.4, 'start'], [bx + 4.6, by + 6.0, 'start'],
            [bx - 4.6, by - 3.4, 'end'], [bx - 4.6, by + 6.0, 'end'],
            [bx + 4.6, by - 9.5, 'start'], [bx + 4.6, by + 12.0, 'start'],
            [bx - 4.6, by - 9.5, 'end'], [bx - 4.6, by + 12.0, 'end']
          ];
          var _pick = null;
          for (var _ci2 = 0; _ci2 < _cands.length; _ci2++) {
            var _c = _cands[_ci2];
            var _x0 = (_c[2] === 'start') ? _c[0] : _c[0] - _lw;
            var _y0 = _c[1] - 5.0;
            var _x1 = _x0 + _lw, _y1 = _y0 + _lh;
            if (_x0 < 2 || _x1 > 166 || _y0 < 2 || _y1 > 166) continue;
            var _hit = false;
            for (var _ui = 0; _ui < _lUsed.length; _ui++) {
              var _u = _lUsed[_ui];
              if (_x0 < _u[2] && _x1 > _u[0] && _y0 < _u[3] && _y1 > _u[1]) { _hit = true; break; }
            }
            if (!_hit) { _pick = { x: _c[0], y: _c[1], a: _c[2], x0: _x0, y0: _y0, x1: _x1, y1: _y1 }; break; }
          }
          if (_pick) {
            _lUsed.push([_pick.x0, _pick.y0, _pick.x1, _pick.y1]);
            svg += '<text x="' + _pick.x.toFixed(1) + '" y="' + _pick.y.toFixed(1)
              + '" text-anchor="' + _pick.a + '" font-size="6.2" font-weight="700" fill="#eaf6ff" '
              + 'stroke="rgba(0,0,0,.8)" stroke-width="1.7" stroke-linejoin="round" paint-order="stroke">'
              + U.escape(_lb) + '</text>';
          }
        }
      }
      /* 中心：自己（chevron 朝上=前方） */
      svg += '<path d="M84 76 L89 88 L84 84.6 L79 88 Z" fill="#ffe9a8" '
        + 'stroke="rgba(0,0,0,.6)" stroke-width=".7"/>';
    }
    svg += '</svg>';

    /* 2026-12-05（老板）：去掉速度/距离读数与外框 —— 只留圆盘。
       readout 数据仍由 minimap 层算好（飞行 HUD 等其它地方可能用），这里只不渲染。 */
    el.innerHTML = svg;
    el.style.display = 'block';
    return el;
  };

  ui.renderGuideHint = function (on) {    var root = (ui.layerRoot && ui.layerRoot()) || null;
    if (!root || !root.appendChild) return null;
    var el = document.getElementById('fly-guide-hint');
    if (!el) {
      el = document.createElement('div');
      el.id = 'fly-guide-hint';
      /* 底部 130px：避开常驻键位条（bottom 88 + 高度 ≈ 34）—— 实机图 v15863-C 被抓到叠字 */
      el.style.cssText = 'position:absolute;left:50%;bottom:130px;transform:translateX(-50%);'
        + 'z-index:1902;pointer-events:none;display:none;white-space:nowrap;'
        + 'background:rgba(12,18,26,.88);color:#8dffb0;'
        + 'border:1px solid rgba(90,220,160,.55);border-radius:8px;'
        + 'padding:6px 12px;font-size:var(--fs-lead);font-weight:700;'
        + 'box-shadow:0 6px 18px rgba(0,0,0,.45);';
      root.appendChild(el);
    }
    if (!on || (ui.modalVisible && ui.modalVisible())) { el.style.display = 'none'; el._on = 0; return el; }
    if (el._on === 1) return el;
    el._on = 1;
    el.innerHTML = '🧭 指引航向 · 移动鼠标选方向 · 松手确认';
    el.style.display = 'block';
    return el;
  };

  /* ============================================================
   * v158.68（老板第 7 条「在屏幕边缘提示星球目前位置，一个游移的图标」）
   * ------------------------------------------------------------
   * 太空区专用：把罗盘算出来的 rel（水平 ±180°）/ elev（垂直 ±90°）
   * 压到一个椭圆边框上 —— 星球的方位指向屏幕哪一边，图标就贴在那一侧。
   * 归一化用 max(|nx|,|ny|)：于是图标永远落在**边框**上（不是中间乱飘），
   * 只有方位变化时沿着边框游移，这才是"边缘指示"。
   * ⚠️ 退化（星球在正上/正下方）时 rel 无意义，固定摆到顶部/底部。
   * ============================================================ */
  ui.renderPlanetMark = function (st) {
    var root = (ui.layerRoot && ui.layerRoot()) || null;
    if (!root || !root.appendChild) return null;
    var el = document.getElementById('planet-mark');
    if (!el) {
      el = document.createElement('div');
      el.id = 'planet-mark';
      el.style.cssText = 'position:absolute;z-index:1901;pointer-events:none;display:none;'
        + 'transform:translate(-50%,-50%);font-size:var(--fs-sub);font-weight:800;color:#9fe8ff;'
        + 'text-shadow:0 0 8px rgba(30,120,180,.95);white-space:nowrap;'
        + 'background:rgba(10,18,28,.62);border:1px solid rgba(90,170,230,.5);'
        + 'border-radius:12px;padding:3px 9px;';
      root.appendChild(el);
    }
    if (!st || (ui.modalVisible && ui.modalVisible())) {
      el.style.display = 'none';
      return el;
    }
    var nx = st.degenerate ? 0 : (st.rel / 90);
    var ny = -(st.elev / 60);
    if (!isFinite(nx)) nx = 0;
    if (!isFinite(ny)) ny = 0;
    nx = Math.max(-1, Math.min(1, nx));
    ny = Math.max(-1, Math.min(1, ny));
    var m = Math.max(Math.abs(nx), Math.abs(ny));
    if (m > 1e-6) { nx /= m; ny /= m; }
    el.style.left = (50 + nx * 45).toFixed(1) + '%';
    el.style.top = (50 + ny * 40).toFixed(1) + '%';
    /* v158.68：距离用**球心距**（那是"星球有多远"），不是相机到机体的距离；
       高度角单列（太空里"星球在前方 37° 下方"比"正前"信息量大得多）。 */
    var lab = (st.range != null && isFinite(st.range)) ? (Math.round(st.range) + 'm') : '';
    var dirTxt = st.degenerate
      ? (st.elev > 0 ? '正上方' : '正下方')
      : (Math.abs(st.rel) < 3 ? '正前' : (st.rel > 0 ? '右 ' + Math.round(st.rel) + '°' : '左 ' + Math.round(-st.rel) + '°'));
    var elevTxt = st.degenerate ? '' : (' · ' + (st.elev >= 0 ? '上方 ' : '下方 ') + Math.round(Math.abs(st.elev)) + '°');
    el.innerHTML = '<span style="display:inline-block;width:9px;height:9px;border-radius:50%;'
      + 'background:#5fd8ff;box-shadow:0 0 10px #2fa8e0;margin-right:5px;'
      + 'vertical-align:middle;"></span>🌍 ' + U.escape(dirTxt) + U.escape(elevTxt)
      + (lab ? ' · ' + U.escape(lab) : '');
    el.style.display = 'block';
    return el;
  };

  ui.renderFlyHud = function (v, nav) {
    /* v158.86（老板「打开其他界面的时候，这东西仍然存在……什么场景应该出现哪些内容
       没有很好区分开」）：地图专属 HUD 只在 map 页画。这里**入口直接 return** ——
       因为下面会用 `style.cssText = ...` 整体重写样式，会把 display:none 冲掉，
       所以"在 setView 里隐藏"必须配这一道，否则等于没做。 */
    if (ui.view !== 'map') {
      var _g0 = document.getElementById('fly-hud');
      if (_g0) _g0.style.display = 'none';
      return null;
    }
    var root = (ui.layerRoot && ui.layerRoot()) || null;
    if (!root || !root.appendChild) return null;
    var el = document.getElementById('fly-hud');
    if (!el) {
      el = document.createElement('div');
      el.id = 'fly-hud';
      /* v158.53：HUD 从底部居中移到右侧中部 —— 多行罗盘会盖住第三人称
         战舰（实机图 v15853-A 抓出：青色三角被 HUD 压在下缘）。右侧空白
         不挡中央机体，也不与顶部工具条/底部状态条冲突。 */
      el.style.cssText = 'position:absolute;right:24px;top:50%;transform:translateY(-50%);'
        + 'z-index:1902;pointer-events:none;display:none;white-space:nowrap;'
        + 'background:rgba(12,18,26,.86);color:#8fd8ff;'
        + 'border:1px solid rgba(90,160,220,.45);border-radius:8px;'
        + 'padding:6px 12px;font-size:var(--fs-lead);font-weight:700;box-shadow:0 6px 18px rgba(0,0,0,.45);';
      root.appendChild(el);
    }
    if (v == null || (ui.modalVisible && ui.modalVisible())) {
      el.style.display = 'none';
      return el;
    }
    var _sp = Math.round(Math.abs(v));
    var _navHtml = '';
    if (nav) {
      /* 极点退化时 bearing 被数据源归 0（front/side 同时趋 0 无意义），
         罗盘不能照 0° 画在正上方——那会与"正下方"文案矛盾（实机图抓出）。
         正下方 → 180°（罗盘下缘），正上方 → 0°（罗盘上缘）。 */
      var _poleDown = nav.dir8 === '正下方', _poleUp = nav.dir8 === '正上方';
      var _a = (_poleDown ? 180 : nav.bearing) * Math.PI / 180;
      var _cx = 28 + Math.sin(_a) * 19, _cy = 28 - Math.cos(_a) * 19;
      /* 正上/正下方已由 dir8 直说，不再叠 ↑/↓（否则"正下方 ↓"重复） */
      var _um = (_poleUp || _poleDown) ? ''
        : (nav.elev > 20 ? ' ↑' : (nav.elev < -20 ? ' ↓' : ''));
      _navHtml = '<div style="display:flex;align-items:center;gap:10px;margin-top:5px;">'
        + '<svg width="52" height="52" viewBox="0 0 56 56" style="flex:none;">'
        + '<circle cx="28" cy="28" r="26" fill="rgba(8,16,24,.85)" '
        + 'stroke="rgba(120,190,240,.5)" stroke-width="1"/>'
        + '<path d="M28 15 L23.5 30 L28 26 L32.5 30 Z" fill="#7fe8ff"/>'
        + '<circle cx="' + _cx.toFixed(1) + '" cy="' + _cy.toFixed(1) + '" r="5" '
        + 'fill="#ffb648" stroke="#fff0c8" stroke-width="1.2"/>'
        + '</svg>'
        /* ============================================================
         * v158.92（老板「这个飞行控制这个弹窗这个示意，又是一个占据用户心智、
         *   占据屏幕的绝佳反例……如果操纵手感好，根本不需要这些垃圾的提示」）
         * ------------------------------------------------------------
         * 原来这里三行：方位/离地/半径、机头夹角/横滚、升降率/姿态角。
         * 六个数字里，玩家驾驶时真正要的只有两个：**朝哪、多高**。
         * 其余四个（半径、机头夹角、横滚角、俯仰角）是调试量 —— 它们不改变
         * 任何操作决策，只占眼睛。全部删除，压成一行。
         * 下沉/爬升也不印：手感对了，玩家自己看得见在掉高度。
         * ============================================================ */
        + '<div style="line-height:1.6;">'
        + '<div style="color:#ffcf7a;">星球 ' + U.escape(nav.dir8 + _um)
        + ' · ' + U.escape(ui._altMiniLine(nav.range, nav.alt)) + '</div>'
        + '</div></div>';
    }
    /* v158.63（规则变更）：起降键从空格改 **R**；登机/下机归 **F**；
       A/D 是**转向**（v158.58 起就不是横滚了，文案一直没跟上）。
       boarded 是新中间态：人在机上、输入冻结，必须按 R 才能升空。 */
    el.innerHTML = '<div><span style="opacity:.9;">空天战舰 · </span>'
      + U.escape(String(_sp)) + ' m/s · ' + (v >= 0 ? '推进' : '倒飞')
      + (nav && nav.phase === 'takeoff' ? ' · <span style="color:#ffd479;">起飞中</span>'
        : (nav && nav.phase === 'landing' ? ' · <span style="color:#ffd479;">降落中</span>'
          : (nav && nav.phase === 'boarded'
            ? ' · <span style="color:#ffd479;">已登机 · 按 R 升空</span>'
            : (nav && nav.phase === 'landed'
              ? ' · <span style="color:#8dffb0;">已着陆 · 按 F 下机</span>' : ''))))
      + '</div>'
      + _navHtml
      /* v158.68：分区（近地/太空）+ 当前速度对应的目标高度 —— 玩家能看懂
         "为什么它在自动升降"（速度决定高度），而不是以为高度坏了。 */
      + (function () {
        var f = (GAME.map3d && GAME.map3d._fly) || {};
        var z = f.zone || 'ground';
        /* v158.92：第一宇宙速度、定高锁、相机档位三行全部删除 ——
           老板「如果操纵手感好，根本不需要这些垃圾的提示。目前这些提示也并没有
           发生任何作用」。它们不改变任何操作决策，只占眼睛和屏幕。
           （速度到顶时 HUD 的数字本身就是证据，不需要再写一句解释。） */
        var _cap = '';
        /* v158.72：定高定速巡航要明说 —— 否则玩家看不出"为什么加速高度不涨了" */
        /* v158.83：定高行同样不能低于禁飞区下限（与"目标高度"同一个口径） */
        var _lkShow = (f.lockAgl || 0);
        if ((f.floor || 0) > 0 && (f.floorOn || f.floorHold) && _lkShow < (f.floor || 0)) _lkShow = f.floor;
        var _lock = '';      /* v158.92：定高锁提示删除（同上） */
        /* v158.92：相机档位/自由态那行也删除 —— C 键按下去有 toast 回执，
           不需要一条常驻说明。HUD 只留"我在哪、多高"。 */
        var _camLine = '';
        if (z === 'space') {
          /* v158.92：太空区那行（含"高度上限 3600m"）删除 —— 常量和分区名
             不改变任何操作决策。只保留"导航中"这种**正在发生**的状态。 */
          return (f.goto
            ? '<div style="margin-top:3px;color:#ffd479;">导航中 ' + Math.round(f.gotoDist || 0) + ' m' + (f.etaSec != null ? ' · 约 ' + (f.etaSec < 60 ? Math.ceil(f.etaSec) + 's' : (f.etaSec / 60).toFixed(1) + 'min') : '') + '</div>'
            : '') + _flLine0();
        }
        function _flLine0() { return ''; }
        /* v158.79：禁飞区要**明说**（红-E4 读数不骗人）——
           被抬升时给"已抬升"，没被抬也常驻一行"禁飞区 ≥ xx m"，
           否则玩家不知道自己为什么压不下去。 */
        var _fl = (f.floor || 0);
        var wa = (f.wantAgl || 0);
        /* v158.83：禁飞区生效时 HUD 的"目标高度"不能小于下限 ——
           否则实机出现「目标高度 34 m」和「禁飞区 最低离地 40 m」并排的矛盾读数
           （玩家会以为系统坏了）。玩家压杆压下来时 floorOn/floorHold 都是 0，
           这时如实显示他自己要的高度，不替他做假。 */
        if (_fl > 0 && (f.floorOn || f.floorHold) && wa < _fl) wa = _fl;
        var _flLine = _fl > 0
          ? '<div style="margin-top:2px;color:' + (f.floorOn ? '#ffd479' : '#9fb0c0') + ';">'
            + '🛡 禁飞区 · 最低离地 ' + Math.round(_fl) + ' m'
            + (f.floorOn ? ' · 已自动抬升' : '') + '</div>' : '';
        /* v158.92：「目标高度 / 坡度」删除 —— 玩家要的是"我现在多高"（上面那行
           已经有离地读数），不是系统心里的目标值。只保留两件**正在发生**的事：
           禁飞区抬升（解释为什么压不下去）、导航中（目的地与剩余距离）。 */
        return (f.goto
          ? '<div style="margin-top:3px;color:#ffd479;">导航中 ' + Math.round(f.gotoDist || 0) + ' m' + (f.etaSec != null ? ' · 约 ' + (f.etaSec < 60 ? Math.ceil(f.etaSec) + 's' : (f.etaSec / 60).toFixed(1) + 'min') : '') + '</div>'
          : '') + _flLine + _camLine + _cap + _lock;
      })()
      /* ============================================================
       * v158.92（老板「这又是一个占据用户心智、占据屏幕的绝佳反例。
       *   我说了控制设置放在哪里，我也没有说过。我有没有说过？说过却没有实现」）
       * ------------------------------------------------------------
       * 说过 —— v158.73 原话：「在设置里给一个按钮+弹窗，进行操纵提醒和设置」。
       * 而且 v158.73 的交付里明写「数据只来自 GAME.KEYMAP，**不手写第二份**」。
       * 我却在这里又手写了一份键位文案（还写错过两轮），既违背"提示只放设置页"，
       * 又造出了 KEYMAP 之外的第二套来源。
       * 现在：HUD 一个字的键位都不印，全部回设置页「操作提醒」弹窗（读 KEYMAP）。
       * ============================================================ */
      ;
    el.style.display = 'block';
    return el;
  };

  /* ============================================================
   * v158.56（老板「鼠标指示飞行的方向」）：飞行准星。
   * 鼠标位置就是"我在指哪"，飞行器朝它转过去；回中死区时准星变暗，
   * 表示"保持当前航向"。挂在 layerRoot（画布坐标系）——
   * clientX/Y 必须经 ui.toCanvasXY 换算，否则 app 缩放时会错位。
   * ============================================================ */
  ui.renderFlyCross = function (clientX, clientY, on) {
    var root = (ui.layerRoot && ui.layerRoot()) || null;
    if (!root || !root.appendChild) return null;
    var el = document.getElementById('fly-cross');
    if (!el) {
      el = document.createElement('div');
      el.id = 'fly-cross';
      el.style.cssText = 'position:absolute;width:24px;height:24px;margin:-12px 0 0 -12px;'
        + 'z-index:1903;pointer-events:none;display:none;transition:opacity .12s;';
      el.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24">'
        + '<circle cx="12" cy="12" r="8" fill="none" stroke="rgba(127,232,255,.78)" stroke-width="1.4"/>'
        + '<circle cx="12" cy="12" r="2" fill="#7fe8ff"/>'
        + '</svg>';
      root.appendChild(el);
    }
    if (!on || (ui.modalVisible && ui.modalVisible())) { el.style.display = 'none'; return el; }
    var p = (ui.toCanvasXY ? ui.toCanvasXY(clientX, clientY) : { x: clientX, y: clientY });
    el.style.left = Math.round(p.x) + 'px';
    el.style.top = Math.round(p.y) + 'px';
    el.style.display = 'block';
    return el;
  };

  /* ============================================================
   * v158.1（P1 大世界）：走近交互提示条
   * ------------------------------------------------------------
   * 不是新面板 —— 只是一行跟随态常驻提示；M.nearestInteractable() 出目标，
   * 由 map3d 渲染循环按 sig 去重后驱动（跨格才写一次 DOM）。
   * ⚠️ 必须挂 `GAME.ui.*`：新开顶层 `GAME.interactHint` 会让 arch 多一条 core>ui 边。
   * ============================================================ */
  ui.renderInteractHint = function (hit) {
    var root = (ui.layerRoot && ui.layerRoot()) || null;
    if (!root || !root.appendChild) return null;
    var el = document.getElementById('interact-hint');
    if (!el) {
      el = document.createElement('div');
      el.id = 'interact-hint';
      el.style.cssText = 'position:absolute;left:50%;bottom:88px;transform:translateX(-50%);'
        + 'z-index:1900;pointer-events:none;display:none;white-space:nowrap;'
        + 'background:rgba(12,18,26,.86);color:var(--gold-light,#f5e6b8);'
        + 'border:1px solid var(--gold-dark,#8a6d2f);border-radius:8px;'
        + 'padding:6px 12px;font-size:var(--fs-lead);font-weight:700;box-shadow:0 6px 18px rgba(0,0,0,.45);';
      root.appendChild(el);
    }
    if (!hit || (ui.modalVisible && ui.modalVisible())) {
      el.style.display = 'none';
      el.textContent = '';
      el.removeAttribute('data-ci');
      return el;
    }
    el.innerHTML = '<span style="display:inline-block;background:var(--gold,#c9a44c);color:#1a1206;'
      + 'border-radius:4px;padding:1px 7px;margin-right:8px;font-size:var(--fs-body);">'
      + U.escape(String(hit.key || 'E')) + '</span>'
      + U.escape(String(hit.verb || '查看') + String(hit.name || '目标'));
    el.setAttribute('data-ci', String(hit.ci));
    el.setAttribute('data-kind', String(hit.kind || ''));
    el.style.display = 'block';
    return el;
  };

  /* ============================================================
   * v158.2（P2 大世界）：街区态 HUD
   * ------------------------------------------------------------
   * ⚠️ 不复用 #interact-hint：那一条 pointer-events:none 且每帧按 sig 重写
   *    innerHTML，按钮会被吃掉（P1 探针 B1/B2 就是拿它做反向守卫的）。
   * 仍挂 ui.layerRoot() 唯一挂载点；出口挂 GAME.ui.*，不新增顶层全局。
   * ============================================================ */
  ui.renderDistrictHud = function (on) {
    var root = (ui.layerRoot && ui.layerRoot()) || null;
    if (!root || !root.appendChild) return null;
    var el = document.getElementById('district-hud');
    if (!el) {
      el = document.createElement('div');
      el.id = 'district-hud';
      el.style.cssText = 'position:absolute;right:22px;bottom:88px;z-index:1901;'
        + 'display:none;pointer-events:auto;font-size:var(--fs-lead);';
      el.innerHTML = '<span id="district-hud-tip" style="display:inline-block;background:rgba(12,18,26,.88);'
        + 'color:var(--gold-light,#f5e6b8);border:1px solid var(--gold-dark,#8a6d2f);'
        + 'border-radius:8px;padding:8px 12px;margin-right:8px;">WASD / 方向键 走动 · A/D 转向 · 走出南边即回星球</span>'
        + '<button class="btn" data-action="district-exit" style="font-weight:700;">退出街区（Q）</button>';
      root.appendChild(el);
    }
    /* v158.17：出口提示由**这块地有没有墙**决定 —— 有墙是"走出南门"，
       没墙（城墙还没建）就是"走到南边尽头"。文案跟数据走，不写死。 */
    if (on) {
      var _tip = document.getElementById('district-hud-tip');
      if (_tip) {
        var _hasWall = !!(GAME.district && GAME.district.plan && GAME.district.plan.wall);
        _tip.textContent = 'WASD / 方向键 走动 · A/D 转向 · ' +
          (_hasWall ? '走出南门即回星球' : '走到南边尽头即回星球');
      }
    }
    el.style.display = on ? 'block' : 'none';
    /* v158.14：街区态由本条**接管**操作说明 —— 左下那条跟随态操作条同时收起，
       否则一屏两处「WASD 走动」并列（实测啰嗦）。退出街区（Q / 按钮 / 退出跟随）
       都走本函数 on=false，跟随条随之还原，不会漏。 */
    var _fh = document.getElementById('follow-hud');
    if (_fh) _fh.style.display = (!on && GAME.map3d && GAME.map3d.FOLLOW) ? 'block' : 'none';
    return el;
  };

  /* ============================================================
   * v158.18（老板「新手玩法」）：任务链常驻提示条
   * ------------------------------------------------------------
   * 新手第一卡点（探针 p_newbie 实测）：`Q.hint()` 一直有内容
   * （🚶 任务链 · 走一段路），却没接到任何可见 HUD —— hintShown=false /
   * questPanel=false / anyGuideText=false，开局后屏幕上没有一个字说"该干嘛"。
   * 照 #interact-hint 的既有范式：挂 ui.layerRoot() 唯一挂载点、
   * sig 去重（不每帧重写 innerHTML），出口挂 GAME.ui.* 不新增顶层全局。
   * 另：大世界入口「🧍 人物」只在**地图页底栏**（map-dock），新手开局在
   * 城内视图根本看不到它 —— 所以城内态额外补一枚「去大世界走走」，
   * 走同一个 follow-toggle 出口（不新开入口）。
   * ============================================================ */
  ui.renderQuestHint = function () {
    var root = (ui.layerRoot && ui.layerRoot()) || null;
    if (!root || !root.appendChild) return null;
    var G = GAME;
    var hint = (G.questline && G.questline.hint) ? G.questline.hint() : '';
    /* ============================================================
     * v158.24（老板「怎么走近」）：走动中**优先显示行程**。
     * 没有这条时，玩家点完「走过去勘探」会盯着一个不动的画面等 20 秒
     * —— 那正是"点了没反应"的另一种形态。
     * ============================================================ */
    var _wt24 = (G.map3d && G.map3d.walkTarget) ? G.map3d.walkTarget() : -1;
    if (_wt24 >= 0) {
      var _left24 = 0;
      try {
        var _M24b = G.map3d, _pp24 = _M24b.playerPose();
        var _cl24 = _M24b._collider && _M24b._collider.cells;
        if (_pp24 && _cl24 && _cl24[_wt24]) {
          var _t24 = _cl24[_wt24].dir;
          var _d24 = Math.max(-1, Math.min(1, _pp24.dir[0] * _t24[0] + _pp24.dir[1] * _t24[1] + _pp24.dir[2] * _t24[2]));
          _left24 = Math.acos(_d24) * (_M24b.R || 300);
        }
      } catch (eWT24) { }
      hint = _left24 > 1.5
        ? ('🚶 正在走过去…还剩 ' + Math.round(_left24) + ' 米（点别处可改目标）')
        : '🚶 快到了…';
    }
    var el = document.getElementById('quest-hint');
    if (!hint || !G.state) {                      /* 任务链走完 / 没开局 → 收起 */
      if (el) { el.style.display = 'none'; el.innerHTML = ''; el.removeAttribute('data-sig'); }
      return null;
    }
    if (!el) {
      el = document.createElement('div');
      el.id = 'quest-hint';
      el.style.cssText = 'position:absolute;left:22px;top:64px;z-index:1901;'
        + 'display:none;pointer-events:auto;font-size:var(--fs-lead);line-height:1.7;';
      root.appendChild(el);
    }
    /* ⛔ v158.20（老板「去掉人物模式 · 只提示人物位置」）：v158.18 加的那枚
       「🧍 去大世界走走」按钮随 follow-toggle 一起退役 —— 不再有"进入人物视角"这个动作。
       地图上一直有小人标着位置，点哪它就真的走过去（map3d.walkTo / stepWalkTo）。
       这条 HUD 现在只做一件事：显示任务链当前该干什么。 */
    var sig = hint;
    if (el.getAttribute('data-sig') !== sig) {
      el.setAttribute('data-sig', sig);
      el.innerHTML = '<span style="display:inline-block;background:rgba(12,18,26,.88);'
        + 'color:var(--gold-light,#f5e6b8);border:1px solid var(--gold-dark,#8a6d2f);'
        + 'border-radius:8px;padding:7px 12px;font-weight:700;">'
        + U.escape(hint) + '</span>';
    }
    el.style.display = 'block';
    return el;
  };

  /* ============================================================
   * v158.3（P3 大世界）：载具态 HUD（纯文字，不新增按钮 → 无孤儿按钮风险）
   * ------------------------------------------------------------
   * ⚠️ 同 P2：不复用 #interact-hint（每帧按 sig 重写 innerHTML、pointer-events:none）。
   * 上马时由 main.js 的 E 分支点亮；下车/离街区时熄灭。出口挂 GAME.ui.*。
   * ============================================================ */
  ui.renderVehicleHud = function (on) {
    var root = (ui.layerRoot && ui.layerRoot()) || null;
    if (!root || !root.appendChild) return null;
    var el = document.getElementById('vehicle-hud');
    if (!el) {
      el = document.createElement('div');
      el.id = 'vehicle-hud';
      el.style.cssText = 'position:absolute;left:50%;bottom:132px;transform:translateX(-50%);'
        + 'z-index:1902;display:none;pointer-events:none;white-space:nowrap;font-size:var(--fs-lead);';
      el.innerHTML = '<span style="display:inline-block;background:rgba(12,18,26,.9);'
        + 'color:var(--gold-light,#f5e6b8);border:1px solid var(--gold-dark,#8a6d2f);'
        + 'border-radius:8px;padding:7px 13px;font-weight:700;">'
        + 'E 下车 · WASD 驾驶 · A/D 转向</span>';
      root.appendChild(el);
    }
    el.style.display = on ? 'block' : 'none';
    return el;
  };

  /* ============================================================
   * v158.4（P4 大世界）：街区居民提示条
   * ------------------------------------------------------------
   * ⚠️ 同 P2/P3：不复用 #interact-hint（每帧按 sig 重写 innerHTML、
   *    pointer-events:none）。由 GAME.npc.tick 按 id/hostile/verb 的签名
   *    去重驱动；挂 GAME.ui.*，不新增顶层全局、不抢 P1/P3 拾取。
   * ============================================================ */
  ui.renderNpcHint = function (hit) {
    var root = (ui.layerRoot && ui.layerRoot()) || null;
    if (!root || !root.appendChild) return null;
    var el = document.getElementById('npc-hint');
    if (!el) {
      el = document.createElement('div');
      el.id = 'npc-hint';
      el.style.cssText = 'position:absolute;left:50%;bottom:132px;transform:translateX(-50%);'
        + 'z-index:1903;display:none;pointer-events:none;white-space:nowrap;font-size:var(--fs-lead);';
      root.appendChild(el);
    }
    if (!hit || (ui.modalVisible && ui.modalVisible())) {
      el.style.display = 'none';
      el.textContent = '';
      /* 桩环境（smoke 的 DOM stub）没有 removeAttribute —— 观测层不许炸玩法。 */
      if (el.removeAttribute) el.removeAttribute('data-npc');
      return el;
    }
    el.innerHTML = '<span style="display:inline-block;background:var(--gold,#c9a44c);color:#1a1206;'
      + 'border-radius:4px;padding:1px 7px;margin-right:8px;font-size:var(--fs-body);">E</span>'
      + U.escape(String(hit.verb || '交谈') + String(hit.name || '行人'));
    el.setAttribute('data-npc', String(hit.id));
    el.setAttribute('data-hostile', hit.hostile ? '1' : '0');
    el.style.display = 'block';
    return el;
  };

  /* T44.3：轻量备注弹窗（非模态 / pointer-events:none / 不挡主操作；移动端 tap 触发） */
  (function () {
    var tip = null, cv = null, bound = false, lastT = 0;
    function _tip() {
      if (tip) return tip;
      tip = document.createElement('div');
      tip.id = 'hover-tip';
      tip.style.cssText = 'position:fixed;z-index:9998;pointer-events:none;max-width:220px;padding:6px 9px;background:rgba(14,16,15,.93);border:1px solid rgba(255,255,255,.14);border-radius:8px;color:#e8e1d2;font:11px/1.5 "Microsoft YaHei",sans-serif;display:none;white-space:normal;box-shadow:0 4px 14px rgba(0,0,0,.35)';
      document.body.appendChild(tip);
      return tip;
    }
    function _show(ev) {
      try {
        var M = GAME.map3d; if (!M || !M.hoverInfo) return;
        var cx = ev.clientX || (ev.touches && ev.touches[0] && ev.touches[0].clientX) || 0;
        var cy = ev.clientY || (ev.touches && ev.touches[0] && ev.touches[0].clientY) || 0;
        var info = M.hoverInfo(cx, cy);
        var t = _tip();
        if (!info) { t.style.display = 'none'; return; }
        t.innerHTML = '<b>' + U.escape(info.name) + '</b>'
          + '<div style="color:#bdb4a2;margin-top:2px;">' + U.escape(info.type || '') + '</div>'
          + (info.risk ? '<div style="color:#e0a99a;margin-top:2px;">⚠ ' + U.escape(info.risk) + '</div>' : '');
        t.style.display = 'block';
        t.style.left = Math.min(window.innerWidth - 230, cx + 14) + 'px';
        t.style.top = Math.min(window.innerHeight - 90, cy + 14) + 'px';
      } catch (e) { }
    }
    function _hide() { if (tip) tip.style.display = 'none'; }
    function _bind() {
      try { cv = (GAME.map3d && GAME.map3d._canvas) ? GAME.map3d._canvas() : document.querySelector('canvas'); } catch (e) { cv = null; }
      if (!cv || bound) return;
      bound = true;
      var _thr = function (fn) { return function (ev) { var n = Date.now(); if (n - lastT < 80) return; lastT = n; fn(ev); }; };
      cv.addEventListener('mousemove', _thr(_show));
      cv.addEventListener('mouseleave', _hide);
      cv.addEventListener('touchstart', _thr(_show), { passive: true });
      cv.addEventListener('touchend', function () { setTimeout(_hide, 1800); }, { passive: true });
    }
    setInterval(_bind, 1500);
  })();

})();
