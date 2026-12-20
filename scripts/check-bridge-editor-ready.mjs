// A private form is intentionally inert while Bridge A checks the local generation.
// Tests of the normal editor observe it only after the real pre-existing boot.
export async function waitForBridgeEditor(page){
 if(!await page.locator('script[type="module"][src="/workspace/r51-bridge-start.mjs"]').count())return false;
 await page.locator('html[data-r51-bridge-mode="legacy"] main:not([hidden]):not([inert])').waitFor({state:"visible"});
 return true;
}
