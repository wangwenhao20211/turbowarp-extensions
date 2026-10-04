// Name: 帧工具
// ID: frameTools
// Description: 提供每 N 帧触发、等待指定帧数、当帧更新等与帧相关的事件积木，以及帧率和帧计数报告。
// By: wangwenhao20211 <https://github.com/wangwenhao20211>
// License: MIT

(function (Scratch) {
  'use strict';

  if (!Scratch.extensions.unsandboxed) {
    throw new Error('“帧工具”需要以非沙盒模式运行（Run extension without sandbox）。');
  }

  const { Cast, BlockType, ArgumentType } = Scratch;
  const runtime = Scratch.vm.runtime;

  const FPS_SMOOTHING = 0.85;
  const MAX_SAMPLE_MS = 1000;

  let stepCount = 0;
  let resetOffset = 0;
  let fps = 0;
  let frameDelta = 0;
  let lastFrameTime = 0;

  /** 正在等待帧数的线程 */
  const waiters = [];

  /* ---------------------------------------------------------------
   * 监听器去重
   * 用 Symbol.for 在 runtime 上挂一个全局标记，保证：
   * - 同一页面内无论扩展被加载多少次，都只保留最新的一份监听器
   * - Symbol 属性不会被枚举，不会污染 runtime
   * ------------------------------------------------------------- */
  const LISTENERS_KEY = Symbol.for('frameTools.listeners');

  const previous = runtime[LISTENERS_KEY];
  if (previous) {
    runtime.off('BEFORE_EXECUTE', previous.beforeExecute);
    runtime.off('PROJECT_START', previous.projectStart);
    runtime.off('PROJECT_STOP_ALL', previous.projectStopAll);
  }

  function onBeforeExecute() {
    const now = performance.now();

    if (lastFrameTime > 0) {
      const delta = now - lastFrameTime;
      if (delta > 0 && delta < MAX_SAMPLE_MS) {
        frameDelta = delta;
        const instant = 1000 / delta;
        fps = fps === 0
          ? instant
          : fps * FPS_SMOOTHING + instant * (1 - FPS_SMOOTHING);
      }
    }
    lastFrameTime = now;
    stepCount++;

    // 唤醒已经等够帧数的线程
    if (waiters.length > 0) {
      const pending = waiters.slice();
      waiters.length = 0;
      for (let i = 0; i < pending.length; i++) {
        const w = pending[i];
        if (stepCount >= w.target) w.resolve();
        else waiters.push(w);
      }
    }

    // 每帧触发两个帽子积木
    runtime.startHats('frameTools_whenFrameUpdate');
    runtime.startHats('frameTools_everyFrames');
  }

  function onProjectStart() {
    stepCount = 0;
    resetOffset = 0;
    fps = 0;
    frameDelta = 0;
    lastFrameTime = performance.now();
  }

  function onProjectStopAll() {
    // 清空等待队列，避免旧 Promise 在项目重启后被错误唤醒
    waiters.length = 0;
  }

  runtime[LISTENERS_KEY] = {
    beforeExecute: onBeforeExecute,
    projectStart: onProjectStart,
    projectStopAll: onProjectStopAll
  };

  runtime.on('BEFORE_EXECUTE', onBeforeExecute);
  runtime.on('PROJECT_START', onProjectStart);
  runtime.on('PROJECT_STOP_ALL', onProjectStopAll);

  class FrameTools {
    getInfo() {
      return {
        id: 'frameTools',
        name: '帧工具',
        color1: '#ff4c4c',
        color2: '#e03c3c',
        color3: '#c22e2e',
        blocks: [
          {
            opcode: 'whenFrameUpdate',
            blockType: BlockType.HAT,
            text: '当帧更新',
            isEdgeActivated: false,
            // 每次触发前先停掉同名旧线程，避免重复循环累积
            shouldRestartExistingThreads: true
          },
          {
            opcode: 'everyFrames',
            blockType: BlockType.HAT,
            text: '每 [FRAMES] 帧',
            isEdgeActivated: false,
            shouldRestartExistingThreads: true,
            arguments: {
              FRAMES: {
                type: ArgumentType.NUMBER,
                defaultValue: 2
              }
            }
          },
          '---',
          {
            opcode: 'waitFrames',
            blockType: BlockType.COMMAND,
            text: '等待 [FRAMES] 帧',
            arguments: {
              FRAMES: {
                type: ArgumentType.NUMBER,
                defaultValue: 1
              }
            }
          },
          '---',
          {
            opcode: 'getFPS',
            blockType: BlockType.REPORTER,
            text: '当前帧率'
          },
          {
            opcode: 'getFrameDelta',
            blockType: BlockType.REPORTER,
            text: '帧间隔 (毫秒)'
          },
          {
            opcode: 'getFrameCount',
            blockType: BlockType.REPORTER,
            text: '总帧数'
          },
          '---',
          {
            opcode: 'resetFrameCount',
            blockType: BlockType.COMMAND,
            text: '重置帧计数'
          }
        ]
      };
    }

    /**
     * 当帧更新：每帧都被 startHats 触发一次。
     * 加 shouldRestartExistingThreads 后，即便脚本里有循环，也只会保留一份。
     */
    whenFrameUpdate() {
      return true;
    }

    /**
     * 每 N 帧：只在当前帧数能被 N 整除时返回 true。
     * 双保险：如果某些版本不检查 HAT 返回值，就用 stopThisScript() 兜底。
     */
    everyFrames(args, util) {
      const raw = Math.floor(Cast.toNumber(args.FRAMES));
      const n = Number.isFinite(raw) && raw >= 1 ? raw : 1;
      const shouldRun = stepCount % n === 0;
      if (!shouldRun) {
        try {
          if (util && util.thread && typeof util.thread.stopThisScript === 'function') {
            util.thread.stopThisScript();
          }
        } catch (e) {
          // 忽略版本差异
        }
      }
      return shouldRun;
    }

    /**
     * 等待指定帧数后继续执行
     */
    waitFrames(args) {
      const raw = Math.floor(Cast.toNumber(args.FRAMES));
      if (!Number.isFinite(raw) || raw <= 0) return;
      const target = stepCount + raw;
      return new Promise((resolve) => {
        waiters.push({ target, resolve });
      });
    }

    getFPS() {
      return Math.round(fps * 10) / 10;
    }

    getFrameDelta() {
      return Math.round(frameDelta * 100) / 100;
    }

    getFrameCount() {
      return stepCount - resetOffset;
    }

    resetFrameCount() {
      resetOffset = stepCount;
      fps = 0;
      frameDelta = 0;
      lastFrameTime = performance.now();
    }
  }

  Scratch.extensions.register(new FrameTools());
})(Scratch);