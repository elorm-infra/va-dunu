const PROJECT = 'https://anlqytozkwxhhyugffns.supabase.co';

export function pilotConfig(input: {
  buildHost: string;
  hostname: string;
  protocol: string;
  projectUrl: unknown;
  key: unknown;
}) {
  if (
    !input.buildHost ||
    input.hostname !== input.buildHost ||
    input.protocol !== 'https:' ||
    input.projectUrl !== PROJECT ||
    typeof input.key !== 'string' ||
    !/^sb_publishable_[A-Za-z0-9_-]+$/.test(input.key)
  ) {
    return null;
  }
  return { projectUrl: PROJECT, key: input.key };
}

export type PilotConfig = NonNullable<ReturnType<typeof pilotConfig>>;
