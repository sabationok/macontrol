import { type QrImageInput } from './options.ts';
export type QrServiceStage = 'dev' | 'production';
/**
 * Base URLs of the QR service per stage. An app picks one by its own `STAGE` in its config module and passes it to
 * `QrCodeSrv` / `qrImageUrl`; call sites never hardcode it. Every stage uses the public production deploy: the
 * service is stateless, and the dev preview sits behind the Vercel login, so an <img> cannot load it (owner, 2026-12-09).
 */
export declare const QR_SERVICE_URL: Record<QrServiceStage, string>;
/** Path of the image endpoint on the service. */
export declare const QR_IMAGE_PATH = "/api/qr";
/** `https://…/api/qr?data=…&size=…` for an <img src>. Throws on invalid options, before any request. */
export declare function qrImageUrl(baseUrl: string, options: QrImageInput): string;
/**
 * The counterpart of refme's `QRcodeApi.getLink`, bound to one service base URL:
 *
 * ```ts
 * const qr = new QrCodeSrv(config.qrServiceUrl);
 * <img src={qr.getLink({ data: url, size: 240, dots: 'round' })} width={240} height={240} alt="QR" />
 * ```
 */
export declare class QrCodeSrv {
    private readonly baseUrl;
    /** Applied to every link; per-call options win. */
    private readonly defaults;
    constructor(baseUrl: string, defaults?: Partial<Omit<QrImageInput, 'data'>>);
    getLink(options: QrImageInput): string;
}
