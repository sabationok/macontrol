import { Injectable, type OnModuleInit } from '@nestjs/common';
import { WebHostsRegistry } from '../services/web-hosts.registry';

@Injectable()
export class RenderHost implements OnModuleInit {
  constructor(private readonly _hosts: WebHostsRegistry) {}

  onModuleInit(): void {
    this._hosts.register({ id: 'render', title: 'Render' });
  }
}
