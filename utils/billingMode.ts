import { paypalConfigured, paypalMode } from './paypal';
import { dodoConfigured, dodoTestMode } from './dodo';

// Obavezno plaćanje (zaključavanje panela i podsjetnici) uključuje se tek kad radi naplata pravim novcem.
export const paypalLive = () => paypalConfigured() && paypalMode() === 'live';
export const billingEnforced = () => paypalLive() || (dodoConfigured() && !dodoTestMode());
