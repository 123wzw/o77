declare module 'puppeteer-extra' {
  import * as puppeteer from 'puppeteer';
  
  interface Plugin {
    name: string;
    [key: string]: any;
  }
  
  interface PuppeteerExtra {
    use(plugin: Plugin): PuppeteerExtra;
    launch: typeof puppeteer.launch;
    connect: typeof puppeteer.connect;
    createBrowserFetcher: typeof puppeteer.createBrowserFetcher;
    executablePath: typeof puppeteer.executablePath;
    defaultArgs: typeof puppeteer.defaultArgs;
  }
  
  const puppeteerExtra: PuppeteerExtra;
  export default puppeteerExtra;
}

declare module 'puppeteer-extra-plugin-stealth' {
  export default function StealthPlugin(): any;
}
