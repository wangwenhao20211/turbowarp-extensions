// Name: 更多实用积木 v2
// ID: superutilsadvanced
// Description: 提供更多实用的积木，并保证性能
// By: yizhiMC
// License: MIT

(function (Scratch) {
    'use strict';
    if (!Scratch.extensions.unsandboxed) {
        throw new Error('此扩展必须以非沙箱模式运行');
    }
    const runtime = Scratch.vm.runtime;
    const Cast = Scratch.Cast;
    const EXTENSION_ID = 'superutilsadvanced';
    const DATA_KEY = '__sud_bcast_data';
    const TEAM_VAR_NAME = '__ext_team_id';
    const EMPTY_LIST = [];
    const nextFrame = typeof requestAnimationFrame === 'function'
        ? (fn) => requestAnimationFrame(fn)
        : (fn) => setTimeout(fn, 20);
    class SuperUtilsAdvanced {
        constructor() {
            this.spriteNames = [];
            this._targetsVersion = 0;
            this._spriteNameCache = null;
            this._spriteNameSet = new Set();
            this._drawableMap = null;
            this._cloneData = new WeakMap();
            this._teamOf = new WeakMap();
            this._boxCache = new WeakMap();
            this._varCache = new WeakMap();
            this._listCache = new Map();
            this._lastData = new WeakMap();
            this._splitMemo = { text: null, sep: null, parts: null };
            this._lastTargetsLen = -1;
            this._spriteTargetCache = new Map();
            this._scriptInfoCache = new WeakMap();
            this._receiverIndex = null;
            this._bcastIdCache = null;
            this._loopCounters = new WeakMap();
            this._pendingSpawns = [];
            this._spawnFree = [];
            this._startHatsWrapped = null;
            this._setupRuntimeListeners();
        }
        _setupRuntimeListeners() {
            const on = (event, fn) => {
                try {
                    if (event && typeof runtime.on === 'function') runtime.on(event, fn);
                } catch (e) {
                    console.warn('[更多积木] 注册运行时事件失败:', e);
                }
            };
            const C = runtime.constructor || {};
            on(C.PROJECT_RUN_START || 'PROJECT_RUN_START', () => this._onProjectStart());
            on(C.PROJECT_LOADED || 'PROJECT_LOADED', () => this._onProjectLoaded());
            on(C.TARGETS_UPDATE || 'TARGETS_UPDATE', () => this._onTargetsUpdate());
        }
        _onProjectStart() {
            this._lastData = new WeakMap();
            this._boxCache = new WeakMap();
            this._cloneData = new WeakMap();
            this._teamOf = new WeakMap();
            this._loopCounters = new WeakMap();
            this._lastTargetsLen = -1;
            this._receiverIndex = null;
            this._pendingSpawns.length = 0;
            this._spawnFree.length = 0;
            this._invalidateTargetCaches();
        }
        _onProjectLoaded() {
            this._listCache.clear();
            this._varCache = new WeakMap();
            this._spriteTargetCache.clear();
            this._scriptInfoCache = new WeakMap();
            this._receiverIndex = null;
            this._bcastIdCache = null;
            this._lastTargetsLen = -1;
            this._invalidateTargetCaches();
        }
        _onTargetsUpdate() {
            const len = runtime.targets.length;
            if (len !== this._lastTargetsLen) {
                this._lastTargetsLen = len;
                this._invalidateTargetCaches();
            }
        }
        _invalidateTargetCaches() {
            this._targetsVersion++;
            this._spriteNameCache = null;
            this._drawableMap = null;
        }
        getInfo() {
            this.updateSpriteList();
            const label = (text) => ({ blockType: Scratch.BlockType.LABEL || 'label', text });
            return {
                id: EXTENSION_ID,
                name: '更多积木',
                color1: '#C77DFF',
                color2: '#B056E0',
                color3: '#9A3CC7',
                blocks: [
                    {
                        opcode: 'repeatUntil',
                        blockType: Scratch.BlockType.LOOP,
                        text: '重复执行 [TIMES] 次或直到 [COND]',
                        arguments: {
                            TIMES: { type: Scratch.ArgumentType.NUMBER, defaultValue: 10 },
                            COND: { type: Scratch.ArgumentType.BOOLEAN }
                        }
                    },
                    {
                        opcode: 'restartProject',
                        blockType: Scratch.BlockType.COMMAND,
                        text: '重新运行作品'
                    },
                    label('广播数据'),
                    {
                        opcode: 'broadcastWithData',
                        blockType: Scratch.BlockType.COMMAND,
                        text: '广播 [MESSAGE] 携带数据 [DATA]',
                        arguments: {
                            MESSAGE: { type: Scratch.ArgumentType.STRING, menu: 'broadcasts', defaultValue: '消息1' },
                            DATA: { type: Scratch.ArgumentType.STRING, defaultValue: 'hello' }
                        }
                    },
                    {
                        opcode: 'getReceivedData',
                        blockType: Scratch.BlockType.REPORTER,
                        disableMonitor: true,
                        text: '收到的数据'
                    },
                    label('队伍'),
                    {
                        opcode: 'setTeam',
                        blockType: Scratch.BlockType.COMMAND,
                        text: '将角色队伍设为 [TEAM] 队',
                        arguments: { TEAM: { type: Scratch.ArgumentType.NUMBER, defaultValue: 1 } }
                    },
                    {
                        opcode: 'getTeam',
                        blockType: Scratch.BlockType.REPORTER,
                        text: '当前角色队伍编号',
                    },
                    {
                        opcode: 'isTouchTeam',
                        blockType: Scratch.BlockType.BOOLEAN,
                        disableMonitor: true,
                        text: '碰到 [TEAM] 队',
                        arguments: { TEAM: { type: Scratch.ArgumentType.NUMBER, defaultValue: 2 } }
                    },
                    label('克隆体'),
                    {
                        opcode: 'addVarToTouchingClone',
                        blockType: Scratch.BlockType.COMMAND,
                        text: '把碰到 [SPR] 克隆体的私有变量 [VAR] 增加 [VAL]',
                        arguments: {
                            SPR: { type: Scratch.ArgumentType.STRING, menu: 'sprites' },
                            VAR: { type: Scratch.ArgumentType.STRING, menu: 'vars' },
                            VAL: { type: Scratch.ArgumentType.NUMBER, defaultValue: 1 }
                        }
                    },
                    {
                        opcode: 'createCloneAt',
                        blockType: Scratch.BlockType.COMMAND,
                        text: '克隆 [SPRITE] 在 x [X] y [Y]',
                        arguments: {
                            SPRITE: { type: Scratch.ArgumentType.STRING, defaultValue: '本角色', menu: 'cloneSpriteMenu' },
                            X: { type: Scratch.ArgumentType.NUMBER, defaultValue: 0 },
                            Y: { type: Scratch.ArgumentType.NUMBER, defaultValue: 0 }
                        }
                    },
                    {
                        opcode: 'createCloneWithData',
                        blockType: Scratch.BlockType.COMMAND,
                        text: '克隆 [SPRITE] 在 x [X] y [Y] 数据为 [DATA]',
                        arguments: {
                            SPRITE: { type: Scratch.ArgumentType.STRING, defaultValue: '本角色', menu: 'cloneSpriteMenu' },
                            X: { type: Scratch.ArgumentType.NUMBER, defaultValue: 0 },
                            Y: { type: Scratch.ArgumentType.NUMBER, defaultValue: 0 },
                            DATA: { type: Scratch.ArgumentType.STRING, defaultValue: 'hello' }
                        }
                    },
                    {
                        opcode: 'createCloneWithDataOnly',
                        blockType: Scratch.BlockType.COMMAND,
                        text: '克隆 [SPRITE] 数据为 [DATA]',
                        arguments: {
                            SPRITE: { type: Scratch.ArgumentType.STRING, defaultValue: '本角色', menu: 'cloneSpriteMenu' },
                            DATA: { type: Scratch.ArgumentType.STRING, defaultValue: 'hello' }
                        }
                    },
                    {
                        opcode: 'getMyCloneData',
                        blockType: Scratch.BlockType.REPORTER,
                        disableMonitor: true,
                        text: '本克隆体的数据',
                    },
                    {
                        opcode: 'isOriginal',
                        blockType: Scratch.BlockType.BOOLEAN,
                        disableMonitor: true,
                        text: '是本体？'
                    },
                    {
                        opcode: 'getCloneCount',
                        blockType: Scratch.BlockType.REPORTER,
                        disableMonitor: true,
                        text: '[SPRITE] 的克隆体数量',
                        arguments: {
                            SPRITE: { type: Scratch.ArgumentType.STRING, defaultValue: '本角色', menu: 'spriteMenu' }
                        }
                    },
                    label('文本'),
                    {
                        opcode: 'splitText',
                        blockType: Scratch.BlockType.REPORTER,
                        disableMonitor: true,
                        text: '把 [TEXT] 按 [SEP] 分割的第 [IDX] 项',
                        arguments: {
                            TEXT: { type: Scratch.ArgumentType.STRING, defaultValue: 'a,b,c' },
                            SEP: { type: Scratch.ArgumentType.STRING, defaultValue: ',' },
                            IDX: { type: Scratch.ArgumentType.NUMBER, defaultValue: 1 }
                        }
                    },
                    label('列表工具'),
                    {
                        opcode: 'listStat',
                        blockType: Scratch.BlockType.REPORTER,
                        disableMonitor: true,
                        text: '列表 [LIST] 的 [STAT]',
                        arguments: {
                            LIST: { type: Scratch.ArgumentType.STRING, menu: 'lists' },
                            STAT: { type: Scratch.ArgumentType.STRING, menu: 'stats', defaultValue: '最小值' }
                        }
                    },
                    {
                        opcode: 'nthItemContaining',
                        blockType: Scratch.BlockType.REPORTER,
                        disableMonitor: true,
                        text: '[LIST] 中第 [N] 个包含 [TEXT] 的项',
                        arguments: {
                            LIST: { type: Scratch.ArgumentType.STRING, menu: 'lists' },
                            N: { type: Scratch.ArgumentType.NUMBER, defaultValue: 1 },
                            TEXT: { type: Scratch.ArgumentType.STRING, defaultValue: '' }
                        }
                    },
                    label('碰撞检测'),
                    {
                        opcode: 'isTouching',
                        blockType: Scratch.BlockType.BOOLEAN,
                        disableMonitor: true,
                        text: '[SPRITE] 碰到 [TARGET]',
                        arguments: {
                            SPRITE: { type: Scratch.ArgumentType.STRING, defaultValue: '本角色', menu: 'spriteMenu' },
                            TARGET: { type: Scratch.ArgumentType.STRING, defaultValue: '鼠标指针', menu: 'touchTargetMenu' }
                        }
                    },
                    {
                        opcode: 'isTouchingMouseNoCover',
                        blockType: Scratch.BlockType.BOOLEAN,
                        text: '碰到鼠标指针且上层没有遮挡',
                    },
                    {
                        opcode: 'aabbTouchingSprite',
                        blockType: Scratch.BlockType.BOOLEAN,
                        disableMonitor: true,
                        text: 'AABB 碰撞检测碰到 [SPRITE]',
                        arguments: {
                            SPRITE: { type: Scratch.ArgumentType.STRING, defaultValue: '本角色', menu: 'spriteMenu' }
                        }
                    },
                    {
                        opcode: 'aabbTouchingCloneVar',
                        blockType: Scratch.BlockType.BOOLEAN,
                        disableMonitor: true,
                        text: 'AABB 碰撞检测碰到 [VAR] = [VAL] 的 [SPR] 克隆体',
                        arguments: {
                            VAR: { type: Scratch.ArgumentType.STRING, menu: 'vars' },
                            VAL: { type: Scratch.ArgumentType.STRING, defaultValue: '10' },
                            SPR: { type: Scratch.ArgumentType.STRING, menu: 'sprites' }
                        }
                    },
                    {
                        opcode: 'touchCloneVar',
                        blockType: Scratch.BlockType.BOOLEAN,
                        disableMonitor: true,
                        text: '碰到 [SPR] 的 [VAR] [OP] [VAL] 的克隆体',
                        arguments: {
                            SPR: { type: Scratch.ArgumentType.STRING, menu: 'sprites' },
                            VAR: { type: Scratch.ArgumentType.STRING, menu: 'vars' },
                            OP: { type: Scratch.ArgumentType.STRING, menu: 'ops', defaultValue: '等于' },
                            VAL: { type: Scratch.ArgumentType.STRING, defaultValue: '10' }
                        }
                    },
                    label('运动'),
                    {
                        opcode: 'moveDir',
                        blockType: Scratch.BlockType.COMMAND,
                        text: '向 [DIR] 方向移动 [STEP] 步',
                        arguments: {
                            DIR: { type: Scratch.ArgumentType.ANGLE, defaultValue: 90 },
                            STEP: { type: Scratch.ArgumentType.NUMBER, defaultValue: 10 }
                        }
                    },
                    {
                        opcode: 'circleMotion',
                        blockType: Scratch.BlockType.COMMAND,
                        text: '以圆心 x [CX] y [CY] 半径 [R] [MODE] [ANGLE] 度',
                        arguments: {
                            CX: { type: Scratch.ArgumentType.NUMBER, defaultValue: 0 },
                            CY: { type: Scratch.ArgumentType.NUMBER, defaultValue: 0 },
                            R: { type: Scratch.ArgumentType.NUMBER, defaultValue: 100 },
                            MODE: { type: Scratch.ArgumentType.STRING, menu: 'circleMode', defaultValue: 'cw' },
                            ANGLE: { type: Scratch.ArgumentType.NUMBER, defaultValue: 90 }
                        }
                    },
                    label('数学'),
                    {
                        opcode: 'roundToDecimal',
                        blockType: Scratch.BlockType.REPORTER,
                        disableMonitor: true,
                        text: '将 [NUM] 四舍五入到小数点后第 [DECIMAL] 位',
                        arguments: {
                            NUM: { type: Scratch.ArgumentType.NUMBER, defaultValue: 3.14159 },
                            DECIMAL: { type: Scratch.ArgumentType.NUMBER, defaultValue: 2 }
                        }
                    },
                    label('最近的克隆体'),
                    {
                        opcode: 'pointTowardsNearestClone',
                        blockType: Scratch.BlockType.COMMAND,
                        text: '面向离 [SPRITE] 最近的 [TARGET] 的克隆体',
                        arguments: {
                            SPRITE: { type: Scratch.ArgumentType.STRING, defaultValue: '本角色', menu: 'spriteMenu' },
                            TARGET: { type: Scratch.ArgumentType.STRING, defaultValue: '没有角色', menu: 'targetMenu' }
                        }
                    },
                    {
                        opcode: 'getNearestCloneInfo',
                        blockType: Scratch.BlockType.REPORTER,
                        disableMonitor: true,
                        text: '离 [SPRITE] 最近的 [TARGET] 克隆体的 [PROPERTY]',
                        arguments: {
                            SPRITE: { type: Scratch.ArgumentType.STRING, defaultValue: '本角色', menu: 'spriteMenu' },
                            TARGET: { type: Scratch.ArgumentType.STRING, defaultValue: '没有角色', menu: 'targetMenu' },
                            PROPERTY: { type: Scratch.ArgumentType.STRING, defaultValue: 'x坐标', menu: 'propertyMenu' }
                        }
                    },
                    {
                        opcode: 'getDistanceToNearestClone',
                        blockType: Scratch.BlockType.REPORTER,
                        disableMonitor: true,
                        text: '到离 [SPRITE] 最近的 [TARGET] 克隆体的距离',
                        arguments: {
                            SPRITE: { type: Scratch.ArgumentType.STRING, defaultValue: '本角色', menu: 'spriteMenu' },
                            TARGET: { type: Scratch.ArgumentType.STRING, defaultValue: '没有角色', menu: 'targetMenu' }
                        }
                    }
                ],
                menus: {
                    lists: { acceptReporters: true, items: '_getListNames' },
                    sprites: { acceptReporters: false, items: '_getSpriteNames' },
                    vars: { acceptReporters: true, items: '_getAllVarWithTeam' },
                    ops: { acceptReporters: false, items: ['大于', '小于', '等于', '不等于', '大于等于', '小于等于'] },
                    stats: { acceptReporters: false, items: ['最小值', '最大值'] },
                    circleMode: {
                        acceptReporters: false,
                        items: [
                            { text: '右旋转', value: 'cw' },
                            { text: '左旋转', value: 'ccw' },
                            { text: '到角度', value: 'to' }
                        ]
                    },
                    spriteMenu: { acceptReporters: true, items: 'getSpriteMenuItems' },
                    cloneSpriteMenu: { acceptReporters: true, items: 'getCloneSpriteMenuItems' },
                    targetMenu: { acceptReporters: true, items: 'getTargetMenuItems' },
                    propertyMenu: { acceptReporters: false, items: ['x坐标', 'y坐标', '面向角度', '距离', '造型编号', '大小', '队伍编号', '克隆数据'] },
                    touchTargetMenu: { acceptReporters: true, items: 'getTouchTargetItems' },
                    broadcasts: { acceptReporters: true, items: '_getBroadcastNames' }
                }
            };
        }
        _getTargetTeam(target) {
            if (!target) return 0;
            const cached = this._teamOf.get(target);
            if (cached !== undefined) return cached;
            if (!target.variables) return 0;
            const v = target.variables[TEAM_VAR_NAME];
            const team = v ? Cast.toNumber(v.value) : 0;
            this._teamOf.set(target, team);
            return team;
        }
        _setTargetTeam(target, teamNum) {
            if (!target || !target.variables || target.isStage) return;
            const value = Cast.toNumber(teamNum);
            this._teamOf.set(target, value);
            const existing = target.variables[TEAM_VAR_NAME];
            if (existing) {
                existing.value = value;
                return;
            }
            if (value === 0) return;
            target.variables[TEAM_VAR_NAME] = { value, type: '', isCloud: false };
        }
        _isTouchingTeam(self, wantTeam) {
            if (!self || self.isStage) return false;
            const team = Cast.toNumber(wantTeam);
            if (!team) return false;
            const targets = runtime.targets;
            const teamOf = this._teamOf;
            const boxSelf = this._getBox(self);
            if (!boxSelf) return false;
            const sx = Number(self.x), sy = Number(self.y);
            const sL = sx - boxSelf.left, sR = sx + boxSelf.right;
            const sB = sy - boxSelf.down, sT = sy + boxSelf.up;
            for (let i = 0; i < targets.length; i++) {
                const t = targets[i];
                if (!t || t === self || t.isStage || t.isDisposed) continue;
                if (t.visible === false) continue;
                let tm = teamOf.get(t);
                if (tm === undefined) {
                    const tv = t.variables && t.variables[TEAM_VAR_NAME];
                    if (!tv) continue;
                    tm = Cast.toNumber(tv.value);
                    teamOf.set(t, tm);
                }
                if (tm !== team) continue;
                const bb = this._getBox(t);
                if (!bb) continue;
                const tx = Number(t.x), ty = Number(t.y);
                if (!(tx === tx) || !(ty === ty)) continue;
                if (sR <= tx - bb.left || tx + bb.right <= sL) continue;
                if (sT <= ty - bb.down || ty + bb.up <= sB) continue;
                if (this._touch(self, t)) return true;
            }
            return false;
        }
        setTeam(args, util) { this._setTargetTeam(util.target, args.TEAM); }
        getTeam(_, util) { return this._getTargetTeam(util.target); }
        isTouchTeam(args, util) { return this._isTouchingTeam(util.target, args.TEAM); }
        _getBox(target) {
            if (!target || target.isStage) return null;
            const sprite = target.sprite;
            if (!sprite || !Array.isArray(sprite.costumes) || sprite.costumes.length === 0) return null;
            const rawSize = Number(target.size);
            const size = rawSize === rawSize ? rawSize : 0;
            if (size === 0) return null;
            const costumeIdx = target.currentCostume | 0;
            let idx = costumeIdx;
            if (idx < 0) idx = 0;
            else if (idx >= sprite.costumes.length) idx = sprite.costumes.length - 1;
            const costume = sprite.costumes[idx];
            const csize = costume && costume.size;
            if (!csize || csize.length < 2) return null;
            const style = target.rotationStyle;
            const noRotate = style === 'left-right' || style === "don't rotate" || style === 'donotrotate';
            let dirKey = 0;
            if (!noRotate) {
                const d = Number(target.direction);
                dirKey = d === d ? (d | 0) : 0;
            }
            let cached = target.__sudBox;
            if (cached === undefined) cached = this._boxCache.get(target);
            if (cached !== undefined && cached.costume === costume && cached.size === size &&
                cached.dir === dirKey && cached.cw === csize[0] && cached.ch === csize[1]) {
                return cached;
            }
            const res = Number(costume.bitmapResolution);
            const bmp = res > 0 ? res : 1;
            const cw = Number(csize[0]) / bmp;
            const ch = Number(csize[1]) / bmp;
            if (!(cw > 0) || !(ch > 0)) return null;
            let cx = Number(costume.rotationCenterX) / bmp;
            let cy = Number(costume.rotationCenterY) / bmp;
            if (!(cx === cx) || !(cy === cy)) { cx = cw / 2; cy = ch / 2; }
            const k = Math.abs(size) / 100;
            const rad = dirKey * Math.PI / 180;
            const cos = Math.cos(rad);
            const sin = Math.sin(rad);
            const u1 = -cx, u2 = cw - cx;
            const v1 = -cy, v2 = ch - cy;
            let xMax = -Infinity, xMin = Infinity;
            let yMax = -Infinity, yMin = Infinity;
            for (let i = 0; i < 4; i++) {
                const u = (i & 1) ? u2 : u1;
                const v = (i & 2) ? v2 : v1;
                const px = u * cos - v * sin;
                const py = -(u * sin + v * cos);
                if (px > xMax) xMax = px;
                if (px < xMin) xMin = px;
                if (py > yMax) yMax = py;
                if (py < yMin) yMin = py;
            }
            const box = {
                costume,
                size,
                dir: dirKey,
                cw: csize[0],
                ch: csize[1],
                left: -xMin * k,
                right: xMax * k,
                up: yMax * k,
                down: -yMin * k
            };
            try { target.__sudBox = box; } catch (e) { this._boxCache.set(target, box); }
            return box;
        }
        _boxOverlap(a, b) {
            const ba = this._getBox(a);
            if (!ba) return false;
            const bb = this._getBox(b);
            if (!bb) return false;
            const ax = Number(a.x), ay = Number(a.y);
            const bx = Number(b.x), by = Number(b.y);
            if (!(ax === ax) || !(ay === ay) || !(bx === bx) || !(by === by)) return false;
            if (ax + ba.right <= bx - bb.left || bx + bb.right <= ax - ba.left) return false;
            if (ay + ba.up <= by - bb.down || by + bb.up <= ay - ba.down) return false;
            return true;
        }
        _touch(a, b) {
            if (!a || !b || a === b) return false;
            if (a.isStage || b.isStage || a.isDisposed || b.isDisposed) return false;
            if (a.visible === false || b.visible === false) return false;
            if (!this._boxOverlap(a, b)) return false;
            return this._refineTouch(a, b);
        }
        _refineTouch(a, b) {
            const renderer = runtime.renderer;
            if (renderer && typeof renderer.isTouchingDrawables === 'function' &&
                typeof a.drawableID === 'number' && typeof b.drawableID === 'number') {
                try {
                    return !!renderer.isTouchingDrawables(a.drawableID, [b.drawableID]);
                } catch (e) {
                }
            }
            return true;
        }
        _scanTouching(self, list, refine, visit, clonesOnly) {
            const ba = this._getBox(self);
            if (!ba) return null;
            const ax = Number(self.x);
            const ay = Number(self.y);
            if (!(ax === ax) || !(ay === ay)) return null;
            const aL = ax - ba.left, aR = ax + ba.right;
            const aB = ay - ba.down, aT = ay + ba.up;
            for (let i = 0; i < list.length; i++) {
                const t = list[i];
                if (!t || t === self || t.isStage || t.isDisposed === true) continue;
                if (t.visible === false) continue;
                if (clonesOnly && t.isOriginal !== false) continue;
                const bb = this._getBox(t);
                if (!bb) continue;
                const tx = Number(t.x), ty = Number(t.y);
                if (!(tx === tx) || !(ty === ty)) continue;
                if (aR <= tx - bb.left || tx + bb.right <= aL) continue;
                if (aT <= ty - bb.down || ty + bb.up <= aB) continue;
                if (refine && !this._refineTouch(self, t)) continue;
                if (!visit || visit(t)) return t;
            }
            return null;
        }
        _resolveSource(arg, util) {
            const name = Cast.toString(arg);
            if (!name || name === '本角色') return util.target;
            return this._getSpriteTarget(name);
        }
        _touchingMouse(target) {
            if (!target || target.isStage) return false;
            try {
                if (typeof target.isTouchingObject === 'function') {
                    return !!target.isTouchingObject('_mouse_');
                }
            } catch (e) {  }
            const mouse = runtime.ioDevices && runtime.ioDevices.mouse;
            if (!mouse || typeof target.isTouchingPoint !== 'function') return false;
            let sx, sy;
            try {
                sx = typeof mouse.getScratchX === 'function' ? mouse.getScratchX() : NaN;
                sy = typeof mouse.getScratchY === 'function' ? mouse.getScratchY() : NaN;
            } catch (e) { return false; }
            if (!(sx === sx) || !(sy === sy)) return false;
            try { if (target.isTouchingPoint(sx, sy)) return true; } catch (e) {  }
            try { if (target.isTouchingPoint({ x: sx, y: sy })) return true; } catch (e) {  }
            return false;
        }
        _getClientMouse() {
            const mouse = runtime.ioDevices && runtime.ioDevices.mouse;
            if (!mouse) return null;
            let x, y;
            try {
                x = typeof mouse.getClientX === 'function' ? mouse.getClientX() : mouse.getX();
                y = typeof mouse.getClientY === 'function' ? mouse.getClientY() : mouse.getY();
            } catch (e) { return null; }
            x = Number(x); y = Number(y);
            if (!(x === x) || !(y === y)) return null;
            return { x, y };
        }
        _getTargetByDrawableID(id) {
            const cache = this._drawableMap;
            const targets = runtime.targets;
            if (cache === null || cache.size !== targets.length || Date.now() - cache.at > 100) {
                const map = new Map();
                for (let i = 0; i < targets.length; i++) {
                    const t = targets[i];
                    if (t && typeof t.drawableID === 'number') map.set(t.drawableID, t);
                }
                this._drawableMap = { map, size: targets.length, at: Date.now() };
            }
            return this._drawableMap.map.get(id) || null;
        }
        aabbTouchingSprite(args, util) {
            const self = util.target;
            if (!self || self.isStage) return false;
            const name = Cast.toString(args.SPRITE);
            if (!name || name === '本角色' || name === '（无角色）') {
                const list = (self.sprite && self.sprite.clones) || EMPTY_LIST;
                return !!this._scanTouching(self, list, false, null, false);
            }
            return !!this._scanTouching(self, this._getCloneList(name), false, null, false);
        }
        aabbTouchingCloneVar(args, util) {
            const self = util.target;
            if (!self || self.isStage) return false;
            const spriteName = Cast.toString(args.SPR);
            const varName = Cast.toString(args.VAR);
            if (!spriteName || spriteName === '（无角色）') return false;
            if (!varName || varName === '（无变量）') return false;
            const targetVal = Cast.toString(args.VAL);
            const list = this._getCloneList(spriteName);
            const self_ = this;
            return !!this._scanTouching(self, list, false, (t) => {
                let val;
                if (varName === '队伍编号') {
                    val = self_._getTargetTeam(t);
                } else if (varName === '克隆数据') {
                    val = self_._getCloneData(t);
                } else {
                    const vObj = self_._getVarObject(t, varName);
                    if (!vObj) return false;
                    val = vObj.value;
                }
                if (val === null || val === undefined) return false;
                return Cast.toString(val) === targetVal;
            }, true);
        }
        _getVarObject(target, name) {
            if (!target || !target.variables || !name) return null;
            let map = this._varCache.get(target);
            if (!map) {
                map = new Map();
                this._varCache.set(target, map);
            }
            const hit = map.get(name);
            if (hit) {
                const current = target.variables[hit.id];
                if (current === hit.obj && hit.obj.name === name) return hit.obj;
                map.delete(name);
            }
            const vars = target.variables;
            for (const id in vars) {
                const v = vars[id];
                if (v && v.name === name && v.type !== 'list') {
                    map.set(name, { id, obj: v });
                    return v;
                }
            }
            return null;
        }
        _getVar(target, name) {
            if (name === '队伍编号') return this._getTargetTeam(target);
            if (name === '克隆数据') return this._getCloneData(target);
            const v = this._getVarObject(target, name);
            return v ? v.value : null;
        }
        _setVar(target, name, value) {
            if (name === '队伍编号') { this._setTargetTeam(target, value); return true; }
            if (name === '克隆数据') { this._setCloneData(target, value); return true; }
            const v = this._getVarObject(target, name);
            if (!v) return false;
            v.value = value;
            return true;
        }
        addVarToTouchingClone(args, util) {
            const self = util.target;
            if (!self || self.isStage) return;
            const spriteName = Cast.toString(args.SPR);
            const varName = Cast.toString(args.VAR);
            if (spriteName === '（无角色）' || varName === '（无变量）') return;
            const addVal = Cast.toNumber(args.VAL);
            const hit = this._scanTouching(self, this._getCloneList(spriteName), true, null, true);
            if (!hit) return;
            const oldValue = Cast.toNumber(this._getVar(hit, varName));
            this._setVar(hit, varName, oldValue + addVal);
        }
        touchCloneVar(args, util) {
            const self = util.target;
            if (!self || self.isStage) return false;
            const spriteName = Cast.toString(args.SPR);
            const varName = Cast.toString(args.VAR);
            if (spriteName === '（无角色）' || varName === '（无变量）') return false;
            const list = this._getCloneList(spriteName);
            const self_ = this;
            return !!this._scanTouching(self, list, true, (c) => {
                const v = self_._getVar(c, varName);
                return v !== null && self_._compare(v, args.OP, args.VAL);
            }, true);
        }
        _setCloneData(target, data) {
            if (!target || target.isStage) return;
            this._cloneData.set(target, Cast.toString(data));
        }
        _getCloneData(target) {
            if (!target || target.isStage) return '';
            const v = this._cloneData.get(target);
            if (v !== undefined) return v;
            const stack = this._pendingSpawns;
            if (stack.length !== 0 && target.isOriginal === false) {
                const sprite = target.sprite;
                for (let i = stack.length - 1; i >= 0; i--) {
                    if (stack[i].sprite === sprite) return stack[i].data;
                }
            }
            return '';
        }
        getMyCloneData(args, util) {
            return this._getCloneData(util.target);
        }
        _ensureSpawnHook() {
            const orig = runtime.startHats;
            if (typeof orig !== 'function') return false;
            if (orig === this._startHatsWrapped) return true;
            const self = this;
            const wrapped = function (opcode, fields, target) {
                if (self._pendingSpawns.length !== 0 && opcode === 'control_start_as_clone') {
                    self._applyPendingSpawn(target);
                }
                return orig.call(this, opcode, fields, target);
            };
            this._startHatsWrapped = wrapped;
            try {
                runtime.startHats = wrapped;
            } catch (e) {
                this._startHatsWrapped = null;
                return false;
            }
            return true;
        }
        _applyPendingSpawn(target) {
            if (!target || target.isOriginal !== false) return;
            const stack = this._pendingSpawns;
            const sprite = target.sprite;
            let i = stack.length - 1;
            while (i >= 0) {
                const p = stack[i];
                if (!p.consumed && p.sprite === sprite) break;
                i--;
            }
            if (i < 0) return;
            const pending = stack[i];
            pending.consumed = true;
            pending.clone = target;
            if (pending.setPosition) {
                try { target.setXY(pending.x, pending.y); } catch (e) {  }
            }
            if (pending.team !== 0 && this._getTargetTeam(target) !== pending.team) {
                this._setTargetTeam(target, pending.team);
            }
            if (pending.data !== '') this._setCloneData(target, pending.data);
        }
        _findNewClone(sprite, beforeLen) {
            const clones = sprite.clones;
            if (clones.length <= beforeLen) return null;
            for (let i = beforeLen; i < clones.length; i++) {
                const c = clones[i];
                if (c && c.isOriginal === false) return c;
            }
            return null;
        }
        _createClone(sourceArg, util, x, y, data, setPosition) {
            const raw = Cast.toString(sourceArg);
            let source;
            let spriteName;
            if (!raw || raw === '本角色') {
                source = util.target;
                spriteName = source && source.sprite && source.sprite.name;
            } else {
                spriteName = raw;
                source = this._getSpriteTarget(raw);
            }
            if (!source || !spriteName || source.isStage) return null;
            const sprite = source.sprite;
            if (!sprite || !Array.isArray(sprite.clones)) return null;
            this._ensureSpawnHook();
            const beforeLen = sprite.clones.length;
            const pool = this._spawnFree;
            const pending = pool.length !== 0 ? pool.pop() : {};
            pending.sprite = sprite;
            pending.data = data === undefined || data === null ? '' : Cast.toString(data);
            pending.team = this._getTargetTeam(source);
            pending.x = Cast.toNumber(x);
            pending.y = Cast.toNumber(y);
            pending.setPosition = !!setPosition;
            pending.consumed = false;
            pending.clone = null;
            const stack = this._pendingSpawns;
            stack.push(pending);
            let failed = false;
            try {
                const control = runtime.ext_scratch3_control;
                const requester = util && util.target && !util.target.isStage ? util.target : source;
                if (control && typeof control._createClone === 'function') {
                    control._createClone(spriteName, requester);
                } else {
                    const origin = this._getSpriteTarget(spriteName) || source;
                    const made = typeof origin.makeClone === 'function' ? origin.makeClone() : null;
                    if (!made) {
                        if (typeof sprite.createClone === 'function') sprite.createClone();
                    } else {
                        if (typeof runtime.addTarget === 'function') runtime.addTarget(made);
                        if (typeof made.goBehindOther === 'function') made.goBehindOther(origin);
                    }
                }
            } catch (e) {
                console.warn('[更多积木] 克隆创建失败:', e);
                failed = true;
            } finally {
                if (stack.length !== 0 && stack[stack.length - 1] === pending) {
                    stack.pop();
                } else {
                    const i = stack.indexOf(pending);
                    if (i !== -1) stack.splice(i, 1);
                }
            }
            let newClone = pending.clone;
            if (!newClone) {
                newClone = this._findNewClone(sprite, beforeLen);
                if (!newClone) {
                    this._releaseSpawn(pending);
                    return null;
                }
                if (pending.setPosition) {
                    try { newClone.setXY(pending.x, pending.y); } catch (e) {  }
                }
                if (pending.team !== 0 && this._getTargetTeam(newClone) !== pending.team) {
                    this._setTargetTeam(newClone, pending.team);
                }
                if (pending.data !== '') this._setCloneData(newClone, pending.data);
            }
            this._releaseSpawn(pending);
            return failed ? null : newClone;
        }
        _releaseSpawn(pending) {
            pending.sprite = null;
            pending.clone = null;
            pending.data = '';
            const pool = this._spawnFree;
            if (pool.length < 16) pool.push(pending);
        }
        createCloneAt(args, util) {
            this._createClone(args.SPRITE, util, args.X, args.Y, '', true);
        }
        createCloneWithData(args, util) {
            this._createClone(args.SPRITE, util, args.X, args.Y, args.DATA, true);
        }
        createCloneWithDataOnly(args, util) {
            this._createClone(args.SPRITE, util, 0, 0, args.DATA, false);
        }
        _getBroadcastNames() {
            const names = [];
            const stage = runtime.getTargetForStage();
            if (stage && stage.variables) {
                for (const id in stage.variables) {
                    const v = stage.variables[id];
                    if (v && v.type === 'broadcast_msg' && v.name && !names.includes(v.name)) names.push(v.name);
                }
            }
            return names.length ? names : ['消息1'];
        }
        _readArg(blocks, block, name) {
            const f = block.fields && block.fields[name];
            if (f && f.value !== undefined && f.value !== null) return String(f.value);
            const input = block.inputs && block.inputs[name];
            if (!input) return null;
            const shadowId = input.shadow;
            if (!shadowId) return null;
            if (input.block && input.block !== shadowId) return null;
            const shadow = blocks.getBlock(shadowId);
            if (!shadow || !shadow.fields) return null;
            for (const key in shadow.fields) {
                const v = shadow.fields[key];
                if (v && v.value !== undefined && v.value !== null && v.value !== '') return String(v.value);
            }
            return null;
        }
        _scriptInfoFor(target) {
            const sprite = target && target.sprite;
            if (!sprite) return null;
            const now = Date.now();
            let info = this._scriptInfoCache.get(sprite);
            if (info && now - info.at < 500) return info;
            const standard = new Set();
            let safe = true;
            let wildcard = false;
            const blocks = target.blocks;
            const scripts = blocks && blocks._scripts;
            if (!blocks) {
            } else if (!Array.isArray(scripts) || typeof blocks.getBlock !== 'function') {
                safe = false;
                wildcard = true;
            } else {
                try {
                    for (let i = 0; i < scripts.length; i++) {
                        const b = blocks.getBlock(scripts[i]);
                        if (!b || !b.opcode) continue;
                        if (b.opcode === 'event_whenbroadcastreceived') {
                            const value = this._readArg(blocks, b, 'BROADCAST_OPTION');
                            if (value === null) {
                                safe = false;
                            } else {
                                standard.add(value);
                                const f = b.fields && b.fields.BROADCAST_OPTION;
                                if (f && f.id) standard.add(f.id);
                            }
                        }
                    }
                } catch (e) {
                    safe = false;
                    wildcard = true;
                }
            }
            info = { at: now, safe, wildcard, standard };
            this._scriptInfoCache.set(sprite, info);
            return info;
        }
        _getReceiverIndex() {
            const now = Date.now();
            const idx = this._receiverIndex;
            if (idx && now - idx.at < 500) return idx;
            const standard = new Set();
            let safe = true;
            let wildcard = false;
            const targets = runtime.targets;
            for (let i = 0; i < targets.length; i++) {
                const t = targets[i];
                if (!t || t.isDisposed) continue;
                if (t.isOriginal === false) continue;
                const info = this._scriptInfoFor(t);
                if (!info) { safe = false; wildcard = true; continue; }
                if (!info.safe) safe = false;
                if (info.wildcard) wildcard = true;
                if (info.standard.size) { for (const n of info.standard) standard.add(n); }
            }
            this._receiverIndex = { at: now, standard, safe, wildcard };
            return this._receiverIndex;
        }
        _broadcastVarId(name) {
            const now = Date.now();
            let cache = this._bcastIdCache;
            if (!cache || now - cache.at > 1000) {
                const map = new Map();
                const stage = runtime.getTargetForStage();
                if (stage && stage.variables) {
                    const vars = stage.variables;
                    for (const id in vars) {
                        const v = vars[id];
                        if (v && v.type === 'broadcast_msg' && v.name) map.set(v.name, id);
                    }
                }
                cache = this._bcastIdCache = { at: now, map };
            }
            return cache.map.get(name) || null;
        }
        _hasStandardReceiver(message) {
            const idx = this._getReceiverIndex();
            if (!idx.safe) return true;
            if (idx.standard.has(message)) return true;
            const id = this._broadcastVarId(message);
            return id ? idx.standard.has(id) : false;
        }
        broadcastWithData(args, util) {
            const message = Cast.toString(args.MESSAGE);
            if (!message) return;
            const data = Cast.toString(args.DATA);
            if (this._hasStandardReceiver(message)) {
                try {
                    const threads = runtime.startHats('event_whenbroadcastreceived', { BROADCAST_OPTION: message });
                    if (Array.isArray(threads)) {
                        for (let i = 0; i < threads.length; i++) {
                            const t = threads[i];
                            if (!t) continue;
                            t[DATA_KEY] = data;
                            if (t.target) this._lastData.set(t.target, data);
                        }
                    }
                } catch (e) {
                }
            }
        }
        getReceivedData(args, util) {
            const thread = util && util.thread;
            if (thread && Object.prototype.hasOwnProperty.call(thread, DATA_KEY)) {
                return thread[DATA_KEY];
            }
            if (util && util.target) {
                const v = this._lastData.get(util.target);
                if (v !== undefined) return v;
            }
            return '';
        }
        restartProject() {
            try {
                const vm = Scratch.vm;
                if (vm && typeof vm.greenFlag === 'function') {
                    vm.greenFlag();
                    return;
                }
                if (runtime) {
                    if (typeof runtime.stopAll === 'function') runtime.stopAll();
                    if (typeof runtime.greenFlag === 'function') runtime.greenFlag();
                }
            } catch (e) {
                console.warn('[更多积木] 重新运行作品失败:', e);
            }
        }
        _getAllSpriteNames() {
            const now = Date.now();
            const cache = this._spriteNameCache;
            if (cache && cache.version === this._targetsVersion && now - cache.at < 300) {
                return cache.names;
            }
            const set = new Set();
            const targets = runtime.targets;
            for (let i = 0; i < targets.length; i++) {
                const t = targets[i];
                if (t && !t.isStage && t.sprite && t.sprite.name) set.add(t.sprite.name);
            }
            const names = Array.from(set);
            this._spriteNameSet = set;
            this._spriteNameCache = { version: this._targetsVersion, at: now, names };
            return names;
        }
        updateSpriteList() {
            this.spriteNames = this._getAllSpriteNames();
        }
        _getSpriteNames() {
            const names = this._getAllSpriteNames();
            return names.length ? names.slice() : ['（无角色）'];
        }
        getSpriteMenuItems() {
            const names = this._getAllSpriteNames();
            if (names.length === 0) return ['本角色'];
            return ['本角色', ...names];
        }
        getCloneSpriteMenuItems() {
            const names = this._getAllSpriteNames();
            return names.length > 0 ? names.slice() : ['（无角色）'];
        }
        getTargetMenuItems() {
            const names = this._getAllSpriteNames();
            if (names.length === 0) return ['没有角色'];
            return ['没有角色', ...names];
        }
        getTouchTargetItems() {
            const names = this._getAllSpriteNames();
            return ['鼠标指针', '舞台边缘', '本角色的克隆体', ...names];
        }
        _getListNames() {
            const names = [];
            const seen = new Set();
            const collect = (target) => {
                if (!target || !target.variables) return;
                const vars = target.variables;
                for (const id in vars) {
                    const v = vars[id];
                    if (v && v.type === 'list' && v.name && !seen.has(v.name)) {
                        seen.add(v.name);
                        names.push(v.name);
                    }
                }
            };
            collect(runtime.getEditingTarget ? runtime.getEditingTarget() : null);
            collect(runtime.getTargetForStage());
            return names.length ? names : [{ text: '无列表', value: '（无列表）' }];
        }
        _getAllVarWithTeam() {
            const base = this._getPrivateVarNames();
            return ['队伍编号', ...base];
        }
        _getPrivateVarNames() {
            const names = [];
            const seen = new Set();
            const stage = runtime.getTargetForStage();
            const global = new Set();
            if (stage && stage.variables) {
                const vars = stage.variables;
                for (const id in vars) {
                    const v = vars[id];
                    if (v && v.name && v.type !== 'list') global.add(v.name);
                }
            }
            const targets = runtime.targets;
            for (let i = 0; i < targets.length; i++) {
                const t = targets[i];
                if (!t || t.isStage || !t.variables) continue;
                const vars = t.variables;
                for (const id in vars) {
                    const v = vars[id];
                    if (!v || !v.name || v.isCloud || v.type === 'list') continue;
                    if (v.name === TEAM_VAR_NAME) continue;
                    if (global.has(v.name) || seen.has(v.name)) continue;
                    seen.add(v.name);
                    names.push(v.name);
                }
            }
            return names.length ? names : ['（无变量）'];
        }
        _findList(name) {
            if (!name || name === '（无列表）') return null;
            const cached = this._listCache.get(name);
            if (cached) {
                const owner = cached.owner;
                if (owner && owner.variables && owner.variables[cached.id] === cached.var && cached.var.name === name) {
                    return cached.var;
                }
                this._listCache.delete(name);
            }
            const findIn = (target) => {
                if (!target || !target.variables) return null;
                const vars = target.variables;
                for (const id in vars) {
                    const v = vars[id];
                    if (v && v.name === name && v.type === 'list') {
                        this._listCache.set(name, { var: v, owner: target, id });
                        return v;
                    }
                }
                return null;
            };
            const editing = runtime.getEditingTarget ? runtime.getEditingTarget() : null;
            let found = findIn(editing) || findIn(runtime.getTargetForStage());
            if (found) return found;
            const targets = runtime.targets;
            for (let i = 0; i < targets.length; i++) {
                found = findIn(targets[i]);
                if (found) return found;
            }
            return null;
        }
        _getListValues(name) {
            const list = this._findList(name);
            if (!list || !Array.isArray(list.value)) return [];
            return list.value;
        }
        _findListOn(target, name) {
            if (!name || name === '（无列表）') return null;
            const vars = target && target.variables;
            if (vars) {
                for (const id in vars) {
                    const v = vars[id];
                    if (v && v.name === name && v.type === 'list') return v;
                }
            }
            const stage = runtime.getTargetForStage();
            if (stage && stage !== target && stage.variables) {
                for (const id in stage.variables) {
                    const v = stage.variables[id];
                    if (v && v.name === name && v.type === 'list') return v;
                }
            }
            return this._findList(name);
        }
        listStat(args) {
            const name = args.LIST;
            if (name === '（无列表）') return 0;
            const vals = this._getListValues(name);
            const n = vals.length;
            if (n === 0) return 0;
            const wantMax = args.STAT === '最大值';
            let best = wantMax ? -Infinity : Infinity;
            for (let i = 0; i < n; i++) {
                const v = vals[i];
                let x;
                if (typeof v === 'number') x = v;
                else if (v === '' || v === null || v === undefined) continue;
                else x = +v;
                if (x !== x) continue;
                if (wantMax ? x > best : x < best) best = x;
            }
            if (best === Infinity || best === -Infinity) return 0;
            return best;
        }
        nthItemContaining(args) {
            const name = args.LIST;
            if (name === '（无列表）') return '';
            const list = this._findList(name);
            if (!list || !Array.isArray(list.value)) return '';
            const arr = list.value;
            const n = arr.length;
            if (n === 0) return '';
            const k = Math.round(Cast.toNumber(args.N));
            if (!(k >= 1)) return '';
            const needle = Cast.toString(args.TEXT);
            if (needle === '') return k <= n ? arr[k - 1] : '';
            const len = needle.length;
            let numSafe = true;
            for (let i = 0; i < len; i++) {
                const c = needle.charCodeAt(i);
                if (!((c >= 48 && c <= 57) || c === 45 || c === 43 || c === 46 || c === 101 || c === 69 || c === 32)) {
                    numSafe = false;
                    break;
                }
            }
            let hits = 0;
            for (let i = 0; i < n; i++) {
                const v = arr[i];
                if (typeof v === 'string') {
                    if (v.length < len) continue;
                    if (v.indexOf(needle) !== -1) {
                        hits++;
                        if (hits === k) return v;
                    }
                    continue;
                }
                if (!numSafe) continue;
                const s = String(v);
                if (s.length < len) continue;
                if (s.indexOf(needle) !== -1) {
                    hits++;
                    if (hits === k) return v;
                }
            }
            return '';
        }
        splitText(args) {
            const text = Cast.toString(args.TEXT);
            const sep = Cast.toString(args.SEP);
            if (!text || !sep) return '';
            let parts;
            const memo = this._splitMemo;
            if (memo.text === text && memo.sep === sep) {
                parts = memo.parts;
            } else {
                parts = text.split(sep);
                memo.text = text;
                memo.sep = sep;
                memo.parts = parts;
            }
            const idx = Cast.toNumber(args.IDX) - 1;
            if (!(idx >= 0) || idx >= parts.length) return '';
            return parts[idx];
        }
        _compare(a, op, b) {
            switch (op) {
                case '大于': return Cast.compare(a, b) > 0;
                case '小于': return Cast.compare(a, b) < 0;
                case '等于': return Cast.compare(a, b) === 0;
                case '不等于': return Cast.compare(a, b) !== 0;
                case '大于等于': return Cast.compare(a, b) >= 0;
                case '小于等于': return Cast.compare(a, b) <= 0;
                default: return false;
            }
        }
        moveDir(args, util) {
            const target = util.target;
            if (!target || target.isStage) return;
            const step = Cast.toNumber(args.STEP);
            const dir = Cast.toNumber(args.DIR);
            const rad = (90 - dir) * Math.PI / 180;
            target.setXY(target.x + step * Math.cos(rad), target.y + step * Math.sin(rad));
        }
        circleMotion(args, util) {
            const target = util.target;
            if (!target || target.isStage) return;
            const cx = Cast.toNumber(args.CX);
            const cy = Cast.toNumber(args.CY);
            const radius = Cast.toNumber(args.R);
            const dx = target.x - cx;
            const dy = target.y - cy;
            let newRad;
            if (dx === 0 && dy === 0) newRad = 0;
            else if (args.MODE === 'cw') newRad = Math.atan2(dy, dx) - (Cast.toNumber(args.ANGLE) * Math.PI / 180);
            else if (args.MODE === 'ccw') newRad = Math.atan2(dy, dx) + (Cast.toNumber(args.ANGLE) * Math.PI / 180);
            else newRad = (90 - Cast.toNumber(args.ANGLE)) * Math.PI / 180;
            target.setXY(cx + radius * Math.cos(newRad), cy + radius * Math.sin(newRad));
        }
        roundToDecimal(args) {
            const value = Cast.toNumber(args.NUM);
            let decimal = Math.round(Cast.toNumber(args.DECIMAL));
            if (!(decimal === decimal)) return value;
            decimal = Math.min(15, Math.max(-15, decimal));
            const multiplier = Math.pow(10, decimal);
            const result = Math.round(value * multiplier) / multiplier;
            return result === result ? result : value;
        }
        _getSpriteTarget(name) {
            if (!name) return null;
            const cached = this._spriteTargetCache.get(name);
            if (cached && !cached.isDisposed && !cached.isStage && cached.isOriginal !== false &&
                cached.sprite && cached.sprite.name === name) {
                return cached;
            }
            if (cached) this._spriteTargetCache.delete(name);
            const targets = runtime.targets;
            for (let i = 0; i < targets.length; i++) {
                const t = targets[i];
                if (!t || t.isStage || t.isDisposed) continue;
                if (t.isOriginal === false) continue;
                if (!t.sprite || t.sprite.name !== name) continue;
                this._spriteTargetCache.set(name, t);
                return t;
            }
            for (let i = 0; i < targets.length; i++) {
                const t = targets[i];
                if (!t || t.isStage || t.isDisposed) continue;
                if (!t.sprite || t.sprite.name !== name) continue;
                return t;
            }
            try {
                if (typeof runtime.getSpriteTargetByName === 'function') {
                    return runtime.getSpriteTargetByName(name) || null;
                }
            } catch (e) {  }
            return null;
        }
        _getCloneList(spriteName) {
            if (!spriteName) return EMPTY_LIST;
            const owner = this._getSpriteTarget(spriteName);
            const sprite = owner && owner.sprite;
            if (!sprite || !Array.isArray(sprite.clones)) return EMPTY_LIST;
            return sprite.clones;
        }
        _getSpriteOf(arg, util) {
            const name = Cast.toString(arg);
            if (!name || name === '本角色') {
                const t = util && util.target;
                return (t && t.sprite) || null;
            }
            const owner = this._getSpriteTarget(name);
            return (owner && owner.sprite) || null;
        }
        _isOriginalTarget(target) {
            if (!target) return false;
            if (typeof target.isOriginal === 'boolean') return target.isOriginal;
            const sprite = target.sprite;
            const clones = sprite && sprite.clones;
            return !!(clones && clones.length > 0 && clones[0] === target);
        }
        isOriginal(_, util) {
            return this._isOriginalTarget(util && util.target);
        }
        getCloneCount(args, util) {
            const sprite = this._getSpriteOf(args.SPRITE, util);
            const clones = sprite && sprite.clones;
            if (!Array.isArray(clones)) return 0;
            const len = clones.length;
            if (len === 0) return 0;
            const first = clones[0];
            if (first && first.isOriginal !== false) return len - 1;
            let alive = 0;
            let originals = 0;
            for (let i = 0; i < len; i++) {
                const c = clones[i];
                if (!c || c.isDisposed) continue;
                alive++;
                if (c.isOriginal !== false) originals++;
            }
            return alive > originals ? alive - originals : 0;
        }
        _findNearestClone(source, targetSpriteName) {
            if (!source || !targetSpriteName || targetSpriteName === '没有角色') return null;
            const list = this._getCloneList(targetSpriteName);
            const sx = source.x;
            const sy = source.y;
            let nearest = null;
            let minDist = Infinity;
            for (let i = 0; i < list.length; i++) {
                const c = list[i];
                if (!c || c === source || c.isDisposed || c.isOriginal !== false) continue;
                const dx = c.x - sx;
                const dy = c.y - sy;
                const d = dx * dx + dy * dy;
                if (d < minDist) { minDist = d; nearest = c; }
            }
            if (!nearest) return null;
            return { clone: nearest, distance: Math.sqrt(minDist) };
        }
        pointTowardsNearestClone(args, util) {
            if (Cast.toString(args.TARGET) === '没有角色') return;
            const source = this._resolveSource(args.SPRITE, util);
            if (!source || source.isStage) return;
            const result = this._findNearestClone(source, Cast.toString(args.TARGET));
            if (!result) return;
            const dx = result.clone.x - source.x;
            const dy = result.clone.y - source.y;
            if (dx === 0 && dy === 0) return;
            source.setDirection(Math.atan2(dx, dy) * 180 / Math.PI);
        }
        getNearestCloneInfo(args, util) {
            const source = this._resolveSource(args.SPRITE, util);
            const result = this._findNearestClone(source, Cast.toString(args.TARGET));
            if (!result) return 0;
            const c = result.clone;
            switch (args.PROPERTY) {
                case 'x坐标': return c.x;
                case 'y坐标': return c.y;
                case '面向角度': return c.direction;
                case '距离': return result.distance;
                case '造型编号': return c.currentCostume + 1;
                case '大小': return c.size;
                case '队伍编号': return this._getTargetTeam(c);
                case '克隆数据': return this._getCloneData(c);
                default: return 0;
            }
        }
        getDistanceToNearestClone(args, util) {
            const source = this._resolveSource(args.SPRITE, util);
            const result = this._findNearestClone(source, Cast.toString(args.TARGET));
            return result ? result.distance : 999999;
        }
        repeatUntil(args, util) {
            const times = Cast.toNumber(args.TIMES);
            const frame = util.stackFrame;
            const thread = util.thread;
            let entry = null;
            let count;
            if (frame) {
                if (frame.loopCounter === undefined) frame.loopCounter = 0;
                count = frame.loopCounter;
            } else if (thread) {
                const key = typeof thread.peekStack === 'function' ? thread.peekStack() : 'loop';
                entry = this._loopCounters.get(thread);
                if (!entry || entry.key !== key) {
                    entry = { key, count: 0 };
                    this._loopCounters.set(thread, entry);
                }
                count = entry.count;
            } else {
                return;
            }
            if (count >= times || Cast.toBoolean(args.COND)) {
                if (frame) frame.loopCounter = 0;
                else if (entry) entry.count = 0;
                return;
            }
            count++;
            if (frame) frame.loopCounter = count;
            else if (entry) entry.count = count;
            util.startBranch(1, true);
        }
        isTouching(args, util) {
            const source = this._resolveSource(args.SPRITE, util);
            if (!source || source.isStage || source.isDisposed) return false;
            const targetName = Cast.toString(args.TARGET);
            if (targetName === '鼠标指针') return this._touchingMouse(source);
            if (targetName === '舞台边缘') {
                try { return !!source.isTouchingEdge(); } catch (e) { return false; }
            }
            if (targetName === '本角色的克隆体') {
                const targets = runtime.targets;
                const own = source.sprite && source.sprite.name;
                for (let i = 0; i < targets.length; i++) {
                    const c = targets[i];
                    if (!c || c === source || c.isStage || c.isDisposed) continue;
                    if (!c.sprite || c.sprite.name !== own) continue;
                    if (this._touch(source, c)) return true;
                }
                return false;
            }
            const targets = runtime.targets;
            for (let i = 0; i < targets.length; i++) {
                const t = targets[i];
                if (!t || t === source || t.isStage || t.isDisposed) continue;
                if (!t.sprite || t.sprite.name !== targetName) continue;
                if (this._touch(source, t)) return true;
            }
            return false;
        }
        isTouchingMouseNoCover(args, util) {
            const self = util.target;
            if (!self || self.isStage || self.visible === false) return false;
            if (!this._touchingMouse(self)) return false;
            const renderer = runtime.renderer;
            if (!renderer || typeof renderer.pick !== 'function' || typeof self.drawableID !== 'number') return true;
            const point = this._getClientMouse();
            if (!point) return true;
            let topId;
            try { topId = renderer.pick(point.x, point.y); } catch (e) { return true; }
            if (topId === self.drawableID) return true;
            const top = this._getTargetByDrawableID(topId);
            if (!top) return true;
            if (top.isStage) return true;
            return false;
        }
    }
    Scratch.extensions.register(new SuperUtilsAdvanced());
})(Scratch);