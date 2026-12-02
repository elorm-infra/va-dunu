import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';

export function mobilePilotBuildEnv(env){
  const host=env.VERCEL_ENV==='preview'&&env.VERCEL_GIT_COMMIT_REF==='integration/hosting-native-experience'&&env.VITE_VA_DUNU_HOSTING_PILOT==='true'&&/^[a-z0-9-]+\.vercel\.app$/.test(env.VERCEL_URL??'')?env.VERCEL_URL:'';
  return {...env,EXPO_WEB_BASE_URL:'/mobile',
    EXPO_PUBLIC_VA_DUNU_PILOT_HOST:host,
    EXPO_PUBLIC_VA_DUNU_STAGING_AUTH_URL:host?(env.VITE_VA_DUNU_STAGING_AUTH_URL??''):'',
    EXPO_PUBLIC_VA_DUNU_STAGING_PUBLISHABLE_KEY:host?(env.VITE_VA_DUNU_STAGING_PUBLISHABLE_KEY??''):''
  };
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const result=spawnSync('npm',['--prefix','apps/mobile','run','build:web'],{env:mobilePilotBuildEnv(process.env),stdio:'inherit'});
  if(result.error)throw result.error;
  process.exitCode=result.status??1;
}
