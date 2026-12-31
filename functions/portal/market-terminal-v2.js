/* Versioned read-only endpoint for the approved compact terminal. The V1 route remains compatible with active pre-release tabs. */
import {createMarketTerminalHandler} from './market-terminal-v1.js';
const handle=createMarketTerminalHandler({version:2});
export const onRequest=context=>handle(context.request);
