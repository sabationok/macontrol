import { Global, Module } from '@nestjs/common';
import { OwnerProofService } from './services/owner-proof.service';

/** Глобальний: роутер ботів перевіряє підтвердження кожної захищеної дії, сторінки читають останнє. */
@Global()
@Module({ providers: [OwnerProofService], exports: [OwnerProofService] })
export class OwnerProofModule {}
