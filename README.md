# iPhone Duo 3-in-1 status bar icon (GNOME 51)

Replaces the row of status icons inside the GNOME 51 quick-settings button
with a single ring: Wi-Fi in the centre, four dots beneath it that light up
with the output volume. Clicking it still opens the stock quick-settings
menu, so power mode, night light and airplane mode stay where they were.

![preview](docs/preview.png)

## What it does

- Hides the native icons (network, bluetooth, volume, brightness, battery…)
  and draws one ring in their place.
- The ring and the Wi-Fi glyph come from a reference image, used as an alpha
  mask and filled with the theme foreground colour, so it follows light/dark
  and the overview.
- Four dots on the lower arc map to volume: silent shows none, 25% lights
  one, 50% two, 75% three, full volume lights all four.
- Airplane mode fades the whole icon to 30% and drops the dots.
- The button itself is untouched: clicks, keyboard focus, the menu anchor
  and the menu contents are all native.

## Install

```bash
git clone https://github.com/0888269/iphone-duo-3in1-statusbar-gnome51.git \
  ~/.local/share/gnome-shell/extensions/ringtray@hermes
gnome-extensions enable ringtray@hermes
```

Then log out and back in. GNOME caches extension modules per session, and on
Wayland toggling the extension off and on does not reload the code.

No extra packages needed. The volume source is Gvc, which ships with
gnome-shell.

## Uninstall

```bash
gnome-extensions disable ringtray@hermes
rm -rf ~/.local/share/gnome-shell/extensions/ringtray@hermes
```

Log out and back in again.

## Notes

- Developed and tested on CachyOS, GNOME Shell 51.2, Wayland.
- The uuid stays `ringtray@hermes`; the display name is iPhone Duo 3-in-1.
- Two internal interfaces are used: `quickSettings._indicators` for placement
  and `getMixerControl()` from `status/volume.js` for the volume level. If a
  future Shell release moves either, the extension needs a matching change.

## License

MIT

---

# iPhone Duo 三合一状态栏图标（GNOME 51）

把 GNOME 51 快速设置按钮里那排状态图标换成一个圆环：中心是 Wi-Fi，下方四个点跟着输出音量亮。点它弹出的仍是系统原生的快速设置菜单，电源模式、夜间模式、飞行模式都还在原来的位置。

![预览](docs/preview.png)

## 做了什么

- 隐藏原生图标（网络、蓝牙、音量、亮度、电池等），在同一位置画一个圆环。
- 圆环和 Wi-Fi 取自参考图，作为 alpha 蒙版填充主题前景色，因此会跟随明暗主题和概述页自动变色。
- 下方弧线上四个点对应音量：静音全灰，25% 亮一个，50% 亮两个，75% 亮三个，满音量四个全亮。
- 飞行模式整体压到 30% 透明度并去掉四个点。
- 按钮本身没动，点击、键盘焦点、菜单锚点和菜单内容都是原生的。

## 安装

```bash
git clone https://github.com/0888269/iphone-duo-3in1-statusbar-gnome51.git \
  ~/.local/share/gnome-shell/extensions/ringtray@hermes
gnome-extensions enable ringtray@hermes
```

然后注销重新登录。GNOME 按会话缓存扩展模块，Wayland 下把扩展关了再开不会重新加载代码。

不需要装任何额外依赖，音量数据来自 gnome-shell 自带的 Gvc。

## 卸载

```bash
gnome-extensions disable ringtray@hermes
rm -rf ~/.local/share/gnome-shell/extensions/ringtray@hermes
```

同样注销重登。

## 说明

- 在 CachyOS + GNOME Shell 51.2 + Wayland 上开发测试。
- uuid 沿用 `ringtray@hermes`，显示名是 iPhone Duo 3-in-1。
- 用了两个内部接口：`quickSettings._indicators` 决定插在哪，`status/volume.js` 的 `getMixerControl()` 取音量。以后 Shell 大版本动这两处，扩展要跟着改。

## 许可

MIT
