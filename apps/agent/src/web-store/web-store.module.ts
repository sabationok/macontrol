import { Global, Module } from '@nestjs/common';
import { UI_PUBLISHER } from './constants/ui-publisher';
import { HttpUiPublisher } from './services/http-ui-publisher.service';
import { WebPortalService } from './services/web-portal.service';
import { WebStoreService } from './services/web-store.service';

@Global()
@Module({
  providers: [
    WebPortalService,
    WebStoreService,
    HttpUiPublisher,
    { provide: UI_PUBLISHER, useExisting: HttpUiPublisher },
  ],
  exports: [WebPortalService, WebStoreService, UI_PUBLISHER],
})
export class WebStoreModule {}
