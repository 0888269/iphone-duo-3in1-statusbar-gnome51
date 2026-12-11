# iPhone Duo 3-in-1 status bar icon (GNOME 51)

Replaces the row of status icons inside the GNOME 51 quick-settings button
with a single ring: Wi-Fi in the centre when there is a live connection,
four dots beneath it that light up with the output volume. Offline the ring
stays empty, in airplane mode the centre becomes an airplane. Clicking it
still opens the stock quick-settings menu, so power mode, night light and
airplane mode stay where they were.

![preview](docs/preview.png)

## What it does

- Hides the native icons (network, bluetooth, volume, brightness, battery…)
  and draws one ring in their place.
- The ring and the Wi-Fi glyph come from a reference image, used as an alpha
  mask and filled with the theme foreground colour, so it follows light/dark
  and the overview.
- Four dots on the lower arc map to volume: silent shows none, 1–25% lights
  one, 25–50% two, 50–75% three, 75% to full lights all four.
- Without an active connection the centre is left empty, so the icon never
  claims Wi-Fi that isn't there. The dots are independent of the network and
  are always drawn.
- In airplane mode the centre becomes an airplane, and the ring stays put so
  the icon keeps its footprint.
- The button itself is untouched: clicks, keyboard focus, the menu anchor
  and the menu contents are all native. Native icons are kept hidden even
  when the Shell tries to show them again on its own.

## Install

```bash
git clone https://github.com/0888269/iphone-duo-3in1-statusbar-gnome51.git \
  ~/.local/share/gnome-shell/extensions/ringtray@hermes
gnome-extensions enable ringtray@hermes
```

Then log out and back in. GNOME caches extension modules per session, and on
Wayland toggling the extension off and on does not reload the code.

No extra packages needed. Volume comes from Gvc and connection state from
NetworkManager, both shipped with gnome-shell.

## Uninstall

```bash
gnome-extensions disable ringtray@hermes
rm -rf ~/.local/share/gnome-shell/extensions/ringtray@hermes
```

Log out and back in again.

## Notes

- Developed and tested on CachyOS, GNOME Shell 51.2, Wayland.
- The uuid stays `ringtray@hermes`; the display name is iPhone Duo 3-in-1.
- Three internal interfaces are used: `quickSettings._indicators` for
  placement, `getMixerControl()` from `status/volume.js` for the volume level,
  and `getRfkillManager()` from `status/rfkill.js` for airplane mode. If a
  future Shell release moves any of them, the extension needs a matching
  change.
- The three glyph masks (`ring-base.png`, `ring-arc.png`, `plane-base.png`)
  are all 116×116 with the arc centre at (58, 58); the airplane is Adwaita's
  `airplane-mode-symbolic`, rasterised to the same optical size as the Wi-Fi.

## Credits

The airplane glyph is `airplane-mode-symbolic` from the Adwaita icon theme
(51.0), rasterised to a mask. Adwaita is dual-licensed LGPL-3.0 / CC-BY-SA-3.0.

## License

MIT for the code. The Adwaita glyph keeps its own licence, noted above.

---

# iPhone Duo 三合一状态栏图标（GNOME 51）

把 GNOME 51 快速设置按钮里那排状态图标换成一个圆环：有网时中心是 Wi-Fi，下方四个点跟着输出音量亮；没网时中心留空，飞行模式时中心换成飞机。点它弹出的仍是系统原生的快速设置菜单，电源模式、夜间模式、飞行模式都还在原来的位置。

![预览](docs/preview.png)

## 做了什么

- 隐藏原生图标（网络、蓝牙、音量、亮度、电池等），在同一位置画一个圆环。
- 圆环和 Wi-Fi 取自参考图，作为 alpha 蒙版填充主题前景色，因此会跟随明暗主题和概述页自动变色。
- 下方弧线上四个点对应音量：静音全灰，1 到 25% 亮一个，25 到 50% 亮两个，50 到 75% 亮三个，75% 到满音量四个全亮。
- 没有已激活的连接时中心留空，避免显示着 Wi-Fi 其实没网；四个点和网络无关，始终照画。
- 飞行模式时中心换成飞机；圆环留在原处，图标占位不变。
- 按钮本身没动，点击、键盘焦点、菜单锚点和菜单内容都是原生的；原生图标即使被系统重新 show 出来，也会被再次藏回去。

## 安装

```bash
git clone https://github.com/0888269/iphone-duo-3in1-statusbar-gnome51.git \
  ~/.local/share/gnome-shell/extensions/ringtray@hermes
gnome-extensions enable ringtray@hermes
```

然后注销重新登录。GNOME 按会话缓存扩展模块，Wayland 下把扩展关了再开不会重新加载代码。

不需要装任何额外依赖，音量来自 gnome-shell 自带的 Gvc，联网状态来自同为自带的 NetworkManager。

## 卸载

```bash
gnome-extensions disable ringtray@hermes
rm -rf ~/.local/share/gnome-shell/extensions/ringtray@hermes
```

同样注销重登。

## 说明

- 在 CachyOS + GNOME Shell 51.2 + Wayland 上开发测试。
- uuid 沿用 `ringtray@hermes`，显示名是 iPhone Duo 3-in-1。
- 用了三个内部接口：`quickSettings._indicators` 决定插在哪，`status/volume.js` 的 `getMixerControl()` 取音量，`status/rfkill.js` 的 `getRfkillManager()` 取飞行模式。以后 Shell 大版本动这三处，扩展要跟着改。
- 三张字形蒙版（`ring-base.png`、`ring-arc.png`、`plane-base.png`）统一 116×116、弧心在 (58, 58)；飞机取自 Adwaita 的 `airplane-mode-symbolic`，栅格化到跟 Wi-Fi 相近的视觉大小。

## 致谢

飞机图标取自 Adwaita 图标主题（51.0）的 `airplane-mode-symbolic`，栅格化为蒙版。Adwaita 采用 LGPL-3.0 / CC-BY-SA-3.0 双许可。

## 许可

代码 MIT；Adwaita 的飞机图标仍按其原许可。
