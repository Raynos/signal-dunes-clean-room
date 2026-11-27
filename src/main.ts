// Boot sequence. Filled in slice by slice.
import { G } from './core/g';
import { Events } from './core/events';

G.events = new Events();
console.log('Signal Dunes booting');
