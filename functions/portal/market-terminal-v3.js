/* Versioned read-only endpoint for expanded fixed public quote coverage. V1/V2 remain compatible with existing cabinet tabs. */
import {createMarketTerminalHandler} from './market-terminal-v1.js';
const handle=createMarketTerminalHandler({version:3});
export const onRequest=context=>handle(context.request,{eiaApiKey:context.env?.EIA_API_KEY});
