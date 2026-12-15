import { PlainOnLan } from '../auth/decorators/plain-on-lan.decorator';
import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { verifyHello, type ChannelHelloReply } from '@macontrol/channel';
import { PublicRoute } from '../auth/decorators/public-route.decorator';
import { PlainReadsService, SecureChannelService } from '../channel';
import { API_ERROR_CODES, AppException } from '../common/app-exception';
import { AppResponse } from '../common/app-response';
import { ChannelHelloDto } from './dto/channel-hello.dto';
import { PairingService } from './services/pairing.service';

/**
 * `POST /api/channel/hello`: відкритий, бо в ньому нічого секретного (одноразовий ключ браузера). З `d` і `sig`
 * канал належить сполученому пристрою: підпис його ключем над `e` і ключем сервера. Без них — анонімний канал,
 * у якому діють лише публічні роути (сполучення). Тут, а не в модулі каналу: хто такий пристрій, знає лише цей модуль.
 */
@Controller('api/channel')
export class ChannelHelloController {
  constructor(
    private readonly _reads: PlainReadsService,
    private readonly _channel: SecureChannelService,
    private readonly _pairing: PairingService,
  ) {}

  @PublicRoute()
  @PlainOnLan('hello')
  @Post('hello')
  @HttpCode(HttpStatus.OK)
  hello(@Body() body: ChannelHelloDto): AppResponse<ChannelHelloReply> {
    if (typeof body?.e !== 'string') throw new AppException(API_ERROR_CODES.channelBadFrame, 'Ephemeral key required', HttpStatus.BAD_REQUEST);
    let deviceId: number | null = null;
    if (body.d !== undefined) {
      const publicKey = Number.isSafeInteger(body.d) ? this._pairing.localDeviceKey(body.d as number) : null;
      if (!publicKey || typeof body.sig !== 'string' || !verifyHello(publicKey, body.e, this._channel.publicKey, body.sig)) {
        throw new AppException(API_ERROR_CODES.channelDeviceUnknown, 'Device not recognised', HttpStatus.UNAUTHORIZED, { type: 'pair', action: 'scan' });
      }
      deviceId = body.d as number;
      this._pairing.touchLocalDevice(deviceId);
    }
    try {
      return AppResponse.ok({ ...this._channel.open(body.e, deviceId), plainReads: this._reads.routes });
    } catch {
      throw new AppException(API_ERROR_CODES.channelBadFrame, 'Bad ephemeral key', HttpStatus.BAD_REQUEST);
    }
  }
}
