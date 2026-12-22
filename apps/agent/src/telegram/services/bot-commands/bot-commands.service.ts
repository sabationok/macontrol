import { Injectable } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { BotRouterService } from '../../../bot';
import { MACONTROL_BOT } from '../../../modules/constants/macontrol-bot';
import { DEFAULT_MODULE_ORDER } from '../../../modules/constants/module-order';
import { MODULE_MANIFESTS, type ModuleManifest } from '../../../modules/types/module-manifest';
import type { BotCommandEntry } from './types/bot-command-entry.types';

/** The one reader of the bot's commands: menu, `/start`, command handlers and the Telegram settings render this list. */
@Injectable()
export class BotCommandsService {
  constructor(
    private readonly _router: BotRouterService,
    // Manifests are read lazily: the telegram manifest itself reads this list for its settings.
    private readonly _moduleRef: ModuleRef,
  ) {}

  list(): BotCommandEntry[] {
    const manifests = this._moduleRef.get<readonly ModuleManifest[]>(MODULE_MANIFESTS, { strict: false });
    const entries = this._router.namespaces(MACONTROL_BOT).flatMap<BotCommandEntry>((namespace) => {
      const moduleId = namespace.namespace;
      const manifest = manifests.find((module) => module.id === moduleId);
      const commands = manifest?.messaging?.commands;
      if (commands !== undefined) {
        return commands.map(({ name, label, places }) => ({
          moduleId,
          namespace: { ...namespace, command: name, description: label },
          name,
          label,
          places,
        }));
      }
      // TODO(cleanup): D8 — commands come only from messaging.commands once every module declares them
      return [{
        moduleId,
        namespace,
        name: namespace.command,
        label: namespace.description ?? manifest?.title ?? namespace.namespace,
      }];
    });
    return entries
      .map((entry, position) => ({ entry, position }))
      .sort((a, b) => rank(a.entry.moduleId) - rank(b.entry.moduleId) || a.position - b.position)
      .map(({ entry }) => entry);
  }
}

function rank(id: string): number {
  const index = DEFAULT_MODULE_ORDER.indexOf(id);
  return index === -1 ? DEFAULT_MODULE_ORDER.length : index;
}
