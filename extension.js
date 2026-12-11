// Ring Tray：把顶栏原生快速设置按钮里的一排状态图标换成圆环指示器
// 圆环中心是 Wi-Fi，下方四个点表示音量；点击弹出的仍是原生快速设置菜单

import Cairo from 'cairo';
import Gdk from 'gi://Gdk';
import GdkPixbuf from 'gi://GdkPixbuf';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

const N_VOLUME_DOTS = 4;

// ─── 圆环指示器 ─────────────────────────────────────────────────
//
// 弧和 Wi-Fi 直接用参考图（ring-base.png，116×116，弧心在图正中 (58, 58)，
// 弧半径 47.6），下方四个音量点按同一几何用代码画在同一张画布上。

const RingIndicator = GObject.registerClass(
class RingIndicator extends St.DrawingArea {
    _init() {
        super._init({style_class: 'ringtray-canvas'});
        this._volume = 0;       // 0~1，静音或无输出流时为 0
        this._online = false;
        this._airplane = false;
        this._pixbuf = null;
        this._maskSurface = null;
        this.connect('repaint', () => this._draw());
    }

    setImage(path) {
        this._pixbuf = GdkPixbuf.Pixbuf.new_from_file(path);
        // 先把 pixbuf 画到一张透明 surface 上，之后拿它当形状蒙版
        const w = this._pixbuf.get_width();
        const h = this._pixbuf.get_height();
        const surface = new Cairo.ImageSurface(Cairo.Format.ARGB32, w, h);
        const cr = new Cairo.Context(surface);
        Gdk.cairo_set_source_pixbuf(cr, this._pixbuf, 0, 0);
        cr.paint();
        this._maskSurface = surface;
        this.queue_repaint();
    }

    set_state(volume, online, airplane) {
        if (volume === this._volume &&
            online === this._online &&
            airplane === this._airplane)
            return;
        this._volume = volume;
        this._online = online;
        this._airplane = airplane;
        this.queue_repaint();
    }

    _draw() {
        const cr = this.get_context();
        const [w, h] = this.get_surface_size();
        cr.setOperator(Cairo.Operator.CLEAR);
        cr.paint();
        cr.setOperator(Cairo.Operator.OVER);
        if (w <= 0 || h <= 0 || !this._pixbuf)
            return;

        // 图片是正方形，弧心就落在图正中 (58, 58)，弧半径 47.6，点半径 5.2。
        // 画布也是正方形，等比铺满并居中——点在图内 88~106 行，不会被裁掉。
        const IW = this._pixbuf.get_width();
        const IH = this._pixbuf.get_height();
        const s = Math.min(w / IW, h / IH);
        const dx = (w - IW * s) / 2;
        const dy = (h - IH * s) / 2;

        // 颜色跟主题走（顶栏 #ffffff，概述页 #fafafb），不写死
        const fg = this.get_theme_node().get_foreground_color();
        const ink = [fg.red / 255, fg.green / 255, fg.blue / 255,
            (fg.alpha / 255) * (this._airplane ? 0.3 : 1)];
        const inkDim = [ink[0], ink[1], ink[2], ink[3] * 0.25];

        // 画弧 + Wi-Fi：PNG 是纯 alpha 蒙版，用前景色填
        cr.save();
        cr.translate(dx, dy);
        cr.scale(s, s);
        cr.setSourceRGBA(...ink);
        cr.mask(new Cairo.SurfacePattern(this._maskSurface));
        cr.restore();
        if (this._airplane)
            return;

        // 四个音量点：和图片同一个缩放。0 全淡，之后每 25% 亮一个
        const cx = dx + IW / 2 * s;
        const cy = dy + IH / 2 * s;
        const R = 47.6 * s;
        const dotR = 5.2 * s;
        const deg = Math.PI / 180;
        const lit = Math.ceil(this._volume * N_VOLUME_DOTS);
        [121, 100, 80, 60].forEach((a, i) => {
            cr.setSourceRGBA(...(i < lit ? ink : inkDim));
            cr.arc(cx + R * Math.cos(a * deg), cy + R * Math.sin(a * deg),
                dotR, 0, 2 * Math.PI);
            cr.fill();
        });
    }
});

// ─── 扩展主体 ─────────────────────────────────────────────────

export default class RingTrayExtension extends Extension {
    async enable() {
        this._signals = [];
        this._client = null;
        this._online = false;
        this._volume = 0;

        const qs = Main.panel.statusArea.quickSettings;
        this._rfkill = qs._rfkill ?? null;

        // 音量直接听 Gvc 的默认 sink：不走 QuickSettings 的私有字段，
        // 免得跟随内部实现改名（51.x 里那层包装换过好几次）。
        // 优先复用 shell 自己的单例，拿不到就自建一个连接。
        this._sink = null;
        this._mixer = null;
        try {
            const volMod = await import(
                'resource:///org/gnome/shell/ui/status/volume.js');
            this._mixer = volMod.getMixerControl();
        } catch (e) {
            try {
                const Gvc = (await import('gi://Gvc')).default;
                this._mixer = new Gvc.MixerControl({name: 'Ring Tray'});
                this._mixer.open();
            } catch (e2) {
                logError(e2, 'ringtray: 拿不到音量后端');
            }
        }
        try {
            this._mixer?.connectObject(
                'default-sink-changed', () => this._syncVolume(),
                'state-changed', () => this._syncVolume(),
                this);
        } catch (e) {
            logError(e, 'ringtray: 挂音量信号失败');
        }

        this._ring = new RingIndicator();
        this._ring.setImage(`${this.path}/ring-base.png`);
        this._insertRing();
        this._connectSources();
        this._sync();

        // NetworkManager 客户端是异步就绪的，等它好了再补挂监听
        this._netWait = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 1, () => {
            const q = Main.panel.statusArea.quickSettings;
            if (!this._rfkill && q._rfkill) {
                this._rfkill = q._rfkill;
                this._track(this._rfkill, 'notify::airplane-mode',
                    () => this._sync());
            }
            const c = q._network?._client;
            if (c && c !== this._client) {
                this._connectNetwork(c);
                this._sync();
            }
            return c && this._rfkill
                ? GLib.SOURCE_REMOVE
                : GLib.SOURCE_CONTINUE;
        });
    }

    disable() {
        for (const s of this._signals)
            s.obj.disconnect(s.id);
        this._signals = [];
        if (this._netWait) {
            GLib.source_remove(this._netWait);
            this._netWait = 0;
        }
        this._sink?.disconnectObject(this);
        this._sink = null;
        this._mixer?.disconnectObject(this);
        this._mixer = null;
        if (this._indicators) {
            if (this._ring && this._ring.get_parent() === this._indicators)
                this._indicators.remove_child(this._ring);
            for (const c of this._indicators.get_children())
                c.show();
            this._indicators = null;
        }
        if (this._ring) {
            this._ring.destroy();
            this._ring = null;
        }
    }

    // 圆环放进指示器那个 BoxLayout 里，原生图标逐个隐藏。
    // （按钮是 St.Bin，只布局它的 child，往里塞第二个 actor 拿不到正确分配区域）
    _insertRing() {
        const qs = Main.panel.statusArea.quickSettings;
        this._indicators = qs._indicators;
        this._indicators.add_child(this._ring);
        this._hideStrays();
    }

    // 任何不是圆环的可见子项都藏掉，防止之后动态加进来的图标冒出来
    _hideStrays() {
        if (!this._indicators)
            return;
        for (const c of this._indicators.get_children()) {
            if (c !== this._ring && c.visible)
                c.hide();
        }
    }

    _track(obj, signal, cb) {
        if (!obj)
            return;
        const id = obj.connect(signal, cb);
        this._signals.push({obj, id});
    }

    _connectSources() {
        const qs = Main.panel.statusArea.quickSettings;
        if (this._rfkill)
            this._track(this._rfkill, 'notify::airplane-mode',
                () => this._sync());
        if (qs._network?._client)
            this._connectNetwork(qs._network._client);
        this._syncVolume();
    }

    _connectNetwork(client) {
        this._client = client;
        this._track(client, 'notify::primary-connection', () => this._sync());
        this._track(client, 'notify::wireless-enabled', () => this._sync());
        this._track(client, 'notify::activating-connection', () => this._sync());
        this._track(client, 'notify::connectivity', () => this._sync());
    }

    _syncVolume() {
        const mixer = this._mixer;
        let sink = null;
        try {
            sink = mixer?.get_default_sink?.() ?? null;
        } catch {
            sink = null;
        }

        // 换 sink（插耳机、切蓝牙）就重新挂钩子
        if (sink !== this._sink) {
            this._sink?.disconnectObject(this);
            this._sink = sink;
            sink?.connectObject(
                'notify::volume', () => this._syncVolume(),
                'notify::is-muted', () => this._syncVolume(),
                this);
        }

        const max = mixer?.get_vol_max_norm?.() || 1;
        const vol = sink ? sink.volume / max : 0;
        this._volume = sink && !sink.is_muted && Number.isFinite(vol)
            ? Math.min(1, Math.max(0, vol))
            : 0;

        this._ring?.set_state(this._volume, this._online,
            this._rfkill?.airplaneMode ?? false);

        // 只在变化时打一行，方便重登后对着 journalctl 排查
        if (this._volume !== this._lastLogged) {
            this._lastLogged = this._volume;
            log(`ringtray: sink=${sink ? sink.get_name() : 'null'} ` +
                `level=${this._volume.toFixed(3)} dots=${this._litDots()}`);
        }
    }

    _litDots() {
        return Math.ceil(this._volume * N_VOLUME_DOTS);
    }

    _sync() {
        this._hideStrays();
        const airplane = this._rfkill?.airplaneMode ?? false;
        let online = false;
        const conn = this._client?.get_primary_connection?.() ?? null;
        if (conn) {
            online = true;
        }
        this._online = online;
        this._ring?.set_state(this._volume, online, airplane);
    }

}
