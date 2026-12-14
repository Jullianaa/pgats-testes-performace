import { Trend, Rate, Counter } from 'k6/metrics';

export const checkoutDuration = new Trend('checkout_duration', true);
export const checkoutSuccessRate = new Rate('checkout_success_rate');
export const ordersCreatedCounter = new Counter('orders_created_total');