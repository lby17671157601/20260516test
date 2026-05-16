# AR Glasses Prototype

本项目把你给的那套思路落成了一个可运行的本地原型，目标是先验证交互流，不碰重型依赖。

## 当前能力

- 浏览器摄像头实时预览
- HUD 信息层
  - 时间
  - 环境亮度估计
  - 运动强度估计
- 语音转写
  - 依赖浏览器 `SpeechRecognition`
  - 支持简单命令词：`拍照`、`保存笔记`、`导航到...`
- 提词器面板
- 导航目标卡片
- 翻译短语板
- 拍照存档到本地 `data/captures/`
- 会话笔记存档到本地 `data/notes/`

## 运行

在当前目录执行：

```bat
cd ar_glasses_prototype
run.bat
```

或者：

```bat
cd ar_glasses_prototype
python server.py
```

默认地址：

```text
http://127.0.0.1:8765
```

## 注意

- 摄像头和麦克风权限需要在浏览器里允许。
- 语音转写最稳的是 Chromium 内核浏览器。
- 这是原型，不是完整产品代码。没有接入真实 SLAM、YOLO、OCR、地图 SDK。

## 下一步可扩展

- 接入 OpenCV 做目标框和 OCR 区域检测
- 接入 Whisper 或 Vosk 做本地离线转写
- 接入 YOLO 做识物
- 接入地图 API 做真实导航
- 接入 TTS 做耳机播报
