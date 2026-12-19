# WebRTC 手动配对

面向 TurboWarp 的手动 WebRTC DataChannel 配对扩展。它主要用作 TurboWarp Kamishibai 及类似物理事件运行时的底层点对点传输。

## 最小演示

[在 TurboWarp 编辑器中打开演示](https://turbowarp.org/editor?project_url=https%3A%2F%2Fkubohiroya.github.io%2Fturbowarp-webrtc%2Fsamples%2Ftwo-tab-ping.sb3) · [下载 SB3](https://kubohiroya.github.io/turbowarp-webrtc/samples/two-tab-ping.sb3)

打开两个支持 WebRTC 的标签页或局域网设备。按下绿旗会重置，但不会建立连接。标签页 1 按 O，点击脚本中的 offer 码报告积木并复制结果气泡。标签页 2 按 A，粘贴 offer，然后点击 answer 码报告积木并复制结果气泡。标签页 1 按 F，粘贴 answer。按 S 读取连接状态；按 P 发送 ping；按 R 读取收到的 JSON；按 X 关闭。只通过可信渠道交换配对码。不使用公共 STUN/TURN、摄像头或音频。两台真实设备、NAT/防火墙和长时间会话尚未验证。

## 功能

- 无需常驻信令服务器。
- 通过复制/粘贴或二维码手动完成 offer/answer 配对。
- 仅使用 DataChannel 传输消息。
- 默认优先使用局域网 ICE 配置。
- 带接收队列的 JSON 事件信封。
- 支持多个命名对端。
- 用于接收到网络消息的 TurboWarp 帽子积木。
- 通过 DataChannel 对齐对端时钟的时钟探测积木。
- 帧同步延迟测量，并按摄像头汇总。

## 要求与安全

本扩展必须以**非沙盒扩展**运行。它使用 WebRTC DataChannel API 传输数据，并使用 TurboWarp VM 运行时 API 启动网络消息帽子积木。以沙盒方式加载会在启动时失败。

LAN 模式会避免使用公共 STUN 服务器，是本地房间部署的默认模式。STUN 模式可以改善跨网络连接，但会把 ICE 发现流量发送到公共 STUN 基础设施。手动信令码包含连接描述和 ICE 候选者；只通过可信渠道交换它们，并在配对后丢弃过期的码。连接不再需要时运行 `关闭对端 [PEER]`，关闭底层对等连接和 DataChannel。

## 加载本扩展

本扩展需要以非沙盒方式运行。

- 网页版：在 TurboWarp 编辑器里打开「添加扩展」→「Custom Extension」，粘贴扩展地址 `https://turbowarp-extensions.pages.dev/turbowarp-webrtc.js`，并选择不使用沙盒运行。如果加载 URL 时被强制沙盒化并报错，请下载 JS 文件，使用 File/Text 方式加载并勾选不使用沙盒。
- Packager：在「Custom Extensions」里填写扩展 URL。
- 发起方和加入方都要加载这个扩展。

## 快速开始

1. 在主机项目上运行 `为对端 [PEER] 创建 offer 码`。
2. 把 `对端 [PEER] 的 offer 码` 复制到加入方项目。
3. 在加入方项目上运行 `接受 offer 码 [CODE] 作为对端 [PEER]`。
4. 把 `对端 [PEER] 的 answer 码` 复制回主机项目。
5. 在主机项目上运行 `接受 answer 码 [CODE] 用于对端 [PEER]`。
6. 连接状态变为 `connected` 后再发送事件。

## 积木参考

### 连接与配对

| 积木 | 类型 | 说明 |
|---|---|---|
| `设置 ICE 模式为 [MODE]` | 命令 | 设置新建对端连接使用仅局域网 ICE 还是公共 STUN 服务器。 |
| `为对端 [PEER] 创建 offer 码` | 命令 | 为指定对端创建手动配对 offer 码。 |
| `对端 [PEER] 的 offer 码` | 报告 | 返回为指定对端生成的最新 offer 码。 |
| `接受 offer 码 [CODE] 作为对端 [PEER]` | 命令 | 接受对端的 offer 码并生成 answer 码。 |
| `对端 [PEER] 的 answer 码` | 报告 | 返回为指定对端生成的最新 answer 码。 |
| `接受 answer 码 [CODE] 用于对端 [PEER]` | 命令 | 通过接受对端的 answer 码完成配对。 |
| `对端 [PEER] 的连接状态` | 报告 | 返回指定对端的 WebRTC 连接状态。 |
| `已连接对端` | 报告 | 以 JSON 数组返回已连接的对端名称。 |
| `关闭对端 [PEER]` | 命令 | 关闭并移除对端连接。 |

### 消息与接收

| 积木 | 类型 | 说明 |
|---|---|---|
| `发送事件 [TYPE] 载荷 [PAYLOAD] 频道 [CHANNEL] 到对端 [PEER]` | 命令 | 向一个对端发送 JSON 事件信封；当 PEER 为 * 时发送给所有对端。 |
| `广播网络消息 [MESSAGE] 载荷 [PAYLOAD] 频道 [CHANNEL] 到对端 [PEER]` | 命令 | 向一个对端发送网络广播消息信封；当 PEER 为 * 时发送给所有对端。 |
| `当接收到网络消息 [MESSAGE]` | 事件 | 收到匹配的网络广播消息时启动脚本。 |
| `网络消息载荷` | 报告 | 以 JSON 返回最近收到的网络广播消息的载荷。 |
| `网络消息发送者` | 报告 | 返回最近收到的网络广播消息的发送者 ID。 |
| `网络消息对端` | 报告 | 返回接收最近一条网络广播消息的本地对端名称。 |
| `网络消息频道` | 报告 | 返回最近收到的网络广播消息的频道。 |
| `有已接收的消息？` | 布尔 | 报告接收队列中是否至少有一条消息。 |
| `已接收消息数量` | 报告 | 返回接收队列中当前等待的消息数量。 |
| `下一条已接收消息` | 报告 | 移除并以 JSON 返回最早收到的消息。 |
| `最后一条已接收消息` | 报告 | 以 JSON 返回最近收到的消息，但不移除它。 |
| `清空已接收消息` | 命令 | 清空接收队列。 |

### latest-data 通道

| 积木 | 类型 | 说明 |
|---|---|---|
| `设置 latest-data 通道启用 [ENABLED]` | 命令 | 启用或停用不可靠的 latest-data 通道。默认停用。 |
| `配置 latest-data 通道 [CHANNEL] 高水位 [HIGH_WATER_MARK] 字节，对端 [PEER]` | 命令 | 在创建 offer 前配置指定名称的 latest-data 通道。 |
| `发送最新数据 [PAYLOAD] 频道 [CHANNEL] 到对端 [PEER]` | 命令 | 发送时不等候确认；当 bufferedAmount 超过高水位时丢弃新值。 |
| `latest-data 通道 [CHANNEL] 对端 [PEER] 的缓冲字节数` | 报告 | 返回指定 latest-data 通道的浏览器 DataChannel bufferedAmount。 |
| `latest-data 通道 [CHANNEL] 对端 [PEER] 的已发送数量` | 报告 | 返回交给指定 latest-data 通道的值数量。 |
| `latest-data 通道 [CHANNEL] 对端 [PEER] 的已丢弃数量` | 报告 | 返回因背压而被丢弃的新值数量。 |
| `latest-data 通道 [CHANNEL] 对端 [PEER] 的状态` | 报告 | 返回 disabled、not-configured、connecting、open、closing 或 closed。 |
| `latest-data 丢弃策略` | 报告 | 返回固定的背压策略 drop-newest。 |

### 运行时能力

| 积木 | 类型 | 说明 |
|---|---|---|
| `WebRTC 运行时能力版本` | 报告 | 返回供复合扩展使用的运行时 API 版本。 |
| `要求 WebRTC 运行时能力版本 [VERSION]` | 命令 | 当请求的运行时 API 版本不受支持时抛出明确错误。 |

### 时钟同步

| 积木 | 类型 | 说明 |
|---|---|---|
| `与对端 [PEER] 同步时钟` | 命令 | 与对端进行时钟探测交换，并保存得到的时钟偏移。 |
| `到对端 [PEER] 的时钟偏移（微秒）` | 报告 | 返回加到本地时间戳上以表示对端时钟的微秒数。 |
| `到对端 [PEER] 的时钟往返时间（微秒）` | 报告 | 返回探测对端期间观测到的最短往返时间（微秒）。 |
| `到对端 [PEER] 的时钟不确定度（微秒）` | 报告 | 返回对端的时钟偏移不确定度（微秒），为最短往返时间的一半。 |
| `对端 [PEER] 时钟中的时间（微秒）` | 报告 | 以对端时钟返回当前本地时间（微秒）。尚未探测对端时钟时报错。 |
| `本地时间（微秒）` | 报告 | 以微秒返回本地高精度时钟。 |

### 帧同步

| 积木 | 类型 | 说明 |
|---|---|---|
| `帧延迟（微秒）：采集 [CAPTURE_US] 图案 [PATTERN_US] 回绕 [WRAP_US]，来自对端 [PEER]` | 报告 | 返回本地帧在显示的图案时间之后多少微秒被采集。CAPTURE_US 是本地时间戳，PATTERN_US 是解码出的对端时钟显示时间，WRAP_US 是图案重复周期，图案不重复时为 0。尚未探测对端时钟时报错。负值表示时钟偏移或帧年龄修正超过了实际延迟。 |
| `记录摄像头 [CAMERA] 的帧同步样本：采集 [CAPTURE_US] 图案 [PATTERN_US] 回绕 [WRAP_US] 来自对端 [PEER]` | 命令 | 将一次图案观测转换为延迟样本并保存到该摄像头槽位。尚未探测对端时钟时报错。 |
| `清空摄像头 [CAMERA] 的帧同步样本` | 命令 | 清空该摄像头槽位保存的延迟样本。 |
| `摄像头 [CAMERA] 的帧同步样本数量` | 报告 | 返回该摄像头槽位保存的延迟样本数量。 |
| `摄像头 [CAMERA] 的帧同步摘要` | 报告 | 以 JSON 报告返回该摄像头槽位的本地延迟摘要。 |
| `发送摄像头 [CAMERA] 的帧同步报告到对端 [PEER]` | 命令 | 在内部同步频道上向对端发送该摄像头槽位的延迟摘要。 |
| `帧同步报告` | 报告 | 以 JSON 返回所有收到的帧同步报告以及各摄像头的偏移。 |
| `帧同步摄像头` | 报告 | 以 JSON 数组返回已上报的摄像头槽位。 |
| `摄像头 [CAMERA] 的帧同步延迟（微秒）` | 报告 | 以微秒返回该摄像头槽位上报的采集延迟中位数。 |
| `摄像头 [CAMERA] 的帧同步偏移（微秒）` | 报告 | 返回该摄像头的帧完成时间比参考摄像头晚多少微秒。从该摄像头的时间戳中减去它即可对齐各摄像头。 |
| `清空帧同步报告` | 命令 | 清空所有收到的帧同步报告。 |

## 网络广播

`广播网络消息 [MESSAGE] 载荷 [PAYLOAD] 频道 [CHANNEL] 到对端 [PEER]` 使用现有的 JSON 信封格式向一个对端发送消息。将 `PEER` 设为 `*` 可发送给所有已连接对端。

在接收端，`当接收到网络消息 [MESSAGE]` 会启动匹配的脚本。`MESSAGE` 会与接收信封的 `type` 匹配。`MESSAGE` 设为 `*` 的帽子会作为所有网络消息的兜底处理器。

帽子脚本可以使用以下报告积木读取收到的消息：

- `网络消息载荷`：以 JSON 字符串返回载荷。
- `网络消息发送者`：返回发送者的本地 ID。
- `网络消息对端`：返回此连接使用的对端名称。
- `网络消息频道`：返回信封的频道。

目前还没有 `broadcast ... and wait`（广播并等待）的等价积木。等待远端脚本完成需要 ACK/完成协议，因此它与普通网络广播投递分开作为一个独立功能。

## 按需启用 latest-data 通道

latest-data 通道适用于姿态帧等数据：旧帧不值得重传。它们默认停用，并且不会改变已有的有序可靠 `tm-events` 控制通道。

两个对端都必须在配对前运行 `设置 latest-data 通道启用 [true]`。在发起方创建 offer 之前，使用 `配置 latest-data 通道 [pose] 高水位 [262144] 字节，对端 [PEER]` 配置每个通道。随后 offer 会协商一个 `tm-latest:<name>` DataChannel，属性为 `ordered: false` 和 `maxRetransmits: 0`。只有当 latest-data 已启用时，加入方才接受它。

`发送最新数据` 从不等候网络。当 `bufferedAmount` 大于配置的高水位时，新值会被丢弃（`drop-newest`），丢弃计数会增加。使用状态、缓冲字节数、已发送数量和已丢弃数量报告积木进行诊断。停用该功能会立即关闭 latest-data 通道，同时保留控制通道可用；要重新启用需要重新配对。

### 组合扩展能力（开发者）

组合非沙盒扩展可以使用 `Scratch.vm.runtime.kubohiroyaWebRtcCapability`。当前的 `version` 是 `3`，`requireVersion(1)`、`requireVersion(2)` 和 `requireVersion(3)` 都会成功；其他版本会抛出明确错误。扩展被释放时，这项能力会被移除。

| 版本 | 新增内容 |
|---|---|
| 1 | latest-data 的启用、配置、发送和统计，等价于对应积木 |
| 2 | `createOffer(peer)` 和 `getOffer(peer)`，无需重复维护传输状态即可生成 offer |
| 3 | `acceptOffer(peer, code)`、`getAnswer(peer)`、`acceptAnswer(peer, code)`、`connectionState(peer)`、`hasPeer(peer)` 和 `closePeer(peer)` |

版本 2 可以生成 offer，但不能接受 offer，因此调用方无法自己完成一次交换。版本 3 补上了这一点：`acceptOffer` 返回 answer 码，`connectionState` 返回与 `对端 [PEER] 的连接状态` 积木相同的值。

对于已经关闭或从未创建的对端，`connectionState` 都返回 `'closed'`。因此等待连接建立时，请同时轮询 `hasPeer`；否则首次 `createOffer` 之前的状态看起来会像失败。

`closePeer` 会关闭其他扩展可能正在驱动的连接。请明确调用它，不要把它当作附带清理。

对端名称的规范化方式与积木相同：去除首尾空白，空名称变为 `peer`。因此，能力调用方和积木使用相同名称时会访问同一个连接。

## 帧同步测量

拍摄同一主体的多台计算机不会在同一时刻完成一帧的录制。这些积木可以测量这种差异，从而把多台计算机采集的数据放到同一条时间线上。

测量需要一个内容编码了显示时间的显示屏。一台计算机显示该图案，投影仪把它投到每台摄像头前，各摄像头计算机从自己的画面中解码出图案。显示图案和解码图案属于应用层的职责，位于 [turbowarp-realtime-motion-capture-app](https://github.com/kubohiroya/turbowarp-realtime-motion-capture-app/issues/8) 应用中；本扩展提供时钟探测和报告路径，把这些观测转换成可比较的数值。

这些积木接受或返回的每个时间戳和时长都以**微秒**为单位，与 `twmp/clock-probe` 约定及姿态帧采集时间戳一致，因此同一个值可以不经转换地传给两个扩展。

### 1. 对齐时钟

`与对端 [PEER] 同步时钟` 会在现有 DataChannel 上执行一次 `twmp/clock-probe` 版本 1 交换。每次交换都会记录请求发送时间、远端接收时间、远端回复时间和回复到达时间。偏移量取最快四分之一交换的平均值，因为最短往返携带的排队噪声最少。

- `到对端 [PEER] 的时钟偏移（微秒）`：加到本地时间戳上，以对端时钟表示，单位微秒。
- `到对端 [PEER] 的时钟往返时间（微秒）`：探测期间观测到的最短往返时间。
- `到对端 [PEER] 的时钟不确定度（微秒）`：该往返时间的一半，用来界定残余偏移误差。
- `对端 [PEER] 时钟中的时间（微秒）` 和 `本地时间（微秒）`：直接读取任一时钟。

探测流量使用保留的内部频道 `twmp/sync`，不会进入接收队列，因此高频探测不会挤掉应用消息。传输层在那里只接管它自己的两种载荷，所以项目发送的任何消息都不会消失。对端不回复时，连续三次静默探测后就会放弃，而不是耗尽整个交换预算。

### 2. 收集样本

对于每个解码出的帧，`记录摄像头 [CAMERA] 的帧同步样本：采集 [CAPTURE_US] 图案 [PATTERN_US] 回绕 [WRAP_US] 来自对端 [PEER]` 会把一次观测转换成延迟样本：

```text
latency = (CAPTURE_US + clock offset to PEER) - PATTERN_US
```

`CAPTURE_US` 是录制帧的本地时间戳，`PATTERN_US` 是从该帧解码出的显示时间，`WRAP_US` 是显示时间重复的周期：12 位毫秒图案为 4096000，图案不重复时为 0。如果尚未探测对端时钟，这两个积木都会失败，因为未探测的偏移量为零会拿两个不相关的墙上时钟作比较，却仍可能产生看起来合理的数字。

回绕会解析为最接近零的半回绕周期，因此只要真实延迟在半回绕周期以内，测量就是正确的；略微为负的延迟会保持为负，而不会变成接近一个完整周期的异常值。负样本表示时钟偏移或帧年龄修正超过了真实延迟；这是需要重新探测时钟的信号，而不是应该保留的测量值。`帧延迟（微秒）：采集 [CAPTURE_US] 图案 [PATTERN_US] 回绕 [WRAP_US]，来自对端 [PEER]` 返回相同的数值但不存储，适合实时读数。

### 3. 报告与汇总

`发送摄像头 [CAMERA] 的帧同步报告到对端 [PEER]` 会汇总已存储的样本，并将其作为 `twmp/frame-sync-report` 版本 1 载荷发送：

```json
{
  "schema": "twmp/frame-sync-report",
  "version": 1,
  "cameraId": "camera-1",
  "referencePeer": "host",
  "measuredAtUs": 1787616000000000,
  "latencyUs": {
    "count": 240,
    "min": 38200,
    "p10": 41000,
    "median": 47500,
    "p90": 62400,
    "max": 71900,
    "mean": 49100,
    "mad": 5200,
    "stddev": 7800
  },
  "clock": {"offsetUs": -12400, "rttUs": 3100, "uncertaintyUs": 1550, "samples": 24}
}
```

在汇总计算机上，`帧同步报告` 返回所有收到的报告以及各摄像头的偏移，`摄像头 [CAMERA] 的帧同步延迟（微秒）` 返回该摄像头的中位延迟，`摄像头 [CAMERA] 的帧同步偏移（微秒）` 返回该摄像头完成一帧录制的时间比参考摄像头晚多少。参考值是各摄像头中位数的中位数。从摄像头的时间戳中减去它的偏移，就能把所有摄像头放到同一条时间线上。

延迟以中位数、MAD、第 10 和第 90 百分位进行汇总，而不是只给出平均值，因为摄像头管线会不对称地延迟和丢帧。所有摄像头共有的延迟（例如投影仪和显示管线）会保留在绝对延迟中，但会在偏移中抵消。

## 运行时行为

本扩展保持现有 WebRTC 协议、JSON 消息信封、接收队列、帽子积木启动行为、扩展 ID 和 opcode 不变。现有浏览器到浏览器配对行为在 [issue #2](https://github.com/kubohiroya/turbowarp-webrtc/issues/2) 中单独跟踪。

## 消息信封

`发送事件` 和 `广播网络消息` 会把载荷序列化为 JSON 信封：

```json
{
  "version": 1,
  "id": "uuid",
  "seq": 1,
  "from": "local-id",
  "channel": "default",
  "type": "door-open",
  "payload": {"pin": 1},
  "timestamp": 1787616000000
}
```

收到的消息还会额外包含一个 `peer` 字段。

## 兼容性与网络限制

WebRTC 是否可用取决于浏览器和网络策略。对于同一网络内的设备，LAN 模式是更可预测的默认模式；在受限 NAT 或防火墙下，STUN 模式仍可能失败，因为本扩展不提供 TURN 中继或信令服务器。

## 许可

本项目使用 **MPL-2.0** 许可证。

- 原作者：[Hiroya Kubo](https://github.com/kubohiroya)
- 中文翻译：[wangwenhao20211](https://github.com/wangwenhao20211)
- 原项目：https://github.com/kubohiroya/turbowarp-webrtc
