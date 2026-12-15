import { Injectable, type OnModuleInit } from '@nestjs/common';
import { WebHostsRegistry } from '../services/web-hosts.registry';

@Injectable()
export class RunnerHost implements OnModuleInit {
  constructor(private readonly _hosts: WebHostsRegistry) {}

  onModuleInit(): void {
    this._hosts.register({ id: 'runner', title: 'Deploy Hub' });
  }
}
