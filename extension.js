// Ring Tray：把顶栏原生快速设置按钮里的一排状态图标换成圆环指示器
// 联网时中心是 Wi-Fi，离线时中心留空，下方四个点跟音量走；飞行模式时中心换成飞机。
// 点击弹出的仍是原生快速设置菜单。

import Cairo from 'cairo';
import Gdk from 'gi://Gdk';
import GdkPixbuf from 'gi://GdkPixbuf';
import GObject from 'gi://GObject';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

const N_VOLUME_DOTS = 4;

// 三张 116×116 的纯 alpha 蒙版，弧心都落在图正中 (58, 58)，弧半径 47.6：
// ring-base.png 是弧 + Wi-Fi，ring-arc.png 只有弧，plane-base.png 是飞机。
const MASK_SIZE = 116;
const ARC_RADIUS = 47.6;
const DOT_RADIUS = 5.2;
const DOT_ANGLES = [121, 100, 80, 60];

// ─── 圆环指示器 ─────────────────────────────────────────────────

const RingIndicator = GObject.registerClass(
class RingIndicator extends St.DrawingArea {
    _init() {
        super._init({style_class: 'ringtray-canvas'});
        this._volume = 0;       // 0~1，静音或无输出流时为 0
        this._airplane = false;
        this._connected = false;
        this._wifiMask = null;
        this._arcMask = null;
        this._planeMask = null;
        this.connect('repaint', () => this._draw());
    }

    // PNG 是纯 alpha 形状，先画到透明 surface 上，之后当蒙版用
    _loadMask(path) {
        const pixbuf = GdkPixbuf.Pixbuf.new_from_file(path);
        const surface = new Cairo.ImageSurface(Cairo.Format.ARGB32,
            pixbuf.get_width(), pixbuf.get_height());
        const cr = new Cairo.Context(surface);
        Gdk.cairo_set_source_pixbuf(cr, pixbuf, 0, 0);
        cr.paint();
        return surface;
    }

    loadMasks(dir) {
        this._wifiMask = this._loadMask(`${dir}/ring-base.png`);
        this._arcMask = this._loadMask(`${dir}/ring-arc.png`);
        this._planeMask = this._loadMask(`${dir}/plane-base.png`);
        this.queue_repaint();
    }

    /**
     * 更新要画的状态。
     * @param {number} volume 0~1 的输出音量
     * @param {boolean} airplane 是否飞行模式
     * @param {boolean} connected 是否存在已激活的网络连接
     */
    set_state(volume, airplane, connected) {
        if (volume === this._volume && airplane === this._airplane &&
            connected === this._connected)
            return;
        this._volume = volume;
        this._airplane = airplane;
        this._connected = connected;
        this.queue_repaint();
    }

    _draw() {
        const cr = this.get_context();
        const [w, h] = this.get_surface_size();
        cr.setOperator(Cairo.Operator.CLEAR);
        cr.paint();
        cr.setOperator(Cairo.Operator.OVER);
        if (w <= 0 || h <= 0 || !this._wifiMask)
            return;

        // 画布是正方形，等比铺满并居中；点在蒙版内 88~106 行，不会被裁掉
        const s = Math.min(w / MASK_SIZE, h / MASK_SIZE);
        const dx = (w - MASK_SIZE * s) / 2;
        const dy = (h - MASK_SIZE * s) / 2;

        // 颜色跟主题走（顶栏 #ffffff，概述页 #fafafb），不写死
        const fg = this.get_theme_node().get_foreground_color();
        const ink = [fg.red / 255, fg.green / 255, fg.blue / 255, fg.alpha / 255];
        const inkDim = [ink[0], ink[1], ink[2], ink[3] * 0.25];

        cr.save();
        cr.translate(dx, dy);
        cr.scale(s, s);
        cr.setSourceRGBA(...ink);

        // 飞行模式优先：中心换成飞机，音量点没有意义就一起省掉
        if (this._airplane) {
            cr.mask(new Cairo.SurfacePattern(this._arcMask));
            cr.mask(new Cairo.SurfacePattern(this._planeMask));
            cr.restore();
            return;
        }

        // 没联网就只留个空心环，别显示"有 Wi-Fi"却其实没网
        cr.mask(new Cairo.SurfacePattern(
            this._connected ? this._wifiMask : this._arcMask));
        cr.restore();

        if (!this._connected)
            return;

        // 四个音量点：和蒙版同一坐标，0 全淡，之后每 25% 亮一个
        const cx = dx + MASK_SIZE / 2 * s;
        const cy = dy + MASK_SIZE / 2 * s;
        const R = ARC_RADIUS * s;
        const dotR = DOT_RADIUS * s;
        const deg = Math.PI / 180;
        const lit = Math.ceil(this._volume * N_VOLUME_DOTS);
        DOT_ANGLES.forEach((a, i) => {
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
        this._watched = new Map();
        this._childAddedId = 0;
        this._volume = 0;
        this._airplane = false;
        this._connected = true;   // 拿不到 NetworkManager 时退回"总是显示 Wi-Fi"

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

        // 飞行模式同理：qs._rfkill 是那个 SystemIndicator 本身，它没有
        // airplane-mode 属性（图标是它的子 actor，状态在另一个单例上），
        // 所以直接问 rfkill 模块要 manager。
        this._rfkill = null;
        try {
            const rfMod = await import(
                'resource:///org/gnome/shell/ui/status/rfkill.js');
            this._rfkill = rfMod.getRfkillManager();
            this._track(this._rfkill, 'notify::airplane-mode',
                () => this._sync());
        } catch (e) {
            logError(e, 'ringtray: 拿不到飞行模式状态');
        }

        // 联网状态直接问 NetworkManager，不看 shell 内部图标是否可见
        this._nm = null;
        this._NM = null;
        try {
            const NM = (await import('gi://NM')).default;
            this._NM = NM;
            this._nm = NM.Client.new(null);
            this._nm.connectObject(
                'notify::state', () => this._syncNetwork(),
                'notify::primary-connection', () => this._syncNetwork(),
                'notify::activating-connection', () => this._syncNetwork(),
                this);
        } catch (e) {
            logError(e, 'ringtray: 拿不到 NetworkManager');
        }

        this._ring = new RingIndicator();
        this._ring.loadMasks(this.path);
        this._insertRing();
        this._syncVolume();
        this._syncNetwork();
        this._sync();
    }

    disable() {
        for (const s of this._signals)
            s.obj.disconnect(s.id);
        this._signals = [];
        this._sink?.disconnectObject(this);
        this._sink = null;
        this._mixer?.disconnectObject(this);
        this._mixer = null;
        this._nm?.disconnectObject(this);
        this._nm = null;
        this._rfkill = null;
        if (this._indicators) {
            if (this._childAddedId) {
                this._indicators.disconnect(this._childAddedId);
                this._childAddedId = 0;
            }
            for (const [child, id] of this._watched)
                child.disconnect(id);
            this._watched.clear();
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
        // 原生指示器是 _setupIndicators() 里异步挂上来的，可能晚于本扩展
        // 初始化，所以之后新加进来的子项也得接着藏
        this._childAddedId = this._indicators.connect('child-added',
            () => this._hideStrays());
        this._hideStrays();
    }

    // 任何不是圆环的可见子项都藏掉。只看一次不够：原生图标会把自己的
    // visible 通过绑定改回 true（network 绑 nm-running、volume 绑流状态），
    // 所以每个子项都挂 notify::visible，一被改回可见就再藏一次。
    _hideStrays() {
        if (!this._indicators)
            return;
        for (const c of this._indicators.get_children()) {
            if (c === this._ring)
                continue;
            if (!this._watched.has(c)) {
                const id = c.connect('notify::visible', () => {
                    if (c.visible && this._indicators)
                        c.hide();
                });
                this._watched.set(c, id);
            }
            if (c.visible)
                c.hide();
        }
    }

    _track(obj, signal, cb) {
        if (!obj)
            return;
        const id = obj.connect(signal, cb);
        this._signals.push({obj, id});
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

        this._apply();

        // 只在变化时打一行，方便重登后对着 journalctl 排查
        if (this._volume !== this._lastLogged) {
            this._lastLogged = this._volume;
            log(`ringtray: sink=${sink ? sink.get_name() : 'null'} ` +
                `level=${this._volume.toFixed(3)} dots=${this._litDots()}`);
        }
    }

    _syncNetwork() {
        // 有已激活的主连接才算联网：wifi、有线、热点都走这一条
        let active = false;
        try {
            const ac = this._nm?.get_primary_connection?.() ?? null;
            active = ac?.state === this._NM.ActiveConnectionState.ACTIVATED;
        } catch {
            active = false;
        }
        if (active === this._connected)
            return;
        this._connected = active;
        this._apply();
        log(`ringtray: network=${active ? 'up' : 'down'}`);
    }

    _apply() {
        this._ring?.set_state(this._volume, this._airplane, this._connected);
    }

    _litDots() {
        return Math.ceil(this._volume * N_VOLUME_DOTS);
    }

    _sync() {
        this._hideStrays();
        let airplane = false;
        try {
            airplane = this._rfkill?.airplane_mode ?? false;
        } catch {
            airplane = false;   // D-Bus 代理还没起好
        }
        this._airplane = airplane;
        this._apply();
    }
}
