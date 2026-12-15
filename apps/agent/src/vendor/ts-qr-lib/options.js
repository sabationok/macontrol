// Options of a QR image: one schema for the renderer, the HTTP service (query params) and the URL helper.
export const QR_LIMITS = {
    /** Characters of `data`. The real limit also depends on `ecc` (at most 2953 UTF-8 bytes at L, 1273 at H). */
    dataMax: 2048,
    sizeMin: 32,
    sizeMax: 2048,
    marginMax: 16,
    radiusMax: 50,
};
/** A `config` slug: lower-case letters, digits and dashes, 1–64 characters. */
export const QR_CONFIG_SLUG = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;
export const QR_DEFAULTS = {
    size: 256,
    format: 'svg',
    ecc: 'M',
    margin: 4,
    fg: '#000000',
    bg: '#ffffff',
    eyeColor: '',
    dots: 'round',
    eyes: 'rounded',
    radius: 4,
};
/** Bumped when the drawing changes, so cached images under old URLs are not reused. Sent as `v` by the helper. */
export const QR_STYLE_VERSION = '1';
const ECC = ['L', 'M', 'Q', 'H'];
const DOTS = ['square', 'round', 'rounded'];
const EYES = ['square', 'rounded', 'circle'];
const FORMATS = ['svg', 'png'];
const HEX = /^#?([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
/** Query parameter names, in the order the helper writes them (a stable order gives stable cache keys). */
export const QR_PARAMS = ['data', 'config', 'size', 'format', 'margin', 'fg', 'bg', 'eyecolor', 'ecc', 'dots', 'eyes', 'radius'];
const QUERY_KEY = {
    data: 'data',
    config: 'config',
    size: 'size',
    format: 'format',
    margin: 'margin',
    fg: 'fg',
    bg: 'bg',
    eyecolor: 'eyeColor',
    ecc: 'ecc',
    dots: 'dots',
    eyes: 'eyes',
    radius: 'radius',
};
/** `#abc`, `abc`, `#aabbccdd` → `#aabbcc` / `#aabbccdd` (lower case); `undefined` when it is not a hex color. */
export function normalizeColor(input, allowTransparent = false) {
    const v = input.trim().toLowerCase();
    if (allowTransparent && v === 'transparent')
        return 'transparent';
    const m = HEX.exec(v);
    if (!m)
        return undefined;
    let hex = m[1];
    if (hex.length <= 4)
        hex = [...hex].map((ch) => ch + ch).join('');
    if (hex.length === 8 && hex.endsWith('ff'))
        hex = hex.slice(0, 6);
    return `#${hex}`;
}
/**
 * Validates options from code or from query params (all values may be strings). Never echoes `data` in an error.
 * Unknown keys are errors, except `v` (the style version the helper adds).
 * `preset` is a saved look (already validated by whoever stored it): the explicit input is merged on top of it.
 */
export function parseQrOptions(input, preset = {}) {
    const errors = [];
    const out = { ...QR_DEFAULTS, eyeColor: '', ...preset, data: '' };
    const has = (k) => input[k] !== undefined && input[k] !== null && input[k] !== '';
    const str = (k) => String(input[k]);
    const int = (k, min, max) => {
        const raw = str(k);
        const n = Number(raw);
        if (!/^-?\d+$/.test(raw.trim()) || n < min || n > max) {
            errors.push(`${k}: an integer from ${min} to ${max}`);
            return undefined;
        }
        return n;
    };
    const oneOf = (k, list, upper = false) => {
        const v = upper ? str(k).toUpperCase() : str(k).toLowerCase();
        if (list.includes(v))
            return v;
        errors.push(`${k}: one of ${list.join(', ')}`);
        return undefined;
    };
    const color = (k, transparent = false) => {
        const v = normalizeColor(str(k), transparent);
        if (!v)
            errors.push(`${k}: a hex color like 1a2b3c or #1a2b3c${transparent ? ', or transparent' : ''}`);
        return v;
    };
    for (const k of Object.keys(input)) {
        if (k === 'v' || k === 'eyeColor' || QR_PARAMS.includes(k))
            continue;
        errors.push(`${k}: unknown parameter`);
    }
    const data = input.data;
    if (typeof data !== 'string' || data.length === 0)
        errors.push('data: required');
    else if (data.length > QR_LIMITS.dataMax)
        errors.push(`data: at most ${QR_LIMITS.dataMax} characters`);
    else
        out.data = data;
    if (has('config')) {
        if (QR_CONFIG_SLUG.test(str('config')))
            out.config = str('config');
        else
            errors.push('config: a slug of lower-case letters, digits and dashes, up to 64 characters');
    }
    if (has('size'))
        out.size = int('size', QR_LIMITS.sizeMin, QR_LIMITS.sizeMax) ?? out.size;
    if (has('format'))
        out.format = oneOf('format', FORMATS) ?? out.format;
    if (has('margin'))
        out.margin = int('margin', 0, QR_LIMITS.marginMax) ?? out.margin;
    if (has('radius'))
        out.radius = int('radius', 0, QR_LIMITS.radiusMax) ?? out.radius;
    if (has('ecc'))
        out.ecc = oneOf('ecc', ECC, true) ?? out.ecc;
    if (has('dots'))
        out.dots = oneOf('dots', DOTS) ?? out.dots;
    if (has('eyes'))
        out.eyes = oneOf('eyes', EYES) ?? out.eyes;
    if (has('fg'))
        out.fg = color('fg') ?? out.fg;
    if (has('bg'))
        out.bg = color('bg', true) ?? out.bg;
    const eyeKey = has('eyecolor') ? 'eyecolor' : has('eyeColor') ? 'eyeColor' : undefined;
    if (eyeKey)
        out.eyeColor = color(eyeKey) ?? '';
    if (!out.eyeColor)
        out.eyeColor = out.fg;
    return errors.length ? { ok: false, errors } : { ok: true, value: out };
}
/** Like `parseQrOptions`, but throws one `Error` listing every problem. */
export function qrOptions(input) {
    const r = parseQrOptions(input);
    if (!r.ok)
        throw new Error(`Invalid QR options: ${r.errors.join('; ')}`);
    return r.value;
}
/**
 * Options → query string: the order is fixed, colors lose their `#`. Without `config`, values equal to the
 * defaults are left out. With `config`, every option the caller gave is kept (it overrides the preset, whose values
 * the helper does not know) and the rest is left to the preset.
 */
export function qrQuery(input, styleVersion = QR_STYLE_VERSION) {
    const o = qrOptions(input);
    const given = new Set(Object.keys(input).filter((k) => input[k] !== undefined));
    const q = new URLSearchParams();
    for (const name of QR_PARAMS) {
        const key = QUERY_KEY[name];
        let v = o[key];
        if (v === undefined)
            continue;
        if (o.config) {
            if (key !== 'data' && key !== 'config' && !given.has(key))
                continue;
        }
        else {
            if (key === 'eyeColor' && v === o.fg)
                continue;
            if (key !== 'data' && key !== 'eyeColor' && v === QR_DEFAULTS[key])
                continue;
        }
        if (typeof v === 'string' && v.startsWith('#'))
            v = v.slice(1);
        q.set(name, String(v));
    }
    if (styleVersion)
        q.set('v', styleVersion);
    return q.toString();
}
