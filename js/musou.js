// ワンボタン無双(MUSOU): 横一本道に湧いてくる群れを、自動で斬りながら生き延びる。
// 操作はボタン1つだけ = 押すと向きが反転する。歩くのも斬るのも自動。
// スコアは生き延びた秒数。倒すと落ちる経験値を歩いて拾い、レベルを上げていく。
// (出典: ワンボタンでできること / リスクとリターン / 遅さは罪)
(function (global) {
	"use strict";

	var GB = ["#0f380f", "#306230", "#8bac0f", "#9bbc0f"];

	// ============================================================
	// ■ 手触りの調整値(ここをいじると別のゲームになる)
	// ============================================================
	var MOVE         = 24;    // 自分が歩く速さ(ドット/秒)
	var ATK_CD0      = 0.38;  // 斬る間隔(秒)。レベルが上がると短くなる
	var ATK_CD_MIN   = 0.12;  // 間隔の下限(これより速くはならない)
	var ATK_CD_DOWN  = 0.05;  // 1レベルごとに間隔が減る割合
	var REACH        = 8;     // 刀の届く距離(体の前方ドット)
	var SLASH_SHOW   = 0.09;  // 斬りの絵が出ている時間(秒)
	var ATK_DMG      = 1;     // 一振りで与えるダメージ
	var HIT_BACK     = 3;     // 斬られた敵が下がる距離(手応え＋押し込まれ防止)

	var HP_MAX       = 5;     // 体力(左上のダイヤの数)
	var INV_T        = 1.1;   // ダメージを受けた後の無敵(秒)
	var KNOCK        = 11;    // ぶつかった敵を弾き返す距離(ドット)
	var KNOCK_R      = 15;    // 弾き返しが及ぶ範囲(囲まれて一気に削られないように)

	// ■ 敵(時間が経つほど速く・多く・硬くなる)
	var FOE_SPEED0   = 10;    // 敵の歩く速さ(ドット/秒)
	var FOE_SPEED_UP = 0.006; // 1秒ごとに速くなる割合
	var SPAWN0       = 2.2;   // 湧く間隔(秒)。序盤はゆっくり
	var SPAWN_MIN    = 0.30;  // 間隔の下限(終盤の忙しさ)
	var SPAWN_DOWN   = 0.012; // 1秒ごとに間隔が減る量(小さいほど長くゆるやか)
	var FOE_HP_EVERY = 40;    // 何秒ごとに敵のHPが1増えるか
	var FOE_MAX      = 24;    // 画面に出す敵の上限(重くならないように)

	// ■ 経験値とレベル
	var EXP_NEED0    = 4;     // 最初のレベルアップに必要な数
	var EXP_NEED_UP  = 2;     // レベルごとに増える必要数
	var PICK_R       = 5;     // 経験値を拾える距離(ドット)
	var GEM_LIFE     = 12;    // 経験値が消えるまでの秒
	var LVUP_CHOICES = 3;     // レベルアップで出す選択肢の数

	// ============================================================
	// ■ レベルアップの選択肢(武器とパッシブ)
	//   weight = 出やすさ(0にすると出ない)。どれも上限なく重ねられる=数値インフレ
	// ============================================================
	var UPGRADES = [
		{ key: "katana", name: "KATANA", weight: 95 }, // 刀: 前を斬る(最初から持っている)
		{ key: "shot",   name: "SHOT",   weight: 90 }, // 弾: 前へ飛ぶ
		{ key: "aura",   name: "AURA",   weight: 80 }, // オーラ: 自分の周りを削る
		{ key: "bolt",   name: "BOLT",   weight: 70 }, // 落雷: 離れた敵に落ちる
		{ key: "shadow", name: "SHADOW", weight: 55 }, // 分身: 左右で一緒に斬る
		{ key: "power",  name: "POWER",  weight:100 }, // 攻撃力が上がる
		{ key: "haste",  name: "HASTE",  weight: 90 }, // 攻撃が速くなる(全武器)
		{ key: "range",  name: "RANGE",  weight: 85 }, // 範囲が広がる(全武器)
		{ key: "boots",  name: "BOOTS",  weight: 80 }, // 移動が速くなる
		{ key: "heart",  name: "HEART",  weight: 45 }, // 体力が増える(1回復もする)
		{ key: "magnet", name: "MAGNET", weight: 70 }, // 経験値を遠くから拾える
		{ key: "wisdom", name: "WISDOM", weight: 60 }  // 経験値を多くもらえる
	];

	// ■ パッシブ1レベルあたりの効き方
	var POWER_UP   = 1;      // 攻撃力 +1
	var HASTE_MUL  = 0.93;   // 攻撃間隔がこの倍率になる(0.93 = 7%短縮)
	var RANGE_UP   = 2;      // 範囲 +2ドット
	var BOOTS_UP   = 0.08;   // 移動速度 +8%
	var HEART_UP   = 1;      // 最大体力 +1
	var MAGNET_UP  = 4;      // 経験値を拾える距離 +4
	var WISDOM_UP  = 1;      // 経験値の取得量 +1

	// ■ 武器の基本値(レベルを重ねるほど強くなる)
	var KATANA_LVCD  = 0.93; // 刀: レベルごとの間隔倍率
	var KATANA_LVR   = 1;    // 刀: レベルごとにリーチ+1
	var SHOT_CD      = 0.85; // 弾: 撃つ間隔(秒)
	var SHOT_LVCD    = 0.92; // 弾: レベルごとの間隔倍率
	var SHOT_SPEED   = 58;   // 弾の速さ(ドット/秒)
	var SHOT_EVERY2  = 2;    // 弾: 何レベルごとに同時発射数+1か
	var AURA_TICK    = 0.45; // オーラが削る間隔(秒)
	var AURA_R0      = 7;    // オーラの基本の広さ
	var AURA_LVR     = 2;    // オーラ: レベルごとに+2
	var BOLT_CD      = 1.9;  // 落雷の間隔(秒)
	var BOLT_LVCD    = 0.88; // 落雷: レベルごとの間隔倍率
	var BOLT_SHOW    = 0.12; // 落雷の絵が出ている時間
	var SHADOW_GAP   = 13;   // 分身が立つ距離(自分から左右へ)

	var LVUP_SHOW    = 0.8;   // 「LEVEL UP」を出しておく時間(秒)

	var SPRITE_W = 5, SPRITE_H = 6;

	var ctx = null, W = 0, H = 0, beep = null, refreshPad = null;
	var timer = null, last = 0;
	var GROUND = 0;

	var st = null;
	var hi = 0;

	function now() {
		return (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
	}

	function loadHi() {
		try { hi = parseInt(localStorage.getItem("dotcalc-hi-musou") || "0", 10) || 0; }
		catch (e) { hi = 0; }
	}

	function saveHi() {
		try { localStorage.setItem("dotcalc-hi-musou", String(hi)); } catch (e) { /* 保存不可でも遊べる */ }
	}

	function reset() {
		st = {
			t: 0,                    // 生き延びた秒(=スコア)
			px: Math.floor(W / 2),   // 自分の位置
			face: 1,                 // 向き(1=右 / -1=左)
			walked: 0,               // 歩いた距離(絵のコマ送りに使う)
			atkT: 0,                 // 次に斬るまでの残り秒
			slashT: 0,               // 斬りの絵の残り秒
			hp: HP_MAX,
			inv: 0,
			hpBlink: 0,
			moving: false,           // 今フレーム実際に歩いたか(絵の切り替えに使う)
			foes: [],                // {x, hp, spd}
			gems: [],                // {x, life}
			exp: 0,
			need: EXP_NEED0,
			level: 1,
			kills: 0,
			lvupT: 0,
			// 持っている強化のレベル(0=まだ無い)。刀だけ最初から1
			up: { katana: 1, shot: 0, aura: 0, bolt: 0, shadow: 0,
				power: 0, haste: 0, range: 0, boots: 0, heart: 0, magnet: 0, wisdom: 0 },
			shots: [],               // 飛んでいる弾 {x, vx, pierce, hit:{}}
			bolts: [],               // 落雷の演出 {x, t}
			nextId: 1,               // 敵の見分け用(弾の多段ヒット防止)
			shotT: 0,                // 次に弾を撃つまで
			auraT: 0,                // 次にオーラが削るまで
			boltT: 0,                // 次に落雷が落ちるまで
			auraHit: 0,              // オーラの光を出す残り秒
			choosing: false,         // レベルアップの選択中か
			pick: [],                // 出ている選択肢
			cursor: 0,
			spawnIn: 0.5,
			dead: false,
			blink: 0,
			flash: 0,
			shake: 0,
			hitstop: 0
		};
	}

	// ---- 今の強さ(取った強化を全部反映した値) ----
	function dmg()      { return ATK_DMG + POWER_UP * st.up.power; }
	function hasteMul() { return Math.pow(HASTE_MUL, st.up.haste); }
	function rangeUp()  { return RANGE_UP * st.up.range; }
	function moveNow()  { return MOVE * (1 + BOOTS_UP * st.up.boots); }
	function hpMaxNow() { return HP_MAX + HEART_UP * st.up.heart; }
	function pickRNow() { return PICK_R + MAGNET_UP * st.up.magnet; }
	function expGain()  { return 1 + WISDOM_UP * st.up.wisdom; }

	// 刀: 間隔とリーチ
	function atkCD() {
		var cd = ATK_CD0 * Math.pow(KATANA_LVCD, st.up.katana - 1) * hasteMul();
		return Math.max(ATK_CD_MIN, cd);
	}
	function katanaReach() { return REACH + KATANA_LVR * (st.up.katana - 1) + rangeUp(); }
	function auraR()       { return AURA_R0 + AURA_LVR * (st.up.aura - 1) + rangeUp(); }

	// 今の敵の速さ / 湧く間隔 / 硬さ(どれも時間で上がる)
	function foeSpeed() { return FOE_SPEED0 * (1 + FOE_SPEED_UP * st.t); }
	function spawnGap() { return Math.max(SPAWN_MIN, SPAWN0 - SPAWN_DOWN * st.t); }
	function foeHp() { return 1 + Math.floor(st.t / FOE_HP_EVERY); }

	function spawnFoe() {
		if (st.foes.length >= FOE_MAX) return;
		var fromLeft = Math.random() < 0.5;
		st.foes.push({
			id: st.nextId++,
			x: fromLeft ? -SPRITE_W : W,
			hp: foeHp(),
			spd: foeSpeed() * (0.9 + Math.random() * 0.2) // 少しばらつかせる(機械的にしない)
		});
	}

	// 刀が届く範囲(前方)
	function reachRange() {
		var R = katanaReach();
		if (st.face === 1) return [st.px + SPRITE_W, st.px + SPRITE_W + R];
		return [st.px - 1 - R, st.px - 1];
	}

	// 前方に斬れる敵がいるか(いる間は足を止める=自分から突っ込んで当たらない)
	function foeInReach() {
		var r = reachRange();
		for (var i = 0; i < st.foes.length; i++) {
			var f = st.foes[i];
			if (!(f.x + SPRITE_W - 1 < r[0] || f.x > r[1])) return true;
		}
		return false;
	}

	// 敵を倒したとき(その場に経験値が落ちる)
	function killFoe(i) {
		var f = st.foes[i];
		st.gems.push({ x: f.x, life: GEM_LIFE });
		st.foes.splice(i, 1);
		st.kills++;
	}

	// 指定の横範囲にいる敵をまとめて削る(刀・オーラ・分身が使う)
	function hitRange(x0, x1, d, knock) {
		var any = false;
		for (var i = st.foes.length - 1; i >= 0; i--) {
			var f = st.foes[i];
			if (f.x + SPRITE_W - 1 < x0 || f.x > x1) continue;
			f.hp -= d;
			if (knock) f.x += (f.x < st.px ? -HIT_BACK : HIT_BACK);
			any = true;
			if (f.hp <= 0) killFoe(i);
		}
		return any;
	}

	// 前方を斬る(分身がいれば左右で一緒に斬る)
	function swing() {
		st.slashT = SLASH_SHOW;
		st.atkT = atkCD();
		var r = reachRange();
		var any = hitRange(r[0], r[1], dmg(), true);
		var R = katanaReach();
		for (var k = 1; k <= st.up.shadow; k++) {
			var sx = st.px + shadowOffset(k);
			if (hitRange(sx - R, sx + SPRITE_W + R, dmg(), true)) any = true;
		}
		if (beep) beep(any ? 980 : 620, 0.04);
	}

	// 分身の立ち位置(左右交互に離れて並ぶ)
	function shadowOffset(k) {
		return (k % 2 === 1 ? -1 : 1) * SHADOW_GAP * Math.ceil(k / 2);
	}

	// 弾を撃つ(レベルで数と貫通が増える)
	function fireShots() {
		st.shotT = Math.max(0.08, SHOT_CD * Math.pow(SHOT_LVCD, st.up.shot - 1) * hasteMul());
		var n = 1 + Math.floor((st.up.shot - 1) / SHOT_EVERY2);
		for (var i = 0; i < n; i++) {
			st.shots.push({
				x: st.face === 1 ? st.px + SPRITE_W : st.px - 1,
				vx: SHOT_SPEED * st.face,
				pierce: st.up.shot,
				hit: {},
				delay: i * 0.07        // 少しずらして連射に見せる
			});
		}
		if (beep) beep(1180, 0.03);
	}

	function stepShots(dt) {
		for (var i = st.shots.length - 1; i >= 0; i--) {
			var b = st.shots[i];
			if (b.delay > 0) { b.delay -= dt; continue; }
			b.x += b.vx * dt;
			if (b.x < -6 || b.x > W + 6) { st.shots.splice(i, 1); continue; }
			for (var j = st.foes.length - 1; j >= 0; j--) {
				var f = st.foes[j];
				if (b.hit[f.id]) continue;
				if (b.x + 2 < f.x || b.x > f.x + SPRITE_W - 1) continue;
				b.hit[f.id] = true;
				f.hp -= dmg();
				if (f.hp <= 0) killFoe(j);
				b.pierce--;
				if (b.pierce <= 0) { st.shots.splice(i, 1); break; }
			}
		}
	}

	// オーラ: 自分の周りを一定間隔で削り続ける
	function stepAura(dt) {
		if (st.auraHit > 0) st.auraHit -= dt;
		if (st.up.aura <= 0) return;
		st.auraT -= dt;
		if (st.auraT > 0) return;
		st.auraT = Math.max(0.10, AURA_TICK * hasteMul());
		var r = auraR();
		st.auraHit = 0.12;
		hitRange(st.px - r, st.px + SPRITE_W + r, dmg(), false);
	}

	// 落雷: 離れた敵にも届く(レベルぶんの数だけ落ちる)
	function stepBolt(dt) {
		for (var i = st.bolts.length - 1; i >= 0; i--) {
			st.bolts[i].t -= dt;
			if (st.bolts[i].t <= 0) st.bolts.splice(i, 1);
		}
		if (st.up.bolt <= 0) return;
		st.boltT -= dt;
		if (st.boltT > 0) return;
		st.boltT = Math.max(0.25, BOLT_CD * Math.pow(BOLT_LVCD, st.up.bolt - 1) * hasteMul());
		for (var k = 0; k < st.up.bolt && st.foes.length > 0; k++) {
			var idx = Math.floor(Math.random() * st.foes.length);
			var f = st.foes[idx];
			st.bolts.push({ x: f.x + 2, t: BOLT_SHOW });
			f.hp -= dmg();
			if (f.hp <= 0) killFoe(idx);
		}
		if (beep) beep(1480, 0.04);
	}

	// ダメージを受ける
	function takeHit(f) {
		if (st.inv > 0) return;
		st.hp--;
		st.inv = INV_T;
		st.hitstop = 0.08;
		st.flash = 0.12;
		st.shake = 0.25;
		// ぶつかった敵だけでなく、近くの敵もまとめて弾き返す
		// (囲まれて一気に削られると、何が起きたか分からないまま終わってしまう)
		for (var i = 0; i < st.foes.length; i++) {
			var o = st.foes[i];
			if (Math.abs(o.x - st.px) <= KNOCK_R) o.x += (o.x < st.px ? -KNOCK : KNOCK);
		}
		if (beep) { beep(300, 0.10); beep(200, 0.10); }
		if (st.hp <= 0) {
			st.dead = true;
			st.blink = 0;
			var score = Math.floor(st.t);
			if (score > hi) { hi = score; saveHi(); }
			if (beep) beep(180, 0.25);
		}
	}

	// 重み付きで、違う種類の選択肢をそろえる
	function rollUpgrades() {
		var pool = [], i, j;
		for (i = 0; i < UPGRADES.length; i++) if (UPGRADES[i].weight > 0) pool.push(UPGRADES[i]);
		st.pick = [];
		var n = Math.min(LVUP_CHOICES, pool.length);
		for (i = 0; i < n; i++) {
			var total = 0;
			for (j = 0; j < pool.length; j++) total += pool[j].weight;
			var r = Math.random() * total, idx = pool.length - 1;
			for (j = 0; j < pool.length; j++) { r -= pool[j].weight; if (r <= 0) { idx = j; break; } }
			st.pick.push(pool[idx]);
			pool.splice(idx, 1);
		}
	}

	function levelUp() {
		st.level++;
		st.exp -= st.need;
		st.need += EXP_NEED_UP;
		rollUpgrades();
		st.choosing = true;      // 選ぶまでゲームは止まる
		st.cursor = 0;
		if (refreshPad) refreshPad();
		if (beep) { beep(1180, 0.06); beep(1480, 0.08); }
	}

	function applyUpgrade(key) {
		st.up[key] = (st.up[key] || 0) + 1;
		if (key === "heart") st.hp = Math.min(hpMaxNow(), st.hp + 1); // 体力は1回復もする
		st.lvupT = LVUP_SHOW;
	}

	function update(dt) {
		if (st.dead) { st.blink += dt; return; }
		if (st.choosing) return;                          // レベルアップの選択中は止まる
		if (st.hitstop > 0) { st.hitstop -= dt; return; } // 大事なところはストップ!
		if (st.flash > 0) st.flash -= dt;
		if (st.shake > 0) st.shake -= dt;
		if (st.inv > 0) st.inv -= dt;
		if (st.lvupT > 0) st.lvupT -= dt;
		st.hpBlink += dt;
		st.t += dt;

		// 自分は向いている方へ自動で歩く。
		// ただし前方に斬れる敵がいる間は足を止めて斬る(自分から突っ込んで当たらないように)
		var maxX = W - 1 - SPRITE_W;
		var beforeX = st.px;
		if (!foeInReach()) {
			st.px += moveNow() * st.face * dt;
			st.walked += moveNow() * dt;
		}
		if (st.px < 1) st.px = 1;
		if (st.px > maxX) st.px = maxX;
		// 壁際で止まっている場合も「歩いていない」と判定する
		st.moving = Math.abs(st.px - beforeX) > 0.0001;

		// 武器はすべて自動(刀・弾・オーラ・落雷)
		st.atkT -= dt;
		if (st.slashT > 0) st.slashT -= dt;
		if (st.atkT <= 0) swing();
		if (st.up.shot > 0) { st.shotT -= dt; if (st.shotT <= 0) fireShots(); }
		stepShots(dt);
		stepAura(dt);
		stepBolt(dt);

		// 敵が湧く
		st.spawnIn -= dt;
		if (st.spawnIn <= 0) { spawnFoe(); st.spawnIn = spawnGap(); }

		// 敵は自分へ向かって歩く / ぶつかったらダメージ
		for (var i = st.foes.length - 1; i >= 0; i--) {
			var f = st.foes[i];
			var dir = (f.x < st.px) ? 1 : -1;
			f.x += f.spd * dir * dt;
			if (f.x < -SPRITE_W * 3 || f.x > W + SPRITE_W * 3) { st.foes.splice(i, 1); continue; }
			// 体が重なったら接触
			if (f.x + SPRITE_W - 1 >= st.px && f.x <= st.px + SPRITE_W - 1) takeHit(f);
			if (st.dead) return;
		}

		// 経験値: 時間で消える / 近づくと拾える
		for (var j = st.gems.length - 1; j >= 0; j--) {
			var g = st.gems[j];
			g.life -= dt;
			if (g.life <= 0) { st.gems.splice(j, 1); continue; }
			if (Math.abs((g.x + 1) - (st.px + 2)) <= pickRNow()) {
				st.gems.splice(j, 1);
				st.exp += expGain();
				if (beep) beep(1320, 0.03);
				if (st.exp >= st.need) levelUp();
			}
		}
	}

	// ---- 描画 ----
	function drawSprite(rows, x, y, flip) {
		ctx.fillStyle = GB[0];
		for (var r = 0; r < rows.length; r++) {
			for (var c = 0; c < rows[r].length; c++) {
				var col = flip ? (rows[r].length - 1 - c) : c;
				if (rows[r][c] === "#") ctx.fillRect(x + col, y + r, 1, 1);
			}
		}
	}

	// レベルアップの選択画面(◀▶で選んで決定)
	function drawChoose(F) {
		ctx.fillStyle = GB[2];
		ctx.fillRect(0, 0, W, H);
		ctx.fillStyle = GB[0];
		F.drawText(ctx, "LEVEL UP", Math.floor((W - F.textWidth(8)) / 2), 2, GB[0]);
		var x = 22;   // 一覧なので左端をそろえる(座標は必ず整数)
		for (var i = 0; i < st.pick.length; i++) {
			var u = st.pick[i];
			var label = u.name + " " + ((st.up[u.key] || 0) + 1);
			var y = 13 + i * 10;
			F.drawText(ctx, label, x, y, GB[0]);
			if (st.cursor === i) ctx.fillRect(x, y + 8, F.textWidth(label.length), 1);
		}
	}

	function draw() {
		var F = global.DotFont;
		var SP = global.DotSprites;
		ctx.fillStyle = st.flash > 0 ? GB[3] : GB[2];
		ctx.fillRect(0, 0, W, H);
		ctx.save();
		if (st.shake > 0) {
			ctx.translate(Math.floor(Math.random() * 3) - 1, Math.floor(Math.random() * 3) - 1);
		}
		ctx.fillStyle = GB[0];

		// 地面
		ctx.fillRect(0, GROUND + SPRITE_H, W, 1);

		// 経験値のかけら(地面に落ちている。消える間際は点滅)
		for (var j = 0; j < st.gems.length; j++) {
			var g = st.gems[j];
			if (g.life < 2 && Math.floor(g.life * 8) % 2 === 0) continue;
			drawSprite(SP.EXP_GEM, Math.round(g.x) + 1, GROUND + SPRITE_H - 3, false);
		}

		// 敵(自分の方を向く)
		for (var i = 0; i < st.foes.length; i++) {
			var f = st.foes[i];
			drawSprite(SP.MUSOU_FOE, Math.round(f.x), GROUND, f.x > st.px);
		}

		// 落雷(上から下へ落ちる線。左上の体力表示を隠さないよう少し下から)
		for (var bi = 0; bi < st.bolts.length; bi++) {
			ctx.fillRect(Math.round(st.bolts[bi].x), 11, 1, GROUND + SPRITE_H - 11);
		}

		// 弾(前方へ飛ぶ点)
		for (var si = 0; si < st.shots.length; si++) {
			var sh = st.shots[si];
			if (sh.delay > 0) continue;
			ctx.fillRect(Math.round(sh.x), GROUND + 2, 2, 1);
		}

		// オーラ(削った瞬間だけ、届く範囲の両端に光を出す)
		if (st.auraHit > 0) {
			var ar = auraR();
			ctx.fillRect(Math.round(st.px) - ar, GROUND, 1, SPRITE_H);
			ctx.fillRect(Math.round(st.px) + SPRITE_W + ar, GROUND, 1, SPRITE_H);
		}

		// 自分の絵: 斬っている間=斬り / 歩いている間=走りのコマ送り / 止まっている間=立ち姿
		// (RUNの一部のコマは走りのブレを表す縦線なので、止まったまま固まると崩れて見える)
		var me;
		if (st.slashT > 0) me = SP.DUEL_SLASH;
		else if (st.moving) me = SP.RUN[Math.floor(st.walked / SP.RUN_FRAME_DOTS) % SP.RUN.length];
		else me = SP.DUEL_IDLE;
		var hide = st.inv > 0 && Math.floor(st.inv * 20) % 2 === 0; // 無敵中は点滅
		if (!hide) drawSprite(me, Math.round(st.px), GROUND, st.face === -1);

		// 分身(自分の左右に並んで一緒に斬る)
		for (var sk = 1; sk <= st.up.shadow; sk++) {
			var sxx = Math.round(st.px) + shadowOffset(sk);
			if (sxx > -SPRITE_W && sxx < W) drawSprite(me, sxx, GROUND, st.face === -1);
		}

		// 斬っている刀身
		if (st.slashT > 0) {
			ctx.fillStyle = GB[0];
			if (st.face === 1) ctx.fillRect(Math.round(st.px) + SPRITE_W, GROUND + 2, REACH, 1);
			else ctx.fillRect(Math.round(st.px) - REACH, GROUND + 2, REACH, 1);
		}

		// ---- 画面の情報 ----
		// 体力(左上のダイヤ)
		var hx = 2;
		for (var k = 0; k < hpMaxNow(); k++) {
			var alive = k < st.hp;
			if (alive && st.hp === 1 && Math.floor(st.hpBlink * 6) % 2 === 0) { hx += 4; continue; }
			drawSprite(alive ? SP.LIFE_PIP : SP.LIFE_PIP_LOST, hx, 3, false);
			hx += 4;
		}
		// レベル
		F.drawText(ctx, "LV" + st.level, hx + 2, 1, GB[0]);
		// 生き延びた秒(右上)
		var s = String(Math.floor(st.t));
		F.drawText(ctx, s, W - 2 - F.textWidth(s.length), 1, GB[0]);
		// 経験値のたまり具合(一番下の細い線)
		var bw = Math.round((W - 4) * Math.min(1, st.exp / st.need));
		if (bw > 0) ctx.fillRect(2, H - 2, bw, 1);

		if (st.lvupT > 0) {
			F.drawText(ctx, "LEVEL UP", Math.floor((W - F.textWidth(8)) / 2), 12, GB[0]);
		}

		if (st.choosing) drawChoose(F);

		if (st.dead) {
			var l1 = "SCORE " + Math.floor(st.t);
			var l2 = "HI " + hi;
			F.drawText(ctx, l1, Math.floor((W - F.textWidth(l1.length)) / 2), 8, GB[0]);
			F.drawText(ctx, l2, Math.floor((W - F.textWidth(l2.length)) / 2), 18, GB[0]);
			if (Math.floor(st.blink * 2) % 2 === 0) {
				F.drawText(ctx, "PUSH", Math.floor((W - F.textWidth(4)) / 2), 29, GB[0]);
			}
		}
		ctx.restore();
	}

	function tick() {
		var t = now();
		var dt = Math.min(0.05, (t - last) / 1000);
		last = t;
		update(dt);
		draw();
	}

	global.DotMusou = {
		// 戦闘中はワンボタンだけ。レベルアップの選択中だけ◀▶と決定が出る
		get pad() {
			if (st && st.choosing) return ["left", "right", "attack"];
			return ["act"];
		},

		start: function (c, w, h, opts) {
			ctx = c; W = w; H = h;
			beep = opts && opts.beep;
			refreshPad = opts && opts.refreshPad;
			GROUND = h - 12;
			loadHi();
			reset();
			last = now();
			if (timer !== null) clearInterval(timer);
			timer = setInterval(tick, 16);
			tick();
		},
		stop: function () {
			if (timer !== null) clearInterval(timer);
			timer = null;
		},
		// 戦闘中: どのボタンでも向きを反転 / 選択中: ◀▶で選んで決定 / ゲームオーバー中: もう一度
		inputDown: function (action) {
			if (st === null) return;
			if (st.dead) {
				reset();
				if (refreshPad) refreshPad();
				if (beep) beep(660, 0.07);
				return;
			}
			if (st.choosing) {
				var n = st.pick.length;
				if (n === 0) { st.choosing = false; if (refreshPad) refreshPad(); return; }
				if (action === "left") { st.cursor = (st.cursor + n - 1) % n; if (beep) beep(770, 0.03); }
				else if (action === "right") { st.cursor = (st.cursor + 1) % n; if (beep) beep(770, 0.03); }
				else if (action === "attack" || action === "act") {
					var u = st.pick[st.cursor];
					if (u) applyUpgrade(u.key);
					st.choosing = false;
					if (refreshPad) refreshPad();
					if (beep) { beep(880, 0.06); beep(1180, 0.08); }
					// 一気に2つ上がることもあるので、続けて選ばせる
					if (st.exp >= st.need) levelUp();
				}
				return;
			}
			st.face = -st.face;
			if (beep) beep(820, 0.03);
		},
		inputUp: function () { /* 押しっぱなしは使わない */ },
		_state: function () { return st; }
	};
})(typeof window !== "undefined" ? window : globalThis);
