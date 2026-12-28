/**
 * Phase 2 rail adapter stubs. These are intentionally NOT registered with the
 * rail registry; Phase 1 ships UPI only. Register explicitly when enabled.
 */
export { venmoRailAdapter } from './venmo';
export { cashAppRailAdapter } from './cashapp';
export { paypalRailAdapter } from './paypal';
export { sepaEpcRailAdapter } from './sepa-epc';
export { pixRailAdapter } from './pix';
export { paynowRailAdapter } from './paynow';
