export type QrEcc = 'L' | 'M' | 'Q' | 'H';
export type QrDots = 'square' | 'round' | 'rounded';
export type QrEyes = 'square' | 'rounded' | 'circle';
export type QrFormat = 'svg' | 'png';
/** How the code looks. Colors are normalized to `#rrggbb` or `#rrggbbaa`; `bg` may also be `transparent`. */
export interface QrStyle {
    ecc: QrEcc;
    /** Quiet zone around the code, in modules. */
    margin: number;
    fg: string;
    bg: string;
    /** Color of the three finder "eyes"; defaults to `fg`. */
    eyeColor: string;
    dots: QrDots;
    eyes: QrEyes;
    /** Corner radius of the background, in percent of the side (0 = square, 50 = circle). */
    radius: number;
}
export interface QrImageOptions extends QrStyle {
    data: string;
    /**
     * Slug of a saved look (planned, not served yet). The service resolves it to a preset; the explicit params are
     * merged on top of the preset, the preset on top of the defaults.
     */
    config?: string;
    /** Side of the image in pixels. */
    size: number;
    format: QrFormat;
}
/** A saved look: any options except `data` and `config`. */
export type QrPreset = Partial<Omit<QrImageOptions, 'data' | 'config'>>;
/** What a caller may pass: `data` is required, everything else falls back to the preset, then the defaults. */
export type QrImageInput = {
    data: string;
} & Partial<Omit<QrImageOptions, 'data'>>;
export declare const QR_LIMITS: {
    /** Characters of `data`. The real limit also depends on `ecc` (at most 2953 UTF-8 bytes at L, 1273 at H). */
    readonly dataMax: 2048;
    readonly sizeMin: 32;
    readonly sizeMax: 2048;
    readonly marginMax: 16;
    readonly radiusMax: 50;
};
/** A `config` slug: lower-case letters, digits and dashes, 1–64 characters. */
export declare const QR_CONFIG_SLUG: RegExp;
export declare const QR_DEFAULTS: Omit<QrImageOptions, 'data'>;
/** Bumped when the drawing changes, so cached images under old URLs are not reused. Sent as `v` by the helper. */
export declare const QR_STYLE_VERSION = "1";
/** Query parameter names, in the order the helper writes them (a stable order gives stable cache keys). */
export declare const QR_PARAMS: readonly ["data", "config", "size", "format", "margin", "fg", "bg", "eyecolor", "ecc", "dots", "eyes", "radius"];
/** `#abc`, `abc`, `#aabbccdd` → `#aabbcc` / `#aabbccdd` (lower case); `undefined` when it is not a hex color. */
export declare function normalizeColor(input: string, allowTransparent?: boolean): string | undefined;
export type QrParseResult = {
    ok: true;
    value: QrImageOptions;
} | {
    ok: false;
    errors: string[];
};
/**
 * Validates options from code or from query params (all values may be strings). Never echoes `data` in an error.
 * Unknown keys are errors, except `v` (the style version the helper adds).
 * `preset` is a saved look (already validated by whoever stored it): the explicit input is merged on top of it.
 */
export declare function parseQrOptions(input: Record<string, unknown>, preset?: QrPreset): QrParseResult;
/** Like `parseQrOptions`, but throws one `Error` listing every problem. */
export declare function qrOptions(input: QrImageInput | Record<string, unknown>): QrImageOptions;
/**
 * Options → query string: the order is fixed, colors lose their `#`. Without `config`, values equal to the
 * defaults are left out. With `config`, every option the caller gave is kept (it overrides the preset, whose values
 * the helper does not know) and the rest is left to the preset.
 */
export declare function qrQuery(input: QrImageInput, styleVersion?: string): string;
