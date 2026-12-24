export type AspectSettings = Record<string, number | boolean | string>;

export interface AspectStatic {
  settings: AspectSettings;
  icon: string;
  outputType: string;
  signature?: string[];
  inGameDisplayName?: string;
}

export abstract class AspectBase {}
