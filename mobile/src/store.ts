import { Platform } from 'react-native';

/**
 * iOS (App Store): u aplikaciji se ne prikazuju cijene paketa, plaćanje ni pozivi na kupovinu
 * (Appleova pravila za digitalne pretplate). Firme plaćaju na webu ili uplatom; u aplikaciji samo koriste panel.
 */
export const HIDE_PRICING = Platform.OS === 'ios';
