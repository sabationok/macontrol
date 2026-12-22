import { createMethodCapability } from '@my-nestjs-kit/discovery';
import type { UiScope } from '@macontrol/contracts';

export const DATA_SOURCE = 'data';

export interface DataSourceOptions {
  /** Who gets it: `local` the Web UI, `mac` the Mac app, `all` both. */
  scope: UiScope;
}

/** On a method `(query) => value`: a data source `<moduleId>.<name>` the page nodes ask for. */
export const DataSource = createMethodCapability<DataSourceOptions>(DATA_SOURCE);
