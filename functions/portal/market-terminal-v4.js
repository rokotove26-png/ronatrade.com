/* Fixed native FX and XAUS only; no energy provider request or credentials. */
import {createMarketTerminalHandler} from './market-terminal-v1.js';
const handle=createMarketTerminalHandler({version:4});
export const onRequest=context=>handle(context.request);
