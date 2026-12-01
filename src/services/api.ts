import { configureVaDunuApi } from '../../packages/core/src/services/api';

const viteApiBase = (import.meta.env.VITE_API_BASE_URL as string | undefined) || '/api';
configureVaDunuApi({ baseUrl: viteApiBase });

export * from '../../packages/core/src/services/api';
