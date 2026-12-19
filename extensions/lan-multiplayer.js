// Name: 局域网联机（简化版）
// ID: lanmultiplayer
// Description: 通过 WebRTC 在局域网设备之间建立点对点连接并发送游戏消息。
// By: wangwenhao20211
// Original concept and protocol reference: Hiroya Kubo, turbowarp-webrtc
// License: MPL-2.0

(function (Scratch) {
  'use strict';

  if (!Scratch.extensions.unsandboxed) {
    throw new Error('局域网联机扩展必须以非沙盒方式运行。');
  }

  const EXTENSION_ID = 'lanmultiplayer';
  const HAT_OPCODE = EXTENSION_ID + '_whenReceive';
  const THREAD_CONTEXT = '__lanMultiplayerMessage';
  const CHANNEL_LABEL = 'tm-events';

  function encodeCode(kind, description) {
    const bytes = new TextEncoder().encode(JSON.stringify({
      version: 1,
      kind,
      description: description.toJSON()
    }));
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
  }

  function decodeCode(code) {
    const value = String(code).trim().replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(value.padEnd(Math.ceil(value.length / 4) * 4, '='));
    const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    if (parsed.version !== 1 || !['offer', 'answer'].includes(parsed.kind) ||
        !parsed.description || typeof parsed.description.type !== 'string') {
      throw new Error('配对码无效或版本不兼容。');
    }
    return parsed;
  }

  function waitForIce(connection) {
    if (connection.iceGatheringState === 'complete') return Promise.resolve();
    return new Promise((resolve, reject) => {
      let finished = false;
      const timer = setTimeout(() => {
        if (finished) return;
        finished = true;
        connection.removeEventListener('icegatheringstatechange', check);
        reject(new Error('等待网络候选地址超时，请检查网络后重试。'));
      }, 30000);
      const done = () => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        connection.removeEventListener('icegatheringstatechange', check);
        resolve();
      };
      const check = () => {
        if (connection.iceGatheringState === 'complete') done();
      };
      connection.addEventListener('icegatheringstatechange', check);
      check();
    });
  }

  function peerName(value) {
    return String(value ?? '').trim() || 'peer';
  }

  class LanSession {
    constructor() {
      this.peers = new Map();
      this.sequence = 0;
      this.latestMessage = null;
      this.localName = '玩家';
    }

    createPeer(name) {
      name = peerName(name);
      this.closePeer(name);
      // Public STUN helps peers discover reachable addresses. No TURN relay is configured.
      const connection = new RTCPeerConnection({
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun.cloudflare.com:3478' }
        ]
      });
      const record = { connection, channel: null, offer: '', answer: '', queue: [] };
      connection.ondatachannel = event => this.attachChannel(record, event.channel);
      this.peers.set(name, record);
      return record;
    }

    attachChannel(record, channel) {
      if (channel.label !== CHANNEL_LABEL) {
        channel.close();
        return;
      }
      record.channel = channel;
      channel.onopen = () => {
        while (record.queue.length && channel.readyState === 'open') {
          channel.send(record.queue.shift());
        }
      };
      channel.onmessage = event => {
        let message;
        try {
          message = JSON.parse(event.data);
        } catch {
          return;
        }
        if (!message || message.version !== 1 || typeof message.type !== 'string') return;
        this.latestMessage = {
          type: message.type,
          payload: message.payload,
          sender: message.sender || 'peer',
          peer: [...this.peers.entries()].find(([, item]) => item === record)?.[0] || ''
        };
        this.onmessage?.(this.latestMessage);
      };
    }

    async createOffer(name) {
      name = peerName(name);
      const record = this.createPeer(name);
      this.attachChannel(record, record.connection.createDataChannel(CHANNEL_LABEL, { ordered: true }));
      const offer = await record.connection.createOffer();
      await record.connection.setLocalDescription(offer);
      await waitForIce(record.connection);
      record.offer = encodeCode('offer', record.connection.localDescription);
    }

    getOffer(name) {
      return this.peers.get(peerName(name))?.offer || '';
    }

    async acceptOffer(name, code) {
      name = peerName(name);
      const parsed = decodeCode(code);
      if (parsed.kind !== 'offer') throw new Error('这里需要填写 Offer 配对码。');
      const record = this.createPeer(name);
      await record.connection.setRemoteDescription(parsed.description);
      const answer = await record.connection.createAnswer();
      await record.connection.setLocalDescription(answer);
      await waitForIce(record.connection);
      record.answer = encodeCode('answer', record.connection.localDescription);
    }

    getAnswer(name) {
      return this.peers.get(peerName(name))?.answer || '';
    }

    async acceptAnswer(name, code) {
      const parsed = decodeCode(code);
      if (parsed.kind !== 'answer') throw new Error('这里需要填写 Answer 配对码。');
      const record = this.peers.get(peerName(name));
      if (!record) throw new Error('请先创建 Offer，再接受 Answer。');
      await record.connection.setRemoteDescription(parsed.description);
    }

    send(name, type, payloadText) {
      const targets = name === '*' ? [...this.peers.values()] : [this.peers.get(peerName(name))];
      const payloadTextValue = String(payloadText);
      let payload;
      try { payload = JSON.parse(payloadTextValue); } catch { payload = payloadTextValue; }
      const message = JSON.stringify({
        version: 1,
        type: String(type).trim() || 'message',
        payload,
        sender: this.localName,
        sequence: ++this.sequence,
        timestamp: Date.now()
      });
      let queued = false;
      for (const record of targets) {
        if (!record) continue;
        const state = record.connection.connectionState;
        if (state === 'failed' || state === 'closed' || state === 'disconnected') continue;
        if (record.channel?.readyState === 'open') {
          record.channel.send(message);
          queued = true;
        } else {
          // Keep messages sent during ICE/DataChannel setup and flush on channel open.
          if (record.queue.length >= 256) record.queue.shift();
          record.queue.push(message);
          queued = true;
        }
      }
      if (!queued) throw new Error('没有可用的连接。请先建立连接并确认连接状态。');
    }

    state(name) {
      return this.peers.get(peerName(name))?.connection.connectionState || 'closed';
    }

    closePeer(name) {
      const record = this.peers.get(peerName(name));
      if (!record) return;
      record.channel?.close();
      record.connection.close();
      this.peers.delete(peerName(name));
    }

    closeAll() {
      for (const name of [...this.peers.keys()]) this.closePeer(name);
    }
  }

  class LanMultiplayerExtension {
    constructor() {
      this.session = new LanSession();
      this.session.onmessage = message => this.startHat(message);
    }

    getInfo() {
      return {
        id: EXTENSION_ID,
        name: '局域网联机',
        color1: '#2878C8',
        color2: '#2368AE',
        color3: '#1B5795',
        blocks: [
          { opcode: 'createOffer', blockType: Scratch.BlockType.COMMAND, text: '为玩家 [PEER] 创建连接邀请', arguments: { PEER: { type: Scratch.ArgumentType.STRING, defaultValue: '玩家2' } } },
          { opcode: 'getOffer', blockType: Scratch.BlockType.REPORTER, text: '玩家 [PEER] 的邀请码', arguments: { PEER: { type: Scratch.ArgumentType.STRING, defaultValue: '玩家2' } } },
          { opcode: 'acceptOffer', blockType: Scratch.BlockType.COMMAND, text: '接受邀请码 [CODE] 玩家名 [PEER]', arguments: { CODE: { type: Scratch.ArgumentType.STRING, defaultValue: '' }, PEER: { type: Scratch.ArgumentType.STRING, defaultValue: '玩家1' } } },
          { opcode: 'getAnswer', blockType: Scratch.BlockType.REPORTER, text: '玩家 [PEER] 的回应码', arguments: { PEER: { type: Scratch.ArgumentType.STRING, defaultValue: '玩家2' } } },
          { opcode: 'acceptAnswer', blockType: Scratch.BlockType.COMMAND, text: '接受回应码 [CODE] 玩家 [PEER]', arguments: { CODE: { type: Scratch.ArgumentType.STRING, defaultValue: '' }, PEER: { type: Scratch.ArgumentType.STRING, defaultValue: '玩家2' } } },
          { opcode: 'state', blockType: Scratch.BlockType.REPORTER, text: '玩家 [PEER] 的连接状态', arguments: { PEER: { type: Scratch.ArgumentType.STRING, defaultValue: '玩家2' } } },
          { opcode: 'setName', blockType: Scratch.BlockType.COMMAND, text: '设置我的玩家名称为 [NAME]', arguments: { NAME: { type: Scratch.ArgumentType.STRING, defaultValue: '玩家1' } } },
          { opcode: 'send', blockType: Scratch.BlockType.COMMAND, text: '向玩家 [PEER] 发送类型 [TYPE] 内容 [PAYLOAD]', arguments: { PEER: { type: Scratch.ArgumentType.STRING, defaultValue: '玩家2' }, TYPE: { type: Scratch.ArgumentType.STRING, defaultValue: 'move' }, PAYLOAD: { type: Scratch.ArgumentType.STRING, defaultValue: '{}' } } },
          { opcode: 'whenReceive', blockType: Scratch.BlockType.EVENT, text: '当收到消息类型 [TYPE]', isEdgeActivated: false, arguments: { TYPE: { type: Scratch.ArgumentType.STRING, defaultValue: 'move' } } },
          { opcode: 'receivedPayload', blockType: Scratch.BlockType.REPORTER, text: '收到的消息内容', arguments: {} },
          { opcode: 'receivedSender', blockType: Scratch.BlockType.REPORTER, text: '消息来自玩家', arguments: {} },
          { opcode: 'receivedPeer', blockType: Scratch.BlockType.REPORTER, text: '消息来自连接', arguments: {} },
          { opcode: 'closePeer', blockType: Scratch.BlockType.COMMAND, text: '断开玩家 [PEER]', arguments: { PEER: { type: Scratch.ArgumentType.STRING, defaultValue: '玩家2' } } }
        ]
      };
    }

    createOffer(args) { return this.session.createOffer(args.PEER); }
    getOffer(args) { return this.session.getOffer(args.PEER); }
    acceptOffer(args) { return this.session.acceptOffer(args.PEER, args.CODE); }
    getAnswer(args) { return this.session.getAnswer(args.PEER); }
    acceptAnswer(args) { return this.session.acceptAnswer(args.PEER, args.CODE); }
    state(args) { return this.session.state(args.PEER); }
    setName(args) { this.session.localName = String(args.NAME).trim() || '玩家'; }
    send(args) { return this.session.send(String(args.PEER).trim() || 'peer', args.TYPE, args.PAYLOAD); }
    receivedPayload(_args, util) { return JSON.stringify(this.messageFor(util)?.payload ?? ''); }
    receivedSender(_args, util) { return this.messageFor(util)?.sender || ''; }
    receivedPeer(_args, util) { return this.messageFor(util)?.peer || ''; }
    closePeer(args) { this.session.closePeer(args.PEER); }

    messageFor(util) {
      return util?.thread?.[THREAD_CONTEXT] || this.latestMessage || this.session.latestMessage;
    }

    startHat(message) {
      this.latestMessage = message;
      const runtime = Scratch.vm?.runtime;
      const threads = runtime?.startHats(HAT_OPCODE, { TYPE: message.type }) || [];
      for (const thread of threads) thread[THREAD_CONTEXT] = message;
      if (message.type !== '*') {
        const wildcardThreads = runtime?.startHats(HAT_OPCODE, { TYPE: '*' }) || [];
        for (const thread of wildcardThreads) thread[THREAD_CONTEXT] = message;
      }
    }

    dispose() {
      this.session.closeAll();
    }
  }

  Scratch.extensions.register(new LanMultiplayerExtension());
})(Scratch);
