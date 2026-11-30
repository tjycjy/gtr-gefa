import {defineConfig} from '@playwright/test';
const PORT=Number(process.env.ALFRED_ACCEPT_PORT||51290);
export default defineConfig({
 testDir:'.',testMatch:/.*\.spec\.mjs/,testIgnore:/hosted\.spec\.mjs/,timeout:600_000,expect:{timeout:8_000},workers:1,reporter:[['list']],
 use:{actionTimeout:10_000,navigationTimeout:15_000,baseURL:`http://127.0.0.1:${PORT}/`,acceptDownloads:true,viewport:{width:1280,height:900},trace:'retain-on-failure',screenshot:'only-on-failure'},
 webServer:{command:'node serve.mjs',url:`http://127.0.0.1:${PORT}/`,reuseExistingServer:false,env:{ALFRED_ACCEPT_PORT:String(PORT)}},
});
