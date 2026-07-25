// チャンバラ対決: 棒人間の侍1vs1。先に一太刀で勝ち・連勝数がスコア。
// 駆け引き: 斬りは構え→斬撃→大きな隙。ガードで防ぐと相手が仰け反る=反撃チャンス。
// (出典: リスクとリターン / 昇龍拳コマンド / 大事なところはストップ! / コンピュータープレイヤー)
(function (global) {
	"use strict";

	var GB = ["#0f380f", "#306230", "#8bac0f", "#9bbc0f"];

	// ---- 手触りの調整値 ----
	var WALK = 26;          // 歩く速さ(ドット/秒)
	var WINDUP_T = 0.15;    // 構え(振りかぶり)の時間
	var SLASH_T = 0.10;     // 斬撃の持続
	var RECOVER_T = 0.20;   // 空振り/斬った後の隙
	var STAGGER_T = 0.45;   // ガードされた側の仰け反り
	var REACH = 3;          // 刀のリーチ(体の前方ドット)
	var HITSTOP = 0.10;     // ヒットストップ

	// ■ 敵の移動スピード(勝つほど速くなる = 難易度上昇)
	// 敵の速さ = WALK ×(1 + CPU_WALK_UP × 連勝数)。上限は CPU_WALK_MAX 倍まで
	var CPU_WALK_UP  = 0.01; // 1勝ごとの上昇量。0.01 = +1%(例: 0.02→+2% / 0→上昇なし)
	var CPU_WALK_MAX = 1.50; // 上限倍率。1.5 = 最大でも1.5倍まで(1.0にすれば上昇しない)

	// ============================================================
	// ■ 魔法の調整(ここをいじる)
	//   絵(詠唱ポーズ・放つポーズ・弾の見た目)は js/sprites.js の
	//   DUEL_CAST / DUEL_FIRE / MAGIC_ORB を書き換える
	// ============================================================
	var CAST_T         = 0.50;  // 詠唱(ためる)時間。長いほど読まれやすい=弱くなる
	var FIRE_T         = 0.12;  // 「放つポーズ」を見せる時間
	var MAGIC_RECOVER  = 0.50;  // 撃った後の隙。長いほどリスク大
	var MAGIC_SPEED0   = 35;    // 弾の速さ(ドット/秒)。大きいほど速い
	var MAGIC_Y        = 0;     // 弾の高さ(体の上端から何ドット下を飛ぶか)
	var MAGIC_HIT_W    = 3;     // 弾の当たり判定の幅(見た目と別に決められる)

	// ■ 敵が魔法弾にどう反応するか(1発につき1回だけ判定するので、下の確率どおりになる)
	var CPU_MAGIC_GUARD_UP = 0.03; // 1勝ごとにガード確率が上がる量(勝つほど魔法が通りにくい=難易度上昇)
	var CPU_MAGIC_GUARD_T  = 1.00; // ガードを構えている長さ(秒)。短いと構え損ねる

	// ============================================================
	// ■ ガード・ダッシュ・ライフの調整
	//   報酬は無し。最初から全部使える「腕試し」の1vs1
	// ============================================================
	var GUARD_BACK        = 0;    // ガード中に後ろへ下がる速さ(歩きの何倍)。0=その場で固定
	var DASH_TAP_WINDOW   = 0.25; // →の2回目までの猶予(秒)。長いほど暴発しやすい
	var DASH_SPEED        = 2.6;  // ダッシュ(前へ)の速さ(歩きの何倍)
	var DASH_TIME         = 0.18; // ダッシュ(前へ)の持続(秒)
	var BACK_TAP_WINDOW   = 0.25; // ◀の2回目までの猶予(秒)
	var BACK_SPEED        = 2.4;  // バックステップ(後ろへ)の速さ(歩きの何倍)
	var BACK_TIME         = 0.10; // バックステップの持続(秒)

	// ■ ライフ(左上のダイヤ。0=一撃で決着)
	var LIFE_START        = 0;    // 余分に耐えられる回数
	var LIFE_INVINCIBLE_T = 0.6;  // 耐えた直後の無敵時間(秒)
	var LIFE_KNOCKBACK    = 5;    // 耐えたときに後ろへ下がるドット

	// ============================================================
	// ■ 難易度(ゲーム選択でDUELを選んだ直後に3択で選ぶ)
	//   数字を変えるだけで各段階の強さが変わる
	//   delay=反応の遅さ(大きいほど鈍い) / delayMin=連勝しても切らない下限
	//   walk=歩く速さの倍率 / guard=魔法弾をガードする確率 / jumpFrom=何連勝から跳ぶか
	// ============================================================
	var LEVELS = [
		{ name: "EASY",   delay: 0.55, delayMin: 0.34, walk: 0.85, guard: 0.25, jumpFrom: 8 },
		{ name: "NORMAL", delay: 0.40, delayMin: 0.22, walk: 1.00, guard: 0.45, jumpFrom: 5 },
		{ name: "HARD",   delay: 0.20, delayMin: 0.10, walk: 1.80, guard: 0.72, jumpFrom: 2 }
	];
	var lv = LEVELS[1];           // 選ばれた難易度(start時に決まる)

	// ============================================================
	// ■ ジャンプの調整
	//   絵は js/sprites.js の DUEL_JUMP_CROUCH / UP / DOWN / LAND
	// ============================================================
	var JUMP_V0        = -52;  // 踏み切りの初速(マイナスが大きいほど高く跳ぶ)
	var JUMP_GRAVITY   = 150;  // 落下加速度(大きいほどキビキビ落ちる)
	var JUMP_ATTACK_OK = true; // 空中で斬れるか
	var JUMP_GUARD_OK  = false;// 空中でガードできるか(false=跳ぶと守りを捨てる)
	var JUMP_CROSS_H   = 4;    // この高さより上にいる間だけ相手を通り抜けられる

	// ■ ジャンプのコマ数(60コマ=1秒。数字を変えるだけで長さが変わる)
	var JUMP_CROUCH_F  = 5;    // ①踏み込み(タメ)のコマ数。長いほど敵に読まれやすい
	var JUMP_LAND_F    = 6;    // ③着地スキのコマ数。長いほどリスクが大きい

	// ■ 敵がプレイヤーのジャンプを見たときの動き
	//   1回のジャンプにつき1回だけ判定するので、下の比率どおりに出る
	var CPU_JUMP_REACT_DELAY = 0.18; // 見てから動き出すまでの遅れ(秒)
	var CPU_JUMP_REACT = {
		antiAir: 0.35, // 着地際を狙って斬る(対空)
		guard:   0.30, // ガードを固める
		chase:   0.30, // 着地点へ回り込む
		back:    0.25  // 距離を取る
	};

	// ■ 敵自身のジャンプ(連勝が進むと使い始める)
	var CPU_JUMP_RATE        = 0.13; // 判断のときに跳ぶ確率

	var SPRITE_W = 5, SPRITE_H = 6;

	var ctx = null, W = 0, H = 0, beep = null, refreshPad = null;
	var timer = null, last = 0;
	var GROUND = 0;

	var st = null;
	var hi = 0;

	function now() {
		return (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
	}

	// 記録は難易度ごとに別にする(EASYの記録でHARDが埋まらないように)
	function hiKey() { return "dotcalc-hi-duel-" + lv.name; }

	function loadHi() {
		try { hi = parseInt(localStorage.getItem(hiKey()) || "0", 10) || 0; }
		catch (e) { hi = 0; }
	}

	function saveHi() {
		try { localStorage.setItem(hiKey(), String(hi)); } catch (e) { /* 保存不可でも遊べる */ }
	}

	function newFighter(x, face, walkMul) {
		// y は地面からの高さ(0=接地。マイナスほど高い位置)
		return {
			x: x, y: 0, vy: 0, air: false,
			face: face, act: "idle", t: 0,
			walkMul: walkMul || 1,
			jumpV0: JUMP_V0,
			dashT: 0,              // ダッシュ/バックステップの残り秒
			dashV: 0,              // その間の速さ(歩きの何倍。マイナス=後ろへ)
			prevX: x,              // 直前の位置(押し合いの解決に使う)
			inv: 0                 // 無敵の残り秒(ライフで耐えた直後)
		};
	}

	// 敵の移動速度倍率(連勝が増えるほど速い。上限あり)
	function cpuWalkMul() {
		return lv.walk * Math.min(CPU_WALK_MAX, 1 + st.streak * CPU_WALK_UP);
	}

	function resetRound() {
		st.p = newFighter(18, 1, 1);
		st.c = newFighter(W - 18 - SPRITE_W, -1, cpuWalkMul());  // 敵は連勝ぶんだけ速くなる
		st.phase = "ready";
		st.phaseT = 0.8;
		st.cpu = { decideIn: 0.3, move: 0, guardT: 0, jumpReactIn: 0, jumpReacted: true, wantJump: false };
		st.hitstop = 0;
		st.flash = 0;
		st.shake = 0;
		st.pAttackQueued = false; // 前ラウンドの攻撃予約を持ち越さない
		st.pMagicQueued = false;
		st.pJumpQueued = false;
		st.pWasAir = false;
		st.bullet = null;         // 飛んでいる魔法弾(画面に1発)
		st.life = st.lifeMax;     // ライフは毎試合まんタンに戻る
		st.lifeBlink = 0;
	}

	function resetAll() {
		st = {
			streak: 0,
			blink: 0,
			input: { left: false, right: false },
			playerWon: false,
			lifeMax: LIFE_START, // 余分に耐えられる回数(0=一撃で決着)
			life: LIFE_START,
			lifeBlink: 0,
			lastRightTap: 0,     // ダッシュ(→2回押し)の判定用
			lastLeftTap: 0,      // バックステップ(◀2回押し)の判定用
			paused: false        // 一時停止中か
		};
		resetRound();
	}

	// 攻撃を受けた。ライフがあれば耐える / 無ければ決着
	// who: "p"=プレイヤーが受けた / "c"=敵が受けた。戻り値 true=決着した
	function takeHit(who) {
		var f = who === "p" ? st.p : st.c;
		if (f.inv > 0) return false;              // 無敵中は当たらない
		if (who === "p" && st.life > 0) {          // ライフで耐える(プレイヤーのみ)
			st.life--;
			f.inv = LIFE_INVINCIBLE_T;
			f.act = "stagger"; f.t = STAGGER_T;
			f.air = false; f.y = 0; f.vy = 0;
			f.x -= LIFE_KNOCKBACK * f.face;
			st.hitstop = HITSTOP; st.flash = 0.12; st.shake = 0.25;
			if (beep) { beep(300, 0.10); beep(200, 0.10); }
			return false;
		}
		f.act = "dead";
		st.playerWon = (who === "c");
		st.phase = "roundend"; st.phaseT = 0.9;
		st.hitstop = HITSTOP; st.flash = 0.12; st.shake = 0.25;
		if (beep) beep(who === "c" ? 1320 : 220, who === "c" ? 0.12 : 0.18);
		return true;
	}

	// ◀が「ガード」に変わるのは、相手が移動以外のアクションを起こしたときだけ。
	// それ以外のときの◀は普通の後方移動。
	// (仰け反り・隙(recover)の間は下がれる=こちらが攻め込める間になる)
	function foeThreat(f) {
		return f.air || f.act === "crouch" ||
			f.act === "windup" || f.act === "slash" ||
			f.act === "cast" || f.act === "fire";
	}

	// 左右の位置関係から向きを決める(跳び越すと両者が振り返る)
	function updateFacing() {
		if ((-st.p.y) >= JUMP_CROSS_H || (-st.c.y) >= JUMP_CROSS_H) return; // 跳び越し中は据え置き
		var pf = (st.p.x <= st.c.x) ? 1 : -1;
		st.p.face = pf;
		st.c.face = -pf;
	}

	// ---- プレイヤー/CPU共通の状態機械 ----
	function stepFighter(f, dt, wantLeft, wantRight, wantGuard, wantAttack, wantMagic, wantJump) {
		f.prevX = f.x;                       // 押し合いの解決に使う(自分が詰めた分を知る)
		if (f.inv > 0) f.inv -= dt;
		if (f.dashT > 0) f.dashT -= dt;

		// --- 空中なら重力で落ちる(状態機械とは別に、いつでも効く) ---
		if (f.air) {
			f.vy += JUMP_GRAVITY * dt;
			f.y += f.vy * dt;
			if (f.y >= 0) {                       // 着地した
				f.y = 0; f.vy = 0; f.air = false;
				f.act = "land"; f.t = JUMP_LAND_F / 60;
				return;
			}
		}

		// --- 時間で進む状態 ---
		if (f.act === "windup" || f.act === "slash" || f.act === "recover" ||
			f.act === "stagger" || f.act === "cast" || f.act === "fire" ||
			f.act === "crouch" || f.act === "land") {
			f.t -= dt;
			if (f.air) {                          // 空中は左右に流せる(操作感)
				var aw = WALK * (f.walkMul || 1);
				if (wantLeft) f.x -= aw * dt;
				if (wantRight) f.x += aw * dt;
			}
			if (f.t <= 0) {
				if (f.act === "windup") { f.act = "slash"; f.t = SLASH_T; f.hitDone = false; }
				else if (f.act === "slash") { f.act = "recover"; f.t = RECOVER_T; f.lastWasMagic = false; }
				else if (f.act === "cast") { f.act = "fire"; f.t = FIRE_T; f.fired = false; } // 放つ瞬間
				else if (f.act === "fire") { f.act = "recover"; f.t = MAGIC_RECOVER; f.lastWasMagic = true; }
				else if (f.act === "crouch") {    // 踏み切り!
					f.air = true; f.vy = f.jumpV0; f.act = "idle";
					if (beep) beep(760, 0.05);
				}
				else { f.act = "idle"; }
			}
			return;
		}
		if (f.act === "dead") return;

		// --- ダッシュ/バックステップ中は移動だけ(途中で止められない=踏み込む覚悟) ---
		if (f.dashT > 0) {
			f.act = "idle";
			f.x += WALK * (f.walkMul || 1) * f.dashV * dt;
			return;
		}

		// --- idle / guard: ここで新しい行動を受け付ける ---
		if (wantJump && !f.air) {                 // ①踏み込み(タメ)から始まる
			f.act = "crouch"; f.t = JUMP_CROUCH_F / 60;
			return;
		}
		if (wantAttack && (!f.air || JUMP_ATTACK_OK)) {
			f.act = "windup";
			f.t = WINDUP_T;
			if (beep) beep(680, 0.05);
			return;
		}
		if (wantMagic && !f.air) {                // 魔法は地上のみ
			f.act = "cast";
			f.t = CAST_T;
			if (beep) beep(520, 0.06);
			return;
		}
		if (wantGuard && (!f.air || JUMP_GUARD_OK)) {
			f.act = "guard";
			// ガード中はじりじり後ろへ下がる(格闘ゲームの後退ガード)
			f.x -= f.face * WALK * (f.walkMul || 1) * GUARD_BACK * dt;
			return;
		}
		f.act = "idle";
		var walk = WALK * (f.walkMul || 1);
		var dx = 0;
		if (wantLeft) dx -= walk * dt;
		if (wantRight) dx += walk * dt;
		f.x += dx;
	}

	function clampPositions() {
		var maxX = W - 1 - SPRITE_W;
		if (st.p.x < 1) st.p.x = 1;
		if (st.p.x > maxX) st.p.x = maxX;
		if (st.c.x < 1) st.c.x = 1;
		if (st.c.x > maxX) st.c.x = maxX;
		// どちらかが十分に高く跳んでいる間は、すれ違い(跳び越し)を許す
		if ((-st.p.y) >= JUMP_CROSS_H || (-st.c.y) >= JUMP_CROSS_H) return;
		// 体1つ分の間隔を保つ。ただし戻すのは「自分から詰めた側」だけ。
		// こうすると敵に押されてプレイヤーが後ろへ滑ることがない(敵は壁のように止まる)
		var gap = SPRITE_W + 1;
		var pLeft = st.p.x <= st.c.x;
		var over = pLeft ? (st.p.x + gap) - st.c.x : (st.c.x + gap) - st.p.x;
		if (over <= 0) return;
		var pAdv = pLeft ? (st.p.x - st.p.prevX) : (st.p.prevX - st.p.x); // プレイヤーが詰めた量
		if (pAdv > 0) {
			var back = Math.min(over, pAdv);
			st.p.x += pLeft ? -back : back;
			over -= back;
		}
		if (over > 0) {                     // 残りは敵側を下げる
			st.c.x += pLeft ? over : -over;
			if (st.c.x < 1) st.c.x = 1;
			if (st.c.x > maxX) st.c.x = maxX;
		}
		if (st.p.x < 1) st.p.x = 1;
		if (st.p.x > maxX) st.p.x = maxX;
	}

	// 魔法弾の速さ
	function magicSpeed() {
		return MAGIC_SPEED0;
	}

	// 「放つ」ポーズの瞬間に弾を1発生む
	function spawnBullet(f) {
		if (f.fired) return;
		f.fired = true;
		st.bullet = {
			x: f.face === 1 ? f.x + SPRITE_W : f.x - MAGIC_HIT_W,
			y: GROUND + MAGIC_Y,
			vx: magicSpeed() * f.face
		};
		if (beep) beep(1000, 0.05);
	}

	// 弾を進めて当たりを見る。戻り値: "hit"(勝ち) | "guarded" | null
	function stepBullet(dt, target) {
		if (!st.bullet) return null;
		var b = st.bullet;
		b.x += b.vx * dt;
		if (b.x < -MAGIC_HIT_W || b.x > W + MAGIC_HIT_W) { st.bullet = null; return null; }
		var bx0 = Math.round(b.x), bx1 = bx0 + MAGIC_HIT_W - 1;
		var tx0 = target.x, tx1 = target.x + SPRITE_W - 1;
		if (bx1 < tx0 || bx0 > tx1) return null;
		if (Math.abs(MAGIC_Y - target.y) > SPRITE_H) return null; // 跳んでいると弾をかわせる
		st.bullet = null;
		if (target.act === "guard") return "guarded"; // ガードで防がれる
		return "hit";
	}

	// 斬撃の命中判定(attacker→defender)。戻り値: "hit" | "guarded" | null
	function checkSlash(a, d) {
		if (a.act !== "slash" || a.hitDone) return null;
		if (Math.abs(a.y - d.y) > SPRITE_H) return null; // 高さが違いすぎると刀は届かない
		var swordX0, swordX1;
		if (a.face === 1) { swordX0 = a.x + SPRITE_W; swordX1 = swordX0 + REACH; }
		else { swordX1 = a.x - 1; swordX0 = swordX1 - REACH; }
		var dx0 = d.x, dx1 = d.x + SPRITE_W - 1;
		if (swordX1 < dx0 || swordX0 > dx1) return null;
		a.hitDone = true;
		return d.act === "guard" ? "guarded" : "hit";
	}

	// 敵がプレイヤーのジャンプを見たときの動きを1つ選ぶ(上の比率どおりに出る)
	function pickJumpReaction() {
		var c = st.cpu;
		var keys = ["antiAir", "guard", "chase", "back"];
		var total = 0, i;
		for (i = 0; i < keys.length; i++) total += CPU_JUMP_REACT[keys[i]] || 0;
		if (total <= 0) return;
		var r = Math.random() * total, k = keys[keys.length - 1];
		for (i = 0; i < keys.length; i++) {
			r -= (CPU_JUMP_REACT[keys[i]] || 0);
			if (r <= 0) { k = keys[i]; break; }
		}
		var toward = (st.p.x < st.c.x) ? -1 : 1;
		if (k === "antiAir") { c.wantAttack = true; c.move = 0; c.decideIn = 0.25; }
		else if (k === "guard") { c.guardT = 0.5; c.move = 0; c.decideIn = 0.30; }
		else if (k === "chase") { c.move = toward; c.decideIn = 0.30; }
		else { c.move = -toward; c.decideIn = 0.30; }
	}

	// ---- CPUの頭脳(反応遅延つき・人間らしく) ----
	function cpuThink(dt) {
		var c = st.cpu;
		var toward = (st.p.x < st.c.x) ? -1 : 1;      // プレイヤーへ近づく向き(跳び越されても正しい)
		var away = -toward;
		var d = Math.abs(st.c.x - st.p.x) - SPRITE_W; // 間合い
		c.wantAttack = false;
		c.wantJump = false;
		if (c.guardT > 0) { c.guardT -= dt; }

		// プレイヤーのジャンプへの反応(1回のジャンプにつき1回だけ=表の確率どおりになる)
		if (c.jumpReactIn > 0) {
			c.jumpReactIn -= dt;
			if (c.jumpReactIn <= 0 && !c.jumpReacted) {
				c.jumpReacted = true;
				pickJumpReaction();
				return;
			}
		}

		c.decideIn -= dt;
		if (c.decideIn > 0) return;
		var delay = Math.max(lv.delayMin, lv.delay - st.streak * 0.02);
		c.decideIn = delay + Math.random() * 0.12;

		// 魔法弾が飛んできたとき: 1発につき1回だけ「ガードするか」を判定する
		// (反応の遅れを経てから判定するので、撃たれた直後は反応できない=フェア)
		if (st.bullet && !st.bullet.cpuReacted) {
			st.bullet.cpuReacted = true;
			var guardRate = Math.min(1, lv.guard + st.streak * CPU_MAGIC_GUARD_UP);
			if (Math.random() < guardRate) {
				c.guardT = CPU_MAGIC_GUARD_T;
				c.move = 0;
				return;
			}
		}

		// 連勝が進むと敵も跳ぶ
		if (st.streak >= lv.jumpFrom && !st.c.air && Math.random() < CPU_JUMP_RATE) {
			c.wantJump = true; c.move = 0;
			return;
		}

		var r = Math.random();
		if (d <= REACH + 1) {
			// 間合いの内側: 斬るか、守るか、離れるか
			if (st.p.act === "windup" && r < 0.45) { c.guardT = 0.35 + Math.random() * 0.3; c.move = 0; }
			else if (r < 0.6) { c.wantAttack = true; c.move = 0; }
			else if (r < 0.8) { c.guardT = 0.3 + Math.random() * 0.3; c.move = 0; }
			else { c.move = away; } // 離れるフェイント
		} else if (d < 26) {
			if (r < 0.55) c.move = toward;       // 詰める
			else if (r < 0.7) c.move = away;     // 下がるフェイント
			else if (r < 0.85) { c.move = 0; c.guardT = 0.25; }
			else c.move = 0;                     // 様子見
		} else {
			c.move = r < 0.85 ? toward : 0;      // 遠い: 基本詰める
		}
	}

	function update(dt) {
		if (st.paused) return;                            // 一時停止中は動かさない
		if (st.phase === "over") { st.blink += dt; return; }
		if (st.hitstop > 0) { st.hitstop -= dt; return; } // 大事なところはストップ!
		if (st.flash > 0) st.flash -= dt;
		if (st.shake > 0) st.shake -= dt;
		st.lifeBlink += dt;

		if (st.phase === "ready") {
			st.phaseT -= dt;
			if (st.phaseT <= 0) st.phase = "fight";
			return;
		}
		if (st.phase === "roundend") {
			st.phaseT -= dt;
			if (st.phaseT <= 0) {
				if (st.playerWon) {
					st.streak++;
					resetRound();
				} else {
					if (st.streak > hi) { hi = st.streak; saveHi(); }
					st.phase = "over";
					st.blink = 0;
				}
			}
			return;
		}

		// fight
		cpuThink(dt);
		var atk = st.pAttackQueued; st.pAttackQueued = false;
		var mag = st.pMagicQueued; st.pMagicQueued = false;
		var jmp = st.pJumpQueued; st.pJumpQueued = false;
		// ◀は基本「後方移動」。相手が移動以外のアクションを起こした時だけガードになる
		var pGuard = st.input.left && foeThreat(st.c);
		stepFighter(st.p, dt, st.input.left, st.input.right, pGuard, atk, mag, jmp);
		var cpu = st.cpu;
		stepFighter(st.c, dt, cpu.move === -1, cpu.move === 1, cpu.guardT > 0, cpu.wantAttack, false, cpu.wantJump);
		clampPositions();
		updateFacing();

		// プレイヤーが跳んだ瞬間を見て、敵に1回だけ反応させる
		if (st.p.air && !st.pWasAir) {
			cpu.jumpReactIn = CPU_JUMP_REACT_DELAY;
			cpu.jumpReacted = false;
		}
		st.pWasAir = st.p.air;

		// 魔法: 放つポーズの瞬間に弾を生成 → 弾を進めて当たり判定
		if (st.p.act === "fire") spawnBullet(st.p);
		var bres = stepBullet(dt, st.c);
		if (bres === "hit") { if (takeHit("c")) return; }
		if (bres === "guarded") {
			st.shake = 0.12;
			if (beep) beep(440, 0.05);
		}

		// 命中判定(プレイヤー→敵、敵→プレイヤーの順)
		var r1 = checkSlash(st.p, st.c);
		if (r1 === "hit") { if (takeHit("c")) return; }
		if (r1 === "guarded") {
			st.p.act = "stagger"; st.p.t = STAGGER_T;
			st.p.x -= 3 * st.p.face; // はじかれて下がる
			st.shake = 0.15;
			if (beep) { beep(440, 0.04); beep(520, 0.04); }
		}
		var r2 = checkSlash(st.c, st.p);
		if (r2 === "hit") { if (takeHit("p")) return; }
		if (r2 === "guarded") {
			st.c.act = "stagger"; st.c.t = STAGGER_T;
			st.c.x -= 3 * st.c.face;
			st.shake = 0.15;
			if (beep) { beep(440, 0.04); beep(520, 0.04); }
		}
		clampPositions();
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

	function spriteFor(f) {
		var SP = global.DotSprites;
		// ジャンプ中の絵(①踏み込み → ②空中(上昇/下降) → ③着地)
		if (f.act === "crouch") return SP.DUEL_JUMP_CROUCH;
		if (f.act === "land") return SP.DUEL_JUMP_LAND;
		if (f.air) {
			if (f.act === "windup" || f.act === "slash") return SP.DUEL_SLASH; // 空中斬り
			return f.vy < 0 ? SP.DUEL_JUMP_UP : SP.DUEL_JUMP_DOWN;
		}
		switch (f.act) {
			case "windup": return SP.DUEL_WINDUP;
			case "slash": return SP.DUEL_SLASH;
			case "cast": return SP.DUEL_CAST;     // 詠唱(ためる)
			case "fire": return SP.DUEL_FIRE;     // 放つ瞬間
			case "recover": return f.lastWasMagic ? SP.DUEL_FIRE : SP.DUEL_SLASH; // 隙はフォロースルー
			case "guard": return SP.DUEL_GUARD;
			case "stagger": return SP.DUEL_STAGGER;
			case "dead": return SP.DEAD;
		}
		return SP.DUEL_IDLE;
	}

	// 斬撃中の刀身(向いている方向へ伸ばす)
	function drawSlashLine(f, y) {
		var x = Math.round(f.x);
		if (f.face === 1) ctx.fillRect(x + SPRITE_W, y + 2, REACH, 1);
		else ctx.fillRect(x - REACH, y + 2, REACH, 1);
	}

	// 残りライフ(左上のダイヤ。数字を使わない表示)
	function drawLife() {
		if (st.lifeMax <= 0) return;
		var SP = global.DotSprites;
		var x = 2, y = 2, i;
		for (i = 0; i < st.lifeMax; i++) {
			var alive = i < st.life;
			// 残り1個になったら点滅させて危険を知らせる
			if (alive && st.life === 1 && Math.floor(st.lifeBlink * 6) % 2 === 0) { x += 4; continue; }
			drawSprite(alive ? SP.LIFE_PIP : SP.LIFE_PIP_LOST, x, y, false);
			x += 4;
		}
	}

	function draw() {
		var F = global.DotFont;
		ctx.fillStyle = st.flash > 0 ? GB[3] : GB[2]; // ヒットの瞬間は明るくフラッシュ
		ctx.fillRect(0, 0, W, H);
		ctx.save();
		if (st.shake > 0) {
			ctx.translate(Math.floor(Math.random() * 3) - 1, Math.floor(Math.random() * 3) - 1);
		}
		ctx.fillStyle = GB[0];

		// 地面
		ctx.fillRect(0, GROUND + SPRITE_H, W, 1);

		// 侍2人(向きに合わせて反転する。跳び越すと両者が振り返る)
		var py = GROUND + Math.round(st.p.y), cy = GROUND + Math.round(st.c.y);
		// ライフで耐えた直後の無敵中は点滅させる
		var pHidden = st.p.inv > 0 && Math.floor(st.p.inv * 20) % 2 === 0;
		if (!pHidden) drawSprite(spriteFor(st.p), Math.round(st.p.x), py, st.p.face === -1);
		drawSprite(spriteFor(st.c), Math.round(st.c.x), cy, st.c.face === -1);

		// 斬撃中の刀身
		ctx.fillStyle = GB[0];
		if (st.p.act === "slash" && !pHidden) drawSlashLine(st.p, py);
		if (st.c.act === "slash") drawSlashLine(st.c, cy);

		// 魔法弾(絵は sprites.js の MAGIC_ORB)
		if (st.bullet) drawSprite(global.DotSprites.MAGIC_ORB, Math.round(st.bullet.x), st.bullet.y, st.bullet.vx < 0);

		// 残りライフ(左上)
		drawLife();

		// 連勝数(右上)
		var s = String(st.streak);
		F.drawText(ctx, s, W - 2 - F.textWidth(s.length), 2, GB[0]);

		if (st.phase === "ready") {
			var t = st.phaseT > 0.3 ? "READY" : "GO";
			F.drawText(ctx, t, Math.floor((W - F.textWidth(t.length)) / 2), 8, GB[0]);
		}
		if (st.phase === "over") {
			var l1 = "SCORE " + st.streak;
			var l2 = "HI " + hi;
			F.drawText(ctx, l1, Math.floor((W - F.textWidth(l1.length)) / 2), 8, GB[0]);
			F.drawText(ctx, l2, Math.floor((W - F.textWidth(l2.length)) / 2), 18, GB[0]);
			if (Math.floor(st.blink * 2) % 2 === 0) {
				F.drawText(ctx, "PUSH", Math.floor((W - F.textWidth(4)) / 2), 29, GB[0]);
			}
		}
		// 一時停止は一番上に重ねる
		if (st.paused) F.drawText(ctx, "PAUSE", Math.floor((W - F.textWidth(5)) / 2), 19, GB[0]);
		ctx.restore();
	}

	function tick() {
		var t = now();
		var dt = Math.min(0.05, (t - last) / 1000);
		last = t;
		update(dt);
		draw();
	}

	global.DotDuel = {
		// ゲームパッド定義(ui.jsが読む)
		// 報酬が無いので最初から全部使える。◀は「後退＋ガード」兼用なので盾ボタンは出さない
		get pad() { return ["left", "right", "attack", "jump", "magic", "pause"]; },
		padIcons: { magic: "BTN_MAGIC", jump: "BTN_JUMP", pause: "BTN_PAUSE" },

		start: function (c, w, h, opts) {
			ctx = c; W = w; H = h;
			beep = opts && opts.beep;
			refreshPad = opts && opts.refreshPad;
			// 難易度(0=EASY / 1=NORMAL / 2=HARD)。指定が無ければNORMAL
			var li = (opts && typeof opts.level === "number") ? opts.level : 1;
			lv = LEVELS[Math.max(0, Math.min(LEVELS.length - 1, li))];
			GROUND = H - 12;
			loadHi();
			resetAll();
			last = now();
			if (timer !== null) clearInterval(timer);
			timer = setInterval(tick, 16);
			tick();
		},
		stop: function () {
			if (timer !== null) clearInterval(timer);
			timer = null;
		},
		inputDown: function (action) {
			if (st === null) return;
			// 一時停止はいつでも開閉できる
			if (action === "pause") { st.paused = !st.paused; if (beep) beep(660, 0.05); return; }
			if (st.paused) return;

			if (st.phase === "over") {
				resetAll();
				if (beep) beep(660, 0.07);
				return;
			}
			if (action === "left") {
				st.input.left = true;
				// ◀を2回続けて押すとバックステップ(後ろへ素早く下がる)
				var tl = now() / 1000;
				if (st.phase === "fight" && !st.p.air &&
					st.lastLeftTap > 0 && (tl - st.lastLeftTap) <= BACK_TAP_WINDOW) {
					st.p.dashT = BACK_TIME; st.p.dashV = -BACK_SPEED;
					st.lastLeftTap = 0;
					if (beep) beep(700, 0.05);
				} else {
					st.lastLeftTap = tl;
				}
			}
			else if (action === "right") {
				st.input.right = true;
				// →を2回続けて押すとダッシュ(前へ踏み込む)
				var t = now() / 1000;
				if (st.phase === "fight" && !st.p.air &&
					st.lastRightTap > 0 && (t - st.lastRightTap) <= DASH_TAP_WINDOW) {
					st.p.dashT = DASH_TIME; st.p.dashV = DASH_SPEED;
					st.lastRightTap = 0;
					if (beep) beep(900, 0.05);
				} else {
					st.lastRightTap = t;
				}
			}
			// 攻撃・魔法・ジャンプは戦闘中だけ予約する(勝利後や開始前の押下を次戦へ持ち越さない)
			else if (action === "attack" || action === "act") { if (st.phase === "fight") st.pAttackQueued = true; }
			else if (action === "magic") { if (st.phase === "fight") st.pMagicQueued = true; }
			else if (action === "jump") { if (st.phase === "fight") st.pJumpQueued = true; }
		},
		inputUp: function (action) {
			if (st === null) return;
			if (action === "left") st.input.left = false;
			else if (action === "right") st.input.right = false;
		},
		_state: function () { return st; }
	};
})(typeof window !== "undefined" ? window : globalThis);
