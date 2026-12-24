<div align="center">

<img src="assets/icons/mac-icon.png" alt="动弹动弹 MoveBit 图标" width="112" height="112" />

# 动弹动弹 / MoveBit

**给久坐办公党的桌面微运动小助手：用前置摄像头本地识别动作，到点温柔拉你起来动一动。**

<p>
  <a href="https://github.com/OMICRON1156/MoveBit/releases">
    <img src="https://img.shields.io/badge/版本-v0.3.3-F26D7D?style=flat-square" alt="版本 v0.3.3" />
  </a>
  <img src="https://img.shields.io/badge/平台-Windows%2010%2F11%20%7C%20macOS-1B6FE0?style=flat-square" alt="支持 Windows 与 macOS" />
  <img src="https://img.shields.io/badge/识别方式-100%25%20本地离线%20AI-2A9D8F?style=flat-square" alt="100% 本地离线 AI" />
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/协议-WTFPL-7B61FF?style=flat-square" alt="WTFPL 开源协议" />
  </a>
</p>

<p>
  <a href="#立刻下载"><strong>立刻下载</strong></a>
  &nbsp;&nbsp;/&nbsp;&nbsp;
  <a href="#界面一览">界面一览</a>
  &nbsp;&nbsp;/&nbsp;&nbsp;
  <a href="#为什么你会喜欢它">核心特色</a>
  &nbsp;&nbsp;/&nbsp;&nbsp;
  <a href="#隐私承诺">隐私承诺</a>
  &nbsp;&nbsp;/&nbsp;&nbsp;
  <a href="#致谢">致谢</a>
</p>

</div>

---

## 写给屏幕前的你

很多时候，不是我们不想运动，而是写方案、写代码、看表格一投入，抬头就已经坐了三个小时，脖子发僵、手腕酸胀、肩膀像背了块石头。

**动弹动弹（MoveBit）** 不是那种催你每天打卡一小时的焦虑健身软件。它安安静静缩在你的任务栏里，每隔一段时间轻声提醒你花两三分钟伸个懒腰、转转手腕，或者站起来做几组小幅度办公室运动——而且真的能用电脑自带的前置摄像头**离线看懂你有没有在做动作**，帮你自动计数、自动计时，做完一气呵成继续工作。

---

## 界面一览

<p align="center">
  <img src="docs/screenshots/dashboard-dark.png" alt="动弹动弹深色模式今日看板" width="100%" />
</p>

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/dashboard-light.png" alt="浅色主题今日看板" width="100%" />
      <br />
      <sub><strong>深浅双色 + 5 套联动主题</strong>：看板、进度条、图表与 3D 小人同步换色</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/records.png" alt="运动记录与部位均衡复盘" width="100%" />
      <br />
      <sub><strong>运动记录复盘</strong>：近 7 天 / 本月趋势、六大部位均衡与 5x7 打卡热力图</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/appearance-3d.png" alt="原生亚克力与 3D 小人材质调节" width="100%" />
      <br />
      <sub><strong>原生亚克力材质与 3D 示范外观</strong>：自由调节背景通透度，支持自定义小豆子配色与手部特写质感</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/library.png" alt="31 个办公室微运动动作库" width="100%" />
      <br />
      <sub><strong>31 个办公室友好动作</strong>：坐姿放松、手腕活络操与站立锻炼自由编排</sub>
    </td>
  </tr>
</table>

<p align="center">
  <img src="docs/screenshots/workout-hud.png" alt="右侧双区悬浮 HUD 模式实景效果" width="100%" />
  <br />
  <sub><strong>右侧双区悬浮 HUD 模式效果</strong>：右上角总控进度与右下角 3D 示范并列贴靠屏幕右侧，中间与左侧办公文档完全不被遮挡（另支持全屏沉浸与窗口化模式）</sub>
</p>

---

## 为什么你会喜欢它

- **动作幅度小，在工位上不社死**：内置 **31 个专为办公桌设计的动作**，分为“坐姿轻放松”（21 个，含 7 个专门舒缓鼠标手与键盘手的手腕活络操）和“站立大锻炼”（10 个，支持开启开合跳静音版，不吵楼下邻居和同事）。
- **前置摄像头本地 AI 识别，也可一键切纯倒计时**：同时支持全身姿态与手部手势识别，拉伸类动作自动按保持时长计时，重复类动作自动计数；在「设置 → 镜头声音」中也可手动关闭摄像头，全部 31 个动作自动切为纯倒计时跟练（不调用镜头、不加载识别引擎）。
- **开会绝不突然弹窗打扰**：自动感知摄像头占用与全屏播放/演示状态，正在视频会议或看全屏内容时自动静默顺延，等会议结束缓冲几分钟后再提醒你。
- **超轻后台常驻，几乎感觉不到它在运行**：关闭主窗口后自动缩入系统托盘（macOS 顶部菜单栏）并释放界面内存，后台常驻内存占用可压低至约 **12 MB**。
- **耐看的原生磨砂质感与开源 3D 示范**：在 Windows 11 上采用系统原生亚克力材质与 Fluent UI 2 设计语言，在 macOS 上自适应系统原生毛玻璃与标题栏布局；全身 24 个动作采用 **Quaternius 圆滚滚卡通小豆子（CC0）**，7 个手腕活络操采用 **W3C WebXR 官方极简磨砂五指手模（MIT）**，所有动作均支持 360 度旋转预览并与主题色实时联动。
- **热量换算成小零食，更有成就感**：每天的活动总览把枯燥的卡路里换算成奥利奥、蛋黄派、可乐、薯片、蛋挞、珍珠奶茶等日常小零食，坚持起来更有动力。

---

## 立刻下载

所有安装包均为一体化精简离线版，内置本地 AI 识别模型，装好即用无需额外下载：

| 你的电脑 | 下载哪个 | 说明 |
| :--- | :--- | :--- |
| **Windows（Intel / AMD 64 位）** | [MoveBit-0.3.3-win-x64-Setup.exe](https://github.com/OMICRON1156/MoveBit/releases/download/v0.3.3/MoveBit-0.3.3-win-x64-Setup.exe) | 中文安装向导，约 94 MB |
| **Windows（ARM64）** | [MoveBit-0.3.3-win-arm64-Setup.exe](https://github.com/OMICRON1156/MoveBit/releases/download/v0.3.3/MoveBit-0.3.3-win-arm64-Setup.exe) | 骁龙 / Surface ARM 专用，约 90 MB |
| **macOS（M 系列芯片）** | [MoveBit-0.3.3-mac-arm64.dmg](https://github.com/OMICRON1156/MoveBit/releases/download/v0.3.3/MoveBit-0.3.3-mac-arm64.dmg) | 拖进「应用程序」即可，约 108 MB |
| **macOS（英特尔芯片）** | [MoveBit-0.3.3-mac-x64.dmg](https://github.com/OMICRON1156/MoveBit/releases/download/v0.3.3/MoveBit-0.3.3-mac-x64.dmg) | 拖进「应用程序」即可，约 111 MB |

> [!TIP]
> **从旧版本升级？无需先卸载！**
> - **Windows**：直接下载并运行新版安装包，向导会自动关闭后台托盘中的旧版并原地覆盖升级，您所有的运动打卡记录、节奏与外观设置都会原样保留（且会在升级前自动留存一份备份）。
> - **macOS**：先右键屏幕顶部菜单栏的动弹动弹图标点击「退出动弹动弹」，再打开新版 `.dmg` 将 `MoveBit.app` 拖入「应用程序」选择「替换」即可，本地数据存放在独立目录中不会丢失。
>
> **首次打开被系统拦截了？别慌，正常现象！**
> - **Windows 弹出蓝色「Windows 已保护你的电脑」**：点 **「更多信息」→「仍要运行」** 就行。
> - **macOS 提示「无法验证开发者」或「已损坏，无法打开」**：安装包已内置本地自签名，把 `MoveBit.app` 拖进「应用程序」后，打开「终端」粘贴下面这行回车解除下载隔离即可一劳永逸正常打开：
>   ```bash
>   xattr -cr /Applications/MoveBit.app
>   ```
>
> 如果不放心的话，可以让你的 Coding Agent 检阅源码并自行编译。

---

## 隐私承诺

这件事我们非常认真：

1. **100% 本地离线运算**：姿态与手势识别基于内置在本地的 Google MediaPipe 模型运行，软件没有任何云端服务器，**绝不会录制、保存或上传任何一帧摄像头画面**；仅在您打开「设置 → 通用设置」或手动点击「检查更新」时，向 GitHub 公开仓库查询最新版本号，不上传任何本地使用数据。
2. **用完即刻释放摄像头**：前置摄像头仅在你进行动作识别或自检期间临时开启，退出或结束运动后立即销毁媒体会话，摄像头硬件指示灯立刻熄灭。
3. **数据全归你自己**：你的运动打卡记录、节奏设置与外观配置全部以明文 JSON 存在你电脑本地的用户数据目录里，随时可在「设置 → 通用设置」里一键打开目录备份或清空。

---

## 常见问题

**Q：关掉主窗口后软件退出了吗？怎么再打开？**
没有退出，它会自动缩到右下角系统托盘（Mac 在屏幕顶部菜单栏）并进入极低内存休眠状态继续帮你计时。点击托盘图标即可重新打开主界面，右键托盘图标可以随时一键开始轻放松、站立锻炼、暂停 1 小时或彻底退出。

**Q：我的台式机没有摄像头，或者在办公室不想开摄像头能用吗？**
完全可以。你可以在「设置 → 镜头声音」顶部直接把动作跟练模式切换为「纯倒计时」，软件将彻底跳过摄像头调用与识别引擎加载，所有 31 个动作自动按校准后的倒计时秒数跟练（可在动作管理中自由调整每个动作的秒数）；开启摄像头时也支持将预览画面设为模糊或极简轮廓，既能识别动作又不露脸。

**Q：软件后续会支持鸿蒙电脑（HarmonyOS PC）或 Linux 吗？**
当前版本优先保证 Windows 与 macOS 的完整体验，后续会视反馈逐步探索更多桌面平台。欢迎在 [Issues](https://github.com/OMICRON1156/MoveBit/issues) 里提需求或反馈任何使用上的小毛病。

---

<details>
<summary><strong>开发者指南：从源码本地运行与打包（普通用户无需展开）</strong></summary>

需要 Node.js 20 及以上版本：

```bash
git clone https://github.com/OMICRON1156/MoveBit.git
cd MoveBit
npm install

# 拉取离线 AI 模型并启动开发环境
npm start

# 类型检查与单元测试
npm run typecheck
npm test

# 构建本地安装包
npm run package:win   # Windows NSIS (x64 & arm64)
npm run package:mac   # macOS DMG (arm64 & x64)
```

</details>

---

## 致谢

- 特别感谢 **Gemini Neon** 的技术支持！从零开始陪着一起敲定架构、打磨界面和 3D 示范，一路把一个念头做成了能真正天天用的小工具。
- 感谢 Google MediaPipe、Three.js、Quaternius（CC0 角色模型）与 W3C Immersive Web Working Group（MIT 手部模型）等开源社区提供的优秀基础组件，详见 [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md)。
- 感谢我的所有医生朋友、网感朋友、啰嗦朋友，以及像我一样的懒狗朋友。

---

## 开源协议

本项目采用 **[WTFPL](LICENSE)** 开源。
