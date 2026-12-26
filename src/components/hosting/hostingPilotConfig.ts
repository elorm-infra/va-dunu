import { pilotConfig } from '@va-dunu/core';

declare const __VA_DUNU_PILOT_HOST__: string;

export function getHostingPilotConfig() {
  if (!__VA_DUNU_PILOT_HOST__) return null;
  return pilotConfig({
    buildHost: __VA_DUNU_PILOT_HOST__,
    hostname: window.location.hostname,
    protocol: window.location.protocol,
    projectUrl: import.meta.env.VITE_VA_DUNU_STAGING_AUTH_URL,
    key: import.meta.env.VITE_VA_DUNU_STAGING_PUBLISHABLE_KEY,
  });
}
