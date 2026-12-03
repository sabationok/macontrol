import { Global, Module } from '@nestjs/common';
import { WebStoreService } from './services/web-store.service';

/**
 * Сховище Web UI на Vercel: сервер сам отримує свій префікс і токен і виконує там команди. Глобальний: його читає
 * розділ «Web UI» (стан, зміна пароля), а згодом — публікація розмітки і стану для Vercel.
 */
@Global()
@Module({ providers: [WebStoreService], exports: [WebStoreService] })
export class WebStoreModule {}
