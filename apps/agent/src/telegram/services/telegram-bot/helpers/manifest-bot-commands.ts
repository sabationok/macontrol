import type { ModuleRef } from '@nestjs/core';
import type { BotNamespace } from '../../../../bot';
import { MAC_MODULES, type MacModule } from '../../../../modules/types/mac-module';
import type { MessagingPlace } from '../../../../modules/types/module-messaging';

/** Bind manifest commands to the existing namespace screens. Legacy namespaces keep their decorator commands. */
interface ManifestBotCommand {
  namespace: BotNamespace;
  moduleId: string;
  places?: MessagingPlace[];
}

export function manifestBotCommands(moduleRef: ModuleRef, namespaces: BotNamespace[]): ManifestBotCommand[] {
  const modules = moduleRef.get<readonly MacModule[]>(MAC_MODULES, { strict: false });
  return namespaces.flatMap<ManifestBotCommand>((namespace) => {
    const moduleId = namespace.namespace;
    const commands = modules.find((module) => module.id === moduleId)?.messaging?.commands;
    if (commands === undefined) return [{ namespace, moduleId }];
    return commands.map(({ name, label, places }) => ({
      namespace: { ...namespace, command: name, description: label },
      moduleId,
      places,
    }));
  });
}
