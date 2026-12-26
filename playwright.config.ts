import { existsSync } from 'node:fs'
import { defineConfig } from '@playwright/test'

// 설치된 크롬을 먼저 쓰고, 없으면 Playwright가 내려받은 크로미움을 쓴다. 브라우저는 한 번에 하나만 띄운다.
// 셸의 언어가 UTF-8이 아니면 크롬이 한글 파일 이름을 "download"로 바꾸므로 여기서 정해 준다.
const chrome = process.env.CHROME_PATH ?? ['/usr/bin/google-chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => existsSync(p))
export default defineConfig({
  testDir: 'tests/e2e', workers: 1, fullyParallel: false, retries: 0, timeout: 150_000,
  reporter: [['list'], ['./tests/e2e/brief-reporter.ts']],
  use: { baseURL: 'http://127.0.0.1:4173', locale: 'ko-KR', launchOptions: { ...(chrome ? { executablePath: chrome } : {}), env: { ...process.env, LC_ALL: 'C.UTF-8' } as Record<string, string>, args: ['--disable-background-networking', '--disable-component-update', '--no-first-run', '--disable-sync'] } },
  webServer: { command: 'npx vite preview --host 127.0.0.1 --port 4173 --strictPort', url: 'http://127.0.0.1:4173', reuseExistingServer: true, timeout: 30_000 },
  projects: [
    { name: 'pc', use: { viewport: { width: 1366, height: 768 } } },
    { name: 'phone', use: { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } },
  ],
})
