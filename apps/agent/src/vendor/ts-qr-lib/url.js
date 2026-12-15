// The client helper: options → an image URL of the QR service, for an <img src>.
import { qrQuery } from "./options.js";
/**
 * Base URLs of the QR service per stage. An app picks one by its own `STAGE` in its config module and passes it to
 * `QrCodeSrv` / `qrImageUrl`; call sites never hardcode it. Every stage uses the public production deploy: the
 * service is stateless, and the dev preview sits behind the Vercel login, so an <img> cannot load it (owner, 2026-12-09).
 */
export const QR_SERVICE_URL = {
    dev: 'https://qr-coder-srv.vercel.app',
    production: 'https://qr-coder-srv.vercel.app',
};
/** Path of the image endpoint on the service. */
export const QR_IMAGE_PATH = '/api/qr';
/** `https://…/api/qr?data=…&size=…` for an <img src>. Throws on invalid options, before any request. */
export function qrImageUrl(baseUrl, options) {
    return `${baseUrl.replace(/\/+$/, '')}${QR_IMAGE_PATH}?${qrQuery(options)}`;
}
/**
 * The counterpart of refme's `QRcodeApi.getLink`, bound to one service base URL:
 *
 * ```ts
 * const qr = new QrCodeSrv(config.qrServiceUrl);
 * <img src={qr.getLink({ data: url, size: 240, dots: 'round' })} width={240} height={240} alt="QR" />
 * ```
 */
export class QrCodeSrv {
    baseUrl;
    /** Applied to every link; per-call options win. */
    defaults;
    constructor(baseUrl, defaults = {}) {
        if (!/^https?:\/\//.test(baseUrl))
            throw new Error('QrCodeSrv: baseUrl must be an absolute http(s) URL');
        this.baseUrl = baseUrl;
        this.defaults = defaults;
    }
    getLink(options) {
        return qrImageUrl(this.baseUrl, { ...this.defaults, ...options });
    }
}
